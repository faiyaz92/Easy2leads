import { z } from "zod";
import { body, route } from "@/lib/api";
import { q } from "@/lib/db";

export const PATCH = route<{ id: string }>({ role: "sales" }, async (req, s, ctx) => {
  const { id } = await ctx.params;
  const d = await body(req, z.object({ done: z.boolean() }));
  await q("UPDATE reminders SET done=$3 WHERE id=$1 AND org_id=$2", [id, s.orgId, d.done]);
  return { ok: true };
});
