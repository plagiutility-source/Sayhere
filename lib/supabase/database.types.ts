// Supabase schema types for the hand-written subset the app uses today.
// Regenerate after any migration with:
//   npx supabase gen types typescript --project-id <project-ref> > lib/supabase/database.types.ts
// The Row types below match the migrations in supabase/migrations exactly;
// Insert/Update are Partial because column-level grants and triggers own most
// defaults (see supabase/migrations/20261128062000_add_tenant_isolation_helpers_and_rls.sql).

export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[];

export type BusinessRow = {
  id: string;
  name: string;
  business_category: "food" | "hotel" | "general";
  category_confirm_text: string;
  category_confirmed_at: string;
  business_type: "cafe" | "restaurant" | "hotel" | "salon" | "gym" | "retail" | "other";
  verification_status: "pending" | "approved" | "rejected";
  verified_at: string | null;
  verified_by: string | null;
  onboarding_proof: Json | null;
  tagline: string | null;
  time_zone: string;
  logo_url: string | null;
  primary_color: string | null;
  secondary_color: string | null;
  color_source: "preset" | "custom";
  google_review_url: string | null;
  google_account_email: string | null;
  google_connection_status: "not_connected" | "connected" | "needs_reconnect";
  google_connected_at: string | null;
  google_reconnect_notified_at: string | null;
  social_links: Json | null;
  plan: "free" | "starter";
  status: "active" | "past_due" | "suspended" | "cancelled";
  scan_limit: number;
  scans_used: number;
  location_limit: number;
  billing_cycle_end: string | null;
  scan_reset_at: string | null;
  scan_limit_notified_at: string | null;
  created_at: string;
  updated_at: string;
};

export type MembershipRow = {
  id: string;
  business_id: string;
  user_id: string;
  role: "owner" | "admin" | "member";
  created_at: string;
  updated_at: string;
};

export type ReviewPageRow = {
  id: string;
  business_id: string;
  slug: string;
  location_name: string | null;
  google_review_url: string | null;
  gbp_location_name: string | null;
  qr_code_url: string | null;
  is_active: boolean;
  deactivated_at: string | null;
  page_config: Json | null;
  page_config_version: number;
  page_updated_at: string | null;
  page_custom_hidden: boolean;
  created_at: string;
  updated_at: string;
};

export type FeedbackRow = {
  id: string;
  business_id: string;
  review_page_id: string | null;
  sentiment: "positive" | "negative";
  message: string | null;
  customer_email: string | null;
  google_review_left: boolean;
  owner_replied: boolean;
  visitor_hash: string | null;
  created_at: string;
};

export type ScanEventRow = {
  id: string;
  business_id: string;
  review_page_id: string | null;
  source: "qr" | "link" | null;
  visitor_hash: string | null;
  created_at: string;
};

export type PageEventRow = {
  id: string;
  business_id: string;
  review_page_id: string | null;
  event_type:
    | "menu_view"
    | "link_click"
    | "call_tap"
    | "whatsapp_tap"
    | "directions_tap"
    | "wifi_copy";
  target_key: string | null;
  visitor_hash: string | null;
  created_at: string;
};

export type ProfileRow = {
  id: string;
  email: string | null;
  full_name: string | null;
  phone: string | null;
  avatar_url: string | null;
  locale: string;
  created_at: string;
  updated_at: string;
};

type Table<Row> = {
  Row: Row;
  Insert: Partial<Row>;
  Update: Partial<Row>;
  Relationships: [];
};

export type PublicPagePayload = {
  business: {
    name: string;
    tagline: string | null;
    business_type: BusinessRow["business_type"];
    logo_url: string | null;
    primary_color: string | null;
    secondary_color: string | null;
    google_review_url: string | null;
    social_links: Json | null;
    /** Used for "Open now" and the announcement end date. */
    time_zone: string;
    /** Decides the menu item limit the public page renders. */
    plan: BusinessRow["plan"];
  };
  page: {
    slug: string;
    location_name: string | null;
    /** Null while `page_custom_hidden` is true. */
    page_config: Json | null;
    page_config_version: number;
    page_custom_hidden: boolean;
  };
};

/** Result of the guest RPCs. `reason` is a stable machine code, not a message. */
export type RpcResult = {
  ok: boolean;
  reason?: "not_found" | "scan_limit_reached" | "rate_limited" | "invalid_sentiment"
    | "message_required" | "message_too_long" | "invalid_email" | "invalid_event_type";
  deduped?: boolean;
  id?: string;
};

export type Database = {
  public: {
    Tables: {
      businesses: Table<BusinessRow>;
      memberships: Table<MembershipRow>;
      review_pages: Table<ReviewPageRow>;
      feedback: Table<FeedbackRow>;
      scan_events: Table<ScanEventRow>;
      page_events: Table<PageEventRow>;
      profiles: Table<ProfileRow>;
    };
    Views: Record<string, never>;
    Functions: {
      create_business: {
        Args: {
          p_name: string;
          p_business_category: string;
          p_business_type: string;
          p_category_confirm_text: string;
          p_tagline?: string | null;
          p_time_zone?: string;
          p_location_name?: string | null;
          p_google_review_url?: string | null;
          p_onboarding_proof?: Json | null;
        };
        Returns: { business_id: string; slug: string };
      };
      get_public_page: {
        Args: { p_slug: string };
        Returns: PublicPagePayload | null;
      };
      record_scan: {
        Args: { p_slug: string; p_source?: string; p_visitor_hash?: string | null };
        Returns: RpcResult;
      };
      submit_feedback: {
        Args: {
          p_slug: string;
          p_sentiment: string;
          p_message?: string | null;
          p_customer_email?: string | null;
          p_google_review_left?: boolean;
          p_visitor_hash?: string | null;
        };
        Returns: RpcResult;
      };
      record_page_event: {
        Args: {
          p_slug: string;
          p_event_type: string;
          p_target_key?: string | null;
          p_visitor_hash?: string | null;
        };
        Returns: RpcResult;
      };
    };
    Enums: Record<string, never>;
    CompositeTypes: Record<string, never>;
  };
};

export type Tables<T extends keyof Database["public"]["Tables"]> =
  Database["public"]["Tables"][T]["Row"];
export type TablesInsert<T extends keyof Database["public"]["Tables"]> =
  Database["public"]["Tables"][T]["Insert"];
export type TablesUpdate<T extends keyof Database["public"]["Tables"]> =
  Database["public"]["Tables"][T]["Update"];
