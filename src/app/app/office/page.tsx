"use client";
import Link from "next/link";
import { useState } from "react";
import clsx from "clsx";
import { CheckCircle2, CircleDot, MessageSquare, Moon, Rocket, X } from "lucide-react";
import { AGENTS, AGENT_BY_KEY, type AgentKey } from "@/lib/agents";
import { useApi, timeAgo } from "@/lib/client";
import { IsoOffice, type AgentLive } from "@/components/IsoOffice";
import { ErrorBox, PageHeader, ScoreBadge, Skeleton, StatusPill } from "@/components/ui";

const STATUS_UI = {
  working: { label: "Working", cls: "bg-electric-500/15 text-electric-300 border-electric-400/30", icon: CircleDot },
  completed: { label: "Completed", cls: "bg-emerald-400/15 text-emerald-300 border-emerald-400/30", icon: CheckCircle2 },
  idle: { label: "Idle", cls: "bg-slate-400/10 text-slate-400 border-slate-400/20", icon: Moon },
} as const;

function StatusChip({ s }: { s: keyof typeof STATUS_UI }) {
  const u = STATUS_UI[s];
  return <span className={clsx("inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium", u.cls)}><u.icon className={clsx("h-3 w-3", s === "working" && "animate-pulse")} />{u.label}</span>;
}

function AgentPanel({ agentKey, state, onClose }: { agentKey: AgentKey; state: any; onClose: () => void }) {
  const a = AGENT_BY_KEY[agentKey];
  const { data, loading } = useApi<any>(`/api/agents/${agentKey}`, { every: 5000 });
  return (
    <div className="card flex max-h-[760px] flex-col overflow-hidden">
      <div className="relative border-b border-white/[0.07] p-5" style={{ background: `linear-gradient(135deg, ${a.color}22, transparent 60%)` }}>
        <button onClick={onClose} className="absolute right-3 top-3 rounded-lg p-1.5 text-slate-400 hover:bg-white/10 hover:text-white" aria-label="Close profile"><X className="h-4 w-4" /></button>
        <div className="flex items-center gap-3">
          <div className="grid h-12 w-12 place-items-center rounded-2xl text-lg font-bold text-navy-950" style={{ background: a.color }}>{String(a.no).padStart(2, "0")}</div>
          <div>
            <div className="text-lg font-bold text-white">{a.name}</div>
            <div className="text-sm text-slate-400">{a.title}</div>
          </div>
        </div>
        <div className="mt-3 flex flex-wrap items-center gap-2"><StatusChip s={state?.status ?? "idle"} /><span className="chip">{a.zone}</span>{state && <span className="chip tabular-nums">{state.completedCount} done</span>}{state?.failedCount > 0 && <span className="chip text-rose-300">{state.failedCount} failed</span>}</div>
      </div>
      <div className="flex-1 space-y-5 overflow-y-auto p-5 text-sm">
        <section>
          <h3 className="label">Current task</h3>
          {state?.currentTask ? <div className="rounded-xl border border-electric-400/25 bg-electric-500/10 p-3 text-electric-200">{state.currentTask}{state.queued > 1 && <span className="ml-2 text-xs text-slate-400">+{state.queued - 1} in parallel</span>}</div>
            : <div className="rounded-xl border border-white/[0.07] bg-white/[0.03] p-3 text-slate-400">{state?.lastTask ? <>Last: {state.lastTask.task} <span className="text-slate-600">· {timeAgo(state.lastTask.at)}</span></> : "Waiting for the AI Manager to assign work."}</div>}
        </section>
        <section><h3 className="label">Mission</h3><p className="text-slate-300">{a.mission}</p><ul className="mt-2 space-y-1 text-slate-400">{a.responsibilities.map((r) => <li key={r} className="flex gap-2"><span className="mt-2 h-1 w-1 shrink-0 rounded-full bg-electric-400" />{r}</li>)}</ul></section>
        <section>
          <h3 className="label">Assigned leads {data?.assignedCount ? <span className="text-slate-500">({data.assignedCount})</span> : null}</h3>
          {loading && !data ? <Skeleton className="h-16" /> : data?.leads?.length ? (
            <ul className="space-y-1.5">{data.leads.map((l: any) => <li key={l.id}><Link href={`/app/leads/${l.id}`} className="flex items-center justify-between gap-2 rounded-lg bg-white/[0.04] px-3 py-2 hover:bg-white/[0.08]"><span className="truncate text-white">{l.company_name}</span><span className="flex items-center gap-2"><StatusPill status={l.status} /><ScoreBadge score={l.score} /></span></Link></li>)}</ul>
          ) : <p className="text-slate-500">No leads handled yet.</p>}
        </section>
        <section>
          <h3 className="label">Task history</h3>
          {data?.history?.length ? (
            <ol className="relative space-y-3 border-l border-white/10 pl-4">
              {data.history.slice(0, 10).map((h: any) => (
                <li key={h.id} className="relative">
                  <span className={clsx("absolute -left-[21px] top-1.5 h-2.5 w-2.5 rounded-full ring-4 ring-navy-850", h.status === "completed" ? "bg-emerald-400" : h.status === "failed" ? "bg-rose-400" : "bg-electric-400 animate-pulse")} />
                  <div className="text-slate-200">{h.task}</div>
                  {h.result && <div className="text-xs text-slate-500">{h.result}</div>}
                  <div className="text-[11px] text-slate-600">{timeAgo(h.started_at)}</div>
                </li>
              ))}
            </ol>
          ) : <p className="text-slate-500">No history yet.</p>}
        </section>
        <section>
          <h3 className="label flex items-center gap-1.5"><MessageSquare className="h-3 w-3" />Messages with the AI Manager</h3>
          {data?.messages?.length ? <ul className="space-y-2">{data.messages.slice(0, 5).map((m: any) => <li key={m.id} className="rounded-lg bg-white/[0.04] p-2.5 text-xs text-slate-300"><b className="text-white">{AGENT_BY_KEY[m.from_agent as AgentKey]?.name}</b> → {AGENT_BY_KEY[m.to_agent as AgentKey]?.name}: {m.content}</li>)}</ul> : <p className="text-slate-500">No messages yet.</p>}
        </section>
      </div>
    </div>
  );
}

export default function OfficePage() {
  const { data, error, reload } = useApi<any>("/api/agents", { every: 3000 });
  const { data: dash } = useApi<any>("/api/dashboard", { every: 15000 });
  const [sel, setSel] = useState<AgentKey | null>(null);
  const [hover, setHover] = useState<AgentKey | null>(null);

  if (error) return <ErrorBox message={error} onRetry={reload} />;
  const live: AgentLive[] = (data?.states ?? AGENTS.map((a) => ({ key: a.key, status: "idle", currentTask: null }))).map((s: any) => ({ key: s.key, status: s.status, currentTask: s.currentTask }));
  const byKey = Object.fromEntries((data?.states ?? []).map((s: any) => [s.key, s]));
  const run = data?.latestRun;
  const t = dash?.totals;

  return (
    <div>
      <PageHeader title="AI Agent Live Office" sub="17 specialised agents working for you. Click any desk to see their profile, tasks and leads."
        actions={<Link href="/app/leads?discover=1" className="btn-primary"><Rocket className="h-4 w-4" />Start discovery run</Link>} />
      {run && (run.status === "running" || run.status === "queued") && (
        <div className="mb-4 flex items-center gap-3 rounded-xl border border-electric-400/25 bg-electric-500/10 px-4 py-3 text-sm text-electric-200"><span className="h-2 w-2 animate-pulse rounded-full bg-electric-400" />A discovery run is in progress – watch the agents hand results to the AI Manager.</div>
      )}
      <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_400px]">
        <div>
          {!data ? <Skeleton className="aspect-[900/590] w-full rounded-3xl" /> : (
            <IsoOffice live={live} selected={sel} hovered={hover} onSelect={setSel} onHover={setHover}
              stats={{ leads: t?.total ?? 0, qualified: t?.qualified ?? 0, high: t?.high ?? 0, drafts: t?.drafts ?? 0 }} feed={(data?.messages ?? []) as any} />
          )}
          <div className="mt-3 flex flex-wrap items-center gap-4 text-xs text-slate-400">
            <span className="flex items-center gap-1.5"><i className="h-2 w-2 rounded-full bg-electric-400" />Working</span>
            <span className="flex items-center gap-1.5"><i className="h-2 w-2 rounded-full bg-emerald-400" />Completed</span>
            <span className="flex items-center gap-1.5"><i className="h-2 w-2 rounded-full bg-slate-500" />Idle</span>
            <span className="text-slate-600">Moving dots = results flowing to the AI Manager</span>
          </div>
        </div>
        <div className="xl:sticky xl:top-6 xl:self-start">
          {sel ? <AgentPanel agentKey={sel} state={byKey[sel]} onClose={() => setSel(null)} /> : (
            <div className="card card-pad">
              <h2 className="mb-1 font-semibold text-white">Team roster</h2>
              <p className="mb-4 text-xs text-slate-500">Tap an agent to open the profile</p>
              <ul className="grid max-h-[620px] grid-cols-1 gap-1.5 overflow-y-auto pr-1 sm:grid-cols-2 xl:grid-cols-1">
                {[...AGENTS].sort((a, b) => a.no - b.no).map((a) => {
                  const st = byKey[a.key];
                  return (
                    <li key={a.key}>
                      <button onClick={() => setSel(a.key)} onMouseEnter={() => setHover(a.key)} onMouseLeave={() => setHover(null)} className="flex w-full items-center gap-3 rounded-xl border border-transparent bg-white/[0.03] px-3 py-2 text-left transition hover:border-white/10 hover:bg-white/[0.07]">
                        <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg text-xs font-bold text-navy-950" style={{ background: a.color }}>{String(a.no).padStart(2, "0")}</span>
                        <span className="min-w-0 flex-1"><span className="block truncate text-sm font-medium text-white">{a.name} <span className="font-normal text-slate-500">· {a.title.replace(" Agent", "")}</span></span><span className="block truncate text-xs text-slate-500">{st?.currentTask ?? "Idle"}</span></span>
                        <span className={clsx("h-2.5 w-2.5 shrink-0 rounded-full", st?.status === "working" ? "bg-electric-400 shadow-[0_0_8px_#4d94ff]" : st?.status === "completed" ? "bg-emerald-400" : "bg-slate-600")} />
                      </button>
                    </li>
                  );
                })}
              </ul>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
