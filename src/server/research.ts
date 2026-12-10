import { askJson } from "@/lib/ai";
import { COMPANY_SIZES } from "@/lib/constants";

const GROUND =
  "You are a careful B2B research analyst. Use ONLY the evidence provided. Never invent facts, people, e-mail addresses, numbers or URLs. " +
  "When something is not in the evidence, return null or an empty list.";

export interface CompanyBrief {
  summary: string | null;
  industry: string | null;
  size_range: string | null;
  city: string | null;
  country: string | null;
  likely_needs: string[];
  confidence: "low" | "medium" | "high";
}

export async function companyResearch(orgId: string, ev: { company: string; siteTitle?: string; siteDescription?: string; siteText?: string; jobs: { title: string; snippet: string }[] }): Promise<CompanyBrief> {
  const r = await askJson<CompanyBrief>({
    orgId,
    maxTokens: 700,
    system: `${GROUND} Return JSON: {"summary": string (max 55 words, what the company does), "industry": string|null, "size_range": one of ${JSON.stringify(COMPANY_SIZES)} or null, "city": string|null, "country": string|null, "likely_needs": string[] (software projects the evidence suggests, max 4), "confidence": "low"|"medium"|"high"}`,
    user: JSON.stringify(ev).slice(0, 9000),
  });
  return {
    summary: r.summary ?? null,
    industry: r.industry ?? null,
    size_range: COMPANY_SIZES.includes(r.size_range as any) ? r.size_range : null,
    city: r.city ?? null,
    country: r.country ?? null,
    likely_needs: Array.isArray(r.likely_needs) ? r.likely_needs.slice(0, 4).map(String) : [],
    confidence: (["low", "medium", "high"] as const).includes(r.confidence as any) ? r.confidence : "low",
  };
}

export async function qualificationAdjustment(orgId: string, ev: { company: string; services: string[]; categories: string[]; jobs: string[]; summary?: string | null }) {
  const r = await askJson<{ adjustment: number; rationale: string }>({
    orgId,
    maxTokens: 300,
    system: `${GROUND} You judge how likely a company is to buy outsourced software development from a software agency offering: ${ev.services.join(", ") || "web, mobile and custom software development"}. Return JSON: {"adjustment": integer from -10 to 10 (positive = genuine software development need that an agency could serve; negative = in-house only, non-IT hire, or unclear), "rationale": string (max 25 words)}`,
    user: JSON.stringify(ev).slice(0, 5000),
  });
  return { adjustment: Math.max(-10, Math.min(10, Math.round(Number(r.adjustment) || 0))), rationale: String(r.rationale ?? "").slice(0, 200) };
}

export interface DeepResearch {
  competitors: { name: string; why: string }[];
  market_gaps: string[];
  decision_makers: { role: string; why: string }[];
  named_people: { name: string; title: string }[];
  talking_points: string[];
  note: string;
}

export async function deepResearch(orgId: string, ev: { company: string; description?: string | null; industry?: string | null; size?: string | null; categories: string[]; tech: string[]; siteText?: string; jobs: string[] }): Promise<DeepResearch> {
  const r = await askJson<DeepResearch>({
    orgId,
    maxTokens: 1200,
    system:
      `${GROUND} Return JSON: {"competitors": [{"name","why"}] (up to 4 well-known real competitors in the same space – only if you are confident they exist; label reasoning briefly), ` +
      `"market_gaps": string[] (max 3), "decision_makers": [{"role","why"}] (3 job titles who would own this software decision, based on company size), ` +
      `"named_people": [{"name","title"}] (ONLY people explicitly named with a title in siteText; otherwise []), "talking_points": string[] (max 4 facts from the evidence worth mentioning in outreach), "note": string}`,
    user: JSON.stringify(ev).slice(0, 9000),
  });
  return {
    competitors: (r.competitors ?? []).slice(0, 4).map((c) => ({ name: String(c.name), why: String(c.why ?? "") })),
    market_gaps: (r.market_gaps ?? []).slice(0, 3).map(String),
    decision_makers: (r.decision_makers ?? []).slice(0, 4).map((d) => ({ role: String(d.role), why: String(d.why ?? "") })),
    named_people: (r.named_people ?? []).slice(0, 5).map((p) => ({ name: String(p.name), title: String(p.title ?? "") })),
    talking_points: (r.talking_points ?? []).slice(0, 4).map(String),
    note: "Competitors and market gaps are AI suggestions – verify before using them externally.",
  };
}
