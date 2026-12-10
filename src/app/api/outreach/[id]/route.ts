import { z } from "zod";
import { body, route } from "@/lib/api";
import { approveOutreach, rejectOutreach, sendApproved } from "@/server/outreach";

const schema = z.object({
  action: z.enum(["approve", "reject", "send", "mark_sent"]),
  subject: z.string().trim().max(200).nullable().optional(),
  body: z.string().trim().min(1).max(8000).optional(),
});

export const PATCH = route<{ id: string }>({ role: "sales" }, async (req, s, ctx) => {
  const { id } = await ctx.params;
  const d = await body(req, schema);
  switch (d.action) {
    case "approve": return approveOutreach(s.orgId, id, s.userId, { subject: d.subject, body: d.body });
    case "reject": await rejectOutreach(s.orgId, id, s.userId); return { id, status: "rejected" };
    case "send": return sendApproved(s.orgId, id, s.userId, "send");
    case "mark_sent": return sendApproved(s.orgId, id, s.userId, "mark_sent");
  }
});
