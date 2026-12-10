import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";
import { AuthForm } from "@/components/AuthForm";

export const metadata = { title: "Start free trial" };
export const dynamic = "force-dynamic";

export default async function Page() {
  if (await getSession()) redirect("/app");
  return <AuthForm mode="register" />;
}
