import { test } from "node:test";
import assert from "node:assert/strict";
import { detectCategories, detectTech, looksLikeIntermediary } from "../src/server/requirements";
import { scoreLead } from "../src/server/scoring";
import { extractEmails, nameMatchesSite, pickBestEmail, candidateUrlsFromHtml, auditSignals } from "../src/server/websites";
import { parseRobots, assertPublicUrl } from "../src/lib/http";
import { scoreBand } from "../src/lib/constants";
import { parseJsonLoose } from "../src/lib/ai";
import { normName, keyFor } from "../src/server/leads";
import * as cheerio from "cheerio";

test("category + tech detection from a job post", () => {
  const t = "Senior Full Stack Engineer (React, Node.js, PostgreSQL) – build our SaaS platform and REST API integrations";
  const cats = detectCategories(t);
  assert.ok(cats.includes("Full Stack Development"));
  assert.ok(cats.includes("SaaS Development"));
  assert.ok(!cats.includes("Frontend Development"), "full-stack implies FE/BE");
  const tech = detectTech(t);
  for (const x of ["React", "Node.js", "PostgreSQL"]) assert.ok(tech.includes(x), x);
});

test("staffing agencies are flagged as intermediaries", () => {
  assert.ok(looksLikeIntermediary("Global Talent Solutions Staffing"));
  assert.ok(!looksLikeIntermediary("Acme Robotics GmbH"));
});

test("score bands match the spec", () => {
  assert.equal(scoreBand(85).band, "high");
  assert.equal(scoreBand(80).band, "high");
  assert.equal(scoreBand(79).band, "medium");
  assert.equal(scoreBand(60).band, "medium");
  assert.equal(scoreBand(59).band, "low");
  assert.equal(scoreBand(40).band, "low");
  assert.equal(scoreBand(39).band, "research");
  assert.equal(scoreBand(null).band, "research");
});

test("scoring rewards real demand and verification, stays within 0..100", () => {
  const strong = scoreLead({ openRoles: 4, categories: ["Full Stack Development", "SaaS Development", "API Integration"], tech: ["React", "Node.js", "PostgreSQL"], ownTech: ["React", "Node.js", "PostgreSQL"], ownCategories: [], websiteVerified: true, contactVerified: true, hasPublicEmail: true, companySize: "11-50", remote: true, newestPostingDays: 2, websiteOpportunities: 3 });
  const weak = scoreLead({ openRoles: 0, categories: [], tech: [], ownTech: ["React"], ownCategories: [], websiteVerified: false, contactVerified: false, hasPublicEmail: false, remote: false, newestPostingDays: 60, websiteOpportunities: 0 });
  assert.ok(strong.score >= 80, `strong=${strong.score}`);
  assert.ok(weak.score < 40, `weak=${weak.score}`);
  assert.ok(strong.score <= 100 && weak.score >= 0);
  const adj = scoreLead({ openRoles: 4, categories: ["SaaS Development"], tech: [], ownTech: [], ownCategories: [], websiteVerified: true, contactVerified: false, hasPublicEmail: false, aiAdjustment: 99, websiteOpportunities: 0 });
  assert.ok(adj.breakdown.find((b) => b.factor === "AI fit assessment")!.points === 10, "AI adjustment is clamped to ±10");
});

test("e-mail extraction keeps only company-domain addresses and skips junk", () => {
  const html = `<html><body><a href="mailto:Sales@acme-example.com?subject=x">mail</a> hello@acme-example.com noreply@acme-example.com someone@gmail.com press@other.com</body></html>`;
  const e = extractEmails(html, "https://acme-example.com/contact", "acme-example.com").map((x) => x.email);
  assert.deepEqual(e.sort(), ["hello@acme-example.com", "sales@acme-example.com"]);
  assert.equal(pickBestEmail(e.map((email) => ({ email })))!.email, "sales@acme-example.com");
});

test("website verification needs the company name on the site itself", () => {
  assert.ok(nameMatchesSite("Acme Robotics GmbH", "acme-robotics.de", "Acme Robotics – Automation", "", ""));
  assert.ok(!nameMatchesSite("Acme Robotics GmbH", "random-blog.com", "My travel blog", "", "Welcome"));
});

test("job-description links skip ATS / social domains", () => {
  const c = candidateUrlsFromHtml(`<p>Apply at <a href="https://boards.greenhouse.io/acme">here</a>, see <a href="https://www.acme-example.com/about">our site</a> or linkedin.com/company/acme</p>`);
  assert.deepEqual(c, ["https://www.acme-example.com"]);
});

test("website audit detects outdated signals", () => {
  const html = `<html><head><title>x</title><meta name="generator" content="WordPress 5.2"></head><body>© 2016 Acme</body></html>`;
  const sig = auditSignals(html, "http://acme.com/", cheerio.load(html));
  assert.ok(sig.some((s) => /HTTPS/.test(s)) && sig.some((s) => /viewport/.test(s)) && sig.some((s) => /2016/.test(s)) && sig.some((s) => /WordPress|wordpress/.test(s)));
});

test("robots.txt parsing honours Disallow for *", () => {
  assert.deepEqual(parseRobots("User-agent: *\nDisallow: /private\nDisallow:\n\nUser-agent: Googlebot\nDisallow: /g"), ["/private"]);
});

test("SSRF guard blocks private and non-http targets", async () => {
  for (const u of ["http://127.0.0.1/", "http://169.254.169.254/latest/meta-data", "http://10.0.0.5/", "http://[::1]/", "file:///etc/passwd", "http://localhost:3000/"]) {
    await assert.rejects(() => assertPublicUrl(u), u);
  }
});

test("dedupe keys: domain beats name, name normalisation ignores legal suffixes", () => {
  assert.equal(keyFor("Acme GmbH", "https://www.acme.com"), "acme.com");
  assert.equal(normName("Acme GmbH"), normName("ACME"));
});

test("AI JSON parsing tolerates fences and prose", () => {
  assert.deepEqual(parseJsonLoose("```json\n{\"a\":1}\n```"), { a: 1 });
  assert.deepEqual(parseJsonLoose("Sure! {\"a\":2} hope that helps"), { a: 2 });
});
