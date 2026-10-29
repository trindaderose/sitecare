import { redirect } from "next/navigation";
import { hasSession } from "@/lib/auth";
import { Dashboard } from "@/components/dashboard";

export const dynamic = "force-dynamic";

export default async function Home() {
  if (!(await hasSession())) redirect("/login");
  return <Dashboard />;
}
