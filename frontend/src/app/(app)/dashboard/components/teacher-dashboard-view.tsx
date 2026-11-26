'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import type { AuthUser } from '@/lib/auth-client';
import {
  formatSubjectName,
  formatStudentName,
  formatClassName,
} from '@/lib/formatters';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
} from 'recharts';

export interface TeacherAssignmentItem {
  id: string;
  subject: { id: string; name: string };
  class: { id: string; name: string };
  arm: { id: string; name: string } | null;
}

export interface TeacherExamSummary {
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

export interface TeacherOverviewData {
  role?: string;
  totals?: {
    exams: number;
    totalAttempts: number;
    completedAttempts: number;
  };
  metrics?: {
    averageScore: number;
    passRate: number;
    failRate: number;
    completionRate: number;
    averageTimeSeconds: number;
    fluencyScore: number;
  };
  teachingReach?: {
    classesCount: number;
    subjectAssignmentsCount: number;
    studentsCount: number;
  };
  activeAssessmentsCount?: number;
  correctnessOverview?: {
    attemptAccuracy: number;
    effectiveAccuracy: number;
    difference: number;
    insight: string;
  };
  assessmentEngagement?: {
    questionsAnswered: number;
    questionsUnanswered: number;
    completionRate: number;
  };
  cognitiveFluencyBreakdown?: {
    effectiveAccuracy: number;
    speedScore: number;
    consistency: number;
    cfi: number;
    weights: {
      accuracyWeight: number;
      speedWeight: number;
      consistencyWeight: number;
    };
  };
  examEffectivenessList?: Array<{
    examId: string;
    examTitle: string;
    name: string;
    subject: string;
    className: string;
    attempts: number;
    attemptAccuracy: number;
    effectiveAccuracy: number;
    speedScore: number;
    consistency: number;
    completion: number;
    cfi: number;
  }>;
  studentsRequiringAttention?: Array<{
    studentId: string;
    studentName: string;
    subject: string;
    className: string;
    effectiveAccuracy: number;
    speed: number;
    consistency: number;
    cfi: number;
    primarySignal: string;
  }>;
  instructionalSignals?: {
    strengths: string[];
    areasRequiringAttention: string[];
  };
  assignmentCards?: Array<{
    id: string;
    subjectName: string;
    className: string;
    studentsCount: number;
    assessmentsCount: number;
    effectiveAccuracy: number | null;
    cfi: number | null;
  }>;
  managedExamsHealth?: Array<{
    id: string;
    title: string;
    status: string;
    subjectName: string;
    className: string;
    students: number;
    submitted: number;
    completion: number;
    effectiveAccuracy: number | null;
    speed: number | null;
    cfi: number | null;
  }>;
  questionPerformance?: {
    mostDifficult: Array<{
      label: string;
      questionText: string;
      correctness: number;
      avgTimeSeconds: number;
    }>;
    slowest: Array<{
      label: string;
      questionText: string;
      correctness: number;
      avgTimeSeconds: number;
    }>;
    highErrorAndSlow: Array<{
      label: string;
      questionText: string;
      correctness: number;
      avgTimeSeconds: number;
    }>;
  };
  responsePacing?: {
    fastAndAccurate: number;
    slowButAccurate: number;
    fastButInaccurate: number;
    slowAndInaccurate: number;
    thresholdDescription: string;
  };
  subjectPerformance?: Array<{
    subjectId: string;
    subjectName: string;
    classId?: string;
    className?: string;
    effectiveAccuracy: number | null;
    attemptAccuracy: number | null;
    completionRate: number | null;
    speedScore: number | null;
    consistency: number | null;
    cfi: number | null;
  }>;
}

export interface SchoolOptionData {
  id: string;
  name: string;
  code: string;
}

interface TeacherDashboardViewProps {
  user: AuthUser;
  mySchool: SchoolOptionData | null;
  myAssignments: TeacherAssignmentItem[];
  exams: { items: TeacherExamSummary[]; pagination: { total: number } } | null;
  teacherOverview: TeacherOverviewData | null;
  loading: boolean;
  activeSession?: { id: string; name: string } | null;
  currentTerm?: { id: string; name: string } | null;
}

const PALETTE = {
  indigo: '#6366f1',
  emerald: '#10b981',
  sky: '#0ea5e9',
  purple: '#8b5cf6',
  amber: '#f59e0b',
  rose: '#f43f5e',
  teal: '#14b8a6',
  slate: '#64748b',
};

const TOOLTIP_BOX: React.CSSProperties = {
  backgroundColor: '#ffffff',
  border: '1px solid #e2e8f0',
  borderRadius: '12px',
  fontSize: '11px',
  fontWeight: 700,
  boxShadow: '0 10px 25px -5px rgba(0, 0, 0, 0.1)',
  color: '#0f172a',
  padding: '8px 12px',
};

function statusBadgeCls(status: string): string {
  const m: Record<string, string> = {
    DRAFT: 'bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700',
    PUBLISHED: 'bg-indigo-100 text-indigo-800 border-indigo-300 dark:bg-indigo-950/70 dark:text-indigo-300 dark:border-indigo-800',
    LIVE: 'bg-emerald-100 text-emerald-800 border-emerald-300 dark:bg-emerald-950/70 dark:text-emerald-300 dark:border-emerald-800 animate-pulse',
    COMPLETED: 'bg-sky-100 text-sky-800 border-sky-300 dark:bg-sky-950/70 dark:text-sky-300 dark:border-sky-800',
    CANCELLED: 'bg-rose-100 text-rose-800 border-rose-300 dark:bg-rose-950/70 dark:text-rose-300 dark:border-rose-800',
    ARCHIVED: 'bg-zinc-100 text-zinc-600 border-zinc-200 dark:bg-zinc-800 dark:text-zinc-400 dark:border-zinc-700',
  };
  return m[status] ?? 'bg-slate-100 text-slate-700 border-slate-200';
}

function signalBadgeCls(signal: string): string {
  if (signal.includes('Accuracy') || signal.includes('Unanswered')) {
    return 'bg-rose-100 text-rose-800 border-rose-200 dark:bg-rose-950/60 dark:text-rose-300 dark:border-rose-800';
  }
  if (signal.includes('Speed') || signal.includes('Pacing')) {
    return 'bg-amber-100 text-amber-800 border-amber-200 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-800';
  }
  if (signal.includes('CFI') || signal.includes('Fluency')) {
    return 'bg-purple-100 text-purple-800 border-purple-200 dark:bg-purple-950/60 dark:text-purple-300 dark:border-purple-800';
  }
  return 'bg-indigo-100 text-indigo-800 border-indigo-200 dark:bg-indigo-950/60 dark:text-indigo-300 dark:border-indigo-800';
}

export function TeacherDashboardView({
  user,
  mySchool,
  myAssignments,
  exams,
  teacherOverview,
  loading,
  activeSession,
  currentTerm,
}: TeacherDashboardViewProps) {
  // Chart Toggles for Part 8: Assessment Effectiveness
  const [showEffAcc, setShowEffAcc] = useState(true);
  const [showAttAcc, setShowAttAcc] = useState(true);
  const [showCfi, setShowCfi] = useState(true);
  const [showCompletion, setShowCompletion] = useState(false);
  const [showSpeed, setShowSpeed] = useState(false);
  const [showConsistency, setShowConsistency] = useState(false);

  const [selectedClassId, setSelectedClassId] = useState<string>('ALL');

  const classOptions = Array.from(
    new Map(
      myAssignments.map((a) => [
        a.class.id,
        {
          id: a.class.id,
          name: a.class.name,
        },
      ]),
    ).values(),
  );

  const selectedClassName =
    selectedClassId !== 'ALL'
      ? classOptions.find((c) => c.id === selectedClassId)?.name
      : null;

  const assignedClasses = Array.from(
    new Set(
      myAssignments.map((a) =>
        a.arm ? `${a.class.name} (${a.arm.name})` : a.class.name
      )
    )
  );

  const examItems = exams?.items ?? [];
  const liveExamsCount = examItems.filter((e) => e.status === 'LIVE').length;
  const publishedExamsCount = examItems.filter((e) => e.status === 'PUBLISHED').length;

  const weights = teacherOverview?.cognitiveFluencyBreakdown?.weights ?? {
    accuracyWeight: 50,
    speedWeight: 40,
    consistencyWeight: 10,
  };

  const teachingReach = teacherOverview?.teachingReach ?? {
    classesCount: assignedClasses.length,
    subjectAssignmentsCount: myAssignments.length,
    studentsCount: 0,
  };

  const activeAssessmentsCount =
    teacherOverview?.activeAssessmentsCount ??
    (liveExamsCount + publishedExamsCount);

  const totalAssessedSubmissions =
    teacherOverview?.totals?.completedAttempts ??
    teacherOverview?.totals?.totalAttempts ??
    0;

  const cfiScore =
    teacherOverview?.cognitiveFluencyBreakdown?.cfi !== undefined &&
    teacherOverview?.cognitiveFluencyBreakdown?.cfi !== null &&
    totalAssessedSubmissions > 0
      ? teacherOverview.cognitiveFluencyBreakdown.cfi
      : null;

  const correctness = teacherOverview?.correctnessOverview ?? {
    attemptAccuracy: 0,
    effectiveAccuracy: 0,
    difference: 0,
    insight: '',
  };

  const engagement = teacherOverview?.assessmentEngagement ?? {
    questionsAnswered: 0,
    questionsUnanswered: 0,
    completionRate: 0,
  };

  const fluencyBreakdown = teacherOverview?.cognitiveFluencyBreakdown ?? {
    effectiveAccuracy: 0,
    speedScore: 0,
    consistency: 0,
    cfi: 0,
    weights,
  };

  const rawExamEffectivenessList = teacherOverview?.examEffectivenessList ?? [];
  const defaultEffectivenessList = examItems.map((e) => ({
    examId: e.id,
    examTitle: e.title,
    name: e.title.length > 18 ? e.title.slice(0, 16) + '…' : e.title,
    subject: e.subject.name,
    className: e.class.name,
    attempts: e._count?.attempts ?? 0,
    attemptAccuracy: 0,
    effectiveAccuracy: 0,
    speedScore: 0,
    consistency: 0,
    completion: 0,
    cfi: 0,
  }));

  const effectivenessList = (
    rawExamEffectivenessList.length > 0
      ? rawExamEffectivenessList
      : defaultEffectivenessList
  ).filter((e) => !selectedClassName || e.className.includes(selectedClassName));

  const chartData = effectivenessList.length > 0
    ? effectivenessList
    : [{ name: 'No Exam Data', effectiveAccuracy: 0, attemptAccuracy: 0, cfi: 0, completion: 0, speedScore: 0, consistency: 0 }];

  const attentionStudents = (teacherOverview?.studentsRequiringAttention ?? []).filter(
    (s) => !selectedClassName || s.className.includes(selectedClassName),
  );
  const strengths = teacherOverview?.instructionalSignals?.strengths ?? [
    'Strong attempt accuracy recorded across assigned cohorts',
    'Consistent pacing telemetry observed',
  ];
  const areasRequiringAttention =
    teacherOverview?.instructionalSignals?.areasRequiringAttention ?? [
      'No urgent instructional bottlenecks detected in current cohorts',
    ];

  const rawAssignmentCards = teacherOverview?.assignmentCards ?? myAssignments.map((a) => ({
    id: a.id,
    subjectName: a.subject.name,
    className: a.arm ? `${a.class.name} (${a.arm.name})` : a.class.name,
    studentsCount: 0,
    assessmentsCount: 0,
    effectiveAccuracy: null,
    cfi: null,
  }));

  const assignmentCards = rawAssignmentCards.filter(
    (c) => !selectedClassName || c.className.includes(selectedClassName),
  );

  const rawManagedExamsHealth = teacherOverview?.managedExamsHealth ?? examItems.map((e) => ({
    id: e.id,
    title: e.title,
    status: e.status,
    subjectName: e.subject.name,
    className: e.class.name,
    students: 0,
    submitted: e._count?.attempts ?? 0,
    completion: 0,
    effectiveAccuracy: null,
    speed: null,
    cfi: null,
  }));

  const managedExamsHealth = rawManagedExamsHealth.filter(
    (e) => !selectedClassName || e.className.includes(selectedClassName),
  );

  const rawSubjectPerformance = teacherOverview?.subjectPerformance ?? [];
  const filteredSubjectPerformance = rawSubjectPerformance.filter(
    (s) =>
      selectedClassId === 'ALL' ||
      !s.classId ||
      s.classId === selectedClassId ||
      (selectedClassName && s.className?.includes(selectedClassName)),
  );

  if (loading) {
    return (
      <div className="space-y-6">
        <div className="h-44 w-full animate-pulse rounded-3xl bg-zinc-200 dark:bg-zinc-800" />
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {[...Array(4)].map((_, i) => (
            <div key={i} className="h-28 animate-pulse rounded-2xl bg-zinc-200 dark:bg-zinc-800" />
          ))}
        </div>
        <div className="grid gap-6 lg:grid-cols-2">
          <div className="h-72 animate-pulse rounded-3xl bg-zinc-200 dark:bg-zinc-800" />
          <div className="h-72 animate-pulse rounded-3xl bg-zinc-200 dark:bg-zinc-800" />
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-8">
      {/* 1. TEACHER COMMAND CENTER HERO BANNER */}
      <div className="relative overflow-hidden rounded-3xl bg-gradient-to-r from-zinc-900 via-indigo-950 to-slate-900 p-6 sm:p-8 text-white shadow-xl">
        <div className="absolute -right-10 -top-10 h-64 w-64 rounded-full bg-indigo-500/20 blur-3xl pointer-events-none" />
        <div className="absolute -left-10 bottom-0 h-48 w-48 rounded-full bg-purple-500/20 blur-3xl pointer-events-none" />
        <div className="relative z-10 flex flex-col justify-between gap-6 md:flex-row md:items-center">
          <div className="space-y-2 max-w-2xl">
            <div className="flex flex-wrap items-center gap-2">
              <div className="inline-flex items-center gap-2 rounded-full bg-white/10 px-3 py-1 text-xs font-bold text-indigo-200 backdrop-blur-md border border-white/15">
                <span className="h-2 w-2 rounded-full bg-emerald-400 animate-pulse" />
                SPIP Teacher Pedagogical Intelligence Center
              </div>
              {activeSession && (
                <div className="inline-flex items-center gap-2 rounded-full bg-indigo-500/20 px-3 py-1 text-xs font-extrabold text-indigo-100 backdrop-blur-md border border-indigo-400/30">
                  <span>📅</span> Active Session: {activeSession.name}
                  {currentTerm && ` (${currentTerm.name})`}
                </div>
              )}
            </div>
            <h1 className="text-2xl sm:text-4xl font-black tracking-tight">
              Welcome, {user.firstName} {user.lastName}!
            </h1>
            <p className="text-xs sm:text-sm font-medium text-slate-300">
              {mySchool ? (
                <>
                  <strong className="text-white">{mySchool.name}</strong> (Code: {mySchool.code}) ·{' '}
                </>
              ) : null}
              Manage assessment delivery, monitor response pacing, and track learner cognitive fluency across all assigned cohorts.
            </p>

            {/* ACTIVE WEIGHTING SUBTITLE / BADGE */}
            <div className="pt-1 flex items-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-indigo-400/30 bg-indigo-500/20 px-3 py-1 text-[11px] font-black tracking-wide text-indigo-200 backdrop-blur-md">
                ⚡ Active CFI Weighting: {weights.accuracyWeight}% Accuracy · {weights.speedWeight}% Speed · {weights.consistencyWeight}% Consistency
              </span>
            </div>

            <div className="pt-2 flex flex-wrap items-center gap-3">
              {user.roleCode === 'FORM_TEACHER' ? (
                <>
                  <Link
                    href="/academic-reports"
                    className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-teal-500 via-indigo-600 to-purple-600 hover:from-teal-600 hover:to-purple-700 px-4 py-2 text-xs font-black shadow-lg shadow-teal-500/30 transition-all hover:scale-[1.02]"
                  >
                    ✍️ Form Teacher Portal &amp; Report Cards
                  </Link>
                  <Link
                    href="/exams"
                    className="inline-flex items-center gap-2 rounded-xl bg-white/10 hover:bg-white/20 border border-white/20 px-4 py-2 text-xs font-extrabold transition-all"
                  >
                    📝 Manage Assessments
                  </Link>
                  <Link
                    href="/grading"
                    className="inline-flex items-center gap-2 rounded-xl bg-white/10 hover:bg-white/20 border border-white/20 px-4 py-2 text-xs font-extrabold transition-all"
                  >
                    ✍️ Grade Essays
                  </Link>
                  <Link
                    href="/reports"
                    className="inline-flex items-center gap-2 rounded-xl bg-white/10 hover:bg-white/20 border border-white/20 px-4 py-2 text-xs font-extrabold transition-all"
                  >
                    📊 Class Broad Sheet
                  </Link>
                </>
              ) : (
                <>
                  <Link
                    href="/exams"
                    className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-indigo-500 via-purple-600 to-pink-600 hover:from-indigo-600 hover:to-pink-700 px-4 py-2 text-xs font-black shadow-lg shadow-indigo-500/30 transition-all hover:scale-[1.02]"
                  >
                    📝 Manage Assessments ({exams?.pagination.total ?? examItems.length})
                  </Link>
                  <Link
                    href="/grading"
                    className="inline-flex items-center gap-2 rounded-xl bg-white/10 hover:bg-white/20 border border-white/20 px-4 py-2 text-xs font-extrabold transition-all"
                  >
                    ✍️ Grade Essays
                  </Link>
                  <Link
                    href="/analytics"
                    className="inline-flex items-center gap-2 rounded-xl bg-white/10 hover:bg-white/20 border border-white/20 px-4 py-2 text-xs font-extrabold transition-all"
                  >
                    📊 Advanced Analytics Suite
                  </Link>
                  <Link
                    href="/questions"
                    className="inline-flex items-center gap-2 rounded-xl bg-white/10 hover:bg-white/20 border border-white/20 px-4 py-2 text-xs font-extrabold transition-all"
                  >
                    ❓ Question Bank
                  </Link>
                </>
              )}
            </div>
          </div>

          {/* QUICK HERO SUMMARY CARD */}
          <div className="flex shrink-0 flex-col items-center justify-center gap-2 rounded-2xl border border-white/15 bg-white/10 p-5 backdrop-blur-md text-center min-w-[200px]">
            <span className="text-[10px] font-black uppercase tracking-wider text-indigo-200">
              Class Effective Accuracy
            </span>
            <span className="text-3xl font-black text-white">
              {totalAssessedSubmissions > 0 ? `${Math.round(correctness.effectiveAccuracy)}%` : '—'}
            </span>
            <div className="flex items-center gap-2 text-xs text-slate-300">
              <span>{totalAssessedSubmissions} Submissions Assessed</span>
            </div>
            {liveExamsCount > 0 && (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/20 px-2.5 py-0.5 text-[11px] font-bold text-emerald-300 border border-emerald-500/30 animate-pulse">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
                {liveExamsCount} Exam{liveExamsCount !== 1 ? 's' : ''} Live Now
              </span>
            )}
          </div>
        </div>
      </div>

      {/* COHORT FILTER TOOLBAR */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-zinc-200 bg-white p-4 shadow-xs dark:border-zinc-800 dark:bg-zinc-900">
        <div className="flex items-center gap-3">
          <span className="text-xs font-black uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
            Cohort Scope:
          </span>
          <select
            value={selectedClassId}
            onChange={(e) => setSelectedClassId(e.target.value)}
            aria-label="Filter by Class Cohort"
            className="rounded-xl border border-zinc-300 bg-zinc-50/70 px-3 py-1.5 text-xs font-black text-zinc-900 focus:border-indigo-500 focus:outline-none dark:border-zinc-700 dark:bg-zinc-800 dark:text-slate-100"
          >
            <option value="ALL">All Assigned Cohorts ({classOptions.length})</option>
            {classOptions.map((cls) => (
              <option key={cls.id} value={cls.id}>
                {formatClassName(cls.name)}
              </option>
            ))}
          </select>
          {selectedClassId !== 'ALL' && (
            <button
              type="button"
              onClick={() => setSelectedClassId('ALL')}
              className="text-xs font-bold text-indigo-600 hover:underline dark:text-indigo-400"
            >
              Reset to All
            </button>
          )}
        </div>
        <div className="text-xs font-semibold text-zinc-500 dark:text-zinc-400">
          Showing metrics for: <strong className="text-indigo-600 dark:text-indigo-400">{selectedClassName ?? 'All Assigned Cohorts'}</strong>
        </div>
      </div>

      {/* 2. CORE KPI METRICS (PARTS 4, 5, 6) */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        {/* KPI 1: TEACHING REACH */}
        <div className="rounded-2xl border border-zinc-200 bg-white p-5 shadow-xs dark:border-zinc-800 dark:bg-zinc-900">
          <div className="flex items-center justify-between">
            <span className="text-xs font-black uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
              Teaching Reach
            </span>
            <span className="rounded-lg bg-indigo-50 px-2 py-0.5 text-[10px] font-bold text-indigo-700 dark:bg-indigo-950 dark:text-indigo-300">
              Assignments
            </span>
          </div>
          <div className="mt-2 space-y-1">
            <p className="text-2xl font-black tracking-tight text-indigo-600 dark:text-indigo-400">
              {teachingReach.classesCount} Class{teachingReach.classesCount !== 1 ? 'es' : ''}
            </p>
            <p className="text-xs font-bold text-slate-700 dark:text-slate-200">
              {teachingReach.subjectAssignmentsCount} Subject Assignment{teachingReach.subjectAssignmentsCount !== 1 ? 's' : ''}
            </p>
          </div>
          <span className="mt-2 block text-[11px] font-semibold text-zinc-500 dark:text-zinc-400">
            {teachingReach.studentsCount} Enrolled Student{teachingReach.studentsCount !== 1 ? 's' : ''}
          </span>
        </div>

        {/* KPI 2: ACTIVE ASSESSMENTS */}
        <div className="rounded-2xl border border-zinc-200 bg-white p-5 shadow-xs dark:border-zinc-800 dark:bg-zinc-900">
          <div className="flex items-center justify-between">
            <span className="text-xs font-black uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
              Active Assessments
            </span>
            <span className="rounded-lg bg-emerald-50 px-2 py-0.5 text-[10px] font-bold text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300">
              Live / Sched
            </span>
          </div>
          <p className="mt-2 text-3xl font-black tracking-tight text-emerald-600 dark:text-emerald-400">
            {activeAssessmentsCount}
          </p>
          <span className="text-[11px] font-semibold text-zinc-500 dark:text-zinc-400">
            Published / Live
          </span>
        </div>

        {/* KPI 3: COGNITIVE FLUENCY INDEX */}
        <div className="rounded-2xl border border-zinc-200 bg-white p-5 shadow-xs dark:border-zinc-800 dark:bg-zinc-900">
          <div className="flex items-center justify-between">
            <span className="text-xs font-black uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
              Cognitive Fluency Index
            </span>
            <span className="rounded-lg bg-teal-50 px-2 py-0.5 text-[10px] font-bold text-teal-700 dark:bg-teal-950 dark:text-teal-300">
              SPIP Metric
            </span>
          </div>
          <p className="mt-2 text-3xl font-black tracking-tight text-teal-600 dark:text-teal-400">
            {cfiScore !== null ? cfiScore : '—'}
          </p>
          <span className="text-[11px] font-semibold text-zinc-500 dark:text-zinc-400">
            {totalAssessedSubmissions > 0 ? 'Speed-calibrated class fluency' : 'No assessment data yet'}
          </span>
        </div>

        {/* KPI 4: ASSESSED SUBMISSIONS */}
        <div className="rounded-2xl border border-zinc-200 bg-white p-5 shadow-xs dark:border-zinc-800 dark:bg-zinc-900">
          <div className="flex items-center justify-between">
            <span className="text-xs font-black uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
              Assessed Submissions
            </span>
            <span className="rounded-lg bg-purple-50 px-2 py-0.5 text-[10px] font-bold text-purple-700 dark:bg-purple-950 dark:text-purple-300">
              Total
            </span>
          </div>
          <p className="mt-2 text-3xl font-black tracking-tight text-purple-600 dark:text-purple-400">
            {totalAssessedSubmissions}
          </p>
          <span className="text-[11px] font-semibold text-zinc-500 dark:text-zinc-400">
            Across assigned assessments
          </span>
        </div>
      </div>

      {/* PART 6 & 7: CORRECTNESS OVERVIEW & ASSESSMENT ENGAGEMENT */}
      <div className="grid gap-6 lg:grid-cols-2">
        {/* PART 6: CORRECTNESS OVERVIEW */}
        <div className="rounded-3xl border border-zinc-200 bg-white p-6 shadow-xs dark:border-zinc-800 dark:bg-zinc-900">
          <div className="mb-4 flex items-center justify-between border-b border-zinc-100 pb-3 dark:border-zinc-800">
            <div>
              <h3 className="text-sm font-extrabold text-zinc-950 dark:text-slate-100">
                Correctness Overview
              </h3>
              <p className="text-xs text-zinc-500 dark:text-slate-400">
                Relationship between Attempt Accuracy and Effective Accuracy
              </p>
            </div>
            <span className="rounded-full bg-indigo-50 px-2.5 py-0.5 text-[10px] font-extrabold text-indigo-700 border border-indigo-200 dark:bg-indigo-950/70 dark:text-indigo-300 dark:border-indigo-800">
              Accuracy Model
            </span>
          </div>

          <div className="grid grid-cols-3 gap-3 text-center">
            <div className="rounded-2xl border border-indigo-100 bg-indigo-50/60 p-3.5 dark:border-indigo-900/50 dark:bg-indigo-950/40">
              <span className="text-[10px] font-bold uppercase tracking-wide text-indigo-500">Attempt Accuracy</span>
              <p className="mt-1 text-2xl font-black text-indigo-700 dark:text-indigo-300">
                {totalAssessedSubmissions > 0 ? `${correctness.attemptAccuracy}%` : '—'}
              </p>
              <span className="text-[10px] text-zinc-500">Correct / Answered</span>
            </div>

            <div className="rounded-2xl border border-sky-100 bg-sky-50/60 p-3.5 dark:border-sky-900/50 dark:bg-sky-950/40">
              <span className="text-[10px] font-bold uppercase tracking-wide text-sky-500">Effective Accuracy</span>
              <p className="mt-1 text-2xl font-black text-sky-700 dark:text-sky-300">
                {totalAssessedSubmissions > 0 ? `${correctness.effectiveAccuracy}%` : '—'}
              </p>
              <span className="text-[10px] text-zinc-500">Correct / Total Items</span>
            </div>

            <div className="rounded-2xl border border-amber-100 bg-amber-50/60 p-3.5 dark:border-amber-900/50 dark:bg-amber-950/40">
              <span className="text-[10px] font-bold uppercase tracking-wide text-amber-500">Difference</span>
              <p className="mt-1 text-2xl font-black text-amber-700 dark:text-amber-300">
                {totalAssessedSubmissions > 0 ? `${correctness.difference} pts` : '—'}
              </p>
              <span className="text-[10px] text-zinc-500">Unattempted Drag</span>
            </div>
          </div>

          {correctness.insight ? (
            <div className="mt-4 rounded-2xl border border-indigo-100 bg-indigo-50/50 p-4 text-xs font-medium text-indigo-900 dark:border-indigo-900/50 dark:bg-indigo-950/30 dark:text-indigo-200">
              💡 <strong>Pedagogical Insight:</strong> {correctness.insight}
            </div>
          ) : null}
        </div>

        {/* PART 7: ASSESSMENT ENGAGEMENT (RESPONSE COMPLETION) */}
        <div className="rounded-3xl border border-zinc-200 bg-white p-6 shadow-xs dark:border-zinc-800 dark:bg-zinc-900">
          <div className="mb-4 flex items-center justify-between border-b border-zinc-100 pb-3 dark:border-zinc-800">
            <div>
              <h3 className="text-sm font-extrabold text-zinc-950 dark:text-slate-100">
                Assessment Engagement
              </h3>
              <p className="text-xs text-zinc-500 dark:text-slate-400">
                Questions answered vs unanswered and cohort completion rate
              </p>
            </div>
            <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-[10px] font-extrabold text-emerald-700 border border-emerald-200 dark:bg-emerald-950/70 dark:text-emerald-300 dark:border-emerald-800">
              Pacing Telemetry
            </span>
          </div>

          <div className="grid grid-cols-3 gap-3 text-center">
            <div className="rounded-2xl border border-emerald-100 bg-emerald-50/60 p-3.5 dark:border-emerald-900/50 dark:bg-emerald-950/40">
              <span className="text-[10px] font-bold uppercase tracking-wide text-emerald-600">Questions Answered</span>
              <p className="mt-1 text-2xl font-black text-emerald-700 dark:text-emerald-300">
                {engagement.questionsAnswered.toLocaleString()}
              </p>
              <span className="text-[10px] text-zinc-500">Attempted items</span>
            </div>

            <div className="rounded-2xl border border-rose-100 bg-rose-50/60 p-3.5 dark:border-rose-900/50 dark:bg-rose-950/40">
              <span className="text-[10px] font-bold uppercase tracking-wide text-rose-600">Questions Unanswered</span>
              <p className="mt-1 text-2xl font-black text-rose-700 dark:text-rose-300">
                {engagement.questionsUnanswered.toLocaleString()}
              </p>
              <span className="text-[10px] text-zinc-500">Timed out / skipped</span>
            </div>

            <div className="rounded-2xl border border-purple-100 bg-purple-50/60 p-3.5 dark:border-purple-900/50 dark:bg-purple-950/40">
              <span className="text-[10px] font-bold uppercase tracking-wide text-purple-600">Completion Rate</span>
              <p className="mt-1 text-2xl font-black text-purple-700 dark:text-purple-300">
                {totalAssessedSubmissions > 0 ? `${engagement.completionRate}%` : '—'}
              </p>
              <span className="text-[10px] text-zinc-500">Diagnostic metric</span>
            </div>
          </div>

          <div className="mt-4 rounded-2xl border border-zinc-100 bg-zinc-50/70 p-3.5 text-xs text-zinc-600 dark:border-zinc-800 dark:bg-zinc-800/40 dark:text-slate-400">
            ℹ️ <strong>Formula:</strong> Completion = (Attempted Questions / Total Questions) × 100. <em>Completion rate is a valuable diagnostic metric for teachers and is not included as a CFI component.</em>
          </div>
        </div>
      </div>

      {/* PART 8: ASSESSMENT EFFECTIVENESS (MULTI-METRIC COMPARISON) */}
      <div className="rounded-3xl border border-zinc-200 bg-white p-6 shadow-xs dark:border-zinc-800 dark:bg-zinc-900">
        <div className="mb-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-zinc-100 pb-4 dark:border-zinc-800">
          <div>
            <h3 className="text-sm font-extrabold text-zinc-950 dark:text-slate-100">
              Assessment Effectiveness
            </h3>
            <p className="text-xs text-zinc-500 dark:text-slate-400">
              Compare Effective Accuracy, Attempt Accuracy, and Cognitive Fluency across assigned assessments
            </p>
          </div>

          {/* Metric Toggle Filters */}
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              onClick={() => setShowEffAcc(!showEffAcc)}
              className={`rounded-lg px-2.5 py-1 text-[11px] font-bold transition-all ${
                showEffAcc
                  ? 'bg-sky-600 text-white shadow-2xs'
                  : 'bg-zinc-100 text-zinc-600 hover:bg-zinc-200 dark:bg-zinc-800 dark:text-zinc-300'
              }`}
            >
              ✓ Effective Acc
            </button>
            <button
              onClick={() => setShowAttAcc(!showAttAcc)}
              className={`rounded-lg px-2.5 py-1 text-[11px] font-bold transition-all ${
                showAttAcc
                  ? 'bg-indigo-600 text-white shadow-2xs'
                  : 'bg-zinc-100 text-zinc-600 hover:bg-zinc-200 dark:bg-zinc-800 dark:text-zinc-300'
              }`}
            >
              ✓ Attempt Acc
            </button>
            <button
              onClick={() => setShowCfi(!showCfi)}
              className={`rounded-lg px-2.5 py-1 text-[11px] font-bold transition-all ${
                showCfi
                  ? 'bg-purple-600 text-white shadow-2xs'
                  : 'bg-zinc-100 text-zinc-600 hover:bg-zinc-200 dark:bg-zinc-800 dark:text-zinc-300'
              }`}
            >
              ✓ CFI
            </button>
            <button
              onClick={() => setShowCompletion(!showCompletion)}
              className={`rounded-lg px-2.5 py-1 text-[11px] font-bold transition-all ${
                showCompletion
                  ? 'bg-emerald-600 text-white shadow-2xs'
                  : 'bg-zinc-100 text-zinc-600 hover:bg-zinc-200 dark:bg-zinc-800 dark:text-zinc-300'
              }`}
            >
              {showCompletion ? '✓' : '+'} Completion
            </button>
            <button
              onClick={() => setShowSpeed(!showSpeed)}
              className={`rounded-lg px-2.5 py-1 text-[11px] font-bold transition-all ${
                showSpeed
                  ? 'bg-cyan-600 text-white shadow-2xs'
                  : 'bg-zinc-100 text-zinc-600 hover:bg-zinc-200 dark:bg-zinc-800 dark:text-zinc-300'
              }`}
            >
              {showSpeed ? '✓' : '+'} Speed Score
            </button>
            <button
              onClick={() => setShowConsistency(!showConsistency)}
              className={`rounded-lg px-2.5 py-1 text-[11px] font-bold transition-all ${
                showConsistency
                  ? 'bg-amber-600 text-white shadow-2xs'
                  : 'bg-zinc-100 text-zinc-600 hover:bg-zinc-200 dark:bg-zinc-800 dark:text-zinc-300'
              }`}
            >
              {showConsistency ? '✓' : '+'} Consistency
            </button>
          </div>
        </div>

        <div className="h-80 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={chartData} barCategoryGap="20%" barGap={3}>
              <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
              <XAxis dataKey="name" tick={{ fontSize: 10, fontWeight: 700 }} stroke="#64748b" />
              <YAxis domain={[0, 100]} tick={{ fontSize: 10 }} stroke="#64748b" unit="%" />
              <Tooltip contentStyle={TOOLTIP_BOX} />
              <Legend iconType="circle" iconSize={8} wrapperStyle={{ fontSize: '11px', fontWeight: 700 }} />
              {showEffAcc && (
                <Bar dataKey="effectiveAccuracy" fill={PALETTE.sky} radius={[4, 4, 0, 0]} name="Effective Accuracy %" />
              )}
              {showAttAcc && (
                <Bar dataKey="attemptAccuracy" fill={PALETTE.indigo} radius={[4, 4, 0, 0]} name="Attempt Accuracy %" />
              )}
              {showCfi && (
                <Bar dataKey="cfi" fill={PALETTE.purple} radius={[4, 4, 0, 0]} name="Cognitive Fluency (CFI)" />
              )}
              {showCompletion && (
                <Bar dataKey="completion" fill={PALETTE.emerald} radius={[4, 4, 0, 0]} name="Completion %" />
              )}
              {showSpeed && (
                <Bar dataKey="speedScore" fill={PALETTE.teal} radius={[4, 4, 0, 0]} name="Speed Score (0-100)" />
              )}
              {showConsistency && (
                <Bar dataKey="consistency" fill={PALETTE.amber} radius={[4, 4, 0, 0]} name="Consistency %" />
              )}
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* PART 9: COGNITIVE FLUENCY BREAKDOWN */}
      <div className="rounded-3xl border border-zinc-200 bg-white p-6 shadow-xs dark:border-zinc-800 dark:bg-zinc-900">
        <div className="mb-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-zinc-100 pb-3 dark:border-zinc-800">
          <div>
            <h3 className="text-sm font-extrabold text-zinc-950 dark:text-slate-100">
              Cognitive Fluency Breakdown
            </h3>
            <p className="text-xs text-zinc-500 dark:text-slate-400">
              Class average contribution of each authoritative dimension to CFI
            </p>
          </div>
          <div className="inline-flex items-center gap-2 rounded-xl bg-indigo-50 px-3 py-1 text-xs font-black text-indigo-700 dark:bg-indigo-950/80 dark:text-indigo-300">
            Current Weights: Effective Acc {weights.accuracyWeight}% · Speed {weights.speedWeight}% · Consistency {weights.consistencyWeight}%
          </div>
        </div>

        <div className="space-y-4">
          <div>
            <div className="flex items-center justify-between text-xs font-bold text-slate-700 dark:text-slate-300">
              <span>Effective Accuracy ({weights.accuracyWeight}% Weight)</span>
              <strong className="text-indigo-600 dark:text-indigo-400">
                {totalAssessedSubmissions > 0 ? `${fluencyBreakdown.effectiveAccuracy}%` : '—'}
              </strong>
            </div>
            <div className="mt-1.5 h-3 w-full overflow-hidden rounded-full bg-zinc-100 dark:bg-zinc-800">
              <div
                className="h-full rounded-full bg-indigo-500 transition-all duration-500"
                style={{ width: `${Math.min(100, fluencyBreakdown.effectiveAccuracy)}%` }}
              />
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between text-xs font-bold text-slate-700 dark:text-slate-300">
              <span>Speed Score ({weights.speedWeight}% Weight)</span>
              <strong className="text-sky-600 dark:text-sky-400">
                {totalAssessedSubmissions > 0 ? fluencyBreakdown.speedScore : '—'}
              </strong>
            </div>
            <div className="mt-1.5 h-3 w-full overflow-hidden rounded-full bg-zinc-100 dark:bg-zinc-800">
              <div
                className="h-full rounded-full bg-sky-500 transition-all duration-500"
                style={{ width: `${Math.min(100, fluencyBreakdown.speedScore)}%` }}
              />
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between text-xs font-bold text-slate-700 dark:text-slate-300">
              <span>Pacing Consistency ({weights.consistencyWeight}% Weight)</span>
              <strong className="text-amber-600 dark:text-amber-400">
                {totalAssessedSubmissions > 0 ? `${fluencyBreakdown.consistency}%` : '—'}
              </strong>
            </div>
            <div className="mt-1.5 h-3 w-full overflow-hidden rounded-full bg-zinc-100 dark:bg-zinc-800">
              <div
                className="h-full rounded-full bg-amber-500 transition-all duration-500"
                style={{ width: `${Math.min(100, fluencyBreakdown.consistency)}%` }}
              />
            </div>
          </div>

          <div className="pt-2 border-t border-zinc-100 dark:border-zinc-800">
            <div className="flex items-center justify-between text-sm font-black text-slate-900 dark:text-white">
              <span>Composite Cognitive Fluency Index (CFI)</span>
              <strong className="text-purple-600 dark:text-purple-400">
                {totalAssessedSubmissions > 0 ? fluencyBreakdown.cfi : '—'}
              </strong>
            </div>
            <div className="mt-2 h-4 w-full overflow-hidden rounded-full bg-zinc-100 dark:bg-zinc-800">
              <div
                className="h-full rounded-full bg-gradient-to-r from-indigo-500 via-purple-500 to-pink-500 transition-all duration-500"
                style={{ width: `${Math.min(100, fluencyBreakdown.cfi)}%` }}
              />
            </div>
          </div>
        </div>
      </div>

      {/* PART 10: 🚨 STUDENTS REQUIRING ATTENTION */}
      <div className="rounded-3xl border border-zinc-200 bg-white p-6 shadow-xs dark:border-zinc-800 dark:bg-zinc-900">
        <div className="mb-4 flex items-center justify-between border-b border-zinc-100 pb-3 dark:border-zinc-800">
          <div>
            <h3 className="text-sm font-extrabold text-zinc-950 dark:text-slate-100">
              🚨 Students Requiring Attention
            </h3>
            <p className="text-xs text-zinc-500 dark:text-slate-400">
              Identified candidates for targeted pedagogical intervention based on configured telemetry signals
            </p>
          </div>
          <Link
            href="/students"
            className="text-xs font-bold text-indigo-600 hover:underline dark:text-indigo-400"
          >
            All Students →
          </Link>
        </div>

        {attentionStudents.length === 0 ? (
          <div className="py-8 text-center text-zinc-500">
            <span className="text-2xl">✨</span>
            <p className="mt-1 text-sm font-bold text-zinc-800 dark:text-slate-200">
              No students flagged for urgent intervention
            </p>
            <p className="text-xs text-zinc-500 dark:text-slate-400">
              All assessed candidates currently meet or exceed cognitive fluency benchmarks.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-zinc-200 dark:border-zinc-800">
                  <th className="py-2.5 font-bold text-zinc-600 dark:text-slate-300">Student</th>
                  <th className="py-2.5 font-bold text-zinc-600 dark:text-slate-300">Subject / Cohort</th>
                  <th className="py-2.5 font-bold text-right text-zinc-600 dark:text-slate-300">Effective Acc</th>
                  <th className="py-2.5 font-bold text-right text-zinc-600 dark:text-slate-300">Speed</th>
                  <th className="py-2.5 font-bold text-right text-zinc-600 dark:text-slate-300">Consistency</th>
                  <th className="py-2.5 font-bold text-right text-zinc-600 dark:text-slate-300">CFI</th>
                  <th className="py-2.5 font-bold text-center text-zinc-600 dark:text-slate-300">Primary Signal</th>
                  <th className="py-2.5 font-bold text-center text-zinc-600 dark:text-slate-300">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800">
                {attentionStudents.map((s) => (
                  <tr key={s.studentId} className="hover:bg-zinc-50/70 dark:hover:bg-zinc-800/40">
                    <td className="py-3 font-bold text-zinc-950 dark:text-slate-100">
                      {formatStudentName(s.studentName)}
                    </td>
                    <td className="py-3 font-medium text-zinc-600 dark:text-slate-300">
                      {formatSubjectName(s.subject)} <span className="text-[10px] text-zinc-400">({formatClassName(s.className)})</span>
                    </td>
                    <td className="py-3 text-right font-black text-sky-600 dark:text-sky-400">
                      {s.effectiveAccuracy}%
                    </td>
                    <td className="py-3 text-right font-black text-cyan-600 dark:text-cyan-400">
                      {s.speed}
                    </td>
                    <td className="py-3 text-right font-black text-amber-600 dark:text-amber-400">
                      {s.consistency}%
                    </td>
                    <td className="py-3 text-right font-black text-purple-600 dark:text-purple-400">
                      {s.cfi}
                    </td>
                    <td className="py-3 text-center">
                      <span className={`inline-block rounded-full border px-2.5 py-0.5 text-[10px] font-black ${signalBadgeCls(s.primarySignal)}`}>
                        {s.primarySignal}
                      </span>
                    </td>
                    <td className="py-3 text-center">
                      <Link
                        href={`/students/${s.studentId}`}
                        className="rounded-lg bg-indigo-50 px-2.5 py-1 text-[11px] font-bold text-indigo-700 hover:bg-indigo-100 dark:bg-indigo-950 dark:text-indigo-300"
                      >
                        360° Profile →
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* PART 11: INSTRUCTIONAL SIGNALS (STRENGTHS & AREAS REQUIRING ATTENTION) */}
      <div className="rounded-3xl border border-zinc-200 bg-white p-6 shadow-xs dark:border-zinc-800 dark:bg-zinc-900">
        <div className="mb-4 flex items-center justify-between border-b border-zinc-100 pb-3 dark:border-zinc-800">
          <div>
            <h3 className="text-sm font-extrabold text-zinc-950 dark:text-slate-100">
              Instructional Signals
            </h3>
            <p className="text-xs text-zinc-500 dark:text-slate-400">
              Actionable cohort strengths and priority focus areas derived from real assessment telemetry
            </p>
          </div>
          <span className="rounded-full bg-indigo-50 px-2.5 py-0.5 text-[10px] font-extrabold text-indigo-700 border border-indigo-200 dark:bg-indigo-950/70 dark:text-indigo-300 dark:border-indigo-800">
            Formative Insights
          </span>
        </div>

        <div className="grid gap-6 md:grid-cols-2">
          {/* Column 1: Strengths */}
          <div className="space-y-3 rounded-2xl border border-emerald-100 bg-emerald-50/40 p-4 dark:border-emerald-950/60 dark:bg-emerald-950/20">
            <div className="flex items-center gap-2">
              <span className="flex h-6 w-6 items-center justify-center rounded-lg bg-emerald-600 text-xs font-bold text-white shadow-2xs">
                ✓
              </span>
              <h4 className="text-xs font-black uppercase tracking-wider text-emerald-900 dark:text-emerald-300">
                Strengths
              </h4>
            </div>
            <ul className="space-y-2">
              {strengths.map((st, idx) => (
                <li key={idx} className="flex items-start gap-2 text-xs font-medium text-emerald-950 dark:text-emerald-200">
                  <span className="mt-0.5 text-emerald-600 font-bold">•</span>
                  <span>{st}</span>
                </li>
              ))}
            </ul>
          </div>

          {/* Column 2: Areas Requiring Attention */}
          <div className="space-y-3 rounded-2xl border border-amber-100 bg-amber-50/40 p-4 dark:border-amber-950/60 dark:bg-amber-950/20">
            <div className="flex items-center gap-2">
              <span className="flex h-6 w-6 items-center justify-center rounded-lg bg-amber-600 text-xs font-bold text-white shadow-2xs">
                ⚠️
              </span>
              <h4 className="text-xs font-black uppercase tracking-wider text-amber-900 dark:text-amber-300">
                Areas Requiring Attention
              </h4>
            </div>
            <ul className="space-y-2">
              {areasRequiringAttention.map((ar, idx) => (
                <li key={idx} className="flex items-start gap-2 text-xs font-medium text-amber-950 dark:text-amber-200">
                  <span className="mt-0.5 text-amber-600 font-bold">•</span>
                  <span>{ar}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </div>

      {/* PART 12: MY TEACHING ASSIGNMENTS */}
      <div className="rounded-3xl border border-zinc-200 bg-white p-6 shadow-xs dark:border-zinc-800 dark:bg-zinc-900">
        <div className="mb-4 flex items-center justify-between border-b border-zinc-100 pb-3 dark:border-zinc-800">
          <div>
            <h3 className="text-sm font-extrabold text-zinc-950 dark:text-slate-100">
              My Teaching Assignments
            </h3>
            <p className="text-xs text-zinc-500 dark:text-slate-400">
              Enriched cohort information, student count, and cognitive fluency metrics for assigned subjects
            </p>
          </div>
          <Link
            href="/students"
            className="text-xs font-bold text-indigo-600 hover:underline dark:text-indigo-400"
          >
            All Students →
          </Link>
        </div>

        {assignmentCards.length === 0 ? (
          <div className="py-10 text-center text-zinc-500">
            <span className="text-3xl">📚</span>
            <p className="mt-2 text-sm font-bold text-zinc-800 dark:text-slate-200">
              No assignments recorded
            </p>
            <p className="text-xs text-zinc-500 dark:text-slate-400">
              Contact your school administrator to link subjects and cohorts.
            </p>
          </div>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {assignmentCards.map((card) => (
              <div
                key={card.id}
                className="flex flex-col justify-between rounded-2xl border border-zinc-200 bg-zinc-50/70 p-5 transition-all hover:border-indigo-200 hover:bg-white hover:shadow-md dark:border-zinc-800 dark:bg-zinc-800/40 dark:hover:border-indigo-900/60 dark:hover:bg-zinc-800/80"
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="rounded-lg bg-indigo-50 px-2 py-0.5 text-[10px] font-black uppercase text-indigo-700 dark:bg-indigo-950 dark:text-indigo-300">
                      {formatClassName(card.className)}
                    </span>
                    <span className="text-xs font-bold text-zinc-500">
                      {card.assessmentsCount} Assessment{card.assessmentsCount !== 1 ? 's' : ''}
                    </span>
                  </div>
                  <h4 className="mt-2 text-base font-black text-slate-900 dark:text-white">
                    {formatSubjectName(card.subjectName)}
                  </h4>
                  <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                    {card.studentsCount} Enrolled Student{card.studentsCount !== 1 ? 's' : ''}
                  </p>

                  <div className="mt-4 grid grid-cols-2 gap-2 border-t border-zinc-200/80 pt-3 dark:border-zinc-700/60">
                    <div>
                      <span className="text-[10px] font-bold text-zinc-500 uppercase">Effective Acc</span>
                      <p className="text-sm font-black text-sky-600 dark:text-sky-400">
                        {card.effectiveAccuracy !== null ? `${card.effectiveAccuracy}%` : '—'}
                      </p>
                    </div>
                    <div>
                      <span className="text-[10px] font-bold text-zinc-500 uppercase">CFI</span>
                      <p className="text-sm font-black text-purple-600 dark:text-purple-400">
                        {card.cfi !== null ? card.cfi : '—'}
                      </p>
                    </div>
                  </div>
                </div>

                <div className="mt-4 flex items-center gap-2 pt-2 border-t border-zinc-200/60 dark:border-zinc-700/60">
                  <Link
                    href="/students"
                    className="flex-1 rounded-xl bg-white px-3 py-1.5 text-center text-xs font-bold text-zinc-700 shadow-2xs border border-zinc-200 hover:bg-zinc-50 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-200"
                  >
                    View Students
                  </Link>
                  <Link
                    href="/exams"
                    className="flex-1 rounded-xl bg-indigo-50 px-3 py-1.5 text-center text-xs font-bold text-indigo-700 hover:bg-indigo-100 dark:bg-indigo-950 dark:text-indigo-300"
                  >
                    View Exams
                  </Link>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* PART 13: MANAGED ASSESSMENTS & EXAM HEALTH */}
      <div className="rounded-3xl border border-zinc-200 bg-white p-6 shadow-xs dark:border-zinc-800 dark:bg-zinc-900">
        <div className="mb-4 flex items-center justify-between border-b border-zinc-100 pb-3 dark:border-zinc-800">
          <div>
            <h3 className="text-sm font-extrabold text-zinc-950 dark:text-slate-100">
              Managed Assessments &amp; Exam Health
            </h3>
            <p className="text-xs text-zinc-500 dark:text-slate-400">
              Granular cohort assessment progress, submission rate, accuracy, and cognitive fluency index
            </p>
          </div>
          <Link
            href="/exams"
            className="text-xs font-bold text-indigo-600 hover:underline dark:text-indigo-400"
          >
            All Exams ({exams?.pagination.total ?? examItems.length}) →
          </Link>
        </div>

        {managedExamsHealth.length === 0 ? (
          <div className="py-10 text-center text-zinc-500">
            <span className="text-3xl">📝</span>
            <p className="mt-2 text-sm font-bold text-zinc-800 dark:text-slate-200">
              No assessments created yet
            </p>
            <p className="text-xs text-zinc-500 dark:text-slate-400">
              Create an assessment to start evaluating student cognitive fluency.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-zinc-200 dark:border-zinc-800">
                  <th className="py-3 font-bold text-zinc-600 dark:text-slate-300">Exam</th>
                  <th className="py-3 font-bold text-center text-zinc-600 dark:text-slate-300">Status</th>
                  <th className="py-3 font-bold text-right text-zinc-600 dark:text-slate-300">Students</th>
                  <th className="py-3 font-bold text-right text-zinc-600 dark:text-slate-300">Submitted</th>
                  <th className="py-3 font-bold text-right text-zinc-600 dark:text-slate-300">Completion</th>
                  <th className="py-3 font-bold text-right text-zinc-600 dark:text-slate-300">Effective Acc</th>
                  <th className="py-3 font-bold text-right text-zinc-600 dark:text-slate-300">Speed</th>
                  <th className="py-3 font-bold text-right text-zinc-600 dark:text-slate-300">CFI</th>
                  <th className="py-3 font-bold text-center text-zinc-600 dark:text-slate-300">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800">
                {managedExamsHealth.map((exam) => (
                  <tr key={exam.id} className="hover:bg-zinc-50/70 dark:hover:bg-zinc-800/40">
                    <td className="py-3.5">
                      <p className="font-bold text-zinc-950 dark:text-slate-100">
                        {exam.title}
                      </p>
                      <p className="text-[11px] text-zinc-500 dark:text-slate-400">
                        {exam.subjectName} · {exam.className}
                      </p>
                    </td>
                    <td className="py-3.5 text-center">
                      <span className={`inline-block rounded-full border px-2.5 py-0.5 text-[10px] font-black ${statusBadgeCls(exam.status)}`}>
                        {exam.status}
                      </span>
                    </td>
                    <td className="py-3.5 text-right font-semibold text-zinc-700 dark:text-slate-300">
                      {exam.students}
                    </td>
                    <td className="py-3.5 text-right font-black text-indigo-600 dark:text-indigo-400">
                      {exam.submitted}
                    </td>
                    <td className="py-3.5 text-right font-bold text-emerald-600 dark:text-emerald-400">
                      {exam.completion}%
                    </td>
                    <td className="py-3.5 text-right font-black text-sky-600 dark:text-sky-400">
                      {exam.effectiveAccuracy !== null ? `${exam.effectiveAccuracy}%` : '—'}
                    </td>
                    <td className="py-3.5 text-right font-black text-cyan-600 dark:text-cyan-400">
                      {exam.speed !== null ? exam.speed : '—'}
                    </td>
                    <td className="py-3.5 text-right font-black text-purple-600 dark:text-purple-400">
                      {exam.cfi !== null ? exam.cfi : '—'}
                    </td>
                    <td className="py-3.5 text-center">
                      <Link
                        href={`/results`}
                        className="rounded-lg border border-zinc-200 bg-white px-2.5 py-1 text-[11px] font-bold text-zinc-700 shadow-2xs hover:bg-zinc-50 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-200"
                      >
                        Results →
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* PART 14: QUESTION PERFORMANCE */}
      <div className="rounded-3xl border border-zinc-200 bg-white p-6 shadow-xs dark:border-zinc-800 dark:bg-zinc-900">
        <div className="mb-4 flex items-center justify-between border-b border-zinc-100 pb-3 dark:border-zinc-800">
          <div>
            <h3 className="text-sm font-extrabold text-zinc-950 dark:text-slate-100">
              Question Performance
            </h3>
            <p className="text-xs text-zinc-500 dark:text-slate-400">
              Item-level correctness and latency telemetry scoped strictly to assigned subjects
            </p>
          </div>
          <span className="rounded-full bg-indigo-50 px-2.5 py-0.5 text-[10px] font-extrabold text-indigo-700 border border-indigo-200 dark:bg-indigo-950/70 dark:text-indigo-300 dark:border-indigo-800">
            Item Diagnostics
          </span>
        </div>

        <div className="grid gap-6 md:grid-cols-3">
          {/* Most Difficult */}
          <div className="rounded-2xl border border-rose-100 bg-rose-50/40 p-4 dark:border-rose-950/60 dark:bg-rose-950/20">
            <div className="flex items-center gap-2 mb-3">
              <span className="flex h-6 w-6 items-center justify-center rounded-lg bg-rose-600 text-xs font-bold text-white shadow-2xs">
                ▼
              </span>
              <h4 className="text-xs font-black uppercase tracking-wider text-rose-900 dark:text-rose-300">
                Most Difficult
              </h4>
            </div>
            {(teacherOverview?.questionPerformance?.mostDifficult ?? []).length === 0 ? (
              <p className="text-xs text-zinc-400">No question response data yet</p>
            ) : (
              <ul className="space-y-2">
                {teacherOverview?.questionPerformance?.mostDifficult.map((q, idx) => (
                  <li key={idx} className="flex flex-col text-xs">
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-rose-950 dark:text-rose-200">{q.label}</span>
                      <span className="text-[10px] text-zinc-500">{q.avgTimeSeconds}s avg</span>
                    </div>
                    <span className="line-clamp-1 text-[11px] text-zinc-600 dark:text-zinc-400">{q.questionText}</span>
                  </li>
                ))}
              </ul>
            )}
          </div>

          {/* Slowest */}
          <div className="rounded-2xl border border-amber-100 bg-amber-50/40 p-4 dark:border-amber-950/60 dark:bg-amber-950/20">
            <div className="flex items-center gap-2 mb-3">
              <span className="flex h-6 w-6 items-center justify-center rounded-lg bg-amber-600 text-xs font-bold text-white shadow-2xs">
                ⏱️
              </span>
              <h4 className="text-xs font-black uppercase tracking-wider text-amber-900 dark:text-amber-300">
                Slowest
              </h4>
            </div>
            {(teacherOverview?.questionPerformance?.slowest ?? []).length === 0 ? (
              <p className="text-xs text-zinc-400">No question response data yet</p>
            ) : (
              <ul className="space-y-2">
                {teacherOverview?.questionPerformance?.slowest.map((q, idx) => (
                  <li key={idx} className="flex flex-col text-xs">
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-amber-950 dark:text-amber-200">{q.label}</span>
                      <span className="text-[10px] text-zinc-500">{q.correctness}% correct</span>
                    </div>
                    <span className="line-clamp-1 text-[11px] text-zinc-600 dark:text-zinc-400">{q.questionText}</span>
                  </li>
                ))}
              </ul>
            )}
          </div>

          {/* High Error + Slow */}
          <div className="rounded-2xl border border-purple-100 bg-purple-50/40 p-4 dark:border-purple-950/60 dark:bg-purple-950/20">
            <div className="flex items-center gap-2 mb-3">
              <span className="flex h-6 w-6 items-center justify-center rounded-lg bg-purple-600 text-xs font-bold text-white shadow-2xs">
                ⚡
              </span>
              <h4 className="text-xs font-black uppercase tracking-wider text-purple-900 dark:text-purple-300">
                High Error + Slow
              </h4>
            </div>
            {(teacherOverview?.questionPerformance?.highErrorAndSlow ?? []).length === 0 ? (
              <p className="text-xs text-zinc-400">No high error + slow questions detected</p>
            ) : (
              <ul className="space-y-2">
                {teacherOverview?.questionPerformance?.highErrorAndSlow.map((q, idx) => (
                  <li key={idx} className="flex flex-col text-xs">
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-purple-950 dark:text-purple-200">{q.label}</span>
                    </div>
                    <span className="line-clamp-1 text-[11px] text-zinc-600 dark:text-zinc-400">{q.questionText}</span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </div>

      {/* PART 15: RESPONSE PACING */}
      <div className="rounded-3xl border border-zinc-200 bg-white p-6 shadow-xs dark:border-zinc-800 dark:bg-zinc-900">
        <div className="mb-4 flex items-center justify-between border-b border-zinc-100 pb-3 dark:border-zinc-800">
          <div>
            <h3 className="text-sm font-extrabold text-zinc-950 dark:text-slate-100">
              Response Pacing
            </h3>
            <p className="text-xs text-zinc-500 dark:text-slate-400">
              Four-quadrant speed and correctness classification across all candidate responses
            </p>
          </div>
          <span className="rounded-full bg-zinc-100 px-2.5 py-0.5 text-[10px] font-bold text-zinc-600 dark:bg-zinc-800 dark:text-zinc-400">
            Pacing Matrix
          </span>
        </div>

        <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
          <div className="rounded-2xl border border-emerald-200 bg-emerald-50/50 p-4 text-center dark:border-emerald-900/60 dark:bg-emerald-950/20">
            <span className="text-xs font-bold text-emerald-800 dark:text-emerald-300">Fast &amp; Accurate</span>
            <p className="mt-1 text-2xl font-black text-emerald-600 dark:text-emerald-400">
              {teacherOverview?.responsePacing?.fastAndAccurate ?? 0}%
            </p>
            <span className="text-[10px] text-emerald-700/80 dark:text-emerald-400/70">Mastery pace</span>
          </div>

          <div className="rounded-2xl border border-sky-200 bg-sky-50/50 p-4 text-center dark:border-sky-900/60 dark:bg-sky-950/20">
            <span className="text-xs font-bold text-sky-800 dark:text-sky-300">Slow but Accurate</span>
            <p className="mt-1 text-2xl font-black text-sky-600 dark:text-sky-400">
              {teacherOverview?.responsePacing?.slowButAccurate ?? 0}%
            </p>
            <span className="text-[10px] text-sky-700/80 dark:text-sky-400/70">Deliberate pace</span>
          </div>

          <div className="rounded-2xl border border-amber-200 bg-amber-50/50 p-4 text-center dark:border-amber-900/60 dark:bg-amber-950/20">
            <span className="text-xs font-bold text-amber-800 dark:text-amber-300">Fast but Inaccurate</span>
            <p className="mt-1 text-2xl font-black text-amber-600 dark:text-amber-400">
              {teacherOverview?.responsePacing?.fastButInaccurate ?? 0}%
            </p>
            <span className="text-[10px] text-amber-700/80 dark:text-amber-400/70">Rushed / Guessing</span>
          </div>

          <div className="rounded-2xl border border-rose-200 bg-rose-50/50 p-4 text-center dark:border-rose-900/60 dark:bg-rose-950/20">
            <span className="text-xs font-bold text-rose-800 dark:text-rose-300">Slow &amp; Inaccurate</span>
            <p className="mt-1 text-2xl font-black text-rose-600 dark:text-rose-400">
              {teacherOverview?.responsePacing?.slowAndInaccurate ?? 0}%
            </p>
            <span className="text-[10px] text-rose-700/80 dark:text-rose-400/70">Struggling</span>
          </div>
        </div>

        <p className="mt-3 text-right text-[10px] font-medium text-zinc-400">
          Threshold: {teacherOverview?.responsePacing?.thresholdDescription ?? 'Fast: response time ≤ 50% of time limit; Slow: > 50% of time limit'}
        </p>
      </div>

      {/* PART 16: SUBJECT PERFORMANCE */}
      <div className="rounded-3xl border border-zinc-200 bg-white p-6 shadow-xs dark:border-zinc-800 dark:bg-zinc-900">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3 border-b border-zinc-100 pb-3 dark:border-zinc-800">
          <div>
            <h3 className="text-sm font-extrabold text-zinc-950 dark:text-slate-100">
              Subject Performance
            </h3>
            <p className="text-xs text-zinc-500 dark:text-slate-400">
              Teacher-level comparison across assigned subjects and class cohorts
            </p>
          </div>
          <span className="rounded-full bg-indigo-50 px-2.5 py-0.5 text-[10px] font-extrabold text-indigo-700 border border-indigo-200 dark:bg-indigo-950/70 dark:text-indigo-300 dark:border-indigo-800">
            Assigned Subjects
          </span>
        </div>

        {filteredSubjectPerformance.length === 0 ? (
          <div className="py-8 text-center text-xs text-zinc-400">
            No subject telemetry available for selected cohort
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-zinc-200 dark:border-zinc-800">
                  <th className="py-3 font-bold text-zinc-600 dark:text-slate-300">Subject</th>
                  <th className="py-3 font-bold text-zinc-600 dark:text-slate-300">Class / Cohort</th>
                  <th className="py-3 font-bold text-right text-zinc-600 dark:text-slate-300">Effective Accuracy</th>
                  <th className="py-3 font-bold text-right text-zinc-600 dark:text-slate-300">Attempt Accuracy</th>
                  <th className="py-3 font-bold text-right text-zinc-600 dark:text-slate-300">Completion</th>
                  <th className="py-3 font-bold text-right text-zinc-600 dark:text-slate-300">Speed</th>
                  <th className="py-3 font-bold text-right text-zinc-600 dark:text-slate-300">Consistency</th>
                  <th className="py-3 font-bold text-right text-zinc-600 dark:text-slate-300">CFI</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800">
                {filteredSubjectPerformance.map((sub, idx) => (
                  <tr key={`${sub.subjectId}-${sub.classId || idx}`} className="hover:bg-zinc-50/70 dark:hover:bg-zinc-800/40">
                    <td className="py-3.5 font-bold text-zinc-950 dark:text-slate-100">
                      {formatSubjectName(sub.subjectName)}
                    </td>
                    <td className="py-3.5 font-semibold text-zinc-600 dark:text-slate-300">
                      <span className="rounded-md bg-indigo-50 px-2 py-0.5 text-[11px] font-bold text-indigo-700 dark:bg-indigo-950 dark:text-indigo-300">
                        {formatClassName(sub.className) || 'Assigned Cohort'}
                      </span>
                    </td>
                    <td className="py-3.5 text-right font-black text-sky-600 dark:text-sky-400">
                      {sub.effectiveAccuracy !== null ? `${sub.effectiveAccuracy}%` : '—'}
                    </td>
                    <td className="py-3.5 text-right font-black text-indigo-600 dark:text-indigo-400">
                      {sub.attemptAccuracy !== null ? `${sub.attemptAccuracy}%` : '—'}
                    </td>
                    <td className="py-3.5 text-right font-bold text-emerald-600 dark:text-emerald-400">
                      {sub.completionRate !== null ? `${sub.completionRate}%` : '—'}
                    </td>
                    <td className="py-3.5 text-right font-black text-cyan-600 dark:text-cyan-400">
                      {sub.speedScore !== null ? sub.speedScore : '—'}
                    </td>
                    <td className="py-3.5 text-right font-black text-amber-600 dark:text-amber-400">
                      {sub.consistency !== null ? `${sub.consistency}%` : '—'}
                    </td>
                    <td className="py-3.5 text-right font-black text-purple-600 dark:text-purple-400">
                      {sub.cfi !== null ? sub.cfi : '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
