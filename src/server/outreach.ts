import { askJson } from "@/lib/ai";
import { HttpError } from "@/lib/errors";
import { q, q1 } from "@/lib/db";
import { OUTREACH_KINDS, type OutreachKind } from "@/lib/constants";
import type { AgentKey } from "@/lib/agents";
import { addEvent, getOrg, setStatus } from "./leads";
import { runTask, type Ctx } from "./activity";
import { sendMail, smtpConfigured } from "./mailer";

const AGENT_FOR: Record<OutreachKind, AgentKey> = {
  email: "email_generation",
  linkedin_connect: "linkedin_outreach",
  linkedin_followup: "linkedin_outreach",
  followup: "followup",
  proposal: "proposal_generator",
  meeting_request: "meeting_coordination",
};

export const optOutFooter = () =>
  `\n\n—\nIf you'd rather not hear from us, just reply "unsubscribe" and we will not contact you again.` +
  (process.env.COMPANY_POSTAL_ADDRESS ? `\n${process.env.COMPANY_POSTAL_ADDRESS}` : "");

const RULES = `
HARD RULES
- Use ONLY the facts in "lead" and "evidence". Do not invent achievements, mutual connections, funding, quotes or familiarity.
- Mention at most ONE specific, verifiable observation (e.g. they are hiring a React developer, per the job post).
- Be concise, human and respectful. No hype, no false urgency, no "I hope this finds you well".
- One clear, low-pressure call to action.
- Never claim to have an existing relationship. Never promise results.
- Write in the same language as the company's job post if it is clearly not English; otherwise English.
- If a contact name is unknown, greet with "Hi there," (never guess a name).`;

function spec(kind: OutreachKind, availability?: string): string {
  switch (kind) {
    case "email": return `Write a first-touch business email. 90–130 words. Return {"subject": string (max 8 words), "body": string}. Sign off with the sender name and company.`;
    case "followup": return `Write a short, polite follow-up (50–80 words) to an earlier e-mail that got no reply. Add new value (one useful point). Return {"subject": string ("Re: ..." style), "body": string}.`;
    case "linkedin_connect": return `Write a LinkedIn connection note. HARD LIMIT 280 characters, no links. Return {"subject": null, "body": string}.`;
    case "linkedin_followup": return `Write a LinkedIn follow-up message after the connection was accepted. 60–90 words, one soft question. Return {"subject": null, "body": string}.`;
    case "meeting_request": return `Write an e-mail asking for a 20-minute intro call. 60–90 words. ${availability ? `Offer these availability windows exactly: ${availability}.` : "Ask which day suits them; do not invent time slots."} Return {"subject": string, "body": string}.`;
    case "proposal": return `Write a professional project proposal in Markdown (350–550 words) with sections: Understanding of your needs · Proposed scope · Approach & technology · Timeline (indicative ranges, labelled as estimates) · Team · Investment ("to be confirmed after a discovery call" unless a budget hint is given) · Assumptions & next steps. Mark anything not in the evidence as an assumption. Return {"subject": string (document title), "body": string (markdown)}.`;
  }
}

export async function generateOutreach(ctx: Ctx, leadId: string, kind: OutreachKind, opts: { availability?: string } = {}) {
  const lead = await q1<any>("SELECT * FROM leads WHERE id=$1 AND org_id=$2", [leadId, ctx.orgId]);
  if (!lead) throw new HttpError(404, "Lead not found");
  const org = await getOrg(ctx.orgId);
  const profile = org.profile ?? {};
  const meta = OUTREACH_KINDS.find((k) => k.key === kind)!;
  const agent = AGENT_FOR[kind];

  const out = await runTask(
    ctx,
    agent,
    `Drafting ${meta.label.toLowerCase()} for ${lead.company_name}`,
    async () => {
      const r = await askJson<{ subject: string | null; body: string }>({
        orgId: ctx.orgId,
        maxTokens: kind === "proposal" ? 1800 : 700,
        temperature: 0.6,
        system: `You write outbound sales messages for ${profile.companyName || org.name}, a software development company. Tone: ${profile.tone || "professional, warm, direct"}.\n${RULES}\n\nTASK: ${spec(kind, opts.availability || profile.availability)}`,
        user: JSON.stringify({
          sender: { company: profile.companyName || org.name, website: profile.website, name: profile.senderName, title: profile.senderTitle, about: profile.about, services: profile.services, portfolio: profile.portfolio },
          lead: {
            company: lead.company_name, website: lead.website, industry: lead.industry, country: lead.country, description: lead.description,
            contact: lead.contact_name ? { name: lead.contact_name, title: lead.contact_title } : null,
            identified_requirements: lead.requirements, categories: lead.categories, tech: lead.tech, project_type: lead.project_type, budget_hint: lead.budget_hint,
          },
          evidence: (lead.evidence ?? []).slice(0, 6),
          research: { talking_points: lead.research?.deep?.talking_points ?? [], competitors_note: undefined },
        }),
      });
      let body = String(r.body ?? "").trim();
      if (!body) throw new Error("AI returned an empty draft");
      if (kind === "linkedin_connect" && body.length > 300) body = body.slice(0, 297).replace(/\s+\S*$/, "") + "…";
      if (meta.channel === "email") body += optOutFooter();
      const row = await q1<{ id: string }>(
        `INSERT INTO outreach(org_id, lead_id, kind, channel, subject, body, to_email, created_by_agent) VALUES ($1,$2,$3,$4,$5,$6,$7,$8) RETURNING id`,
        [ctx.orgId, leadId, kind, meta.channel, r.subject ? String(r.subject).slice(0, 200) : null, body, meta.channel === "email" ? lead.public_email : null, agent],
      );
      await addEvent(ctx.orgId, leadId, "outreach", `${meta.label} drafted by ${agent.replace(/_/g, " ")} – awaiting approval`, { agent, userId: ctx.userId });
      if (kind !== "proposal" && lead.status !== "contacted") await setStatus(ctx.orgId, leadId, ["new_lead", "researching", "qualified"].includes(lead.status) ? "outreach_draft_ready" : lead.status, { agent });
      if (kind === "followup") {
        await q("INSERT INTO reminders(org_id, lead_id, user_id, text, due_at) VALUES ($1,$2,$3,$4, now() + interval '4 days')", [ctx.orgId, leadId, ctx.userId ?? null, `Review follow-up draft for ${lead.company_name}`]);
      }
      return { value: row!.id, summary: `${meta.label} for ${lead.company_name} is ready for your approval` };
    },
    { leadId },
  );
  if (!out) throw new HttpError(502, "Draft could not be generated. Check the AI configuration and try again.");
  return out;
}

export async function approveOutreach(orgId: string, id: string, userId: string, edits?: { subject?: string | null; body?: string }) {
  const o = await q1<any>("SELECT * FROM outreach WHERE id=$1 AND org_id=$2", [id, orgId]);
  if (!o) throw new HttpError(404, "Draft not found");
  if (!["draft", "failed"].includes(o.status)) throw new HttpError(409, `Draft is already ${o.status}`);
  await q("UPDATE outreach SET status='approved', approved_by=$3, approved_at=now(), subject=COALESCE($4, subject), body=COALESCE($5, body), error=NULL WHERE id=$1 AND org_id=$2", [
    id, orgId, userId, edits?.subject ?? null, edits?.body ?? null,
  ]);
  await addEvent(orgId, o.lead_id, "outreach", `${o.kind} approved by a team member`, { userId });
  return { id, status: "approved" as const };
}

export async function rejectOutreach(orgId: string, id: string, userId: string) {
  const o = await q1<any>("UPDATE outreach SET status='rejected' WHERE id=$1 AND org_id=$2 AND status IN ('draft','approved','failed') RETURNING lead_id, kind", [id, orgId]);
  if (!o) throw new HttpError(404, "Draft not found or already sent");
  await addEvent(orgId, o.lead_id, "outreach", `${o.kind} draft rejected`, { userId });
}

/** Sends an APPROVED e-mail via SMTP, or records a manual send for LinkedIn/documents. */
export async function sendApproved(orgId: string, id: string, userId: string, mode: "send" | "mark_sent") {
  const o = await q1<any>("SELECT o.*, l.company_name FROM outreach o JOIN leads l ON l.id=o.lead_id WHERE o.id=$1 AND o.org_id=$2", [id, orgId]);
  if (!o) throw new HttpError(404, "Draft not found");
  if (o.status !== "approved") throw new HttpError(409, "Only approved drafts can be sent. Approve it first.");

  if (o.channel === "email" && mode === "send") {
    if (!smtpConfigured()) throw new HttpError(400, "E-mail sending is not configured (SMTP). Use “Mark as sent” after sending it from your own mailbox.");
    if (!o.to_email) throw new HttpError(400, "This lead has no verified public e-mail address.");
    const sup = await q1("SELECT 1 FROM suppressions WHERE org_id=$1 AND email=$2", [orgId, String(o.to_email).toLowerCase()]);
    if (sup) throw new HttpError(409, "This address opted out. It will not be contacted.");
    try {
      await sendMail({ to: o.to_email, subject: o.subject || "Quick question", text: o.body });
    } catch (e) {
      await q("UPDATE outreach SET status='failed', error=$3 WHERE id=$1 AND org_id=$2", [id, orgId, (e as Error).message.slice(0, 300)]);
      throw new HttpError(502, `E-mail could not be sent: ${(e as Error).message}`);
    }
  }
  await q("UPDATE outreach SET status='sent', sent_at=now() WHERE id=$1 AND org_id=$2", [id, orgId]);
  await addEvent(orgId, o.lead_id, "outreach", `${o.kind} ${mode === "send" ? "sent via e-mail" : "marked as sent"}`, { userId });
  const lead = await q1<{ status: string }>("SELECT status FROM leads WHERE id=$1", [o.lead_id]);
  if (lead && ["new_lead", "researching", "qualified", "outreach_draft_ready"].includes(lead.status) && o.kind !== "proposal") await setStatus(orgId, o.lead_id, "contacted", { userId });
  if (o.kind === "proposal" && lead && !["converted", "negotiation"].includes(lead.status)) await setStatus(orgId, o.lead_id, "proposal_sent", { userId });
  return { id, status: "sent" as const };
}
