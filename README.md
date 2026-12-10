# Easy2Leads – AI-Powered IT Lead Generation Platform

Easy2Leads is a multi-tenant SaaS: an **AI sales department** that finds companies that need software
development, researches them, scores them, drafts personalised outreach and tracks the whole pipeline.
Built for **Easy2Solutions**; other companies can subscribe (Starter / Growth / Scale, via Stripe).

> **Golden rule of the product:** it never fabricates leads or contact details. Every lead carries its
> source link + a verification badge, and every outgoing message needs human approval.

---

## 1. Quick start

### Easiest: one command (no Docker, no separate database)
```bash
npm install
npm run local      # starts an embedded PostgreSQL + the app → http://localhost:3000
```
First run creates `.env`. Stop with Ctrl+C, edit `.env` (add `ANTHROPIC_API_KEY`, Adzuna keys), run `npm run local` again.
Data is kept in `.data/`. (Needs Node 20+. Not for production – use the setup below there.)

### Standard setup

```bash
cp .env.example .env            # fill in at least ANTHROPIC_API_KEY and AUTH_SECRET
docker compose up -d db         # PostgreSQL 16   (or use your own Postgres)
npm install
npm run db:migrate              # creates / updates the schema (idempotent)
npm run dev                     # http://localhost:3000
```

Production: `docker compose up --build` (runs migrations, then `next start`).
`npm run build && npm start` also works anywhere Node 20+ and Postgres are available.

Sign up at `/register` → you become the workspace **owner** with a 14-day trial (25 leads).

### Tests
```bash
npm run typecheck
npm test            # unit tests + integration tests (needs the Postgres from DATABASE_URL)
```
The integration tests mock the outside network (job boards, websites, AI) and verify the real pipeline,
database, dedupe, quota and approval rules.

---

### Free hosting on Render (one click)
1. Push this folder to a GitHub repo. 2. Render → **New → Blueprint** → select the repo (uses `render.yaml`). 3. Add `ANTHROPIC_API_KEY`, `ADZUNA_APP_ID/KEY` and set `APP_URL` to the https URL Render gives you.
Free tier sleeps when idle and the free database expires after ~30 days – fine for testing, upgrade for real customers.

---

## 2. Architecture

```
┌──────────────────────────────── Browser ────────────────────────────────┐
│ Next.js App Router (React 19, Tailwind)                                  │
│  /            landing + pricing        /app/office   3D isometric office │
│  /login /register                      /app/leads    discovery + table   │
│  /app         dashboard & analytics    /app/pipeline Kanban (drag & drop)│
│  /app/outreach approval queue          /app/settings plan/team/profile   │
└───────────────┬──────────────────────────────────────────────────────────┘
                │ JSON over HTTPS (httpOnly session cookie)
┌───────────────▼──────────────────── Node.js (Next route handlers) ───────┐
│ src/app/api/**   thin HTTP layer: auth → role check → zod validation     │
│ src/lib          db, auth (JWT + bcrypt), ai client, SSRF-safe http      │
│ src/server       domain logic                                            │
│   pipeline.ts    AI Manager: orchestrates the 17 agents                  │
│   sources/       Arbeitnow · Remotive · Adzuna adapters                  │
│   websites.ts    site verification, audit, public e-mail extraction      │
│   scoring.ts     transparent 0–100 lead score                            │
│   outreach.ts    AI drafts → approve → send / mark sent                  │
│   jobs.ts        DB-backed queue (FOR UPDATE SKIP LOCKED) + worker       │
└───────────────┬───────────────────────────────┬──────────────────────────┘
                │ SQL (pg)                       │ HTTPS
        ┌───────▼────────┐        ┌──────────────▼───────────────────────────┐
        │ PostgreSQL 16  │        │ Anthropic API · Adzuna · Brave · Hunter  │
        │ db/schema.sql  │        │ SMTP · Stripe (all optional / pluggable) │
        └────────────────┘        └──────────────────────────────────────────┘
```

**Data model** (`db/schema.sql`): `orgs`, `users` (roles) · `leads` (+ `lead_events` history, `reminders`) ·
`outreach` (drafts/approvals) · `suppressions` (opt-outs) · `agent_activity` + `agent_messages` (live office,
task history) · `discovery_runs` · `jobs` (queue) · `usage` (plan quotas). Every table is scoped by `org_id`.

**Roles:** `owner` > `admin` > `sales` > `viewer` (viewer is read-only; only owner manages billing).

### The 17 agents
| # | Agent | What it really does |
|---|-------|---------------------|
| 1 | Lead Finder | Queries job-board APIs (Arbeitnow, Remotive, Adzuna) with your filters |
| 2 | LinkedIn Research | Reads LinkedIn **company URLs the company itself publishes**; prepares people-search links for a human. No scraping |
| 3 | Company Research | AI profile built only from collected evidence (unknown ⇒ null) |
| 4 | Website Analyzer | Finds & **verifies** the official site, honours robots.txt, audits for outdated signals |
| 5 | Requirement Detection | Maps posts/site to the 14 service categories + tech stack |
| 6 | Contact Research | Public business e-mails from the company's own pages; optional Hunter.io |
| 7 | Lead Qualification | Score 0–100 with breakdown (+ bounded AI adjustment) |
| 8 | Competitor Research | AI-suggested competitors / gaps (labelled "verify") |
| 9 | Decision Maker | Suggested roles, people named on the team page, LinkedIn search links |
| 10 | Email Generation | Personalised e-mail draft + opt-out footer |
| 11 | LinkedIn Outreach | Connection note (≤300 chars) and follow-up; a human sends them |
| 12 | Follow-up | Follow-up draft + reminder |
| 13 | Proposal Generator | Markdown proposal; pricing left to a human |
| 14 | Meeting Coordination | Meeting request using your availability |
| 15 | CRM Management | De-duplication, status, history, source retention |
| 16 | Sales Analytics | Funnel, trends, source quality (dashboard) |
| 17 | AI Manager | Plans each run, delegates to agents, collects their reports |

Each agent writes `agent_activity` rows (working → completed/failed) and reports results to the Manager through
`agent_messages`. The 3D office reads those tables every 3 s, so **what you see is what actually happens**.

### Lead scoring (`src/server/scoring.ts`)
Development demand 30 · Service fit 20 · Technology match 10 · Verified website 10 · Public contact 10 ·
Company size 10 · Remote-friendly 5 · Freshness 5 · Website opportunity 5 · AI adjustment ±10.
Bands: **80–100 High · 60–79 Medium · 40–59 Low · <40 Needs further research.**

---

## 3. Where leads come from (and what you must configure)

| Source | Key needed | Notes |
|--------|-----------|-------|
| Arbeitnow API | none | Free public job board, Germany/EU focus |
| Remotive API | none | Remote jobs. Check their API terms (attribution, request limits) and run discovery sparingly |
| Adzuna API | `ADZUNA_APP_ID/KEY` | **Best for country + city search** (free tier) |
| Brave Search | `BRAVE_API_KEY` | Finds the official website of a company |
| Hunter.io | `HUNTER_API_KEY` | Licensed public business e-mails |

Companies **hiring developers** are the primary demand signal. Staffing agencies are filtered out.
Adding another source = one adapter in `src/server/sources/index.ts` (implement `fetch()` returning `Posting[]`).
An authorised LinkedIn / Sales Navigator / Apollo integration can be added the same way — LinkedIn has no
public lead-search API, so scraping it is deliberately **not** implemented.

**Budget range** in the discovery form is stored as your target preference; job posts rarely publish budgets,
so Easy2Leads does not guess one for a lead.

---

## 4. Compliance & safety built in
- **Human approval** before anything leaves the system (`draft → approved → sent`); LinkedIn/documents are sent
  by a person (“Mark as sent”).
- Opt-out footer + postal address on every e-mail, suppression list checked before sending, `List-Unsubscribe` header.
- robots.txt respected; SSRF-safe fetcher (blocks private IPs, validates every redirect); size/time limits.
- Only **public business** contact data, with the page where it was found stored on the lead.
- bcrypt passwords, signed httpOnly session cookies, rate-limited auth, role checks on every route,
  zod validation, CSV export hardened against formula injection, Stripe webhook signature verification.
- You remain responsible for GDPR / CAN-SPAM / CASL compliance of your campaigns (lawful basis, honouring opt-outs).

## 5. Scaling notes
- Stateless web tier; run several instances – the job queue uses `SKIP LOCKED`, so workers never double-process.
  Set `DISABLE_WORKER=1` on web-only instances and run extra instances as workers.
- The in-memory login rate limiter is per-process; put a shared limiter (Redis/edge) in front when scaling out.
- Add a managed Postgres, set `AUTH_SECRET`, `APP_URL` (https) and run behind TLS.

## 6. Roadmap ideas
Email-reply tracking (IMAP), calendar booking links, Apollo/Crunchbase adapters, per-org API keys,
webhooks/Zapier, multi-pipeline support, SSO.
