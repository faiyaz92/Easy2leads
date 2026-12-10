import { SignJWT, jwtVerify } from "jose";
import bcrypt from "bcryptjs";
import { cookies } from "next/headers";
import { q1 } from "./db";

export type Role = "owner" | "admin" | "sales" | "viewer";

export interface Session {
  userId: string;
  orgId: string;
  role: Role;
  name: string;
  email: string;
}

const COOKIE = "e2l_session";
const MAX_AGE = 60 * 60 * 24 * 7;

function secret() {
  const s = process.env.AUTH_SECRET;
  if (!s || s.length < 16) {
    if (process.env.NODE_ENV === "production") throw new Error("AUTH_SECRET must be set (min 16 chars)");
    return new TextEncoder().encode("dev-only-insecure-secret-change-me");
  }
  return new TextEncoder().encode(s);
}

export const hashPassword = (pw: string) => bcrypt.hash(pw, 11);
export const verifyPassword = (pw: string, hash: string) => bcrypt.compare(pw, hash);

export async function createSessionCookie(s: Session) {
  const token = await new SignJWT({ ...s })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime(`${MAX_AGE}s`)
    .sign(secret());
  const jar = await cookies();
  jar.set(COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production" && (process.env.APP_URL ?? "").startsWith("https"),
    path: "/",
    maxAge: MAX_AGE,
  });
}

export async function clearSessionCookie() {
  (await cookies()).delete(COOKIE);
}

export async function getSession(): Promise<Session | null> {
  const jar = await cookies();
  const token = jar.get(COOKIE)?.value;
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, secret());
    const s = payload as unknown as Session;
    // Re-check the user still exists and pick up role changes immediately.
    const u = await q1<{ id: string; org_id: string; role: Role; name: string; email: string }>(
      "SELECT id, org_id, role, name, email FROM users WHERE id=$1",
      [s.userId],
    );
    if (!u) return null;
    return { userId: u.id, orgId: u.org_id, role: u.role, name: u.name, email: u.email };
  } catch {
    return null;
  }
}

/** Permission matrix */
const RANK: Record<Role, number> = { viewer: 0, sales: 1, admin: 2, owner: 3 };
export const hasRole = (role: Role, min: Role) => RANK[role] >= RANK[min];

// ─── tiny in-memory rate limiter (per process) ───────────────
const hits = new Map<string, { n: number; reset: number }>();
export function rateLimit(key: string, limit: number, windowMs: number): boolean {
  const now = Date.now();
  const h = hits.get(key);
  if (!h || h.reset < now) {
    hits.set(key, { n: 1, reset: now + windowMs });
    return true;
  }
  h.n += 1;
  return h.n <= limit;
}
