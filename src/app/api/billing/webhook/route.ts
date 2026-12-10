import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { q } from "@/lib/db";

function verify(payload: string, header: string | null, secret: string) {
  if (!header) return false;
  const parts = Object.fromEntries(header.split(",").map((p) => p.split("=") as [string, string]));
  const t = parts.t;
  const sig = parts.v1;
  if (!t || !sig) return false;
  if (Math.abs(Date.now() / 1000 - Number(t)) > 300) return false;
  const expected = crypto.createHmac("sha256", secret).update(`${t}.${payload}`).digest("hex");
  try {
    return crypto.timingSafeEqual(Buffer.from(expected), Buffer.from(sig));
  } catch {
    return false;
  }
}

export async function POST(req: Request) {
  const secret = process.env.STRIPE_WEBHOOK_SECRET;
  if (!secret) return NextResponse.json({ error: "Webhook not configured" }, { status: 400 });
  const payload = await req.text();
  if (!verify(payload, req.headers.get("stripe-signature"), secret)) return NextResponse.json({ error: "Bad signature" }, { status: 400 });
  const ev = JSON.parse(payload);
  const obj = ev.data?.object ?? {};
  if (ev.type === "checkout.session.completed" && obj.metadata?.org_id) {
    await q("UPDATE orgs SET plan=$2, stripe_customer_id=$3, stripe_subscription_id=$4 WHERE id=$1", [obj.metadata.org_id, obj.metadata.plan, obj.customer ?? null, obj.subscription ?? null]);
  } else if (ev.type === "customer.subscription.updated" && obj.metadata?.org_id) {
    const active = ["active", "trialing"].includes(obj.status);
    if (active && obj.metadata.plan) await q("UPDATE orgs SET plan=$2 WHERE id=$1", [obj.metadata.org_id, obj.metadata.plan]);
    if (!active) await q("UPDATE orgs SET plan='trial', trial_ends_at=now() - interval '1 day' WHERE id=$1", [obj.metadata.org_id]);
  } else if (ev.type === "customer.subscription.deleted" && obj.metadata?.org_id) {
    await q("UPDATE orgs SET plan='trial', trial_ends_at=now() - interval '1 day', stripe_subscription_id=NULL WHERE id=$1", [obj.metadata.org_id]);
  }
  return NextResponse.json({ received: true });
}
