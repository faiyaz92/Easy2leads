import { z } from "zod";
import { body, route, HttpError } from "@/lib/api";
import { aiConfigured } from "@/lib/ai";
import { OUTREACH_KINDS, type OutreachKind } from "@/lib/constants";
import { generateOutreach } from "@/server/outreach";

const schema = z.object({
  kind: z.enum(OUTREACH_KINDS.map((k) => k.key) as [string, ...string[]]),
  availability: z.string().trim().max(300).optional(),
});

export const POST = route<{ id: string }>({ role: "sales" }, async (req, s, ctx) => {
  const { id } = await ctx.params;
  const d = await body(req, schema);
  if (!aiConfigured()) throw new HttpError(400, "AI is not configured on this server (ANTHROPIC_API_KEY).", "ai_off");
  const draftId = await generateOutreach({ orgId: s.orgId, userId: s.userId }, id, d.kind as OutreachKind, { availability: d.availability });
  return { id: draftId, status: "draft" };
});
