"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { api } from "@/lib/client";
import { ErrorBox, Logo, Spinner } from "./ui";
import { ShieldCheck, Sparkles, UserCheck } from "lucide-react";

export function AuthForm({ mode }: { mode: "login" | "register" }) {
  const router = useRouter();
  const [f, setF] = useState({ orgName: "", name: "", email: "", password: "" });
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const reg = mode === "register";

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setErr(null);
    try {
      await api(`/api/auth/${mode}`, { body: reg ? f : { email: f.email, password: f.password } });
      router.push("/app");
      router.refresh();
    } catch (e) {
      setErr((e as Error).message);
      setBusy(false);
    }
  }

  return (
    <div className="grid min-h-screen lg:grid-cols-2">
      <div className="relative hidden flex-col justify-between overflow-hidden border-r border-white/[0.06] p-12 lg:flex">
        <div className="office-stars absolute inset-0 opacity-70" />
        <div className="absolute inset-0 bg-[radial-gradient(500px_400px_at_30%_70%,rgba(43,123,255,.25),transparent_70%)]" />
        <Link href="/" className="relative"><Logo size={32} /></Link>
        <div className="relative max-w-md">
          <h2 className="text-4xl font-bold leading-tight tracking-tight text-white">Your AI sales department, <span className="bg-gradient-to-r from-electric-400 to-cyan2 bg-clip-text text-transparent">on duty 24/7.</span></h2>
          <ul className="mt-8 space-y-4 text-slate-300">
            {[[Sparkles, "17 specialised agents find, research and qualify IT clients"], [ShieldCheck, "Real sources only – never fabricated leads or contacts"], [UserCheck, "You approve every message before it is sent"]].map(([I, t]: any) => <li key={t} className="flex gap-3"><span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-electric-500/15 text-electric-300"><I className="h-4 w-4" /></span><span className="pt-1 text-sm">{t}</span></li>)}
          </ul>
        </div>
        <p className="relative text-xs text-slate-500">© {new Date().getFullYear()} Easy2Leads</p>
      </div>
      <div className="flex items-center justify-center p-6">
        <form onSubmit={submit} className="w-full max-w-sm space-y-4">
          <div className="mb-6 lg:hidden"><Logo /></div>
          <div><h1 className="text-2xl font-bold text-white">{reg ? "Start your 14-day free trial" : "Welcome back"}</h1><p className="mt-1 text-sm text-slate-400">{reg ? "No credit card needed. 25 free leads included." : "Sign in to your Easy2Leads workspace"}</p></div>
          {reg && <><div><label className="label" htmlFor="org">Company</label><input id="org" className="input" required minLength={2} value={f.orgName} onChange={(e) => setF({ ...f, orgName: e.target.value })} placeholder="Easy2Solutions" autoComplete="organization" /></div>
            <div><label className="label" htmlFor="nm">Your name</label><input id="nm" className="input" required minLength={2} value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} autoComplete="name" /></div></>}
          <div><label className="label" htmlFor="em">Work e-mail</label><input id="em" type="email" className="input" required value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} autoComplete="email" /></div>
          <div><label className="label" htmlFor="pw">Password</label><input id="pw" type="password" className="input" required minLength={reg ? 10 : 1} value={f.password} onChange={(e) => setF({ ...f, password: e.target.value })} autoComplete={reg ? "new-password" : "current-password"} placeholder={reg ? "At least 10 characters" : ""} /></div>
          {err && <ErrorBox message={err} />}
          <button className="btn-primary w-full" disabled={busy}>{busy && <Spinner />}{reg ? "Create account" : "Sign in"}</button>
          <p className="text-center text-sm text-slate-400">{reg ? <>Already have an account? <Link href="/login" className="text-electric-400 hover:underline">Sign in</Link></> : <>New to Easy2Leads? <Link href="/register" className="text-electric-400 hover:underline">Start free trial</Link></>}</p>
        </form>
      </div>
    </div>
  );
}
