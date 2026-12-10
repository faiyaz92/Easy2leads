"use client";
import { useEffect, useState } from "react";
import clsx from "clsx";
import { Globe2, Loader2, Rocket, X } from "lucide-react";
import { CATEGORIES, COMPANY_SIZES } from "@/lib/constants";
import { api, useApi } from "@/lib/client";
import { ErrorBox, Notice, Spinner } from "./ui";

const BUDGETS = ["Under $5k", "$5k – $20k", "$20k – $50k", "$50k – $150k", "$150k+"];

export function DiscoveryForm({ onStarted }: { onStarted: () => void }) {
  const { data: meta } = useApi<any>("/api/discovery");
  const [f, setF] = useState({ country: "", city: "", industry: "", companySize: "", budgetRange: "", jobRequirements: "", remoteOnly: false, limit: 15 });
  const [techs, setTechs] = useState<string[]>([]);
  const [techInput, setTechInput] = useState("");
  const [types, setTypes] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const set = (k: string, v: any) => setF((p) => ({ ...p, [k]: v }));
  const enabled = (meta?.sources ?? []).filter((s: any) => s.enabled);

  const addTech = () => {
    const v = techInput.trim().replace(/,$/, "");
    if (v && !techs.includes(v) && techs.length < 8) setTechs([...techs, v]);
    setTechInput("");
  };

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setErr(null);
    try {
      const body: any = { technologies: techs, projectTypes: types, remoteOnly: f.remoteOnly, limit: Number(f.limit) };
      for (const k of ["country", "city", "industry", "companySize", "budgetRange", "jobRequirements"] as const) if (f[k]) body[k] = f[k];
      await api("/api/discovery", { body });
      onStarted();
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="space-y-5">
      {meta && enabled.length === 0 && <Notice tone="warn">No lead source is enabled. Turn on SOURCE_ARBEITNOW / SOURCE_REMOTIVE or add Adzuna keys in the server environment.</Notice>}
      {meta && enabled.length > 0 && <div className="flex flex-wrap items-center gap-2 text-xs text-slate-400"><Globe2 className="h-3.5 w-3.5" />Searching:{enabled.map((s: any) => <span key={s.id} className="chip">{s.label}</span>)}</div>}
      <div className="grid gap-4 sm:grid-cols-2">
        <div><label className="label" htmlFor="country">Country</label><input id="country" className="input" placeholder="e.g. Germany" value={f.country} onChange={(e) => set("country", e.target.value)} /></div>
        <div><label className="label" htmlFor="city">City</label><input id="city" className="input" placeholder="e.g. Berlin" value={f.city} onChange={(e) => set("city", e.target.value)} /></div>
        <div><label className="label" htmlFor="industry">Industry</label><input id="industry" className="input" placeholder="e.g. fintech, healthcare" value={f.industry} onChange={(e) => set("industry", e.target.value)} /></div>
        <div><label className="label" htmlFor="size">Company size</label>
          <select id="size" className="input" value={f.companySize} onChange={(e) => set("companySize", e.target.value)}><option value="">Any</option>{COMPANY_SIZES.map((s) => <option key={s}>{s}</option>)}</select></div>
      </div>
      <div>
        <label className="label" htmlFor="tech">Technology requirements</label>
        <div className="flex flex-wrap items-center gap-1.5 rounded-xl border border-white/10 bg-navy-900/80 p-2 focus-within:border-electric-400">
          {techs.map((t) => <span key={t} className="chip border-electric-400/30 bg-electric-500/10 text-electric-300">{t}<button type="button" aria-label={`Remove ${t}`} onClick={() => setTechs(techs.filter((x) => x !== t))}><X className="h-3 w-3" /></button></span>)}
          <input id="tech" className="min-w-[120px] flex-1 bg-transparent px-1.5 py-1 text-sm text-white outline-none placeholder:text-slate-500" placeholder={techs.length ? "Add more…" : "React, Node.js, Flutter… (press Enter)"} value={techInput}
            onChange={(e) => setTechInput(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter" || e.key === ",") { e.preventDefault(); addTech(); } }} onBlur={addTech} />
        </div>
      </div>
      <div>
        <label className="label">Project type</label>
        <div className="flex flex-wrap gap-1.5">
          {CATEGORIES.map((c) => {
            const on = types.includes(c);
            return <button type="button" key={c} onClick={() => setTypes(on ? types.filter((x) => x !== c) : [...types, c])} aria-pressed={on}
              className={clsx("rounded-full border px-3 py-1 text-xs transition", on ? "border-electric-400 bg-electric-500/20 text-white" : "border-white/10 bg-white/[0.03] text-slate-400 hover:text-white")}>{c}</button>;
          })}
        </div>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <div><label className="label" htmlFor="jobreq">Job requirements (keywords)</label><input id="jobreq" className="input" placeholder="e.g. senior, contract, microservices" value={f.jobRequirements} onChange={(e) => set("jobRequirements", e.target.value)} /></div>
        <div><label className="label" htmlFor="budget">Budget range (your target)</label>
          <select id="budget" className="input" value={f.budgetRange} onChange={(e) => set("budgetRange", e.target.value)}><option value="">Any</option>{BUDGETS.map((s) => <option key={s}>{s}</option>)}</select></div>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-4">
        <label className="flex cursor-pointer items-center gap-2.5 text-sm text-slate-300"><input type="checkbox" className="h-4 w-4 rounded border-white/20 bg-navy-900 accent-electric-500" checked={f.remoteOnly} onChange={(e) => set("remoteOnly", e.target.checked)} />Remote development roles only</label>
        <label className="flex items-center gap-2 text-sm text-slate-300">Max leads <input type="number" min={3} max={60} className="input w-20 py-1.5" value={f.limit} onChange={(e) => set("limit", e.target.value)} /></label>
      </div>
      {err && <ErrorBox message={err} />}
      <button className="btn-primary w-full" disabled={busy || (meta && enabled.length === 0)}>{busy ? <Spinner /> : <Rocket className="h-4 w-4" />}Start discovery run</button>
      <p className="text-center text-xs text-slate-500">Only permitted public sources are used. Every lead shows its source and verification status.</p>
    </form>
  );
}

export function AddByUrl({ onDone }: { onDone: (id: string) => void }) {
  const [url, setUrl] = useState("");
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  async function go(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true); setErr(null);
    try { const r = await api<{ id: string }>("/api/leads", { body: { url, name: name || undefined } }); onDone(r.id); }
    catch (e) { setErr((e as Error).message); }
    finally { setBusy(false); }
  }
  return (
    <form onSubmit={go} className="space-y-4 p-5">
      <p className="text-sm text-slate-400">Paste a company website. Website Analyzer, Contact Research and Qualification agents will read the public pages (robots.txt respected) and add a verified lead.</p>
      <div><label className="label" htmlFor="u">Company website</label><input id="u" className="input" required placeholder="https://company.com" value={url} onChange={(e) => setUrl(e.target.value)} /></div>
      <div><label className="label" htmlFor="n">Company name (optional)</label><input id="n" className="input" placeholder="Detected from the site if empty" value={name} onChange={(e) => setName(e.target.value)} /></div>
      {err && <ErrorBox message={err} />}
      <button className="btn-primary w-full" disabled={busy}>{busy ? <><Loader2 className="h-4 w-4 animate-spin" />Analysing website… (up to 30s)</> : "Analyse & add lead"}</button>
    </form>
  );
}

export function RunStatus({ onDone }: { onDone: () => void }) {
  const { data } = useApi<any>("/api/discovery", { every: 2500 });
  const run = data?.runs?.[0];
  const active = run && (run.status === "queued" || run.status === "running");
  const [wasActive, setWasActive] = useState(false);
  useEffect(() => {
    if (active) setWasActive(true);
    else if (wasActive) { setWasActive(false); onDone(); }
  }, [active, wasActive, onDone]);
  if (!run) return null;
  const recent = Date.now() - new Date(run.created_at).getTime() < 3600_000;
  if (!active && !(recent && (run.status === "completed" || run.status === "failed"))) return null;
  const s = run.stats ?? {};
  return (
    <div className={clsx("mb-5 rounded-2xl border p-4 text-sm", active ? "border-electric-400/30 bg-electric-500/10" : run.status === "failed" ? "border-rose-400/30 bg-rose-500/10" : "border-emerald-400/25 bg-emerald-500/10")}>
      <div className="flex flex-wrap items-center gap-3">
        {active ? <Loader2 className="h-4 w-4 animate-spin text-electric-300" /> : null}
        <b className="text-white">{active ? "Discovery run in progress…" : run.status === "failed" ? "Discovery run failed" : "Discovery run finished"}</b>
        {!active && run.status === "completed" && <span className="text-slate-300">{s.created ?? 0} new lead(s) · {s.merged ?? 0} already in CRM · {s.filtered ?? 0} filtered{s.quotaReached ? " · plan limit reached" : ""}</span>}
        {run.error && <span className="text-rose-200">{run.error}</span>}
        <a href="/app/office" className="ml-auto text-xs font-semibold text-electric-300 underline-offset-2 hover:underline">Watch agents live →</a>
      </div>
      {(s.sources ?? []).some((x: any) => !x.ok) && <div className="mt-2 text-xs text-amber-200">Some sources were unreachable: {(s.sources as any[]).filter((x) => !x.ok).map((x) => `${x.id} (${x.error})`).join("; ")}</div>}
    </div>
  );
}
