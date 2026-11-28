/**
 * Checks for the money logic that must never drift: which region a country maps
 * to, what each region is charged, what a refusal looks like, how a price is
 * printed, and whether a payment webhook signature is really ours.
 *
 * Pure functions only — no network, no keys, no database — so this runs in CI
 * and locally on every change: `npx tsx scripts/pricing-check.ts`.
 *
 * Run it after touching `lib/pricing/*`, `lib/mock/plans.ts` or `lib/billing/*`.
 */

import { createHmac } from "node:crypto";

import {
  cashfreeConfig,
  isCashfreeConfigured,
  verifyCashfreeSignature,
} from "../lib/billing/cashfree";
import { isPaddleConfigured, verifyPaddleSignature } from "../lib/billing/paddle";
import {
  formatInrPaise,
  formatInrPaiseExact,
  formatMoney,
  limitLabel,
  planPriceLabel,
  plans,
} from "../lib/mock/plans";
import { resolveCheckoutPrice } from "../lib/pricing/checkout";
import {
  DEFAULT_REGION,
  isRegionKey,
  regionForCountry,
  regionLabel,
} from "../lib/pricing/region";

let failures = 0;

function check(name: string, actual: unknown, expected: unknown) {
  const ok = JSON.stringify(actual) === JSON.stringify(expected);
  if (!ok) failures += 1;
  console.log(`${ok ? "ok  " : "FAIL"} ${name}: ${JSON.stringify(actual)}`);
}

// --- Country -> region -------------------------------------------------------

check("India -> in", regionForCountry("IN"), "in");
check("lowercase in -> in", regionForCountry("in"), "in");
check("United States -> us_gb", regionForCountry("US"), "us_gb");
check("United Kingdom -> us_gb", regionForCountry("GB"), "us_gb");
check("France -> row", regionForCountry("FR"), "row");
check("Japan -> row", regionForCountry("JP"), "row");
check("Germany -> row", regionForCountry("DE"), "row");
check("XX (unknown) -> in", regionForCountry("XX"), "in");
check("T1 (Tor) -> in", regionForCountry("T1"), "in");
check("A1 (anonymous proxy) -> in", regionForCountry("A1"), "in");
check("null -> in", regionForCountry(null), "in");
check("empty -> in", regionForCountry(""), "in");
check("garbage -> in", regionForCountry("not-a-country"), "in");
check("default region is India", DEFAULT_REGION, "in");
check("isRegionKey in", isRegionKey("in"), true);
check("isRegionKey IN (country) is not a region key", isRegionKey("IN"), false);
check("label in", regionLabel("in"), "India");
check("label us_gb", regionLabel("us_gb"), "the United States and United Kingdom");
check("label row", regionLabel("row"), "the rest of the world");

// --- What each region is charged --------------------------------------------

check("starter in", resolveCheckoutPrice("starter", "in"), {
  ok: true,
  price: { plan: "starter", region: "in", currency: "INR", amount_minor: 19900 },
});
check("starter us_gb", resolveCheckoutPrice("starter", "us_gb"), {
  ok: true,
  price: { plan: "starter", region: "us_gb", currency: "USD", amount_minor: 700 },
});
check("starter row", resolveCheckoutPrice("starter", "row"), {
  ok: true,
  price: { plan: "starter", region: "row", currency: "USD", amount_minor: 500 },
});

// --- Refusals (a refusal must never fall through to an amount) ----------------

check("free refused", resolveCheckoutPrice("free", "in"), {
  ok: false,
  error: "not_self_serve",
});
check("pro refused", resolveCheckoutPrice("pro", "in"), {
  ok: false,
  error: "unknown_plan",
});
check("growth refused", resolveCheckoutPrice("growth", "row"), {
  ok: false,
  error: "unknown_plan",
});
check("enterprise refused", resolveCheckoutPrice("enterprise", "row"), {
  ok: false,
  error: "unknown_plan",
});
check("null plan refused", resolveCheckoutPrice(null, "row"), {
  ok: false,
  error: "unknown_plan",
});
check("object plan refused", resolveCheckoutPrice({ plan: "starter" }, "row"), {
  ok: false,
  error: "unknown_plan",
});
check("numeric plan refused", resolveCheckoutPrice(1, "in"), {
  ok: false,
  error: "unknown_plan",
});

// --- Printing ----------------------------------------------------------------

check("formatMoney INR", formatMoney(19900, "INR"), "₹199");
check("formatMoney INR grouped", formatMoney(199900, "INR"), "₹1,999");
check("formatMoney USD", formatMoney(700, "USD"), "$7");
check("formatMoney USD cents", formatMoney(750, "USD"), "$7.50");
check("formatMoney USD grouped", formatMoney(123400, "USD"), "$1,234");
check("formatMoney zero INR", formatMoney(0, "INR"), "₹0");
check("formatMoney zero USD", formatMoney(0, "USD"), "$0");
check("formatInrPaise unchanged", formatInrPaise(49900), "₹499");
check("formatInrPaiseExact keeps paise", formatInrPaiseExact(523920), "₹5,239.20");

check("label free US", planPriceLabel(plans.free, "us_gb"), "$0");
check("label starter IN", planPriceLabel(plans.starter, "in"), "₹199/month");
check("label starter US", planPriceLabel(plans.starter, "us_gb"), "$7/month");
check("label starter ROW", planPriceLabel(plans.starter, "row"), "$5/month");
check("label defaults to India", planPriceLabel(plans.starter), "₹199/month");

// --- Plan rules (2026-11-27): Free 10 scans, Starter unlimited ----------------

check("free keeps the 10-scan cap", plans.free.monthly_scans, 10);
check("starter scans are unlimited", plans.starter.monthly_scans, null);
check("limitLabel unlimited", limitLabel(null), "Unlimited");
check("limitLabel 10", limitLabel(10), "10");
check("free stays free in every region", plans.free.prices, {
  in: { currency: "INR", amount_minor: 0 },
  us_gb: { currency: "USD", amount_minor: 0 },
  row: { currency: "USD", amount_minor: 0 },
});

// --- Providers fail closed without keys --------------------------------------

// No CASHFREE_*/PADDLE_* values are set for a normal `npm run pricing-check`.
check("cashfree unconfigured without env", cashfreeConfig(), null);
check("isCashfreeConfigured false", isCashfreeConfigured(), false);
check("isPaddleConfigured false", isPaddleConfigured(), false);

// --- Webhook signatures ------------------------------------------------------

async function signatures() {
  const body = JSON.stringify({ event_type: "transaction.completed" });
  const secret = "pdl_ntfset_test_secret";
  const now = String(Math.floor(Date.now() / 1000));
  const sign = (ts: string, payload: string, key = secret) =>
    createHmac("sha256", key).update(`${ts}:${payload}`).digest("hex");

  check(
    "valid signature accepted",
    await verifyPaddleSignature(body, `ts=${now};h1=${sign(now, body)}`, secret),
    true,
  );
  check(
    "tampered body rejected",
    await verifyPaddleSignature(`${body}x`, `ts=${now};h1=${sign(now, body)}`, secret),
    false,
  );
  check(
    "wrong secret rejected",
    await verifyPaddleSignature(body, `ts=${now};h1=${sign(now, body)}`, "other"),
    false,
  );
  const old = String(Math.floor(Date.now() / 1000) - 600);
  check(
    "replayed timestamp rejected",
    await verifyPaddleSignature(body, `ts=${old};h1=${sign(old, body)}`, secret),
    false,
  );
  check(
    "missing header rejected",
    await verifyPaddleSignature(body, null, secret),
    false,
  );
  check(
    "malformed header rejected",
    await verifyPaddleSignature(body, "nonsense", secret),
    false,
  );

  // --- Cashfree signatures: timestamp + rawBody, Base64 HMAC-SHA256 ----------

  const cfBody = JSON.stringify({ type: "PAYMENT_SUCCESS_WEBHOOK" });
  const cfTimestamp = now;
  const cfSign = (ts: string, payload: string, key = secret) =>
    createHmac("sha256", key).update(`${ts}${payload}`).digest("base64");

  check(
    "cashfree valid signature accepted",
    await verifyCashfreeSignature(
      cfBody,
      cfSign(cfTimestamp, cfBody),
      cfTimestamp,
      secret,
    ),
    true,
  );
  check(
    "cashfree tampered body rejected",
    await verifyCashfreeSignature(
      `${cfBody} `,
      cfSign(cfTimestamp, cfBody),
      cfTimestamp,
      secret,
    ),
    false,
  );
  check(
    "cashfree wrong secret rejected",
    await verifyCashfreeSignature(
      cfBody,
      cfSign(cfTimestamp, cfBody),
      cfTimestamp,
      "other",
    ),
    false,
  );
  check(
    "cashfree wrong timestamp rejected",
    await verifyCashfreeSignature(
      cfBody,
      cfSign(cfTimestamp, cfBody),
      String(Number(cfTimestamp) + 1),
      secret,
    ),
    false,
  );
  check(
    "cashfree missing signature rejected",
    await verifyCashfreeSignature(cfBody, null, cfTimestamp, secret),
    false,
  );
  check(
    "cashfree missing timestamp rejected",
    await verifyCashfreeSignature(cfBody, cfSign(cfTimestamp, cfBody), null, secret),
    false,
  );

  console.log(failures === 0 ? "ALL CHECKS PASSED" : `${failures} FAILURE(S)`);
  process.exit(failures === 0 ? 0 : 1);
}

void signatures();
