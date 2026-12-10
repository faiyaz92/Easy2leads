"use client";
import { Suspense, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import clsx from "clsx";
import { Check, CircleAlert, CreditCard, Plug, Trash2, UserPlus } from "lucide-react";
import { CATEGORIES } from "@/lib/constants";
import { PAID_PLANS, PLANS } from "@/lib/plans";
import { api, useApi } from "@/lib/client";
import { ErrorBox, Notice, PageHeader, Skeleton, Spinner, Toast } from "@/components/ui";

function Section({ icon: I, title, sub, children }: { icon: any; title: string; sub?: string; children: React.ReactNode }) {
  return <section className="card card-pad mb-6"><div className="mb-5 flex items-center gap-3"><span className="grid h-9 w-9 place-items-center rounded-xl bg-electric-500/15 text-electric-300"><I className="h-4 w-4" /></span><div><h2 className="font-semibold text-white">{title}</h2>{sub && <p className="text-xs text-slate-500">{sub}</p>}</div></div>{children}</section>;
}

function Inner() {
  const sp = useSearchParams();
  const { data: me, error, reload: reloadMe } = useApi<any>("/api/me");
  const { data: set } = useApi<any>("/api/settings");
  const { data: team, reload: reloadTeam } = useApi<any>("/api/team");
  const { data: sup, reload: reloadSup } = useApi<any>("/api/suppressions");
  const [p, setP] = useState<any>(null);
  const [techText, setTechText] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [toast, setToast] = useState<{ msg: string; tone: "ok" | "err" } | null>(null);
  const [nm, setNm] = useState({ name: "", email: "", role: "sales", password: "" });
  const [optout, setOptout] = useState("");
  const admin = me && ["owner", "admin"].includes(me.user.role);

  useEffect(() => { if (me && !p) { setP(me.org.profile ?? {}); setTechText((me.org.profile?.techStack ?? []).join(", ")); } }, [me, p]);
  useEffect(() => { const b = sp.get("billing"); if (b === "success") setToast({ msg: "Payment received – your plan will update in a moment.", tone: "ok" }); }, [sp]);

  async function run(key: string, fn: () => Promise<unknown>, ok: string) {
    setBusy(key);
    try { await fn(); setToast({ msg: ok, tone: "ok" }); } catch (e) { setToast({ msg: (e as Error).message, tone: "err" }); } finally { setBusy(null); }
  }

  if (error) return <ErrorBox message={error} onRetry={reloadMe} />;
  if (!me || !p) return <Skeleton className="h-96" />;
  const toggle = (c: string) => setP({ ...p, services: (p.services ?? []).includes(c) ? p.services.filter((x: string) => x !== c) : [...(p.services ?? []), c] });

  return (
    <div className="max-w-5xl">
      <PageHeader title="Settings" sub="Company profile, integrations, billing and team" />

      <Section icon={CreditCard} title="Plan & billing" sub={`Current plan: ${me.quota.planName} · ${me.quota.used}/${me.quota.limit} leads used this month`}>
        {me.quota.plan === "trial" && <div className="mb-4"><Notice tone={me.quota.expired ? "warn" : "info"}>{me.quota.expired ? "Your free trial has ended. Choose a plan to keep discovering leads." : `Free trial ends ${new Date(me.quota.trialEndsAt).toLocaleDateString()}.`}</Notice></div>}
        <div className="grid gap-4 md:grid-cols-3">
          {PAID_PLANS.map((id) => { const pl = PLANS[id]; const cur = me.quota.plan === id; return (
            <div key={id} className={clsx("rounded-2xl border p-5", id === "growth" ? "border-electric-400/50 bg-electric-500/[0.07]" : "border-white/10 bg-white/[0.02]")}>
              <div className="flex items-center justify-between"><h3 className="font-semibold text-white">{pl.name}</h3>{id === "growth" && <span className="rounded-full bg-electric-500 px-2 py-0.5 text-[10px] font-bold uppercase text-white">Popular</span>}</div>
              <div className="mt-2 text-3xl font-bold text-white">${pl.priceUsd}<span className="text-sm font-medium text-slate-500"> /month</span></div>
              <ul className="my-4 space-y-1.5 text-sm text-slate-300">{pl.features.map((f) => <li key={f} className="flex gap-2"><Check className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />{f}</li>)}</ul>
              <button className={cur ? "btn-ghost w-full" : "btn-primary w-full"} disabled={cur || me.user.role !== "owner" || busy === id}
                onClick={() => run(id, async () => { const r = await api<{ url: string }>("/api/billing/checkout", { body: { plan: id } }); location.href = r.url; }, "Redirecting to secure checkout…")}>{busy === id ? <Spinner /> : cur ? "Current plan" : "Choose plan"}</button>
            </div>); })}
        </div>
        {me.user.role !== "owner" && <p className="mt-3 text-xs text-slate-500">Only the account owner can change the plan.</p>}
      </Section>

      <Section icon={Plug} title="Company profile" sub="Used by the outreach and proposal agents to write as your company">
        <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); run("profile", async () => { await api("/api/settings", { method: "PUT", body: { ...p, techStack: techText.split(",").map((s: string) => s.trim()).filter(Boolean) } }); reloadMe(); }, "Profile saved"); }}>
          <div className="grid gap-4 sm:grid-cols-2">
            <div><label className="label">Company name</label><input className="input" value={p.companyName ?? ""} onChange={(e) => setP({ ...p, companyName: e.target.value })} disabled={!admin} /></div>
            <div><label className="label">Website</label><input className="input" value={p.website ?? ""} onChange={(e) => setP({ ...p, website: e.target.value })} disabled={!admin} placeholder="https://easy2solutions.com" /></div>
            <div><label className="label">Sender name</label><input className="input" value={p.senderName ?? ""} onChange={(e) => setP({ ...p, senderName: e.target.value })} disabled={!admin} /></div>
            <div><label className="label">Sender title</label><input className="input" value={p.senderTitle ?? ""} onChange={(e) => setP({ ...p, senderTitle: e.target.value })} disabled={!admin} placeholder="Business Development Manager" /></div>
          </div>
          <div><label className="label">About your company</label><textarea className="input min-h-[80px]" value={p.about ?? ""} onChange={(e) => setP({ ...p, about: e.target.value })} disabled={!admin} placeholder="What you build, for whom, years of experience…" /></div>
          <div><label className="label">Services you offer</label><div className="flex flex-wrap gap-1.5">{CATEGORIES.map((c) => { const on = (p.services ?? []).includes(c); return <button key={c} type="button" disabled={!admin} aria-pressed={on} onClick={() => toggle(c)} className={clsx("rounded-full border px-3 py-1 text-xs transition", on ? "border-electric-400 bg-electric-500/20 text-white" : "border-white/10 bg-white/[0.03] text-slate-400")}>{c}</button>; })}</div></div>
          <div><label className="label">Your technologies (comma separated)</label><input className="input" value={techText} onChange={(e) => setTechText(e.target.value)} disabled={!admin} /></div>
          <div><label className="label">Portfolio highlights (true facts only – the AI may reference these)</label><textarea className="input min-h-[80px]" value={p.portfolio ?? ""} onChange={(e) => setP({ ...p, portfolio: e.target.value })} disabled={!admin} /></div>
          <div className="grid gap-4 sm:grid-cols-2"><div><label className="label">Tone</label><input className="input" value={p.tone ?? ""} onChange={(e) => setP({ ...p, tone: e.target.value })} disabled={!admin} /></div><div><label className="label">Meeting availability</label><input className="input" value={p.availability ?? ""} onChange={(e) => setP({ ...p, availability: e.target.value })} disabled={!admin} placeholder="Tue–Thu 10:00–13:00 IST" /></div></div>
          {admin ? <button className="btn-primary" disabled={busy === "profile"}>{busy === "profile" && <Spinner />}Save profile</button> : <p className="text-xs text-slate-500">Only admins can edit the profile.</p>}
        </form>
      </Section>

      <Section icon={Plug} title="Integrations" sub="Configured on the server through environment variables – see .env.example">
        <ul className="divide-y divide-white/[0.06]">{set?.integrations.map((i: any) => (
          <li key={i.id} className="flex items-center gap-3 py-3"><span className={clsx("grid h-7 w-7 place-items-center rounded-full", i.configured ? "bg-emerald-400/15 text-emerald-300" : "bg-slate-500/15 text-slate-400")}>{i.configured ? <Check className="h-4 w-4" /> : <CircleAlert className="h-4 w-4" />}</span>
            <div className="min-w-0 flex-1"><div className="text-sm font-medium text-white">{i.label}</div><div className="text-xs text-slate-500">{i.note}</div></div><code className="hidden rounded bg-white/5 px-2 py-1 text-[11px] text-slate-400 sm:block">{i.env}</code><span className={clsx("text-xs font-medium", i.configured ? "text-emerald-300" : "text-slate-500")}>{i.configured ? "Connected" : "Not set"}</span></li>))}</ul>
      </Section>

      <Section icon={UserPlus} title="Team" sub={`${team?.members.length ?? 0} of ${PLANS[me.quota.plan as keyof typeof PLANS]?.seats ?? 2} seats used`}>
        <ul className="mb-4 divide-y divide-white/[0.06]">{team?.members.map((m: any) => (
          <li key={m.id} className="flex items-center gap-3 py-3"><div className="grid h-9 w-9 place-items-center rounded-full bg-white/10 text-sm font-semibold text-white">{m.name[0]}</div><div className="min-w-0 flex-1"><div className="truncate text-sm font-medium text-white">{m.name}</div><div className="truncate text-xs text-slate-500">{m.email}</div></div>
            {admin && m.role !== "owner" ? <select className="input w-28 py-1.5 text-xs" value={m.role} onChange={(e) => run("role", async () => { await api(`/api/team/${m.id}`, { method: "PATCH", body: { role: e.target.value } }); reloadTeam(); }, "Role updated")}><option value="admin">Admin</option><option value="sales">Sales</option><option value="viewer">Viewer</option></select> : <span className="chip capitalize">{m.role}</span>}
            {admin && m.role !== "owner" && m.id !== me.user.id && <button className="rounded-lg p-2 text-slate-500 hover:bg-rose-500/10 hover:text-rose-300" aria-label={`Remove ${m.name}`} onClick={() => confirm(`Remove ${m.name}?`) && run("rm", async () => { await api(`/api/team/${m.id}`, { method: "DELETE" }); reloadTeam(); }, "Member removed")}><Trash2 className="h-4 w-4" /></button>}</li>))}</ul>
        {admin && <form className="grid gap-2 sm:grid-cols-[1fr_1fr_120px_1fr_auto]" onSubmit={(e) => { e.preventDefault(); run("add", async () => { await api("/api/team", { body: nm }); setNm({ name: "", email: "", role: "sales", password: "" }); reloadTeam(); }, "Team member added"); }}>
          <input className="input" placeholder="Name" required value={nm.name} onChange={(e) => setNm({ ...nm, name: e.target.value })} /><input className="input" type="email" placeholder="E-mail" required value={nm.email} onChange={(e) => setNm({ ...nm, email: e.target.value })} />
          <select className="input" value={nm.role} onChange={(e) => setNm({ ...nm, role: e.target.value })}><option value="admin">Admin</option><option value="sales">Sales</option><option value="viewer">Viewer</option></select>
          <input className="input" type="password" minLength={10} placeholder="Temp password (10+)" required value={nm.password} onChange={(e) => setNm({ ...nm, password: e.target.value })} /><button className="btn-primary" disabled={busy === "add"}>Add</button></form>}
      </Section>

      <Section icon={CircleAlert} title="Opt-outs" sub="Addresses that must never be contacted. Replies saying “unsubscribe” should be added here.">
        <form className="mb-3 flex gap-2" onSubmit={(e) => { e.preventDefault(); run("opt", async () => { await api("/api/suppressions", { body: { email: optout } }); setOptout(""); reloadSup(); }, "Added to opt-out list"); }}>
          <input className="input" type="email" placeholder="name@company.com" required value={optout} onChange={(e) => setOptout(e.target.value)} /><button className="btn-ghost" disabled={me.user.role === "viewer"}>Add</button></form>
        <div className="flex flex-wrap gap-2">{sup?.items.map((s: any) => <span key={s.email} className="chip">{s.email}</span>)}{!sup?.items.length && <span className="text-sm text-slate-500">No opt-outs recorded.</span>}</div>
      </Section>
      {toast && <Toast msg={toast.msg} tone={toast.tone} onDone={() => setToast(null)} />}
    </div>
  );
}

export default function SettingsPage() {
  return <Suspense fallback={<Skeleton className="h-96" />}><Inner /></Suspense>;
}
