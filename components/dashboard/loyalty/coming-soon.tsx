import { ButtonLink } from "@/components/button";
import type { DemoScenario } from "@/lib/mock/demo";

/**
 * `/loyalty` while loyalty is not live yet (owner decision 2026-11-28).
 *
 * The real screens stay in this folder for launch; this panel is what every
 * plan sees until `LOYALTY_COMING_SOON` in `lib/plan-features.ts` is false.
 */
export function LoyaltyComingSoon({ demo }: { demo: DemoScenario }) {
  return (
    <div className="mx-auto max-w-xl py-3xl text-center">
      <p className="text-[13px] font-medium uppercase tracking-[0.05em] text-brand-green">
        Coming soon
      </p>
      <h1 className="mt-md font-display text-[28px] font-medium leading-tight sm:text-[34px]">
        Loyalty is coming soon
      </h1>
      <p className="mt-lg text-[15px] leading-relaxed text-ink-muted">
        Stamp cards and rewards are built, but they are not switched on yet.
        They will be available after launch, once the details are settled. Until
        then the review funnel, customer page, feedback and analytics work as
        usual.
      </p>
      <div className="mt-2xl flex flex-wrap justify-center gap-md">
        <ButtonLink href={`/dashboard?demo=${demo}`} size="lg">
          Back to dashboard
        </ButtonLink>
      </div>
    </div>
  );
}
