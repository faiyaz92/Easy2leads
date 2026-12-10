import { route } from "@/lib/api";
import { aiConfigured } from "@/lib/ai";
import { getOrg, quota } from "@/server/leads";
import { PLANS } from "@/lib/plans";

export const GET = route({}, async (_req, s) => {
  const org = await getOrg(s.orgId);
  const qt = await quota(s.orgId);
  return {
    user: { id: s.userId, name: s.name, email: s.email, role: s.role },
    org: { id: org.id, name: org.name, plan: org.plan, profile: org.profile },
    quota: qt,
    plans: PLANS,
    aiConfigured: aiConfigured(),
  };
});
