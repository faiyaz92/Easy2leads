"use client";
import Link from "next/link";
import { BadgeCheck, Building2, CalendarCheck, FileText, Flame, Handshake, Mail, Rocket, Sparkles, Target, Trophy, Users } from "lucide-react";
import { AGENT_BY_KEY, type AgentKey } from "@/lib/agents";
import { useApi, timeAgo } from "@/lib/client";
import { AreaChart, Donut, Funnel, HBars, Sparkline } from "@/components/charts";
import { Empty, ErrorBox, PageHeader, Skeleton } from "@/components/ui";

function Stat({ icon: Icon, label, value, color, spark, href, sub }: { icon: any; label: string; value: number | string; color: string; spark?: number[]; href?: string; sub?: string }) {
  const body = (
    <div className="card card-pad h-full transition hover:border-white/15">
      <div className="mb-3 flex min-h-[40px] items-center gap-2.5">
        <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg" style={{ background: `${color}22`, color }}><Icon className="h-4 w-4" /></span>
        <span className="text-[13px] text-slate-400">{label}</span>
      </div>
      <div className="text-3xl font-bold tracking-tight text-white tabular-nums">{value}</div>
      {sub && <div className="mt-1 text-xs text-slate-500">{sub}</div>}
      {spark && <div className="mt-3"><Sparkline data={spark} color={color} /></div>}
    </div>
  );
  return href ? <Link href={href} className="block">{body}</Link> : body;
}

export default function Dashboard() {
  const { data, error, loading, reload } = useApi<any>("/api/dashboard", { every: 15000 });
  const { data: ag } = useApi<any>("/api/agents", { every: 4000 });

  if (error) return <ErrorBox message={error} onRetry={reload} />;
  if (loading || !data)
    return (
      <div>
        <Skeleton className="mb-6 h-10 w-72" />
        <div className="grid grid-cols-2 gap-4 md:grid-cols-3 xl:grid-cols-5">{Array.from({ length: 10 }).map((_, i) => <Skeleton key={i} className="h-32" />)}</div>
        <Skeleton className="mt-6 h-72" />
      </div>
    );

  const t = data.totals;
  const days: string[] = data.perDay.map((d: any) => d.d);
  const empty = t.total === 0;
  const working = ag?.states?.filter((s: any) => s.status === "working") ?? [];

  return (
    <div>
      <PageHeader title="Dashboard" sub="Your AI sales department at a glance"
        actions={<><Link href="/app/office" className="btn-ghost"><Building2 className="h-4 w-4" />Live office</Link><Link href="/app/leads?discover=1" className="btn-primary"><Rocket className="h-4 w-4" />Find new leads</Link></>} />

      {empty && (
        <div className="card mb-6 overflow-hidden">
          <Empty icon={<Sparkles className="h-6 w-6" />} title="Your agents are ready – let's find your first IT clients"
            hint="Start a discovery run. Easy2Leads searches real, permitted sources for companies hiring developers, verifies their websites and public contacts, and scores every lead. Nothing is invented."
            action={<Link href="/app/leads?discover=1" className="btn-primary"><Rocket className="h-4 w-4" />Start first discovery run</Link>} />
        </div>
      )}

      <div className="grid grid-cols-2 gap-4 md:grid-cols-3 xl:grid-cols-5">
        <Stat icon={Users} label="Total Leads Discovered" value={t.total} color="#4d94ff" spark={data.perDay.map((d: any) => d.n)} href="/app/leads" />
        <Stat icon={BadgeCheck} label="Qualified Leads" value={t.qualified} color="#2de2e6" spark={data.perDay.map((d: any) => d.qn)} href="/app/leads?band=medium" sub="Score 60+" />
        <Stat icon={Flame} label="High Potential" value={t.high} color="#34d399" href="/app/leads?band=high" sub="Score 80+" />
        <Stat icon={Mail} label="Outreach Drafts" value={t.drafts} color="#a78bfa" href="/app/outreach" sub="Awaiting your approval" />
        <Stat icon={Target} label="Interested Prospects" value={t.interested} color="#fbbf24" href="/app/pipeline" />
        <Stat icon={CalendarCheck} label="Meetings Scheduled" value={t.meetings} color="#38bdf8" href="/app/pipeline" />
        <Stat icon={FileText} label="Proposals Generated" value={t.proposals} color="#f97316" href="/app/outreach" />
        <Stat icon={Trophy} label="Converted Clients" value={t.converted} color="#34d399" href="/app/pipeline" sub={`${t.conversionRate}% conversion`} />
        <Stat icon={Handshake} label="Messages Sent" value={t.sent} color="#c084fc" href="/app/outreach" sub="After approval" />
        <div className="card card-pad col-span-2 md:col-span-3 xl:col-span-1">
          <div className="mb-3 flex items-center justify-between"><span className="text-[13px] text-slate-400">Agent Activity</span><Link href="/app/office" className="text-xs text-electric-400 hover:underline">Open office</Link></div>
          <div className="text-3xl font-bold text-white tabular-nums">{working.length}<span className="text-base font-medium text-slate-500"> / 17 working</span></div>
          <div className="mt-3 flex flex-wrap gap-1.5">
            {(ag?.states ?? []).map((s: any) => (
              <span key={s.key} title={`${AGENT_BY_KEY[s.key as AgentKey].name}: ${s.status}`} className="h-2.5 w-2.5 rounded-full" style={{ background: s.status === "working" ? "#4d94ff" : s.status === "completed" ? "#34d399" : "#334155", boxShadow: s.status === "working" ? "0 0 8px #4d94ff" : undefined }} />
            ))}
          </div>
        </div>
      </div>

      <div className="mt-6 grid gap-6 xl:grid-cols-3">
        <div className="card card-pad xl:col-span-2">
          <div className="mb-4 flex items-center justify-between">
            <div><h2 className="font-semibold text-white">Lead Generation Analytics</h2><p className="text-xs text-slate-500">Last 30 days</p></div>
            <div className="flex gap-4 text-xs text-slate-400"><span className="flex items-center gap-1.5"><i className="h-2 w-2 rounded-full bg-electric-400" />Discovered</span><span className="flex items-center gap-1.5"><i className="h-2 w-2 rounded-full bg-cyan2" />Qualified</span></div>
          </div>
          <AreaChart labels={days} series={[{ name: "Discovered", color: "#4d94ff", data: data.perDay.map((d: any) => d.n) }, { name: "Qualified", color: "#2de2e6", data: data.perDay.map((d: any) => d.qn) }]} />
        </div>
        <div className="card card-pad">
          <h2 className="mb-4 font-semibold text-white">Lead Potential</h2>
          <Donut parts={[
            { label: "High (80–100)", value: data.bands.high, color: "#34d399" },
            { label: "Medium (60–79)", value: data.bands.medium, color: "#4d94ff" },
            { label: "Low (40–59)", value: data.bands.low, color: "#fbbf24" },
            { label: "Needs research", value: data.bands.research, color: "#64748b" },
          ]} />
        </div>
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-3">
        <div className="card card-pad lg:col-span-1"><h2 className="mb-4 font-semibold text-white">Conversion Funnel</h2><Funnel steps={data.funnel} /></div>
        <div className="card card-pad">
          <h2 className="mb-4 font-semibold text-white">Top Service Demand</h2>
          {data.byCategory.length ? <HBars items={data.byCategory.map((c: any) => ({ label: c.category, value: c.n }))} /> : <p className="text-sm text-slate-500">Demand signals appear after your first run.</p>}
          <h2 className="mb-3 mt-6 font-semibold text-white">Sources</h2>
          {data.bySource.length ? <HBars color="#2de2e6" items={data.bySource.map((c: any) => ({ label: `${c.source} · avg ${c.avg ?? "–"}`, value: c.n }))} /> : <p className="text-sm text-slate-500">No sources yet.</p>}
        </div>
        <div className="card card-pad">
          <h2 className="mb-4 font-semibold text-white">Live Agent Feed</h2>
          <ul className="space-y-3">
            {(ag?.messages ?? []).slice(0, 7).map((m: any) => (
              <li key={m.id} className="flex gap-3 text-sm">
                <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full" style={{ background: AGENT_BY_KEY[m.from_agent as AgentKey]?.color }} />
                <div className="min-w-0"><span className="font-medium text-white">{AGENT_BY_KEY[m.from_agent as AgentKey]?.name}</span> <span className="text-slate-500">→ {AGENT_BY_KEY[m.to_agent as AgentKey]?.name}</span><div className="truncate text-slate-400">{m.content}</div><div className="text-[11px] text-slate-600">{timeAgo(m.created_at)}</div></div>
              </li>
            ))}
            {!(ag?.messages ?? []).length && <p className="text-sm text-slate-500">Agents report to the AI Manager here once a run starts.</p>}
          </ul>
          {data.reminders.length > 0 && (
            <>
              <h2 className="mb-3 mt-6 font-semibold text-white">Reminders</h2>
              <ul className="space-y-2">{data.reminders.map((r: any) => <li key={r.id}><Link href={`/app/leads/${r.lead_id}`} className="block rounded-lg bg-white/[0.04] px-3 py-2 text-sm hover:bg-white/[0.08]"><div className="text-white">{r.company_name}</div><div className="text-xs text-slate-400">{r.text} · {timeAgo(r.due_at)}</div></Link></li>)}</ul>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
