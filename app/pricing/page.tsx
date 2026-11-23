import type { Metadata } from "next";
import Link from "next/link";
import { ButtonLink } from "@/components/button";
import { Footer } from "@/components/footer";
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

export const metadata: Metadata = {
  title: "Pricing — Syehere",
  description:
    "Syehere plan prices in INR: Free and Starter, with locations, monthly scans, loyalty and Google auto-reply availability.",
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
    case "starter":
      return "Higher limits for your review funnel, customer page and analytics.";
    default:
      return null;
  }
}

function included(value: boolean): string {
  return value ? "Yes" : "No";
}

export default function PricingPage() {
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
              Prices are in INR and match what our payment provider charges.
              Every plan includes the review funnel, the customer page and the
              dashboard. Both plans include loyalty and Google review
              auto-reply.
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
                    {planPriceLabel(plan)}
                  </p>
                  {summary ? (
                    <p className="mt-sm text-[12px] leading-relaxed text-ink-muted">
                      {summary}
                    </p>
                  ) : null}

                  <dl className="mt-lg grid flex-1 gap-sm text-[13px]">
                    <div className="flex justify-between gap-md">
                      <dt className="text-ink-muted">Locations</dt>
                      <dd>{limitLabel(plan.locations)}</dd>
                    </div>
                    <div className="flex justify-between gap-md">
                      <dt className="text-ink-muted">Monthly scans</dt>
                      <dd>{limitLabel(plan.monthly_scans)}</dd>
                    </div>
                    <div className="flex justify-between gap-md">
                      <dt className="text-ink-muted">Loyalty</dt>
                      <dd>{included(plan.loyalty)}</dd>
                    </div>
                    <div className="flex justify-between gap-md">
                      <dt className="text-ink-muted">Google auto-reply</dt>
                      <dd>{plan.google_auto_reply ? "Yes" : "No"}</dd>
                    </div>
                    <div className="flex justify-between gap-md">
                      <dt className="text-ink-muted">AI dish photos</dt>
                      <dd>{aiImageAllowanceLabel(plan.page.ai_images)}</dd>
                    </div>
                    <div className="flex justify-between gap-md">
                      <dt className="text-ink-muted">Billing cycle</dt>
                      <dd>{plan.price_inr_paise === null ? "—" : "Monthly"}</dd>
                    </div>
                  </dl>

                  {plan.id === "starter" ? (
                    <p className="mt-md text-[12px] leading-relaxed text-ink-muted">
                      Starter includes loyalty and Google review auto-reply,
                      with higher limits than Free.
                    </p>
                  ) : null}

                  {plan.id === "free" ? (
                    <p className="mt-md text-[12px] leading-relaxed text-ink-muted">
                      ₹0 — no payment needed. Questions before you start?{" "}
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
            Free keeps its current feature set until its pricing is confirmed
            separately.
          </p>

          <div className="mt-2xl grid gap-lg text-[13px] leading-relaxed text-ink-muted">
            <p>
              <strong className="text-ink">Billing cycle:</strong> paid plans are
              billed monthly in advance and renew automatically until cancelled.
            </p>
            <p>
              <strong className="text-ink">Currency and taxes:</strong> Indian
              customers are billed in ₹ via Cashfree. Paid-plan billing for
              international customers is not yet available; they may sign up and
              use the Free tier only until a second payment provider is added for
              global/USD billing. Applicable taxes (GST, VAT, sales tax) will be
              added where legally required once international billing is live.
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
