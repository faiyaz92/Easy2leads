// The 17-agent workforce. Pure data – safe for server and client.

export type AgentKey =
  | "lead_finder" | "linkedin_research" | "company_research" | "website_analyzer"
  | "requirement_detection" | "contact_research" | "lead_qualification" | "competitor_research"
  | "decision_maker" | "email_generation" | "linkedin_outreach" | "followup"
  | "proposal_generator" | "meeting_coordination" | "crm_management" | "sales_analytics" | "ai_manager";

export interface AgentDef {
  key: AgentKey;
  no: number;
  name: string;          // friendly desk name
  title: string;         // official agent title
  zone: "Discovery" | "Intelligence" | "Outreach" | "Operations" | "Command";
  mission: string;
  responsibilities: string[];
  color: string;
  /** position on the 5×5 office ring (manager = centre) */
  grid: [number, number];
}

const RING: [number, number][] = [
  [0, 0], [1, 0], [2, 0], [3, 0], [4, 0],
  [4, 1], [4, 2], [4, 3], [4, 4],
  [3, 4], [2, 4], [1, 4], [0, 4],
  [0, 3], [0, 2], [0, 1],
];

const base: Omit<AgentDef, "grid">[] = [
  { key: "lead_finder", no: 1, name: "Scout", title: "Lead Finder Agent", zone: "Discovery", color: "#2b7bff",
    mission: "Finds potential IT clients from permitted public sources.",
    responsibilities: ["Query job boards and licensed data APIs", "Filter by country, city, remote and tech", "De-duplicate companies before research"] },
  { key: "linkedin_research", no: 2, name: "Link", title: "LinkedIn Research Agent", zone: "Discovery", color: "#4d94ff",
    mission: "Locates company LinkedIn pages and relevant prospect profiles through allowed routes.",
    responsibilities: ["Reads LinkedIn company URLs published on company sites", "Prepares people-search links for human use", "Never scrapes LinkedIn"] },
  { key: "company_research", no: 3, name: "Atlas", title: "Company Research Agent", zone: "Discovery", color: "#2de2e6",
    mission: "Builds a factual company profile from collected evidence.",
    responsibilities: ["Summarises what the company does", "Estimates industry and size from evidence", "Flags unknowns instead of guessing"] },
  { key: "website_analyzer", no: 4, name: "Pixel", title: "Website Analyzer Agent", zone: "Discovery", color: "#7fb4ff",
    mission: "Reads company websites (robots.txt-aware) and audits them.",
    responsibilities: ["Verifies the official website", "Detects tech stack and outdated signals", "Extracts public contact pages"] },
  { key: "requirement_detection", no: 5, name: "Radar", title: "Requirement Detection Agent", zone: "Intelligence", color: "#a78bfa",
    mission: "Turns hiring and website signals into concrete software opportunities.",
    responsibilities: ["Maps job posts to the 14 service categories", "Extracts technologies and project types", "Keeps the evidence for every claim"] },
  { key: "contact_research", no: 6, name: "Echo", title: "Contact Research Agent", zone: "Intelligence", color: "#34d399",
    mission: "Finds publicly listed business contact details only.",
    responsibilities: ["Reads mailto links on official pages", "Optional licensed enrichment (Hunter)", "Records where every address was found"] },
  { key: "lead_qualification", no: 7, name: "Qualy", title: "Lead Qualification Agent", zone: "Intelligence", color: "#fbbf24",
    mission: "Scores every lead from 0 to 100 with a transparent breakdown.",
    responsibilities: ["Weights real development demand", "Rewards verified website and contact", "Explains each score"] },
  { key: "competitor_research", no: 8, name: "Rival", title: "Competitor Research Agent", zone: "Intelligence", color: "#fb7185",
    mission: "Maps competitors and market opportunities for a lead.",
    responsibilities: ["Identifies likely competitors by category", "Finds differentiators to reference", "Flags market gaps"] },
  { key: "decision_maker", no: 9, name: "Dex", title: "Decision Maker Agent", zone: "Intelligence", color: "#f97316",
    mission: "Identifies who should hear about the project.",
    responsibilities: ["Suggests target roles by company size", "Reads team pages for named people", "Provides people-search links for humans"] },
  { key: "email_generation", no: 10, name: "Mailo", title: "Email Generation Agent", zone: "Outreach", color: "#38bdf8",
    mission: "Writes personalised business emails grounded in real evidence.",
    responsibilities: ["Uses only verified facts", "Adds opt-out and sender identity", "Every draft needs human approval"] },
  { key: "linkedin_outreach", no: 11, name: "Linky", title: "LinkedIn Outreach Agent", zone: "Outreach", color: "#60a5fa",
    mission: "Prepares LinkedIn connection notes and follow-ups.",
    responsibilities: ["Keeps notes under platform limits", "Human sends manually", "Respects platform rules"] },
  { key: "followup", no: 12, name: "Chase", title: "Follow-up Agent", zone: "Outreach", color: "#c084fc",
    mission: "Schedules and drafts follow-ups so nothing is forgotten.",
    responsibilities: ["Creates reminders", "Drafts polite follow-ups", "Stops when a lead opts out"] },
  { key: "proposal_generator", no: 13, name: "Scribe", title: "Proposal Generator Agent", zone: "Outreach", color: "#22d3ee",
    mission: "Drafts professional project proposals.",
    responsibilities: ["Scope, approach and timeline estimates", "Clearly marks assumptions", "Pricing left for human review"] },
  { key: "meeting_coordination", no: 14, name: "Cal", title: "Meeting Coordination Agent", zone: "Outreach", color: "#4ade80",
    mission: "Drafts meeting requests with your availability.",
    responsibilities: ["Proposes time windows", "Adds agenda", "Updates pipeline when booked"] },
  { key: "crm_management", no: 15, name: "Archie", title: "CRM Management Agent", zone: "Operations", color: "#94a3b8",
    mission: "Keeps every lead and client record clean.",
    responsibilities: ["Prevents duplicates", "Maintains status and history", "Retains source information"] },
  { key: "sales_analytics", no: 16, name: "Metric", title: "Sales Analytics Agent", zone: "Operations", color: "#e879f9",
    mission: "Measures conversion and sales performance.",
    responsibilities: ["Funnel and source analytics", "Daily lead trend", "Surface what converts"] },
  { key: "ai_manager", no: 17, name: "Nexus", title: "AI Manager Agent", zone: "Command", color: "#ffffff",
    mission: "Coordinates every agent and distributes tasks.",
    responsibilities: ["Plans each discovery run", "Delegates and collects results", "Reports the run summary"] },
];

export const AGENTS: AgentDef[] = base.map((a, i) => ({
  ...a,
  grid: a.key === "ai_manager" ? [2, 2] : RING[i],
}));

export const AGENT_BY_KEY = Object.fromEntries(AGENTS.map((a) => [a.key, a])) as Record<AgentKey, AgentDef>;
