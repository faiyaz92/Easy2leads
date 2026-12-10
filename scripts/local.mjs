// One-command local mode: embedded PostgreSQL + Easy2Leads. No Docker or separate database needed.
//   npm run local
import { existsSync, mkdirSync, readFileSync, writeFileSync, copyFileSync } from "node:fs";
import { spawn, spawnSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import EmbeddedPostgres from "embedded-postgres";
import pg from "pg";

const PORT = 54329;
const DIR = ".data/pg";
const URL = `postgres://postgres:postgres@localhost:${PORT}/easy2leads`;
mkdirSync(".data", { recursive: true });

// 1. .env (created once, never overwritten)
if (!existsSync(".env")) {
  copyFileSync(".env.example", ".env");
  let env = readFileSync(".env", "utf8")
    .replace(/^AUTH_SECRET=.*$/m, `AUTH_SECRET=${randomBytes(36).toString("base64url")}`);
  writeFileSync(".env", env);
  console.log("• Created .env  → open it and paste your ANTHROPIC_API_KEY (and ADZUNA keys) for real lead discovery.");
}
const env = Object.fromEntries(readFileSync(".env", "utf8").split(/\r?\n/).filter((l) => /^[A-Z_]+=/.test(l)).map((l) => [l.slice(0, l.indexOf("=")), l.slice(l.indexOf("=") + 1).replace(/^"|"$/g, "")]));

// 2. database
const db = new EmbeddedPostgres({ databaseDir: DIR, user: "postgres", password: "postgres", port: PORT, persistent: true });
const fresh = !existsSync(`${DIR}/PG_VERSION`);
if (fresh) await db.initialise();
await db.start();
if (fresh) await db.createDatabase("easy2leads");
const c = new pg.Client({ connectionString: URL });
await c.connect();
await c.query(readFileSync("db/schema.sql", "utf8"));
await c.end();
console.log("• Database ready");

// 3. app
const childEnv = { ...process.env, ...env, DATABASE_URL: URL, APP_URL: env.APP_URL || "http://localhost:3000", NODE_ENV: "production" };
if (!existsSync(".next/BUILD_ID")) {
  console.log("• Building the app (first run only, ~1 minute)…");
  const r = spawnSync("npx", ["next", "build"], { stdio: "inherit", env: childEnv, shell: process.platform === "win32" });
  if (r.status !== 0) { await db.stop(); process.exit(1); }
}
console.log("\n  ➜ Easy2Leads is running at http://localhost:3000   (Ctrl+C to stop)\n");
const app = spawn("npx", ["next", "start"], { stdio: "inherit", env: childEnv, shell: process.platform === "win32" });
const stop = async () => { app.kill(); await db.stop().catch(() => {}); process.exit(0); };
process.on("SIGINT", stop);
process.on("SIGTERM", stop);
app.on("exit", stop);
