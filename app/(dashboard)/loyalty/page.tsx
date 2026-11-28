import { LoyaltyComingSoon } from "@/components/dashboard/loyalty/coming-soon";
import { resolveDemoScenario } from "@/lib/mock/demo";

/**
 * `/loyalty` is a coming-soon screen until loyalty ships (2026-11-28). The built
 * screens stay in `components/dashboard/loyalty/` for launch day; see
 * `LOYALTY_COMING_SOON` in `lib/plan-features.ts`.
 */
export default async function LoyaltyPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  const demo = resolveDemoScenario(params.demo);
  return <LoyaltyComingSoon demo={demo} />;
}
