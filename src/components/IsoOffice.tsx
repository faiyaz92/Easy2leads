"use client";
import { useEffect, useMemo, useState } from "react";
import { AGENTS, AGENT_BY_KEY, type AgentDef, type AgentKey } from "@/lib/agents";

export type LiveStatus = "working" | "completed" | "idle";
export interface AgentLive {
  key: AgentKey;
  status: LiveStatus;
  currentTask: string | null;
}
export interface OfficeStats {
  leads: number;
  qualified: number;
  high: number;
  drafts: number;
}
export interface FeedItem {
  from_agent: AgentKey;
  to_agent: AgentKey;
  content: string;
}

// ── isometric projection ───────────────────────────────────
const TW = 140, TH = 70, CX = 450, CY = 384;
const K = TW / 120; // pixel-height scale for 3D props
type P = { x: number; y: number };
const iso = (gx: number, gy: number, z = 0): P => ({ x: CX + ((gx - gy) * TW) / 2, y: CY + ((gx + gy - 4) * TH) / 2 - z });
const pts = (...p: P[]) => p.map((q) => `${q.x.toFixed(1)},${q.y.toFixed(1)}`).join(" ");
const trunc = (s: string, n: number) => (s.length > n ? s.slice(0, n - 1) + "…" : s);

interface BoxProps { gx: number; gy: number; w: number; d: number; h: number; z?: number; top: string; left: string; right: string; stroke?: string }
function Box({ gx, gy, w, d, h, z = 0, top, left, right, stroke }: BoxProps) {
  const a = iso(gx - w / 2, gy - d / 2, z + h), b = iso(gx + w / 2, gy - d / 2, z + h), c = iso(gx + w / 2, gy + d / 2, z + h), e = iso(gx - w / 2, gy + d / 2, z + h);
  const c0 = iso(gx + w / 2, gy + d / 2, z), e0 = iso(gx - w / 2, gy + d / 2, z), b0 = iso(gx + w / 2, gy - d / 2, z);
  return (
    <g stroke={stroke} strokeWidth={stroke ? 0.8 : 0} strokeLinejoin="round">
      <polygon points={pts(e, c, c0, e0)} fill={left} />
      <polygon points={pts(c, b, b0, c0)} fill={right} />
      <polygon points={pts(a, b, c, e)} fill={top} />
    </g>
  );
}

function Robot({ x, y, color, status, scale = 1, boss = false }: { x: number; y: number; color: string; status: LiveStatus; scale?: number; boss?: boolean }) {
  const working = status === "working";
  const sc = status === "working" ? "#4d94ff" : status === "completed" ? "#34d399" : "#64748b";
  return (
    <g transform={`translate(${x.toFixed(1)},${y.toFixed(1)}) scale(${scale})`}>
      <ellipse cx="0" cy="2" rx="14" ry="5" fill="#000" opacity=".4" />
      <g className={working ? "bob" : undefined} style={{ animationDuration: working ? "1.6s" : undefined }}>
        {/* body */}
        <rect x="-9.5" y="-27" width="19" height="21" rx="7" fill="#e9f0ff" />
        <rect x="-9.5" y="-15" width="19" height="6" fill={color} opacity=".85" />
        <circle cx="0" cy="-12" r="1.7" fill="#fff" />
        {/* arms */}
        <g className={working ? "type-a" : undefined}><rect x="-17" y="-22" width="9" height="4.5" rx="2.2" fill="#c9d8f5" transform="rotate(25 -17 -22)" /></g>
        <g className={working ? "type-b" : undefined}><rect x="8" y="-22" width="9" height="4.5" rx="2.2" fill="#c9d8f5" transform="rotate(-25 17 -22)" /></g>
        {/* head */}
        <rect x="-11.5" y="-48" width="23" height="19" rx="7.5" fill="#f6f9ff" />
        <rect x="-8.5" y="-44" width="17" height="10" rx="4.5" fill="#0a1226" />
        <circle className="eye" cx="-3.6" cy="-39" r="1.9" fill={color} />
        <circle className="eye" cx="3.6" cy="-39" r="1.9" fill={color} />
        <rect x="-13.5" y="-42" width="2.6" height="7" rx="1.3" fill="#9db6e8" />
        <rect x="10.9" y="-42" width="2.6" height="7" rx="1.3" fill="#9db6e8" />
        {boss && <path d="M-9 -49 L-5 -56 L0 -50 L5 -56 L9 -49 Z" fill="#fbbf24" stroke="#f59e0b" strokeWidth=".6" />}
        {/* antenna + status light */}
        {!boss && <line x1="0" y1="-48" x2="0" y2="-54" stroke="#9db6e8" strokeWidth="1.4" />}
        {!boss && (
          <g>
            {status !== "idle" && (
              <circle cx="0" cy="-55.5" r="2.4" fill="none" stroke={sc} strokeWidth="1">
                <animate attributeName="r" values="2.4;9" dur="1.6s" repeatCount="indefinite" />
                <animate attributeName="opacity" values=".8;0" dur="1.6s" repeatCount="indefinite" />
              </circle>
            )}
            <circle cx="0" cy="-55.5" r="2.6" fill={sc} />
          </g>
        )}
      </g>
      {status === "idle" && (
        <text x="13" y="-50" fontSize="8" fill="#7fb4ff" opacity=".8" fontWeight="700">
          z<tspan fontSize="6">z</tspan>
        </text>
      )}
    </g>
  );
}

function Bubble({ x, y, text, color }: { x: number; y: number; text: string; color: string }) {
  const t = trunc(text, 30);
  const w = Math.max(60, t.length * 5.3 + 18);
  return (
    <g transform={`translate(${x.toFixed(1)},${(y - 78).toFixed(1)})`} pointerEvents="none">
      <rect x={-w / 2} y="-13" width={w} height="20" rx="10" fill="#0b1730" stroke={color} strokeOpacity=".7" />
      <path d="M-4 7 L0 12 L4 7 Z" fill="#0b1730" stroke={color} strokeOpacity=".7" strokeWidth=".8" />
      <rect x={-w / 2 + 1} y="6" width="2" height="0" />
      <text x="0" y="1" textAnchor="middle" fontSize="9.2" fill="#dbe7ff" fontFamily="ui-sans-serif,system-ui,sans-serif">{t}</text>
    </g>
  );
}

function Workstation({ a, live, selected, hovered, onSelect }: { a: AgentDef; live: AgentLive; selected: boolean; hovered: boolean; onSelect: (k: AgentKey) => void }) {
  const [gx, gy] = a.grid;
  const working = live.status === "working";
  const screen = working ? a.color : live.status === "completed" ? "#1f6f58" : "#101e3a";
  // monitor face geometry for animated screen lines
  const mw = 0.34, md = 0.06, mh = 24 * K, mz = 20 * K;
  const e0 = iso(gx - 0.05 - mw / 2, gy - 0.1 + md / 2, mz), c0 = iso(gx - 0.05 + mw / 2, gy - 0.1 + md / 2, mz);
  const face = (u: number, v: number): P => ({ x: e0.x + (c0.x - e0.x) * u, y: e0.y + (c0.y - e0.y) * u - v * mh });
  const base = iso(gx + 0.5, gy + 0.12, 0);
  const ring = selected || hovered;
  const c1 = iso(gx - 0.5, gy - 0.34, 0), c2 = iso(gx + 0.5, gy - 0.34, 0), c3 = iso(gx + 0.5, gy + 0.34, 0), c4 = iso(gx - 0.5, gy + 0.34, 0);
  return (
    <g role="button" tabIndex={0} aria-label={`${a.title}, ${live.status}${live.currentTask ? `: ${live.currentTask}` : ""}`} style={{ cursor: "pointer" }}
      onClick={() => onSelect(a.key)} onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && (e.preventDefault(), onSelect(a.key))}
      data-agent={a.key}>
      {/* zone pad */}
      <polygon points={pts(c1, c2, c3, c4)} fill={ring ? a.color : "#16284d"} opacity={ring ? 0.22 : 0.35} stroke={ring ? a.color : "#2b7bff"} strokeOpacity={ring ? 0.9 : 0.22} strokeWidth={ring ? 1.4 : 0.8} />
      {/* desk */}
      <Box gx={gx} gy={gy} w={0.62} d={0.46} h={18 * K} top="#eaf0ff" left="#8aa0cb" right="#aebfe0" />
      <Box gx={gx} gy={gy - 0.12} w={0.5} d={0.05} h={4 * K} z={18 * K} top="#cfd9f0" left="#6f84b0" right="#8ea2c8" />
      {/* monitor */}
      <Box gx={gx - 0.05} gy={gy - 0.1} w={mw} d={md} h={mh} z={mz} top="#2a3b63" left={screen} right="#1a2a4c" stroke="#0a1226" />
      <g className={working ? "screen-live" : undefined} opacity={working ? 1 : 0.5}>
        {[0.78, 0.55, 0.32].map((v, i) => (
          <polygon key={i} points={pts(face(0.14, v), face(working ? 0.86 - i * 0.22 : 0.5 - i * 0.1, v), face(working ? 0.86 - i * 0.22 : 0.5 - i * 0.1, v - 0.08), face(0.14, v - 0.08))} fill={working ? "#fff" : "#2b7bff"} opacity={working ? 0.85 - i * 0.2 : 0.4} />
        ))}
      </g>
      {/* keyboard */}
      <Box gx={gx - 0.02} gy={gy + 0.08} w={0.26} d={0.1} h={1.8} z={18 * K} top="#243556" left="#162240" right="#1a2a4c" />
      {/* robot */}
      <Robot x={base.x} y={base.y - 12} color={a.color} status={live.status} scale={K} />
    </g>
  );
}

/** Name tags + task bubbles live in a top layer so desks and robots never cover them. */
function Overlay({ a, live, ring, showBubble }: { a: AgentDef; live: AgentLive; ring: boolean; showBubble: boolean }) {
  const [gx, gy] = a.grid;
  const base = iso(gx + 0.5, gy + 0.12, 0);
  const tag = iso(gx + 0.1, gy + 0.5, 0);
  return (
    <g pointerEvents="none">
      <g transform={`translate(${tag.x.toFixed(1)},${(tag.y + 7).toFixed(1)})`}>
        <rect x="-29" y="-8.5" width="58" height="16" rx="8" fill={ring ? a.color : "#0b1730"} fillOpacity={ring ? 0.35 : 0.9} stroke={a.color} strokeOpacity={ring ? 1 : 0.5} />
        <text x="0" y="3" textAnchor="middle" fontSize="9" fontWeight="700" fill="#e8f0ff" fontFamily="ui-sans-serif,system-ui,sans-serif">{String(a.no).padStart(2, "0")} {a.name}</text>
      </g>
      {showBubble && live.status === "working" && live.currentTask && <Bubble x={base.x} y={base.y - 12 + 8 * (K - 1)} text={live.currentTask} color={a.color} />}
    </g>
  );
}

export function IsoOffice({ live, stats, feed, selected, hovered, onSelect, onHover }: {
  live: AgentLive[];
  stats: OfficeStats;
  feed: FeedItem[];
  selected: AgentKey | null;
  hovered?: AgentKey | null;
  onSelect: (k: AgentKey) => void;
  onHover?: (k: AgentKey | null) => void;
}) {
  const byKey = useMemo(() => Object.fromEntries(live.map((l) => [l.key, l])) as Record<AgentKey, AgentLive>, [live]);
  const order = useMemo(() => AGENTS.filter((a) => a.key !== "ai_manager").sort((a, b) => a.grid[0] + a.grid[1] - (b.grid[0] + b.grid[1]) || a.grid[0] - b.grid[0]), []);
  const mgr = AGENT_BY_KEY.ai_manager;
  const mgrLive = byKey.ai_manager ?? { key: "ai_manager", status: "idle", currentTask: null };
  const centre = iso(2, 2, 0);
  const activeCount = live.filter((l) => l.status === "working").length;
  // Only a few task bubbles at a time (rotating) so the scene stays readable; hovered/selected always show.
  const [rot, setRot] = useState(0);
  useEffect(() => { const t = setInterval(() => setRot((x) => x + 1), 3500); return () => clearInterval(t); }, []);
  const workingKeys = order.filter((a) => byKey[a.key]?.status === "working").map((a) => a.key);
  const shown = new Set<AgentKey>();
  if (workingKeys.length) for (let j = 0; j < Math.min(3, workingKeys.length); j++) shown.add(workingKeys[(rot * 3 + j) % workingKeys.length]);
  if (selected) shown.add(selected);
  if (hovered) shown.add(hovered);

  // floor geometry
  const T = iso(-0.75, -0.75), R = iso(4.75, -0.75), B = iso(4.75, 4.75), L = iso(-0.75, 4.75);
  const slab = 20;
  const wallH = 160;
  const grid: React.ReactNode[] = [];
  for (let i = -0.75; i <= 4.76; i += 0.5) {
    const a = iso(i, -0.75), b = iso(i, 4.75), c = iso(-0.75, i), d = iso(4.75, i);
    grid.push(<line key={`a${i}`} x1={a.x} y1={a.y} x2={b.x} y2={b.y} />, <line key={`c${i}`} x1={c.x} y1={c.y} x2={d.x} y2={d.y} />);
  }

  return (
    <div className="office-stars relative overflow-hidden rounded-3xl border border-white/[0.07] bg-gradient-to-b from-navy-900 to-navy-950">
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(600px_300px_at_50%_55%,rgba(43,123,255,.16),transparent_70%)]" />
      <div className="absolute left-4 top-4 z-10 flex items-center gap-2 rounded-full border border-white/10 bg-navy-900/80 px-3 py-1.5 text-xs text-slate-300 backdrop-blur">
        <span className={`h-2 w-2 rounded-full ${activeCount ? "bg-electric-400 shadow-[0_0_10px_#4d94ff]" : "bg-slate-500"}`} />
        {activeCount ? `${activeCount} agent${activeCount > 1 ? "s" : ""} working` : "All agents idle"}
      </div>
      <svg viewBox="0 0 900 620" className="relative mx-auto block w-full" role="group" aria-label="Interactive virtual office with 17 AI agents">
        <defs>
          <linearGradient id="floor" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor="#14284f" /><stop offset="1" stopColor="#0c1936" />
          </linearGradient>
          <linearGradient id="wallL" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0" stopColor="#0b1730" /><stop offset="1" stopColor="#122347" />
          </linearGradient>
          <linearGradient id="wallR" x1="1" y1="0" x2="0" y2="0">
            <stop offset="0" stopColor="#0b1730" /><stop offset="1" stopColor="#0f1f40" />
          </linearGradient>
          <radialGradient id="podGlow"><stop offset="0" stopColor="#4d94ff" stopOpacity=".55" /><stop offset="1" stopColor="#4d94ff" stopOpacity="0" /></radialGradient>
          <filter id="blur6"><feGaussianBlur stdDeviation="6" /></filter>
        </defs>

        {/* walls */}
        <polygon points={pts(T, L, { x: L.x, y: L.y - wallH }, { x: T.x, y: T.y - wallH })} fill="url(#wallL)" stroke="#2b7bff" strokeOpacity=".35" />
        <polygon points={pts(T, R, { x: R.x, y: R.y - wallH }, { x: T.x, y: T.y - wallH })} fill="url(#wallR)" stroke="#2b7bff" strokeOpacity=".35" />
        <line x1={T.x} y1={T.y} x2={T.x} y2={T.y - wallH} stroke="#4d94ff" strokeOpacity=".6" strokeWidth="1.5" />

        {/* left wall: live pipeline */}
        <g transform={`matrix(1,-0.5,0,1,${L.x},${L.y - wallH})`}>
          <rect x="40" y="26" width="290" height="112" rx="8" fill="#08122a" stroke="#4d94ff" strokeOpacity=".55" />
          <text x="56" y="46" fontSize="9.5" fill="#7fb4ff" letterSpacing="1.6" fontWeight="700">EASY2LEADS · LIVE PIPELINE</text>
          {[["LEADS", stats.leads, "#fff"], ["QUALIFIED", stats.qualified, "#4d94ff"], ["HIGH POTENTIAL", stats.high, "#34d399"]].map(([l, v, c], i) => (
            <g key={String(l)} transform={`translate(${56 + i * 90},4)`}>
              <text x="0" y="82" fontSize="30" fontWeight="800" fill={String(c)} fontFamily="ui-sans-serif,system-ui,sans-serif">{v as number}</text>
              <text x="0" y="98" fontSize="7.6" fill="#8aa0cb" letterSpacing="1">{String(l)}</text>
            </g>
          ))}
          <rect x="56" y="120" width="258" height="3" rx="1.5" fill="#16284d" />
          <rect x="56" y="120" width={Math.min(258, stats.leads ? (stats.qualified / stats.leads) * 258 : 0)} height="3" rx="1.5" fill="#4d94ff" />
        </g>

        {/* right wall: agent feed */}
        <g transform={`matrix(1,0.5,0,1,${T.x},${T.y - wallH})`}>
          <rect x="40" y="26" width="290" height="112" rx="8" fill="#08122a" stroke="#2de2e6" strokeOpacity=".5" />
          <text x="56" y="46" fontSize="9.5" fill="#2de2e6" letterSpacing="1.6" fontWeight="700">AGENT → MANAGER FEED</text>
          {feed.length === 0 && <text x="56" y="80" fontSize="10" fill="#6c7fa8">Waiting for the first task…</text>}
          {feed.slice(0, 4).map((f, i) => (
            <g key={i} transform={`translate(56,${68 + i * 17})`}>
              <circle cx="3" cy="-3" r="2.4" fill={AGENT_BY_KEY[f.from_agent]?.color ?? "#4d94ff"} />
              <text x="11" y="0" fontSize="8.8" fill="#c8d7f5" fontFamily="ui-sans-serif,system-ui,sans-serif">
                <tspan fontWeight="700" fill="#fff">{AGENT_BY_KEY[f.from_agent]?.name ?? f.from_agent}</tspan> {trunc(f.content.replace(/\s+/g, " "), 30)}
              </text>
            </g>
          ))}
        </g>

        {/* floor slab */}
        <polygon points={pts(L, B, { x: B.x, y: B.y + slab }, { x: L.x, y: L.y + slab })} fill="#0a1530" />
        <polygon points={pts(B, R, { x: R.x, y: R.y + slab }, { x: B.x, y: B.y + slab })} fill="#081022" />
        <polygon points={pts(T, R, B, L)} fill="url(#floor)" stroke="#2b7bff" strokeOpacity=".6" strokeWidth="1.4" />
        <g stroke="#4d94ff" strokeOpacity=".13" strokeWidth="1">{grid}</g>
        <polyline points={pts(L, B, R)} fill="none" stroke="#4d94ff" strokeOpacity=".9" strokeWidth="2" style={{ filter: "drop-shadow(0 0 6px #2b7bff)" }} />

        {/* communication beams (agent ↔ manager) */}
        {order.map((a) => {
          const l = byKey[a.key];
          if (!l || l.status === "idle") return null;
          const s = iso(a.grid[0] + 0.5, a.grid[1] + 0.12);
          const d = `M${s.x.toFixed(1)},${s.y.toFixed(1)} L${centre.x},${centre.y}`;
          const col = l.status === "working" ? "#4d94ff" : "#34d399";
          return (
            <g key={a.key} pointerEvents="none">
              <path d={d} stroke={col} strokeOpacity=".5" strokeWidth="1.6" fill="none" className="beam" />
              <circle r="3.2" fill={col}>
                <animateMotion dur="2.2s" repeatCount="indefinite" path={l.status === "working" ? `M${centre.x},${centre.y} L${s.x.toFixed(1)},${s.y.toFixed(1)}` : `M${s.x.toFixed(1)},${s.y.toFixed(1)} L${centre.x},${centre.y}`} />
              </circle>
            </g>
          );
        })}

        {/* manager podium */}
        <g data-agent="ai_manager" role="button" tabIndex={0} aria-label={`${mgr.title}, ${mgrLive.status}`} style={{ cursor: "pointer" }}
          onClick={() => onSelect("ai_manager")} onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && (e.preventDefault(), onSelect("ai_manager"))}
          onMouseEnter={() => onHover?.("ai_manager")} onMouseLeave={() => onHover?.(null)}>
          <ellipse cx={centre.x} cy={centre.y + 6} rx="92" ry="46" fill="url(#podGlow)" />
          <ellipse cx={centre.x} cy={centre.y + 14} rx="58" ry="29" fill="#0a1226" />
          <ellipse cx={centre.x} cy={centre.y + 4} rx="58" ry="29" fill="#16284d" stroke={selected === "ai_manager" ? "#fff" : "#4d94ff"} strokeWidth="2" />
          <ellipse cx={centre.x} cy={centre.y + 4} rx="42" ry="21" fill="none" stroke="#2de2e6" strokeOpacity=".7" strokeDasharray="4 5" className="beam" />
          <Robot x={centre.x} y={centre.y + 2} color="#4d94ff" status={mgrLive.status} scale={1.5} boss />
          <ellipse cx={centre.x} cy={centre.y - 108} rx="38" ry="12" fill="none" stroke="#4d94ff" strokeOpacity=".6" strokeWidth="1.2">
            <animate attributeName="ry" values="11;7;11" dur="3s" repeatCount="indefinite" />
          </ellipse>
          <g transform={`translate(${centre.x},${centre.y + 38})`} pointerEvents="none">
            <rect x="-56" y="-8.5" width="112" height="17" rx="8.5" fill="#0b1730" stroke="#fff" strokeOpacity=".6" />
            <text x="0" y="3" textAnchor="middle" fontSize="9" fontWeight="800" fill="#fff" fontFamily="ui-sans-serif,system-ui,sans-serif">17 NEXUS · MANAGER</text>
          </g>
        </g>

        {/* workstations (painter's order) */}
        {order.map((a) => (
          <g key={a.key} onMouseEnter={() => onHover?.(a.key)} onMouseLeave={() => onHover?.(null)}>
            <Workstation a={a} live={byKey[a.key] ?? { key: a.key, status: "idle", currentTask: null }} selected={selected === a.key} hovered={hovered === a.key} onSelect={onSelect} />
          </g>
        ))}

        {/* top layer: name tags + task bubbles */}
        {mgrLive.status === "working" && mgrLive.currentTask && <Bubble x={centre.x} y={centre.y - 48} text={mgrLive.currentTask} color="#4d94ff" />}
        {order.map((a) => (
          <Overlay key={a.key} a={a} live={byKey[a.key] ?? { key: a.key, status: "idle", currentTask: null }} ring={selected === a.key || hovered === a.key} showBubble={shown.has(a.key)} />
        ))}
      </svg>
    </div>
  );
}
