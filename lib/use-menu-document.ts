"use client";

/**
 * MOCK ONLY, removed in Stage 4 when the menu file lives in storage.
 *
 * Reads the uploaded whole-menu document for one slug after mount (IndexedDB
 * is client-only, so the server render and hydration show no document), and
 * refreshes when this tab replaces/removes it or when the tab regains focus.
 * The public page then shows the document exactly as uploaded.
 */

import { useEffect, useState } from "react";
import type { MenuDocumentContent } from "@/lib/mock/customer-page";
import {
  MENU_DOCUMENT_CHANGE_EVENT,
  readMenuDocument,
} from "@/lib/mock/menu-document";

export function useMenuDocument(
  slug: string | null,
  enabled: boolean,
): MenuDocumentContent | null {
  const [menuDocument, setMenuDocument] =
    useState<MenuDocumentContent | null>(null);

  useEffect(() => {
    if (!slug || !enabled) {
      setMenuDocument(null);
      return;
    }
    let active = true;
    const sync = () => {
      void readMenuDocument(slug).then((next) => {
        if (active) setMenuDocument(next);
      });
    };
    sync();
    const onChange = (event: Event) => {
      if ((event as CustomEvent<string>).detail === slug) sync();
    };
    const onFocus = () => sync();
    window.addEventListener(MENU_DOCUMENT_CHANGE_EVENT, onChange as EventListener);
    window.addEventListener("focus", onFocus);
    document.addEventListener("visibilitychange", onFocus);
    return () => {
      active = false;
      window.removeEventListener(
        MENU_DOCUMENT_CHANGE_EVENT,
        onChange as EventListener,
      );
      window.removeEventListener("focus", onFocus);
      document.removeEventListener("visibilitychange", onFocus);
    };
  }, [slug, enabled]);

  return menuDocument;
}
