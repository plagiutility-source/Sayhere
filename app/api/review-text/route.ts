import { NextResponse } from "next/server";

import { businessPresets, type BusinessType } from "@/lib/brand/tokens";
import { isValidSlug } from "@/lib/customer-page";
import {
  fallbackReviewText,
  reviewQuestionsFor,
  type ReviewAnswers,
} from "@/lib/mock/review";
import { rateLimit, requestIp } from "@/lib/rate-limit";
import { verifyTurnstile } from "@/lib/turnstile";

/**
 * POST /api/review-text — the "write it for me" review text.
 *
 * Groq is the primary writer and Gemini the fallback
 * (provider-reference.md "Groq (AI — primary) + Gemini (fallback)"). Both are
 * called over their plain REST APIs, so the app needs no SDK dependency and
 * cold starts stay small.
 *
 * The customer NEVER sees an error from this route. Every failure path — no
 * key configured, provider error, timeout, both providers down, or a cap
 * reached — returns the pre-written positive template with `usedFallback: true`
 * (security-and-reliability.md section 8 and section 4A). That also means the
 * feature works today, with zero AI keys, and turns real the moment
 * `GROQ_API_KEY` is set.
 *
 * Abuse control (security section 3 and 4A): Turnstile when configured,
 * 10 generations/hour/IP and 200/day per page. Over a cap we still answer with
 * the template instead of a 429, so a whole café on one Wi-Fi never sees a
 * broken page.
 */

const MAX_TEXT_LENGTH = 600;
const MAX_ANSWERS = 8;
const MAX_ANSWER_LENGTH = 120;
const PROVIDER_TIMEOUT_MS = 2500;

const IP_LIMIT = { limit: 10, windowSeconds: 3600 };
const PAGE_DAILY_LIMIT = { limit: 200, windowSeconds: 86400 };

const SYSTEM_PROMPT = [
  "You write short, natural, first-person reviews of a local business.",
  "Use ONLY the facts in the customer's answers. Never invent dishes, staff names,",
  "prices, dates, occasions or events. If an answer is empty, ignore it.",
  "Write 2 to 4 sentences, under 60 words, warm but not gushing.",
  "No hashtags, no emojis, no quotation marks, no star rating, no business name.",
  "Return only the review text.",
].join(" ");

type RequestBody = {
  slug?: unknown;
  businessType?: unknown;
  answers?: unknown;
  turnstileToken?: unknown;
};

function readBusinessType(value: unknown): BusinessType {
  return typeof value === "string" && value in businessPresets
    ? (value as BusinessType)
    : "other";
}

/** Only short, flat string answers survive; anything else is dropped. */
function readAnswers(value: unknown): ReviewAnswers {
  if (!value || typeof value !== "object") return {};

  const answers: ReviewAnswers = {};
  let count = 0;

  for (const [key, raw] of Object.entries(value as Record<string, unknown>)) {
    if (count >= MAX_ANSWERS) break;
    if (!/^[a-z_]{1,32}$/.test(key) || typeof raw !== "string") continue;

    const text = raw.replace(/\s+/g, " ").trim().slice(0, MAX_ANSWER_LENGTH);
    if (!text) continue;

    answers[key] = text;
    count += 1;
  }

  return answers;
}

/** Keeps provider output printable: no markdown, one paragraph, capped. */
function cleanText(value: string): string {
  return value
    .replace(/[*_#`]/g, "")
    .replace(/^["'“”]+|["'“”]+$/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, MAX_TEXT_LENGTH);
}

function buildUserPrompt(businessType: BusinessType, answers: ReviewAnswers): string {
  const labels = new Map(reviewQuestionsFor(businessType).map((q) => [q.id, q.label]));
  const lines = Object.entries(answers).map(
    ([id, value]) => `- ${labels.get(id) ?? id}: ${value}`,
  );

  return [
    `Business type: ${businessType}.`,
    lines.length > 0
      ? `The customer's answers:\n${lines.join("\n")}`
      : "The customer gave no answers. Write a short, specific-feeling but generic positive review.",
  ].join("\n\n");
}

async function callGroq(system: string, user: string): Promise<string | null> {
  const key = process.env.GROQ_API_KEY?.trim();
  if (!key) return null;

  try {
    const response = await fetch("https://api.groq.com/openai/v1/chat/completions", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${key}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: process.env.GROQ_MODEL?.trim() || "llama-3.3-70b-versatile",
        temperature: 0.7,
        max_tokens: 180,
        messages: [
          { role: "system", content: system },
          { role: "user", content: user },
        ],
      }),
      cache: "no-store",
      signal: AbortSignal.timeout(PROVIDER_TIMEOUT_MS),
    });
    if (!response.ok) return null;

    const payload = (await response.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
    };
    const text = payload?.choices?.[0]?.message?.content;
    return typeof text === "string" && text.trim() ? text : null;
  } catch {
    return null;
  }
}

async function callGemini(system: string, user: string): Promise<string | null> {
  const key = (process.env.GOOGLE_API_KEY || process.env.GEMINI_API_KEY)?.trim();
  if (!key) return null;

  const model = process.env.GEMINI_MODEL?.trim() || "gemini-1.5-flash";

  try {
    const response = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(key)}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: system }] },
          contents: [{ role: "user", parts: [{ text: user }] }],
          generationConfig: { temperature: 0.7, maxOutputTokens: 180 },
        }),
        cache: "no-store",
        signal: AbortSignal.timeout(PROVIDER_TIMEOUT_MS),
      },
    );
    if (!response.ok) return null;

    const payload = (await response.json()) as {
      candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
    };
    const text = payload?.candidates?.[0]?.content?.parts
      ?.map((part) => part.text ?? "")
      .join("");

    return typeof text === "string" && text.trim() ? text : null;
  } catch {
    return null;
  }
}

export async function POST(request: Request) {
  const body = (await request.json().catch(() => null)) as RequestBody | null;
  if (!body) {
    return NextResponse.json({ error: "invalid_body" }, { status: 400 });
  }

  const slug = typeof body.slug === "string" ? body.slug.trim() : "";
  if (!isValidSlug(slug)) {
    return NextResponse.json({ error: "invalid_slug" }, { status: 400 });
  }

  const businessType = readBusinessType(body.businessType);
  const answers = readAnswers(body.answers);
  const ip = requestIp(request.headers);

  const botCheckPassed = await verifyTurnstile(
    typeof body.turnstileToken === "string" ? body.turnstileToken : undefined,
    ip,
  );
  if (!botCheckPassed) {
    return NextResponse.json({ error: "bot_check_failed" }, { status: 400 });
  }

  const [perIp, perPage] = await Promise.all([
    rateLimit(`rl:ai:ip:${ip}`, IP_LIMIT),
    rateLimit(`rl:ai:page:${slug}`, PAGE_DAILY_LIMIT),
  ]);

  if (!perIp.ok || !perPage.ok) {
    return NextResponse.json({
      text: fallbackReviewText(businessType),
      usedFallback: true,
      source: "template",
    });
  }

  const userPrompt = buildUserPrompt(businessType, answers);

  const generated =
    (await callGroq(SYSTEM_PROMPT, userPrompt)) ??
    (await callGemini(SYSTEM_PROMPT, userPrompt));

  const text = generated ? cleanText(generated) : "";

  if (text.length >= 20) {
    return NextResponse.json({ text, usedFallback: false });
  }

  return NextResponse.json({
    text: fallbackReviewText(businessType),
    usedFallback: true,
    source: "template",
  });
}
