import * as cheerio from "cheerio";
import { allowedByRobots, fetchJson, fetchText } from "@/lib/http";
import { detectTech, stripHtml } from "./requirements";

const BLOCKED_HOSTS = [
  "linkedin.com", "facebook.com", "twitter.com", "x.com", "instagram.com", "youtube.com", "github.com", "medium.com",
  "greenhouse.io", "lever.co", "workable.com", "ashbyhq.com", "smartrecruiters.com", "recruitee.com", "personio.de", "personio.com",
  "jobs.ashbyhq.com", "bamboohr.com", "breezy.hr", "teamtailor.com", "join.com", "indeed.com", "glassdoor.com", "google.com",
  "apple.com", "play.google.com", "arbeitnow.com", "remotive.com", "adzuna.com", "wikipedia.org", "bit.ly", "goo.gl", "t.co",
  "notion.site", "notion.so", "forms.gle", "typeform.com", "calendly.com", "angel.co", "wellfound.com", "crunchbase.com",
];

export const rootDomain = (host: string) => host.replace(/^www\./, "").toLowerCase();

export function normaliseWebsite(raw: string): string | null {
  try {
    const u = new URL(/^https?:\/\//i.test(raw) ? raw : `https://${raw}`);
    if (!u.hostname.includes(".")) return null;
    return `${u.protocol}//${u.hostname}`;
  } catch {
    return null;
  }
}

function isBlocked(host: string) {
  const h = rootDomain(host);
  return BLOCKED_HOSTS.some((b) => h === b || h.endsWith(`.${b}`));
}

/** URLs mentioned inside a job description that could be the company's own site. */
export function candidateUrlsFromHtml(html: string): string[] {
  const set = new Set<string>();
  const $ = cheerio.load(html || "");
  $("a[href]").each((_, a) => {
    const href = $(a).attr("href") || "";
    const site = normaliseWebsite(href);
    if (site && /^https?:/i.test(href) && !isBlocked(new URL(site).hostname)) set.add(site);
  });
  const plain = stripHtml(html || "");
  for (const m of plain.matchAll(/\b((?:https?:\/\/)?(?:www\.)?[a-z0-9-]+\.(?:com|io|co|de|org|net|ai|app|dev|tech|eu|uk|in|nl|fr|es|it|ch|at|ca|au)(?:\.[a-z]{2})?)\b/gi)) {
    const site = normaliseWebsite(m[1]);
    if (site && !isBlocked(new URL(site).hostname)) set.add(site);
  }
  return [...set].slice(0, 5);
}

/** Optional: official website discovery through Brave Search API. */
export async function searchOfficialSite(company: string): Promise<string[]> {
  const key = process.env.BRAVE_API_KEY;
  if (!key) return [];
  try {
    const data = await fetchJson<{ web?: { results?: { url: string }[] } }>(
      `https://api.search.brave.com/res/v1/web/search?q=${encodeURIComponent(`${company} official website`)}&count=5`,
      { headers: { "x-subscription-token": key, accept: "application/json" } },
    );
    const urls: string[] = [];
    for (const r of data.web?.results ?? []) {
      const site = normaliseWebsite(r.url);
      if (site && !isBlocked(new URL(site).hostname)) urls.push(site);
    }
    return [...new Set(urls)].slice(0, 3);
  } catch {
    return [];
  }
}

const STOP = new Set(["gmbh", "ltd", "llc", "inc", "ag", "limited", "corp", "co", "company", "group", "the", "and", "kg", "ug", "sa", "bv", "pvt", "private", "technologies", "technology", "solutions"]);

export function nameTokens(company: string): string[] {
  return company.toLowerCase().replace(/[^a-z0-9äöüß ]/g, " ").split(/\s+/).filter((t) => t.length > 2 && !STOP.has(t));
}

/** A site is "verified" when its own title / site-name / headings carry the company name. */
export function nameMatchesSite(company: string, host: string, title: string, siteName: string, h1: string): boolean {
  const tokens = nameTokens(company);
  if (!tokens.length) return false;
  const hay = `${title} ${siteName} ${h1}`.toLowerCase();
  const hostCompact = rootDomain(host).replace(/[^a-z0-9]/g, "");
  const joined = tokens.join("");
  const inHay = tokens.every((t) => hay.includes(t));
  const inHost = hostCompact.includes(joined) || tokens.some((t) => t.length > 4 && hostCompact.startsWith(t));
  return inHay || (inHost && tokens.some((t) => hay.includes(t)));
}

export interface SiteAnalysis {
  url: string;
  host: string;
  verified: boolean;
  title: string;
  description: string;
  text: string;                       // trimmed visible text (homepage + about)
  emails: { email: string; source: string }[];
  linkedin: string | null;
  tech: string[];
  opportunities: string[];            // human-readable improvement signals
  pages: string[];
  fetchedAt: string;
}

const EMAIL_RE = /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g;
const PREFERRED = ["sales", "hello", "contact", "info", "business", "partnership", "hi", "team", "office", "projects", "enquiries", "inquiries"];
const JUNK_LOCAL = /^(noreply|no-reply|donotreply|abuse|postmaster|webmaster|privacy|dpo|gdpr|legal|unsubscribe|press|jobs|careers|hr|recruiting|support|billing|security)$/i;

function sameOrg(emailDomain: string, host: string) {
  const a = rootDomain(emailDomain);
  const b = rootDomain(host);
  return a === b || a.endsWith(`.${b}`) || b.endsWith(`.${a}`);
}

export function extractEmails(html: string, pageUrl: string, host: string) {
  const found = new Map<string, string>();
  const $ = cheerio.load(html);
  $("a[href^='mailto:']").each((_, a) => {
    const raw = ($(a).attr("href") || "").replace(/^mailto:/i, "").split("?")[0];
    for (const e of raw.split(",")) add(e.trim());
  });
  const text = $("body").text();
  for (const m of text.matchAll(EMAIL_RE)) add(m[0]);
  function add(e: string) {
    const email = e.toLowerCase();
    if (!/^[^@\s]+@[^@\s]+\.[a-z]{2,}$/.test(email)) return;
    if (/\.(png|jpg|jpeg|gif|svg|webp)$/.test(email)) return;
    const [local, domain] = email.split("@");
    if (JUNK_LOCAL.test(local)) return;
    if (!sameOrg(domain, host)) return;
    if (!found.has(email)) found.set(email, pageUrl);
  }
  return [...found.entries()].map(([email, source]) => ({ email, source }));
}

export function pickBestEmail<T extends { email: string }>(list: T[]): T | null {
  if (!list.length) return null;
  const rank = (e: string) => {
    const l = e.split("@")[0].toLowerCase();
    const i = PREFERRED.indexOf(l);
    return i === -1 ? 50 : i;
  };
  return [...list].sort((a, b) => rank(a.email) - rank(b.email))[0];
}

export function auditSignals(html: string, url: string, $: cheerio.CheerioAPI): string[] {
  const out: string[] = [];
  if (url.startsWith("http://")) out.push("Site is served without HTTPS");
  if (!$("meta[name='viewport']").length) out.push("No mobile viewport tag – likely not mobile-friendly");
  const years = [...($("body").text().matchAll(/(?:©|&copy;|copyright)\s*(?:\d{4}\s*[-–]\s*)?(20\d{2}|19\d{2})/gi))].map((m) => Number(m[1]));
  const latest = years.length ? Math.max(...years) : 0;
  if (latest && latest <= new Date().getFullYear() - 3) out.push(`Footer copyright still shows ${latest} – site may be outdated`);
  const gen = ($("meta[name='generator']").attr("content") || "").toLowerCase();
  if (/wordpress|joomla|drupal|wix|squarespace|weebly/.test(gen)) out.push(`Built on a template CMS (${gen.split(" ")[0]}) – custom development opportunity`);
  if (/jquery[-.]?(1\.|2\.)/i.test(html)) out.push("Uses legacy jQuery 1.x/2.x");
  if (!$("link[rel='icon'], link[rel='shortcut icon']").length) out.push("No favicon / minimal branding");
  return out;
}

function pickLinks($: cheerio.CheerioAPI, base: string, host: string): string[] {
  const picks: string[] = [];
  $("a[href]").each((_, a) => {
    const href = $(a).attr("href") || "";
    const label = ($(a).text() + " " + href).toLowerCase();
    if (!/(contact|kontakt|about|team|company|impressum|über|ueber|imprint)/.test(label)) return;
    try {
      const u = new URL(href, base);
      if (rootDomain(u.hostname) !== rootDomain(host)) return;
      u.hash = "";
      const s = u.toString();
      if (!picks.includes(s)) picks.push(s);
    } catch { /* ignore */ }
  });
  return picks.slice(0, 3);
}

/**
 * Fetches homepage + up to 3 contact/about pages (robots.txt respected) and extracts public facts.
 * Returns null if the site cannot be fetched or robots.txt forbids it.
 */
export async function analyzeSite(site: string, companyName?: string): Promise<SiteAnalysis | null> {
  const home = normaliseWebsite(site);
  if (!home) return null;
  if (!(await allowedByRobots(home + "/"))) return null;
  let res;
  try {
    res = await fetchText(home + "/");
  } catch {
    return null;
  }
  if (res.status >= 400 || !/html|text/i.test(res.contentType || "text/html")) return null;
  const host = new URL(res.url).hostname;
  const $ = cheerio.load(res.text);
  const title = $("title").first().text().trim();
  const siteName = $("meta[property='og:site_name']").attr("content")?.trim() || "";
  const description = ($("meta[name='description']").attr("content") || $("meta[property='og:description']").attr("content") || "").trim();
  const h1 = $("h1").first().text().trim();
  const verified = companyName ? nameMatchesSite(companyName, host, title, siteName, h1) : true;

  const emails = extractEmails(res.text, res.url, host);
  let linkedin: string | null = null;
  const findLinkedin = ($$: cheerio.CheerioAPI) => {
    $$("a[href*='linkedin.com/company']").each((_, a) => {
      const href = $$(a).attr("href") || "";
      const m = href.match(/https?:\/\/([a-z]{2,3}\.)?linkedin\.com\/company\/[A-Za-z0-9%_.-]+/i);
      if (m && !linkedin) linkedin = m[0].replace(/^http:/, "https:");
    });
  };
  findLinkedin($);

  const pages = [res.url];
  let text = stripHtml(res.text).slice(0, 4000);
  if (verified) {
    for (const link of pickLinks($, res.url, host)) {
      if (!(await allowedByRobots(link))) continue;
      try {
        const r = await fetchText(link, { timeoutMs: 9000, maxBytes: 800_000 });
        if (r.status >= 400) continue;
        pages.push(r.url);
        const $$ = cheerio.load(r.text);
        for (const e of extractEmails(r.text, r.url, host)) if (!emails.find((x) => x.email === e.email)) emails.push(e);
        findLinkedin($$);
        if (/about|team|company|über|ueber/i.test(r.url)) text += "\n" + stripHtml(r.text).slice(0, 3000);
      } catch { /* skip page */ }
    }
  }

  const tech = detectTech(`${res.text.slice(0, 120000)}`);
  return {
    url: home,
    host,
    verified,
    title,
    description,
    text: text.slice(0, 7000),
    emails,
    linkedin,
    tech,
    opportunities: auditSignals(res.text, res.url, $),
    pages,
    fetchedAt: new Date().toISOString(),
  };
}

// ─── Optional licensed enrichment: Hunter.io domain search ────────────
export interface HunterContact {
  email: string;
  name: string | null;
  position: string | null;
  confidence: number;
  verified: boolean;
  source: string | null;
}

export async function hunterDomainSearch(domain: string): Promise<HunterContact[]> {
  const key = process.env.HUNTER_API_KEY;
  if (!key) return [];
  try {
    const d = await fetchJson<{ data?: { emails?: any[] } }>(
      `https://api.hunter.io/v2/domain-search?domain=${encodeURIComponent(domain)}&limit=6&api_key=${key}`,
    );
    return (d.data?.emails ?? []).map((e) => ({
      email: String(e.value).toLowerCase(),
      name: [e.first_name, e.last_name].filter(Boolean).join(" ") || null,
      position: e.position || null,
      confidence: Number(e.confidence ?? 0),
      verified: e.verification?.status === "valid",
      source: e.sources?.[0]?.uri || null,
    }));
  } catch {
    return [];
  }
}
