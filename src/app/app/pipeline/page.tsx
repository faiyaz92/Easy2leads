"use client";
import { useMemo, useState } from "react";
import Link from "next/link";
import clsx from "clsx";
import { Globe, Search } from "lucide-react";
import { PIPELINE } from "@/lib/constants";
import { api, useApi } from "@/lib/client";
import { Empty, ErrorBox, PageHeader, ScoreBadge, Skeleton, Toast, Verification } from "@/components/ui";

const COL_ACCENT: Record<string, string> = {
  new_lead: "#94a3b8", researching: "#a78bfa", qualified: "#4d94ff", outreach_draft_ready: "#2de2e6", contacted: "#38bdf8", interested: "#34d399",
  meeting_scheduled: "#2dd4bf", proposal_sent: "#fbbf24", negotiation: "#f97316", converted: "#22c55e", not_interested: "#fb7185",
};

export default function PipelinePage() {
  const { data, error, loading, reload, setData } = useApi<any>("/api/leads?limit=300&sort=updated", { every: 15000 });
  const { data: me } = useApi<any>("/api/me");
  const [q, setQ] = useState("");
  const [drag, setDrag] = useState<string | null>(null);
  const [over, setOver] = useState<string | null>(null);
  const [toast, setToast] = useState<{ msg: string; tone: "ok" | "err" } | null>(null);
  const canWrite = me && me.user.role !== "viewer";

  const cols = useMemo(() => {
    const leads: any[] = (data?.leads ?? []).filter((l: any) => !q || l.company_name.toLowerCase().includes(q.toLowerCase()) || (l.contact_name ?? "").toLowerCase().includes(q.toLowerCase()));
    return PIPELINE.map((p) => ({ ...p, leads: leads.filter((l) => l.status === p.key).sort((a, b) => (b.score ?? -1) - (a.score ?? -1)) }));
  }, [data, q]);

  async function move(id: string, status: string) {
    const lead = data?.leads.find((l: any) => l.id === id);
    if (!lead || lead.status === status) return;
    const prev = data;
    setData({ ...data, leads: data.leads.map((l: any) => (l.id === id ? { ...l, status } : l)) });
    try {
      await api(`/api/leads/${id}`, { method: "PATCH", body: { status } });
      setToast({ msg: `${lead.company_name} moved to ${PIPELINE.find((p) => p.key === status)?.label}`, tone: "ok" });
    } catch (e) {
      setData(prev);
      setToast({ msg: (e as Error).message, tone: "err" });
    }
  }

  if (error) return <ErrorBox message={error} onRetry={reload} />;
  return (
    <div>
      <PageHeader title="Sales pipeline" sub={canWrite ? "Drag a card to change its stage. Every move is saved to the lead history." : "Read-only view"}
        actions={<div className="relative"><Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" /><input className="input w-64 pl-9" placeholder="Search pipeline…" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search pipeline" /></div>} />
      {loading && !data ? <div className="flex gap-4 overflow-hidden">{Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-96 w-72 shrink-0" />)}</div>
        : !data?.leads.length ? <div className="card"><Empty title="Your pipeline is empty" hint="Leads appear here automatically after a discovery run." action={<Link href="/app/leads?discover=1" className="btn-primary">Find new leads</Link>} /></div>
        : (
          <div className="-mx-4 overflow-x-auto px-4 pb-4 md:-mx-8 md:px-8">
            <div className="flex min-w-max gap-4">
              {cols.map((c) => (
                <section key={c.key} className={clsx("flex max-h-[calc(100vh-240px)] min-h-[320px] w-[290px] shrink-0 flex-col rounded-2xl border bg-navy-850/60 transition", over === c.key ? "border-electric-400/70 bg-electric-500/[0.07]" : "border-white/[0.07]")}
                  onDragOver={(e) => { if (canWrite) { e.preventDefault(); setOver(c.key); } }} onDragLeave={() => setOver((o) => (o === c.key ? null : o))}
                  onDrop={(e) => { e.preventDefault(); setOver(null); const id = e.dataTransfer.getData("text/plain") || drag; if (id && canWrite) move(id, c.key); setDrag(null); }}>
                  <header className="flex items-center gap-2 border-b border-white/[0.06] px-4 py-3"><span className="h-2.5 w-2.5 rounded-full" style={{ background: COL_ACCENT[c.key] }} /><h2 className="text-sm font-semibold text-white">{c.label}</h2><span className="ml-auto rounded-full bg-white/[0.06] px-2 py-0.5 text-xs tabular-nums text-slate-400">{c.leads.length}</span></header>
                  <div className="flex-1 space-y-2.5 overflow-y-auto p-3">
                    {c.leads.map((l) => (
                      <article key={l.id} draggable={!!canWrite} onDragStart={(e) => { e.dataTransfer.setData("text/plain", l.id); setDrag(l.id); }} onDragEnd={() => { setDrag(null); setOver(null); }}
                        className={clsx("rounded-xl border border-white/[0.07] bg-navy-800/90 p-3 shadow-card transition hover:border-white/20", canWrite && "cursor-grab active:cursor-grabbing", drag === l.id && "opacity-40")}>
                        <div className="flex items-start justify-between gap-2"><Link href={`/app/leads/${l.id}`} className="min-w-0 truncate text-sm font-semibold text-white hover:text-electric-300">{l.company_name}</Link><ScoreBadge score={l.score} /></div>
                        <div className="mt-1 truncate text-xs text-slate-400">{l.project_type ?? "No project type yet"}</div>
                        <div className="mt-2 flex items-center justify-between text-xs text-slate-500"><span className="inline-flex items-center gap-1 truncate"><Globe className="h-3 w-3" />{l.website ? l.website.replace(/^https?:\/\//, "") : "—"}</span><Verification v={l.verification} compact /></div>
                        {canWrite && <select aria-label={`Move ${l.company_name}`} className="mt-2.5 w-full rounded-lg border border-white/10 bg-navy-900 px-2 py-1.5 text-xs text-slate-300 md:hidden" value={l.status} onChange={(e) => move(l.id, e.target.value)}>{PIPELINE.map((p) => <option key={p.key} value={p.key}>{p.label}</option>)}</select>}
                      </article>
                    ))}
                    {!c.leads.length && <div className="rounded-xl border border-dashed border-white/10 px-3 py-6 text-center text-xs text-slate-600">Drop leads here</div>}
                  </div>
                </section>
              ))}
            </div>
          </div>
        )}
      {toast && <Toast msg={toast.msg} tone={toast.tone} onDone={() => setToast(null)} />}
    </div>
  );
}
