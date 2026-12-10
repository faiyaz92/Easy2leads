import { route, HttpError } from "@/lib/api";
import { q } from "@/lib/db";
import { AGENT_BY_KEY } from "@/lib/agents";

export const GET = route<{ key: string }>({}, async (_req, s, ctx) => {
  const { key } = await ctx.params;
  if (!(key in AGENT_BY_KEY)) throw new HttpError(404, "Agent not found");
  const history = await q(
    `SELECT a.id, a.task, a.status, a.result, a.started_at, a.finished_at, a.lead_id, l.company_name
     FROM agent_activity a LEFT JOIN leads l ON l.id=a.lead_id WHERE a.org_id=$1 AND a.agent_key=$2 ORDER BY a.started_at DESC LIMIT 25`, [s.orgId, key]);
  const leads = await q(
    `SELECT DISTINCT ON (l.id) l.id, l.company_name, l.score, l.status FROM agent_activity a JOIN leads l ON l.id=a.lead_id
     WHERE a.org_id=$1 AND a.agent_key=$2 ORDER BY l.id, a.started_at DESC LIMIT 100`, [s.orgId, key]);
  leads.sort((a: any, b: any) => (b.score ?? -1) - (a.score ?? -1));
  const messages = await q("SELECT id, from_agent, to_agent, content, created_at FROM agent_messages WHERE org_id=$1 AND (from_agent=$2 OR to_agent=$2) ORDER BY id DESC LIMIT 15", [s.orgId, key]);
  return { history, leads: leads.slice(0, 12), assignedCount: leads.length, messages };
});
