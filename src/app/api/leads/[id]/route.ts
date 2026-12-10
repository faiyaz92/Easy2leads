import { z } from "zod";
import { body, route, HttpError } from "@/lib/api";
import { q, q1 } from "@/lib/db";
import { STATUS_KEYS } from "@/lib/constants";
import { addEvent, setStatus } from "@/server/leads";

type P = { id: string };
const uuid = (id: string) => {
  if (!/^[0-9a-f-]{36}$/i.test(id)) throw new HttpError(404, "Lead not found");
  return id;
};

export const GET = route<P>({}, async (_req, s, ctx) => {
  const id = uuid((await ctx.params).id);
  const lead = await q1("SELECT * FROM leads WHERE id=$1 AND org_id=$2", [id, s.orgId]);
  if (!lead) throw new HttpError(404, "Lead not found");
  const events = await q(
    `SELECT e.id, e.type, e.message, e.agent_key, e.created_at, u.name user_name FROM lead_events e LEFT JOIN users u ON u.id=e.user_id
     WHERE e.lead_id=$1 ORDER BY e.created_at DESC LIMIT 100`, [id]);
  const outreach = await q("SELECT * FROM outreach WHERE lead_id=$1 ORDER BY created_at DESC", [id]);
  const reminders = await q("SELECT * FROM reminders WHERE lead_id=$1 ORDER BY done, due_at", [id]);
  const tasks = await q("SELECT agent_key, task, status, result, started_at FROM agent_activity WHERE lead_id=$1 ORDER BY started_at DESC LIMIT 30", [id]);
  return { lead, events, outreach, reminders, tasks };
});

const patch = z.object({
  status: z.enum(STATUS_KEYS as [string, ...string[]]).optional(),
  note: z.string().trim().min(1).max(2000).optional(),
  contact_name: z.string().trim().max(120).nullable().optional(),
  contact_title: z.string().trim().max(120).nullable().optional(),
  public_email: z.string().trim().email().max(160).nullable().optional(),
  industry: z.string().trim().max(120).nullable().optional(),
  country: z.string().trim().max(80).nullable().optional(),
  city: z.string().trim().max(80).nullable().optional(),
});

export const PATCH = route<P>({ role: "sales" }, async (req, s, ctx) => {
  const id = uuid((await ctx.params).id);
  const d = await body(req, patch);
  const lead = await q1<any>("SELECT id FROM leads WHERE id=$1 AND org_id=$2", [id, s.orgId]);
  if (!lead) throw new HttpError(404, "Lead not found");
  if (d.status) await setStatus(s.orgId, id, d.status, { userId: s.userId });
  if (d.note) await addEvent(s.orgId, id, "note", d.note, { userId: s.userId });
  const fields = ["contact_name", "contact_title", "public_email", "industry", "country", "city"] as const;
  const sets: string[] = [];
  const args: unknown[] = [id, s.orgId];
  for (const f of fields) if (f in d) { args.push((d as any)[f] ?? null); sets.push(`${f}=$${args.length}`); }
  if (sets.length) {
    if ("public_email" in d) { args.push(d.public_email ? "Entered manually by team" : null); sets.push(`email_source=$${args.length}`); }
    await q(`UPDATE leads SET ${sets.join(", ")}, updated_at=now() WHERE id=$1 AND org_id=$2`, args);
    await addEvent(s.orgId, id, "note", "Lead details edited", { userId: s.userId });
  }
  return { ok: true };
});

export const DELETE = route<P>({ role: "admin" }, async (_req, s, ctx) => {
  const id = uuid((await ctx.params).id);
  await q("DELETE FROM leads WHERE id=$1 AND org_id=$2", [id, s.orgId]);
  return { ok: true };
});
