import { fetchJson } from "@/lib/http";
import { stripHtml } from "../requirements";

export interface SearchParams {
  keywords: string[];          // technologies / project-type words
  country?: string;            // free text, e.g. "Germany"
  countryCode?: string;        // ISO-2 (used by Adzuna)
  city?: string;
  remoteOnly?: boolean;
  limit: number;
}

export interface Posting {
  source: "arbeitnow" | "remotive" | "adzuna";
  company: string;
  title: string;
  description: string;         // plain text
  descriptionHtml?: string;    // raw, to mine links
  url: string;
  location: string;
  remote: boolean;
  tags: string[];
  postedAt: Date | null;
  salary?: string | null;
}

export interface SourceAdapter {
  id: Posting["source"];
  label: string;
  enabled(): boolean;
  fetch(p: SearchParams): Promise<Posting[]>;
}

export const COUNTRY_CODES: Record<string, string> = {
  "united kingdom": "gb", uk: "gb", "united states": "us", usa: "us", us: "us", india: "in", germany: "de", france: "fr",
  netherlands: "nl", australia: "au", canada: "ca", austria: "at", belgium: "be", brazil: "br", italy: "it", mexico: "mx",
  poland: "pl", singapore: "sg", "south africa": "za", spain: "es", switzerland: "ch", "new zealand": "nz",
};

const ALIASES: string[][] = [
  ["united states", "usa", "us", "u.s.", "america"],
  ["united kingdom", "uk", "england", "great britain", "scotland", "wales"],
  ["germany", "deutschland"],
  ["netherlands", "holland", "nederland"],
  ["india", "bharat"],
  ["uae", "united arab emirates", "dubai"],
];
export function countryVariants(c: string): string[] {
  const l = c.trim().toLowerCase();
  return ALIASES.find((g) => g.includes(l)) ?? [l];
}
// Some boards list only a city; their home country fills the gap.
const HOME_COUNTRY: Partial<Record<Posting["source"], string>> = { arbeitnow: "germany" };

export function matchesLocation(posting: Posting, p: SearchParams): boolean {
  const loc = `${posting.location} ${HOME_COUNTRY[posting.source] ?? ""}`.toLowerCase();
  if (p.remoteOnly && !posting.remote) return false;
  if (p.city && !posting.location.toLowerCase().includes(p.city.toLowerCase())) return false;
  if (p.country && posting.source !== "adzuna") {
    // Adzuna is already country-scoped by the API; for the other boards match the location text.
    const variants = countryVariants(p.country);
    const worldwide = posting.remote && !p.city && /(worldwide|anywhere|global)/i.test(loc);
    const hit = variants.some((v) => (v.length <= 3 ? new RegExp(`(^|[^a-z])${v.replace(/\./g, "\\.")}([^a-z]|$)`).test(loc) : loc.includes(v)));
    if (!hit && !worldwide) return false;
  }
  return true;
}

export function matchesKeywords(posting: Posting, keywords: string[]): boolean {
  if (!keywords.length) return true;
  const hay = `${posting.title} ${posting.tags.join(" ")} ${posting.description.slice(0, 4000)}`.toLowerCase();
  return keywords.some((k) => hay.includes(k.toLowerCase()));
}

// ─── Arbeitnow (free public API, no key) ───────────────────────
const arbeitnow: SourceAdapter = {
  id: "arbeitnow",
  label: "Arbeitnow job board",
  enabled: () => process.env.SOURCE_ARBEITNOW !== "0",
  async fetch(p) {
    const out: Posting[] = [];
    for (let page = 1; page <= 3; page++) {
      const data = await fetchJson<{ data: any[] }>(`https://www.arbeitnow.com/api/job-board-api?page=${page}`);
      for (const j of data.data ?? []) {
        const html = String(j.description ?? "");
        out.push({
          source: "arbeitnow",
          company: String(j.company_name ?? "").trim(),
          title: String(j.title ?? ""),
          description: stripHtml(html),
          descriptionHtml: html,
          url: String(j.url ?? ""),
          location: String(j.location ?? ""),
          remote: !!j.remote,
          tags: [...(j.tags ?? []), ...(j.job_types ?? [])].map(String),
          postedAt: j.created_at ? new Date(Number(j.created_at) * 1000) : null,
        });
      }
    }
    return out.filter((x) => x.company);
  },
};

// ─── Remotive (free public API; attribution required, be gentle with calls) ──
const remotive: SourceAdapter = {
  id: "remotive",
  label: "Remotive remote jobs",
  enabled: () => process.env.SOURCE_REMOTIVE !== "0",
  async fetch(p) {
    const out: Posting[] = [];
    const terms = p.keywords.length ? p.keywords.slice(0, 3) : [""];
    for (const term of terms) {
      const url = `https://remotive.com/api/remote-jobs?category=software-dev&limit=100${term ? `&search=${encodeURIComponent(term)}` : ""}`;
      const data = await fetchJson<{ jobs: any[] }>(url);
      for (const j of data.jobs ?? []) {
        const html = String(j.description ?? "");
        out.push({
          source: "remotive",
          company: String(j.company_name ?? "").trim(),
          title: String(j.title ?? ""),
          description: stripHtml(html),
          descriptionHtml: html,
          url: String(j.url ?? ""),
          location: String(j.candidate_required_location ?? "Worldwide"),
          remote: true,
          tags: [...(j.tags ?? []), String(j.job_type ?? "")].filter(Boolean).map(String),
          postedAt: j.publication_date ? new Date(j.publication_date) : null,
          salary: j.salary || null,
        });
      }
    }
    return out.filter((x) => x.company);
  },
};

// ─── Adzuna (free API key; country + city search) ──────────────
const adzuna: SourceAdapter = {
  id: "adzuna",
  label: "Adzuna job search",
  enabled: () => !!(process.env.ADZUNA_APP_ID && process.env.ADZUNA_APP_KEY),
  async fetch(p) {
    const cc = p.countryCode;
    if (!cc) return [];
    const out: Posting[] = [];
    const what = encodeURIComponent((p.keywords.length ? p.keywords.join(" ") : "software developer").slice(0, 120));
    for (let page = 1; page <= 2; page++) {
      const url =
        `https://api.adzuna.com/v1/api/jobs/${cc}/search/${page}?app_id=${process.env.ADZUNA_APP_ID}&app_key=${process.env.ADZUNA_APP_KEY}` +
        `&results_per_page=50&what=${what}${p.city ? `&where=${encodeURIComponent(p.city)}` : ""}&content-type=application/json`;
      const data = await fetchJson<{ results: any[] }>(url);
      for (const j of data.results ?? []) {
        const html = String(j.description ?? "");
        out.push({
          source: "adzuna",
          company: String(j.company?.display_name ?? "").trim(),
          title: String(j.title ?? "").replace(/<[^>]+>/g, ""),
          description: stripHtml(html),
          url: String(j.redirect_url ?? ""),
          location: String(j.location?.display_name ?? ""),
          remote: /remote/i.test(`${j.title} ${j.description}`),
          tags: [String(j.category?.label ?? "")].filter(Boolean),
          postedAt: j.created ? new Date(j.created) : null,
          salary: j.salary_min ? `${Math.round(j.salary_min)}–${Math.round(j.salary_max ?? j.salary_min)}` : null,
        });
      }
    }
    return out.filter((x) => x.company);
  },
};

export const ADAPTERS: SourceAdapter[] = [arbeitnow, remotive, adzuna];

export function sourceStatus() {
  return ADAPTERS.map((a) => ({ id: a.id, label: a.label, enabled: a.enabled() }));
}
