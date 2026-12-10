import { q, q1 } from "@/lib/db";
import { PLANS, effectivePlan, type PlanId } from "@/lib/plans";
import { rootDomain } from "./websites";

export interface OrgProfile {
  companyName?: string;
  website?: string;
  services?: string[];
  techStack?: string[];
  senderName?: string;
  senderTitle?: string;
  tone?: string;
  about?: string;
  portfolio?: string;
  availability?: string;
  targetCountries?: string[];
}

export async function getOrg(orgId: string) {
  const o = await q1<{ id: string; name: string; plan: PlanId; trial_ends_at: string; profile: OrgProfile; stripe_customer_id: string | null }>(
    "SELECT id, name, plan, trial_ends_at, profile, stripe_customer_id FROM orgs WHERE id=$1",
    [orgId],
  );
  if (!o) throw new Error("Organisation not found");
  return o;
}

export function normName(name: string) {
  return name.toLowerCase().replace(/\b(gmbh|ltd|llc|inc|ag|corp|limited|pvt|bv|sa|se|kg|ug)\b\.?/g, "").replace(/[^a-z0-9]/g, "");
}

export const keyFor = (company: string, website?: string | null) => {
  if (website) {
    try {
      return rootDomain(new URL(website).hostname);
    } catch { /* fall through */ }
  }
  return `name:${normName(company)}`;
};

export async function quota(orgId: string) {
  const org = await getOrg(orgId);
  const { plan, expired } = effectivePlan(org);
  const month = new Date().toISOString().slice(0, 7);
  const u = await q1<{ leads: number; ai_calls: number }>("SELECT leads, ai_calls FROM usage WHERE org_id=$1 AND month=$2", [orgId, month]);
  const used = u?.leads ?? 0;
  const limit = expired ? 0 : plan.leadsPerMonth;
  return { plan: plan.id, planName: plan.name, limit, used, remaining: Math.max(0, limit - used), expired, trialEndsAt: org.trial_ends_at, aiCalls: u?.ai_calls ?? 0 };
}

export interface LeadInput {
  company_name: string;
  website?: string | null;
  industry?: string | null;
  country?: string | null;
  city?: string | null;
  company_size?: string | null;
  description?: string | null;
  public_email?: string | null;
  email_source?: string | null;
  contact_name?: string | null;
  contact_title?: string | null;
  contact_source?: string | null;
  linkedin_url?: string | null;
  requirements?: string[];
  categories?: string[];
  tech?: string[];
  project_type?: string | null;
  remote?: boolean | null;
  budget_hint?: string | null;
  score?: number | null;
  score_breakdown?: unknown;
  source: string;
  source_url?: string | null;
  evidence?: { kind: string; title: string; url?: string; snippet?: string; at?: string }[];
  verification?: "unverified" | "website_verified" | "contact_verified";
  research?: Record<string, unknown>;
  status?: string;
}

const uniq = (a: string[]) => [...new Set(a.filter(Boolean))];

/** Insert or merge a lead. Returns {id, created}. Throws QuotaError if the plan limit is reached. */
export class QuotaError extends Error {}

export async function upsertLead(orgId: string, l: LeadInput): Promise<{ id: string; created: boolean }> {
  const key = keyFor(l.company_name, l.website);
  const nameKey = `name:${normName(l.company_name)}`;
  const existing = await q1<any>("SELECT * FROM leads WHERE org_id=$1 AND (dedupe_key=$2 OR dedupe_key=$3) ORDER BY (dedupe_key=$2) DESC LIMIT 1", [orgId, key, nameKey]);

  if (!existing) {
    const qt = await quota(orgId);
    if (qt.remaining <= 0) throw new QuotaError(qt.expired ? "Your trial has ended – choose a plan to continue." : "Monthly lead limit reached – upgrade your plan for more leads.");
    const row = await q1<{ id: string }>(
      `INSERT INTO leads (org_id, dedupe_key, company_name, website, industry, country, city, company_size, description, public_email, email_source,
         contact_name, contact_title, contact_source, linkedin_url, requirements, categories, tech, project_type, remote, budget_hint, score, score_breakdown,
         source, source_url, evidence, verification, status, research)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21,$22,$23,$24,$25,$26,$27,$28,$29) RETURNING id`,
      [orgId, key, l.company_name, l.website ?? null, l.industry ?? null, l.country ?? null, l.city ?? null, l.company_size ?? null, l.description ?? null,
        l.public_email ?? null, l.email_source ?? null, l.contact_name ?? null, l.contact_title ?? null, l.contact_source ?? null, l.linkedin_url ?? null,
        l.requirements ?? [], l.categories ?? [], l.tech ?? [], l.project_type ?? null, l.remote ?? null, l.budget_hint ?? null, l.score ?? null,
        JSON.stringify(l.score_breakdown ?? {}), l.source, l.source_url ?? null, JSON.stringify(l.evidence ?? []), l.verification ?? "unverified",
        l.status ?? "new_lead", JSON.stringify(l.research ?? {})],
    );
    const month = new Date().toISOString().slice(0, 7);
    await q("INSERT INTO usage(org_id, month, leads) VALUES ($1,$2,1) ON CONFLICT (org_id, month) DO UPDATE SET leads = usage.leads + 1", [orgId, month]);
    return { id: row!.id, created: true };
  }

  // merge: never overwrite known facts with blanks; union arrays; append new evidence
  const evidence = [...(existing.evidence ?? [])];
  for (const e of l.evidence ?? []) if (!evidence.find((x: any) => x.url && x.url === e.url && x.kind === e.kind)) evidence.push(e);
  const rank = { unverified: 0, website_verified: 1, contact_verified: 2 } as const;
  const verification = rank[(l.verification ?? "unverified") as keyof typeof rank] > rank[existing.verification as keyof typeof rank] ? l.verification : existing.verification;
  const website = existing.website ?? l.website ?? null;
  await q(
    `UPDATE leads SET dedupe_key=$2, website=$3, industry=COALESCE(industry,$4), country=COALESCE(country,$5), city=COALESCE(city,$6),
       company_size=COALESCE(company_size,$7), description=COALESCE(description,$8), public_email=COALESCE(public_email,$9), email_source=COALESCE(email_source,$10),
       contact_name=COALESCE(contact_name,$11), contact_title=COALESCE(contact_title,$12), contact_source=COALESCE(contact_source,$13),
       linkedin_url=COALESCE(linkedin_url,$14), requirements=$15, categories=$16, tech=$17, project_type=COALESCE($18, project_type),
       remote=COALESCE(remote,$19), budget_hint=COALESCE(budget_hint,$20), score=COALESCE($21, score), score_breakdown=CASE WHEN $21::int IS NULL THEN score_breakdown ELSE $22::jsonb END,
       evidence=$23::jsonb, verification=$24, research = research || $25::jsonb, updated_at=now()
     WHERE id=$1`,
    [existing.id, website ? keyFor(l.company_name, website) : existing.dedupe_key, website, l.industry ?? null, l.country ?? null, l.city ?? null, l.company_size ?? null,
      l.description ?? null, l.public_email ?? null, l.email_source ?? null, l.contact_name ?? null, l.contact_title ?? null, l.contact_source ?? null, l.linkedin_url ?? null,
      uniq([...(existing.requirements ?? []), ...(l.requirements ?? [])]), uniq([...(existing.categories ?? []), ...(l.categories ?? [])]),
      uniq([...(existing.tech ?? []), ...(l.tech ?? [])]), l.project_type ?? null, l.remote ?? null, l.budget_hint ?? null, l.score ?? null,
      JSON.stringify(l.score_breakdown ?? {}), JSON.stringify(evidence), verification, JSON.stringify(l.research ?? {})],
  );
  return { id: existing.id, created: false };
}

export async function addEvent(orgId: string, leadId: string, type: string, message: string, o: { userId?: string | null; agent?: string | null; meta?: unknown } = {}) {
  await q("INSERT INTO lead_events(org_id, lead_id, user_id, agent_key, type, message, meta) VALUES ($1,$2,$3,$4,$5,$6,$7)", [
    orgId, leadId, o.userId ?? null, o.agent ?? null, type, message.slice(0, 1000), JSON.stringify(o.meta ?? {}),
  ]);
}

export async function setStatus(orgId: string, leadId: string, status: string, o: { userId?: string | null; agent?: string | null; note?: string } = {}) {
  const cur = await q1<{ status: string }>("SELECT status FROM leads WHERE id=$1 AND org_id=$2", [leadId, orgId]);
  if (!cur || cur.status === status) return false;
  await q("UPDATE leads SET status=$3, updated_at=now() WHERE id=$1 AND org_id=$2", [leadId, orgId, status]);
  await addEvent(orgId, leadId, "status", `Status changed: ${cur.status} → ${status}${o.note ? ` (${o.note})` : ""}`, { userId: o.userId, agent: o.agent, meta: { from: cur.status, to: status } });
  return true;
}

export { PLANS };
