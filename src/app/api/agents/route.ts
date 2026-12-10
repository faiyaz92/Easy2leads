import { route } from "@/lib/api";
import { q } from "@/lib/db";
import { agentStates } from "@/server/agentState";

export const GET = route({}, async (_req, s) => {
  const [states, messages, run] = await Promise.all([
    agentStates(s.orgId),
    q("SELECT id, from_agent, to_agent, content, created_at FROM agent_messages WHERE org_id=$1 ORDER BY id DESC LIMIT 30", [s.orgId]),
    q("SELECT id, status, params, stats, created_at FROM discovery_runs WHERE org_id=$1 ORDER BY created_at DESC LIMIT 1", [s.orgId]),
  ]);
  return { states, messages, latestRun: run[0] ?? null };
});
