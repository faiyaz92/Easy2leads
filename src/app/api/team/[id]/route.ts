import { z } from "zod";
import { body, route, HttpError } from "@/lib/api";
import { q, q1 } from "@/lib/db";

export const PATCH = route<{ id: string }>({ role: "admin" }, async (req, s, ctx) => {
  const { id } = await ctx.params;
  const d = await body(req, z.object({ role: z.enum(["admin", "sales", "viewer"]) }));
  const u = await q1<{ role: string }>("SELECT role FROM users WHERE id=$1 AND org_id=$2", [id, s.orgId]);
  if (!u) throw new HttpError(404, "Member not found");
  if (u.role === "owner") throw new HttpError(403, "The owner's role cannot be changed");
  await q("UPDATE users SET role=$3 WHERE id=$1 AND org_id=$2", [id, s.orgId, d.role]);
  return { ok: true };
});

export const DELETE = route<{ id: string }>({ role: "admin" }, async (_req, s, ctx) => {
  const { id } = await ctx.params;
  const u = await q1<{ role: string }>("SELECT role FROM users WHERE id=$1 AND org_id=$2", [id, s.orgId]);
  if (!u) throw new HttpError(404, "Member not found");
  if (u.role === "owner") throw new HttpError(403, "The owner cannot be removed");
  if (id === s.userId) throw new HttpError(400, "You cannot remove yourself");
  await q("DELETE FROM users WHERE id=$1 AND org_id=$2", [id, s.orgId]);
  return { ok: true };
});
