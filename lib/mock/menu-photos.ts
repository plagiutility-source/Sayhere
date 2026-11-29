/**
 * MOCK ONLY, removed in Stage 4 when the photo lives in our storage.
 *
 * The owner's own photo for one menu item. Optional: an item without a photo
 * simply shows its name, price and details.
 *
 * The bytes are kept in IndexedDB (a photo does not fit the 100 KB page_config
 * record), and only a small reference — a random key plus the stored pixel size
 * — is written into `page_config.menu`. Customers only ever see the photo we
 * stored ourselves, never an owner-supplied URL (security 4C: no hotlinking).
 *
 * Stage 4: the photo goes to our bucket behind the authenticated save route and
 * this module is replaced by that API; nothing else changes.
 */

import type { MenuConfig, MenuImage } from "@/lib/mock/customer-page";
import { SLUG_PATTERN } from "@/lib/customer-page";
import { isValidMenuImage } from "@/lib/validation/page-config";

/**
 * Hard cap for one dish photo. A dish photo is small on a phone, so anything
 * past 2 MB is a phone-original that only makes the page slower to load.
 */
export const MAX_MENU_PHOTO_BYTES = 2 * 1024 * 1024; // 2 MB

/**
 * Smallest photo we accept. Below this a dish looks blurry on a phone and the
 * full-screen viewer has to stretch it. The shape is free: tall, square and
 * wide dishes are all fine as long as both sides are big enough.
 */
export const MIN_MENU_PHOTO_WIDTH = 600;
export const MIN_MENU_PHOTO_HEIGHT = 450;

/** Longest side we keep: sharp on a phone, without huge records. */
const MAX_STORED_SIDE = 1400;
const JPEG_QUALITY = 0.85;

/** Fired after this tab changes a photo, so open previews refresh. */
export const MENU_PHOTO_CHANGE_EVENT = "syehere:menu-photo-change";

const DB_NAME = "syehere.mock.menu-photos";
const DB_VERSION = 1;
const STORE_NAME = "photos";
const PHOTO_DATA_URL = /^data:image\/(?:png|jpeg|webp);base64,/;
const PHOTO_KEY = /^[a-z0-9-]{8,40}$/;

export type MenuPhotoFile = { name: string; size: number; type: string };

/** Why this file cannot be used as a dish photo, or null when it can. */
export function menuPhotoFileError(file: MenuPhotoFile): string | null {
  const looksLikeImage =
    /^image\/(?:png|jpeg|webp)$/.test(file.type) ||
    /\.(?:png|jpe?g|webp)$/i.test(file.name);
  if (!looksLikeImage) return "Choose a JPG, PNG or WebP photo.";
  if (file.size <= 0) return "That photo is empty.";
  if (file.size > MAX_MENU_PHOTO_BYTES) {
    return `Photos up to ${Math.round(MAX_MENU_PHOTO_BYTES / (1024 * 1024))} MB, please.`;
  }
  return null;
}

/** Why this pixel size is too small for a dish photo, or null when it is fine. */
export function menuPhotoSizeError(
  width: number,
  height: number,
): string | null {
  if (width < MIN_MENU_PHOTO_WIDTH || height < MIN_MENU_PHOTO_HEIGHT) {
    return `That photo is ${width} × ${height}. Use one of at least ${MIN_MENU_PHOTO_WIDTH} × ${MIN_MENU_PHOTO_HEIGHT} pixels so it looks sharp on a phone.`;
  }
  return null;
}

/** The photo references in one menu, so a screen can load only what it shows. */
export function menuPhotoRefs(menu: MenuConfig): MenuImage[] {
  return menu.categories.flatMap((category) =>
    category.items.flatMap((item) =>
      isValidMenuImage(item.image) ? [item.image] : [],
    ),
  );
}

function loadImage(file: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const image = new Image();
    image.onload = () => {
      URL.revokeObjectURL(url);
      resolve(image);
    };
    image.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("That photo could not be read. Try another one."));
    };
    image.src = url;
  });
}

/**
 * Reads a chosen photo, checks its real pixel size, shrinks it to a sensible
 * size and returns both the reference for `page_config` and the data URL to
 * store. Throws a message the editor can show as-is.
 */
export async function fileToMenuPhoto(
  file: File,
): Promise<{ image: MenuImage; src: string }> {
  const problem = menuPhotoFileError(file);
  if (problem) throw new Error(problem);
  const loaded = await loadImage(file);
  const width = loaded.naturalWidth;
  const height = loaded.naturalHeight;
  if (width <= 0 || height <= 0) {
    throw new Error("That photo could not be read. Try another one.");
  }
  const sizeProblem = menuPhotoSizeError(width, height);
  if (sizeProblem) throw new Error(sizeProblem);

  const scale = Math.min(1, MAX_STORED_SIDE / Math.max(width, height));
  const outWidth = Math.max(1, Math.round(width * scale));
  const outHeight = Math.max(1, Math.round(height * scale));
  const canvas = document.createElement("canvas");
  canvas.width = outWidth;
  canvas.height = outHeight;
  const context = canvas.getContext("2d");
  if (!context) {
    throw new Error("That photo could not be read. Try another one.");
  }
  context.fillStyle = "#ffffff";
  context.fillRect(0, 0, outWidth, outHeight);
  context.drawImage(loaded, 0, 0, outWidth, outHeight);
  const src = canvas.toDataURL("image/jpeg", JPEG_QUALITY);
  if (!PHOTO_DATA_URL.test(src)) {
    throw new Error("That photo could not be read. Try another one.");
  }

  const key = crypto.randomUUID().replace(/-/g, "").slice(0, 24);
  return { image: { key, width: outWidth, height: outHeight }, src };
}

function recordKey(slug: string, key: string): string {
  return `${slug}:${key}`;
}

function openDatabase(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === "undefined") return Promise.resolve(null);
  return new Promise((resolve) => {
    let request: IDBOpenDBRequest;
    try {
      request = indexedDB.open(DB_NAME, DB_VERSION);
    } catch {
      resolve(null);
      return;
    }
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME);
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => resolve(null);
  });
}

function emitChange(slug: string): void {
  if (typeof window === "undefined") return;
  window.dispatchEvent(
    new CustomEvent<string>(MENU_PHOTO_CHANGE_EVENT, { detail: slug }),
  );
}

/** The stored data URLs for the requested photos of one page, by key. */
export async function readMenuPhotos(
  slug: string,
  keys: string[],
): Promise<Record<string, string>> {
  if (!SLUG_PATTERN.test(slug) || keys.length === 0) return {};
  const wanted = keys.filter((key) => PHOTO_KEY.test(key));
  if (wanted.length === 0) return {};
  const db = await openDatabase();
  if (!db) return {};
  try {
    const transaction = db.transaction(STORE_NAME, "readonly");
    const store = transaction.objectStore(STORE_NAME);
    const found = await Promise.all(
      wanted.map(
        (key) =>
          new Promise<[string, string] | null>((resolve) => {
            const request = store.get(recordKey(slug, key));
            request.onsuccess = () => {
              const value: unknown = request.result;
              resolve(
                typeof value === "string" && PHOTO_DATA_URL.test(value)
                  ? [key, value]
                  : null,
              );
            };
            request.onerror = () => resolve(null);
          }),
      ),
    );
    return Object.fromEntries(
      found.filter((entry): entry is [string, string] => entry !== null),
    );
  } catch {
    return {};
  } finally {
    db.close();
  }
}

/** Stores (or replaces) one dish photo for a page. */
export async function saveMenuPhoto(
  slug: string,
  key: string,
  src: string,
): Promise<boolean> {
  if (!SLUG_PATTERN.test(slug) || !PHOTO_KEY.test(key)) return false;
  if (!PHOTO_DATA_URL.test(src) || src.length > MAX_MENU_PHOTO_BYTES * 2) {
    return false;
  }
  const db = await openDatabase();
  if (!db) return false;
  try {
    await new Promise<void>((resolve, reject) => {
      const transaction = db.transaction(STORE_NAME, "readwrite");
      transaction.objectStore(STORE_NAME).put(src, recordKey(slug, key));
      transaction.oncomplete = () => resolve();
      transaction.onerror = () => reject(transaction.error);
      transaction.onabort = () => reject(transaction.error);
    });
    emitChange(slug);
    return true;
  } catch {
    return false;
  } finally {
    db.close();
  }
}

/** Removes one dish photo (the owner removed it from the item). */
export async function deleteMenuPhoto(
  slug: string,
  key: string,
): Promise<void> {
  if (!SLUG_PATTERN.test(slug) || !PHOTO_KEY.test(key)) return;
  const db = await openDatabase();
  if (!db) return;
  try {
    await new Promise<void>((resolve) => {
      const transaction = db.transaction(STORE_NAME, "readwrite");
      transaction.objectStore(STORE_NAME).delete(recordKey(slug, key));
      transaction.oncomplete = () => resolve();
      transaction.onerror = () => resolve();
      transaction.onabort = () => resolve();
    });
    emitChange(slug);
  } finally {
    db.close();
  }
}
