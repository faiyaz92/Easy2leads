import { scoreBand } from "@/lib/constants";

export interface ScoreInput {
  openRoles: number;                // developer/design roles found for this company
  categories: string[];             // detected service categories
  tech: string[];                   // detected technologies
  ownTech: string[];                // technologies the selling company offers
  ownCategories: string[];          // services the selling company offers
  websiteVerified: boolean;
  contactVerified: boolean;
  hasPublicEmail: boolean;
  companySize?: string | null;
  remote?: boolean | null;
  newestPostingDays?: number | null;
  websiteOpportunities: number;     // outdated-site signals found by the Website Analyzer
  aiAdjustment?: number;            // -10..+10 from the AI qualification pass
}

export interface ScoreResult {
  score: number;
  band: ReturnType<typeof scoreBand>;
  breakdown: { factor: string; points: number; max: number; note: string }[];
}

const clamp = (n: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, n));

export function scoreLead(i: ScoreInput): ScoreResult {
  const b: ScoreResult["breakdown"] = [];
  const add = (factor: string, points: number, max: number, note: string) => b.push({ factor, points: Math.round(points), max, note });

  // 1. Genuine development demand (30)
  const demand = i.openRoles <= 0 ? 0 : clamp(12 + i.openRoles * 6, 0, 30);
  add("Development demand", demand, 30, i.openRoles ? `${i.openRoles} open engineering/design role(s)` : "No active hiring signal found");

  // 2. Service fit (20)
  const overlap = i.categories.filter((c) => i.ownCategories.length === 0 || i.ownCategories.includes(c)).length;
  const fit = clamp(overlap * 7, 0, 20);
  add("Service fit", fit, 20, overlap ? `${overlap} matching service categor${overlap > 1 ? "ies" : "y"}` : "No matching services detected");

  // 3. Tech overlap (10)
  const techOverlap = i.ownTech.length ? i.tech.filter((t) => i.ownTech.map((x) => x.toLowerCase()).includes(t.toLowerCase())).length : Math.min(i.tech.length, 2);
  const tech = clamp(techOverlap * 3.5, 0, 10);
  add("Technology match", tech, 10, techOverlap ? `${techOverlap} technologies you work with` : "No known technology overlap");

  // 4. Verified website (10) / verified contact (10)
  add("Verified website", i.websiteVerified ? 10 : 0, 10, i.websiteVerified ? "Official site confirmed" : "Official website not confirmed");
  add("Public contact", i.contactVerified ? 10 : i.hasPublicEmail ? 5 : 0, 10, i.contactVerified ? "Business e-mail found on official site" : i.hasPublicEmail ? "E-mail found but not verified" : "No public business e-mail");

  // 5. Company size (10)
  const sizeScore: Record<string, number> = { "1-10": 5, "11-50": 10, "51-200": 10, "201-500": 8, "501-1000": 5, "1000+": 3 };
  const size = i.companySize ? sizeScore[i.companySize] ?? 4 : 4;
  add("Company size", size, 10, i.companySize ? `Size ${i.companySize}` : "Size unknown");

  // 6. Outsourcing-friendly (5)
  add("Remote / outsourcing friendly", i.remote ? 5 : 1, 5, i.remote ? "Remote-friendly roles" : "On-site preference");

  // 7. Freshness (5)
  const days = i.newestPostingDays;
  const fresh = days == null ? 2 : days <= 7 ? 5 : days <= 21 ? 3 : 1;
  add("Freshness", fresh, 5, days == null ? "Posting date unknown" : `Newest signal ${days} day(s) ago`);

  // 8. Website opportunity (bonus up to 5, counted inside 100 by shrinking nothing – capped)
  const web = clamp(i.websiteOpportunities * 2, 0, 5);
  add("Website opportunity", web, 5, i.websiteOpportunities ? `${i.websiteOpportunities} improvement signal(s) on their site` : "None detected");

  let score = b.reduce((s, x) => s + x.points, 0);
  if (i.aiAdjustment) {
    const adj = clamp(Math.round(i.aiAdjustment), -10, 10);
    add("AI fit assessment", adj, 10, adj >= 0 ? "AI judged the need as strong" : "AI judged the need as weak");
    score += adj;
  }
  score = clamp(Math.round(score), 0, 100);
  return { score, band: scoreBand(score), breakdown: b };
}
