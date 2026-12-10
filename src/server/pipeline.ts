import { q, q1 } from "@/lib/db";
import { aiConfigured } from "@/lib/ai";
import { CATEGORIES, type Category } from "@/lib/constants";
import type { AgentKey } from "@/lib/agents";
import { ADAPTERS, COUNTRY_CODES, matchesKeywords, matchesLocation, type Posting, type SearchParams } from "./sources";
import { detectCategories, detectTech, looksLikeIntermediary, projectTypeFrom } from "./requirements";
import { analyzeSite, candidateUrlsFromHtml, hunterDomainSearch, normaliseWebsite, pickBestEmail, rootDomain, searchOfficialSite, type SiteAnalysis } from "./websites";
import { scoreLead } from "./scoring";
import { addEvent, getOrg, normName, QuotaError, quota, setStatus, upsertLead, type LeadInput } from "./leads";
import { companyResearch, deepResearch, qualificationAdjustment, type CompanyBrief } from "./research";
import { runTask, say, startTask, finishTask, type Ctx } from "./activity";

export interface DiscoveryParams {
  country?: string;
  city?: string;
  industry?: string;
  companySize?: string;
  technologies: string[];
  projectTypes: Category[];
  budgetRange?: string;
  jobRequirements?: string;
  remoteOnly: boolean;
  limit: number;
}

const CAT_TERMS: Partial<Record<Category, string>> = {
  "Website Development": "website developer",
  "Web Application Development": "web developer",
  "Mobile Application Development": "mobile developer",
  "Frontend Development": "frontend developer",
  "Backend Development": "backend developer",
  "Full Stack Development": "full stack developer",
  "UI/UX Design": "ux designer",
  "E-commerce Development": "ecommerce developer",
  "Custom Software Development": "software engineer",
  "SaaS Development": "saas developer",
  "AI Automation": "machine learning",
  "API Integration": "api integration",
  "Dedicated Developers": "contract developer",
  "IT Outsourcing": "developer",
};

export function buildKeywords(p: DiscoveryParams): string[] {
  const words = new Set<string>();
  p.technologies.forEach((t) => t.trim() && words.add(t.trim()));
  (p.jobRequirements ?? "").split(/[,;\n]/).map((s) => s.trim()).filter(Boolean).forEach((s) => words.add(s));
  p.projectTypes.forEach((c) => CAT_TERMS[c] && words.add(CAT_TERMS[c]!));
  return [...words].slice(0, 8);
}

const assign = (ctx: Ctx, to: AgentKey, text: string) => say(ctx, "ai_manager", to, text);

async function pool<T>(items: T[], n: number, fn: (x: T) => Promise<void>) {
  let i = 0;
  await Promise.all(Array.from({ length: Math.min(n, items.length) }, async () => {
    while (i < items.length) {
      const item = items[i++];
      await fn(item);
    }
  }));
}

interface Group {
  company: string;
  postings: Posting[];
}

// ─────────────────────────────────────────────────────────────
//  Discovery run – orchestrated by the AI Manager
// ─────────────────────────────────────────────────────────────
export async function runDiscovery(runId: string) {
  const run = await q1<{ id: string; org_id: string; user_id: string | null; params: DiscoveryParams }>("SELECT * FROM discovery_runs WHERE id=$1", [runId]);
  if (!run) throw new Error("Run not found");
  const ctx: Ctx = { orgId: run.org_id, runId, userId: run.user_id };
  const p = run.params;
  const stats = { postings: 0, companies: 0, created: 0, merged: 0, skippedIntermediary: 0, filtered: 0, failed: 0, quotaReached: false, sources: [] as { id: string; ok: boolean; count: number; error?: string }[] };
  await q("UPDATE discovery_runs SET status='running' WHERE id=$1", [runId]);

  const mgr = await startTask(ctx, "ai_manager", `Planning discovery run${p.country ? ` in ${p.country}` : ""}`);
  try {
    const org = await getOrg(ctx.orgId);
    const qt = await quota(ctx.orgId);
    if (qt.remaining <= 0) throw new QuotaError(qt.expired ? "Your trial has ended – choose a plan to continue." : "Monthly lead limit reached – upgrade your plan.");
    await assign(ctx, "lead_finder", `Search permitted sources for ${buildKeywords(p).join(", ") || "software hiring signals"}${p.country ? ` · ${p.country}` : ""}${p.city ? ` · ${p.city}` : ""}.`);

    // 1 ── Lead Finder
    const sp: SearchParams = { keywords: buildKeywords(p), country: p.country, countryCode: p.country ? COUNTRY_CODES[p.country.toLowerCase()] : undefined, city: p.city, remoteOnly: p.remoteOnly, limit: p.limit };
    const postings: Posting[] = [];
    await runTask(ctx, "lead_finder", "Searching job boards and licensed data sources", async () => {
      await Promise.all(ADAPTERS.filter((a) => a.enabled()).map(async (a) => {
        try {
          const list = await a.fetch(sp);
          const kept = list.filter((x) => matchesLocation(x, sp) && matchesKeywords(x, sp.keywords));
          postings.push(...kept);
          stats.sources.push({ id: a.id, ok: true, count: kept.length });
        } catch (e) {
          stats.sources.push({ id: a.id, ok: false, count: 0, error: (e as Error).message });
        }
      }));
      stats.postings = postings.length;
      const ok = stats.sources.filter((s) => s.ok).length;
      if (!ok) throw new Error(`No lead source could be reached (${stats.sources.map((s) => `${s.id}: ${s.error}`).join("; ") || "none enabled"})`);
      return { value: null, summary: `Found ${postings.length} matching job posts across ${ok} source(s)` };
    });
    if (!stats.sources.some((s) => s.ok)) throw new Error("No lead source available – check source settings and network access.");

    // group by company (dedupe)
    const byCompany = new Map<string, Group>();
    for (const post of postings) {
      if (looksLikeIntermediary(post.company)) { stats.skippedIntermediary++; continue; }
      const k = normName(post.company);
      if (!k) continue;
      const g = byCompany.get(k) ?? { company: post.company, postings: [] };
      if (!g.postings.find((x) => x.url === post.url)) g.postings.push(post);
      byCompany.set(k, g);
    }
    // best leads first: more open roles & fresher
    let groups = [...byCompany.values()].sort((a, b) => b.postings.length - a.postings.length);
    const cap = Math.min(p.limit, qt.remaining);
    stats.companies = groups.length;

    // skip companies we already hold (cheap dedupe before expensive research)
    const known = await q<{ dedupe_key: string }>("SELECT dedupe_key FROM leads WHERE org_id=$1", [ctx.orgId]);
    const knownKeys = new Set(known.map((k) => k.dedupe_key));
    const fresh = groups.filter((g) => !knownKeys.has(`name:${normName(g.company)}`));
    stats.merged = groups.length - fresh.length;
    groups = fresh.slice(0, cap);

    await assign(ctx, "requirement_detection", `Analyse ${groups.length} new companies and report opportunities.`);

    // 2 ── per-company research workflow
    await pool(groups, 3, async (g) => {
      try {
        const r = await processCompany(ctx, g, p, org.profile);
        if (r === "created") stats.created++;
        else if (r === "filtered") stats.filtered++;
      } catch (e) {
        if (e instanceof QuotaError) stats.quotaReached = true;
        else stats.failed++;
      }
    });

    // 3 ── analytics + wrap-up
    await runTask(ctx, "sales_analytics", "Refreshing lead analytics", async () => ({ value: null, summary: `${stats.created} new lead(s) added to analytics` }));
    const summary = `Run complete: ${stats.created} new lead(s), ${stats.merged} already in CRM, ${stats.filtered} filtered out${stats.quotaReached ? ", plan limit reached" : ""}.`;
    await finishTask(mgr, "completed", summary);
    await q("UPDATE discovery_runs SET status='completed', stats=$2, finished_at=now() WHERE id=$1", [runId, JSON.stringify(stats)]);
  } catch (e) {
    const msg = (e as Error).message;
    await finishTask(mgr, "failed", msg);
    await q("UPDATE discovery_runs SET status='failed', error=$2, stats=$3, finished_at=now() WHERE id=$1", [runId, msg.slice(0, 500), JSON.stringify(stats)]);
  }
}

// ─────────────────────────────────────────────────────────────
async function processCompany(ctx: Ctx, g: Group, p: DiscoveryParams, profile: Awaited<ReturnType<typeof getOrg>>["profile"]): Promise<"created" | "merged" | "filtered"> {
  const { company, postings } = g;
  const newest = postings.map((x) => x.postedAt?.getTime() ?? 0).sort((a, b) => b - a)[0];
  const newestDays = newest ? Math.max(0, Math.round((Date.now() - newest) / 86400000)) : null;
  const allText = postings.map((x) => `${x.title}\n${x.tags.join(" ")}\n${x.description.slice(0, 2500)}`).join("\n");

  // Requirement Detection
  const req = await runTask(ctx, "requirement_detection", `Detecting needs at ${company}`, async () => {
    const categories = detectCategories(allText);
    const tech = detectTech(allText);
    const requirements = [...new Set(postings.map((x) => `Hiring: ${x.title}`))].slice(0, 6);
    return { value: { categories, tech, requirements }, summary: `${company}: ${categories.slice(0, 3).join(", ") || "no clear category"} · ${postings.length} open role(s)` };
  });
  const categories = req?.categories ?? [];
  const tech = req?.tech ?? [];
  const requirements = req?.requirements ?? [];

  // Website Analyzer (find + verify official site)
  const site = await runTask<SiteAnalysis | null>(ctx, "website_analyzer", `Locating and auditing the website of ${company}`, async () => {
    const candidates = new Set<string>();
    for (const post of postings) candidateUrlsFromHtml(post.descriptionHtml ?? post.description).forEach((u) => candidates.add(u));
    (await searchOfficialSite(company)).forEach((u) => candidates.add(u));
    for (const c of [...candidates].slice(0, 6)) {
      const a = await analyzeSite(c, company);
      if (a?.verified) return { value: a, summary: `${company}: verified ${a.host}${a.opportunities.length ? ` · ${a.opportunities.length} improvement signal(s)` : ""}` };
    }
    return { value: null, summary: `${company}: official website could not be verified – left blank rather than guessed` };
  }, { });

  // Contact Research (public business contact only)
  let email: string | null = null, emailSource: string | null = null, contactName: string | null = null, contactTitle: string | null = null, contactSource: string | null = null;
  let contactVerified = false;
  await runTask(ctx, "contact_research", `Looking for public contact details of ${company}`, async () => {
    if (site) {
      const best = pickBestEmail(site.emails);
      if (best) { email = best.email; emailSource = best.source; contactVerified = true; }
      const hunter = await hunterDomainSearch(rootDomain(site.host));
      if (hunter.length) {
        const personal = hunter.filter((h) => h.name && h.confidence >= 70).sort((a, b) => b.confidence - a.confidence)[0];
        if (personal) {
          contactName = personal.name; contactTitle = personal.position; contactSource = personal.source ? `Hunter · ${personal.source}` : "Hunter.io";
          if (!email) { email = personal.email; emailSource = "Hunter.io"; contactVerified = personal.verified; }
        } else if (!email) {
          email = hunter[0].email; emailSource = "Hunter.io"; contactVerified = hunter[0].verified;
        }
      }
    }
    return { value: null, summary: email ? `${company}: public e-mail found (${emailSource})` : `${company}: no public business e-mail found` };
  });

  // LinkedIn Research (only URLs the company itself publishes)
  const linkedin = await runTask(ctx, "linkedin_research", `Checking LinkedIn presence of ${company}`, async () => {
    const url = site?.linkedin ?? null;
    return { value: url, summary: url ? `${company}: company page published on its own site` : `${company}: no LinkedIn page published on site – use people-search link` };
  });

  // Company Research (AI)
  let brief: CompanyBrief | null = null;
  if (aiConfigured()) {
    brief = (await runTask(ctx, "company_research", `Profiling ${company}`, async () => {
      const b = await companyResearch(ctx.orgId, {
        company, siteTitle: site?.title, siteDescription: site?.description, siteText: site?.text?.slice(0, 3500),
        jobs: postings.slice(0, 4).map((x) => ({ title: x.title, snippet: x.description.slice(0, 500) })),
      });
      return { value: b, summary: `${company}: ${b.summary?.slice(0, 120) ?? "profile created"}` };
    })) ?? null;
  }

  // Optional filters (applied only when the fact is actually known)
  if (p.companySize && brief?.size_range && brief.size_range !== p.companySize) return "filtered";
  if (p.industry) {
    const hay = `${company} ${brief?.industry ?? ""} ${site?.description ?? ""} ${site?.title ?? ""} ${allText.slice(0, 3000)}`.toLowerCase();
    if (!hay.includes(p.industry.toLowerCase().split(/\s+/)[0])) return "filtered";
  }

  const description = brief?.summary ?? (site?.description || postings[0].description.slice(0, 280)) ?? null;
  const websiteVerified = !!site?.verified;
  const base = {
    openRoles: postings.length, categories, tech,
    ownTech: profile?.techStack ?? [], ownCategories: (profile?.services ?? []).filter((s) => (CATEGORIES as readonly string[]).includes(s)),
    websiteVerified, contactVerified, hasPublicEmail: !!email,
    companySize: brief?.size_range, remote: postings.some((x) => x.remote), newestPostingDays: newestDays, websiteOpportunities: site?.opportunities.length ?? 0,
  };

  // Lead Qualification
  const scored = await runTask(ctx, "lead_qualification", `Scoring ${company}`, async () => {
    let result = scoreLead(base);
    let note = "";
    if (aiConfigured() && result.score >= 40) {
      try {
        const adj = await qualificationAdjustment(ctx.orgId, { company, services: profile?.services ?? [], categories, jobs: postings.slice(0, 5).map((x) => x.title), summary: brief?.summary });
        result = scoreLead({ ...base, aiAdjustment: adj.adjustment });
        note = ` · AI: ${adj.rationale}`;
      } catch { /* deterministic score stays */ }
    }
    return { value: result, summary: `${company}: ${result.score}/100 – ${result.band.label}${note}` };
  });
  const score = scored ?? scoreLead(base);

  // CRM Management
  const evidence: NonNullable<LeadInput["evidence"]> = postings.slice(0, 5).map((x) => ({ kind: "job_post", title: `${x.title} (${x.source})`, url: x.url, snippet: x.description.slice(0, 220), at: x.postedAt?.toISOString() }));
  if (site) evidence.push({ kind: "website", title: site.title || site.host, url: site.url, snippet: site.description?.slice(0, 220), at: site.fetchedAt });
  for (const o of site?.opportunities ?? []) evidence.push({ kind: "website_signal", title: o, url: site?.url });

  const crm = await runTask(ctx, "crm_management", `Saving ${company} to the CRM`, async () => {
    const lead: LeadInput = {
      company_name: company,
      website: site?.verified ? normaliseWebsite(site.url) : null,
      industry: brief?.industry ?? null,
      country: p.country ?? brief?.country ?? null,
      city: p.city ?? brief?.city ?? (postings[0].location && !/(worldwide|anywhere|remote)/i.test(postings[0].location) ? postings[0].location.split(",")[0].trim() : null),
      company_size: brief?.size_range ?? null,
      description, public_email: email, email_source: emailSource, contact_name: contactName, contact_title: contactTitle, contact_source: contactSource,
      linkedin_url: linkedin ?? null, requirements, categories, tech, project_type: projectTypeFrom(categories as Category[]),
      remote: postings.some((x) => x.remote), budget_hint: postings.find((x) => x.salary)?.salary ? `Salary in post: ${postings.find((x) => x.salary)!.salary}` : null,
      score: score.score, score_breakdown: { breakdown: score.breakdown, band: score.band }, source: postings[0].source, source_url: postings[0].url, evidence,
      verification: contactVerified ? "contact_verified" : websiteVerified ? "website_verified" : "unverified",
      status: score.score >= 60 ? "qualified" : "new_lead",
      research: { company: brief, site: site ? { title: site.title, description: site.description, text: site.text.slice(0, 3500), opportunities: site.opportunities, pages: site.pages, fetchedAt: site.fetchedAt } : null, runParams: { budgetRange: p.budgetRange ?? null } },
    };
    const res = await upsertLead(ctx.orgId, lead);
    if (res.created) await addEvent(ctx.orgId, res.id, "created", `Discovered via ${postings[0].source} · score ${score.score}`, { agent: "crm_management", userId: ctx.userId });
    return { value: res, summary: `${company} ${res.created ? "added" : "merged"} · ${score.score}/100` };
  }, {});
  if (!crm) throw new Error("CRM save failed");
  return crm.created ? "created" : "merged";
}

// ─────────────────────────────────────────────────────────────
//  Add a lead manually from a company website (real analysis, no job post needed)
// ─────────────────────────────────────────────────────────────
export async function analyzeUrlLead(ctx: Ctx, rawUrl: string, nameHint?: string) {
  const org = await getOrg(ctx.orgId);
  const site = await runTask(ctx, "website_analyzer", `Analysing ${rawUrl}`, async () => {
    const a = await analyzeSite(rawUrl, undefined);
    if (!a) throw new Error("The website could not be read (unreachable, not HTML, or robots.txt disallows automated access).");
    return { value: a, summary: `${a.host}: ${a.title || "site read"}${a.opportunities.length ? ` · ${a.opportunities.length} improvement signal(s)` : ""}` };
  });
  if (!site) throw new Error("The website could not be read (unreachable, not HTML, or robots.txt disallows automated access).");
  const company = (nameHint || site.title.split(/[|\-–—:]/)[0] || site.host).trim().slice(0, 120);
  const text = `${site.title}\n${site.description}\n${site.text}`;
  const categories = detectCategories(site.opportunities.join(" ") + " " + text).filter((c) => c !== "Dedicated Developers" && c !== "IT Outsourcing");
  const best = pickBestEmail(site.emails);
  const hunter = site.host ? await hunterDomainSearch(rootDomain(site.host)) : [];
  const person = hunter.filter((h) => h.name && h.confidence >= 70)[0];

  let brief: CompanyBrief | null = null;
  if (aiConfigured()) brief = (await runTask(ctx, "company_research", `Profiling ${company}`, async () => {
    const b = await companyResearch(ctx.orgId, { company, siteTitle: site.title, siteDescription: site.description, siteText: site.text.slice(0, 3500), jobs: [] });
    return { value: b, summary: `${company}: ${b.summary?.slice(0, 120) ?? "profile created"}` };
  })) ?? null;

  const base = {
    openRoles: 0, categories, tech: site.tech, ownTech: org.profile?.techStack ?? [], ownCategories: (org.profile?.services ?? []).filter((s) => (CATEGORIES as readonly string[]).includes(s)),
    websiteVerified: true, contactVerified: !!best, hasPublicEmail: !!(best || person), companySize: brief?.size_range, remote: null, newestPostingDays: null, websiteOpportunities: site.opportunities.length,
  };
  const score = scoreLead(base);
  const res = await upsertLead(ctx.orgId, {
    company_name: company, website: normaliseWebsite(site.url), industry: brief?.industry ?? null, country: brief?.country ?? null, city: brief?.city ?? null,
    company_size: brief?.size_range ?? null, description: brief?.summary ?? site.description ?? null, public_email: best?.email ?? person?.email ?? null,
    email_source: best?.source ?? (person ? "Hunter.io" : null), contact_name: person?.name ?? null, contact_title: person?.position ?? null, contact_source: person ? "Hunter.io" : null,
    linkedin_url: site.linkedin, requirements: site.opportunities, categories, tech: site.tech, project_type: projectTypeFrom(categories as Category[]),
    score: score.score, score_breakdown: { breakdown: score.breakdown, band: score.band }, source: "manual", source_url: site.url,
    evidence: [{ kind: "website", title: site.title || site.host, url: site.url, snippet: site.description?.slice(0, 220), at: site.fetchedAt }, ...site.opportunities.map((o) => ({ kind: "website_signal", title: o, url: site.url }))],
    verification: best ? "contact_verified" : "website_verified", status: score.score >= 60 ? "qualified" : "new_lead",
    research: { company: brief, site: { title: site.title, description: site.description, text: site.text.slice(0, 3500), opportunities: site.opportunities, pages: site.pages, fetchedAt: site.fetchedAt } },
  });
  if (res.created) await addEvent(ctx.orgId, res.id, "created", `Added from website analysis · score ${score.score}`, { agent: "website_analyzer", userId: ctx.userId });
  return res;
}

// ─────────────────────────────────────────────────────────────
//  Deep research on one lead: competitors + decision makers
// ─────────────────────────────────────────────────────────────
export async function deepResearchLead(ctx: Ctx, leadId: string) {
  const lead = await q1<any>("SELECT * FROM leads WHERE id=$1 AND org_id=$2", [leadId, ctx.orgId]);
  if (!lead) throw new Error("Lead not found");
  await setStatus(ctx.orgId, leadId, lead.status === "new_lead" ? "researching" : lead.status, { agent: "ai_manager" });
  await assign(ctx, "competitor_research", `Map competitors for ${lead.company_name}.`);
  await assign(ctx, "decision_maker", `Identify who owns the software decision at ${lead.company_name}.`);

  const ev = {
    company: lead.company_name, description: lead.description, industry: lead.industry, size: lead.company_size, categories: lead.categories, tech: lead.tech,
    siteText: lead.research?.site?.text, jobs: (lead.requirements ?? []) as string[],
  };
  const deep = await runTask(ctx, "competitor_research", `Researching market around ${lead.company_name}`, async () => {
    const d = await deepResearch(ctx.orgId, ev);
    return { value: d, summary: `${lead.company_name}: ${d.competitors.length} competitor(s), ${d.market_gaps.length} gap(s) identified` };
  }, { leadId });
  if (!deep) throw new Error("Deep research failed – check the AI configuration.");

  await runTask(ctx, "decision_maker", `Finding decision makers at ${lead.company_name}`, async () => ({
    value: null,
    summary: `${lead.company_name}: ${deep.named_people.length ? `${deep.named_people.length} named person(s) on their site` : "no named people on site"}, suggested roles ${deep.decision_makers.map((d) => d.role).slice(0, 2).join(" / ")}`,
  }), { leadId });

  const roles = deep.decision_makers.map((d) => d.role);
  const peopleSearch = roles.map((r) => ({ role: r, url: `https://www.linkedin.com/search/results/people/?keywords=${encodeURIComponent(`${r} ${lead.company_name}`)}` }));
  const person = deep.named_people[0];
  await q(
    `UPDATE leads SET research = research || $2::jsonb, contact_name=COALESCE(contact_name,$3), contact_title=COALESCE(contact_title,$4), contact_source=COALESCE(contact_source,$5), updated_at=now() WHERE id=$1`,
    [leadId, JSON.stringify({ deep: { ...deep, peopleSearch, at: new Date().toISOString() } }), person?.name ?? null, person?.title ?? null, person ? "Company website (team page)" : null],
  );
  await addEvent(ctx.orgId, leadId, "research", "Deep research completed (competitors, decision makers)", { agent: "competitor_research", userId: ctx.userId });
  return deep;
}
