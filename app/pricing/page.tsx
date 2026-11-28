import type { Metadata } from "next";
import Link from "next/link";
import { ButtonLink } from "@/components/button";
import { Footer } from "@/components/footer";
import { PlanInclusionList } from "@/components/plan-inclusions";
import { Navbar } from "@/components/navbar";
import { Section } from "@/components/section";
import {
  aiImageAllowanceLabel,
  limitLabel,
  planOrder,
  planPriceLabel,
  plans,
  type Plan,
} from "@/lib/mock/plans";
import { publicNavLinks, site } from "@/lib/mock/site";
import { regionLabel } from "@/lib/pricing/region";
import { resolveRequestRegion } from "@/lib/pricing/request-region";

export const metadata: Metadata = {
  title: "Pricing — Syehere",
  description:
    "Syehere plan prices: ₹ in India and $ for international customers. Free and Starter both include Google reviews, private feedback, AI review drafts, a live menu, social links, UPI and Wi-Fi. Loyalty is coming soon.",
};

/** Only self-serve plans go through checkout; the rest use contact wording. */
function ctaFor(plan: Plan): { label: string; href: string } {
  if (plan.self_serve) {
    return { label: "Get started", href: "/signup" };
  }
  return { label: "Contact us", href: "/contact" };
}

/** One line that says what the paid tier adds, beyond the review product. */
function planSummary(plan: Plan): string | null {
  switch (plan.id) {
    case "free":
      return "The complete guest page and review funnel, free forever.";
    case "starter":
      return "Everything in Free, with unlimited scans and higher limits.";
    default:
      return null;
  }
}

export default async function PricingPage({
  searchParams,
}: {
  searchParams: Promise<{ country?: string }>;
}) {
  const { country } = await searchParams;
  const region = await resolveRequestRegion(country);

  return (
    <>
      <Navbar
        productName={site.productName}
        links={publicNavLinks}
        cta={{ label: "Start free", href: "/signup" }}
      />

      <main>
        <Section width="wide" className="pt-2xl">
          <div className="max-w-3xl">
            <p className="text-[13px] font-medium uppercase tracking-[0.05em] text-brand-green">
              Pricing
            </p>
            <h1 className="mt-md font-display text-[28px] font-medium leading-tight sm:text-[36px]">
              Plans and pricing
            </h1>
            <p className="mt-lg text-[16px] leading-relaxed text-ink-muted">
              Prices are shown in the currency for your region — ₹ in India, $
              everywhere else — and match what our payment provider charges.
              Both plans include the full guest product: Google reviews with
              private feedback, AI review drafts, the live digital menu, social
              links, UPI payments and Wi-Fi sharing. Starter adds unlimited
              scans and higher limits. Loyalty is coming soon.
            </p>
            <p className="mt-sm text-[12px] text-ink-muted">
              Showing prices for {regionLabel(region)}.
            </p>
          </div>
        </Section>

        <Section width="wide">
          <div className="grid gap-md sm:grid-cols-2">
            {planOrder.map((id) => {
              const plan = plans[id];
              const cta = ctaFor(plan);
              const summary = planSummary(plan);
              return (
                <div
                  key={id}
                  className="flex flex-col rounded-card border border-black/10 bg-white p-lg shadow-soft"
                >
                  <h2 className="text-[15px] font-medium">{plan.name}</h2>
                  <p className="mt-md text-[24px] font-medium">
                    {planPriceLabel(plan, region)}
                  </p>
                  {summary ? (
                    <p className="mt-sm text-[12px] leading-relaxed text-ink-muted">
                      {summary}
                    </p>
                  ) : null}

                  <PlanInclusionList
                    planId={plan.id}
                    className="mt-lg flex-1 content-start"
                  />

                  <dl className="mt-lg grid gap-sm border-t border-black/10 pt-lg text-[13px]">
                    <div className="flex justify-between gap-md">
                      <dt className="text-ink-muted">Locations</dt>
                      <dd>{limitLabel(plan.locations)}</dd>
                    </div>
                    <div className="flex justify-between gap-md">
                      <dt className="text-ink-muted">Monthly scans</dt>
                      <dd>{limitLabel(plan.monthly_scans)}</dd>
                    </div>
                    <div className="flex justify-between gap-md">
                      <dt className="text-ink-muted">Menu items</dt>
                      <dd>{limitLabel(plan.page.menu_items)}</dd>
                    </div>
                    <div className="flex justify-between gap-md">
                      <dt className="text-ink-muted">AI dish photos</dt>
                      <dd>{aiImageAllowanceLabel(plan.page.ai_images)}</dd>
                    </div>
                    <div className="flex justify-between gap-md">
                      <dt className="text-ink-muted">Billing cycle</dt>
                      <dd>
                        {plan.id === "free" ||
                        plan.prices[region].amount_minor === null
                          ? "—"
                          : "Monthly"}
                      </dd>
                    </div>
                  </dl>

                  {plan.id === "starter" ? (
                    <p className="mt-md text-[12px] leading-relaxed text-ink-muted">
                      Same features as Free — the difference is the limits:
                      unlimited scans, 60 menu items and 15 AI dish photos a
                      month.
                    </p>
                  ) : null}

                  {plan.id === "free" ? (
                    <p className="mt-md text-[12px] leading-relaxed text-ink-muted">
                      {planPriceLabel(plan, region)} — no payment needed.
                      Questions before you start?{" "}
                      <Link
                        href="/contact"
                        className="text-ink underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-blue"
                      >
                        Contact us
                      </Link>
                      .
                    </p>
                  ) : null}

                  <div className="mt-xl">
                    <ButtonLink
                      href={cta.href}
                      size="md"
                      variant={plan.id === "starter" ? "primary" : "secondary"}
                      className="w-full"
                    >
                      {cta.label}
                    </ButtonLink>
                  </div>
                </div>
              );
            })}
          </div>

          <p className="mt-sm text-[12px] leading-relaxed text-ink-muted">
            Feature lists are identical on both plans; only the limits change.
            Prices and limits are set per region and are never converted
            between currencies.
          </p>

          <div className="mt-2xl grid gap-lg text-[13px] leading-relaxed text-ink-muted">
            <p>
              <strong className="text-ink">Billing cycle:</strong> paid plans are
              billed monthly in advance and renew automatically until cancelled.
            </p>
            <p>
              <strong className="text-ink">Currency and taxes:</strong> customers
              in India are billed in ₹. Prices for the United States and United
              Kingdom, and for every other country, are shown in $. USD billing
              is not live yet, so international customers can use Free and{" "}
              <Link
                href="/contact"
                className="text-ink underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-blue"
              >
                contact us
              </Link>{" "}
              for a paid plan until it is. Applicable taxes (GST, VAT, sales
              tax) will be added where legally required once international
              billing is live.
            </p>
            <p>
              Free is free forever and does not need a payment.
            </p>
            <p>
              By subscribing you agree to our{" "}
              <Link
                href="/terms"
                className="text-ink underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-blue"
              >
                Terms &amp; Conditions
              </Link>
              ,{" "}
              <Link
                href="/payment-policy"
                className="text-ink underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-blue"
              >
                Payment Policy
              </Link>{" "}
              and{" "}
              <Link
                href="/cancellation-policy"
                className="text-ink underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-blue"
              >
                Cancellation Policy
              </Link>
              . Refund rules are in the{" "}
              <Link
                href="/refund-policy"
                className="text-ink underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-blue"
              >
                Refund Policy
              </Link>
              .
            </p>
          </div>
        </Section>
      </main>

      <Footer />
    </>
  );
}
