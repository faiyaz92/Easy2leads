"use client";
import { useEffect, useState } from "react";
import { AGENTS, type AgentKey } from "@/lib/agents";
import { IsoOffice, type AgentLive, type FeedItem } from "./IsoOffice";

// Product preview only: cycles agents through states so visitors can see the office in motion.
const TASKS: Partial<Record<AgentKey, string>> = {
  lead_finder: "Searching job boards", linkedin_research: "Checking company pages", company_research: "Profiling a company", website_analyzer: "Auditing a website",
  requirement_detection: "Detecting dev needs", contact_research: "Finding public contacts", lead_qualification: "Scoring leads", competitor_research: "Mapping competitors",
  decision_maker: "Finding decision makers", email_generation: "Drafting an email", linkedin_outreach: "Writing a LinkedIn note", followup: "Scheduling follow-up",
  proposal_generator: "Drafting a proposal", meeting_coordination: "Proposing meeting slots", crm_management: "Updating the CRM", sales_analytics: "Analysing funnel", ai_manager: "Coordinating the run",
};

export function HeroOffice() {
  const [tick, setTick] = useState(0);
  const [sel, setSel] = useState<AgentKey | null>(null);
  useEffect(() => { const t = setInterval(() => setTick((x) => x + 1), 2200); return () => clearInterval(t); }, []);
  const live: AgentLive[] = AGENTS.map((a, i) => {
    const phase = (tick + i * 3) % 9;
    const status = phase < 4 ? "working" : phase < 5 ? "completed" : "idle";
    return { key: a.key, status, currentTask: status === "working" ? TASKS[a.key] ?? null : null };
  });
  const feed: FeedItem[] = AGENTS.filter((_, i) => (tick + i * 3) % 9 === 4).slice(0, 4).map((a) => ({ from_agent: a.key, to_agent: "ai_manager", content: `${TASKS[a.key]} – done` }));
  return (
    <div>
      <IsoOffice live={live} selected={sel} onSelect={(k) => setSel(k === sel ? null : k)} stats={{ leads: 128, qualified: 74, high: 21, drafts: 9 }} feed={feed} />
      <p className="mt-2 text-center text-[11px] text-slate-600">Interactive product preview with sample data</p>
    </div>
  );
}
