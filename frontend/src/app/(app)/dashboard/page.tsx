import { redirect } from "next/navigation";
import { getSession } from "@/lib/session";
import { DashboardHome } from "./dashboard-home";

export default async function DashboardPage() {
  const session = await getSession();
  if (!session) {
    redirect("/login");
  }
  return <DashboardHome user={session.user} />;
}
