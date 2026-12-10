import { z } from "zod";
import { body, publicRoute, HttpError } from "@/lib/api";
import { createSessionCookie, hashPassword, rateLimit } from "@/lib/auth";
import { q1, tx } from "@/lib/db";

const schema = z.object({
  orgName: z.string().trim().min(2).max(80),
  name: z.string().trim().min(2).max(80),
  email: z.string().trim().toLowerCase().email().max(160),
  password: z.string().min(10, "Password must be at least 10 characters").max(120),
});

export const POST = publicRoute(async (req) => {
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0] ?? "local";
  if (!rateLimit(`reg:${ip}`, 8, 3600_000)) throw new HttpError(429, "Too many sign-ups from this address. Try again later.");
  const d = await body(req, schema);
  if (await q1("SELECT 1 FROM users WHERE email=$1", [d.email])) throw new HttpError(409, "An account with this e-mail already exists");
  const hash = await hashPassword(d.password);
  const user = await tx(async (c) => {
    const o = await c.query("INSERT INTO orgs(name, profile) VALUES ($1,$2) RETURNING id", [
      d.orgName,
      JSON.stringify({
        companyName: d.orgName, senderName: d.name, tone: "professional, warm, direct",
        services: ["Web Application Development", "Mobile Application Development", "Custom Software Development", "UI/UX Design"],
        techStack: ["React", "Next.js", "Node.js", "TypeScript", "Python", "PostgreSQL"],
      }),
    ]);
    const u = await c.query("INSERT INTO users(org_id, email, name, password_hash, role) VALUES ($1,$2,$3,$4,'owner') RETURNING id, org_id, role", [o.rows[0].id, d.email, d.name, hash]);
    return u.rows[0];
  });
  await createSessionCookie({ userId: user.id, orgId: user.org_id, role: user.role, name: d.name, email: d.email });
  return { ok: true };
});
