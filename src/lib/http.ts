import { lookup } from "node:dns/promises";
import net from "node:net";

export const BOT_UA = "Easy2LeadsBot/1.0 (+business research; respects robots.txt)";

function isPrivateIp(ip: string): boolean {
  if (net.isIPv4(ip)) {
    const [a, b] = ip.split(".").map(Number);
    return (
      a === 10 || a === 127 || a === 0 ||
      (a === 169 && b === 254) ||
      (a === 172 && b >= 16 && b <= 31) ||
      (a === 192 && b === 168) ||
      (a === 100 && b >= 64 && b <= 127)
    );
  }
  const l = ip.toLowerCase();
  return l === "::1" || l.startsWith("fc") || l.startsWith("fd") || l.startsWith("fe80") || l.startsWith("::ffff:127.") || l.startsWith("::ffff:10.");
}

/** Blocks SSRF: only public http(s) hosts. */
export async function assertPublicUrl(raw: string): Promise<URL> {
  const u = new URL(raw);
  if (u.protocol !== "https:" && u.protocol !== "http:") throw new Error("Only http(s) URLs are allowed");
  if (u.username || u.password) throw new Error("Credentials in URL not allowed");
  const host = u.hostname;
  if (net.isIP(host)) {
    if (isPrivateIp(host)) throw new Error("Private address blocked");
  } else {
    if (host === "localhost" || host.endsWith(".local") || host.endsWith(".internal")) throw new Error("Private host blocked");
    const addrs = await lookup(host, { all: true });
    if (addrs.some((a) => isPrivateIp(a.address))) throw new Error("Private address blocked");
  }
  return u;
}

export interface FetchTextOpts {
  timeoutMs?: number;
  maxBytes?: number;
  headers?: Record<string, string>;
}

/** Fetch a public web page as text with timeout, size cap, manual redirects (each hop re-validated). */
export async function fetchText(url: string, opts: FetchTextOpts = {}): Promise<{ url: string; status: number; text: string; contentType: string }> {
  const { timeoutMs = 12000, maxBytes = 1_500_000, headers = {} } = opts;
  let current = url;
  for (let hop = 0; hop < 4; hop++) {
    await assertPublicUrl(current);
    const ctl = new AbortController();
    const t = setTimeout(() => ctl.abort(), timeoutMs);
    try {
      const res = await fetch(current, {
        redirect: "manual",
        signal: ctl.signal,
        headers: { "user-agent": BOT_UA, accept: "text/html,application/xhtml+xml,text/plain;q=0.9,*/*;q=0.5", ...headers },
      });
      if (res.status >= 300 && res.status < 400 && res.headers.get("location")) {
        current = new URL(res.headers.get("location")!, current).toString();
        continue;
      }
      const contentType = res.headers.get("content-type") ?? "";
      const reader = res.body?.getReader();
      let received = 0;
      const chunks: Uint8Array[] = [];
      if (reader) {
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          received += value.byteLength;
          chunks.push(value);
          if (received > maxBytes) {
            await reader.cancel();
            break;
          }
        }
      }
      const text = new TextDecoder("utf-8", { fatal: false }).decode(Buffer.concat(chunks));
      return { url: current, status: res.status, text, contentType };
    } finally {
      clearTimeout(t);
    }
  }
  throw new Error("Too many redirects");
}

export async function fetchJson<T = any>(url: string, init: RequestInit & { timeoutMs?: number } = {}): Promise<T> {
  const { timeoutMs = 20000, ...rest } = init;
  const ctl = new AbortController();
  const t = setTimeout(() => ctl.abort(), timeoutMs);
  try {
    const res = await fetch(url, { ...rest, signal: ctl.signal, headers: { accept: "application/json", "user-agent": BOT_UA, ...(rest.headers ?? {}) } });
    if (!res.ok) throw new Error(`HTTP ${res.status} from ${new URL(url).hostname}`);
    return (await res.json()) as T;
  } finally {
    clearTimeout(t);
  }
}

// ─── robots.txt (simple, conservative) ──────────────────────
const robotsCache = new Map<string, { at: number; disallow: string[] }>();

export async function allowedByRobots(url: string): Promise<boolean> {
  try {
    const u = new URL(url);
    const key = u.origin;
    let entry = robotsCache.get(key);
    if (!entry || Date.now() - entry.at > 6 * 3600_000) {
      let disallow: string[] = [];
      try {
        const r = await fetchText(`${u.origin}/robots.txt`, { timeoutMs: 6000, maxBytes: 200_000 });
        if (r.status === 200 && !/html/i.test(r.contentType)) disallow = parseRobots(r.text);
      } catch {
        /* no robots.txt reachable → allowed */
      }
      entry = { at: Date.now(), disallow };
      robotsCache.set(key, entry);
    }
    return !entry.disallow.some((p) => p && (u.pathname + u.search).startsWith(p));
  } catch {
    return false;
  }
}

export function parseRobots(text: string): string[] {
  const out: string[] = [];
  let applies = false;
  let seenAgentBlock = false;
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.split("#")[0].trim();
    if (!line) continue;
    const m = line.match(/^([a-zA-Z-]+)\s*:\s*(.*)$/);
    if (!m) continue;
    const k = m[1].toLowerCase();
    const v = m[2].trim();
    if (k === "user-agent") {
      if (seenAgentBlock && out.length === 0 && !applies) {
        /* new group */
      }
      applies = v === "*" || /easy2leads/i.test(v);
      seenAgentBlock = true;
    } else if (k === "disallow" && applies) {
      if (v) out.push(v.replace(/\*.*$/, ""));
    }
  }
  return out;
}
