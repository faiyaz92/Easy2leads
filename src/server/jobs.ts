import { q, q1 } from "@/lib/db";

type Handler = (payload: any, job: { id: number; org_id: string | null }) => Promise<void>;

const handlers: Record<string, Handler> = {
  async discovery(payload) {
    const { runDiscovery } = await import("./pipeline");
    await runDiscovery(payload.runId);
  },
  async deep_research(payload, job) {
    const { deepResearchLead } = await import("./pipeline");
    await deepResearchLead({ orgId: job.org_id!, userId: payload.userId }, payload.leadId);
  },
};

export async function enqueue(type: keyof typeof handlers, orgId: string, payload: Record<string, unknown>, delaySeconds = 0) {
  const row = await q1<{ id: string }>("INSERT INTO jobs(org_id, type, payload, run_at) VALUES ($1,$2,$3, now() + ($4 || ' seconds')::interval) RETURNING id", [orgId, type, JSON.stringify(payload), String(delaySeconds)]);
  return Number(row!.id);
}

async function claim() {
  return q1<{ id: number; org_id: string | null; type: string; payload: any; attempts: number; max_attempts: number }>(
    `UPDATE jobs SET status='running', locked_at=now(), attempts=attempts+1
     WHERE id = (SELECT id FROM jobs WHERE status='queued' AND run_at <= now() ORDER BY run_at, id FOR UPDATE SKIP LOCKED LIMIT 1)
     RETURNING id, org_id, type, payload, attempts, max_attempts`,
  );
}

async function work() {
  const job = await claim();
  if (!job) return false;
  const h = handlers[job.type];
  try {
    if (!h) throw new Error(`Unknown job type ${job.type}`);
    await h(job.payload, job);
    await q("UPDATE jobs SET status='done', finished_at=now(), error=NULL WHERE id=$1", [job.id]);
  } catch (e) {
    const msg = (e as Error).message?.slice(0, 500) ?? "error";
    const retry = job.attempts < job.max_attempts && job.type !== "discovery";
    await q("UPDATE jobs SET status=$2, error=$3, finished_at=now(), run_at = now() + interval '30 seconds' WHERE id=$1", [job.id, retry ? "queued" : "failed", msg]);
    if (job.type === "discovery" && !retry) await q("UPDATE discovery_runs SET status='failed', error=$2, finished_at=now() WHERE id=$1 AND status IN ('queued','running')", [job.payload.runId, msg]);
  }
  return true;
}

const g = globalThis as unknown as { __e2lWorker?: boolean };

/** Starts the in-process worker (idempotent). For scale-out, run another instance of the app – SKIP LOCKED keeps jobs exclusive. */
export function startWorker(concurrency = 2) {
  if (g.__e2lWorker) return;
  g.__e2lWorker = true;
  // recover jobs that were running when the process died
  q("UPDATE jobs SET status='queued' WHERE status='running' AND locked_at < now() - interval '15 minutes'").catch(() => {});
  q("UPDATE discovery_runs SET status='failed', error='Interrupted by a server restart' WHERE status='running' AND created_at < now() - interval '30 minutes'").catch(() => {});
  for (let i = 0; i < concurrency; i++) {
    const loop = async () => {
      for (;;) {
        try {
          const did = await work();
          if (!did) await new Promise((r) => setTimeout(r, 2000));
        } catch {
          await new Promise((r) => setTimeout(r, 5000));
        }
      }
    };
    loop();
  }
  console.log(`[easy2leads] job worker started (${concurrency} lanes)`);
}
