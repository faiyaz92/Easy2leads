import { z } from "zod";
import { body, route, HttpError } from "@/lib/api";
import { q } from "@/lib/db";
import { analyzeUrlLead } from "@/server/pipeline";
import { QuotaError } from "@/server/leads";

const SORTS: Record<string, string> = {
  score: "score DESC NULLS LAST, discovered_at DESC",
  newest: "discovered_at DESC",
  company: "lower(company_name) ASC",
  updated: "updated_at DESC",
};

export const GET = route({}, async (req, s) => {
  const u = new URL(req.url);
  const p = u.searchParams;
  const where: string[] = ["org_id=$1"];
  const args: unknown[] = [s.orgId];
  const add = (sql: string, v: unknown) => { args.push(v); where.push(sql.replace("?", `$${args.length}`)); };

  const search = p.get("search")?.trim();
  if (search) {
    args.push(`%${search.replace(/[%_\\]/g, "")}%`);
    const i = args.length;
    where.push(`(company_name ILIKE $${i} OR description ILIKE $${i} OR website ILIKE $${i} OR public_email ILIKE $${i} OR contact_name ILIKE $${i})`);
  }
  if (p.get("status")) add("status = ?", p.get("status"));
  if (p.get("country")) add("country ILIKE ?", `%${p.get("country")}%`);
  if (p.get("source")) add("source = ?", p.get("source"));
  if (p.get("category")) add("? = ANY(categories)", p.get("category"));
  if (p.get("verification")) add("verification = ?", p.get("verification"));
  const band = p.get("band");
  if (band === "high") where.push("score >= 80");
  else if (band === "medium") where.push("score >= 60 AND score < 80");
  else if (band === "low") where.push("score >= 40 AND score < 60");
  else if (band === "research") where.push("(score < 40 OR score IS NULL)");

  const limit = Math.min(300, Math.max(1, Number(p.get("limit") ?? 25)));
  const page = Math.max(1, Number(p.get("page") ?? 1));
  const order = SORTS[p.get("sort") ?? "score"] ?? SORTS.score;
  const w = where.join(" AND ");

  const rows = await q(
    `SELECT id, company_name, website, industry, country, city, description, public_email, contact_name, contact_title, linkedin_url, requirements, categories, tech,
            project_type, score, source, source_url, verification, status, discovered_at, company_size, remote
     FROM leads WHERE ${w} ORDER BY ${order} LIMIT ${limit} OFFSET ${(page - 1) * limit}`, args);
  const [{ n }] = await q<{ n: number }>(`SELECT count(*)::int n FROM leads WHERE ${w}`, args);
  return { leads: rows, total: n, page, limit };
});

const manual = z.object({ url: z.string().trim().min(4).max(300), name: z.string().trim().max(120).optional() });

export const POST = route({ role: "sales" }, async (req, s) => {
  const d = await body(req, manual);
  try {
    const r = await analyzeUrlLead({ orgId: s.orgId, userId: s.userId }, d.url, d.name);
    return r;
  } catch (e) {
    if (e instanceof QuotaError) throw new HttpError(402, e.message, "quota");
    throw new HttpError(422, (e as Error).message);
  }
});
