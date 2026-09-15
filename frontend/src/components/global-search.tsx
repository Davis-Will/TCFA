"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { apiFetch } from "@/lib/api";
import type { AuthUser } from "@/lib/auth-client";

interface ResultGroup {
  key: string;
  label: string;
  items: Array<{ id: string; label: string; sublabel?: string; href: string }>;
}

interface UserRow {
  id: string;
  firstName: string;
  lastName: string;
  email: string;
  role: { code: string; name: string };
}

interface PagedUsers {
  items: UserRow[];
  pagination: { page: number; limit: number; total: number; totalPages: number };
}

interface QuestionRow {
  id: string;
  questionText: string;
  exam: { id: string; title: string; subject: { name: string } } | null;
}

interface PagedQuestions {
  items: QuestionRow[];
  pagination: { page: number; limit: number; total: number; totalPages: number };
}

interface SubjectRow {
  id: string;
  name: string;
}

interface ClassRow {
  id: string;
  name: string;
}

interface ExamRow {
  id: string;
  title: string;
  subject: { name: string };
  class: { name: string };
}

interface PagedExams {
  items: ExamRow[];
  pagination: { page: number; limit: number; total: number; totalPages: number };
}

interface SchoolRow {
  id: string;
  name: string;
  code: string;
}

interface StudentExamRow {
  id: string;
  title: string;
  subject: { name: string };
}

export function GlobalSearch({ user }: { user: AuthUser }) {
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const [groups, setGroups] = useState<ResultGroup[]>([]);
  const [loading, setLoading] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const timer = useRef<number | null>(null);

  const role = user.roleCode;
  const isStaff = ["SUPER_ADMIN", "SCHOOL_ADMIN"].includes(role);
  const isTeacher = role === "TEACHER";

  useEffect(() => {
    function onClick(e: MouseEvent) {
      if (ref.current && !ref.current.contains(e.target as Node)) {
        setOpen(false);
      }
    }
    document.addEventListener("mousedown", onClick);
    return () => document.removeEventListener("mousedown", onClick);
  }, []);

  useEffect(() => {
    if (timer.current) window.clearTimeout(timer.current);
    const q = query.trim();
    if (!q) {
      return;
    }

    timer.current = window.setTimeout(async () => {
      setLoading(true);
      const groups: ResultGroup[] = [];

      async function run<T>(fn: () => Promise<T>, group: (items: T) => void) {
        try {
          group(await fn());
        } catch {
          /* ignore group errors */
        }
      }

      const jobs: Array<Promise<unknown>> = [];

      if (role === "STUDENT") {
        jobs.push(
          run(() => apiFetch<StudentExamRow[]>("exams/mine"), (exams) => {
            const matched = exams.filter((e) =>
              e.title.toLowerCase().includes(q.toLowerCase()),
            );
            if (matched.length) {
              groups.push({
                key: "exams",
                label: "Exams",
                items: matched.slice(0, 6).map((e) => ({
                  id: e.id,
                  label: e.title,
                  sublabel: e.subject.name,
                  href: "/take-exams",
                })),
              });
            }
          }),
        );
      } else {
        jobs.push(
          run(() => apiFetch<PagedQuestions>(`questions?search=${encodeURIComponent(q)}&limit=5`), (data) => {
            if (data.items.length) {
              groups.push({
                key: "questions",
                label: "Questions",
                items: data.items.map((item) => ({
                  id: item.id,
                  label: item.questionText.length > 60 ? `${item.questionText.slice(0, 60)}…` : item.questionText,
                  sublabel: item.exam?.subject.name,
                  href: "/questions",
                })),
              });
            }
          }),
        );
        if (isStaff || isTeacher) {
          jobs.push(
            run(() => apiFetch<PagedExams>(`exams?search=${encodeURIComponent(q)}&limit=5`), (data) => {
              if (data.items.length) {
                groups.push({
                  key: "exams",
                  label: "Exams",
                  items: data.items.map((item) => ({
                    id: item.id,
                    label: item.title,
                    sublabel: `${item.subject.name} · ${item.class.name}`,
                    href: "/exams",
                  })),
                });
              }
            }),
            run(() => apiFetch<SubjectRow[]>("subjects"), (subjects) => {
              const matched = subjects.filter((s) =>
                s.name.toLowerCase().includes(q.toLowerCase()),
              );
              if (matched.length) {
                groups.push({
                  key: "subjects",
                  label: "Subjects",
                  items: matched.slice(0, 5).map((s) => ({
                    id: s.id,
                    label: s.name,
                    href: "/subjects",
                  })),
                });
              }
            }),
            run(() => apiFetch<ClassRow[]>("classes"), (classes) => {
              const matched = classes.filter((c) =>
                c.name.toLowerCase().includes(q.toLowerCase()),
              );
              if (matched.length) {
                groups.push({
                  key: "classes",
                  label: "Classes",
                  items: matched.slice(0, 5).map((c) => ({
                    id: c.id,
                    label: c.name,
                    href: "/academics",
                  })),
                });
              }
            }),
          );
        }
        if (isStaff) {
          jobs.push(
            run(() => apiFetch<PagedUsers>(`users?search=${encodeURIComponent(q)}&limit=5`), (data) => {
              if (data.items.length) {
                groups.push({
                  key: "users",
                  label: "People",
                  items: data.items.map((item) => ({
                    id: item.id,
                    label: `${item.firstName} ${item.lastName}`,
                    sublabel: `${item.role.name} · ${item.email}`,
                    href: "/users",
                  })),
                });
              }
            }),
          );
        }
        if (role === "SUPER_ADMIN") {
          jobs.push(
            run(() => apiFetch<SchoolRow[]>("schools"), (data) => {
              const matched = data.filter((s) =>
                `${s.name} ${s.code}`.toLowerCase().includes(q.toLowerCase()),
              );
              if (matched.length) {
                groups.push({
                  key: "schools",
                  label: "Schools",
                  items: matched.slice(0, 5).map((s) => ({
                    id: s.id,
                    label: s.name,
                    sublabel: s.code,
                    href: "/schools",
                  })),
                });
              }
            }),
          );
        }
      }

      await Promise.allSettled(jobs);
      setGroups(groups);
      setOpen(true);
      setLoading(false);
    }, 300);

    return () => {
      if (timer.current) window.clearTimeout(timer.current);
    };
  }, [query, isStaff, isTeacher, role]);

  const total = groups.reduce((a, g) => a + g.items.length, 0);

  return (
    <div ref={ref} className="relative hidden md:block md:w-72 lg:w-96">
      <svg
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
        className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-400"
      >
        <circle cx="11" cy="11" r="8" />
        <path d="m21 21-4.3-4.3" />
      </svg>
      <input
        value={query}
        onChange={(e) => {
          setQuery(e.target.value);
          if (!e.target.value.trim()) setOpen(false);
        }}
        onFocus={() => query.trim() && setOpen(true)}
        placeholder="Search students, questions, exams…"
        aria-label="Global search"
        className="w-full rounded-xl border border-zinc-200 bg-white py-2 pl-9 pr-3 text-sm text-zinc-800 placeholder:text-zinc-400 focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
      />

      {open && (
        <div className="absolute right-0 top-full z-50 mt-2 w-[28rem] overflow-hidden rounded-2xl border border-zinc-200 bg-white shadow-lg dark:border-slate-700 dark:bg-slate-800">
          <div className="max-h-96 overflow-y-auto">
            {loading ? (
              <p className="px-4 py-6 text-center text-sm text-zinc-500">
                Searching…
              </p>
            ) : total === 0 ? (
              <p className="px-4 py-6 text-center text-sm text-zinc-500">
                No matches for &ldquo;{query}&rdquo;.
              </p>
            ) : (
              groups.map((group) => (
                <div key={group.key} className="py-1">
                  <p className="px-4 py-1.5 text-[10px] font-semibold uppercase tracking-wider text-zinc-400">
                    {group.label}
                  </p>
                  <ul>
                    {group.items.map((item) => (
                      <li key={`${group.key}-${item.id}`}>
                        <Link
                          href={item.href}
                          onClick={() => {
                            setOpen(false);
                            setQuery("");
                          }}
                          className="block px-4 py-2 transition-colors hover:bg-zinc-50 dark:hover:bg-slate-700/40"
                        >
                          <span className="block truncate text-sm text-zinc-800 dark:text-slate-100">
                            {item.label}
                          </span>
                          {item.sublabel && (
                            <span className="block truncate text-xs text-zinc-400">
                              {item.sublabel}
                            </span>
                          )}
                        </Link>
                      </li>
                    ))}
                  </ul>
                </div>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
}
