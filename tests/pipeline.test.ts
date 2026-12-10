import { test, before, after, mock } from "node:test";
import assert from "node:assert/strict";
import dnsp from "node:dns/promises";

process.env.DATABASE_URL = process.env.DATABASE_URL || "postgres://postgres:postgres@localhost:5432/easy2leads";
delete process.env.ANTHROPIC_API_KEY;
process.env.SOURCE_ARBEITNOW = "1";
process.env.SOURCE_REMOTIVE = "1";

const realFetch = globalThis.fetch;
const calls: string[] = [];
const J = (o: unknown) => new Response(JSON.stringify(o), { headers: { "content-type": "application/json" } });
const H = (s: string) => new Response(s, { headers: { "content-type": "text/html" } });

const ARBEIT = {
  data: [
    { slug: "a1", company_name: "Acme Robotics GmbH", title: "Senior Full Stack Developer (React, Node.js)", description: "<p>Build our SaaS platform with React and Node.js, PostgreSQL. More at <a href='https://www.acme-example.com'>acme-example.com</a></p>", remote: true, url: "https://www.arbeitnow.com/jobs/a1", tags: ["React"], job_types: ["contract"], location: "Berlin", created_at: Math.floor(Date.now() / 1000) - 86400 },
    { slug: "a2", company_name: "Acme Robotics GmbH", title: "Mobile Developer Flutter", description: "<p>Flutter mobile app for our robots</p>", remote: false, url: "https://www.arbeitnow.com/jobs/a2", tags: [], job_types: [], location: "Berlin", created_at: Math.floor(Date.now() / 1000) - 3 * 86400 },
    { slug: "s1", company_name: "Staffing Pros Recruitment", title: "React Developer", description: "<p>React role for our client</p>", remote: true, url: "https://www.arbeitnow.com/jobs/s1", tags: [], job_types: [], location: "Berlin", created_at: Math.floor(Date.now() / 1000) },
    { slug: "n1", company_name: "Nimbus Cloud", title: "Backend Engineer Python API integration", description: "<p>Python, REST API integrations. Apply via greenhouse.</p>", remote: true, url: "https://www.arbeitnow.com/jobs/n1", tags: ["Python"], job_types: [], location: "Berlin", created_at: Math.floor(Date.now() / 1000) - 5 * 86400 },
  ],
};

const SITE = `<html><head><title>Acme Robotics – Industrial Automation</title><meta name="viewport" content="width=device-width"><meta name="description" content="Robots for factories."><link rel="icon" href="/f.ico"></head>
<body><h1>Acme Robotics</h1><a href="/contact">Contact</a><a href="https://www.linkedin.com/company/acme-robotics">LinkedIn</a><p>© 2025 Acme Robotics</p></body></html>`;
const CONTACT = `<html><body><h2>Contact</h2><a href="mailto:sales@acme-example.com">sales@acme-example.com</a> <span>noreply@acme-example.com</span></body></html>`;

function installMocks(aiReply?: (body: any) => unknown) {
  mock.method(dnsp, "lookup", async () => [{ address: "93.184.216.34", family: 4 }]);
  globalThis.fetch = (async (input: any, init?: any) => {
    const url = String(input?.url ?? input);
    calls.push(url);
    if (url.includes("arbeitnow.com/api")) return J(ARBEIT);
    if (url.includes("remotive.com/api")) return J({ jobs: [] });
    if (url.includes("api.anthropic.com")) return J({ content: [{ type: "text", text: JSON.stringify(aiReply ? aiReply(JSON.parse(init.body)) : {}) }] });
    if (url.endsWith("/robots.txt")) return new Response("not found", { status: 404 });
    if (url.startsWith("https://www.acme-example.com") || url.startsWith("https://acme-example.com")) return H(url.includes("/contact") ? CONTACT : SITE);
    return new Response("nope", { status: 404 });
  }) as typeof fetch;
}

let orgId = "", userId = "";
let q: typeof import("../src/lib/db").q, q1: typeof import("../src/lib/db").q1, pool: typeof import("../src/lib/db").pool;

before(async () => {
  installMocks();
  ({ q, q1, pool } = await import("../src/lib/db"));
  const o = await q1<{ id: string }>("INSERT INTO orgs(name, profile) VALUES ('Test Org', $1) RETURNING id", [JSON.stringify({ companyName: "Easy2Solutions", services: ["Web Application Development", "Mobile Application Development"], techStack: ["React", "Node.js", "Python"], senderName: "Asha" })]);
  orgId = o!.id;
  const u = await q1<{ id: string }>("INSERT INTO users(org_id, email, name, password_hash, role) VALUES ($1, $2, 'T', 'x', 'owner') RETURNING id", [orgId, `t${Date.now()}@test.dev`]);
  userId = u!.id;
});

after(async () => {
  globalThis.fetch = realFetch;
  mock.restoreAll();
  await q("DELETE FROM orgs WHERE id=$1", [orgId]);
  await pool.end();
});

async function startRun(params: object) {
  const r = await q1<{ id: string }>("INSERT INTO discovery_runs(org_id, user_id, params) VALUES ($1,$2,$3) RETURNING id", [orgId, userId, JSON.stringify({ technologies: [], projectTypes: [], remoteOnly: false, limit: 15, ...params })]);
  const { runDiscovery } = await import("../src/server/pipeline");
  await runDiscovery(r!.id);
  return q1<any>("SELECT * FROM discovery_runs WHERE id=$1", [r!.id]);
}

test("discovery: real postings → deduped, verified, scored leads; nothing fabricated", async () => {
  const run = await startRun({ country: "Germany" });
  assert.equal(run.status, "completed", run.error);
  const leads = await q<any>("SELECT * FROM leads WHERE org_id=$1 ORDER BY company_name", [orgId]);
  assert.equal(leads.length, 2, "staffing agency skipped, Acme merged into one lead");
  const [acme, nimbus] = leads;
  assert.equal(acme.company_name, "Acme Robotics GmbH");
  assert.equal(acme.website, "https://www.acme-example.com");
  assert.equal(acme.public_email, "sales@acme-example.com");
  assert.match(acme.email_source, /acme-example\.com\/contact/);
  assert.equal(acme.linkedin_url, "https://www.linkedin.com/company/acme-robotics");
  assert.equal(acme.verification, "contact_verified");
  assert.ok(acme.score >= 60, `acme score ${acme.score}`);
  assert.ok(acme.categories.includes("Mobile Application Development") && acme.categories.includes("SaaS Development"));
  assert.equal(acme.evidence.filter((e: any) => e.kind === "job_post").length, 2);
  assert.equal(acme.source, "arbeitnow");
  // Nimbus: no website could be proven → left empty, no e-mail invented
  assert.equal(nimbus.website, null);
  assert.equal(nimbus.public_email, null);
  assert.equal(nimbus.verification, "unverified");
  assert.ok(nimbus.score < acme.score);
});

test("agents log activity and report to the AI Manager", async () => {
  const act = await q<any>("SELECT agent_key, status FROM agent_activity WHERE org_id=$1", [orgId]);
  const keys = new Set(act.map((a: any) => a.agent_key));
  for (const k of ["ai_manager", "lead_finder", "requirement_detection", "website_analyzer", "contact_research", "linkedin_research", "lead_qualification", "crm_management", "sales_analytics"]) assert.ok(keys.has(k), `missing ${k}`);
  assert.ok(act.every((a: any) => a.status !== "working"), "no task left hanging");
  const msgs = await q<any>("SELECT from_agent, to_agent FROM agent_messages WHERE org_id=$1", [orgId]);
  assert.ok(msgs.some((m: any) => m.to_agent === "ai_manager" && m.from_agent === "lead_qualification"));
  assert.ok(msgs.some((m: any) => m.from_agent === "ai_manager" && m.to_agent === "lead_finder"));
});

test("second run does not create duplicates", async () => {
  const run = await startRun({ country: "Germany" });
  assert.equal(run.status, "completed");
  assert.equal(run.stats.created, 0);
  const [{ n }] = await q<{ n: number }>("SELECT count(*)::int n FROM leads WHERE org_id=$1", [orgId]);
  assert.equal(n, 2);
});

test("plan quota is enforced", async () => {
  await q("DELETE FROM leads WHERE org_id=$1", [orgId]);
  await q("INSERT INTO usage(org_id, month, leads) VALUES ($1,$2,25) ON CONFLICT (org_id, month) DO UPDATE SET leads=25", [orgId, new Date().toISOString().slice(0, 7)]);
  const run = await startRun({});
  assert.equal(run.status, "failed");
  assert.match(run.error, /limit/i);
  await q("UPDATE usage SET leads=0 WHERE org_id=$1", [orgId]);
});

test("outreach: AI draft → requires approval → sent only after approval; opt-out footer present", async () => {
  process.env.ANTHROPIC_API_KEY = "test-key";
  installMocks((b) => (/follow-up|first-touch|introduction/i.test(b.system) || true) ? { subject: "React hiring at Acme", body: "Hi there,\n\nSaw you're hiring a Full Stack Developer. We build React/Node SaaS products.\n\nOpen to a quick chat?\n\nAsha, Easy2Solutions" } : {});
  await startRun({ country: "Germany" });
  const lead = await q1<any>("SELECT id FROM leads WHERE org_id=$1 AND company_name='Acme Robotics GmbH'", [orgId]);
  const { generateOutreach, approveOutreach, sendApproved } = await import("../src/server/outreach");
  const id = await generateOutreach({ orgId, userId }, lead.id, "email");
  const d = await q1<any>("SELECT * FROM outreach WHERE id=$1", [id]);
  assert.equal(d.status, "draft");
  assert.equal(d.to_email, "sales@acme-example.com");
  assert.match(d.body, /unsubscribe/i);
  await assert.rejects(() => sendApproved(orgId, id as string, userId, "mark_sent"), /approve/i, "cannot send an unapproved draft");
  await approveOutreach(orgId, id as string, userId, { body: d.body + "\nP.S. edited" });
  await sendApproved(orgId, id as string, userId, "mark_sent");
  const after = await q1<any>("SELECT status, body FROM outreach WHERE id=$1", [id]);
  assert.equal(after.status, "sent");
  assert.match(after.body, /edited/);
  const l = await q1<any>("SELECT status FROM leads WHERE id=$1", [lead.id]);
  assert.equal(l.status, "contacted");
  // suppression list blocks e-mail sending
  await q("INSERT INTO suppressions(org_id,email) VALUES ($1,'sales@acme-example.com')", [orgId]);
  const id2 = await generateOutreach({ orgId, userId }, lead.id, "followup");
  await approveOutreach(orgId, id2 as string, userId);
  process.env.SMTP_HOST = "x"; process.env.SMTP_USER = "x"; process.env.SMTP_PASS = "x";
  await assert.rejects(() => sendApproved(orgId, id2 as string, userId, "send"), /opted out/i);
  delete process.env.SMTP_HOST; delete process.env.SMTP_USER; delete process.env.SMTP_PASS;
});

test("manual add by website: reads real page, verifies, no invented data", async () => {
  await q("DELETE FROM leads WHERE org_id=$1", [orgId]);
  const { analyzeUrlLead } = await import("../src/server/pipeline");
  const r = await analyzeUrlLead({ orgId, userId }, "https://acme-example.com");
  const l = await q1<any>("SELECT * FROM leads WHERE id=$1", [r.id]);
  assert.equal(l.source, "manual");
  assert.equal(l.public_email, "sales@acme-example.com");
  assert.ok(l.research.site.title.includes("Acme"));
  await assert.rejects(() => analyzeUrlLead({ orgId, userId }, "http://127.0.0.1:8080"), /could not be read/);
});
