import { q, q1 } from "@/lib/db";
import { AGENTS } from "@/lib/agents";
import { PIPELINE } from "@/lib/constants";

export async function dashboard(orgId: string) {
  const totals = await q1<any>(
    `SELECT count(*)::int total,
            count(*) FILTER (WHERE score >= 60)::int qualified,
            count(*) FILTER (WHERE score >= 80)::int high,
            count(*) FILTER (WHERE status='interested')::int interested,
            count(*) FILTER (WHERE status='meeting_scheduled')::int meetings,
            count(*) FILTER (WHERE status='converted')::int converted
     FROM leads WHERE org_id=$1`, [orgId]);
  const out = await q1<any>(
    `SELECT count(*) FILTER (WHERE status='draft')::int drafts,
            count(*) FILTER (WHERE kind='proposal')::int proposals,
            count(*) FILTER (WHERE status='sent')::int sent
     FROM outreach WHERE org_id=$1`, [orgId]);

  const perDay = await q<{ d: string; n: number; qn: number }>(
    `SELECT to_char(g.d, 'YYYY-MM-DD') d, COALESCE(c.n,0)::int n, COALESCE(c.qn,0)::int qn
     FROM generate_series(current_date - 29, current_date, '1 day') g(d)
     LEFT JOIN (SELECT discovered_at::date d, count(*) n, count(*) FILTER (WHERE score>=60) qn FROM leads WHERE org_id=$1 GROUP BY 1) c ON c.d = g.d::date
     ORDER BY g.d`, [orgId]);

  const byStatus = await q<{ status: string; n: number }>("SELECT status, count(*)::int n FROM leads WHERE org_id=$1 GROUP BY 1", [orgId]);
  const bySource = await q<{ source: string; n: number; avg: number }>("SELECT source, count(*)::int n, round(avg(score))::int avg FROM leads WHERE org_id=$1 GROUP BY 1 ORDER BY n DESC", [orgId]);
  const byCategory = await q<{ category: string; n: number }>("SELECT c category, count(*)::int n FROM leads, unnest(categories) c WHERE org_id=$1 GROUP BY 1 ORDER BY n DESC LIMIT 8", [orgId]);
  const bands = await q1<any>(
    `SELECT count(*) FILTER (WHERE score>=80)::int high, count(*) FILTER (WHERE score>=60 AND score<80)::int medium,
            count(*) FILTER (WHERE score>=40 AND score<60)::int low, count(*) FILTER (WHERE score<40 OR score IS NULL)::int research FROM leads WHERE org_id=$1`, [orgId]);

  const stMap = Object.fromEntries(byStatus.map((s) => [s.status, s.n]));
  const funnelKeys = ["new_lead", "qualified", "contacted", "interested", "meeting_scheduled", "proposal_sent", "negotiation", "converted"];
  // cumulative funnel: a lead in a later stage has passed the earlier ones
  const order = PIPELINE.map((p) => p.key as string).filter((k) => k !== "not_interested");
  const funnel = funnelKeys.map((k) => ({ key: k, label: PIPELINE.find((p) => p.key === k)!.label, n: order.filter((o) => order.indexOf(o) >= order.indexOf(k)).reduce((s, o) => s + (stMap[o] ?? 0), 0) }));

  const agents = await q<{ agent_key: string; status: string; n: number }>(
    "SELECT agent_key, status, count(*)::int n FROM agent_activity WHERE org_id=$1 AND started_at > now() - interval '24 hours' GROUP BY 1,2", [orgId]);
  const agentSummary = AGENTS.map((a) => {
    const rows = agents.filter((x) => x.agent_key === a.key);
    return { key: a.key, working: rows.find((r) => r.status === "working")?.n ?? 0, completed: rows.find((r) => r.status === "completed")?.n ?? 0, failed: rows.find((r) => r.status === "failed")?.n ?? 0 };
  });

  const reminders = await q<any>(
    `SELECT r.id, r.text, r.due_at, r.lead_id, l.company_name FROM reminders r JOIN leads l ON l.id=r.lead_id
     WHERE r.org_id=$1 AND NOT r.done AND r.due_at < now() + interval '3 days' ORDER BY r.due_at LIMIT 6`, [orgId]);

  const conv = totals.total ? Math.round((totals.converted / totals.total) * 1000) / 10 : 0;
  return { totals: { ...totals, ...out, conversionRate: conv }, perDay, bands, bySource, byCategory, funnel, agentSummary, reminders };
}
