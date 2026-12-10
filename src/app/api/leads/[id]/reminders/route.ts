import { z } from "zod";
import { body, route, HttpError } from "@/lib/api";
import { q1 } from "@/lib/db";
import { addEvent } from "@/server/leads";

const schema = z.object({ text: z.string().trim().min(1).max(300), dueAt: z.string().refine((v) => !isNaN(Date.parse(v)), "Invalid date") });

export const POST = route<{ id: string }>({ role: "sales" }, async (req, s, ctx) => {
  const { id } = await ctx.params;
  const d = await body(req, schema);
  if (!(await q1("SELECT 1 FROM leads WHERE id=$1 AND org_id=$2", [id, s.orgId]))) throw new HttpError(404, "Lead not found");
  const r = await q1("INSERT INTO reminders(org_id, lead_id, user_id, text, due_at) VALUES ($1,$2,$3,$4,$5) RETURNING *", [s.orgId, id, s.userId, d.text, new Date(d.dueAt).toISOString()]);
  await addEvent(s.orgId, id, "note", `Reminder set: ${d.text}`, { userId: s.userId });
  return r;
});
