import Link from "next/link";
import { ArrowRight, BadgeCheck, Check, FileSearch, Gauge, KanbanSquare, Mail, MailCheck, ScanSearch, ShieldCheck, Target, UserCheck } from "lucide-react";
import { AGENTS } from "@/lib/agents";
import { PAID_PLANS, PLANS } from "@/lib/plans";
import { Logo } from "@/components/ui";
import { HeroOffice } from "@/components/HeroOffice";

const STEPS = [
  { icon: ScanSearch, t: "Discover", d: "Agents scan permitted public sources for companies actively hiring developers – the clearest sign of real software demand." },
  { icon: FileSearch, t: "Research", d: "Every company website is verified, audited and mined for public business contacts. Sources are saved with each lead." },
  { icon: Gauge, t: "Qualify", d: "A transparent 0–100 score ranks genuine opportunities and shows exactly why each lead earned its score." },
  { icon: MailCheck, t: "Approve & convert", d: "Personalised emails, LinkedIn notes and proposals are drafted for you. Nothing is sent until you approve." },
];

const FEATURES = [
  { icon: Target, t: "Real leads, never invented", d: "Every lead carries its source link and a verification badge. If a fact can't be proven, we leave it blank." },
  { icon: Gauge, t: "Transparent AI scoring", d: "High, Medium, Low or Needs Research – with a factor-by-factor breakdown you can trust and tune." },
  { icon: KanbanSquare, t: "A real CRM, built in", d: "11-stage pipeline, notes, reminders and full lead history. Drag a card to move a deal forward." },
  { icon: UserCheck, t: "Human approval, always", d: "Drafts wait in an approval queue. Opt-out handling and sender identity are built into every message." },
  { icon: ShieldCheck, t: "Compliance-minded", d: "robots.txt respected, no LinkedIn scraping, public business contacts only, consent and privacy rules in mind." },
  { icon: Mail, t: "Outreach that sounds human", d: "Grounded in the company's own hiring signals and website – not generic templates." },
];

const FAQ = [
  ["Where do the leads come from?", "From permitted public sources such as job boards and licensed data APIs you connect (Adzuna, Hunter and more). Companies hiring developers are surfaced with their original job posts as evidence."],
  ["Does it send messages automatically?", "No. Every email, LinkedIn message and proposal needs approval from a team member first. LinkedIn messages are always sent by a person from their own account."],
  ["Can my team use it?", "Yes. Owner, Admin, Sales and Viewer roles are included, with seats per plan."],
  ["Is my data private?", "Each workspace is isolated. Your leads, notes and drafts are only visible to your team."],
];

export default function Landing() {
  return (
    <div className="overflow-x-hidden">
      <header className="sticky top-0 z-40 border-b border-white/[0.06] bg-navy-950/80 backdrop-blur-xl">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-5 py-3.5">
          <Logo />
          <nav className="hidden items-center gap-8 text-sm text-slate-400 md:flex">
            <a href="#how" className="hover:text-white">How it works</a><a href="#agents" className="hover:text-white">AI agents</a><a href="#features" className="hover:text-white">Features</a><a href="#pricing" className="hover:text-white">Pricing</a>
          </nav>
          <div className="flex items-center gap-2"><Link href="/login" className="btn-ghost btn-sm">Sign in</Link><Link href="/register" className="btn-primary btn-sm">Start free trial</Link></div>
        </div>
      </header>

      <section className="relative">
        <div className="absolute inset-x-0 top-0 h-[520px] bg-[radial-gradient(700px_350px_at_50%_0%,rgba(43,123,255,.28),transparent_70%)]" />
        <div className="relative mx-auto max-w-7xl px-5 pb-10 pt-16 text-center md:pt-24">
          <span className="chip mx-auto border-electric-400/30 bg-electric-500/10 text-electric-300"><BadgeCheck className="h-3.5 w-3.5" />17 AI agents · one sales department</span>
          <h1 className="mx-auto mt-6 max-w-4xl text-4xl font-extrabold leading-[1.05] tracking-tight text-white sm:text-6xl">
            Find companies that need <span className="bg-gradient-to-r from-electric-400 via-electric-300 to-cyan2 bg-clip-text text-transparent">software developers</span> – before your competitors do.
          </h1>
          <p className="mx-auto mt-6 max-w-2xl text-lg text-slate-400">Easy2Leads is an AI-powered sales team for IT companies. It discovers real prospects, researches their needs, scores every lead and drafts personalised outreach for your approval.</p>
          <div className="mt-9 flex flex-wrap items-center justify-center gap-3">
            <Link href="/register" className="btn-primary !px-6 !py-3 text-base">Start 14-day free trial<ArrowRight className="h-4 w-4" /></Link>
            <a href="#how" className="btn-ghost !px-6 !py-3 text-base">See how it works</a>
          </div>
          <p className="mt-4 text-xs text-slate-500">No credit card · 25 free leads · cancel anytime</p>
        </div>
        <div className="relative mx-auto max-w-5xl px-3 pb-20 md:px-5"><HeroOffice /></div>
      </section>

      <section id="how" className="mx-auto max-w-7xl scroll-mt-20 px-5 py-20">
        <div className="mx-auto mb-12 max-w-2xl text-center"><h2 className="text-3xl font-bold tracking-tight text-white sm:text-4xl">From search to signed client</h2><p className="mt-3 text-slate-400">The AI Manager coordinates every agent, so you only step in where a human matters.</p></div>
        <div className="grid gap-4 md:grid-cols-4">
          {STEPS.map((s, i) => <div key={s.t} className="card card-pad relative"><span className="absolute right-5 top-5 text-4xl font-black text-white/[0.05]">0{i + 1}</span><span className="mb-4 grid h-11 w-11 place-items-center rounded-xl bg-electric-500/15 text-electric-300"><s.icon className="h-5 w-5" /></span><h3 className="text-lg font-semibold text-white">{s.t}</h3><p className="mt-2 text-sm leading-relaxed text-slate-400">{s.d}</p></div>)}
        </div>
      </section>

      <section id="agents" className="border-y border-white/[0.05] bg-navy-900/40 py-20">
        <div className="mx-auto max-w-7xl px-5">
          <div className="mx-auto mb-12 max-w-2xl text-center"><h2 className="text-3xl font-bold tracking-tight text-white sm:text-4xl">Meet your 17-agent workforce</h2><p className="mt-3 text-slate-400">Each agent has its own desk, responsibilities and task history – watch them work in the live 3D office.</p></div>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {AGENTS.map((a) => (
              <div key={a.key} className="card flex gap-3 p-4 transition hover:-translate-y-0.5 hover:border-white/20">
                <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl text-sm font-bold text-navy-950" style={{ background: a.color }}>{String(a.no).padStart(2, "0")}</span>
                <div className="min-w-0"><div className="font-semibold text-white">{a.title}</div><p className="mt-0.5 text-xs leading-relaxed text-slate-400">{a.mission}</p></div>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section id="features" className="mx-auto max-w-7xl scroll-mt-20 px-5 py-20">
        <div className="mx-auto mb-12 max-w-2xl text-center"><h2 className="text-3xl font-bold tracking-tight text-white sm:text-4xl">Built for trust, not spam</h2><p className="mt-3 text-slate-400">Quality leads and responsible outreach protect your reputation – and your results.</p></div>
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {FEATURES.map((f) => <div key={f.t} className="card card-pad"><span className="mb-4 grid h-10 w-10 place-items-center rounded-xl bg-gradient-to-br from-electric-500/25 to-cyan2/10 text-electric-300"><f.icon className="h-5 w-5" /></span><h3 className="font-semibold text-white">{f.t}</h3><p className="mt-2 text-sm leading-relaxed text-slate-400">{f.d}</p></div>)}
        </div>
      </section>

      <section id="pricing" className="scroll-mt-20 border-t border-white/[0.05] bg-navy-900/40 py-20">
        <div className="mx-auto max-w-6xl px-5">
          <div className="mx-auto mb-12 max-w-2xl text-center"><h2 className="text-3xl font-bold tracking-tight text-white sm:text-4xl">Simple monthly pricing</h2><p className="mt-3 text-slate-400">Start free for 14 days. Upgrade when your pipeline is humming.</p></div>
          <div className="grid gap-5 md:grid-cols-3">
            {PAID_PLANS.map((id) => { const p = PLANS[id]; const hot = id === "growth"; return (
              <div key={id} className={`relative rounded-3xl border p-7 ${hot ? "border-electric-400/60 bg-gradient-to-b from-electric-500/15 to-navy-850/80 shadow-glow" : "border-white/10 bg-navy-850/70"}`}>
                {hot && <span className="absolute -top-3 left-1/2 -translate-x-1/2 rounded-full bg-electric-500 px-3 py-1 text-xs font-bold text-white">Most popular</span>}
                <h3 className="text-lg font-semibold text-white">{p.name}</h3><p className="mt-1 text-sm text-slate-400">{p.blurb}</p>
                <div className="my-5 text-5xl font-extrabold text-white">${p.priceUsd}<span className="text-base font-medium text-slate-500"> /month</span></div>
                <ul className="mb-7 space-y-2.5 text-sm text-slate-300">{p.features.map((f) => <li key={f} className="flex gap-2.5"><Check className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />{f}</li>)}</ul>
                <Link href="/register" className={hot ? "btn-primary w-full" : "btn-ghost w-full"}>Start free trial</Link>
              </div>); })}
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-3xl px-5 py-20">
        <h2 className="mb-8 text-center text-3xl font-bold text-white">Questions</h2>
        <div className="space-y-3">{FAQ.map(([q, a]) => <details key={q} className="card group p-5 open:border-electric-400/30"><summary className="cursor-pointer list-none font-medium text-white marker:hidden">{q}</summary><p className="mt-3 text-sm leading-relaxed text-slate-400">{a}</p></details>)}</div>
      </section>

      <section className="px-5 pb-24">
        <div className="mx-auto max-w-4xl overflow-hidden rounded-3xl border border-electric-400/30 bg-gradient-to-br from-electric-600/30 via-navy-850 to-navy-900 p-10 text-center shadow-glow">
          <h2 className="text-3xl font-bold text-white sm:text-4xl">Put an AI sales department to work today</h2>
          <p className="mx-auto mt-3 max-w-xl text-slate-300">Your first 25 leads are on us.</p>
          <Link href="/register" className="btn-primary mt-7 !px-7 !py-3 text-base">Start free trial<ArrowRight className="h-4 w-4" /></Link>
        </div>
      </section>

      <footer className="border-t border-white/[0.06] py-8"><div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-5 text-sm text-slate-500"><Logo size={22} /><span>© {new Date().getFullYear()} Easy2Leads · by Easy2Solutions</span></div></footer>
    </div>
  );
}
