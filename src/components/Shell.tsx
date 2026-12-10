"use client";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import clsx from "clsx";
import { Building2, KanbanSquare, LayoutDashboard, LogOut, Mail, Settings, Users } from "lucide-react";
import { Logo } from "./ui";
import { api, useApi } from "@/lib/client";

const NAV = [
  { href: "/app", label: "Dashboard", icon: LayoutDashboard, exact: true },
  { href: "/app/office", label: "Live Office", icon: Building2 },
  { href: "/app/leads", label: "Leads", icon: Users },
  { href: "/app/pipeline", label: "Pipeline", icon: KanbanSquare },
  { href: "/app/outreach", label: "Outreach", icon: Mail },
  { href: "/app/settings", label: "Settings", icon: Settings },
];

export function Shell({ user, children }: { user: { name: string; email: string; role: string }; children: React.ReactNode }) {
  const path = usePathname();
  const router = useRouter();
  const { data: me } = useApi<any>("/api/me", { every: 60000 });
  const { data: out } = useApi<any>("/api/outreach?status=draft", { every: 20000 });
  const pending = out?.items?.length ?? 0;
  const qt = me?.quota;
  const pct = qt && qt.limit ? Math.min(100, (qt.used / qt.limit) * 100) : 0;
  const active = (n: (typeof NAV)[number]) => (n.exact ? path === n.href : path.startsWith(n.href));

  async function logout() {
    await api("/api/auth/logout", { method: "POST", body: {} });
    router.push("/login");
  }

  return (
    <div className="min-h-screen md:pl-64">
      {/* desktop sidebar */}
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 flex-col border-r border-white/[0.06] bg-navy-950/80 backdrop-blur md:flex">
        <div className="px-6 pb-4 pt-6"><Link href="/app"><Logo /></Link></div>
        <nav className="flex-1 space-y-1 px-3 py-2">
          {NAV.map((n) => (
            <Link key={n.href} href={n.href} className={clsx("group flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition", active(n) ? "bg-electric-500/15 text-white shadow-[inset_0_0_0_1px_rgba(77,148,255,.3)]" : "text-slate-400 hover:bg-white/[0.04] hover:text-white")}>
              <n.icon className={clsx("h-[18px] w-[18px]", active(n) ? "text-electric-400" : "text-slate-500 group-hover:text-slate-300")} />
              {n.label}
              {n.label === "Outreach" && pending > 0 && <span className="ml-auto rounded-full bg-electric-500 px-2 py-0.5 text-[11px] font-bold text-white">{pending}</span>}
            </Link>
          ))}
        </nav>
        <div className="space-y-3 border-t border-white/[0.06] p-4">
          {qt && (
            <div className="rounded-xl border border-white/[0.07] bg-white/[0.03] p-3">
              <div className="mb-1.5 flex items-center justify-between text-xs">
                <span className="font-semibold text-white">{qt.planName}</span>
                <span className="tabular-nums text-slate-400">{qt.used}/{qt.limit} leads</span>
              </div>
              <div className="h-1.5 rounded-full bg-white/10"><div className={clsx("h-full rounded-full", pct > 90 ? "bg-amber-400" : "bg-electric-500")} style={{ width: `${pct}%` }} /></div>
              {qt.plan === "trial" && <div className="mt-2 text-[11px] text-slate-400">{qt.expired ? "Trial ended" : `Trial ends ${new Date(qt.trialEndsAt).toLocaleDateString()}`} · <Link href="/app/settings" className="text-electric-400 hover:underline">Upgrade</Link></div>}
            </div>
          )}
          <div className="flex items-center gap-3">
            <div className="grid h-9 w-9 place-items-center rounded-full bg-gradient-to-br from-electric-500 to-cyan2 text-sm font-bold text-navy-950">{user.name[0]?.toUpperCase()}</div>
            <div className="min-w-0 flex-1">
              <div className="truncate text-sm font-medium text-white">{user.name}</div>
              <div className="truncate text-xs capitalize text-slate-500">{user.role}</div>
            </div>
            <button onClick={logout} className="rounded-lg p-2 text-slate-400 hover:bg-white/10 hover:text-white" aria-label="Sign out" title="Sign out"><LogOut className="h-4 w-4" /></button>
          </div>
        </div>
      </aside>

      {/* mobile top bar */}
      <header className="sticky top-0 z-30 flex items-center justify-between border-b border-white/[0.06] bg-navy-950/85 px-4 py-3 backdrop-blur md:hidden">
        <Logo size={24} />
        <div className="flex items-center gap-2">
          {qt && <span className="chip tabular-nums">{qt.used}/{qt.limit}</span>}
          <button onClick={logout} className="rounded-lg p-2 text-slate-400" aria-label="Sign out"><LogOut className="h-4 w-4" /></button>
        </div>
      </header>

      <main className="mx-auto max-w-[1400px] px-4 pb-28 pt-6 md:px-8 md:pb-12 md:pt-8">{children}</main>

      {/* mobile bottom nav */}
      <nav className="fixed inset-x-0 bottom-0 z-40 grid grid-cols-6 border-t border-white/[0.08] bg-navy-950/95 px-1 pb-[max(env(safe-area-inset-bottom),6px)] pt-1.5 backdrop-blur md:hidden">
        {NAV.map((n) => (
          <Link key={n.href} href={n.href} className={clsx("relative flex flex-col items-center gap-0.5 rounded-lg py-1.5 text-[10px] font-medium", active(n) ? "text-electric-400" : "text-slate-500")}>
            <n.icon className="h-5 w-5" />
            {n.label === "Live Office" ? "Office" : n.label}
            {n.label === "Outreach" && pending > 0 && <span className="absolute right-3 top-0.5 h-2 w-2 rounded-full bg-electric-400" />}
          </Link>
        ))}
      </nav>
    </div>
  );
}
