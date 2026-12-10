import type { Category } from "@/lib/constants";

/** Deterministic, auditable mapping from text → service categories & technologies. */
const RULES: { cat: Category; re: RegExp }[] = [
  { cat: "Website Development", re: /\b(website|wordpress|webflow|landing page|cms|drupal|squarespace)\b/i },
  { cat: "Web Application Development", re: /\b(web ?app(lication)?s?|react|angular|vue(\.js)?|next\.?js|django|rails|laravel|svelte)\b/i },
  { cat: "Mobile Application Development", re: /\b(ios|android|react native|flutter|swift(ui)?|kotlin|mobile (app|developer|engineer))\b/i },
  { cat: "Frontend Development", re: /\b(front[- ]?end|frontend|react|vue|angular|typescript|javascript|css|html)\b/i },
  { cat: "Backend Development", re: /\b(back[- ]?end|backend|node\.?js|java|spring|python|golang|\bgo developer|\.net|c#|php|ruby|elixir|rust)\b/i },
  { cat: "Full Stack Development", re: /\bfull[- ]?stack\b/i },
  { cat: "UI/UX Design", re: /\b(ui\/ux|ux\/ui|ux design|ui design|product designer|figma|interaction design)\b/i },
  { cat: "E-commerce Development", re: /\b(e-?commerce|shopify|magento|woocommerce|bigcommerce|prestashop)\b/i },
  { cat: "Custom Software Development", re: /\b(software (engineer|developer)|custom software|erp|internal tools?|platform engineer)\b/i },
  { cat: "SaaS Development", re: /\b(saas|multi-?tenant|subscription platform)\b/i },
  { cat: "AI Automation", re: /\b(ai|a\.i\.|llm|machine learning|ml engineer|automation|rpa|openai|langchain|generative)\b/i },
  { cat: "API Integration", re: /\b(api integrations?|rest(ful)? apis?|graphql|webhooks?|integration engineer|third[- ]party integrations?)\b/i },
  { cat: "Dedicated Developers", re: /\b(contract(or)?|freelanc\w*|dedicated (developer|team)|team augmentation|b2b contract)\b/i },
  { cat: "IT Outsourcing", re: /\b(outsourc\w*|nearshore|offshore|staff augmentation|managed services)\b/i },
];

const TECH = [
  "React", "Next.js", "Vue", "Angular", "Svelte", "TypeScript", "JavaScript", "Node.js", "Python", "Django", "Flask", "FastAPI",
  "Java", "Spring", "Kotlin", "Swift", "Flutter", "React Native", "PHP", "Laravel", "Symfony", "Ruby", "Rails", ".NET", "C#", "Go",
  "Rust", "Elixir", "PostgreSQL", "MySQL", "MongoDB", "Redis", "GraphQL", "AWS", "Azure", "GCP", "Docker", "Kubernetes", "Terraform",
  "Shopify", "WordPress", "Magento", "WooCommerce", "Figma", "OpenAI", "LangChain", "TensorFlow", "PyTorch", "Salesforce", "SAP",
];

export function detectCategories(text: string): Category[] {
  const out = new Set<Category>();
  for (const r of RULES) if (r.re.test(text)) out.add(r.cat);
  // Broad "Frontend/Backend" hits are implied by full-stack; keep the list tidy.
  if (out.has("Full Stack Development")) {
    out.delete("Frontend Development");
    out.delete("Backend Development");
  }
  return [...out];
}

export function detectTech(text: string): string[] {
  const found: string[] = [];
  for (const t of TECH) {
    const esc = t.replace(/[.+#]/g, "\\$&");
    const re = new RegExp(`(^|[^A-Za-z0-9])${esc}($|[^A-Za-z0-9+#])`, "i");
    if (re.test(text)) found.push(t);
  }
  return found.slice(0, 12);
}

export function projectTypeFrom(categories: Category[]): string | null {
  const order: Category[] = [
    "SaaS Development", "Mobile Application Development", "E-commerce Development", "AI Automation",
    "Web Application Development", "Full Stack Development", "Custom Software Development", "Website Development",
    "API Integration", "UI/UX Design", "Backend Development", "Frontend Development", "Dedicated Developers", "IT Outsourcing",
  ];
  return order.find((c) => categories.includes(c)) ?? null;
}

const STAFFING = /\b(recruit(ing|ment|er)?s?|staffing|headhunt\w*|talent (partners?|solutions|acquisition)|personnel|manpower|jobs? ?board|career ?site)\b/i;
export const looksLikeIntermediary = (companyName: string) => STAFFING.test(companyName);

export function stripHtml(html: string): string {
  return html
    .replace(/<(script|style)[\s\S]*?<\/\1>/gi, " ")
    .replace(/<br\s*\/?>|<\/(p|li|div|h\d)>/gi, "\n")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;/g, "'")
    .replace(/[ \t]+/g, " ")
    .replace(/\n\s*\n+/g, "\n")
    .trim();
}
