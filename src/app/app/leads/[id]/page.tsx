"use client";
import { use, useState } from "react";
import Link from "next/link";
import { ArrowLeft, BellPlus, Brain, Building, Check, ExternalLink, FileText, Globe, Linkedin, Mail, Pencil, Send, Sparkles, StickyNote, Users } from "lucide-react";
import { OUTREACH_KINDS, PIPELINE, scoreBand } from "@/lib/constants";
import { AGENT_BY_KEY, type AgentKey } from "@/lib/agents";
import { api, timeAgo, useApi } from "@/lib/client";
import { Drawer, ErrorBox, Notice, ScoreRing, Skeleton, Spinner, StatusPill, Toast, Verification } from "@/components/ui";

const KIND_ICON: Record<string, any> = { email: Mail, linkedin_connect: Linkedin, linkedin_followup: Linkedin, followup: Mail, proposal: FileText, meeting_request: Send };

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return <div><dt className="label">{label}</dt><dd className="text-sm text-slate-200">{children || <span className="text-slate-600">—</span>}</dd></div>;
}

export default function LeadPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const { data, error, loading, reload } = useApi<any>(`/api/leads/${id}`, { every: 6000 });
  const { data: me } = useApi<any>("/api/me");
  const [toast, setToast] = useState<{ msg: string; tone: "ok" | "err" } | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [note, setNote] = useState("");
  const [edit, setEdit] = useState(false);
  const [rem, setRem] = useState({ text: "", dueAt: "" });
  const [avail, setAvail] = useState("");
  const canWrite = me && me.user.role !== "viewer";

  if (error) return <ErrorBox message={error} onRetry={reload} />;
  if (loading || !data) return <div className="space-y-4"><Skeleton className="h-28" /><Skeleton className="h-96" /></div>;
  const { lead, events, outreach, reminders, tasks } = data;
  const band = scoreBand(lead.score);
  const bd = lead.score_breakdown?.breakdown ?? [];
  const deep = lead.research?.deep;
  const site = lead.research?.site;
  const ok = (msg: string) => setToast({ msg, tone: "ok" });
  const fail = (e: unknown) => setToast({ msg: (e as Error).message, tone: "err" });

  async function act<T>(key: string, fn: () => Promise<T>, success: string) {
    setBusy(key);
    try { await fn(); ok(success); await reload(); } catch (e) { fail(e); } finally { setBusy(null); }
  }

  return (
    <div>
      <Link href="/app/leads" className="mb-4 inline-flex items-center gap-1.5 text-sm text-slate-400 hover:text-white"><ArrowLeft className="h-4 w-4" />All leads</Link>

      <div className="card card-pad mb-6">
        <div className="flex flex-wrap items-start gap-5">
          <ScoreRing score={lead.score} size={84} />
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-3"><h1 className="text-2xl font-bold text-white">{lead.company_name}</h1><StatusPill status={lead.status} /><Verification v={lead.verification} /></div>
            <div className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-slate-400">
              {lead.website ? <a href={lead.website} target="_blank" rel="noopener noreferrer nofollow" className="inline-flex items-center gap-1 text-electric-300 hover:underline"><Globe className="h-3.5 w-3.5" />{lead.website.replace(/^https?:\/\//, "")}</a> : <span className="inline-flex items-center gap-1"><Globe className="h-3.5 w-3.5" />Website not verified</span>}
              {(lead.city || lead.country) && <span>{[lead.city, lead.country].filter(Boolean).join(", ")}</span>}
              {lead.industry && <span className="inline-flex items-center gap-1"><Building className="h-3.5 w-3.5" />{lead.industry}</span>}
              <span>Discovered {timeAgo(lead.discovered_at)}</span>
            </div>
            <p className="mt-2 max-w-3xl text-sm text-slate-300">{lead.description ?? "No description available yet."}</p>
            <div className="mt-2 text-xs font-medium" style={{ color: { high: "#34d399", medium: "#4d94ff", low: "#fbbf24", research: "#94a3b8" }[band.band] }}>{band.label}</div>
          </div>
          {canWrite && (
            <div className="w-full sm:w-56">
              <label className="label" htmlFor="st">Pipeline status</label>
              <select id="st" className="input" value={lead.status} onChange={(e) => act("status", () => api(`/api/leads/${id}`, { method: "PATCH", body: { status: e.target.value } }), "Status updated")}>
                {PIPELINE.map((p) => <option key={p.key} value={p.key}>{p.label}</option>)}
              </select>
            </div>
          )}
        </div>
      </div>

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_420px]">
        <div className="space-y-6">
          <section className="card card-pad">
            <div className="mb-4 flex items-center justify-between"><h2 className="font-semibold text-white">Lead intelligence</h2>{canWrite && <button className="btn-ghost btn-sm" onClick={() => setEdit(true)}><Pencil className="h-3.5 w-3.5" />Edit contact</button>}</div>
            <dl className="grid gap-x-6 gap-y-4 sm:grid-cols-2">
              <Field label="Public business e-mail">{lead.public_email && <><a href={`mailto:${lead.public_email}`} className="text-electric-300 hover:underline">{lead.public_email}</a>{lead.email_source && <div className="text-xs text-slate-500">Found at: {lead.email_source.startsWith("http") ? <a className="underline" href={lead.email_source} target="_blank" rel="noopener noreferrer nofollow">{lead.email_source}</a> : lead.email_source}</div>}</>}</Field>
              <Field label="Relevant contact person">{lead.contact_name && <>{lead.contact_name}{lead.contact_title && <span className="text-slate-400"> · {lead.contact_title}</span>}{lead.contact_source && <div className="text-xs text-slate-500">Source: {lead.contact_source}</div>}</>}</Field>
              <Field label="LinkedIn company URL">{lead.linkedin_url && <a href={lead.linkedin_url} target="_blank" rel="noopener noreferrer nofollow" className="inline-flex items-center gap-1 text-electric-300 hover:underline"><Linkedin className="h-3.5 w-3.5" />{lead.linkedin_url.replace("https://", "")}</a>}</Field>
              <Field label="Potential project type">{lead.project_type}</Field>
              <Field label="Source">{<span className="capitalize">{lead.source}</span>}{lead.source_url && <a href={lead.source_url} target="_blank" rel="noopener noreferrer nofollow" className="ml-2 inline-flex items-center gap-1 text-xs text-electric-300 hover:underline">Original <ExternalLink className="h-3 w-3" /></a>}</Field>
              <Field label="Company size">{lead.company_size}</Field>
              <Field label="Budget signal">{lead.budget_hint}</Field>
              <Field label="Remote development">{lead.remote == null ? null : lead.remote ? "Remote-friendly" : "On-site"}</Field>
            </dl>
            <div className="mt-5"><div className="label">Identified IT requirements</div>
              {lead.requirements?.length ? <ul className="space-y-1 text-sm text-slate-200">{lead.requirements.map((r: string) => <li key={r} className="flex gap-2"><Check className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />{r}</li>)}</ul> : <p className="text-sm text-slate-600">None identified yet</p>}
            </div>
            {lead.categories?.length > 0 && <div className="mt-4 flex flex-wrap gap-1.5">{lead.categories.map((c: string) => <span key={c} className="chip border-electric-400/25 bg-electric-500/10 text-electric-300">{c}</span>)}{lead.tech?.map((t: string) => <span key={t} className="chip">{t}</span>)}</div>}
          </section>

          <section className="card card-pad">
            <h2 className="mb-4 font-semibold text-white">Why this score</h2>
            {bd.length ? <ul className="space-y-3">{bd.map((b: any) => (
              <li key={b.factor}><div className="mb-1 flex justify-between text-sm"><span className="text-slate-200">{b.factor}</span><span className="tabular-nums text-slate-400"><b className={b.points < 0 ? "text-rose-300" : "text-white"}>{b.points}</b> / {b.max}</span></div>
                <div className="h-1.5 rounded-full bg-white/[0.06]"><div className="h-full rounded-full bg-electric-500" style={{ width: `${Math.max(0, (b.points / b.max) * 100)}%` }} /></div><div className="mt-1 text-xs text-slate-500">{b.note}</div></li>))}</ul> : <p className="text-sm text-slate-500">No score breakdown.</p>}
          </section>

          <section className="card card-pad">
            <h2 className="mb-1 font-semibold text-white">Evidence & sources</h2>
            <p className="mb-4 text-xs text-slate-500">Everything below was found on a public page. Nothing is invented.</p>
            <ul className="space-y-2.5">{(lead.evidence ?? []).map((e: any, i: number) => (
              <li key={i} className="rounded-xl bg-white/[0.035] p-3 text-sm"><div className="flex items-center gap-2"><span className="chip capitalize">{e.kind.replace("_", " ")}</span><span className="truncate font-medium text-white">{e.title}</span></div>{e.snippet && <p className="mt-1.5 line-clamp-2 text-xs text-slate-400">{e.snippet}</p>}{e.url && <a href={e.url} target="_blank" rel="noopener noreferrer nofollow" className="mt-1 inline-flex items-center gap-1 text-xs text-electric-300 hover:underline">{new URL(e.url).hostname}<ExternalLink className="h-3 w-3" /></a>}</li>))}
              {!(lead.evidence ?? []).length && <p className="text-sm text-slate-500">No evidence stored.</p>}</ul>
          </section>

          <section className="card card-pad">
            <div className="mb-4 flex items-center justify-between gap-3">
              <h2 className="flex items-center gap-2 font-semibold text-white"><Brain className="h-4 w-4 text-electric-400" />Deep research</h2>
              {canWrite && <button className="btn-ghost btn-sm" disabled={busy === "deep" || !me?.aiConfigured} onClick={() => act("deep", () => api(`/api/leads/${id}/research`, { body: {} }), "Competitor & Decision Maker agents are on it – results appear here shortly")}>{busy === "deep" ? <Spinner /> : <Sparkles className="h-3.5 w-3.5" />}{deep ? "Refresh" : "Run deep research"}</button>}
            </div>
            {!deep ? <p className="text-sm text-slate-500">Competitor Research and Decision Maker agents map the market and the right people to contact.</p> : (
              <div className="space-y-5 text-sm">
                <div><div className="label">Suggested decision makers</div><ul className="space-y-1.5">{deep.decision_makers?.map((d: any) => <li key={d.role} className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-white/[0.035] px-3 py-2"><span><b className="text-white">{d.role}</b><span className="text-slate-400"> – {d.why}</span></span>{deep.peopleSearch?.find((p: any) => p.role === d.role) && <a className="chip text-electric-300 hover:bg-white/10" target="_blank" rel="noopener noreferrer nofollow" href={deep.peopleSearch.find((p: any) => p.role === d.role).url}><Linkedin className="h-3 w-3" />Search on LinkedIn</a>}</li>)}</ul></div>
                {deep.named_people?.length > 0 && <div><div className="label">People named on their website</div><ul className="space-y-1">{deep.named_people.map((p: any) => <li key={p.name} className="text-slate-200"><Users className="mr-1.5 inline h-3.5 w-3.5 text-slate-500" />{p.name} <span className="text-slate-500">· {p.title}</span></li>)}</ul></div>}
                <div><div className="label">Competitors (AI-suggested)</div><ul className="space-y-1.5">{deep.competitors?.map((c: any) => <li key={c.name} className="text-slate-300"><b className="text-white">{c.name}</b> – {c.why}</li>)}</ul></div>
                {deep.market_gaps?.length > 0 && <div><div className="label">Market gaps</div><ul className="list-disc space-y-1 pl-5 text-slate-300">{deep.market_gaps.map((g: string) => <li key={g}>{g}</li>)}</ul></div>}
                {deep.talking_points?.length > 0 && <div><div className="label">Talking points from evidence</div><ul className="list-disc space-y-1 pl-5 text-slate-300">{deep.talking_points.map((g: string) => <li key={g}>{g}</li>)}</ul></div>}
                <Notice tone="warn">{deep.note}</Notice>
              </div>
            )}
            {site?.opportunities?.length > 0 && <div className="mt-5 border-t border-white/[0.06] pt-4"><div className="label">Website audit signals</div><ul className="list-disc space-y-1 pl-5 text-sm text-slate-300">{site.opportunities.map((o: string) => <li key={o}>{o}</li>)}</ul></div>}
          </section>
        </div>

        <div className="space-y-6">
          {canWrite && (
            <section className="card card-pad">
              <h2 className="mb-1 font-semibold text-white">AI outreach</h2>
              <p className="mb-4 text-xs text-slate-500">Drafts only – nothing is sent until a team member approves it.</p>
              {!me?.aiConfigured && <div className="mb-3"><Notice tone="warn">AI is not configured on this server yet (ANTHROPIC_API_KEY).</Notice></div>}
              <div className="grid grid-cols-2 gap-2">
                {OUTREACH_KINDS.map((k) => { const I = KIND_ICON[k.key]; return (
                  <button key={k.key} disabled={!!busy || !me?.aiConfigured} className="btn-ghost justify-start !px-3 text-left text-[13px]" onClick={() => act(k.key, () => api(`/api/leads/${id}/outreach`, { body: { kind: k.key, availability: k.key === "meeting_request" ? avail || undefined : undefined } }), `${k.label} drafted – review it in Outreach`)}>
                    {busy === k.key ? <Spinner /> : <I className="h-4 w-4 shrink-0 text-electric-400" />}<span className="leading-tight">{k.label}</span></button>); })}
              </div>
              <input className="input mt-3 text-xs" placeholder="Meeting availability (optional), e.g. Tue–Thu 10:00–13:00 IST" value={avail} onChange={(e) => setAvail(e.target.value)} />
              {!lead.public_email && <p className="mt-3 text-xs text-amber-300">No verified e-mail yet – e-mail drafts can still be prepared, but cannot be sent until an address is added.</p>}
            </section>
          )}

          <section className="card card-pad">
            <h2 className="mb-3 font-semibold text-white">Drafts & messages</h2>
            {outreach.length ? <ul className="space-y-2">{outreach.map((o: any) => { const I = KIND_ICON[o.kind] ?? Mail; return (
              <li key={o.id}><Link href={`/app/outreach?open=${o.id}`} className="flex items-center gap-3 rounded-xl bg-white/[0.04] px-3 py-2.5 hover:bg-white/[0.08]"><I className="h-4 w-4 text-electric-400" /><span className="min-w-0 flex-1"><span className="block truncate text-sm text-white">{o.subject ?? OUTREACH_KINDS.find((k) => k.key === o.kind)?.label}</span><span className="text-xs text-slate-500">{timeAgo(o.created_at)}</span></span><span className="chip capitalize">{o.status}</span></Link></li>); })}</ul> : <p className="text-sm text-slate-500">No drafts yet.</p>}
          </section>

          <section className="card card-pad">
            <h2 className="mb-3 flex items-center gap-2 font-semibold text-white"><BellPlus className="h-4 w-4 text-electric-400" />Reminders</h2>
            <ul className="mb-3 space-y-1.5">{reminders.map((r: any) => (
              <li key={r.id} className="flex items-center gap-3 rounded-lg bg-white/[0.04] px-3 py-2 text-sm"><input type="checkbox" className="h-4 w-4 accent-electric-500" checked={r.done} disabled={!canWrite} onChange={(e) => act("rem", () => api(`/api/reminders/${r.id}`, { method: "PATCH", body: { done: e.target.checked } }), "Reminder updated")} aria-label="Done" /><span className={r.done ? "text-slate-500 line-through" : "text-slate-200"}>{r.text}</span><span className="ml-auto text-xs text-slate-500">{new Date(r.due_at).toLocaleDateString()}</span></li>))}
              {!reminders.length && <p className="text-sm text-slate-500">No reminders.</p>}</ul>
            {canWrite && <form className="flex flex-wrap gap-2" onSubmit={(e) => { e.preventDefault(); act("remadd", async () => { await api(`/api/leads/${id}/reminders`, { body: { text: rem.text, dueAt: new Date(rem.dueAt).toISOString() } }); setRem({ text: "", dueAt: "" }); }, "Reminder added"); }}>
              <input className="input min-w-0 flex-1 text-xs" placeholder="Follow up about…" value={rem.text} onChange={(e) => setRem({ ...rem, text: e.target.value })} required /><input type="date" className="input w-36 text-xs" value={rem.dueAt} onChange={(e) => setRem({ ...rem, dueAt: e.target.value })} required /><button className="btn-ghost btn-sm" disabled={busy === "remadd"}>Add</button></form>}
          </section>

          <section className="card card-pad">
            <h2 className="mb-3 flex items-center gap-2 font-semibold text-white"><StickyNote className="h-4 w-4 text-electric-400" />Notes & history</h2>
            {canWrite && <form className="mb-4" onSubmit={(e) => { e.preventDefault(); act("note", async () => { await api(`/api/leads/${id}`, { method: "PATCH", body: { note } }); setNote(""); }, "Note added"); }}>
              <textarea className="input min-h-[72px] text-sm" placeholder="Add a note…" value={note} onChange={(e) => setNote(e.target.value)} required /><button className="btn-primary btn-sm mt-2" disabled={busy === "note"}>Save note</button></form>}
            <ol className="relative max-h-[420px] space-y-3 overflow-y-auto border-l border-white/10 pl-4">
              {events.map((ev: any) => (
                <li key={ev.id} className="relative"><span className={`absolute -left-[21px] top-1.5 h-2.5 w-2.5 rounded-full ring-4 ring-navy-850 ${ev.type === "note" ? "bg-amber-400" : ev.type === "status" ? "bg-electric-400" : "bg-slate-500"}`} />
                  <div className="text-sm text-slate-200">{ev.message}</div><div className="text-[11px] text-slate-500">{ev.user_name ?? (ev.agent_key ? AGENT_BY_KEY[ev.agent_key as AgentKey]?.name + " (agent)" : "System")} · {timeAgo(ev.created_at)}</div></li>))}
            </ol>
          </section>

          {tasks.length > 0 && <section className="card card-pad"><h2 className="mb-3 font-semibold text-white">Agent activity on this lead</h2><ul className="space-y-1.5 text-xs">{tasks.slice(0, 8).map((t: any, i: number) => <li key={i} className="flex gap-2 text-slate-400"><span className="h-2 w-2 translate-y-1 rounded-full" style={{ background: AGENT_BY_KEY[t.agent_key as AgentKey]?.color }} /><span><b className="text-slate-200">{AGENT_BY_KEY[t.agent_key as AgentKey]?.name}</b> · {t.result ?? t.task}</span></li>)}</ul></section>}
        </div>
      </div>

      <Drawer open={edit} onClose={() => setEdit(false)} title="Edit contact details">
        <form className="space-y-4 p-5" onSubmit={(e) => { e.preventDefault(); const f = new FormData(e.currentTarget); act("edit", async () => { await api(`/api/leads/${id}`, { method: "PATCH", body: { contact_name: String(f.get("n") || "") || null, contact_title: String(f.get("t") || "") || null, public_email: String(f.get("e") || "") || null } }); setEdit(false); }, "Contact updated"); }}>
          <div><label className="label">Contact name</label><input name="n" className="input" defaultValue={lead.contact_name ?? ""} /></div>
          <div><label className="label">Job title</label><input name="t" className="input" defaultValue={lead.contact_title ?? ""} /></div>
          <div><label className="label">Business e-mail</label><input name="e" type="email" className="input" defaultValue={lead.public_email ?? ""} /><p className="mt-1 text-xs text-slate-500">Only add addresses the company has made public for business contact.</p></div>
          <button className="btn-primary w-full" disabled={busy === "edit"}>Save</button>
        </form>
      </Drawer>
      {toast && <Toast msg={toast.msg} tone={toast.tone} onDone={() => setToast(null)} />}
    </div>
  );
}
