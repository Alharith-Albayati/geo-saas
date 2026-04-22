export const PLAN_LIMITS = {
  starter: { brands: 1, prompts: 20, scansPerMonth: 4, engines: 3 },
  pro: { brands: 3, prompts: 100, scansPerMonth: 30, engines: 5 },
  agency: { brands: 10, prompts: 500, scansPerMonth: 120, engines: 5 },
} as const;

export type PlanTier = keyof typeof PLAN_LIMITS;
