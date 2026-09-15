"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { useAuth } from "@/components/auth-provider";

export function SignOutButton() {
  const { signOut } = useAuth();
  const router = useRouter();
  const [pending, setPending] = useState(false);

  async function handleSignOut() {
    setPending(true);
    await signOut();
    router.replace("/login");
    router.refresh();
  }

  return (
    <button
      type="button"
      onClick={handleSignOut}
      disabled={pending}
      className="w-full rounded-xl border border-zinc-300 dark:border-zinc-700/80 bg-white dark:bg-zinc-800 px-3 py-2 text-xs font-extrabold text-zinc-900 dark:text-slate-100 transition-all hover:bg-red-50 hover:text-red-600 hover:border-red-300 dark:hover:bg-red-950/40 dark:hover:text-red-300 dark:hover:border-red-800 disabled:opacity-60 flex items-center justify-center gap-1.5 shadow-xs"
    >
      <span>🚪</span>
      {pending ? "Signing out..." : "Sign out"}
    </button>
  );
}
