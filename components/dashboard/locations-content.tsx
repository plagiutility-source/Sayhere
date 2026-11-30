"use client";

/**
 * `/locations` (PRD.md 5 and 5.3, business-rules.md 1 and 9).
 *
 * Every location is a real `review_pages` row: the list comes from the server,
 * adding a location inserts a row with its own permanent slug, and regenerating
 * a review link updates that row in place. The database trigger enforces the
 * plan's location limit and RLS limits writes to owners and admins. The PNG/PDF/
 * SVG download buttons are still disabled until later stages.
 */

import { useRouter } from "next/navigation";
import { useState } from "react";
import { getBrandTheme, type BrandTheme } from "@/lib/brand/theme";
import { Input } from "@/components/input";
import {
  reviewUrlFor,
  shortLink,
  type MockLocation,
} from "@/lib/mock/locations";
import { useOrigin } from "@/lib/use-origin";
import { limitLabel } from "@/lib/mock/plans";
import type { LocationsBusiness, LocationsData } from "@/lib/supabase/screens";
import { createLocation, saveLocationReviewLink } from "@/lib/supabase/writes";
import { CategoryLockBadge } from "@/components/category/category-lock-badge";
import { QrPrintDialog } from "./qr-print-dialog";
import { ReceptionQr } from "./reception-qr";
import { normalizeCategory } from "@/lib/category/features";
import { validateGoogleReviewUrl } from "@/lib/validation";
import { CopyButton } from "./copy-button";
import { DownloadIcon, PlusIcon } from "./icons";
import { Modal } from "./modal";

/**
 * The location-name limit is not specified in the docs; the closest defined
 * limit is the 4A business name (100). Using it literally and logged as an
 * open question in PROGRESS.md.
 */
const MAX_LOCATION_NAME_LENGTH = 100;

export function LocationsContent({ data }: { data: LocationsData }) {
  const router = useRouter();
  // The public URL a real customer opens; `""` until the client knows the origin.
  const origin = useOrigin();
  const business = data.business;
  const theme = getBrandTheme(business);

  const [locations, setLocations] = useState<MockLocation[]>(data.locations);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const selected = locations.find((row) => row.id === selectedId) ?? locations[0];

  // The limit comes from the business row, because that is what the database
  // trigger enforces. Deriving it from the plan catalogue meant the UI could
  // disagree with the server (and hardcoded "1 location" in the copy).
  const locationLimit = data.locationLimit;
  const atLimit = locations.length >= locationLimit;
  const limitText = `${limitLabel(locationLimit)} ${locationLimit === 1 ? "location" : "locations"}`;

  const [addOpen, setAddOpen] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  function handleAdded(location: MockLocation) {
    setLocations((current) => [...current, location]);
    setSelectedId(location.id);
    setAddOpen(false);
    setNotice(
      `Location added. It has its own review link and the new slug ${location.slug}.`,
    );
    router.refresh();
  }

  return (
    <div>
      <header className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
        <div className="min-w-0">
          <h1 className="text-[20px] font-medium leading-[1.3] text-ink">
            Locations
          </h1>
          <p className="mt-1 text-[13px] text-ink-muted">
            Every location has its own permanent short link and QR code.
          </p>
        </div>

        <div className="flex flex-col items-start gap-2 lg:items-end">
          <button
            type="button"
            disabled={atLimit}
            onClick={() => setAddOpen(true)}
            title={atLimit ? `Your plan includes ${limitText}.` : undefined}
            className="inline-flex h-10 items-center gap-2 rounded-control bg-brand-blue px-3 text-[13px] font-medium text-white hover:bg-brand-navy focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-blue focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50"
          >
            <PlusIcon size={16} />
            Add location
          </button>
          {atLimit ? (
            <p className="text-[12px] text-ink-muted">
              Your plan includes {limitText}.
            </p>
          ) : (
            <p className="text-[12px] text-ink-muted">
              {locations.length} of {limitText} used
            </p>
          )}
        </div>
      </header>

      {notice ? (
        <p
          role="status"
          className="mt-4 rounded-card border border-brand-green/30 bg-brand-green/10 px-4 py-3 text-[13px] text-brand-green-deep"
        >
          {notice}
        </p>
      ) : null}

      <div className="mt-6 grid gap-6 lg:grid-cols-[minmax(0,1fr)_360px]">
        <section aria-labelledby="locations-heading">
          <h2
            id="locations-heading"
            className="text-[13px] font-medium text-ink"
          >
            Your locations
          </h2>
          <ul className="mt-3 flex flex-col gap-3">
            {locations.map((location) => {
              const isSelected = selected?.id === location.id;
              return (
                <li
                  key={location.id}
                  className={`rounded-card border bg-white p-4 shadow-soft ${
                    isSelected ? "border-brand-blue" : "border-black/10"
                  }`}
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-[13px] font-medium text-ink">
                        {location.location_name}
                      </p>
                      <p className="mt-1 break-all text-[13px] text-ink-muted">
                        {origin
                          ? `${origin}/r/${location.slug}`
                          : `/r/${location.slug}`}
                      </p>
                      <p className="mt-1 text-[12px] text-ink-muted">
                        Scans this cycle: {location.scans_used}
                      </p>
                    </div>
                    <div className="flex shrink-0 items-center gap-2">
                      <span
                        className={`inline-flex items-center rounded-pill px-2 py-1 text-[11px] font-medium ${
                          location.is_active
                            ? "bg-brand-green/10 text-brand-green-deep"
                            : "bg-surface-muted text-ink-muted"
                        }`}
                      >
                        {location.is_active ? "Active" : "Inactive"}
                      </span>
                      <button
                        type="button"
                        onClick={() => setSelectedId(location.id)}
                        aria-pressed={isSelected}
                        className="inline-flex h-9 items-center rounded-control border border-black/15 bg-white px-3 text-[13px] font-medium text-ink hover:bg-surface-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-blue focus-visible:ring-offset-2"
                      >
                        {isSelected ? "Showing review links" : "Review links"}
                      </button>
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
        </section>

        {selected ? (
          <aside
            aria-labelledby="review-links-heading"
            className="lg:sticky lg:top-20 lg:self-start"
          >
            <h2
              id="review-links-heading"
              className="text-[13px] font-medium text-ink"
            >
              Review links
            </h2>
            <p className="mt-1 text-[12px] text-ink-muted">
              {selected.location_name}
            </p>
            {/* Keyed by location so the field re-initialises when the owner
                switches locations. */}
            <ReviewLinksPanel
              key={selected.id}
              location={selected}
              business={business}
              theme={theme}
              googleReviewUrl={business.google_review_url}
              onRegenerated={(googleReviewUrl) => {
                setLocations((current) =>
                  current.map((row) =>
                    row.id === selected.id
                      ? { ...row, google_review_url: googleReviewUrl }
                      : row,
                  ),
                );
                router.refresh();
              }}
            />
          </aside>
        ) : null}
      </div>

      <AddLocationDialog
        open={addOpen}
        businessId={business.id}
        category={business.business_category}
        onClose={() => setAddOpen(false)}
        onAdded={handleAdded}
      />
    </div>
  );
}

function ReviewLinksPanel({
  location,
  business,
  theme,
  googleReviewUrl,
  onRegenerated,
}: {
  location: MockLocation;
  /** The owner's business: name, tagline and type go on the printed card. */
  business: LocationsBusiness;
  theme: BrandTheme;
  /** Business-level fallback link (the business's Google review link). */
  googleReviewUrl: string;
  /** Called with the saved link after the row is updated. */
  onRegenerated: (googleReviewUrl: string) => void;
}) {
  const [linkValue, setLinkValue] = useState(() =>
    reviewUrlFor(location, googleReviewUrl),
  );
  const [linkError, setLinkError] = useState<string | null>(null);
  const [linkStatus, setLinkStatus] = useState<string | null>(null);
  const [printOpen, setPrintOpen] = useState(false);
  const [saving, setSaving] = useState(false);

  // The absolute URL is what actually opens for a customer and what the QR
  // encodes. The old `syehere.co/<slug>` text was display-only, so copying it
  // handed owners a link that did not work.
  const origin = useOrigin();
  const publicPath = `/r/${location.slug}`;
  const publicUrl = origin ? `${origin}${publicPath}` : publicPath;

  async function handleRegenerate() {
    const trimmed = linkValue.trim();
    if (!trimmed) {
      setLinkError("Paste your Google review link.");
      setLinkStatus(null);
      return;
    }
    const message = validateGoogleReviewUrl(trimmed);
    if (message) {
      setLinkError(message);
      setLinkStatus(null);
      return;
    }

    setSaving(true);
    const result = await saveLocationReviewLink(location.id, trimmed);
    setSaving(false);
    if (!result.ok) {
      setLinkError(result.message);
      setLinkStatus(null);
      return;
    }

    setLinkError(null);
    setLinkStatus(
      "Review link updated in place — the slug and your printed QR code stay the same.",
    );
    onRegenerated(trimmed);
  }

  return (
    <div className="mt-3 flex flex-col gap-4 rounded-card border border-black/10 bg-white p-4 shadow-soft">
      <div>
        <Input
          label="Google review link"
          value={linkValue}
          maxLength={2048}
          onChange={(event) => {
            setLinkValue(event.target.value);
            setLinkError(null);
            setLinkStatus(null);
          }}
          hint="Regenerate updates this link in place — your slug and printed QR code never change."
          error={linkError ?? undefined}
        />
        <button
          type="button"
          onClick={() => void handleRegenerate()}
          disabled={saving}
          className="mt-3 inline-flex h-10 items-center rounded-control border border-black/15 bg-white px-3 text-[13px] font-medium text-ink hover:bg-surface-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-blue focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {saving ? "Saving…" : "Regenerate"}
        </button>
        <p role="status" aria-live="polite" className="mt-2 text-[12px] text-ink-muted">
          {linkStatus ?? ""}
        </p>
      </div>

      <div className="flex flex-col items-center gap-2 border-t border-black/10 pt-4">
        {/* Every business type and plan gets a scannable code: the review page
            is the core product, so this is not tied to table/room ordering. */}
        <div
          className="w-40 rounded-card border bg-white p-2"
          style={{ borderColor: theme.primary }}
        >
          <ReceptionQr slug={location.slug} />
        </div>
        <p className="text-center text-[12px] text-ink-muted">
          Scan to open your customer page. The QR stays the same after any
          edit — it points at the slug.
        </p>
        <button
          type="button"
          onClick={() => setPrintOpen(true)}
          className="mt-1 inline-flex h-9 items-center rounded-control bg-brand-blue px-3 text-[13px] font-medium text-white hover:bg-brand-navy focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-blue focus-visible:ring-offset-2"
        >
          Print QR
        </button>
      </div>

      <div className="flex flex-col gap-3 border-t border-black/10 pt-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="min-w-0">
            <p className="text-[12px] text-ink-muted">
              Your review link — share it anywhere
            </p>
            {/* Owners only need the short branded link in the UI; the full
                working URL is what opens and what Copy puts on the clipboard. */}
            <a
              href={publicUrl}
              target="_blank"
              rel="noreferrer"
              title={publicUrl}
              className="mt-0.5 block truncate text-[13px] font-medium text-brand-blue hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-blue"
            >
              {shortLink(location.slug)}
            </a>
          </div>
          <CopyButton value={publicUrl} label="Copy review link" />
        </div>
      </div>

      <QrPrintDialog
        open={printOpen}
        onClose={() => setPrintOpen(false)}
        businessName={business.name}
        tagline={business.tagline}
        businessType={business.business_type}
        logoUrl={business.logo_url}
        theme={theme}
        url={origin ? `${origin}${publicPath}` : ""}
      />

      <div className="border-t border-black/10 pt-4">
        <p className="text-[12px] text-ink-muted">Download</p>
        <div className="mt-2 flex flex-wrap gap-2">
          {["PNG", "PDF", "SVG"].map((format) => (
            <button
              key={format}
              type="button"
              disabled
              title="Coming in a later stage"
              className="inline-flex h-9 items-center gap-2 rounded-control border border-black/15 bg-white px-3 text-[13px] text-ink-muted disabled:cursor-not-allowed disabled:opacity-60"
            >
              <DownloadIcon size={16} />
              {format}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

function AddLocationDialog({
  open,
  businessId,
  category,
  onClose,
  onAdded,
}: {
  open: boolean;
  businessId: string;
  /** Inherited from the business; there is deliberately no choice here. */
  category: unknown;
  onClose: () => void;
  onAdded: (location: MockLocation) => void;
}) {
  const [name, setName] = useState("");
  const [url, setUrl] = useState("");
  const [errors, setErrors] = useState<{ name?: string; url?: string }>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  async function handleSubmit() {
    const nextErrors: { name?: string; url?: string } = {};
    const trimmedName = name.trim();
    if (!trimmedName) {
      nextErrors.name = "Enter a location name.";
    } else if (trimmedName.length > MAX_LOCATION_NAME_LENGTH) {
      nextErrors.name = `Keep the name under ${MAX_LOCATION_NAME_LENGTH} characters.`;
    }
    const trimmedUrl = url.trim();
    if (!trimmedUrl) {
      nextErrors.url = "Paste your Google review link.";
    } else {
      const message = validateGoogleReviewUrl(trimmedUrl);
      if (message) nextErrors.url = message;
    }
    setErrors(nextErrors);
    if (nextErrors.name || nextErrors.url) return;

    setSaving(true);
    const result = await createLocation(businessId, {
      location_name: trimmedName,
      google_review_url: trimmedUrl,
    });
    setSaving(false);
    if (!result.ok) {
      setSubmitError(result.message);
      return;
    }

    const location: MockLocation = {
      id: result.location.id,
      business_id: result.location.business_id,
      slug: result.location.slug,
      location_name: result.location.location_name ?? trimmedName,
      google_review_url: result.location.google_review_url,
      is_active: result.location.is_active ? 1 : 0,
      created_at: result.location.created_at,
      scans_used: 0,
    };
    setName("");
    setUrl("");
    setErrors({});
    setSubmitError(null);
    onAdded(location);
  }

  return (
    <Modal
      open={open}
      title="Add location"
      onClose={onClose}
      footer={
        <>
          <button
            type="button"
            onClick={onClose}
            className="inline-flex h-10 items-center rounded-control border border-black/15 bg-white px-3 text-[13px] font-medium text-ink hover:bg-surface-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-blue focus-visible:ring-offset-2"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={() => void handleSubmit()}
            disabled={saving}
            className="inline-flex h-10 items-center rounded-control bg-brand-blue px-3 text-[13px] font-medium text-white hover:bg-brand-navy focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-blue focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {saving ? "Adding…" : "Add location"}
          </button>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        {/* Category gate: a new location inherits the business category. */}
        <div className="flex flex-wrap items-center gap-2 rounded-control bg-surface-muted px-3 py-2">
          <span className="text-[12px] font-medium text-ink">
            Business category
          </span>
          <CategoryLockBadge category={normalizeCategory(category)} />
          <span className="text-[12px] text-ink-muted">
            Inherited. A location cannot choose its own category.
          </span>
        </div>
        <Input
          label="Location name"
          value={name}
          maxLength={MAX_LOCATION_NAME_LENGTH}
          placeholder="Brew and Bean — Lower Parel"
          onChange={(event) => {
            setName(event.target.value);
            setErrors((current) => ({ ...current, name: undefined }));
          }}
          error={errors.name}
        />
        <Input
          label="Google review link"
          value={url}
          maxLength={2048}
          placeholder="https://g.page/r/…/review"
          onChange={(event) => {
            setUrl(event.target.value);
            setErrors((current) => ({ ...current, url: undefined }));
          }}
          error={errors.url}
          hint="A new location gets its own slug and QR code."
        />
        {submitError ? (
          <p role="alert" className="text-[12px] text-red-700">
            {submitError}
          </p>
        ) : null}
      </div>
    </Modal>
  );
}
