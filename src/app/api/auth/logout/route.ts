import { publicRoute } from "@/lib/api";
import { clearSessionCookie } from "@/lib/auth";

export const POST = publicRoute(async () => {
  await clearSessionCookie();
  return { ok: true };
});
