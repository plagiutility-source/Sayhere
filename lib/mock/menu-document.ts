/**
 * MOCK ONLY, removed in Stage 4 when storage is connected.
 *
 * The owner's uploaded whole menu (PDF or photo). Customers see this exact
 * document — it is never split into categories, items or "sequences" — so this
 * module only validates, stores and returns the file as-is.
 *
 * A PDF is turned into one clear image per page when it is uploaded: customers
 * then see clean page images on every device, instead of the browser's built-in
 * PDF viewer (which adds a download/print bar and often fails on phones).
 *
 * The page images are kept in IndexedDB (they do not fit the 100 KB page_config
 * record, and IndexedDB has a much larger quota than localStorage). Only the
 * display name and kind are part of `page_config.menu.document`, so the app
 * knows a menu is uploaded even on a server render.
 *
 * Stage 4: the pages go to our storage bucket (R2) behind the authenticated
 * save route and this module is replaced by that API; nothing else changes.
 */

import type {
  MenuDocumentContent,
  MenuDocumentKind,
} from "@/lib/mock/customer-page";
import { SLUG_PATTERN, stripUnsafeText } from "@/lib/customer-page";
import { MAX_MENU_DOCUMENT_NAME_LENGTH } from "@/lib/validation/page-config";

/** Hard cap for an uploaded menu. */
export const MAX_MENU_DOCUMENT_BYTES = 8 * 1024 * 1024; // 8 MB

/** More than this is not a menu; each page becomes an image to load. */
export const MAX_MENU_DOCUMENT_PAGES = 12;

/** Fired after this tab saves/removes a document, so open previews refresh. */
export const MENU_DOCUMENT_CHANGE_EVENT = "syehere:menu-document-change";

/**
 * The pdf.js worker, copied from `node_modules/pdfjs-dist/build` into `public`
 * so it is served from our own origin at the matching version.
 */
const PDF_WORKER_URL = "/pdf.worker.min.mjs";

/** Longest side of a rendered page: sharp text, without huge images. */
const PAGE_MAX_PIXELS = 2200;
const PAGE_JPEG_QUALITY = 0.92;

const DB_NAME = "syehere.mock.menu-documents";
const DB_VERSION = 1;
const STORE_NAME = "documents";
const IMAGE_NAME = /\.(png|jpe?g|webp)$/i;
const IMAGE_DATA_URL = /^data:image\/(?:png|jpeg|webp);base64,/;
/** The earlier mock stored the raw PDF; it is upgraded to pages on first read. */
const LEGACY_PDF_DATA_URL = /^data:application\/pdf;base64,/;

export type MenuDocumentFile = { name: string; size: number; type: string };

function kindOf(file: MenuDocumentFile): MenuDocumentKind | null {
  const name = file.name.trim();
  if (/\.pdf$/i.test(name)) return "pdf";
  if (IMAGE_NAME.test(name)) return "image";
  return null;
}

/** Why this file cannot be used as the menu, or null when it can. */
export function menuDocumentError(file: MenuDocumentFile): string | null {
  const kind = kindOf(file);
  if (!kind) return "Choose a PDF or an image (PNG, JPG or WebP).";
  if (file.size <= 0) return "That file is empty.";
  if (file.size > MAX_MENU_DOCUMENT_BYTES) {
    return `Files up to ${Math.round(MAX_MENU_DOCUMENT_BYTES / (1024 * 1024))} MB, please.`;
  }
  return null;
}

function displayName(name: string, kind: MenuDocumentKind): string {
  const cleaned = stripUnsafeText(name).replace(/\s+/g, " ").trim();
  return (
    cleaned.slice(0, MAX_MENU_DOCUMENT_NAME_LENGTH) ||
    (kind === "pdf" ? "Menu.pdf" : "Menu image")
  );
}

function imageMime(file: MenuDocumentFile): string {
  if (file.type === "image/png") return "image/png";
  if (file.type === "image/jpeg") return "image/jpeg";
  if (file.type === "image/webp") return "image/webp";
  if (/\.png$/i.test(file.name)) return "image/png";
  if (/\.webp$/i.test(file.name)) return "image/webp";
  return "image/jpeg";
}

function readAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () =>
      resolve(typeof reader.result === "string" ? reader.result : "");
    reader.onerror = () => reject(new Error("That file could not be read."));
    reader.readAsDataURL(file);
  });
}

function base64ToBytes(dataUrl: string): Uint8Array | null {
  const comma = dataUrl.indexOf(",");
  if (comma < 0) return null;
  try {
    const binary = atob(dataUrl.slice(comma + 1));
    const bytes = new Uint8Array(binary.length);
    for (let index = 0; index < binary.length; index += 1) {
      bytes[index] = binary.charCodeAt(index);
    }
    return bytes;
  } catch {
    return null;
  }
}

/**
 * Draws every PDF page into its own image, so customers see the menu itself
 * rather than an embedded PDF viewer. Text is rendered at 2× or higher so it
 * stays readable when the image is scaled to the page width.
 */
async function renderPdfPages(bytes: Uint8Array): Promise<string[]> {
  const pdfjs = await import("pdfjs-dist");
  pdfjs.GlobalWorkerOptions.workerSrc = PDF_WORKER_URL;
  const task = pdfjs.getDocument({ data: bytes, isEvalSupported: false });
  const doc = await task.promise.catch(() => {
    throw new Error(
      "This PDF could not be opened. It may be password-protected — try a photo of each page instead.",
    );
  });
  try {
    if (doc.numPages === 0) throw new Error("That PDF has no pages.");
    if (doc.numPages > MAX_MENU_DOCUMENT_PAGES) {
      throw new Error(
        `This PDF has ${doc.numPages} pages. Upload a menu of up to ${MAX_MENU_DOCUMENT_PAGES} pages, or a clear photo of each page.`,
      );
    }
    const pages: string[] = [];
    for (let number = 1; number <= doc.numPages; number += 1) {
      try {
        const page = await doc.getPage(number);
        const natural = page.getViewport({ scale: 1 });
        const scale = Math.max(
          2,
          Math.min(4, PAGE_MAX_PIXELS / Math.max(natural.width, natural.height)),
        );
        const viewport = page.getViewport({ scale });
        const canvas = document.createElement("canvas");
        canvas.width = Math.ceil(viewport.width);
        canvas.height = Math.ceil(viewport.height);
        const context = canvas.getContext("2d");
        if (!context) throw new Error("no canvas");
        context.fillStyle = "#ffffff";
        context.fillRect(0, 0, canvas.width, canvas.height);
        await page.render({ canvasContext: context, viewport }).promise;
        pages.push(canvas.toDataURL("image/jpeg", PAGE_JPEG_QUALITY));
        page.cleanup();
      } catch {
        throw new Error(
          "This PDF could not be turned into page images. Try uploading a clear photo of each page instead.",
        );
      }
    }
    return pages;
  } finally {
    await doc.destroy();
  }
}

/**
 * Reads a chosen file into the shape the menu screen renders: one image per
 * page. The mime type is rebuilt from the file kind, because some browsers
 * report an empty type.
 */
export async function fileToMenuDocument(
  file: File,
): Promise<MenuDocumentContent> {
  const problem = menuDocumentError(file);
  if (problem) throw new Error(problem);
  const kind = kindOf(file);
  if (!kind) throw new Error("Choose a PDF or an image (PNG, JPG or WebP).");
  const name = displayName(file.name, kind);

  if (kind === "pdf") {
    const bytes = new Uint8Array(await file.arrayBuffer());
    if (bytes.length === 0) throw new Error("That file is empty.");
    return { name, kind, pages: await renderPdfPages(bytes) };
  }

  const raw = await readAsDataUrl(file);
  const base64 = raw.slice(raw.indexOf(",") + 1);
  if (!base64) throw new Error("That file is empty.");
  return {
    name,
    kind,
    pages: [`data:${imageMime(file)};base64,${base64}`],
  };
}

/** Rebuild a safe stored document from untrusted IndexedDB data. */
function sanitizeContent(raw: unknown): MenuDocumentContent | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const record = raw as Record<string, unknown>;
  const kind =
    record.kind === "pdf" || record.kind === "image" ? record.kind : null;
  if (!kind) return null;
  if (typeof record.name !== "string" || !Array.isArray(record.pages)) {
    return null;
  }
  const pageList = record.pages.slice(0, MAX_MENU_DOCUMENT_PAGES);
  const pages = pageList.filter(
    (page): page is string =>
      typeof page === "string" &&
      IMAGE_DATA_URL.test(page) &&
      page.length < MAX_MENU_DOCUMENT_BYTES * 2,
  );
  // Every stored page must still be a usable image; otherwise the owner is
  // asked to upload again instead of customers seeing a broken menu.
  if (pages.length === 0 || pages.length !== pageList.length) return null;
  return { name: displayName(record.name, kind), kind, pages };
}

/** The raw PDF stored by the earlier mock, if this record is the old shape. */
function legacyPdf(raw: unknown): { name: string; dataUrl: string } | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const record = raw as Record<string, unknown>;
  if (record.kind !== "pdf" || typeof record.name !== "string") return null;
  if (typeof record.data_url !== "string") return null;
  if (!LEGACY_PDF_DATA_URL.test(record.data_url)) return null;
  return { name: record.name, dataUrl: record.data_url };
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
    new CustomEvent<string>(MENU_DOCUMENT_CHANGE_EVENT, { detail: slug }),
  );
}

/** The uploaded menu stored for one slug, or null when there is none. */
export async function readMenuDocument(
  slug: string,
): Promise<MenuDocumentContent | null> {
  if (!SLUG_PATTERN.test(slug)) return null;
  const db = await openDatabase();
  if (!db) return null;
  let raw: unknown = null;
  try {
    raw = await new Promise<unknown>((resolve) => {
      const transaction = db.transaction(STORE_NAME, "readonly");
      const request = transaction.objectStore(STORE_NAME).get(slug);
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => resolve(null);
    });
  } catch {
    raw = null;
  } finally {
    db.close();
  }

  const content = sanitizeContent(raw);
  if (content) return content;

  // A menu uploaded before PDFs were turned into page images: render it once and
  // save the new shape, so it keeps working without the owner re-uploading.
  const old = legacyPdf(raw);
  if (!old) return null;
  const bytes = base64ToBytes(old.dataUrl);
  if (!bytes) return null;
  try {
    const pages = await renderPdfPages(bytes);
    const upgraded: MenuDocumentContent = {
      name: displayName(old.name, "pdf"),
      kind: "pdf",
      pages,
    };
    await saveMenuDocument(slug, upgraded);
    return upgraded;
  } catch {
    return null;
  }
}

/** Stores (or replaces) the uploaded menu for one slug. */
export async function saveMenuDocument(
  slug: string,
  content: MenuDocumentContent,
): Promise<boolean> {
  if (!SLUG_PATTERN.test(slug) || !sanitizeContent(content)) return false;
  const db = await openDatabase();
  if (!db) return false;
  try {
    await new Promise<void>((resolve, reject) => {
      const transaction = db.transaction(STORE_NAME, "readwrite");
      transaction.objectStore(STORE_NAME).put(content, slug);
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

/** Removes the uploaded menu for one slug (the owner switched to typing). */
export async function clearMenuDocument(slug: string): Promise<void> {
  if (!SLUG_PATTERN.test(slug)) return;
  const db = await openDatabase();
  if (!db) return;
  try {
    await new Promise<void>((resolve) => {
      const transaction = db.transaction(STORE_NAME, "readwrite");
      transaction.objectStore(STORE_NAME).delete(slug);
      transaction.oncomplete = () => resolve();
      transaction.onerror = () => resolve();
      transaction.onabort = () => resolve();
    });
    emitChange(slug);
  } finally {
    db.close();
  }
}
