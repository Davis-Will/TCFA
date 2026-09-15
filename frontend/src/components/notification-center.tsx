"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { apiFetch } from "@/lib/api";
import type { AuthUser } from "@/lib/auth-client";

interface Paged {
  pagination: { total: number };
}

interface StudentExam {
  id: string;
  title: string;
  status: string;
  attempt: { id: string } | null;
}

interface NotificationItem {
  id: string;
  tone: "primary" | "warning" | "danger" | "success";
  message: string;
  href: string;
}

const TONE_DOT: Record<NotificationItem["tone"], string> = {
  primary: "bg-primary",
  warning: "bg-warning",
  danger: "bg-danger",
  success: "bg-success",
};

export function NotificationCenter({ user }: { user: AuthUser }) {
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState<NotificationItem[]>([]);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let cancelled = false;

    async function load() {
      const role = user.roleCode;
      const found: NotificationItem[] = [];

      if (role === "STUDENT") {
        try {
          const exams = await apiFetch<StudentExam[]>("exams/mine");
          const available = exams.filter(
            (e) =>
              !e.attempt && (e.status === "PUBLISHED" || e.status === "LIVE"),
          );
          if (available.length) {
            found.push({
              id: "upcoming",
              tone: "primary",
              message: `${available.length} exam${available.length > 1 ? "s" : ""} ready to take`,
              href: "/take-exams",
            });
          }
        } catch {
          /* ignore */
        }
      } else if (role === "TEACHER") {
        try {
          const drafts = await apiFetch<{ id: string }[]>("exams?status=DRAFT");
          if (drafts.length > 0) {
            found.push({
              id: "e-drafts",
              tone: "warning",
              message: `${drafts.length} draft exam${drafts.length > 1 ? "s" : ""} awaiting finalisation`,
              href: "/exams",
            });
          }
        } catch {
          /* ignore */
        }
      } else {
        try {
          const audit = await apiFetch<Paged>("audit-logs?limit=1");
          if (audit.pagination.total > 0) {
            found.push({
              id: "audit",
              tone: "success",
              message: `${audit.pagination.total} audit event${audit.pagination.total > 1 ? "s" : ""} recorded`,
              href: "/audit-logs",
            });
          }
        } catch {
          /* ignore */
        }
      }

      if (!cancelled) setItems(found);
    }

    void load();
    return () => {
      cancelled = true;
    };
  }, [user.roleCode]);

  useEffect(() => {
    function onClick(e: MouseEvent) {
      if (ref.current && !ref.current.contains(e.target as Node)) {
        setOpen(false);
      }
    }
    document.addEventListener("mousedown", onClick);
    return () => document.removeEventListener("mousedown", onClick);
  }, []);

  const unread = items.length;

  return (
    <div ref={ref} className="relative">
      <button
        onClick={() => setOpen((v) => !v)}
        className="relative rounded-full p-2 text-zinc-500 transition-colors hover:bg-zinc-100 hover:text-zinc-700 dark:text-slate-300 dark:hover:bg-slate-700"
        aria-label={`Notifications${unread ? ` (${unread} unread)` : ""}`}
        aria-expanded={open}
      >
        <svg
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
          className="h-5 w-5"
        >
          <path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9" />
          <path d="M13.73 21a2 2 0 0 1-3.46 0" />
        </svg>
        {unread > 0 && (
          <span className="absolute right-1 top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-danger px-1 text-[10px] font-bold text-white">
            {unread}
          </span>
        )}
      </button>

      {open && (
        <div className="absolute right-0 z-50 mt-2 w-80 overflow-hidden rounded-2xl border border-zinc-200 bg-white shadow-lg dark:border-slate-700 dark:bg-slate-800">
          <div className="border-b border-zinc-100 px-4 py-3 dark:border-slate-700">
            <p className="text-sm font-semibold text-zinc-900 dark:text-white">
              Notifications
            </p>
            <p className="text-xs text-zinc-500 dark:text-slate-400">
              Live updates across TCFA
            </p>
          </div>
          <div className="max-h-72 overflow-y-auto">
            {items.length === 0 ? (
              <p className="px-4 py-6 text-center text-sm text-zinc-500">
                You are all caught up.
              </p>
            ) : (
              <ul className="divide-y divide-zinc-100 dark:divide-slate-700">
                {items.map((item) => (
                  <li key={item.id}>
                    <Link
                      href={item.href}
                      onClick={() => setOpen(false)}
                      className="flex items-start gap-3 px-4 py-3 transition-colors hover:bg-zinc-50 dark:hover:bg-slate-700/40"
                    >
                      <span
                        className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${TONE_DOT[item.tone]}`}
                      />
                      <span className="text-sm text-zinc-700 dark:text-slate-200">
                        {item.message}
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </div>
          <div className="border-t border-zinc-100 p-1 dark:border-slate-700">
            <Link
              href="/audit-logs"
              onClick={() => setOpen(false)}
              className="block rounded-lg px-3 py-2 text-sm text-zinc-600 hover:bg-zinc-50 dark:text-slate-300 dark:hover:bg-slate-700"
            >
              View activity trail
            </Link>
          </div>
        </div>
      )}
    </div>
  );
}
