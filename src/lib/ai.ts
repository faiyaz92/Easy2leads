import { q } from "./db";

export class AiNotConfigured extends Error {
  constructor() {
    super("AI is not configured. Add ANTHROPIC_API_KEY on the server to enable research, scoring and outreach generation.");
  }
}

export const aiConfigured = () => !!process.env.ANTHROPIC_API_KEY;

interface AskOpts {
  system: string;
  user: string;
  maxTokens?: number;
  orgId?: string;
  temperature?: number;
}

export async function ask({ system, user, maxTokens = 1500, orgId, temperature = 0.3 }: AskOpts): Promise<string> {
  const key = process.env.ANTHROPIC_API_KEY;
  if (!key) throw new AiNotConfigured();
  const model = process.env.ANTHROPIC_MODEL || "claude-sonnet-5-5";

  let lastErr: unknown;
  for (let attempt = 0; attempt < 3; attempt++) {
    const ctl = new AbortController();
    const t = setTimeout(() => ctl.abort(), 60_000);
    try {
      const res = await fetch("https://api.anthropic.com/v1/messages", {
        method: "POST",
        signal: ctl.signal,
        headers: { "x-api-key": key, "anthropic-version": "2023-06-01", "content-type": "application/json" },
        body: JSON.stringify({ model, max_tokens: maxTokens, temperature, system, messages: [{ role: "user", content: user }] }),
      });
      if (res.status === 429 || res.status >= 500) {
        lastErr = new Error(`AI provider returned ${res.status}`);
        await new Promise((r) => setTimeout(r, 1500 * (attempt + 1)));
        continue;
      }
      if (!res.ok) {
        const t = await res.text();
        throw new Error(`AI request failed (${res.status}): ${t.slice(0, 200)}`);
      }
      const data = (await res.json()) as { content?: { type: string; text?: string }[] };
      const text = (data.content ?? []).filter((c) => c.type === "text").map((c) => c.text).join("");
      if (orgId) {
        const month = new Date().toISOString().slice(0, 7);
        q("INSERT INTO usage(org_id, month, ai_calls) VALUES ($1,$2,1) ON CONFLICT (org_id, month) DO UPDATE SET ai_calls = usage.ai_calls + 1", [orgId, month]).catch(() => {});
      }
      return text;
    } catch (e) {
      lastErr = e;
      if ((e as Error).name === "AbortError") lastErr = new Error("AI request timed out");
    } finally {
      clearTimeout(t);
    }
  }
  throw lastErr instanceof Error ? lastErr : new Error("AI request failed");
}

/** Ask for strict JSON and parse it (tolerates ```json fences / leading prose). */
export async function askJson<T = any>(opts: AskOpts): Promise<T> {
  const text = await ask({ ...opts, system: opts.system + "\n\nRespond with a single valid JSON object only. No markdown, no commentary." });
  return parseJsonLoose<T>(text);
}

export function parseJsonLoose<T = any>(text: string): T {
  const cleaned = text.replace(/```json|```/gi, "").trim();
  try {
    return JSON.parse(cleaned) as T;
  } catch {
    const s = cleaned.indexOf("{");
    const e = cleaned.lastIndexOf("}");
    if (s >= 0 && e > s) return JSON.parse(cleaned.slice(s, e + 1)) as T;
    throw new Error("AI returned an unreadable response");
  }
}
