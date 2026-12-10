import { route } from "@/lib/api";
import { q } from "@/lib/db";
import { smtpConfigured } from "@/server/mailer";

export const GET = route({}, async (req, s) => {
  const status = new URL(req.url).searchParams.get("status");
  const args: unknown[] = [s.orgId];
  let w = "o.org_id=$1";
  if (status) { args.push(status); w += ` AND o.status=$${args.length}`; }
  const rows = await q(
    `SELECT o.*, l.company_name, l.website, l.score, l.verification, l.contact_name, l.public_email FROM outreach o JOIN leads l ON l.id=o.lead_id
     WHERE ${w} ORDER BY o.created_at DESC LIMIT 100`, args);
  return { items: rows, smtp: smtpConfigured() };
});
