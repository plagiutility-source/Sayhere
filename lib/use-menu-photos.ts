"use client";

/**
 * MOCK ONLY, removed in Stage 4 when photos live in our storage.
 *
 * Loads the dish photos for the items on one page after mount (IndexedDB is
 * client-only, so the server render and hydration show items without photos),
 * and refreshes when this tab changes a photo or the tab regains focus.
 */

import { useEffect, useState } from "react";
import type { MenuImage } from "@/lib/mock/customer-page";
import {
  MENU_PHOTO_CHANGE_EVENT,
  readMenuPhotos,
} from "@/lib/mock/menu-photos";

export function useMenuPhotos(
  slug: string | null,
  images: MenuImage[],
): Record<string, string> {
  const [photos, setPhotos] = useState<Record<string, string>>({});
  const keys = images.map((image) => image.key);
  // A stable dependency: the key list changes only when a photo is added or
  // removed, not on every render of the page that passes a fresh array.
  const signature = keys.join(",");

  useEffect(() => {
    if (!slug || !signature) {
      setPhotos({});
      return;
    }
    let active = true;
    const sync = () => {
      void readMenuPhotos(slug, signature.split(",")).then((next) => {
        if (active) setPhotos(next);
      });
    };
    sync();
    const onChange = (event: Event) => {
      if ((event as CustomEvent<string>).detail === slug) sync();
    };
    const onFocus = () => sync();
    window.addEventListener(MENU_PHOTO_CHANGE_EVENT, onChange as EventListener);
    window.addEventListener("focus", onFocus);
    document.addEventListener("visibilitychange", onFocus);
    return () => {
      active = false;
      window.removeEventListener(
        MENU_PHOTO_CHANGE_EVENT,
        onChange as EventListener,
      );
      window.removeEventListener("focus", onFocus);
      document.removeEventListener("visibilitychange", onFocus);
    };
  }, [slug, signature]);

  return photos;
}
