import { z } from "zod";
import { body, publicRoute, HttpError } from "@/lib/api";
import { createSessionCookie, rateLimit, verifyPassword } from "@/lib/auth";
import { q1 } from "@/lib/db";

const schema = z.object({ email: z.string().trim().toLowerCase().email(), password: z.string().min(1).max(200) });

export const POST = publicRoute(async (req) => {
  const d = await body(req, schema);
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0] ?? "local";
  if (!rateLimit(`login:${ip}:${d.email}`, 10, 15 * 60_000)) throw new HttpError(429, "Too many attempts. Please wait a few minutes.");
  const u = await q1<any>("SELECT id, org_id, role, name, email, password_hash FROM users WHERE email=$1", [d.email]);
  // constant-ish time: always run a compare
  const ok = await verifyPassword(d.password, u?.password_hash ?? "$2a$11$invalidinvalidinvalidinvalidinvalidinvalidinvalidinvalidinv");
  if (!u || !ok) throw new HttpError(401, "Incorrect e-mail or password");
  await createSessionCookie({ userId: u.id, orgId: u.org_id, role: u.role, name: u.name, email: u.email });
  return { ok: true };
});
