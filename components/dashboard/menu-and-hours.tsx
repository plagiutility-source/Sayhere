"use client";

/**
 * The Menu builder and the Hours and contact row for the customer-page editor
 * (PRD.md 5.5.6/5.5.7, customer-page-ui-spec.md 2.3/2.5, business-rules.md
 * section 11). All limits come from the docs and live in one place
 * (`lib/validation/page-config.ts` + `lib/mock/plans.ts`); nothing is typed
 * into this file.
 *
 * Over-limit after a downgrade (rules 11.5): nothing is deleted, the count is
 * shown, Save is blocked by the editor, and the public page (and this preview)
 * show only the first N named items.
 */

import { useEffect, useId, useState } from "react";
import { Input } from "@/components/input";
import { Select } from "@/components/select";
import { ClockIcon, ListIcon } from "@/components/customer-page/icons";
import { MenuPhoto } from "@/components/menu-photo";
import type { BusinessType } from "@/lib/brand/tokens";
import {
  MAX_MENU_CATEGORY_NAME_LENGTH,
  MAX_MENU_ITEM_DETAILS_LENGTH,
  MAX_MENU_ITEM_NAME_LENGTH,
  MAX_MENU_ITEM_PRICE_LENGTH,
  MENU_TAGS,
  menuLabel,
  WEEKDAY_LABELS,
  WEEKDAY_ORDER,
} from "@/lib/customer-page";
import type {
  DayHours,
  MenuCategory,
  MenuConfig,
  MenuImage,
  MenuItem,
  MenuTag,
  PageConfig,
  Weekday,
} from "@/lib/mock/customer-page";
import { limitLabel } from "@/lib/mock/plans";
import {
  addressError,
  hoursNoteError,
  MAX_HOURS_NOTE_LENGTH,
  MAX_MAPS_ADDRESS_LENGTH,
  isValidMenuImage,
  MAX_MENU_CATEGORIES,
  namedMenuItemCount,
  phoneError,
} from "@/lib/validation/page-config";
import {
  clearMenuDocument,
  fileToMenuDocument,
  MAX_MENU_DOCUMENT_BYTES,
  menuDocumentError,
  saveMenuDocument,
} from "@/lib/mock/menu-document";
import {
  deleteMenuPhoto,
  fileToMenuPhoto,
  MAX_MENU_PHOTO_BYTES,
  MIN_MENU_PHOTO_HEIGHT,
  MIN_MENU_PHOTO_WIDTH,
  menuPhotoFileError,
  menuPhotoRefs,
  saveMenuPhoto,
} from "@/lib/mock/menu-photos";
import { useMenuPhotos } from "@/lib/use-menu-photos";
import { ActivateButton } from "./activate-button";
import { EditorItemRow } from "./editor-item-row";
import { CloseIcon, PhotoIcon, UploadIcon } from "./icons";

const TAG_OPTIONS: { value: "" | MenuTag; label: string }[] = [
  { value: "", label: "None" },
  ...MENU_TAGS.map((tag) => ({ value: tag, label: tag })),
];

// ---------------------------------------------------------------------------
// Menu / Services and prices / Products builder (PRD 5.5.6, ui-spec 2.5).
// ---------------------------------------------------------------------------

export function MenuRow({
  slug,
  businessType,
  config,
  onPatchButtons,
  onPatchMenu,
  menuItemLimit,
  highlight,
}: {
  /** Slug of the page being edited; the menu file and photos are stored per slug. */
  slug: string;
  businessType: BusinessType;
  config: PageConfig;
  onPatchButtons: (patch: Partial<PageConfig["buttons"]>) => void;
  onPatchMenu: (menu: MenuConfig) => void;
  /** Plan menu-item limit (`null` = unlimited); from lib/mock/plans.ts. */
  menuItemLimit: number | null;
  highlight: string | null;
}) {
  const menu = config.menu;
  // MOCK ONLY, replaced in Stage 4: the dish photos live in IndexedDB, so they
  // are read after mount (the server render and hydration show no photo).
  const photos = useMenuPhotos(slug, menuPhotoRefs(menu));
  const namedCount = namedMenuItemCount(menu);
  const atItemLimit = menuItemLimit !== null && namedCount >= menuItemLimit;
  const overLimit = menuItemLimit !== null && namedCount > menuItemLimit;
  const atCategoryLimit = menu.categories.length >= MAX_MENU_CATEGORIES;

  // Two ways to publish a menu (PRD 5.5.6): upload the whole printed menu as
  // it is, or type the items manually. An empty menu opens on upload.
  const [entryMode, setEntryMode] = useState<"upload" | "manual">(() =>
    menu.document ? "upload" : menu.categories.length > 0 ? "manual" : "upload",
  );
  // The editor starts empty and loads the saved page after mount. Follow the
  // saved state: an uploaded menu on the upload tab, typed items on the
  // manual builder.
  useEffect(() => {
    if (menu.document) setEntryMode("upload");
    else if (menu.categories.length > 0) setEntryMode("manual");
  }, [menu.categories.length, menu.document]);
  const [docBusy, setDocBusy] = useState(false);
  const [docError, setDocError] = useState<string | null>(null);
  const [menuStatus, setMenuStatus] = useState<string | null>(null);

  /** Every menu patch keeps the uploaded document unless it changes it. */
  function patchMenu(patch: Partial<MenuConfig>) {
    onPatchMenu({ ...menu, ...patch });
  }

  function updateCategory(index: number, patch: Partial<MenuCategory>) {
    patchMenu({
      categories: menu.categories.map((category, i) =>
        i === index ? { ...category, ...patch } : category,
      ),
    });
  }

  function removeCategory(index: number) {
    patchMenu({
      categories: menu.categories.filter((_, i) => i !== index),
    });
  }

  function addCategory() {
    patchMenu({
      categories: [...menu.categories, { name: "", items: [] }],
    });
  }

  function setItemImage(
    categoryIndex: number,
    itemIndex: number,
    image: MenuImage | null,
  ) {
    const category = menu.categories[categoryIndex];
    if (!category?.items[itemIndex]) return;
    updateCategory(categoryIndex, {
      items: category.items.map((row, i) =>
        i === itemIndex ? { ...row, image } : row,
      ),
    });
  }

  function addItem(categoryIndex: number) {
    const category = menu.categories[categoryIndex];
    updateCategory(categoryIndex, {
      items: [
        ...category.items,
        { name: "", price: "", details: "", tag: null, sold_out: false },
      ],
    });
  }

  async function handleMenuFile(file: File) {
    const problem = menuDocumentError(file);
    if (problem) {
      setDocError(problem);
      setMenuStatus(null);
      return;
    }
    setDocError(null);
    setDocBusy(true);
    try {
      const stored = await fileToMenuDocument(file);
      if (!(await saveMenuDocument(slug, stored))) {
        setDocError(
          "This file could not be stored in the browser. Try a smaller file.",
        );
        return;
      }
      patchMenu({ document: { name: stored.name, kind: stored.kind } });
      setMenuStatus(
        `${stored.name} uploaded. Customers now see the whole menu exactly as it is.`,
      );
    } catch (error) {
      setDocError(
        error instanceof Error ? error.message : "That file could not be read.",
      );
    } finally {
      setDocBusy(false);
    }
  }

  async function removeMenuFile() {
    setDocBusy(true);
    setDocError(null);
    await clearMenuDocument(slug);
    setDocBusy(false);
    patchMenu({ document: null });
    setMenuStatus("Uploaded menu removed. Customers will not see it.");
  }

  return (
    <EditorItemRow
      id="row-menu"
      icon={<ListIcon size={18} />}
      name={menuLabel(businessType)}
      badge={null}
      on={config.buttons.menu.on}
      onToggle={(next) =>
        onPatchButtons({ menu: { ...config.buttons.menu, on: next } })
      }
      highlight={highlight === "row-menu"}
    >
      <div className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-[12px] text-ink-muted">
            Items {namedCount}
            {menuItemLimit !== null ? ` / ${limitLabel(menuItemLimit)}` : ""}
            {menu.document ? " · Uploaded menu" : ""}
          </p>
          {overLimit ? (
            <p className="text-[12px] font-medium text-red-700">
              Over your plan limit: upgrade or remove items ({namedCount} of{" "}
              {menuItemLimit}).
            </p>
          ) : null}
        </div>

        {atItemLimit && !overLimit ? (
          <p className="text-[12px] text-ink-muted">
            Item limit reached. Upgrade for more items.
          </p>
        ) : null}

        {/* One way at a time: while a menu file is uploaded, customers see only
            its pages, so the typed builder stays out of the way until the
            upload is removed. */}
        {menu.document ? null : (
        <div
          role="group"
          aria-label="How to add your menu"
          className="grid grid-cols-2 gap-1 rounded-control bg-surface-muted p-1"
        >
          <button
            type="button"
            aria-pressed={entryMode === "upload"}
            onClick={() => setEntryMode("upload")}
            className={`inline-flex h-9 items-center justify-center gap-1.5 rounded-control text-[13px] font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-blue ${
              entryMode === "upload"
                ? "bg-white text-ink shadow-soft"
                : "text-ink-muted hover:text-ink"
            }`}
          >
            <UploadIcon size={15} />
            Upload menu
          </button>
          <button
            type="button"
            aria-pressed={entryMode === "manual"}
            onClick={() => setEntryMode("manual")}
            className={`inline-flex h-9 items-center justify-center gap-1.5 rounded-control text-[13px] font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-blue ${
              entryMode === "manual"
                ? "bg-white text-ink shadow-soft"
                : "text-ink-muted hover:text-ink"
            }`}
          >
            Type manually
          </button>
        </div>
        )}

        {menuStatus ? (
          <p
            role="status"
            className="rounded-control bg-emerald-50 px-3 py-2 text-[12px] text-emerald-800"
          >
            {menuStatus}
          </p>
        ) : null}

        {entryMode === "upload" || menu.document ? (
          <div className="rounded-card border border-black/10 bg-surface-muted/50 p-4">
            <div className="flex items-start gap-3">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-white text-brand-blue shadow-soft">
                <UploadIcon size={18} />
              </span>
              <div className="min-w-0">
                <p className="text-[13px] font-medium text-ink">
                  Show your menu exactly as it is
                </p>
                <p className="mt-1 text-[12px] text-ink-muted">
                  Upload your menu as a PDF or a photo. Each PDF page becomes a
                  clear, full-width image, so customers see the whole menu with
                  no PDF toolbar or download bar — nothing is split into items,
                  re-ordered or rewritten.
                </p>
              </div>
            </div>

            <input
              id="menu-document-input"
              type="file"
              accept="application/pdf,.pdf,image/png,image/jpeg,image/webp"
              className="sr-only"
              onChange={(event) => {
                const file = event.target.files?.[0];
                event.target.value = "";
                if (file) void handleMenuFile(file);
              }}
            />

            {menu.document ? (
              <div className="mt-3 rounded-control border border-black/10 bg-white p-3">
                <p className="truncate text-[13px] font-medium text-ink">
                  {menu.document.name}
                </p>
                <p className="mt-1 text-[12px] text-emerald-700">
                  Uploaded — customers see these pages only. Typed items are not
                  shown while a file is uploaded.
                </p>
                <div className="mt-2 flex flex-wrap items-center gap-2">
                  <label
                    htmlFor="menu-document-input"
                    className="inline-flex h-9 cursor-pointer items-center rounded-control border border-black/15 bg-white px-3 text-[13px] font-medium text-ink hover:bg-surface-muted focus-within:ring-2 focus-within:ring-brand-blue"
                  >
                    Replace file
                  </label>
                  <button
                    type="button"
                    onClick={() => void removeMenuFile()}
                    disabled={docBusy}
                    className="inline-flex h-9 items-center rounded-control px-2 text-[13px] font-medium text-red-700 underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-blue disabled:opacity-60"
                  >
                    Remove
                  </button>
                </div>
              </div>
            ) : (
              <label
                htmlFor="menu-document-input"
                className={`mt-3 inline-flex h-10 cursor-pointer items-center gap-2 rounded-control bg-brand-blue px-4 text-[13px] font-medium text-white hover:bg-brand-navy focus-within:ring-2 focus-within:ring-brand-blue focus-within:ring-offset-2 ${
                  docBusy ? "pointer-events-none opacity-60" : ""
                }`}
              >
                <UploadIcon size={16} />
                {docBusy ? "Uploading…" : "Upload menu PDF or photo"}
              </label>
            )}

            {docError ? (
              <p role="alert" className="mt-2 text-[12px] text-red-700">
                {docError}
              </p>
            ) : null}

            <p className="mt-2 text-[12px] text-ink-muted">
              PDF, PNG, JPG or WebP up to{" "}
              {Math.round(MAX_MENU_DOCUMENT_BYTES / (1024 * 1024))} MB. The
              uploaded file does not use your plan’s menu-item slots.
            </p>
            <p className="mt-1 text-[12px] text-ink-muted">
              {menu.document
                ? "Prefer to list items one at a time? Remove the uploaded file and switch to “Type manually” — nothing is deleted before that."
                : "Prefer to list items yourself? Switch to “Type manually”."}
            </p>
          </div>
        ) : (
          <>
        <Input
          label="Title"
          value={config.buttons.menu.title}
          maxLength={40 /* PRD 5.5.6: title max 40 */}
          onChange={(event) =>
            onPatchButtons({
              menu: { ...config.buttons.menu, title: event.target.value },
            })
          }
          hint={`Shown as “${menuLabel(businessType)}” when empty.`}
        />

        {namedCount === 0 ? (
          <p className="text-[12px] text-ink-muted">
            {menu.document
              ? "Add items here if you also want a typed list under the uploaded menu."
              : "The Menu button stays hidden until you add at least one item or upload your menu."}
          </p>
        ) : (
          <p className="text-[12px] text-ink-muted">
            Add a price to each item to let guests order from a table. Items without a price show
            “Ask staff” and cannot be added to a cart.
          </p>
        )}

        {menu.categories.map((category, categoryIndex) => (
          <div
            key={categoryIndex}
            className="rounded-card border border-black/10 bg-surface-muted/50 p-3"
          >
            <div className="flex items-end gap-2">
              <div className="min-w-0 flex-1">
                <Input
                  label={`List ${categoryIndex + 1} name`}
                  value={category.name}
                  maxLength={MAX_MENU_CATEGORY_NAME_LENGTH /* PRD 5.5.6: 40 */}
                  onChange={(event) =>
                    updateCategory(categoryIndex, { name: event.target.value })
                  }
                />
              </div>
              <button
                type="button"
                aria-label={`Remove list ${categoryIndex + 1}`}
                onClick={() => removeCategory(categoryIndex)}
                className="inline-flex h-10 items-center rounded-control border border-black/15 bg-white px-3 text-[13px] font-medium text-red-700 hover:bg-surface-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-blue"
              >
                Remove list
              </button>
            </div>

            <div className="mt-3 flex flex-col gap-3">
              {category.items.map((item, itemIndex) => (
                <MenuItemEditor
                  key={itemIndex}
                  slug={slug}
                  item={item}
                  photoSrc={
                    isValidMenuImage(item.image)
                      ? photos[item.image.key]
                      : undefined
                  }
                  onImage={(image) =>
                    setItemImage(categoryIndex, itemIndex, image)
                  }
                  onChange={(patch) =>
                    updateCategory(categoryIndex, {
                      items: category.items.map((row, i) =>
                        i === itemIndex ? { ...row, ...patch } : row,
                      ),
                    })
                  }
                  onRemove={() =>
                    updateCategory(categoryIndex, {
                      items: category.items.filter((_, i) => i !== itemIndex),
                    })
                  }
                />
              ))}
            </div>

            <div className="mt-3">
              <button
                type="button"
                disabled={atItemLimit}
                onClick={() => addItem(categoryIndex)}
                className="inline-flex h-10 items-center rounded-control border border-black/15 bg-white px-3 text-[13px] font-medium text-ink hover:bg-surface-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-blue disabled:cursor-not-allowed disabled:opacity-60"
              >
                Add item
              </button>
            </div>
          </div>
        ))}

        <div>
          <button
            type="button"
            disabled={atCategoryLimit}
            onClick={addCategory}
            className="inline-flex h-10 items-center rounded-control border border-black/15 bg-white px-3 text-[13px] font-medium text-ink hover:bg-surface-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-blue disabled:cursor-not-allowed disabled:opacity-60"
          >
            Add category
          </button>
          {atCategoryLimit ? (
            <p className="mt-2 text-[12px] text-ink-muted">
              You can add up to {MAX_MENU_CATEGORIES} lists.
            </p>
          ) : null}
        </div>
          </>
        )}
      </div>

    </EditorItemRow>
  );
}

/** One menu item: name + price always, the rest behind "Add details (optional)". */
function MenuItemEditor({
  slug,
  item,
  photoSrc,
  onChange,
  onRemove,
  onImage,
}: {
  /** Slug of the page being edited; photos are stored per slug. */
  slug: string;
  item: MenuItem;
  /** Data URL of the saved photo, read back from the browser store. */
  photoSrc: string | undefined;
  onChange: (patch: Partial<MenuItem>) => void;
  onRemove: () => void;
  onImage: (image: MenuImage | null) => void;
}) {
  // Shown after "Add photo" is pressed on an unnamed item; hides once named.
  const [nameHint, setNameHint] = useState(false);
  const hasName = item.name.trim().length > 0;
  const image = isValidMenuImage(item.image) ? item.image : null;
  const photoInputId = useId();
  const [photoBusy, setPhotoBusy] = useState(false);
  const [photoError, setPhotoError] = useState<string | null>(null);
  // The photo just picked, so it shows before the read-back from storage.
  const [pickedSrc, setPickedSrc] = useState<string | null>(null);
  const previewSrc = image ? (pickedSrc ?? photoSrc ?? null) : null;

  async function handlePhotoFile(file: File) {
    if (!hasName) {
      setNameHint(true);
      return;
    }
    const problem = menuPhotoFileError(file);
    if (problem) {
      setPhotoError(problem);
      return;
    }
    setNameHint(false);
    setPhotoError(null);
    setPhotoBusy(true);
    try {
      const photo = await fileToMenuPhoto(file);
      if (!(await saveMenuPhoto(slug, photo.image.key, photo.src))) {
        setPhotoError(
          "This photo could not be stored in the browser. Try a smaller one.",
        );
        return;
      }
      setPickedSrc(photo.src);
      onImage(photo.image);
    } catch (error) {
      setPhotoError(
        error instanceof Error
          ? error.message
          : "That photo could not be read. Try another one.",
      );
    } finally {
      setPhotoBusy(false);
    }
  }

  async function removePhoto() {
    if (image) await deleteMenuPhoto(slug, image.key);
    setPickedSrc(null);
    setPhotoError(null);
    onImage(null);
  }
  // A saved item with any detail opens expanded; a fresh one stays collapsed.
  const [detailsOpen, setDetailsOpen] = useState(
    () => Boolean(item.details || item.tag || item.sold_out),
  );

  return (
    <div className="rounded-control border border-black/10 bg-white p-3">
      <div className="flex flex-wrap items-start gap-2">
        <div className="min-w-[150px] flex-1">
          <Input
            label="Item name"
            value={item.name}
            maxLength={MAX_MENU_ITEM_NAME_LENGTH /* PRD 5.5.6: 60 */}
            onChange={(event) => onChange({ name: event.target.value })}
          />
        </div>
        <div className="w-28 shrink-0">
          <Input
            label="Price (optional)"
            value={item.price}
            maxLength={MAX_MENU_ITEM_PRICE_LENGTH /* PRD 5.5.6: 20, free text */}
            onChange={(event) => onChange({ price: event.target.value })}
          />
        </div>
        <button
          type="button"
          aria-label={`Remove ${item.name.trim() || "item"}`}
          onClick={onRemove}
          className="mt-[26px] flex h-10 w-10 shrink-0 items-center justify-center rounded-control border border-black/15 bg-white text-ink-muted hover:bg-surface-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-blue"
        >
          <CloseIcon size={16} />
        </button>
      </div>

      <div className="mt-3 flex items-start gap-3">
        <div className="flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded-control border border-black/10 bg-surface-muted text-ink-muted">
          {image && previewSrc ? (
            <MenuPhoto src={previewSrc} name={item.name} />
          ) : (
            <PhotoIcon size={20} />
          )}
        </div>
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <input
              id={photoInputId}
              type="file"
              accept="image/png,image/jpeg,image/webp"
              className="sr-only"
              onChange={(event) => {
                const file = event.target.files?.[0];
                event.target.value = "";
                if (file) void handlePhotoFile(file);
              }}
            />
            <label
              htmlFor={photoInputId}
              className={`inline-flex h-9 items-center rounded-control border border-black/15 bg-white px-3 text-[13px] font-medium text-ink hover:bg-surface-muted focus-within:ring-2 focus-within:ring-brand-blue ${
                photoBusy ? "pointer-events-none opacity-60" : "cursor-pointer"
              }`}
            >
              {photoBusy
                ? "Adding photo…"
                : image
                  ? "Change photo"
                  : "Add photo"}
            </label>
            {image ? (
              <button
                type="button"
                onClick={() => void removePhoto()}
                className="inline-flex h-9 items-center rounded-control px-2 text-[13px] font-medium text-red-700 underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-blue"
              >
                Remove photo
              </button>
            ) : null}
          </div>
          <p className="mt-1 text-[12px] text-ink-muted">
            Optional. JPG, PNG or WebP, at least {MIN_MENU_PHOTO_WIDTH} ×{" "}
            {MIN_MENU_PHOTO_HEIGHT} pixels, up to{" "}
            {Math.round(MAX_MENU_PHOTO_BYTES / (1024 * 1024))} MB.
          </p>
        </div>
      </div>
      {photoError ? (
        <p role="alert" className="mt-2 text-[12px] text-red-700">
          {photoError}
        </p>
      ) : null}
      {nameHint && !hasName ? (
        <p role="alert" className="mt-2 text-[12px] text-red-700">
          Enter an item name first, so the photo matches the dish.
        </p>
      ) : null}

      {detailsOpen ? (
        <div className="mt-3 flex flex-col gap-3">
          <Input
            label="What's in it (optional)"
            value={item.details}
            maxLength={MAX_MENU_ITEM_DETAILS_LENGTH /* PRD 5.5.6: 160 */}
            onChange={(event) => onChange({ details: event.target.value })}
          />
          <Select
            label="Tag (optional)"
            value={item.tag ?? ""}
            onChange={(event) =>
              onChange({
                tag: (event.target.value || null) as MenuTag | null,
              })
            }
          >
            {TAG_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </Select>
          {/* "Mark sold out" reuses the ONE Activate control (ui-spec 2.5). */}
          <div className="flex items-center justify-between gap-3">
            <span className="text-[13px] text-ink">Mark sold out</span>
            <ActivateButton
              on={item.sold_out}
              name="Mark sold out"
              onToggle={(next) => onChange({ sold_out: next })}
            />
          </div>
          <button
            type="button"
            onClick={() => setDetailsOpen(false)}
            className="w-fit text-[12px] font-medium text-brand-blue underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-blue"
          >
            Hide details
          </button>
        </div>
      ) : (
        <button
          type="button"
          onClick={() => setDetailsOpen(true)}
          className="mt-2 text-[12px] font-medium text-brand-blue underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-blue"
        >
          Add details (optional)
        </button>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Hours and contact (PRD 5.5.7): phone, address, weekly hours, note.
// ---------------------------------------------------------------------------

export function HoursRow({
  hours,
  onPatchHours,
  highlight,
}: {
  hours: PageConfig["buttons"]["hours"];
  onPatchHours: (patch: Partial<PageConfig["buttons"]["hours"]>) => void;
  highlight: string | null;
}) {
  const needsContact = !hours.phone.trim() && !hours.address.trim();

  function setDay(day: Weekday, next: DayHours) {
    onPatchHours({ week: { ...hours.week, [day]: next } });
  }

  return (
    <EditorItemRow
      id="row-hours"
      icon={<ClockIcon size={18} />}
      name="Hours and contact"
      badge={null}
      on={hours.on}
      onToggle={(next) => onPatchHours({ on: next })}
      helper="Customers see “Open now” or “Closed” using your time zone."
      highlight={highlight === "row-hours"}
    >
      <div className="flex flex-col gap-3">
        <div className="grid gap-3 sm:grid-cols-2">
          <Input
            label="Phone number"
            value={hours.phone}
            maxLength={16 /* 15 digits + optional leading + */}
            inputMode="tel"
            onChange={(event) => onPatchHours({ phone: event.target.value })}
            error={phoneError(hours.phone)}
          />
          <Input
            label="Address"
            value={hours.address}
            maxLength={MAX_MAPS_ADDRESS_LENGTH /* security 4C: 200 */}
            onChange={(event) => onPatchHours({ address: event.target.value })}
            error={addressError(hours.address)}
          />
        </div>
        {needsContact ? (
          <p className="text-[12px] text-ink-muted">
            Add a phone number or an address so customers can reach you.
          </p>
        ) : null}

        <fieldset>
          <legend className="text-[13px] font-medium">Weekly hours</legend>
          <div className="mt-2 flex flex-col gap-2">
            {WEEKDAY_ORDER.map((day) => (
              <DayHoursRow
                key={day}
                day={day}
                value={hours.week[day]}
                onChange={(next) => setDay(day, next)}
              />
            ))}
          </div>
        </fieldset>

        <Input
          label="Note (optional)"
          value={hours.note}
          maxLength={MAX_HOURS_NOTE_LENGTH /* PRD 5.5.7: 100 */}
          onChange={(event) => onPatchHours({ note: event.target.value })}
          error={hoursNoteError(hours.note)}
          hint="For example: Closed on public holidays."
        />
      </div>
    </EditorItemRow>
  );
}

/** One weekday: two time inputs per range (up to two ranges) or Closed. */
function DayHoursRow({
  day,
  value,
  onChange,
}: {
  day: Weekday;
  value: DayHours;
  onChange: (next: DayHours) => void;
}) {
  const ranges = value.ranges;

  function patchRange(index: number, patch: Partial<DayHours["ranges"][number]>) {
    onChange({
      ...value,
      ranges: ranges.map((range, i) =>
        i === index ? { ...range, ...patch } : range,
      ),
    });
  }

  function removeRange(index: number) {
    onChange({ ...value, ranges: ranges.filter((_, i) => i !== index) });
  }

  return (
    <div className="flex flex-col gap-2 rounded-control border border-black/10 bg-white px-3 py-2 sm:flex-row sm:items-center">
      <span className="w-20 shrink-0 text-[13px] text-ink">
        {WEEKDAY_LABELS[day]}
      </span>

      {value.closed ? (
        <span className="text-[13px] text-ink-muted">Closed</span>
      ) : (
        <div className="flex flex-wrap items-center gap-2">
          {ranges.map((range, index) => (
            <span key={index} className="flex items-center gap-1">
              <input
                type="time"
                aria-label={`${WEEKDAY_LABELS[day]} open time ${index + 1}`}
                value={range.open}
                onChange={(event) =>
                  patchRange(index, { open: event.target.value })
                }
                className="h-9 rounded-control border border-black/20 bg-white px-2 text-[13px] text-ink outline-none focus-visible:ring-2 focus-visible:ring-brand-blue"
              />
              <span aria-hidden="true" className="text-ink-muted">
                –
              </span>
              <input
                type="time"
                aria-label={`${WEEKDAY_LABELS[day]} close time ${index + 1}`}
                value={range.close}
                onChange={(event) =>
                  patchRange(index, { close: event.target.value })
                }
                className="h-9 rounded-control border border-black/20 bg-white px-2 text-[13px] text-ink outline-none focus-visible:ring-2 focus-visible:ring-brand-blue"
              />
              {ranges.length > 1 ? (
                <button
                  type="button"
                  aria-label={`Remove hours ${index + 1} for ${WEEKDAY_LABELS[day]}`}
                  onClick={() => removeRange(index)}
                  className="flex h-8 w-8 items-center justify-center rounded-control text-ink-muted hover:bg-surface-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-blue"
                >
                  <CloseIcon size={14} />
                </button>
              ) : null}
            </span>
          ))}
          {ranges.length < 2 ? (
            <button
              type="button"
              onClick={() =>
                onChange({
                  ...value,
                  ranges: [...ranges, { open: "09:00", close: "21:00" }],
                })
              }
              className="text-[12px] font-medium text-brand-blue underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-blue"
            >
              Add hours
            </button>
          ) : null}
        </div>
      )}

      <label className="flex items-center gap-2 text-[12px] text-ink-muted sm:ml-auto">
        <input
          type="checkbox"
          checked={value.closed}
          onChange={(event) =>
            onChange({ ...value, closed: event.target.checked })
          }
          className="h-4 w-4 rounded border-black/30 text-brand-blue focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-blue"
        />
        Closed
      </label>
    </div>
  );
}
