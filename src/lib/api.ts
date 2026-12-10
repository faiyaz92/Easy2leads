import { NextResponse } from "next/server";
import { ZodError, type ZodTypeAny, type z } from "zod";
import { getSession, hasRole, type Role, type Session } from "./auth";

import { HttpError } from "./errors";
export { HttpError };

type Ctx<P> = { params: Promise<P> };

/** Wraps a route handler: auth, role check, uniform JSON errors. */
export function route<P = Record<string, string>>(
  opts: { role?: Role | null },
  handler: (req: Request, s: Session, ctx: Ctx<P>) => Promise<unknown>,
) {
  return async (req: Request, ctx: Ctx<P>) => {
    try {
      const s = await getSession();
      if (!s) throw new HttpError(401, "Please sign in", "unauthenticated");
      if (opts.role && !hasRole(s.role, opts.role)) throw new HttpError(403, "You do not have permission to do this", "forbidden");
      const out = await handler(req, s, ctx);
      if (out instanceof Response) return out;
      return NextResponse.json(out ?? { ok: true });
    } catch (e) {
      return errorResponse(e);
    }
  };
}

export function publicRoute(handler: (req: Request) => Promise<unknown>) {
  return async (req: Request) => {
    try {
      const out = await handler(req);
      if (out instanceof Response) return out;
      return NextResponse.json(out ?? { ok: true });
    } catch (e) {
      return errorResponse(e);
    }
  };
}

export function errorResponse(e: unknown) {
  if (e instanceof HttpError) return NextResponse.json({ error: e.message, code: e.code }, { status: e.status });
  if (e instanceof ZodError) {
    return NextResponse.json({ error: e.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; "), code: "validation" }, { status: 400 });
  }
  console.error("[api]", e);
  return NextResponse.json({ error: "Something went wrong on our side. Please try again." }, { status: 500 });
}

export async function body<T extends ZodTypeAny>(req: Request, schema: T): Promise<z.infer<T>> {
  let json: unknown;
  try {
    json = await req.json();
  } catch {
    throw new HttpError(400, "Invalid JSON body");
  }
  return schema.parse(json);
}
