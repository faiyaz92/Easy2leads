"use client";
import { Suspense, useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Download, Globe, Link2, Plus, Rocket, Search, Users } from "lucide-react";
import { CATEGORIES, PIPELINE } from "@/lib/constants";
import { useApi } from "@/lib/client";
import { AddByUrl, DiscoveryForm, RunStatus } from "@/components/DiscoveryForm";
import { Drawer, Empty, ErrorBox, PageHeader, ScoreBadge, Skeleton, StatusPill, Verification } from "@/components/ui";

function LeadsInner() {
  const sp = useSearchParams();
  const router = useRouter();
  const [search, setSearch] = useState("");
  const [debounced, setDebounced] = useState("");
  const [f, setF] = useState({ status: "", band: sp.get("band") ?? "", verification: "", category: "", source: "", sort: "score" });
  const [page, setPage] = useState(1);
  const [discover, setDiscover] = useState(sp.get("discover") === "1");
  const [addUrl, setAddUrl] = useState(false);

  useEffect(() => { const t = setTimeout(() => { setDebounced(search); setPage(1); }, 300); return () => clearTimeout(t); }, [search]);
  const qs = new URLSearchParams({ page: String(page), limit: "20", sort: f.sort });
  if (debounced) qs.set("search", debounced);
  for (const k of ["status", "band", "verification", "category", "source"] as const) if (f[k]) qs.set(k, f[k]);
  const { data, error, loading, reload } = useApi<any>(`/api/leads?${qs}`);
  const refresh = useCallback(() => reload(), [reload]);
  const set = (k: string, v: string) => { setF((p) => ({ ...p, [k]: v })); setPage(1); };
  const pages = data ? Math.max(1, Math.ceil(data.total / data.limit)) : 1;
  const filtered = !!(debounced || f.status || f.band || f.verification || f.category || f.source);

  return (
    <div>
      <PageHeader title="Leads" sub={data ? `${data.total} lead${data.total === 1 ? "" : "s"} in your CRM` : "Lead intelligence"}
        actions={<>
          <a href="/api/leads/export" className="btn-ghost btn-sm"><Download className="h-4 w-4" />Export CSV</a>
          <button onClick={() => setAddUrl(true)} className="btn-ghost"><Link2 className="h-4 w-4" />Add by website</button>
          <button onClick={() => setDiscover(true)} className="btn-primary"><Rocket className="h-4 w-4" />Find new leads</button>
        </>} />
      <RunStatus onDone={refresh} />

      <div className="card mb-4 p-3">
        <div className="grid gap-2 md:grid-cols-[1fr_repeat(5,auto)]">
          <div className="relative"><Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" /><input className="input pl-9" placeholder="Search company, contact, e-mail…" value={search} onChange={(e) => setSearch(e.target.value)} aria-label="Search leads" /></div>
          <select className="input md:w-44" value={f.status} onChange={(e) => set("status", e.target.value)} aria-label="Status"><option value="">All statuses</option>{PIPELINE.map((p) => <option key={p.key} value={p.key}>{p.label}</option>)}</select>
          <select className="input md:w-40" value={f.band} onChange={(e) => set("band", e.target.value)} aria-label="Score band"><option value="">Any score</option><option value="high">High 80–100</option><option value="medium">Medium 60–79</option><option value="low">Low 40–59</option><option value="research">Below 40</option></select>
          <select className="input md:w-44" value={f.category} onChange={(e) => set("category", e.target.value)} aria-label="Service category"><option value="">All services</option>{CATEGORIES.map((c) => <option key={c}>{c}</option>)}</select>
          <select className="input md:w-40" value={f.verification} onChange={(e) => set("verification", e.target.value)} aria-label="Verification"><option value="">Any verification</option><option value="contact_verified">Contact verified</option><option value="website_verified">Website verified</option><option value="unverified">Unverified</option></select>
          <select className="input md:w-36" value={f.sort} onChange={(e) => set("sort", e.target.value)} aria-label="Sort"><option value="score">Top score</option><option value="newest">Newest</option><option value="updated">Recently updated</option><option value="company">A–Z</option></select>
        </div>
      </div>

      {error ? <ErrorBox message={error} onRetry={reload} /> : loading && !data ? (
        <div className="space-y-2">{Array.from({ length: 6 }).map((_, i) => <Skeleton key={i} className="h-16" />)}</div>
      ) : !data?.leads.length ? (
        <div className="card"><Empty icon={<Users className="h-6 w-6" />} title={filtered ? "No leads match these filters" : "No leads yet"}
          hint={filtered ? "Try clearing a filter or search term." : "Run discovery to find companies hiring developers, or paste a company website to analyse it."}
          action={!filtered && <button onClick={() => setDiscover(true)} className="btn-primary"><Rocket className="h-4 w-4" />Find new leads</button>} /></div>
      ) : (
        <>
          {/* desktop table */}
          <div className="card hidden overflow-hidden md:block">
            <table className="w-full text-sm">
              <thead className="border-b border-white/[0.07] text-left text-xs uppercase tracking-wide text-slate-500">
                <tr><th className="px-4 py-3 font-medium">Company</th><th className="px-3 py-3 font-medium">Identified needs</th><th className="px-3 py-3 font-medium">Contact</th><th className="px-3 py-3 font-medium">Source</th><th className="px-3 py-3 font-medium">Score</th><th className="px-4 py-3 font-medium">Status</th></tr>
              </thead>
              <tbody className="divide-y divide-white/[0.05]">
                {data.leads.map((l: any) => (
                  <tr key={l.id} className="cursor-pointer transition hover:bg-white/[0.035]" onClick={() => router.push(`/app/leads/${l.id}`)}>
                    <td className="max-w-[260px] px-4 py-3.5">
                      <Link href={`/app/leads/${l.id}`} className="block truncate font-semibold text-white hover:text-electric-300" onClick={(e) => e.stopPropagation()}>{l.company_name}</Link>
                      <div className="flex flex-wrap items-center gap-x-2 text-xs text-slate-500">{l.website ? <span className="inline-flex max-w-full items-center gap-1 truncate"><Globe className="h-3 w-3 shrink-0" />{l.website.replace(/^https?:\/\//, "")}</span> : <span>No verified website</span>}{(l.country || l.city) && <span>· {[l.city, l.country].filter(Boolean).join(", ")}</span>}</div>
                    </td>
                    <td className="max-w-[260px] px-3 py-3.5"><div className="truncate text-slate-200">{l.project_type ?? "—"}</div><div className="truncate text-xs text-slate-500">{(l.requirements ?? [])[0] ?? ""}</div></td>
                    <td className="max-w-[220px] px-3 py-3.5">{l.public_email ? <div className="truncate text-slate-200">{l.public_email}</div> : <div className="text-slate-500">No public e-mail</div>}<Verification v={l.verification} /></td>
                    <td className="px-3 py-3.5"><span className="chip capitalize">{l.source}</span></td>
                    <td className="px-3 py-3.5"><ScoreBadge score={l.score} /></td>
                    <td className="px-4 py-3.5"><StatusPill status={l.status} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {/* mobile cards */}
          <div className="space-y-3 md:hidden">
            {data.leads.map((l: any) => (
              <Link key={l.id} href={`/app/leads/${l.id}`} className="card block p-4 active:scale-[.99]">
                <div className="flex items-start justify-between gap-3"><div className="min-w-0"><div className="truncate font-semibold text-white">{l.company_name}</div><div className="truncate text-xs text-slate-500">{l.website?.replace(/^https?:\/\//, "") ?? "No verified website"}</div></div><ScoreBadge score={l.score} /></div>
                <div className="mt-2 text-sm text-slate-300">{l.project_type ?? "—"}</div>
                <div className="mt-3 flex flex-wrap items-center gap-2"><StatusPill status={l.status} /><Verification v={l.verification} /><span className="chip capitalize">{l.source}</span></div>
              </Link>
            ))}
          </div>
          <div className="mt-4 flex items-center justify-between text-sm text-slate-400">
            <span>Page {page} of {pages}</span>
            <div className="flex gap-2"><button className="btn-ghost btn-sm" disabled={page <= 1} onClick={() => setPage(page - 1)}>Previous</button><button className="btn-ghost btn-sm" disabled={page >= pages} onClick={() => setPage(page + 1)}>Next</button></div>
          </div>
        </>
      )}

      <Drawer open={discover} onClose={() => setDiscover(false)} title={<span className="flex items-center gap-2"><Rocket className="h-4 w-4 text-electric-400" />Lead discovery</span>} width="max-w-xl">
        <div className="p-5"><DiscoveryForm onStarted={() => { setDiscover(false); refresh(); }} /></div>
      </Drawer>
      <Drawer open={addUrl} onClose={() => setAddUrl(false)} title={<span className="flex items-center gap-2"><Plus className="h-4 w-4 text-electric-400" />Add lead by website</span>}>
        <AddByUrl onDone={(id) => router.push(`/app/leads/${id}`)} />
      </Drawer>
    </div>
  );
}

export default function LeadsPage() {
  return <Suspense fallback={<Skeleton className="h-96" />}><LeadsInner /></Suspense>;
}
