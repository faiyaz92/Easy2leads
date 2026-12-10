import { route, HttpError } from "@/lib/api";
import { aiConfigured } from "@/lib/ai";
import { q1 } from "@/lib/db";
import { enqueue } from "@/server/jobs";

export const POST = route<{ id: string }>({ role: "sales" }, async (_req, s, ctx) => {
  const { id } = await ctx.params;
  if (!aiConfigured()) throw new HttpError(400, "AI is not configured on this server (ANTHROPIC_API_KEY).", "ai_off");
  const lead = await q1("SELECT 1 FROM leads WHERE id=$1 AND org_id=$2", [id, s.orgId]);
  if (!lead) throw new HttpError(404, "Lead not found");
  const jobId = await enqueue("deep_research", s.orgId, { leadId: id, userId: s.userId });
  return { queued: true, jobId };
});
