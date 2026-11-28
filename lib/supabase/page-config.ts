/**
 * `review_pages.page_config` is owner-controlled JSON, so it is never trusted
 * blindly: a row written by an older build (or by hand) may be partial or use a
 * different shape. This normalises it into a complete `PageConfig` by merging
 * over the app's defaults, and returns `null` when the value is not a page
 * config at all so the page falls back to its default content.
 */

import { emptyPageConfig, type PageConfig } from "@/lib/mock/customer-page";

import type { Json } from "./database.types";

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** Fills every missing field from `defaults`; arrays are taken as stored. */
function mergeDefaults<T>(defaults: T, stored: unknown): T {
  if (!isPlainObject(defaults) || !isPlainObject(stored)) {
    return stored === undefined ? defaults : (stored as T);
  }

  const merged: Record<string, unknown> = { ...defaults };
  for (const [key, value] of Object.entries(stored)) {
    const fallback = (defaults as Record<string, unknown>)[key];
    merged[key] =
      isPlainObject(fallback) && isPlainObject(value)
        ? mergeDefaults(fallback, value)
        : value;
  }
  return merged as T;
}

/**
 * A complete `PageConfig`, or `null` when the stored value is not one. The core
 * objects the renderer dereferences must be objects; anything else is rejected
 * rather than merged into a shape that would crash a render.
 */
export function normalizePageConfig(
  value: Json | null | undefined,
): PageConfig | null {
  if (!isPlainObject(value)) return null;

  for (const key of ["announcement", "buttons", "menu"]) {
    if (!isPlainObject(value[key])) return null;
  }

  return mergeDefaults(emptyPageConfig(), value);
}
