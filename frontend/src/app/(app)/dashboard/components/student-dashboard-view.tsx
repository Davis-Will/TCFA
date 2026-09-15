'use client';

import React from 'react';
import Link from 'next/link';
import type { AuthUser } from '@/lib/auth-client';
import {
  formatSubjectName,
  formatClassName,
  formatExamTitle,
  formatTermName,
} from '@/lib/formatters';
import {
  ResponsiveContainer,
  RadarChart,
  Radar,
  PolarGrid,
  PolarAngleAxis,
  PolarRadiusAxis,
  BarChart,
  Bar,
  AreaChart,
  Area,
  PieChart,
  Pie,
  Cell,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
} from 'recharts';

export interface StudentExamItem {
  id: string;
  title: string;
  status: string;
  subject: { name: string; code: string };
  class: { name: string };
  attempts: Array<{ status: string }>;
}

export interface StudentScoreItem {
  id: string;
  status: string;
  submittedAt: string | null;
  totalAnswered: number;
  totalCorrect: number;
  totalTimeouts: number;
  totalMarksObtained: number;
  totalSpeedBonus?: number;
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

export interface StudentOverviewData {
  role: string;
  student: { name: string; class: string };
  totals: { examsTaken: number };
  latest: {
    accuracy: number;
    speed: number;
    speedSeconds?: number;
    consistency?: number;
    efficiency?: number;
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
    consistency?: number;
    efficiency?: number;
    fluency: number;
  }>;
}

interface StudentDashboardViewProps {
  user: AuthUser;
  myExams: StudentExamItem[] | null;
  myResults: StudentScoreItem[] | null;
  overview: StudentOverviewData | null;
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

function accColor(pct: number): string {
  if (pct >= 70) return '#10B981';
  if (pct >= 50) return '#4F46E5';
  return '#F43F5E';
}

function fluencyColor(level: string): string {
  const upper = (level || '').toUpperCase();
  if (upper.includes('EXCELLENT') || upper.includes('EXCEPTIONAL') || upper.includes('DISTINCTION')) return '#10B981';
  if (upper.includes('VERY GOOD') || upper.includes('HIGH') || upper.includes('CREDIT') || upper.includes('GOOD')) return '#3B82F6';
  if (upper.includes('PASS') || upper.includes('FAIR') || upper.includes('MODERATE') || upper.includes('MEDIUM')) return '#F59E0B';
  if (upper.includes('FAIL') || upper.includes('LOW') || upper.includes('POOR')) return '#F43F5E';
  return '#6366F1';
}

function fluencyBadgeCls(level: string): string {
  const upper = (level || '').toUpperCase();
  if (upper.includes('EXCELLENT') || upper.includes('EXCEPTIONAL') || upper.includes('DISTINCTION')) {
    return 'bg-emerald-100 text-emerald-800 border-emerald-300 dark:bg-emerald-950/70 dark:text-emerald-300 dark:border-emerald-800';
  }
  if (upper.includes('VERY GOOD') || upper.includes('HIGH') || upper.includes('CREDIT') || upper.includes('GOOD')) {
    return 'bg-blue-100 text-blue-800 border-blue-300 dark:bg-blue-950/70 dark:text-blue-300 dark:border-blue-800';
  }
  if (upper.includes('PASS') || upper.includes('FAIR') || upper.includes('MODERATE') || upper.includes('MEDIUM')) {
    return 'bg-amber-100 text-amber-800 border-amber-300 dark:bg-amber-950/70 dark:text-amber-300 dark:border-amber-800';
  }
  if (upper.includes('FAIL') || upper.includes('LOW') || upper.includes('POOR')) {
    return 'bg-rose-100 text-rose-800 border-rose-300 dark:bg-rose-950/70 dark:text-rose-300 dark:border-rose-800';
  }
  return 'bg-indigo-100 text-indigo-800 border-indigo-300 dark:bg-indigo-950/70 dark:text-indigo-300 dark:border-indigo-800';
}

function RingProgress({
  value,
  max = 100,
  size = 88,
  stroke = 9,
  color,
}: {
  value: number;
  max?: number;
  size?: number;
  stroke?: number;
  color: string;
}) {
  const r = (size - stroke) / 2;
  const circ = 2 * Math.PI * r;
  const filled = circ * (1 - Math.min(Math.max(value, 0), max) / max);
  const cx = size / 2;
  const cy = size / 2;
  return (
    <svg width={size} height={size}>
      <circle cx={cx} cy={cy} r={r} fill="none" stroke="#E2E8F0" strokeWidth={stroke} />
      <circle
        cx={cx}
        cy={cy}
        r={r}
        fill="none"
        stroke={color}
        strokeWidth={stroke}
        strokeDasharray={circ}
        strokeDashoffset={filled}
        strokeLinecap="round"
        transform={`rotate(-90 ${cx} ${cy})`}
      />
    </svg>
  );
}

export function StudentDashboardView({
  user,
  myExams,
  myResults,
  overview,
  loading,
  activeSession,
  currentTerm,
}: StudentDashboardViewProps) {
  const availableExams =
    myExams?.filter(
      (e) =>
        (e.status === 'PUBLISHED' || e.status === 'LIVE') &&
        e.attempts.length === 0
    ) ?? [];

  const studentResults = myResults ?? [];

  const questionsAnswered = studentResults.reduce(
    (acc, r) => acc + r.totalAnswered,
    0
  );
  const questionsCorrect = studentResults.reduce(
    (acc, r) => acc + r.totalCorrect,
    0
  );
  const questionsTimedOut = studentResults.reduce(
    (acc, r) => acc + r.totalTimeouts,
    0
  );

  const isAssessed =
    studentResults.length > 0 ||
    (overview?.latest?.fluencyScore !== null &&
      overview?.latest?.fluencyScore !== undefined);

  const overallAccuracy = studentResults.length
    ? Math.round(
        studentResults.reduce((acc, r) => acc + r.accuracyScore, 0) /
          studentResults.length
      )
    : null;

  const scoredResults = studentResults.filter((r) => r.cognitiveResult);
  const averageResponseSeconds = scoredResults.length
    ? scoredResults.reduce(
        (acc, r) => acc + r.cognitiveResult!.speedSeconds,
        0
      ) / scoredResults.length
    : null;

  const currentTermAccuracy =
    overview?.latest?.accuracy ?? overallAccuracy;
  const currentTermSpeed =
    overview?.latest?.speed ?? null;
  const currentTermConsistency =
    overview?.latest?.consistency ?? null;
  const currentTermFluency =
    overview?.latest?.fluencyScore ??
    (studentResults[0]?.fluencyScore
      ? Math.round(studentResults[0].fluencyScore * 10) / 10
      : null);

  const currentTermFluencyLevel =
    overview?.latest?.fluencyLevel ??
    studentResults[0]?.cognitiveResult?.fluencyLevel ??
    'N/A';

  const subjectScores = studentResults.reduce<Record<string, number[]>>(
    (acc, r) => {
      const name = r.exam.subject.name;
      (acc[name] ??= []).push(r.accuracyScore);
      return acc;
    },
    {}
  );

  const bestSubject = Object.entries(subjectScores)
    .map(([name, scores]) => ({
      name,
      avg: scores.reduce((a, b) => a + b, 0) / scores.length,
    }))
    .sort((a, b) => b.avg - a.avg)[0];

  // 1. 360° Radar Competency Polygon
  const radarData = [
    { metric: 'Accuracy', value: currentTermAccuracy ?? 0, fullMark: 100 },
    { metric: 'Fluency', value: currentTermFluency ?? 0, fullMark: 100 },
    { metric: 'Speed Score', value: currentTermSpeed ?? 0, fullMark: 100 },
    { metric: 'Consistency', value: currentTermConsistency ?? 0, fullMark: 100 },
    {
      metric: 'Completion',
      value: isAssessed ? 100 : 0,
      fullMark: 100,
    },
    {
      metric: 'Mastery',
      value: bestSubject ? Math.round(bestSubject.avg) : (currentTermAccuracy ?? 0),
      fullMark: 100,
    },
  ];

  // 2. Subject Mastery & Fluency Bar Chart
  const defaultSubData = [
    { name: 'No Data', fullName: 'No Data', Accuracy: 0, Fluency: 0 },
  ];
  const subjectChartData =
    overview?.subjectProgress && overview.subjectProgress.length > 0
      ? overview.subjectProgress.map((s) => {
          const formatted = formatSubjectName(s.subject);
          return {
            name: formatted.length > 12 ? formatted.slice(0, 10) + '…' : formatted,
            fullName: formatted,
            Accuracy: s.avgAccuracy,
            Fluency: s.avgFluency,
          };
        })
      : Object.entries(subjectScores).length > 0
      ? Object.entries(subjectScores).map(([subj, sc]) => {
          const formatted = formatSubjectName(subj);
          return {
            name: formatted.length > 12 ? formatted.slice(0, 10) + '…' : formatted,
            fullName: formatted,
            Accuracy: Math.round(sc.reduce((a, b) => a + b, 0) / sc.length),
            Fluency: currentTermFluency,
          };
        })
      : defaultSubData;

  // 3. Question Outcome Donut
  const incorrectCount = Math.max(
    0,
    questionsAnswered - questionsCorrect - questionsTimedOut
  );
  const outcomeData = [
    { name: 'Correct Answers', value: questionsCorrect, color: PALETTE.emerald },
    { name: 'Incorrect Answers', value: incorrectCount, color: PALETTE.rose },
    { name: 'Timed Out', value: questionsTimedOut, color: PALETTE.amber },
  ].filter((d) => d.value > 0);

  // 4. Longitudinal Timeline Growth Curve
  const timelineChartData =
    overview?.timeline && overview.timeline.length > 0
      ? overview.timeline.map((t, idx) => ({
          name: `${formatSubjectName(t.subject).slice(0, 4)} #${idx + 1}`,
          fullName: `${formatSubjectName(t.subject)} (${formatTermName(t.term)})`,
          Accuracy: t.accuracy,
          Fluency: t.fluency,
        }))
      : studentResults.length > 0
      ? [...studentResults].reverse().map((r, idx) => ({
          name: `Exam #${idx + 1}`,
          fullName: formatSubjectName(r.exam.subject.name),
          Accuracy: Math.round(r.accuracyScore),
          Fluency: Math.round(r.fluencyScore),
        }))
      : [];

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
      {/* 1. TCFA HERO BANNER */}
      <div className="relative overflow-hidden rounded-3xl bg-gradient-to-r from-zinc-900 via-indigo-950 to-slate-900 p-6 sm:p-8 text-white shadow-xl">
        <div className="absolute -right-10 -top-10 h-64 w-64 rounded-full bg-indigo-500/20 blur-3xl pointer-events-none" />
        <div className="absolute -left-10 bottom-0 h-48 w-48 rounded-full bg-purple-500/20 blur-3xl pointer-events-none" />
        <div className="relative z-10 flex flex-col justify-between gap-6 md:flex-row md:items-center">
          <div className="space-y-2 max-w-2xl">
            <div className="flex flex-wrap items-center gap-2">
              <div className="inline-flex items-center gap-2 rounded-full bg-white/10 px-3 py-1 text-xs font-bold text-indigo-200 backdrop-blur-md border border-white/15">
                <span className="h-2 w-2 rounded-full bg-emerald-400 animate-pulse" />
                TCFA Student Learning Intelligence
              </div>
              {activeSession && (
                <div className="inline-flex items-center gap-2 rounded-full bg-indigo-500/20 px-3 py-1 text-xs font-extrabold text-indigo-100 backdrop-blur-md border border-indigo-400/30">
                  <span>📅</span> Active Session: {activeSession.name}
                  {currentTerm && ` (${currentTerm.name})`}
                </div>
              )}
            </div>
            <h1 className="text-2xl sm:text-4xl font-black tracking-tight">
              Welcome back, {user.firstName}!
            </h1>
            <p className="text-xs sm:text-sm font-medium text-slate-300">
              Track your cognitive response pacing, accuracy trends, and curriculum mastery in real-time.
            </p>
            <div className="pt-2 flex flex-wrap items-center gap-3">
              <Link
                href="/exams/available"
                className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-indigo-500 via-purple-600 to-pink-600 hover:from-indigo-600 hover:to-pink-700 px-4 py-2 text-xs font-black shadow-lg shadow-indigo-500/30 transition-all hover:scale-[1.02]"
              >
                📝 Available Assessments ({availableExams.length})
              </Link>
              <Link
                href={`/students/${user.id}`}
                className="inline-flex items-center gap-2 rounded-xl bg-white/10 hover:bg-white/20 border border-white/20 px-4 py-2 text-xs font-extrabold transition-all"
              >
                🕸️ View 360° Intelligence Profile
              </Link>
            </div>
          </div>

          {/* FLUENCY SUMMARY RING CARD */}
          <div className="flex shrink-0 flex-col items-center gap-2 rounded-2xl border border-white/15 bg-white/10 p-5 backdrop-blur-md">
            <span className="text-[10px] font-black uppercase tracking-wider text-indigo-200">
              Current Term CFI
            </span>
            <div className="relative">
              <RingProgress
                value={currentTermFluency ?? 0}
                color={fluencyColor(currentTermFluencyLevel)}
                size={96}
                stroke={10}
              />
              <div className="absolute inset-0 flex flex-col items-center justify-center">
                <span className="text-2xl font-black text-white">{currentTermFluency !== null ? currentTermFluency : '—'}</span>
                <span className="text-[10px] font-bold text-slate-300">/100</span>
              </div>
            </div>
            <span className={`rounded-full border px-3 py-0.5 text-xs font-black ${fluencyBadgeCls(currentTermFluencyLevel)}`}>
              {currentTermFluencyLevel}
            </span>
            <div className="mt-1 flex items-center gap-2 text-[10px] font-bold text-indigo-200">
              <span>Acc: {currentTermAccuracy !== null ? `${currentTermAccuracy}%` : '—'}</span>
              <span>•</span>
              <span>Speed: {currentTermSpeed !== null ? `${currentTermSpeed}` : '—'}</span>
              <span>•</span>
              <span>Cons: {currentTermConsistency !== null ? `${currentTermConsistency}%` : '—'}</span>
            </div>
          </div>
        </div>
      </div>

      {/* 2. STAT KPI TILES */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <div className="rounded-2xl border border-zinc-200 bg-white p-5 shadow-xs dark:border-zinc-800 dark:bg-zinc-900">
          <span className="text-xs font-black uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
            Overall Accuracy
          </span>
          <p className="mt-2 text-3xl font-black tracking-tight text-indigo-600 dark:text-indigo-400">
            {overallAccuracy !== null ? `${overallAccuracy}%` : '—'}
          </p>
          <span className="text-[11px] font-semibold text-zinc-500 dark:text-zinc-400">
            {questionsCorrect} correct of {questionsAnswered} answered
          </span>
        </div>

        <div className="rounded-2xl border border-zinc-200 bg-white p-5 shadow-xs dark:border-zinc-800 dark:bg-zinc-900">
          <span className="text-xs font-black uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
            Mean Response Speed
          </span>
          <p className="mt-2 text-3xl font-black tracking-tight text-sky-600 dark:text-sky-400">
            {averageResponseSeconds !== null && averageResponseSeconds > 0
              ? `${averageResponseSeconds.toFixed(1)}s`
              : '—'}
          </p>
          <span className="text-[11px] font-semibold text-zinc-500 dark:text-zinc-400">
            Average time per answered item
          </span>
        </div>

        <div className="rounded-2xl border border-zinc-200 bg-white p-5 shadow-xs dark:border-zinc-800 dark:bg-zinc-900">
          <span className="text-xs font-black uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
            Best Performing Subject
          </span>
          <p className="mt-2 text-2xl font-black tracking-tight text-emerald-600 dark:text-emerald-400 truncate">
            {bestSubject?.name ?? '—'}
          </p>
          <span className="text-[11px] font-semibold text-zinc-500 dark:text-zinc-400">
            {bestSubject ? `${Math.round(bestSubject.avg)}% average accuracy` : 'Complete an exam to rank'}
          </span>
        </div>

        <div className="rounded-2xl border border-zinc-200 bg-white p-5 shadow-xs dark:border-zinc-800 dark:bg-zinc-900">
          <span className="text-xs font-black uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
            Completed Assessments
          </span>
          <p className="mt-2 text-3xl font-black tracking-tight text-purple-600 dark:text-purple-400">
            {studentResults.length}
          </p>
          <span className="text-[11px] font-semibold text-zinc-500 dark:text-zinc-400">
            {availableExams.length} upcoming pending
          </span>
        </div>
      </div>

      {/* 3. INTERACTIVE VISUAL CHARTS */}
      <div className="grid gap-6 lg:grid-cols-2">
        {/* CHART 1: 360° RADAR POLYGON */}
        <div className="rounded-3xl border border-zinc-200 bg-white p-6 shadow-xs dark:border-zinc-800 dark:bg-zinc-900">
          <div className="mb-4 flex items-center justify-between border-b border-zinc-100 pb-3 dark:border-zinc-800">
            <div>
              <h3 className="text-sm font-extrabold text-zinc-950 dark:text-slate-100">
                Cognitive Competency Polygon
              </h3>
              <p className="text-xs text-zinc-500 dark:text-slate-400">
                Multi-axis representation of your speed, accuracy, and efficiency
              </p>
            </div>
            <span className="rounded-full bg-indigo-50 px-2.5 py-0.5 text-[10px] font-extrabold text-indigo-700 border border-indigo-200 dark:bg-indigo-950/70 dark:text-indigo-300 dark:border-indigo-800">
              360° Profile
            </span>
          </div>
          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <RadarChart data={radarData}>
                <PolarGrid stroke="#e2e8f0" />
                <PolarAngleAxis
                  dataKey="metric"
                  tick={{ fontSize: 10, fontWeight: 700, fill: '#475569' }}
                />
                <PolarRadiusAxis domain={[0, 100]} stroke="#cbd5e1" />
                <Radar
                  name="My Performance"
                  dataKey="value"
                  stroke={PALETTE.indigo}
                  fill={PALETTE.indigo}
                  fillOpacity={0.25}
                  strokeWidth={2.5}
                />
                <Tooltip contentStyle={TOOLTIP_BOX} />
              </RadarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* CHART 2: SUBJECT ACCURACY & FLUENCY */}
        <div className="rounded-3xl border border-zinc-200 bg-white p-6 shadow-xs dark:border-zinc-800 dark:bg-zinc-900">
          <div className="mb-4 flex items-center justify-between border-b border-zinc-100 pb-3 dark:border-zinc-800">
            <div>
              <h3 className="text-sm font-extrabold text-zinc-950 dark:text-slate-100">
                Subject Accuracy vs Cognitive Fluency
              </h3>
              <p className="text-xs text-zinc-500 dark:text-slate-400">
                Comparing score percentage against pacing-adjusted fluency index
              </p>
            </div>
            <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-[10px] font-extrabold text-emerald-700 border border-emerald-200 dark:bg-emerald-950/70 dark:text-emerald-300 dark:border-emerald-800">
              Curriculum
            </span>
          </div>
          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={subjectChartData} barCategoryGap="25%" barGap={4}>
                <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
                <XAxis dataKey="name" tick={{ fontSize: 10, fontWeight: 700 }} stroke="#64748b" />
                <YAxis domain={[0, 100]} tick={{ fontSize: 10 }} stroke="#64748b" unit="%" />
                <Tooltip contentStyle={TOOLTIP_BOX} />
                <Legend
                  iconType="circle"
                  iconSize={8}
                  wrapperStyle={{ fontSize: '11px', fontWeight: 700 }}
                />
                <Bar dataKey="Accuracy" fill={PALETTE.indigo} radius={[4, 4, 0, 0]} name="Accuracy %" />
                <Bar dataKey="Fluency" fill={PALETTE.teal} radius={[4, 4, 0, 0]} name="Fluency Index" />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* CHART 3: PERFORMANCE TIMELINE GROWTH */}
        <div className="rounded-3xl border border-zinc-200 bg-white p-6 shadow-xs dark:border-zinc-800 dark:bg-zinc-900">
          <div className="mb-4 flex items-center justify-between border-b border-zinc-100 pb-3 dark:border-zinc-800">
            <div>
              <h3 className="text-sm font-extrabold text-zinc-950 dark:text-slate-100">
                Assessment Growth Trajectory
              </h3>
              <p className="text-xs text-zinc-500 dark:text-slate-400">
                Chronological accuracy and cognitive fluency progression
              </p>
            </div>
            <span className="rounded-full bg-purple-50 px-2.5 py-0.5 text-[10px] font-extrabold text-purple-700 border border-purple-200 dark:bg-purple-950/70 dark:text-purple-300 dark:border-purple-800">
              Trajectory
            </span>
          </div>
          <div className="h-72 w-full">
            {timelineChartData.length > 0 ? (
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={timelineChartData}>
                  <defs>
                    <linearGradient id="dbAccGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor={PALETTE.indigo} stopOpacity={0.3} />
                      <stop offset="95%" stopColor={PALETTE.indigo} stopOpacity={0} />
                    </linearGradient>
                    <linearGradient id="dbFluGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor={PALETTE.emerald} stopOpacity={0.3} />
                      <stop offset="95%" stopColor={PALETTE.emerald} stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
                  <XAxis dataKey="name" tick={{ fontSize: 9, fontWeight: 700 }} stroke="#64748b" />
                  <YAxis domain={[0, 100]} tick={{ fontSize: 10 }} stroke="#64748b" />
                  <Tooltip contentStyle={TOOLTIP_BOX} />
                  <Legend
                    iconType="circle"
                    iconSize={8}
                    wrapperStyle={{ fontSize: '11px', fontWeight: 700 }}
                  />
                  <Area
                    type="monotone"
                    dataKey="Accuracy"
                    stroke={PALETTE.indigo}
                    fill="url(#dbAccGrad)"
                    strokeWidth={2.5}
                    dot={{ r: 4, fill: PALETTE.indigo }}
                    name="Accuracy %"
                  />
                  <Area
                    type="monotone"
                    dataKey="Fluency"
                    stroke={PALETTE.emerald}
                    fill="url(#dbFluGrad)"
                    strokeWidth={2.5}
                    dot={{ r: 4, fill: PALETTE.emerald }}
                    name="Fluency Index"
                  />
                </AreaChart>
              </ResponsiveContainer>
            ) : (
              <div className="flex h-full w-full flex-col items-center justify-center text-center p-4">
                <span className="text-2xl mb-1">📈</span>
                <p className="text-xs font-bold text-zinc-700 dark:text-slate-300">
                  No longitudinal trajectory data available yet
                </p>
                <p className="text-[11px] text-zinc-500 dark:text-slate-400 mt-1">
                  Progression curves will plot as assessments are completed in this session
                </p>
              </div>
            )}
          </div>
        </div>

        {/* CHART 4: ITEM RESPONSE BREAKDOWN DONUT */}
        <div className="rounded-3xl border border-zinc-200 bg-white p-6 shadow-xs dark:border-zinc-800 dark:bg-zinc-900">
          <div className="mb-4 flex items-center justify-between border-b border-zinc-100 pb-3 dark:border-zinc-800">
            <div>
              <h3 className="text-sm font-extrabold text-zinc-950 dark:text-slate-100">
                Item Response Distribution
              </h3>
              <p className="text-xs text-zinc-500 dark:text-slate-400">
                Proportion of correct, incorrect, and timed out responses
              </p>
            </div>
            <span className="rounded-full bg-sky-50 px-2.5 py-0.5 text-[10px] font-extrabold text-sky-700 border border-sky-200 dark:bg-sky-950/70 dark:text-sky-300 dark:border-sky-800">
              {questionsAnswered} Answered
            </span>
          </div>
          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={
                    outcomeData.length
                      ? outcomeData
                      : [{ name: 'No Questions', value: 1, color: PALETTE.indigo }]
                  }
                  dataKey="value"
                  nameKey="name"
                  cx="50%"
                  cy="50%"
                  innerRadius={55}
                  outerRadius={85}
                  paddingAngle={3}
                  label={({ name, value }) =>
                    typeof name === 'string' ? `${name.split(' ')[0]}: ${value}` : `${value}`
                  }
                  labelLine={false}
                >
                  {(outcomeData.length ? outcomeData : [{ color: PALETTE.indigo }]).map(
                    (entry, index) => (
                      <Cell key={`oc-${index}`} fill={entry.color} />
                    )
                  )}
                </Pie>
                <Tooltip
                  contentStyle={TOOLTIP_BOX}
                  // eslint-disable-next-line @typescript-eslint/no-explicit-any
                  formatter={(v: any) => [`${v ?? 0} questions`, 'Count']}
                />
                <Legend
                  verticalAlign="bottom"
                  iconType="circle"
                  iconSize={8}
                  wrapperStyle={{ fontSize: '11px', fontWeight: 700 }}
                />
              </PieChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* 4. UPCOMING EXAMS & RECENT RESULTS */}
      <div className="grid gap-6 lg:grid-cols-2">
        {/* AVAILABLE EXAMS */}
        <div className="rounded-3xl border border-zinc-200 bg-white p-6 shadow-xs dark:border-zinc-800 dark:bg-zinc-900">
          <div className="mb-4 flex items-center justify-between border-b border-zinc-100 pb-3 dark:border-zinc-800">
            <div>
              <h3 className="text-sm font-extrabold text-zinc-950 dark:text-slate-100">
                Assigned Assessments
              </h3>
              <p className="text-xs text-zinc-500 dark:text-slate-400">
                Scheduled for your class cohort and ready to take
              </p>
            </div>
            <Link
              href="/exams/available"
              className="text-xs font-bold text-indigo-600 hover:underline dark:text-indigo-400"
            >
              View all ({availableExams.length})
            </Link>
          </div>
          {availableExams.length === 0 ? (
            <div className="py-10 text-center">
              <span className="text-3xl">🎉</span>
              <p className="mt-2 text-sm font-bold text-zinc-800 dark:text-slate-200">
                All caught up!
              </p>
              <p className="text-xs text-zinc-500 dark:text-slate-400">
                No assessments pending for your class right now.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {availableExams.slice(0, 4).map((exam) => (
                <div
                  key={exam.id}
                  className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-2xl border border-zinc-100 bg-zinc-50/60 p-4 transition-all hover:bg-zinc-100/70 dark:border-zinc-800 dark:bg-zinc-800/40"
                >
                  <div className="space-y-1">
                    <span className="inline-block rounded-md bg-indigo-100 px-2 py-0.5 text-[10px] font-black text-indigo-800 dark:bg-indigo-950 dark:text-indigo-300">
                      {formatSubjectName(exam.subject.name)}
                    </span>
                    <h4 className="text-sm font-bold text-zinc-900 dark:text-slate-100">
                      {formatExamTitle(exam.title)}
                    </h4>
                    <p className="text-xs text-zinc-500 dark:text-slate-400">
                      Cohort: {formatClassName(exam.class.name)}
                    </p>
                  </div>
                  <Link
                    href={`/take-exams/run/${exam.id}`}
                    className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-indigo-600 to-purple-600 hover:from-indigo-700 hover:to-purple-700 px-4 py-2 text-xs font-black text-white shadow-sm shadow-indigo-500/20 transition-all hover:scale-105"
                  >
                    ⚡ Start Exam
                  </Link>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* RECENT RESULTS */}
        <div className="rounded-3xl border border-zinc-200 bg-white p-6 shadow-xs dark:border-zinc-800 dark:bg-zinc-900">
          <div className="mb-4 flex items-center justify-between border-b border-zinc-100 pb-3 dark:border-zinc-800">
            <div>
              <h3 className="text-sm font-extrabold text-zinc-950 dark:text-slate-100">
                Recent Submissions
              </h3>
              <p className="text-xs text-zinc-500 dark:text-slate-400">
                Performance scorecard across your latest submissions
              </p>
            </div>
            <Link
              href="/results"
              className="text-xs font-bold text-indigo-600 hover:underline dark:text-indigo-400"
            >
              View all results
            </Link>
          </div>
          {studentResults.length === 0 ? (
            <div className="py-10 text-center">
              <span className="text-3xl">📝</span>
              <p className="mt-2 text-sm font-bold text-zinc-800 dark:text-slate-200">
                No results yet
              </p>
              <p className="text-xs text-zinc-500 dark:text-slate-400">
                Complete your first assessment to see your scorecard here.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {studentResults.slice(0, 4).map((attempt) => {
                const acc = Math.round(attempt.accuracyScore);
                return (
                  <div
                    key={attempt.id}
                    className="rounded-2xl border border-zinc-100 bg-zinc-50/60 p-4 dark:border-zinc-800 dark:bg-zinc-800/40"
                  >
                    <div className="flex items-center justify-between gap-2 mb-2">
                      <div>
                        <span className="text-xs font-bold text-zinc-900 dark:text-slate-100">
                          {formatSubjectName(attempt.exam.subject.name)}
                        </span>
                        <span className="ml-2 text-[10px] text-zinc-400 dark:text-slate-500">
                          {attempt.submittedAt
                            ? new Date(attempt.submittedAt).toLocaleDateString()
                            : 'Completed'}
                        </span>
                      </div>
                      <span
                        className="text-xs font-black"
                        style={{ color: accColor(acc) }}
                      >
                        {acc}% Accuracy
                      </span>
                    </div>
                    <div className="h-2 overflow-hidden rounded-full bg-zinc-200 dark:bg-zinc-700">
                      <div
                        className="h-full rounded-full"
                        style={{
                          width: `${acc}%`,
                          backgroundColor: accColor(acc),
                        }}
                      />
                    </div>
                    <div className="mt-2 flex items-center justify-between text-[11px] text-zinc-500 dark:text-slate-400">
                      <span>
                        Score:{' '}
                        <strong className="text-zinc-900 dark:text-slate-100">
                          {Math.min(
                            Number(attempt.totalMarks) || 100,
                            Number(
                              (
                                Number(attempt.totalMarksObtained) +
                                Number(attempt.totalSpeedBonus ?? 0)
                              ).toFixed(2),
                            ),
                          )}
                          /{Number(attempt.totalMarks)}
                        </strong>
                      </span>
                      <span>
                        Exam CFI: <strong className="text-indigo-600 dark:text-indigo-400">{Math.round(attempt.fluencyScore)}</strong>
                      </span>
                      <span>
                        Speed: <strong className="text-zinc-800 dark:text-slate-200">{attempt.cognitiveResult?.speedSeconds ?? attempt.totalTimeSpentSeconds}s</strong>
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
