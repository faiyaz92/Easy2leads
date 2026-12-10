// Shared between server and client — no server-only imports here.

export const PIPELINE = [
  { key: "new_lead", label: "New Lead" },
  { key: "researching", label: "Researching" },
  { key: "qualified", label: "Qualified" },
  { key: "outreach_draft_ready", label: "Outreach Draft Ready" },
  { key: "contacted", label: "Contacted" },
  { key: "interested", label: "Interested" },
  { key: "meeting_scheduled", label: "Meeting Scheduled" },
  { key: "proposal_sent", label: "Proposal Sent" },
  { key: "negotiation", label: "Negotiation" },
  { key: "converted", label: "Converted Client" },
  { key: "not_interested", label: "Not Interested" },
] as const;

export type LeadStatus = (typeof PIPELINE)[number]["key"];
export const STATUS_KEYS = PIPELINE.map((p) => p.key) as LeadStatus[];
export const statusLabel = (k: string) => PIPELINE.find((p) => p.key === k)?.label ?? k;

export const CATEGORIES = [
  "Website Development",
  "Web Application Development",
  "Mobile Application Development",
  "Frontend Development",
  "Backend Development",
  "Full Stack Development",
  "UI/UX Design",
  "E-commerce Development",
  "Custom Software Development",
  "SaaS Development",
  "AI Automation",
  "API Integration",
  "Dedicated Developers",
  "IT Outsourcing",
] as const;
export type Category = (typeof CATEGORIES)[number];

export const COMPANY_SIZES = ["1-10", "11-50", "51-200", "201-500", "501-1000", "1000+"] as const;

export type ScoreBand = "high" | "medium" | "low" | "research";
export function scoreBand(score: number | null | undefined): { band: ScoreBand; label: string } {
  if (score == null) return { band: "research", label: "Needs Further Research" };
  if (score >= 80) return { band: "high", label: "High Potential" };
  if (score >= 60) return { band: "medium", label: "Medium Potential" };
  if (score >= 40) return { band: "low", label: "Low Potential" };
  return { band: "research", label: "Needs Further Research" };
}

export const OUTREACH_KINDS = [
  { key: "email", label: "Email Draft", channel: "email" },
  { key: "linkedin_connect", label: "LinkedIn Connection Message", channel: "linkedin" },
  { key: "linkedin_followup", label: "LinkedIn Follow-up", channel: "linkedin" },
  { key: "followup", label: "Email Follow-up", channel: "email" },
  { key: "proposal", label: "Project Proposal", channel: "document" },
  { key: "meeting_request", label: "Meeting Request", channel: "email" },
] as const;
export type OutreachKind = (typeof OUTREACH_KINDS)[number]["key"];

export const VERIFICATION_LABEL: Record<string, string> = {
  unverified: "Unverified",
  website_verified: "Website verified",
  contact_verified: "Contact verified",
};
