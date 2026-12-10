"use client";
import clsx from "clsx";
import { AlertTriangle, Loader2, ShieldCheck, ShieldQuestion, X } from "lucide-react";
import { useEffect } from "react";
import { scoreBand, statusLabel, VERIFICATION_LABEL } from "@/lib/constants";

export function Logo({ size = 28, text = true }: { size?: number; text?: boolean }) {
  return (
    <span className="inline-flex items-center gap-2.5">
      <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden>
        <defs>
          <linearGradient id="lg" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor="#4d94ff" />
            <stop offset="1" stopColor="#2de2e6" />
          </linearGradient>
        </defs>
        <path d="M16 2 28 9v14l-12 7L4 23V9z" fill="url(#lg)" opacity=".18" stroke="url(#lg)" strokeWidth="1.6" />
        <path d="M11 11h10M11 16h7M11 21h10" stroke="#fff" strokeWidth="2.2" strokeLinecap="round" />
        <circle cx="22.5" cy="16" r="2" fill="#2de2e6" />
      </svg>
      {text && (
        <span className="text-[17px] font-bold tracking-tight text-white">
          Easy<span className="text-electric-400">2</span>Leads
        </span>
      )}
    </span>
  );
}

export function Spinner({ className }: { className?: string }) {
  return <Loader2 className={clsx("h-4 w-4 animate-spin", className)} aria-label="Loading" />;
}

export function Skeleton({ className }: { className?: string }) {
  return <div className={clsx("skeleton", className)} />;
}

export function ErrorBox({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div role="alert" className="flex items-start gap-3 rounded-xl border border-rose-500/25 bg-rose-500/10 p-4 text-sm text-rose-200">
      <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
      <div className="flex-1">{message}</div>
      {onRetry && (
        <button onClick={onRetry} className="text-xs font-semibold underline underline-offset-2">
          Retry
        </button>
      )}
    </div>
  );
}

export function Notice({ tone = "info", children }: { tone?: "info" | "warn" | "ok"; children: React.ReactNode }) {
  const t = { info: "border-electric-500/25 bg-electric-500/10 text-electric-300", warn: "border-amber-400/25 bg-amber-400/10 text-amber-200", ok: "border-emerald-400/25 bg-emerald-400/10 text-emerald-200" }[tone];
  return <div className={clsx("rounded-xl border px-4 py-3 text-sm", t)}>{children}</div>;
}

export function Empty({ icon, title, hint, action }: { icon?: React.ReactNode; title: string; hint?: string; action?: React.ReactNode }) {
  return (
    <div className="flex flex-col items-center justify-center gap-2 px-6 py-14 text-center">
      {icon && <div className="mb-1 grid h-12 w-12 place-items-center rounded-2xl border border-white/10 bg-white/[0.03] text-electric-400">{icon}</div>}
      <div className="text-base font-semibold text-white">{title}</div>
      {hint && <p className="max-w-md text-sm text-slate-400">{hint}</p>}
      {action && <div className="mt-3">{action}</div>}
    </div>
  );
}

const BAND_STYLE = {
  high: "bg-emerald-400/15 text-emerald-300 border-emerald-400/30",
  medium: "bg-electric-500/15 text-electric-300 border-electric-400/30",
  low: "bg-amber-400/15 text-amber-300 border-amber-400/30",
  research: "bg-slate-400/10 text-slate-300 border-slate-400/20",
} as const;

export function ScoreBadge({ score, full }: { score: number | null | undefined; full?: boolean }) {
  const b = scoreBand(score);
  return (
    <span className={clsx("inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-semibold tabular-nums", BAND_STYLE[b.band])} title={b.label}>
      {score ?? "–"}
      {full && <span className="font-medium opacity-80">· {b.label}</span>}
    </span>
  );
}

export function ScoreRing({ score, size = 76 }: { score: number | null | undefined; size?: number }) {
  const b = scoreBand(score);
  const r = size / 2 - 6;
  const c = 2 * Math.PI * r;
  const v = Math.max(0, Math.min(100, score ?? 0));
  const color = { high: "#34d399", medium: "#4d94ff", low: "#fbbf24", research: "#94a3b8" }[b.band];
  return (
    <div className="relative grid place-items-center" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90">
        <circle cx={size / 2} cy={size / 2} r={r} stroke="rgba(255,255,255,.08)" strokeWidth="6" fill="none" />
        <circle cx={size / 2} cy={size / 2} r={r} stroke={color} strokeWidth="6" fill="none" strokeLinecap="round" strokeDasharray={c} strokeDashoffset={c - (c * v) / 100} style={{ transition: "stroke-dashoffset .8s ease" }} />
      </svg>
      <div className="absolute text-center leading-none">
        <div className="text-xl font-bold text-white tabular-nums">{score ?? "–"}</div>
      </div>
    </div>
  );
}

export function StatusPill({ status }: { status: string }) {
  const tone: Record<string, string> = {
    new_lead: "bg-slate-400/10 text-slate-300", researching: "bg-violet-400/15 text-violet-300", qualified: "bg-electric-500/15 text-electric-300",
    outreach_draft_ready: "bg-cyan-400/15 text-cyan-300", contacted: "bg-sky-400/15 text-sky-300", interested: "bg-emerald-400/15 text-emerald-300",
    meeting_scheduled: "bg-teal-400/15 text-teal-300", proposal_sent: "bg-amber-400/15 text-amber-300", negotiation: "bg-orange-400/15 text-orange-300",
    converted: "bg-emerald-500/20 text-emerald-300", not_interested: "bg-rose-400/10 text-rose-300",
  };
  return <span className={clsx("inline-flex rounded-full px-2.5 py-0.5 text-xs font-medium", tone[status] ?? tone.new_lead)}>{statusLabel(status)}</span>;
}

export function Verification({ v, compact }: { v: string; compact?: boolean }) {
  const ok = v !== "unverified";
  return (
    <span className={clsx("inline-flex items-center gap-1 text-xs", ok ? "text-emerald-300" : "text-slate-400")} title={VERIFICATION_LABEL[v]}>
      {ok ? <ShieldCheck className="h-3.5 w-3.5" /> : <ShieldQuestion className="h-3.5 w-3.5" />}
      {!compact && VERIFICATION_LABEL[v]}
    </span>
  );
}

export function Drawer({ open, onClose, title, children, width = "max-w-md" }: { open: boolean; onClose: () => void; title?: React.ReactNode; children: React.ReactNode; width?: string }) {
  useEffect(() => {
    if (!open) return;
    const h = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
  }, [open, onClose]);
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex justify-end" role="dialog" aria-modal="true">
      <div className="absolute inset-0 bg-navy-950/70 backdrop-blur-sm" onClick={onClose} />
      <div className={clsx("relative flex h-full w-full animate-fadeUp flex-col border-l border-white/10 bg-navy-900 shadow-2xl", width)}>
        <div className="flex items-center justify-between border-b border-white/[0.07] px-5 py-4">
          <div className="min-w-0 flex-1 text-base font-semibold text-white">{title}</div>
          <button onClick={onClose} className="rounded-lg p-1.5 text-slate-400 hover:bg-white/10 hover:text-white" aria-label="Close">
            <X className="h-5 w-5" />
          </button>
        </div>
        <div className="flex-1 overflow-y-auto">{children}</div>
      </div>
    </div>
  );
}

export function PageHeader({ title, sub, actions }: { title: string; sub?: string; actions?: React.ReactNode }) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-white md:text-[28px]">{title}</h1>
        {sub && <p className="mt-1 text-sm text-slate-400">{sub}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}

export function Toast({ msg, tone = "ok", onDone }: { msg: string; tone?: "ok" | "err"; onDone: () => void }) {
  useEffect(() => {
    const t = setTimeout(onDone, 4200);
    return () => clearTimeout(t);
  }, [msg, onDone]);
  return (
    <div className={clsx("fixed bottom-20 left-1/2 z-[60] -translate-x-1/2 animate-fadeUp rounded-xl border px-4 py-2.5 text-sm shadow-2xl md:bottom-6", tone === "ok" ? "border-emerald-400/30 bg-emerald-950/90 text-emerald-200" : "border-rose-400/30 bg-rose-950/90 text-rose-200")}>
      {msg}
    </div>
  );
}
