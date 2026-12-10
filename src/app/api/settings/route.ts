import { z } from "zod";
import { body, route } from "@/lib/api";
import { q } from "@/lib/db";
import { aiConfigured } from "@/lib/ai";
import { CATEGORIES } from "@/lib/constants";
import { sourceStatus } from "@/server/sources";
import { smtpConfigured } from "@/server/mailer";

export const GET = route({}, async () => ({
  integrations: [
    { id: "ai", label: "AI (Anthropic)", configured: aiConfigured(), env: "ANTHROPIC_API_KEY", note: "Company research, scoring, outreach and proposals" },
    ...sourceStatus().map((x) => ({ id: x.id, label: x.label, configured: x.enabled, env: x.id === "adzuna" ? "ADZUNA_APP_ID / ADZUNA_APP_KEY" : `SOURCE_${x.id.toUpperCase()}`, note: x.id === "adzuna" ? "Country & city job search" : "Free public job board" })),
    { id: "brave", label: "Brave Search (website discovery)", configured: !!process.env.BRAVE_API_KEY, env: "BRAVE_API_KEY", note: "Finds & verifies official company websites" },
    { id: "hunter", label: "Hunter.io (public business e-mails)", configured: !!process.env.HUNTER_API_KEY, env: "HUNTER_API_KEY", note: "Licensed contact enrichment" },
    { id: "smtp", label: "SMTP e-mail sending", configured: smtpConfigured(), env: "SMTP_HOST / SMTP_USER / SMTP_PASS", note: "Sends only approved e-mails" },
    { id: "stripe", label: "Stripe billing", configured: !!process.env.STRIPE_SECRET_KEY, env: "STRIPE_SECRET_KEY", note: "Customer subscriptions" },
  ],
}));

const profile = z.object({
  companyName: z.string().trim().max(80).optional(),
  website: z.string().trim().max(200).optional(),
  about: z.string().trim().max(800).optional(),
  services: z.array(z.enum(CATEGORIES)).max(14).optional(),
  techStack: z.array(z.string().trim().max(30)).max(30).optional(),
  senderName: z.string().trim().max(80).optional(),
  senderTitle: z.string().trim().max(80).optional(),
  tone: z.string().trim().max(120).optional(),
  portfolio: z.string().trim().max(1200).optional(),
  availability: z.string().trim().max(300).optional(),
});

export const PUT = route({ role: "admin" }, async (req, s) => {
  const d = await body(req, profile);
  await q("UPDATE orgs SET profile = profile || $2::jsonb WHERE id=$1", [s.orgId, JSON.stringify(d)]);
  return { ok: true };
});
