"use client";

import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { apiFetch } from "@/lib/api";
import { SignOutButton } from "@/app/(app)/dashboard/sign-out-button";
import { GlobalSearch } from "@/components/global-search";
import { NotificationCenter } from "@/components/notification-center";
import { RoleBadge, UserAvatar } from "@/components/ui";
import { ThemeToggle } from "@/components/theme-toggle";
import type { AuthUser } from "@/lib/auth-client";

function subscribeSidebar(callback: () => void) {
  if (typeof window === "undefined") return () => {};
  window.addEventListener("storage", callback);
  window.addEventListener("spip:sidebar-change", callback);
  return () => {
    window.removeEventListener("storage", callback);
    window.removeEventListener("spip:sidebar-change", callback);
  };
}

function getSidebarSnapshot(): boolean {
  if (typeof window === "undefined") return false;
  try {
    return localStorage.getItem("spip:sidebar-collapsed") === "1";
  } catch {
    return false;
  }
}

function getSidebarServerSnapshot(): boolean {
  return false;
}

interface NavItem {
  href: string;
  label: string;
  icon: string;
  roles: string[];
}

interface NavGroup {
  label: string;
  items: NavItem[];
}

const ICONS: Record<string, React.ReactNode> = {
  overview: (
    <>
      <rect x="3" y="3" width="7" height="7" rx="1" />
      <rect x="14" y="3" width="7" height="7" rx="1" />
      <rect x="3" y="14" width="7" height="7" rx="1" />
      <rect x="14" y="14" width="7" height="7" rx="1" />
    </>
  ),
  academics: (
    <>
      <path d="M22 10v6" />
      <path d="M2 10l10-5 10 5-10 5z" />
      <path d="M6 12v5c0 1.7 2.7 3 6 3s6-1.3 6-3v-5" />
    </>
  ),
  subjects: (
    <>
      <path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20" />
      <path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z" />
    </>
  ),
  students: (
    <>
      <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" />
      <circle cx="9" cy="7" r="4" />
      <path d="M23 21v-2a4 4 0 0 0-3-3.87" />
      <path d="M16 3.13a4 4 0 0 1 0 7.75" />
    </>
  ),
  questions: (
    <>
      <path d="M3 6h.01M3 12h.01M3 18h.01" />
      <path d="M7 6h14M7 12h14M7 18h14" />
    </>
  ),
  exams: (
    <>
      <path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2" />
      <rect x="8" y="2" width="8" height="4" rx="1" />
    </>
  ),
  takeExams: <polygon points="5 3 19 12 5 21 5 3" />,
  results: (
    <>
      <path d="M9 11l3 3L22 4" />
      <path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11" />
    </>
  ),
  performance: (
    <>
      <path d="M3 3v18h18" />
      <path d="M18 17V9" />
      <path d="M13 17V5" />
      <path d="M8 17v-3" />
    </>
  ),
  profile: (
    <>
      <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" />
      <circle cx="12" cy="7" r="4" />
    </>
  ),
  analytics: (
    <>
      <path d="M3 3v18h18" />
      <path d="M18 17V9" />
      <path d="M13 17V5" />
      <path d="M8 17v-3" />
    </>
  ),
  reports: (
    <>
      <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
      <path d="M14 2v6h6" />
      <path d="M8 13h8M8 17h8" />
    </>
  ),
  schools: (
    <>
      <path d="M3 21h18" />
      <path d="M5 21V7l7-4 7 4v14" />
      <path d="M9 21v-6h6v6" />
      <path d="M9 11h.01M15 11h.01" />
    </>
  ),
  users: (
    <>
      <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" />
      <circle cx="9" cy="7" r="4" />
      <path d="M23 21v-2a4 4 0 0 0-3-3.87" />
      <path d="M16 3.13a4 4 0 0 1 0 7.75" />
    </>
  ),
  audit: (
    <>
      <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
      <path d="M9 12l2 2 4-4" />
    </>
  ),
  logout: (
    <>
      <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
      <path d="M16 17l5-5-5-5" />
      <path d="M21 12H9" />
    </>
  ),
};

const STAFF_NAV_GROUPS: NavGroup[] = [
  {
    label: "Overview",
    items: [{ href: "/dashboard", label: "Dashboard", icon: "overview", roles: ["*"] }],
  },
  {
    label: "Academics",
    items: [
      {
        href: "/academics",
        label: "School Structure",
        icon: "academics",
        roles: ["SUPER_ADMIN", "SCHOOL_ADMIN"],
      },
      {
        href: "/subjects",
        label: "Subjects",
        icon: "subjects",
        roles: ["SUPER_ADMIN", "SCHOOL_ADMIN", "TEACHER"],
      },
      {
        href: "/students",
        label: "Students",
        icon: "students",
        roles: ["SUPER_ADMIN", "SCHOOL_ADMIN", "TEACHER"],
      },
      {
        href: "/teachers",
        label: "Teachers",
        icon: "users",
        roles: ["SUPER_ADMIN", "SCHOOL_ADMIN"],
      },
    ],
  },
  {
    label: "Examination",
    items: [
      {
        href: "/questions",
        label: "Question Bank",
        icon: "questions",
        roles: ["SUPER_ADMIN", "SCHOOL_ADMIN", "TEACHER"],
      },
      {
        href: "/exams",
        label: "Exams",
        icon: "exams",
        roles: ["SUPER_ADMIN", "SCHOOL_ADMIN", "TEACHER"],
      },
    ],
  },
  {
    label: "Insights & Reports",
    items: [
      {
        href: "/analytics",
        label: "Analytics",
        icon: "analytics",
        roles: ["SUPER_ADMIN", "SCHOOL_ADMIN", "TEACHER"],
      },
      {
        href: "/reports",
        label: "TCFA Reports",
        icon: "reports",
        roles: ["SUPER_ADMIN", "SCHOOL_ADMIN", "TEACHER"],
      },
    ],
  },
  {
    label: "Administration",
    items: [
      {
        href: "/schools",
        label: "Schools",
        icon: "schools",
        roles: ["SUPER_ADMIN"],
      },
      {
        href: "/users",
        label: "Users",
        icon: "users",
        roles: ["SUPER_ADMIN", "SCHOOL_ADMIN"],
      },
      {
        href: "/audit-logs",
        label: "Audit Logs",
        icon: "audit",
        roles: ["SUPER_ADMIN", "SCHOOL_ADMIN"],
      },
      {
        href: "/administration/scoring-policy",
        label: "Scoring Strategies",
        icon: "settings",
        roles: ["SUPER_ADMIN", "SCHOOL_ADMIN", "TEACHER"],
      },
      {
        href: "/administration/scoring-configuration",
        label: "Scoring Config",
        icon: "settings",
        roles: ["SUPER_ADMIN", "SCHOOL_ADMIN", "TEACHER"],
      },
    ],
  },
  {
    label: "Account",
    items: [
      {
        href: "/profile",
        label: "Profile",
        icon: "profile",
        roles: ["*"],
      },
    ],
  },
];

const STUDENT_NAV_GROUPS: NavGroup[] = [
  {
    label: "Overview",
    items: [
      { href: "/dashboard", label: "Dashboard", icon: "overview", roles: ["*"] },
    ],
  },
  {
    label: "Examination",
    items: [
      { href: "/take-exams", label: "Take Exam", icon: "takeExams", roles: ["STUDENT"] },
      { href: "/exams/upcoming", label: "Upcoming & Available", icon: "academics", roles: ["STUDENT"] },
      { href: "/exams/history", label: "Exam History", icon: "reports", roles: ["STUDENT"] },
    ],
  },
  {
    label: "Results & Insights",
    items: [
      { href: "/results", label: "My Results", icon: "results", roles: ["STUDENT"] },
      { href: "/subject-performance", label: "Subject Breakdown", icon: "subjects", roles: ["STUDENT"] },
      { href: "/question-review", label: "Question Review", icon: "questions", roles: ["STUDENT"] },
      { href: "/topics-to-improve", label: "Focus Areas", icon: "performance", roles: ["STUDENT"] },
    ],
  },
  {
    label: "Account",
    items: [
      { href: "/profile", label: "Profile", icon: "profile", roles: ["*"] },
      { href: "/settings", label: "Settings", icon: "overview", roles: ["STUDENT"] },
    ],
  },
];

function navGroupsFor(roleCode: string): NavGroup[] {
  return roleCode === "STUDENT" ? STUDENT_NAV_GROUPS : STAFF_NAV_GROUPS;
}

function Icon({ name, className }: { name: string; className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={className ?? "h-5 w-5"}
    >
      {ICONS[name]}
    </svg>
  );
}

function NavLink({
  item,
  active,
  collapsed,
  onNavigate,
}: {
  item: NavItem;
  active: boolean;
  collapsed: boolean;
  onNavigate?: () => void;
}) {
  return (
    <Link
      href={item.href}
      onClick={onNavigate}
      title={collapsed ? item.label : undefined}
      className={
        active
          ? "flex items-center gap-3 rounded-xl bg-indigo-600 px-3 py-1.5 text-xs font-black text-white shadow-md shadow-indigo-600/30 transition-all dark:bg-indigo-600 dark:text-white"
          : "flex items-center gap-3 rounded-xl px-3 py-1.5 text-xs font-bold text-zinc-700 hover:bg-zinc-100 hover:text-zinc-950 dark:text-slate-200 dark:hover:bg-zinc-800/80 dark:hover:text-white transition-all"
      }
    >
      <Icon name={item.icon} className="h-4 w-4 shrink-0" />
      {!collapsed && <span className="truncate">{item.label}</span>}
    </Link>
  );
}

function SidebarContent({
  user,
  schoolInfo,
  collapsed,
  onNavigate,
}: {
  user: AuthUser;
  schoolInfo: { id: string; name: string; code: string; logoUrl: string | null } | null;
  collapsed: boolean;
  onNavigate?: () => void;
}) {
  const pathname = usePathname();
  const groups = useMemo(
    () =>
      navGroupsFor(user.roleCode).map((group) => ({
        ...group,
        items: group.items.filter(
          (item) => item.roles.includes("*") || item.roles.includes(user.roleCode),
        ),
      })).filter((group) => group.items.length > 0),
    [user.roleCode],
  );

  return (
    <div className="flex h-full flex-col overflow-hidden bg-white dark:bg-zinc-950">
      {/* Branding Header */}
      <div
        suppressHydrationWarning
        className="flex h-16 shrink-0 items-center gap-3 border-b border-zinc-200/80 px-4 dark:border-zinc-800 bg-zinc-50/50 dark:bg-zinc-900/50"
      >
        <div className="flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 shadow-sm p-0.5">
          {schoolInfo?.logoUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={schoolInfo.logoUrl}
              alt={schoolInfo.name}
              className="h-full w-full object-contain"
            />
          ) : schoolInfo?.name ? (
            <span className="font-black text-xs text-indigo-600 dark:text-indigo-400 uppercase">
              {schoolInfo.name.slice(0, 2)}
            </span>
          ) : (
            <div className="flex h-full w-full items-center justify-center rounded-lg bg-gradient-to-tr from-indigo-600 via-purple-600 to-pink-500 font-black text-white text-base">
              T
            </div>
          )}
        </div>
        {!collapsed && (
          <div className="min-w-0">
            <p className="truncate text-sm font-black tracking-tight text-zinc-950 dark:text-white">
              {schoolInfo?.name ?? 'TCFA'}
            </p>
            <p className="truncate text-[11px] font-bold text-indigo-600 dark:text-indigo-400">
              {schoolInfo?.code ?? 'Timed Cognitive Fluency'}
            </p>
          </div>
        )}
      </div>

      {/* Navigation Group Items */}
      <nav className="flex-1 space-y-2.5 overflow-y-auto px-2.5 py-3 [scrollbar-width:none]">
        {groups.map((group) => (
          <div key={group.label}>
            {!collapsed && (
              <p className="mb-1 px-3 text-[10px] font-black uppercase tracking-widest text-indigo-600 dark:text-indigo-400">
                {group.label}
              </p>
            )}
            <div className="space-y-0.5">
              {group.items.map((item) => (
                <NavLink
                  key={item.href}
                  item={item}
                  active={pathname === item.href || (item.href !== '/dashboard' && pathname.startsWith(`${item.href}/`))}
                  collapsed={collapsed}
                  onNavigate={onNavigate}
                />
              ))}
            </div>
          </div>
        ))}
      </nav>

      {/* Footer Role & Sign-out */}
      <div className="shrink-0 border-t border-zinc-200/80 p-3 dark:border-zinc-800 bg-zinc-50/50 dark:bg-zinc-900/50">
        {!collapsed && (
          <div className="mb-2 px-1 flex items-center justify-between">
            <RoleBadge role={user.roleCode} />
            <span className="text-[10px] font-bold text-zinc-400 dark:text-slate-500 uppercase tracking-wider">
              Active
            </span>
          </div>
        )}
        <SignOutButton />
      </div>
    </div>
  );
}

function ProfileMenu({ user }: { user: AuthUser }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function onClick(e: MouseEvent) {
      if (ref.current && !ref.current.contains(e.target as Node)) {
        setOpen(false);
      }
    }
    document.addEventListener("mousedown", onClick);
    return () => document.removeEventListener("mousedown", onClick);
  }, []);

  return (
    <div ref={ref} className="relative">
      <button
        onClick={() => setOpen((v) => !v)}
        className="flex items-center gap-2 rounded-full p-1 transition-colors hover:bg-zinc-100 dark:hover:bg-slate-700"
        aria-label="Account menu"
        aria-expanded={open}
      >
        <UserAvatar name={`${user.firstName} ${user.lastName}`} />
      </button>
      {open && (
        <div className="absolute right-0 mt-2 w-64 overflow-hidden rounded-2xl border border-zinc-200 bg-white shadow-lg dark:border-slate-700 dark:bg-slate-800">
          <div className="border-b border-zinc-200 px-4 py-3 dark:border-slate-700">
            <p className="text-sm font-semibold text-zinc-900 dark:text-white">
              {user.firstName} {user.lastName}
            </p>
            <p className="truncate text-xs text-zinc-500 dark:text-slate-400">
              {user.email}
            </p>
            <div className="mt-2">
              <RoleBadge role={user.roleCode} />
            </div>
          </div>
          <div className="p-1">
            <Link
              href="/dashboard"
              onClick={() => setOpen(false)}
              className="block rounded-lg px-3 py-2 text-sm text-zinc-700 hover:bg-zinc-100 dark:text-slate-200 dark:hover:bg-slate-700"
            >
              Back to dashboard
            </Link>
            <Link
              href="/profile"
              onClick={() => setOpen(false)}
              className="block rounded-lg px-3 py-2 text-sm text-zinc-700 hover:bg-zinc-100 dark:text-slate-200 dark:hover:bg-slate-700"
            >
              View profile
            </Link>
            <div className="border-t border-zinc-100 p-1 dark:border-slate-700">
              <ThemeToggle variant="dropdown-item" />
            </div>
            <div className="border-t border-zinc-100 p-1 dark:border-slate-700">
              <div className="px-3 py-1">
                <SignOutButton />
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export function DashboardShell({
  user,
  children,
}: {
  user: AuthUser;
  children: React.ReactNode;
}) {
  const collapsed = useSyncExternalStore(
    subscribeSidebar,
    getSidebarSnapshot,
    getSidebarServerSnapshot,
  );
  const [mobileOpen, setMobileOpen] = useState(false);
  const [schoolInfo, setSchoolInfo] = useState<{
    id: string;
    name: string;
    code: string;
    logoUrl: string | null;
  } | null>(null);
  const [activeSession, setActiveSession] = useState<{
    id: string;
    name: string;
    terms?: Array<{ id: string; name: string; isCurrent: boolean }>;
  } | null>(null);
  const pathname = usePathname();

  useEffect(() => {
    if (!user.schoolId) {
      return;
    }
    let isMounted = true;
    apiFetch<{ id: string; name: string; code: string; logoUrl: string | null }>(
      `schools/${user.schoolId}`,
    )
      .then((s) => {
        if (isMounted) setSchoolInfo(s);
      })
      .catch(() => {
        if (isMounted) setSchoolInfo(null);
      });
    return () => {
      isMounted = false;
    };
  }, [user.schoolId]);

  useEffect(() => {
    if (!user.schoolId && user.roleCode === "SUPER_ADMIN") {
      return;
    }

    const fetchActive = () => {
      const qs = user.schoolId ? `?schoolId=${user.schoolId}` : '';
      apiFetch<{
        id: string;
        name: string;
        terms?: Array<{ id: string; name: string; isCurrent: boolean }>;
      }>(`academics/sessions/active${qs}`)
        .then((data) => setActiveSession(data))
        .catch(() => setActiveSession(null));
    };

    fetchActive();
    const handleStorage = (e: StorageEvent) => {
      if (e.key === 'tcfa:session-timestamp') {
        fetchActive();
      }
    };
    window.addEventListener('tcfa:session-change', fetchActive);
    window.addEventListener('storage', handleStorage);
    return () => {
      window.removeEventListener('tcfa:session-change', fetchActive);
      window.removeEventListener('storage', handleStorage);
    };
  }, [user.schoolId, user.roleCode]);

  if (pathname.startsWith("/take-exams/run/")) {
    return (
      <div className="min-h-screen w-full bg-slate-950 text-slate-100 font-sans antialiased selection:bg-indigo-500 selection:text-white">
        {children}
      </div>
    );
  }

  const toggleCollapsed = () => {
    try {
      const next = !getSidebarSnapshot();
      localStorage.setItem("spip:sidebar-collapsed", next ? "1" : "0");
      window.dispatchEvent(new Event("spip:sidebar-change"));
    } catch {
      /* ignore */
    }
  };

  let current: { group: string | null; label: string | null } = {
    group: null,
    label: null,
  };
  for (const group of navGroupsFor(user.roleCode)) {
    for (const item of group.items) {
      if (pathname === item.href || pathname.startsWith(`${item.href}/`)) {
        current = { group: group.label, label: item.label };
        break;
      }
    }
    if (current.label) break;
  }

  const currentTerm =
    activeSession?.terms?.find((t) => t.isCurrent) ??
    activeSession?.terms?.[0];

  return (
    <div className="flex min-h-screen bg-background">
      {/* Mobile drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-40 md:hidden">
          <div
            className="absolute inset-0 bg-black/40"
            onClick={() => setMobileOpen(false)}
            aria-hidden="true"
          />
          <aside className="absolute inset-y-0 left-0 flex w-64 flex-col bg-surface shadow-xl">
            <SidebarContent user={user} schoolInfo={schoolInfo} collapsed={false} onNavigate={() => setMobileOpen(false)} />
          </aside>
        </div>
      )}

      {/* Desktop sidebar - Sticky Fixed Height Viewport */}
      <aside
        suppressHydrationWarning
        className={`sticky top-0 z-30 h-screen overflow-hidden hidden shrink-0 flex-col border-r border-zinc-200/80 bg-white dark:bg-zinc-950 transition-[width] duration-200 dark:border-zinc-800 print:hidden md:flex ${
          collapsed ? "w-16" : "w-64"
        }`}
      >
        <SidebarContent user={user} schoolInfo={schoolInfo} collapsed={collapsed} />
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-4 border-b border-zinc-200/80 bg-white/90 px-4 backdrop-blur-md dark:border-zinc-800 dark:bg-zinc-950/90 print:hidden md:px-6 shadow-2xs">
          <div className="flex min-w-0 items-center gap-3">
            <button
              onClick={() => setMobileOpen(true)}
              className="rounded-xl p-2 text-zinc-600 hover:bg-zinc-100 dark:text-slate-300 dark:hover:bg-zinc-800 md:hidden transition-colors"
              aria-label="Open menu"
            >
              <Icon name="overview" className="h-5 w-5" />
            </button>
            <button
              onClick={toggleCollapsed}
              className="hidden rounded-xl p-2 text-zinc-600 hover:bg-zinc-100 dark:text-slate-300 dark:hover:bg-zinc-800 md:block transition-colors"
              aria-label="Toggle sidebar"
              title={collapsed ? "Expand sidebar" : "Collapse sidebar"}
            >
              <Icon name="subjects" className="h-5 w-5" />
            </button>

            {/* School Brand & Logo at Top Header */}
            {schoolInfo && (
              <div className="flex items-center gap-2 pr-2 border-r border-zinc-200 dark:border-zinc-800">
                <div className="flex h-8 w-8 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 p-0.5 shadow-2xs">
                  {schoolInfo.logoUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={schoolInfo.logoUrl}
                      alt={schoolInfo.name}
                      className="h-full w-full object-contain"
                    />
                  ) : (
                    <span className="font-black text-xs text-indigo-600 dark:text-indigo-400 uppercase">
                      {schoolInfo.name.slice(0, 2)}
                    </span>
                  )}
                </div>
                <div className="hidden xl:block min-w-0">
                  <p className="truncate text-xs font-black text-zinc-900 dark:text-slate-100 max-w-[200px]">
                    {schoolInfo.name}
                  </p>
                </div>
              </div>
            )}

            <div className="hidden min-w-0 items-center gap-2 text-xs sm:flex">
              <Link
                href="/dashboard"
                className="flex items-center gap-1 font-extrabold text-zinc-700 hover:text-indigo-600 dark:text-slate-300 dark:hover:text-indigo-400 transition-colors"
              >
                <span>🏠</span> Home
              </Link>
              {current.label && (
                <>
                  <span className="font-bold text-zinc-400 dark:text-slate-600">/</span>
                  <span className="truncate rounded-lg border border-zinc-200/80 bg-zinc-100 px-2.5 py-0.5 font-black text-zinc-950 dark:border-zinc-700/80 dark:bg-zinc-800/80 dark:text-slate-100">
                    {current.label}
                  </span>
                </>
              )}
            </div>
          </div>

          <div className="flex items-center gap-3">
            {user.roleCode === "SUPER_ADMIN" && !user.schoolId ? (
              <div
                title="Platform Scope: Operating Across All Schools"
                className="hidden lg:flex items-center gap-2 rounded-xl border border-purple-100 dark:border-purple-900/40 bg-purple-50/70 dark:bg-purple-950/40 px-3 py-1 text-xs font-bold text-purple-900 dark:text-purple-200"
              >
                <span className="flex h-2 w-2 rounded-full bg-purple-500" />
                <span className="font-extrabold">Platform Scope</span>
                <span className="text-purple-300 dark:text-purple-600">·</span>
                <span className="text-purple-700 dark:text-purple-300 font-semibold">
                  All Schools
                </span>
              </div>
            ) : activeSession ? (
              <div
                title={`Active Academic Session: ${activeSession.name}${currentTerm ? ` (${currentTerm.name})` : ' (No active term)'}`}
                className="hidden lg:flex items-center gap-2 rounded-xl border border-indigo-100 dark:border-indigo-900/40 bg-indigo-50/70 dark:bg-indigo-950/40 px-3 py-1 text-xs font-bold text-indigo-900 dark:text-indigo-200"
              >
                <span className="flex h-2 w-2 rounded-full bg-emerald-500 animate-pulse" />
                <span className="truncate max-w-[170px] font-extrabold">{activeSession.name}</span>
                <span className="text-indigo-300 dark:text-indigo-600">·</span>
                <span className="text-indigo-700 dark:text-indigo-300 font-semibold">
                  {currentTerm ? currentTerm.name : 'No active term'}
                </span>
              </div>
            ) : null}
            <GlobalSearch user={user} />
            <NotificationCenter user={user} />
            <ThemeToggle />
            <div className="hidden text-right sm:block">
              <p className="text-xs font-black text-zinc-950 dark:text-slate-100">
                {user.firstName} {user.lastName}
              </p>
              <p className="text-[10px] font-extrabold uppercase tracking-wider text-indigo-600 dark:text-indigo-400">
                {user.roleCode} · {schoolInfo?.code ?? (user.schoolId ? "TCFA" : "Platform")}
              </p>
            </div>
            <ProfileMenu user={user} />
          </div>
        </header>
        <main className="flex-1 p-4 md:p-6">{children}</main>
      </div>
    </div>
  );
}
