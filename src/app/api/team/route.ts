import { z } from "zod";
import { body, route, HttpError } from "@/lib/api";
import { hashPassword } from "@/lib/auth";
import { q, q1 } from "@/lib/db";
import { getOrg } from "@/server/leads";
import { effectivePlan } from "@/lib/plans";

export const GET = route({}, async (_req, s) => ({ members: await q("SELECT id, name, email, role, created_at FROM users WHERE org_id=$1 ORDER BY created_at", [s.orgId]) }));

const add = z.object({
  name: z.string().trim().min(2).max(80),
  email: z.string().trim().toLowerCase().email(),
  role: z.enum(["admin", "sales", "viewer"]),
  password: z.string().min(10).max(120),
});

export const POST = route({ role: "admin" }, async (req, s) => {
  const d = await body(req, add);
  const org = await getOrg(s.orgId);
  const { plan } = effectivePlan(org);
  const [{ n }] = await q<{ n: number }>("SELECT count(*)::int n FROM users WHERE org_id=$1", [s.orgId]);
  if (n >= plan.seats) throw new HttpError(402, `Your ${plan.name} plan includes ${plan.seats} seats. Upgrade to add more.`, "seats");
  if (await q1("SELECT 1 FROM users WHERE email=$1", [d.email])) throw new HttpError(409, "This e-mail is already registered");
  await q("INSERT INTO users(org_id, email, name, password_hash, role) VALUES ($1,$2,$3,$4,$5)", [s.orgId, d.email, d.name, await hashPassword(d.password), d.role]);
  return { ok: true };
});

