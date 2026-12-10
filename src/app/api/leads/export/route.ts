import { route } from "@/lib/api";
import { q } from "@/lib/db";
import { statusLabel, VERIFICATION_LABEL } from "@/lib/constants";

const esc = (v: unknown) => {
  let s = v == null ? "" : Array.isArray(v) ? v.join("; ") : String(v);
  if (/^[=+\-@]/.test(s)) s = "'" + s; // neutralise spreadsheet formula injection
  return `"${s.replace(/"/g, '""')}"`;
};

export const GET = route({ role: "sales" }, async (_req, s) => {
  const rows = await q("SELECT * FROM leads WHERE org_id=$1 ORDER BY score DESC NULLS LAST", [s.orgId]);
  const head = ["Company", "Website", "Industry", "Country", "Description", "Public Email", "Email Source", "Contact", "Contact Title", "LinkedIn", "Requirements", "Project Type", "Score", "Source", "Source URL", "Verification", "Status", "Discovered"];
  const lines = [head.map(esc).join(",")];
  for (const r of rows) {
    lines.push([r.company_name, r.website, r.industry, r.country, r.description, r.public_email, r.email_source, r.contact_name, r.contact_title, r.linkedin_url, r.requirements, r.project_type, r.score, r.source, r.source_url, VERIFICATION_LABEL[r.verification] ?? r.verification, statusLabel(r.status), new Date(r.discovered_at).toISOString().slice(0, 10)].map(esc).join(","));
  }
  return new Response(lines.join("\r\n"), { headers: { "content-type": "text/csv; charset=utf-8", "content-disposition": 'attachment; filename="easy2leads-export.csv"' } });
});
