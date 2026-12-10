import { z } from "zod";
import { body, route, HttpError } from "@/lib/api";
import { q, q1 } from "@/lib/db";
import { CATEGORIES, COMPANY_SIZES } from "@/lib/constants";
import { enqueue } from "@/server/jobs";
import { quota } from "@/server/leads";
import { sourceStatus } from "@/server/sources";

const schema = z.object({
  country: z.string().trim().max(60).optional(),
  city: z.string().trim().max(60).optional(),
  industry: z.string().trim().max(60).optional(),
  companySize: z.enum(COMPANY_SIZES).optional(),
  technologies: z.array(z.string().trim().min(1).max(40)).max(8).default([]),
  projectTypes: z.array(z.enum(CATEGORIES)).max(14).default([]),
  budgetRange: z.string().trim().max(40).optional(),
  jobRequirements: z.string().trim().max(200).optional(),
  remoteOnly: z.boolean().default(false),
  limit: z.number().int().min(3).max(60).default(15),
});

export const GET = route({}, async (_req, s) => {
  const runs = await q("SELECT id, params, status, stats, error, created_at, finished_at FROM discovery_runs WHERE org_id=$1 ORDER BY created_at DESC LIMIT 10", [s.orgId]);
  return { runs, sources: sourceStatus() };
});

export const POST = route({ role: "sales" }, async (req, s) => {
  const d = await body(req, schema);
  const qt = await quota(s.orgId);
  if (qt.remaining <= 0) throw new HttpError(402, qt.expired ? "Your trial has ended – choose a plan to continue." : "Monthly lead limit reached – upgrade your plan.", "quota");
  if (await q1("SELECT 1 FROM discovery_runs WHERE org_id=$1 AND status IN ('queued','running') AND created_at > now() - interval '30 minutes'", [s.orgId]))
    throw new HttpError(409, "A discovery run is already in progress. Wait for it to finish.");
  const run = await q1<{ id: string }>("INSERT INTO discovery_runs(org_id, user_id, params) VALUES ($1,$2,$3) RETURNING id", [s.orgId, s.userId, JSON.stringify(d)]);
  await enqueue("discovery", s.orgId, { runId: run!.id });
  return { runId: run!.id };
});
