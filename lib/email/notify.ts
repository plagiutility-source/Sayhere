/**
 * "You have new private feedback" notification (Resend REST, no SDK).
 *
 * Opt-in by configuration: with no `RESEND_API_KEY` or `SUPPORT_EMAIL` this does
 * nothing and the feedback is still saved (the owner also sees it live in the
 * dashboard through Supabase Realtime). Adding the two env vars — plus a
 * verified `RESEND_FROM` domain — turns the email on with no code change.
 *
 * The body is **plain text only** on purpose: customer input is never
 * interpreted as HTML (security-and-reliability.md section 4).
 * Called from the route with `await ... .catch()`, so a mail failure can never
 * turn a saved submission into an error for the customer.
 */

const RESEND_URL = "https://api.resend.com/emails";

export type FeedbackNotification = {
  slug: string;
  sentiment: "positive" | "negative";
  message: string;
  email?: string | null;
  businessName?: string | null;
};

function isConfigured(): boolean {
  return Boolean(process.env.RESEND_API_KEY?.trim() && process.env.SUPPORT_EMAIL?.trim());
}

export async function notifyNewFeedback(input: FeedbackNotification): Promise<boolean> {
  if (!isConfigured()) return false;

  const from =
    process.env.RESEND_FROM?.trim() || "Syehere <notifications@resend.dev>";
  const to = process.env.SUPPORT_EMAIL!.trim();

  const lines = [
    "New private feedback from a customer page.",
    "",
    `Page: /r/${input.slug}`,
    input.businessName ? `Business: ${input.businessName}` : null,
    `Tone: ${input.sentiment}`,
    input.email ? `Customer email: ${input.email}` : "Customer email: not given",
    "",
    "Message:",
    input.message,
  ].filter((line): line is string => line !== null);

  try {
    const response = await fetch(RESEND_URL, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${process.env.RESEND_API_KEY!.trim()}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from,
        to: [to],
        subject: `New private feedback on /r/${input.slug}`,
        text: lines.join("\n"),
      }),
      cache: "no-store",
      signal: AbortSignal.timeout(5000),
    });

    return response.ok;
  } catch {
    return false;
  }
}
