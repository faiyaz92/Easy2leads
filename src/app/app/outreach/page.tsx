"use client";
import { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import clsx from "clsx";
import { Check, Copy, FileText, Linkedin, Mail, MailX, Send, ShieldCheck, X } from "lucide-react";
import { OUTREACH_KINDS } from "@/lib/constants";
import { api, timeAgo, useApi } from "@/lib/client";
import { Empty, ErrorBox, Notice, PageHeader, ScoreBadge, Skeleton, Spinner, Toast } from "@/components/ui";

const TABS = [
  { key: "draft", label: "Awaiting approval" },
  { key: "approved", label: "Approved" },
  { key: "sent", label: "Sent" },
  { key: "rejected", label: "Rejected" },
];
const ICON: Record<string, any> = { email: Mail, followup: Mail, meeting_request: Mail, linkedin_connect: Linkedin, linkedin_followup: Linkedin, proposal: FileText };

function Inner() {
  const sp = useSearchParams();
  const [tab, setTab] = useState("draft");
  const { data, error, loading, reload } = useApi<any>(`/api/outreach?status=${tab}`, { every: 10000 });
  const { data: me } = useApi<any>("/api/me");
  const [openId, setOpenId] = useState<string | null>(sp.get("open"));
  const [subject, setSubject] = useState("");
  const [body, setBody] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [toast, setToast] = useState<{ msg: string; tone: "ok" | "err" } | null>(null);
  const canWrite = me && me.user.role !== "viewer";

  // deep-link: open a draft from a lead page (find it across tabs)
  useEffect(() => {
    const id = sp.get("open");
    if (!id) return;
    api<any>("/api/outreach").then((r) => { const it = r.items.find((x: any) => x.id === id); if (it) { setTab(it.status === "failed" ? "approved" : it.status); setOpenId(id); } }).catch(() => {});
  }, [sp]);

  const items: any[] = data?.items ?? [];
  const cur = items.find((i) => i.id === openId) ?? null;
  useEffect(() => { if (cur) { setSubject(cur.subject ?? ""); setBody(cur.body); } }, [cur?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  async function act(action: string, ok: string) {
    if (!cur) return;
    setBusy(action);
    try {
      await api(`/api/outreach/${cur.id}`, { method: "PATCH", body: { action, ...(action === "approve" ? { subject: subject || null, body } : {}) } });
      setToast({ msg: ok, tone: "ok" });
      await reload();
    } catch (e) { setToast({ msg: (e as Error).message, tone: "err" }); await reload(); } finally { setBusy(null); }
  }
  const editable = cur && cur.status === "draft" && canWrite;

  return (
    <div>
      <PageHeader title="Outreach approvals" sub="Nothing leaves Easy2Leads until a person approves it. Review, edit, then approve." />
      <div className="mb-5 flex gap-1 overflow-x-auto rounded-xl border border-white/[0.07] bg-navy-850/60 p-1">
        {TABS.map((t) => <button key={t.key} onClick={() => { setTab(t.key); setOpenId(null); }} className={clsx("whitespace-nowrap rounded-lg px-4 py-2 text-sm font-medium transition", tab === t.key ? "bg-electric-500 text-white shadow-glow" : "text-slate-400 hover:text-white")}>{t.label}</button>)}
      </div>
      {error ? <ErrorBox message={error} onRetry={reload} /> : loading && !data ? <Skeleton className="h-80" /> : !items.length ? (
        <div className="card"><Empty icon={<MailX className="h-6 w-6" />} title={tab === "draft" ? "No drafts waiting for approval" : `Nothing ${tab} yet`} hint="Open a lead and ask an agent to draft an e-mail, LinkedIn message, proposal or meeting request." action={<Link href="/app/leads" className="btn-primary">Browse leads</Link>} /></div>
      ) : (
        <div className="grid gap-5 lg:grid-cols-[360px_minmax(0,1fr)]">
          <ul className={clsx("space-y-2", cur && "hidden lg:block")}>
            {items.map((i) => { const I = ICON[i.kind] ?? Mail; return (
              <li key={i.id}><button onClick={() => setOpenId(i.id)} className={clsx("card w-full p-4 text-left transition hover:border-white/20", openId === i.id && "!border-electric-400/60 bg-electric-500/[0.08]")}>
                <div className="flex items-center gap-3"><span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-electric-500/15 text-electric-300"><I className="h-4 w-4" /></span>
                  <div className="min-w-0 flex-1"><div className="truncate text-sm font-semibold text-white">{i.company_name}</div><div className="truncate text-xs text-slate-400">{OUTREACH_KINDS.find((k) => k.key === i.kind)?.label} · {timeAgo(i.created_at)}</div></div><ScoreBadge score={i.score} /></div>
                <p className="mt-2 line-clamp-2 text-xs text-slate-500">{i.subject ? `${i.subject} — ` : ""}{i.body}</p>
                {i.status === "failed" && <p className="mt-1 text-xs text-rose-300">Send failed: {i.error}</p>}
              </button></li>); })}
          </ul>
          <div className={clsx(!cur && "hidden lg:block")}>
            {!cur ? <div className="card"><Empty title="Select a draft to review" hint="Click an item on the left." /></div> : (
              <div className="card">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/[0.07] p-5">
                  <div><button className="mb-1 text-xs text-slate-400 hover:text-white lg:hidden" onClick={() => setOpenId(null)}>← Back</button>
                    <Link href={`/app/leads/${cur.lead_id}`} className="text-lg font-semibold text-white hover:text-electric-300">{cur.company_name}</Link>
                    <div className="text-xs text-slate-500">{OUTREACH_KINDS.find((k) => k.key === cur.kind)?.label} · drafted by {String(cur.created_by_agent).replace(/_/g, " ")} · <span className="capitalize">{cur.status}</span></div></div>
                  <span className="chip"><ShieldCheck className="h-3.5 w-3.5 text-emerald-400" />Human approval required</span>
                </div>
                <div className="space-y-4 p-5">
                  {cur.channel === "email" && <div className="text-sm text-slate-400">To: {cur.to_email ? <b className="text-white">{cur.to_email}</b> : <span className="text-amber-300">no verified e-mail on this lead – add one on the lead page before sending</span>}</div>}
                  {cur.subject !== null && <div><label className="label">{cur.kind === "proposal" ? "Title" : "Subject"}</label><input className="input" value={subject} onChange={(e) => setSubject(e.target.value)} readOnly={!editable} /></div>}
                  <div><label className="label">Message</label><textarea className="input min-h-[320px] font-mono text-[13px] leading-relaxed" value={body} onChange={(e) => setBody(e.target.value)} readOnly={!editable} />{cur.kind === "linkedin_connect" && <div className={clsx("mt-1 text-right text-xs", body.length > 300 ? "text-rose-300" : "text-slate-500")}>{body.length}/300</div>}</div>
                  {cur.channel !== "email" && cur.status === "approved" && <Notice tone="info">LinkedIn messages and documents are sent by a person from their own account. Copy the text, send it, then mark it as sent.</Notice>}
                  {cur.channel === "email" && cur.status === "approved" && !data?.smtp && <Notice tone="info">E-mail sending (SMTP) is not configured on this server. Copy the e-mail, send it from your own mailbox, then mark it as sent.</Notice>}
                  {cur.error && <ErrorBox message={cur.error} />}
                  <div className="flex flex-wrap items-center gap-2">
                    <button className="btn-ghost" onClick={() => { navigator.clipboard.writeText(`${subject ? `Subject: ${subject}\n\n` : ""}${body}`); setToast({ msg: "Copied to clipboard", tone: "ok" }); }}><Copy className="h-4 w-4" />Copy</button>
                    {canWrite && ["draft", "failed"].includes(cur.status) && <><button className="btn-primary" disabled={!!busy || body.length === 0 || (cur.kind === "linkedin_connect" && body.length > 300)} onClick={() => act("approve", "Approved")}>{busy === "approve" ? <Spinner /> : <Check className="h-4 w-4" />}Approve</button><button className="btn-danger" disabled={!!busy} onClick={() => act("reject", "Draft rejected")}><X className="h-4 w-4" />Reject</button></>}
                    {canWrite && cur.status === "approved" && <>
                      {cur.channel === "email" && <button className="btn-primary" disabled={!!busy || !data?.smtp || !cur.to_email} onClick={() => act("send", "E-mail sent")}>{busy === "send" ? <Spinner /> : <Send className="h-4 w-4" />}Send e-mail</button>}
                      <button className="btn-ghost" disabled={!!busy} onClick={() => act("mark_sent", "Marked as sent")}><Check className="h-4 w-4" />Mark as sent</button>
                      <button className="btn-danger" disabled={!!busy} onClick={() => act("reject", "Draft rejected")}><X className="h-4 w-4" />Cancel</button></>}
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
      {toast && <Toast msg={toast.msg} tone={toast.tone} onDone={() => setToast(null)} />}
    </div>
  );
}

export default function OutreachPage() {
  return <Suspense fallback={<Skeleton className="h-96" />}><Inner /></Suspense>;
}
