"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { apiFetch } from "@/lib/api";
import {
  Badge,
  Card,
  Skeleton,
  SkeletonCard,
  StatCard,
} from "@/components/ui";
import {
  BarChart,
  ChartCard,
  LineChart,
  type BarDatum,
  type LineDatum,
} from "@/components/charts";
import type { AuthUser } from "@/lib/auth-client";
import { StudentDashboardView } from "./components/student-dashboard-view";
import {
  TeacherDashboardView,
  TeacherOverviewData,
} from "./components/teacher-dashboard-view";

interface Paged {
  pagination: { total: number };
}

interface ExamSummary {
  id: string;
  title: string;
  status: string;
  startTime: string | null;
  endTime: string | null;
  subject: { name: string };
  class: { name: string };
  term: { name: string };
  _count: { questions: number; attempts: number };
}

interface ExamsResponse {
  items: ExamSummary[];
  pagination: { total: number };
}

interface StudentExam {
  id: string;
  title: string;
  status: string;
  subject: { name: string; code: string };
  class: { name: string };
  attempts: Array<{ status: string }>;
}

interface AuditActor {
  firstName: string;
  lastName: string;
  email: string;
}

interface AuditLogItem {
  id: string;
  action: string;
  entityType: string;
  createdAt: string;
  user: AuditActor | null;
}

interface AuditLogsResponse {
  items: AuditLogItem[];
  pagination: { total: number };
}

interface SchoolRow {
  id: string;
  name: string;
  code: string;
}

interface SchoolsResponse {
  items: SchoolRow[];
}

interface SchoolAdminOverview {
  role: string;
  totals: {
    students: number;
    teachers: number;
    classes: number;
    exams: number;
    recentAttempts: number;
  };
  averages: {
    accuracy: number;
    speed: number;
    efficiency: number;
    fluency: number;
  };
  recentActivity: Array<{
    student: string;
    exam: string;
    accuracy: number | null;
    fluency: number | null;
    submittedAt: string;
  }>;
}

interface SuperAdminOverview {
  role: string;
  totalSchools: number;
  totalStudents: number;
  totalTeachers?: number;
  totalClasses?: number;
  totals?: {
    exams?: number;
    totalAttempts?: number;
    completedAttempts?: number;
  };
  schoolStats: Array<{
    schoolId: string;
    name: string;
    students: number;
    teachers: number;
    classes: number;
    exams: number;
    avgAccuracy: number;
    avgSpeed: number;
    avgEfficiency: number;
    avgFluency: number;
  }>;
  topSchools: Array<{
    schoolId: string;
    name: string;
    students: number;
    teachers: number;
    classes: number;
    exams: number;
    avgAccuracy: number;
    avgSpeed: number;
    avgEfficiency: number;
    avgFluency: number;
  }>;
}

interface StudentOverview {
  role: string;
  student: { name: string; class: string };
  totals: { examsTaken: number };
  latest: {
    accuracy: number;
    speed: number;
    efficiency: number;
    fluencyScore: number;
    fluencyLevel: string;
  } | null;
  subjectProgress: Array<{
    subject: string;
    exams: number;
    avgAccuracy: number;
    avgFluency: number;
  }>;
  timeline: Array<{
    term: string;
    subject: string;
    exams: number;
    accuracy: number;
    speed: number;
    efficiency: number;
    fluency: number;
  }>;
}

interface StudentScore {
  id: string;
  status: string;
  submittedAt: string | null;
  totalAnswered: number;
  totalCorrect: number;
  totalTimeouts: number;
  totalMarksObtained: number;
  totalMarks: number;
  accuracyScore: number;
  speedScore: number;
  efficiencyScore: number;
  fluencyScore: number;
  totalTimeSpentSeconds: number;
  cognitiveResult: {
    accuracy: number;
    speedSeconds: number;
    efficiency: number;
    fluencyScore: number;
    fluencyLevel: string;
  } | null;
  exam: { subject: { name: string } };
}

const STAFF_ROLES = ["SUPER_ADMIN", "SCHOOL_ADMIN"];
const TEACHER_ROLES = ["TEACHER", "FORM_TEACHER"];

interface SchoolOption {
  id: string;
  name: string;
  code: string;
}

interface TeacherAssignment {
  id: string;
  subject: { id: string; name: string };
  class: { id: string; name: string };
  arm: { id: string; name: string } | null;
}

const EXAM_STATUSES = [
  "DRAFT",
  "PUBLISHED",
  "LIVE",
  "COMPLETED",
  "CANCELLED",
];

function greeting(): string {
  const hour = new Date().getHours();
  if (hour < 12) return "Good morning";
  if (hour < 17) return "Good afternoon";
  return "Good evening";
}

function actionTone(action: string): string {
  const upper = action.toUpperCase();
  if (upper.includes("DELETE")) return "danger";
  if (upper.includes("CREATE") || upper.includes("SUBMIT")) return "success";
  if (upper.includes("MODERATE") || upper.includes("RESET")) return "warning";
  return "primary";
}

function StatusRow({ label, count, total }: { label: string; count: number; total: number }) {
  const pct = total > 0 ? Math.round((count / total) * 100) : 0;
  const barColor = label === 'LIVE' ? '#10B981' : label === 'PUBLISHED' ? '#4F46E5' : label === 'COMPLETED' ? '#3B82F6' : '#94A3B8';
  return (
    <div className="rounded-xl border border-slate-100 bg-slate-50 p-3 dark:border-slate-700 dark:bg-slate-800/50">
      <div className="mb-2 flex items-center justify-between text-xs">
        <span className="font-semibold text-slate-600 dark:text-slate-300">{label}</span>
        <div className="flex items-center gap-2">
          <span className="font-bold text-slate-900 dark:text-white">{count}</span>
          <span className="text-slate-400">{pct}%</span>
        </div>
      </div>
      <div className="h-2 overflow-hidden rounded-full bg-slate-200 dark:bg-slate-700">
        <div className="h-full rounded-full transition-all" style={{ width: `${pct}%`, backgroundColor: barColor }} />
      </div>
    </div>
  );
}



function AuditActivity({ items }: { items: AuditLogItem[] }) {
  return (
    <Card
      title="Recent activity"
      description="Latest recorded audit events"
      actions={
        <Link href="/audit-logs" className="text-xs font-medium text-primary hover:underline">
          View all
        </Link>
      }
    >
      {items.length === 0 ? (
        <p className="text-sm text-zinc-500">No audit events recorded yet.</p>
      ) : (
        <ul className="divide-y divide-zinc-100 dark:divide-slate-700">
          {items.map((item) => (
            <li key={item.id} className="flex items-center justify-between gap-3 py-2.5">
              <div className="min-w-0">
                <Badge color={actionTone(item.action)}>{item.action}</Badge>
                <p className="mt-1 truncate text-xs text-zinc-500 dark:text-slate-400">
                  {item.user ? `${item.user.firstName} ${item.user.lastName}` : 'System'}{' '}
                  · {new Date(item.createdAt).toLocaleString()}
                </p>
              </div>
              <span className="shrink-0 text-xs text-zinc-400">{item.entityType}</span>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

export function DashboardHome({ user }: { user: AuthUser }) {
  const [schools, setSchools] = useState<SchoolsResponse | null>(null);
  const [studentsTotal, setStudentsTotal] = useState<number | null>(null);
  const [teachersTotal, setTeachersTotal] = useState<number | null>(null);
  const [audit, setAudit] = useState<AuditLogsResponse | null>(null);
  const [exams, setExams] = useState<ExamsResponse | null>(null);
  const [myExams, setMyExams] = useState<StudentExam[] | null>(null);
  const [myResults, setMyResults] = useState<StudentScore[] | null>(null);
  const [schoolOverview, setSchoolOverview] =
    useState<SchoolAdminOverview | null>(null);
  const [teacherOverview, setTeacherOverview] =
    useState<TeacherOverviewData | null>(null);
  const [superOverview, setSuperOverview] =
    useState<SuperAdminOverview | null>(null);
  const [studentOverview, setStudentOverview] =
    useState<StudentOverview | null>(null);
  const [myAssignments, setMyAssignments] = useState<TeacherAssignment[]>([]);
  const [mySchool, setMySchool] = useState<SchoolOption | null>(null);
  const [activeSession, setActiveSession] = useState<{
    id: string;
    name: string;
    terms?: Array<{ id: string; name: string; isCurrent: boolean }>;
  } | null>(null);
  const [loading, setLoading] = useState(true);

  const isStaff = STAFF_ROLES.includes(user.roleCode);
  const isTeacher = TEACHER_ROLES.includes(user.roleCode);
  const isStudent = user.roleCode === "STUDENT";
  const isSuper = user.roleCode === "SUPER_ADMIN";
  const isSchoolAdmin = user.roleCode === "SCHOOL_ADMIN";

  useEffect(() => {
    let cancelled = false;

    async function load() {
      const jobs: Array<Promise<unknown>> = [];

      const sessionQs = user.schoolId ? `?schoolId=${user.schoolId}` : '';
      jobs.push(
        apiFetch<{
          id: string;
          name: string;
          terms?: Array<{ id: string; name: string; isCurrent: boolean }>;
        }>(`academics/sessions/active${sessionQs}`)
          .then(setActiveSession)
          .catch(() => setActiveSession(null)),
      );

      if (isSuper) {
        jobs.push(
          apiFetch<SchoolsResponse>("schools?limit=100")
            .then(setSchools)
            .catch(() => setSchools(null)),
          apiFetch<SuperAdminOverview>("analytics/overview")
            .then(setSuperOverview)
            .catch(() => setSuperOverview(null)),
        );
      }

      if (isStaff) {
        jobs.push(
          apiFetch<AuditLogsResponse>("audit-logs?limit=5")
            .then(setAudit)
            .catch(() => setAudit(null)),
          apiFetch<Paged>("users?roleCode=STUDENT&limit=1")
            .then((r) => setStudentsTotal(r.pagination.total))
            .catch(() => setStudentsTotal(null)),
          apiFetch<Paged>("users?roleCode=TEACHER&limit=1")
            .then((r) => setTeachersTotal(r.pagination.total))
            .catch(() => setTeachersTotal(null)),
        );
      }

      if (isStaff || isTeacher) {
        jobs.push(
          apiFetch<ExamsResponse>("exams?limit=100")
            .then(setExams)
            .catch(() => setExams(null)),
        );
      }

      if (isTeacher) {
        jobs.push(
          apiFetch<TeacherAssignment[]>("teacher-assignments/mine")
            .then(setMyAssignments)
            .catch(() => setMyAssignments([])),
          apiFetch<SchoolOption>(`schools/${user.schoolId}`)
            .then(setMySchool)
            .catch(() => setMySchool(null)),
        );
      }

      if (isSchoolAdmin) {
        jobs.push(
          apiFetch<SchoolAdminOverview>("analytics/overview")
            .then(setSchoolOverview)
            .catch(() => setSchoolOverview(null)),
        );
      }

      if (isTeacher) {
        jobs.push(
          apiFetch<TeacherOverviewData>("analytics/overview")
            .then(setTeacherOverview)
            .catch(() => setTeacherOverview(null)),
        );
      }

      if (isStudent) {
        jobs.push(
          apiFetch<StudentExam[]>("exams/mine")
            .then(setMyExams)
            .catch(() => setMyExams(null)),
          apiFetch<StudentOverview>("analytics/overview")
            .then(setStudentOverview)
            .catch(() => setStudentOverview(null)),
          apiFetch<StudentScore[]>("exams/mine/results")
            .then(setMyResults)
            .catch(() => setMyResults(null)),
        );
      }

      await Promise.allSettled(jobs);
      if (!cancelled) setLoading(false);
    }

    void load();
    const handleSessionChange = () => {
      void load();
    };
    const handleStorage = (e: StorageEvent) => {
      if (e.key === 'tcfa:session-timestamp') {
        void load();
      }
    };
    window.addEventListener('tcfa:session-change', handleSessionChange);
    window.addEventListener('storage', handleStorage);
    return () => {
      cancelled = true;
      window.removeEventListener('tcfa:session-change', handleSessionChange);
      window.removeEventListener('storage', handleStorage);
    };
  }, [isSchoolAdmin, isStaff, isSuper, isStudent, isTeacher, user.id, user.schoolId]);

  const examCounts = exams
    ? EXAM_STATUSES.reduce<Record<string, number>>((acc, status) => {
        acc[status] = exams.items.filter((e) => e.status === status).length;
        return acc;
      }, {})
    : null;
  const totalExams = exams?.pagination.total ?? 0;
  /* Chart datasets from real analytics */
  const schoolOverviewLine: LineDatum[] = (
    schoolOverview?.recentActivity ?? []
  )
    .slice(0, 10)
    .map((a) => ({ label: a.exam, value: a.accuracy ?? 0 }));
  const schoolPerfBars: BarDatum[] = (superOverview?.schoolStats ?? []).map(
    (s) => ({ label: s.name, value: s.avgAccuracy }),
  );
  const topSchoolBars: BarDatum[] = (superOverview?.topSchools ?? []).map(
    (s) => ({ label: s.name, value: s.avgFluency }),
  );

  function chartSkeleton() {
    return <Skeleton className="h-52 w-full" />;
  }

  const currentTerm =
    activeSession?.terms?.find((t) => t.isCurrent) ??
    activeSession?.terms?.[0];

  return (
    <div className="mx-auto max-w-7xl space-y-8">
      {/* Executive Hero Welcome Banner (for Staff / School Admins / Super Admins) */}
      {!isStudent && !isTeacher && (
        <div className="relative overflow-hidden rounded-3xl bg-gradient-to-r from-zinc-900 via-indigo-950 to-slate-900 p-6 sm:p-8 text-white shadow-xl dark:from-zinc-950 dark:via-indigo-950 dark:to-zinc-900">
          <div className="absolute -right-10 -top-10 h-64 w-64 rounded-full bg-indigo-500/10 blur-3xl" />
          <div className="relative z-10 flex flex-col justify-between gap-6 md:flex-row md:items-center">
            <div className="space-y-2 max-w-2xl">
              <div className="flex flex-wrap items-center gap-2">
                <div className="inline-flex items-center gap-2 rounded-full bg-white/10 px-3 py-1 text-xs font-bold text-indigo-200 backdrop-blur-md border border-white/15">
                  <span className="h-2 w-2 rounded-full bg-emerald-400 animate-pulse" />
                  SPIP ACADEMIC PLATFORM DASHBOARD
                </div>
                {activeSession && (
                  <div className="inline-flex items-center gap-2 rounded-full bg-indigo-500/20 px-3 py-1 text-xs font-extrabold text-indigo-100 backdrop-blur-md border border-indigo-400/30">
                    <span>📅</span> Active Session: {activeSession.name}
                    {currentTerm && ` (${currentTerm.name})`}
                  </div>
                )}
              </div>
              <h1 className="text-3xl font-black tracking-tight text-white sm:text-4xl">
                {greeting()}, {user.firstName} 👋
              </h1>
              <p className="text-sm font-medium text-slate-300 leading-relaxed">
                {new Date().toLocaleDateString(undefined, { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' })}
                {' · '}
                <span className="font-extrabold text-indigo-200">{user.roleCode.replace(/_/g, ' ')}</span>
                {isSuper && ' · Global Platform Administrator'}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              {(isStaff || isSuper) && (
                <Link
                  href="/reports"
                  className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-indigo-500 via-purple-600 to-pink-600 hover:from-indigo-600 hover:to-pink-700 text-white px-5 py-2.5 text-xs font-black shadow-lg shadow-indigo-500/30 transition-all hover:scale-[1.02] active:scale-[0.98]"
                >
                  📊 Performance Reports
                </Link>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ===================== STUDENT TCFA INTELLIGENCE DASHBOARD ===================== */}
      {isStudent && (
        <StudentDashboardView
          user={user}
          myExams={myExams}
          myResults={myResults}
          overview={studentOverview}
          loading={loading}
          activeSession={activeSession}
          currentTerm={currentTerm}
        />
      )}

      {/* ===================== TEACHER TCFA PEDAGOGICAL DASHBOARD ===================== */}
      {isTeacher && (
        <TeacherDashboardView
          user={user}
          mySchool={mySchool}
          myAssignments={myAssignments}
          exams={exams}
          teacherOverview={teacherOverview}
          loading={loading}
          activeSession={activeSession}
          currentTerm={currentTerm}
        />
      )}

      {/* ===================== SCHOOL ADMIN ===================== */}
      {user.roleCode === "SCHOOL_ADMIN" && (
        <>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {loading ? (
              <>
                <SkeletonCard />
                <SkeletonCard />
                <SkeletonCard />
                <SkeletonCard />
              </>
            ) : (
              <>
                <StatCard
                  label="Students"
                  value={schoolOverview?.totals?.students ?? studentsTotal ?? 0}
                  hint="Total students"
                  href="/students"
                  tone="primary"
                  icon="students"
                  showTrend
                />
                <StatCard
                  label="Teachers"
                  value={schoolOverview?.totals?.teachers ?? teachersTotal ?? 0}
                  hint="Total teachers"
                  href="/teachers"
                  tone="accent"
                  icon="teachers"
                  showTrend
                />
                <StatCard
                  label="Exams"
                  value={schoolOverview?.totals?.exams ?? totalExams}
                  hint="Total exams"
                  href="/exams"
                  tone="success"
                  icon="exams"
                  showTrend
                />
                <StatCard
                  label="Live exams"
                  value={examCounts?.LIVE ?? 0}
                  hint="Active assessments"
                  href="/exams"
                  tone="warning"
                  icon="exams"
                  showTrend
                />
              </>
            )}
          </div>

          <Card
            title="Exam overview"
            description="All exams across your school"
          >
            {loading || !examCounts ? (
              <Skeleton className="h-32 w-full" />
            ) : (
              <div className="grid gap-4 sm:grid-cols-2">
                {(["DRAFT", "PUBLISHED", "LIVE", "COMPLETED", "CANCELLED", "ARCHIVED"] as const).map(
                  (status) => (
                    <StatusRow
                      key={status}
                      label={status.replace(/_/g, " ")}
                      count={examCounts[status] ?? 0}
                      total={totalExams}
                    />
                  ),
                )}
              </div>
            )}
          </Card>

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {loading ? (
              <>
                <SkeletonCard />
                <SkeletonCard />
                <SkeletonCard />
                <SkeletonCard />
              </>
            ) : (
              <>
                <StatCard
                  label="Classes"
                  value={schoolOverview?.totals?.classes ?? 0}
                  hint="Active classes"
                  href="/analytics"
                  tone="primary"
                  icon="classes"
                  showTrend={false}
                />
                <StatCard
                  label="School average"
                  value={`${Math.round(schoolOverview?.averages?.accuracy ?? 0)}%`}
                  hint="Average student score"
                  href="/analytics"
                  tone="success"
                  icon="results"
                  showTrend={false}
                />
                <StatCard
                  label="Recent attempts"
                  value={schoolOverview?.totals?.recentAttempts ?? 0}
                  hint="Completed submissions"
                  href="/analytics"
                  tone="accent"
                  icon="overview"
                  showTrend={false}
                />
                <StatCard
                  label="Avg response time"
                  value={`${Math.round(schoolOverview?.averages?.speed ?? 0)}s`}
                  hint="Per question pace"
                  href="/analytics"
                  tone="warning"
                  icon="reports"
                  showTrend={false}
                />
              </>
            )}
          </div>

          <div className="grid gap-6 lg:grid-cols-2">
            <ChartCard
              title="School performance trend"
              description="Average score across recent attempts"
            >
              {loading ? (
                chartSkeleton()
              ) : schoolOverviewLine.length === 0 ? (
                <p className="py-10 text-center text-sm text-zinc-500">
                  No completed exam data yet.
                </p>
              ) : (
                <LineChart data={schoolOverviewLine} tone="primary" />
              )}
            </ChartCard>

            <AuditActivity items={audit?.items ?? []} />
          </div>

          <Card
            title="Action center"
            description="Items that need your attention"
          >
            <ul className="space-y-2">
              <li className="flex items-center justify-between rounded-xl border border-zinc-100 px-3 py-2 dark:border-slate-700">
                <div>
                  <p className="text-sm text-zinc-800 dark:text-slate-200">
                    Live exams
                  </p>
                  <p className="text-xs text-zinc-500 dark:text-slate-400">
                    {examCounts?.LIVE ?? 0} currently running
                  </p>
                </div>
                <Link
                  href="/exams"
                  className="text-xs font-medium text-primary hover:underline"
                >
                  View
                </Link>
              </li>
            </ul>
          </Card>
        </>
      )}

      {/* ===================== SUPER ADMIN ===================== */}
      {isSuper && (
        <>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {loading ? (
              <>
                <SkeletonCard />
                <SkeletonCard />
                <SkeletonCard />
                <SkeletonCard />
              </>
            ) : (
              <>
                <StatCard
                  label="Schools"
                  value={superOverview?.totalSchools ?? 0}
                  hint="Active schools"
                  href="/schools"
                  tone="primary"
                  icon="schools"
                  showTrend
                />
                <StatCard
                  label="Students"
                  value={superOverview?.totalStudents ?? 0}
                  hint="Total students"
                  href="/students"
                  tone="accent"
                  icon="students"
                  showTrend
                />
                <StatCard
                  label="Teachers"
                  value={superOverview?.totalTeachers ?? teachersTotal ?? 0}
                  hint="Total teachers"
                  href="/teachers"
                  tone="success"
                  icon="teachers"
                  showTrend
                />
                <StatCard
                  label="Exams"
                  value={superOverview?.totals?.exams ?? totalExams}
                  hint="Total exams"
                  href="/exams"
                  tone="warning"
                  icon="exams"
                  showTrend
                />
              </>
            )}
          </div>

          <Card
            title="Platform exam overview"
            description="Aggregate exam lifecycle across all schools"
          >
            {loading || !examCounts ? (
              <Skeleton className="h-32 w-full" />
            ) : (
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                {(["DRAFT", "PUBLISHED", "LIVE", "COMPLETED"] as const).map(
                  (status) => (
                    <StatusRow
                      key={status}
                      label={status.replace(/_/g, " ")}
                      count={examCounts[status] ?? 0}
                      total={totalExams}
                    />
                  ),
                )}
              </div>
            )}
          </Card>

          <div className="grid gap-6 lg:grid-cols-2">
            <ChartCard
              title="School performance"
              description="Average accuracy per school"
            >
              {loading ? (
                chartSkeleton()
              ) : schoolPerfBars.length === 0 ? (
                <p className="py-10 text-center text-sm text-zinc-500">
                  No completed exam data across schools yet.
                </p>
              ) : (
                <BarChart data={schoolPerfBars} tone="primary" />
              )}
            </ChartCard>
            <ChartCard
              title="Top schools by fluency"
              description="Highest average fluency across the platform"
            >
              {loading ? (
                chartSkeleton()
              ) : topSchoolBars.length === 0 ? (
                <p className="py-10 text-center text-sm text-zinc-500">
                  No completed exam data yet.
                </p>
              ) : (
                <BarChart data={topSchoolBars} tone="accent" />
              )}
            </ChartCard>
          </div>

          <div className="grid gap-6 lg:grid-cols-2">
            <Card
              title="Platform management"
              description="Everything institution-wide lives here"
            >
              <ul className="space-y-2">
                {[
                  { label: "Schools", href: "/schools", hint: "Create and manage institutions" },
                  { label: "Users", href: "/users", hint: "Accounts and role assignments" },
                  { label: "Academics", href: "/academics", hint: "Sessions, terms, classes" },
                  { label: "Teachers", href: "/teachers", hint: "Teachers and class assignments" },
                  { label: "Audit logs", href: "/audit-logs", hint: "Full platform audit trail" },
                ].map((item) => (
                  <li key={item.href}>
                    <Link
                      href={item.href}
                      className="flex items-center justify-between rounded-xl border border-zinc-100 px-3 py-2 transition-colors hover:bg-zinc-50 dark:border-slate-700 dark:hover:bg-slate-700"
                    >
                      <div>
                        <p className="text-sm font-medium text-zinc-800 dark:text-slate-200">
                          {item.label}
                        </p>
                        <p className="text-xs text-zinc-500 dark:text-slate-400">
                          {item.hint}
                        </p>
                      </div>
                      <span className="text-sm text-zinc-400">→</span>
                    </Link>
                  </li>
                ))}
              </ul>
            </Card>

            <AuditActivity items={audit?.items ?? []} />
          </div>

          {schools && schools.items.length > 0 && (
            <Card
              title="Recent schools"
              description="Latest institutions on the platform"
              actions={
                <Link
                  href="/schools"
                  className="text-xs font-medium text-primary hover:underline"
                >
                  View all
                </Link>
              }
            >
              <ul className="divide-y divide-zinc-100 dark:divide-slate-700">
                {schools.items.map((school) => (
                  <li
                    key={school.id}
                    className="flex items-center justify-between py-2.5"
                  >
                    <span className="text-sm text-zinc-800 dark:text-slate-200">
                      {school.name}
                    </span>
                    <span className="text-xs text-zinc-400">{school.code}</span>
                  </li>
                ))}
              </ul>
            </Card>
          )}
        </>
      )}
    </div>
  );
}
