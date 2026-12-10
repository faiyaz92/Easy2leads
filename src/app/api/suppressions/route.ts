import { z } from "zod";
import { body, route } from "@/lib/api";
import { q } from "@/lib/db";

export const GET = route({}, async (_req, s) => ({ items: await q("SELECT email, reason, created_at FROM suppressions WHERE org_id=$1 ORDER BY created_at DESC LIMIT 200", [s.orgId]) }));

export const POST = route({ role: "sales" }, async (req, s) => {
  const d = await body(req, z.object({ email: z.string().trim().toLowerCase().email(), reason: z.string().trim().max(200).optional() }));
  await q("INSERT INTO suppressions(org_id, email, reason) VALUES ($1,$2,$3) ON CONFLICT DO NOTHING", [s.orgId, d.email, d.reason ?? "Opted out"]);
  // also stop any pending drafts to that address
  await q("UPDATE outreach SET status='rejected', error='Recipient opted out' WHERE org_id=$1 AND lower(to_email)=$2 AND status IN ('draft','approved')", [s.orgId, d.email]);
  return { ok: true };
});
