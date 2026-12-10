import { route } from "@/lib/api";
import { dashboard } from "@/server/analytics";

export const GET = route({}, async (_req, s) => dashboard(s.orgId));
