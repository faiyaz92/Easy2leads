export type PlanId = "trial" | "starter" | "growth" | "scale";

export interface Plan {
  id: PlanId;
  name: string;
  priceUsd: number; // per month
  leadsPerMonth: number;
  seats: number;
  blurb: string;
  features: string[];
}

export const PLANS: Record<PlanId, Plan> = {
  trial: {
    id: "trial",
    name: "Free Trial",
    priceUsd: 0,
    leadsPerMonth: 25,
    seats: 2,
    blurb: "14 days to see Easy2Leads work for your business.",
    features: ["25 leads", "All 17 AI agents", "2 seats"],
  },
  starter: {
    id: "starter",
    name: "Starter",
    priceUsd: 49,
    leadsPerMonth: 150,
    seats: 2,
    blurb: "For freelancers and small studios.",
    features: ["150 leads / month", "All 17 AI agents", "AI outreach drafts", "2 seats"],
  },
  growth: {
    id: "growth",
    name: "Growth",
    priceUsd: 149,
    leadsPerMonth: 600,
    seats: 8,
    blurb: "For software agencies with a sales team.",
    features: ["600 leads / month", "Full CRM pipeline", "Proposal generator", "8 seats", "Priority queue"],
  },
  scale: {
    id: "scale",
    name: "Scale",
    priceUsd: 399,
    leadsPerMonth: 3000,
    seats: 30,
    blurb: "For IT outsourcing companies at volume.",
    features: ["3,000 leads / month", "Unlimited pipelines", "Sales analytics", "30 seats", "Dedicated support"],
  },
};

export const PAID_PLANS: PlanId[] = ["starter", "growth", "scale"];

export function effectivePlan(org: { plan: PlanId; trial_ends_at: string | Date }): { plan: Plan; expired: boolean } {
  const plan = PLANS[org.plan] ?? PLANS.trial;
  const expired = org.plan === "trial" && new Date(org.trial_ends_at).getTime() < Date.now();
  return { plan, expired };
}
