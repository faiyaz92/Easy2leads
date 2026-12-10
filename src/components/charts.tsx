"use client";
import { useId, useState } from "react";

export function Sparkline({ data, color = "#4d94ff", height = 36 }: { data: number[]; color?: string; height?: number }) {
  const id = useId();
  const w = 120;
  const max = Math.max(1, ...data);
  const pts = data.map((v, i) => [(i / Math.max(1, data.length - 1)) * w, height - 3 - (v / max) * (height - 8)]);
  const line = pts.map((p, i) => `${i ? "L" : "M"}${p[0].toFixed(1)},${p[1].toFixed(1)}`).join(" ");
  return (
    <svg viewBox={`0 0 ${w} ${height}`} className="w-full" style={{ height }} preserveAspectRatio="none" aria-hidden>
      <defs>
        <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={color} stopOpacity=".35" />
          <stop offset="1" stopColor={color} stopOpacity="0" />
        </linearGradient>
      </defs>
      <path d={`${line} L${w},${height} L0,${height} Z`} fill={`url(#${id})`} />
      <path d={line} fill="none" stroke={color} strokeWidth="1.8" strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
    </svg>
  );
}

export function AreaChart({ series, labels, height = 220 }: { series: { name: string; color: string; data: number[] }[]; labels: string[]; height?: number }) {
  const id = useId();
  const [hover, setHover] = useState<number | null>(null);
  const W = 640, H = height, pl = 30, pr = 10, pt = 12, pb = 24;
  const max = Math.max(4, ...series.flatMap((s) => s.data));
  const niceMax = Math.ceil(max / 4) * 4;
  const x = (i: number) => pl + (i / Math.max(1, labels.length - 1)) * (W - pl - pr);
  const y = (v: number) => pt + (1 - v / niceMax) * (H - pt - pb);
  const path = (d: number[]) => d.map((v, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(v).toFixed(1)}`).join(" ");
  const ticks = [0, 1, 2, 3, 4].map((i) => (niceMax / 4) * i);
  return (
    <div className="relative">
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full" role="img" aria-label="Lead generation over time"
        onMouseLeave={() => setHover(null)}
        onMouseMove={(e) => {
          const r = (e.currentTarget as SVGSVGElement).getBoundingClientRect();
          const px = ((e.clientX - r.left) / r.width) * W;
          setHover(Math.max(0, Math.min(labels.length - 1, Math.round(((px - pl) / (W - pl - pr)) * (labels.length - 1)))));
        }}>
        <defs>
          {series.map((s, i) => (
            <linearGradient key={i} id={`${id}${i}`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor={s.color} stopOpacity={i === 0 ? ".32" : ".18"} />
              <stop offset="1" stopColor={s.color} stopOpacity="0" />
            </linearGradient>
          ))}
        </defs>
        {ticks.map((t) => (
          <g key={t}>
            <line x1={pl} x2={W - pr} y1={y(t)} y2={y(t)} stroke="rgba(255,255,255,.06)" />
            <text x={pl - 6} y={y(t) + 3} textAnchor="end" fontSize="10" fill="#64748b">{Math.round(t)}</text>
          </g>
        ))}
        {series.map((s, i) => (
          <g key={s.name}>
            <path d={`${path(s.data)} L${x(s.data.length - 1)},${y(0)} L${x(0)},${y(0)} Z`} fill={`url(#${id}${i})`} />
            <path d={path(s.data)} fill="none" stroke={s.color} strokeWidth="2" strokeLinejoin="round" />
          </g>
        ))}
        {[0, 7, 14, 21, labels.length - 1].map((i) => (
          <text key={i} x={x(i)} y={H - 6} textAnchor="middle" fontSize="10" fill="#64748b">{labels[i]?.slice(5)}</text>
        ))}
        {hover !== null && (
          <g>
            <line x1={x(hover)} x2={x(hover)} y1={pt} y2={H - pb} stroke="rgba(127,180,255,.4)" strokeDasharray="3 3" />
            {series.map((s) => <circle key={s.name} cx={x(hover)} cy={y(s.data[hover])} r="4" fill={s.color} stroke="#081226" strokeWidth="2" />)}
          </g>
        )}
      </svg>
      {hover !== null && (
        <div className="pointer-events-none absolute top-2 rounded-lg border border-white/10 bg-navy-900/95 px-3 py-2 text-xs shadow-xl" style={{ left: `${Math.min(78, Math.max(2, (x(hover) / W) * 100 - 8))}%` }}>
          <div className="mb-1 font-medium text-slate-300">{labels[hover]}</div>
          {series.map((s) => (
            <div key={s.name} className="flex items-center gap-2 text-slate-400">
              <span className="h-2 w-2 rounded-full" style={{ background: s.color }} />
              {s.name}: <b className="text-white">{s.data[hover]}</b>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export function Donut({ parts, size = 150 }: { parts: { label: string; value: number; color: string }[]; size?: number }) {
  const total = parts.reduce((s, p) => s + p.value, 0);
  const r = size / 2 - 12;
  const c = 2 * Math.PI * r;
  let acc = 0;
  return (
    <div className="flex flex-wrap items-center gap-5">
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} role="img" aria-label="Lead score distribution" className="shrink-0">
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="rgba(255,255,255,.06)" strokeWidth="18" />
        {total > 0 &&
          parts.map((p) => {
            const len = (p.value / total) * c;
            const el = <circle key={p.label} cx={size / 2} cy={size / 2} r={r} fill="none" stroke={p.color} strokeWidth="18" strokeDasharray={`${Math.max(0, len - 2)} ${c}`} strokeDashoffset={-acc} transform={`rotate(-90 ${size / 2} ${size / 2})`} />;
            acc += len;
            return el;
          })}
        <text x="50%" y="48%" textAnchor="middle" fontSize="24" fontWeight="700" fill="#fff">{total}</text>
        <text x="50%" y="62%" textAnchor="middle" fontSize="10" fill="#94a3b8">leads</text>
      </svg>
      <ul className="space-y-1.5 text-sm">
        {parts.map((p) => (
          <li key={p.label} className="flex items-center gap-2 text-slate-300">
            <span className="h-2.5 w-2.5 rounded-sm" style={{ background: p.color }} />
            <span className="w-28 truncate">{p.label}</span>
            <b className="tabular-nums text-white">{p.value}</b>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function Funnel({ steps }: { steps: { label: string; n: number }[] }) {
  const max = Math.max(1, steps[0]?.n ?? 1);
  return (
    <div className="space-y-2">
      {steps.map((s, i) => {
        const pct = Math.max(6, (s.n / max) * 100);
        const prev = steps[i - 1]?.n;
        return (
          <div key={s.label} className="flex items-center gap-3">
            <div className="w-32 shrink-0 text-xs text-slate-400">{s.label}</div>
            <div className="relative h-7 flex-1 overflow-hidden rounded-lg bg-white/[0.04]">
              <div className="h-full rounded-lg bg-gradient-to-r from-electric-600 to-electric-400 transition-all duration-700" style={{ width: `${pct}%`, opacity: 1 - i * 0.07 }} />
              <span className="absolute inset-y-0 left-2.5 flex items-center text-xs font-semibold text-white tabular-nums">{s.n}</span>
            </div>
            <div className="w-12 text-right text-xs tabular-nums text-slate-500">{prev ? `${Math.round((s.n / Math.max(1, prev)) * 100)}%` : ""}</div>
          </div>
        );
      })}
    </div>
  );
}

export function HBars({ items, color = "#4d94ff" }: { items: { label: string; value: number }[]; color?: string }) {
  const max = Math.max(1, ...items.map((i) => i.value));
  return (
    <ul className="space-y-2.5">
      {items.map((i) => (
        <li key={i.label}>
          <div className="mb-1 flex justify-between text-xs">
            <span className="truncate text-slate-300">{i.label}</span>
            <b className="tabular-nums text-white">{i.value}</b>
          </div>
          <div className="h-1.5 rounded-full bg-white/[0.06]">
            <div className="h-full rounded-full transition-all duration-700" style={{ width: `${(i.value / max) * 100}%`, background: color }} />
          </div>
        </li>
      ))}
    </ul>
  );
}
