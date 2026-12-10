import { q } from "@/lib/db";
import { AGENTS } from "@/lib/agents";

export type LiveStatus = "working" | "completed" | "idle";

export async function agentStates(orgId: string) {
  const working = await q<any>(
    `SELECT DISTINCT ON (agent_key) agent_key, id, task, lead_id, started_at FROM agent_activity
     WHERE org_id=$1 AND status='working' AND started_at > now() - interval '10 minutes' ORDER BY agent_key, started_at DESC`, [orgId]);
  const workingCount = await q<{ agent_key: string; n: number }>(
    "SELECT agent_key, count(*)::int n FROM agent_activity WHERE org_id=$1 AND status='working' AND started_at > now() - interval '10 minutes' GROUP BY 1", [orgId]);
  const latest = await q<any>(
    `SELECT DISTINCT ON (agent_key) agent_key, task, status, result, finished_at, lead_id FROM agent_activity
     WHERE org_id=$1 AND status <> 'working' ORDER BY agent_key, started_at DESC`, [orgId]);
  const stats = await q<{ agent_key: string; done: number; failed: number }>(
    `SELECT agent_key, count(*) FILTER (WHERE status='completed')::int done, count(*) FILTER (WHERE status='failed')::int failed
     FROM agent_activity WHERE org_id=$1 GROUP BY 1`, [orgId]);

  return AGENTS.map((a) => {
    const w = working.find((x) => x.agent_key === a.key);
    const l = latest.find((x) => x.agent_key === a.key);
    const s = stats.find((x) => x.agent_key === a.key);
    const recentlyDone = l?.finished_at && Date.now() - new Date(l.finished_at).getTime() < 45_000 && l.status === "completed";
    const status: LiveStatus = w ? "working" : recentlyDone ? "completed" : "idle";
    return {
      key: a.key,
      status,
      currentTask: w?.task ?? null,
      queued: workingCount.find((x) => x.agent_key === a.key)?.n ?? 0,
      lastTask: l ? { task: l.task, status: l.status, result: l.result, at: l.finished_at } : null,
      completedCount: s?.done ?? 0,
      failedCount: s?.failed ?? 0,
    };
  });
}
