import { z } from "zod";
import { body, route, HttpError } from "@/lib/api";
import { PAID_PLANS } from "@/lib/plans";
import { getOrg } from "@/server/leads";

const schema = z.object({ plan: z.enum(PAID_PLANS as [string, ...string[]]) });

async function stripe(path: string, params: Record<string, string>) {
  const res = await fetch(`https://api.stripe.com/v1/${path}`, {
    method: "POST",
    headers: { authorization: `Bearer ${process.env.STRIPE_SECRET_KEY}`, "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams(params),
  });
  const j = await res.json();
  if (!res.ok) throw new HttpError(502, j?.error?.message ?? "Stripe error");
  return j;
}

export const POST = route({ role: "owner" }, async (req, s) => {
  if (!process.env.STRIPE_SECRET_KEY) throw new HttpError(400, "Online billing is not enabled yet. Please contact sales to activate your plan.", "billing_off");
  const d = await body(req, schema);
  const price = process.env[`STRIPE_PRICE_${d.plan.toUpperCase()}`];
  if (!price) throw new HttpError(400, `No Stripe price configured for ${d.plan}`);
  const org = await getOrg(s.orgId);
  const app = process.env.APP_URL || "http://localhost:3000";
  const params: Record<string, string> = {
    mode: "subscription",
    "line_items[0][price]": price,
    "line_items[0][quantity]": "1",
    success_url: `${app}/app/settings?billing=success`,
    cancel_url: `${app}/app/settings?billing=cancelled`,
    "metadata[org_id]": s.orgId,
    "metadata[plan]": d.plan,
    "subscription_data[metadata][org_id]": s.orgId,
    "subscription_data[metadata][plan]": d.plan,
  };
  if (org.stripe_customer_id) params.customer = org.stripe_customer_id;
  else params.customer_email = s.email;
  const session = await stripe("checkout/sessions", params);
  return { url: session.url };
});
