import { q, q1 } from "@/lib/db";
import type { AgentKey } from "@/lib/agents";

export interface Ctx {
  orgId: string;
  runId?: string | null;
  userId?: string | null;
}

export async function startTask(ctx: Ctx, agent: AgentKey, task: string, leadId?: string | null): Promise<number> {
  const row = await q1<{ id: string }>(
    "INSERT INTO agent_activity(org_id, agent_key, run_id, lead_id, task) VALUES ($1,$2,$3,$4,$5) RETURNING id",
    [ctx.orgId, agent, ctx.runId ?? null, leadId ?? null, task.slice(0, 300)],
  );
  return Number(row!.id);
}

export async function finishTask(id: number, status: "completed" | "failed", result: string) {
  await q("UPDATE agent_activity SET status=$2, result=$3, finished_at=now() WHERE id=$1", [id, status, result.slice(0, 600)]);
}

export async function say(ctx: Ctx, from: AgentKey, to: AgentKey, content: string) {
  await q("INSERT INTO agent_messages(org_id, run_id, from_agent, to_agent, content) VALUES ($1,$2,$3,$4,$5)", [
    ctx.orgId, ctx.runId ?? null, from, to, content.slice(0, 500),
  ]);
}

/**
 * Runs `fn` as a visible agent task. The agent shows as "working" in the office while it runs,
 * the result is reported to the AI Manager, and failures are recorded instead of lost.
 */
export async function runTask<T>(
  ctx: Ctx,
  agent: AgentKey,
  task: string,
  fn: () => Promise<{ value: T; summary: string }>,
  opts: { leadId?: string | null; report?: boolean } = {},
): Promise<T | undefined> {
  const id = await startTask(ctx, agent, task, opts.leadId);
  try {
    const { value, summary } = await fn();
    await finishTask(id, "completed", summary);
    if (opts.report !== false && agent !== "ai_manager") await say(ctx, agent, "ai_manager", summary);
    return value;
  } catch (e) {
    const msg = (e as Error).message || "Unknown error";
    await finishTask(id, "failed", msg);
    if (opts.report !== false && agent !== "ai_manager") await say(ctx, agent, "ai_manager", `⚠ ${task} failed: ${msg}`);
    return undefined;
  }
}
