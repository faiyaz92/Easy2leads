-- Easy2Leads – PostgreSQL schema (idempotent)
CREATE EXTENSION IF NOT EXISTS pgcrypto;

CREATE TABLE IF NOT EXISTS orgs (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name          text NOT NULL,
  plan          text NOT NULL DEFAULT 'trial',          -- trial | starter | growth | scale
  trial_ends_at timestamptz NOT NULL DEFAULT now() + interval '14 days',
  stripe_customer_id text,
  stripe_subscription_id text,
  profile       jsonb NOT NULL DEFAULT '{}'::jsonb,     -- company profile used by outreach agents
  created_at    timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS users (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id        uuid NOT NULL REFERENCES orgs(id) ON DELETE CASCADE,
  email         text NOT NULL UNIQUE,
  name          text NOT NULL,
  password_hash text NOT NULL,
  role          text NOT NULL DEFAULT 'sales',          -- owner | admin | sales | viewer
  created_at    timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS users_org_idx ON users(org_id);

CREATE TABLE IF NOT EXISTS leads (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id          uuid NOT NULL REFERENCES orgs(id) ON DELETE CASCADE,
  dedupe_key      text NOT NULL,                        -- domain or normalised company name
  company_name    text NOT NULL,
  website         text,
  industry        text,
  country         text,
  city            text,
  company_size    text,
  description     text,
  public_email    text,
  email_source    text,                                 -- page URL where the e-mail was found
  contact_name    text,
  contact_title   text,
  contact_source  text,
  linkedin_url    text,
  requirements    text[] NOT NULL DEFAULT '{}',
  categories      text[] NOT NULL DEFAULT '{}',         -- e.g. Web Application Development
  tech            text[] NOT NULL DEFAULT '{}',
  project_type    text,
  remote          boolean,
  budget_hint     text,
  score           int,
  score_breakdown jsonb NOT NULL DEFAULT '{}'::jsonb,
  source          text NOT NULL,                        -- arbeitnow | remotive | adzuna | manual | import
  source_url      text,
  evidence        jsonb NOT NULL DEFAULT '[]'::jsonb,   -- [{kind,title,url,snippet,at}]
  verification    text NOT NULL DEFAULT 'unverified',   -- unverified | website_verified | contact_verified
  status          text NOT NULL DEFAULT 'new_lead',
  research        jsonb NOT NULL DEFAULT '{}'::jsonb,   -- company/competitor/decision-maker notes
  discovered_at   timestamptz NOT NULL DEFAULT now(),
  updated_at      timestamptz NOT NULL DEFAULT now(),
  UNIQUE (org_id, dedupe_key)
);
CREATE INDEX IF NOT EXISTS leads_org_status_idx ON leads(org_id, status);
CREATE INDEX IF NOT EXISTS leads_org_score_idx ON leads(org_id, score DESC NULLS LAST);

CREATE TABLE IF NOT EXISTS lead_events (
  id         bigserial PRIMARY KEY,
  org_id     uuid NOT NULL REFERENCES orgs(id) ON DELETE CASCADE,
  lead_id    uuid NOT NULL REFERENCES leads(id) ON DELETE CASCADE,
  user_id    uuid REFERENCES users(id) ON DELETE SET NULL,
  agent_key  text,
  type       text NOT NULL,                             -- created | status | note | outreach | score | research
  message    text NOT NULL,
  meta       jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS lead_events_lead_idx ON lead_events(lead_id, created_at DESC);

CREATE TABLE IF NOT EXISTS reminders (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id     uuid NOT NULL REFERENCES orgs(id) ON DELETE CASCADE,
  lead_id    uuid NOT NULL REFERENCES leads(id) ON DELETE CASCADE,
  user_id    uuid REFERENCES users(id) ON DELETE SET NULL,
  text       text NOT NULL,
  due_at     timestamptz NOT NULL,
  done       boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS reminders_due_idx ON reminders(org_id, done, due_at);

CREATE TABLE IF NOT EXISTS outreach (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id      uuid NOT NULL REFERENCES orgs(id) ON DELETE CASCADE,
  lead_id     uuid NOT NULL REFERENCES leads(id) ON DELETE CASCADE,
  kind        text NOT NULL,   -- email | linkedin_connect | linkedin_followup | followup | proposal | meeting_request
  channel     text NOT NULL,   -- email | linkedin | document
  subject     text,
  body        text NOT NULL,
  to_email    text,
  status      text NOT NULL DEFAULT 'draft',  -- draft | approved | sent | rejected | failed
  created_by_agent text,
  approved_by uuid REFERENCES users(id) ON DELETE SET NULL,
  approved_at timestamptz,
  sent_at     timestamptz,
  error       text,
  created_at  timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS outreach_org_status_idx ON outreach(org_id, status);

CREATE TABLE IF NOT EXISTS suppressions (
  org_id uuid NOT NULL REFERENCES orgs(id) ON DELETE CASCADE,
  email  text NOT NULL,
  reason text,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (org_id, email)
);

-- Live workforce state & history
CREATE TABLE IF NOT EXISTS agent_activity (
  id          bigserial PRIMARY KEY,
  org_id      uuid NOT NULL REFERENCES orgs(id) ON DELETE CASCADE,
  agent_key   text NOT NULL,
  run_id      uuid,
  lead_id     uuid REFERENCES leads(id) ON DELETE SET NULL,
  task        text NOT NULL,
  status      text NOT NULL DEFAULT 'working',          -- working | completed | failed
  result      text,
  started_at  timestamptz NOT NULL DEFAULT now(),
  finished_at timestamptz
);
CREATE INDEX IF NOT EXISTS agent_activity_idx ON agent_activity(org_id, agent_key, started_at DESC);

CREATE TABLE IF NOT EXISTS agent_messages (
  id         bigserial PRIMARY KEY,
  org_id     uuid NOT NULL REFERENCES orgs(id) ON DELETE CASCADE,
  run_id     uuid,
  from_agent text NOT NULL,
  to_agent   text NOT NULL,
  content    text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS agent_messages_idx ON agent_messages(org_id, created_at DESC);

CREATE TABLE IF NOT EXISTS discovery_runs (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id     uuid NOT NULL REFERENCES orgs(id) ON DELETE CASCADE,
  user_id    uuid REFERENCES users(id) ON DELETE SET NULL,
  params     jsonb NOT NULL,
  status     text NOT NULL DEFAULT 'queued',            -- queued | running | completed | failed
  stats      jsonb NOT NULL DEFAULT '{}'::jsonb,
  error      text,
  created_at timestamptz NOT NULL DEFAULT now(),
  finished_at timestamptz
);

-- Background jobs (DB-backed queue, SKIP LOCKED)
CREATE TABLE IF NOT EXISTS jobs (
  id         bigserial PRIMARY KEY,
  org_id     uuid REFERENCES orgs(id) ON DELETE CASCADE,
  type       text NOT NULL,
  payload    jsonb NOT NULL DEFAULT '{}'::jsonb,
  status     text NOT NULL DEFAULT 'queued',            -- queued | running | done | failed
  attempts   int NOT NULL DEFAULT 0,
  max_attempts int NOT NULL DEFAULT 2,
  error      text,
  run_at     timestamptz NOT NULL DEFAULT now(),
  locked_at  timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  finished_at timestamptz
);
CREATE INDEX IF NOT EXISTS jobs_queue_idx ON jobs(status, run_at);

-- Monthly lead usage for plan quotas
CREATE TABLE IF NOT EXISTS usage (
  org_id uuid NOT NULL REFERENCES orgs(id) ON DELETE CASCADE,
  month  text NOT NULL,                                 -- YYYY-MM
  leads  int NOT NULL DEFAULT 0,
  ai_calls int NOT NULL DEFAULT 0,
  PRIMARY KEY (org_id, month)
);
