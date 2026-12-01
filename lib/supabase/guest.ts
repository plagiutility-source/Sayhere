import { createClient } from "@supabase/supabase-js";

import type { Database } from "./database.types";

/**
 * Anonymous server client for the public routes (`/r/[slug]` writes).
 *
 * No cookies and no session: it runs as the `anon` role, which has no table
 * grants and may only execute the guest RPCs (`submit_feedback`,
 * `record_scan`, `get_public_page`, `record_page_event`). RLS and those
 * functions stay the enforcement point, so nothing here is privileged.
 *
 * Returns `null` when the project is not configured so a route can answer with
 * a friendly failure instead of throwing.
 */
export function createGuestClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim();

  if (!url || !anonKey) return null;

  return createClient<Database>(url, anonKey, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { headers: { "X-Client-Info": "syehere-guest" } },
  });
}
