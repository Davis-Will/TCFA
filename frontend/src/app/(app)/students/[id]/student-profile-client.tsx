'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { apiFetch } from '@/lib/api';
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
import {
  formatSubjectName,
  formatStudentName,
  formatClassName,
  formatTermName,
  formatSessionName,
  formatExamTitle,
  toTitleCase,
} from '@/lib/formatters';
import { ReportHeader, ReportWatermark } from '@/components/report-header';

interface StudentProfileData {
  availableTerms?: Array<{ id: string; name: string; isCurrent?: boolean; session?: { name: string } }>;
  selectedTermId?: string | null;
  student: {
    id: string;
    userId: string;
    firstName: string;
    lastName: string;
    email: string;
    username: string;
    admissionNumber: string | null;
    phone: string | null;
    gender: string | null;
    dateOfBirth: string | null;
    school: {
      id: string;
      name: string;
      code: string;
      logoUrl?: string | null;
      motto?: string | null;
      section?: string | null;
      address?: string | null;
      phone?: string | null;
      email?: string | null;
    };
    currentClass: { id: string; name: string };
    currentArm: { id: string; name: string } | null;
    currentSession: { id: string; name: string } | null;
  };
  classHistories: Array<{
    id: string;
    startDate: string;
    endDate: string | null;
    session: { id: string; name: string };
    class: { id: string; name: string };
    arm: { id: string; name: string } | null;
  }>;
  subjects: Array<{
    id: string;
    name: string;
    description: string | null;
    teachers: Array<{ id: string; firstName: string; lastName: string }>;
  }>;
  overallMetrics: {
    totalExams: number;
    completedExams: number;
    inProgressExams: number;
    abandonedExams: number;
    totalQuestionsAttempted: number;
    totalQuestionsAnswered: number;
    totalQuestionsUnanswered: number;
    totalCorrectAnswers: number;
    totalIncorrectAnswers: number;
    totalTimeouts: number;
    overallAccuracy: number;
    overallSpeedScore?: number | null;
    averageResponseSpeedSeconds: number;
    averageEfficiencyScore: number;
    overallFluencyScore: number;
    overallFluencyLevel: string;
  };
  subjectPerformance: Array<{
    subjectId: string;
    name: string;
    examsCount: number;
    accuracy: number;
    speedSeconds: number;
    fluencyScore: number;
  }>;
  strengths: string[];
  areasRequiringAttention: string[];
  timeline: Array<{
    attemptId: string;
    examId: string;
    examTitle: string;
    subjectName: string;
    className: string;
    termName: string;
    sessionName: string;
    date: string;
    startTime: string | null;
    submitTime: string | null;
    durationSeconds: number;
    expectedPerQuestionSeconds?: number;
    totalExpectedTimeSeconds?: number;
    totalQuestions: number;
    questionsAnswered: number;
    questionsUnanswered: number;
    correctAnswers: number;
    incorrectAnswers: number;
    score: number;
    totalMarks: number;
    accuracy: number;
    speedScore?: number | null;
    averageResponseTimeSeconds: number;
    fastestResponseSeconds: number;
    slowestResponseSeconds: number;
    efficiencyScore: number;
    fluencyScore: number;
    fluencyLevel: string;
  }>;
}

interface QuestionReviewItem {
  id: string;
  sequenceOrder: number;
  isAnswered: boolean;
  isCorrect: boolean;
  timedOut: boolean;
  selectedAnswer: string | null;
  marksAwarded?: number;
  speedBonusAwarded?: number;
  timeTakenSeconds: number | null;
  responseTimeMs?: number | null;
  question: {
    questionText: string;
    optionA: string;
    optionB: string;
    optionC: string;
    optionD: string;
    correctAnswer: string;
    marks: number;
    timeLimitSeconds?: number | null;
    explanation?: string | null;
  };
}

interface ReviewDetail {
  id: string;
  totalMarksObtained?: number | string;
  totalSpeedBonus?: number | string;
  totalMarks?: number | string;
  accuracyScore?: number | string;
  exam: {
    title: string;
    perQuestionTimeSeconds?: number | null;
    durationSeconds?: number | null;
    scoringStrategy?: 'MANUAL_LEGACY' | 'TCFA_STANDARD' | 'DYNAMIC_PERCENTAGE' | null;
    scoringSnapshot?: Record<string, unknown> | null;
    totalMarks?: number | string;
    correctScore?: number | string | null;
    wrongDeduction?: number | string | null;
    timeoutScore?: number | string | null;
    subject: { name: string };
  };
  cognitiveResult?: {
    accuracy: number;
    speedSeconds: number;
    fluencyScore: number;
    fluencyLevel: string;
  };
  answers: QuestionReviewItem[];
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

function fmtSecs(s: number): string {
  if (s <= 0) return '0s';
  const mins = Math.floor(s / 60);
  const rem = s % 60;
  if (mins === 0) return `${rem}s`;
  return rem > 0 ? `${mins}m ${rem}s` : `${mins}m`;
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

function PacingBar({
  actual,
  expected,
  unit = 's',
}: {
  actual: number;
  expected: number;
  unit?: string;
}) {
  const under = actual <= expected;
  const pct = expected > 0 ? Math.min((actual / expected) * 100, 100) : 0;
  const diff = Math.abs(expected - actual);
  const barCls = under ? 'h-full rounded-full bg-emerald-400' : 'h-full rounded-full bg-rose-400';
  const txtCls = under ? 'text-[11px] font-semibold text-emerald-600 dark:text-emerald-400' : 'text-[11px] font-semibold text-rose-600 dark:text-rose-400';
  const msg = under ? `⚡ ${diff}${unit} faster than limit` : `⏳ ${diff}${unit} over limit`;
  return (
    <div className="space-y-1">
      <div className="flex justify-between text-[11px]">
        <span className="font-semibold text-slate-700 dark:text-slate-300">
          Actual: {actual}{unit}
        </span>
        <span className="text-slate-400 dark:text-slate-500">
          Limit: {expected}{unit}
        </span>
      </div>
      <div className="relative h-2.5 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
        <div className={barCls} style={{ width: `${pct}%` }} />
      </div>
      <p className={txtCls}>{msg}</p>
    </div>
  );
}

export default function StudentProfileClient({ studentId }: { studentId: string }) {
  const [data, setData] = useState<StudentProfileData | null>(null);
  const [loading, setLoading] = useState(true);
  const [selectedTermId, setSelectedTermId] = useState<string>('');
  const [error, setError] = useState('');
  const [selectedAttemptId, setSelectedAttemptId] = useState<string | null>(null);
  const [reviewLoading, setReviewLoading] = useState(false);
  const [reviewDetail, setReviewDetail] = useState<ReviewDetail | null>(null);

  useEffect(() => {
    let ignore = false;
    const qs = selectedTermId ? `?termId=${selectedTermId}` : '';
    apiFetch<StudentProfileData>(`students/${studentId}/profile${qs}`)
      .then((res) => {
        if (!ignore) {
          setData(res);
          setLoading(false);
        }
      })
      .catch((err: unknown) => {
        if (!ignore) {
          setError(err instanceof Error ? err.message : 'Failed to load student profile');
          setLoading(false);
        }
      });
    return () => {
      ignore = true;
    };
  }, [studentId, selectedTermId]);

  async function openReviewModal(attemptId: string) {
    setSelectedAttemptId(attemptId);
    setReviewLoading(true);
    setReviewDetail(null);
    try {
      const res = await apiFetch<ReviewDetail>(`attempts/${attemptId}/review`);
      setReviewDetail(res);
    } catch (err: unknown) {
      alert(err instanceof Error ? err.message : 'Failed to fetch question review');
    } finally {
      setReviewLoading(false);
    }
  }

  if (loading) {
    return (
      <div className="flex h-64 flex-col items-center justify-center gap-3">
        <div className="h-10 w-10 animate-spin rounded-full border-4 border-indigo-600 border-t-transparent" />
        <span className="text-sm font-medium text-slate-500">Loading 360° Student Intelligence Profile...</span>
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="p-8">
        <div className="rounded-2xl border border-rose-200 bg-rose-50 p-6 text-rose-700 shadow dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-300">
          <h2 className="text-lg font-bold">Profile Load Error</h2>
          <p className="mt-2">{error || 'Student not found'}</p>
          <Link
            href="/students"
            className="mt-4 inline-block rounded-xl bg-rose-600 px-4 py-2 text-sm font-semibold text-white hover:bg-rose-700"
          >
            Back to Students
          </Link>
        </div>
      </div>
    );
  }

  const {
    student,
    overallMetrics: om,
    subjectPerformance,
    strengths,
    areasRequiringAttention,
    timeline,
    classHistories,
  } = data;

  // 1. Radar 360 Degree Competency Profile Data
  const speedIndex = Math.max(
    0,
    Math.min(100, Math.round(100 - (om.averageResponseSpeedSeconds - 15) * 2))
  );
  const completionRate =
    om.totalQuestionsAttempted > 0
      ? Math.round((om.totalQuestionsAnswered / om.totalQuestionsAttempted) * 100)
      : 100;
  const masteryIndex = Math.round(
    subjectPerformance.reduce((acc, s) => acc + s.accuracy, 0) /
      Math.max(1, subjectPerformance.length)
  );

  const radarData = [
    { metric: 'Accuracy', value: om.overallAccuracy, fullMark: 100 },
    { metric: 'Fluency', value: om.overallFluencyScore, fullMark: 100 },
    { metric: 'Speed Index', value: speedIndex, fullMark: 100 },
    { metric: 'Completion', value: completionRate, fullMark: 100 },
    { metric: 'Efficiency', value: om.averageEfficiencyScore, fullMark: 100 },
    { metric: 'Mastery', value: masteryIndex || om.overallAccuracy, fullMark: 100 },
  ];

  // 2. Subject Mastery & Fluency Comparison Bar Chart
  const defaultSubData = [
    { name: 'No Subjects', Accuracy: 0, Fluency: 0, Speed: 0, Exams: 0 },
  ];
  const subjectChartData = subjectPerformance.length
    ? subjectPerformance.map((s) => {
        const formatted = formatSubjectName(s.name);
        return {
          name: formatted.length > 12 ? formatted.slice(0, 10) + '…' : formatted,
          fullName: formatted,
          Accuracy: s.accuracy,
          Fluency: s.fluencyScore,
          Speed: s.speedSeconds,
          Exams: s.examsCount,
        };
      })
    : defaultSubData;

  // 3. Question Outcome Distribution (Pie / Donut)
  const questionOutcomeData = [
    {
      name: 'Correct Answers',
      value: om.totalCorrectAnswers,
      color: PALETTE.emerald,
    },
    {
      name: 'Incorrect Answers',
      value: om.totalIncorrectAnswers,
      color: PALETTE.rose,
    },
    {
      name: 'Timed Out',
      value: om.totalTimeouts,
      color: PALETTE.amber,
    },
    {
      name: 'Unanswered / Skipped',
      value: Math.max(0, om.totalQuestionsUnanswered - om.totalTimeouts),
      color: PALETTE.purple,
    },
  ].filter((d) => d.value > 0);

  // 4. Longitudinal Timeline Growth Trajectory (Area Chart)
  const timelineReversed = [...timeline].reverse();
  const timelineChartData = timelineReversed.length
    ? timelineReversed.map((item, idx) => ({
        name: `${formatSubjectName(item.subjectName).slice(0, 4)} #${idx + 1}`,
        fullName: `${formatExamTitle(item.examTitle)} (${formatSubjectName(item.subjectName)})`,
        Accuracy: item.accuracy,
        Fluency: item.fluencyScore,
        Score: Math.round((item.score / Math.max(1, item.totalMarks)) * 100),
        Date: new Date(item.date).toLocaleDateString(undefined, { month: 'short', day: 'numeric' }),
      }))
    : [];

  return (
    <div className="relative mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8 space-y-8">
      {/* Background School Watermark */}
      <ReportWatermark logoUrl={student.school.logoUrl} schoolName={student.school.name} />

      {/* PRINT-ONLY OFFICIAL HEADER */}
      <div className="hidden print:block mb-6">
        <ReportHeader
          school={student.school}
          reportTitle="360° STUDENT COGNITIVE INTELLIGENCE PROFILE"
          sessionName={student.currentSession?.name}
          className={student.currentClass?.name}
          armName={student.currentArm?.name}
        />
      </div>

      {/* HERO BANNER */}
      <div className="relative z-10 overflow-hidden rounded-3xl border border-slate-200 bg-white/95 backdrop-blur-xs shadow-sm dark:border-slate-800 dark:bg-slate-900/95 print:break-inside-avoid">
        <div className="h-2 bg-gradient-to-r from-indigo-500 via-purple-500 to-emerald-400" />
        <div className="p-6 sm:p-8">
          <div className="flex flex-col gap-6 lg:flex-row lg:items-start">
            <div className="flex flex-1 items-start gap-5">
              <div className="flex h-20 w-20 sm:h-24 sm:w-24 shrink-0 items-center justify-center overflow-hidden rounded-2xl border-2 border-zinc-200 dark:border-zinc-700 bg-white p-2 shadow-md shadow-indigo-500/10">
                {student.school.logoUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={student.school.logoUrl}
                    alt={student.school.name}
                    className="h-full w-full object-contain"
                  />
                ) : (
                  <div className="flex h-full w-full items-center justify-center rounded-xl bg-gradient-to-br from-indigo-500 to-purple-600 text-2xl sm:text-3xl font-extrabold text-white">
                    {student.firstName[0]}{student.lastName[0]}
                  </div>
                )}
              </div>
              <div className="space-y-1 min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <Link href="/students" className="text-xs font-semibold text-indigo-600 hover:underline dark:text-indigo-400">
                    ← Students Directory
                  </Link>
                  <span className="text-slate-300 dark:text-slate-700">|</span>
                  <span className="text-xs font-extrabold uppercase tracking-wider text-slate-400 dark:text-slate-500">
                    360° Intelligence Profile
                  </span>
                  {data.availableTerms && data.availableTerms.length > 0 && (
                    <div className="ml-auto flex items-center gap-1.5 print:hidden">
                      <label className="text-xs font-semibold text-slate-500">Term Scope:</label>
                      <select
                        value={selectedTermId}
                        onChange={(e) => setSelectedTermId(e.target.value)}
                        className="rounded-xl border border-slate-300 bg-white px-3 py-1 text-xs font-bold text-slate-800 shadow-sm focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                      >
                        <option value="">All Terms</option>
                        {data.availableTerms.map((t) => (
                          <option key={t.id} value={t.id}>
                            {formatTermName(t.name)} {t.session?.name ? `(${formatSessionName(t.session.name)})` : ''} {t.isCurrent ? '· Current' : ''}
                          </option>
                        ))}
                      </select>
                    </div>
                  )}
                </div>
                <h1 className="text-2xl font-black text-slate-900 sm:text-3xl dark:text-white truncate">
                  {formatStudentName(`${student.firstName} ${student.lastName}`)}
                </h1>
                <div className="flex items-center gap-2 text-sm font-medium text-slate-600 dark:text-slate-400">
                  {student.school.logoUrl && (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={student.school.logoUrl}
                      alt={student.school.name}
                      className="h-6 w-6 rounded-md object-contain bg-white p-0.5 border border-slate-200 dark:border-slate-700 shrink-0"
                    />
                  )}
                  <span className="truncate">{student.school.name}</span>
                  <span>·</span>
                  <strong className="text-slate-800 dark:text-slate-200 shrink-0">{formatClassName(student.currentClass?.name ?? 'N/A')}</strong>
                  {student.currentArm ? <span className="shrink-0">({toTitleCase(student.currentArm.name)})</span> : ''}
                </div>
                <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-500 dark:text-slate-400">
                  {student.admissionNumber && (
                    <span>Admission #: <strong className="text-slate-700 dark:text-slate-200">{student.admissionNumber}</strong></span>
                  )}
                  <span>Username: <strong className="text-slate-700 dark:text-slate-200">{student.username}</strong></span>
                  <span>Email: <strong className="text-slate-700 dark:text-slate-200">{student.email}</strong></span>
                  {student.gender && (
                    <span>Gender: <strong className="text-slate-700 dark:text-slate-200">{student.gender}</strong></span>
                  )}
                </div>
              </div>
            </div>

            {/* OVERALL FLUENCY BADGE & PRINT */}
            <div className="flex shrink-0 flex-col items-center gap-2 rounded-2xl border border-slate-100 bg-slate-50/80 px-8 py-5 dark:border-slate-800 dark:bg-slate-800/40">
              <span className="text-[11px] font-black uppercase tracking-wider text-slate-400">
                Cognitive Fluency
              </span>
              <div className="relative">
                <RingProgress
                  value={om.overallFluencyScore}
                  color={fluencyColor(om.overallFluencyLevel)}
                  size={100}
                  stroke={10}
                />
                <div className="absolute inset-0 flex flex-col items-center justify-center">
                  <span className="text-2xl font-black text-slate-900 dark:text-white">
                    {om.overallFluencyScore}
                  </span>
                  <span className="text-[10px] font-bold text-slate-400">/100</span>
                </div>
              </div>
              <span className={`rounded-full border px-3 py-0.5 text-xs font-black ${fluencyBadgeCls(om.overallFluencyLevel)}`}>
                {om.overallFluencyLevel}
              </span>
              <button
                onClick={() => window.print()}
                className="mt-1 rounded-xl border border-slate-200 bg-white px-3.5 py-1.5 text-xs font-bold text-slate-700 shadow-xs hover:bg-slate-50 print:hidden dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
              >
                🖨️ Export PDF Report
              </button>
            </div>
          </div>

          <div className="mt-6 grid grid-cols-2 gap-3 border-t border-slate-100 pt-6 sm:grid-cols-4 dark:border-slate-800">
            {([
              { label: 'Total Assessments', value: om.totalExams, cls: 'text-slate-900 dark:text-white' },
              { label: 'Completed Submissions', value: om.completedExams, cls: 'text-emerald-600 dark:text-emerald-400' },
              { label: 'In Progress', value: om.inProgressExams, cls: 'text-amber-500' },
              { label: 'Abandoned / Incomplete', value: om.abandonedExams, cls: 'text-rose-500' },
            ] as const).map(({ label, value, cls }) => (
              <div key={label} className="text-center rounded-xl bg-slate-50/50 p-3 dark:bg-slate-800/30">
                <span className={`block text-2xl font-black ${cls}`}>{value}</span>
                <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">{label}</span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* COGNITIVE SCORECARD TILES */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <div className="flex flex-col items-center rounded-2xl border border-slate-200 bg-white p-5 text-center shadow-xs dark:border-slate-800 dark:bg-slate-900">
          <span className="mb-3 text-[11px] font-black uppercase tracking-wider text-slate-400">Accuracy</span>
          <div className="relative mb-2">
            <RingProgress value={om.overallAccuracy} color={accColor(om.overallAccuracy)} size={88} stroke={9} />
            <div className="absolute inset-0 flex items-center justify-center">
              <span className="text-xl font-black text-slate-900 dark:text-white">{om.overallAccuracy}%</span>
            </div>
          </div>
          <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">{om.totalCorrectAnswers} correct of {om.totalQuestionsAnswered} answered</p>
        </div>

        <div className="flex flex-col items-center rounded-2xl border border-slate-200 bg-white p-5 text-center shadow-xs dark:border-slate-800 dark:bg-slate-900">
          <span className="mb-3 text-[11px] font-black uppercase tracking-wider text-slate-400">Response Speed &amp; Score</span>
          <div className="mb-2 flex items-baseline gap-1">
            <span className="text-4xl font-black text-sky-600 dark:text-sky-400">{om.averageResponseSpeedSeconds}</span>
            <span className="text-lg font-bold text-sky-400">s</span>
          </div>
          <span className="mb-2 rounded-full border border-sky-100 bg-sky-50 px-2.5 py-0.5 text-[11px] font-bold text-sky-700 dark:bg-sky-950/60 dark:text-sky-300 dark:border-sky-800">
            Speed Score: {om.overallSpeedScore !== null && om.overallSpeedScore !== undefined ? om.overallSpeedScore : '—'} / 100
          </span>
          <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">Mean duration per item response</p>
        </div>

        <div className="flex flex-col items-center rounded-2xl border border-slate-200 bg-white p-5 text-center shadow-xs dark:border-slate-800 dark:bg-slate-900">
          <span className="mb-3 text-[11px] font-black uppercase tracking-wider text-slate-400">Efficiency Index</span>
          <div className="relative mb-2">
            <RingProgress value={om.averageEfficiencyScore} color={accColor(om.averageEfficiencyScore)} size={88} stroke={9} />
            <div className="absolute inset-0 flex items-center justify-center">
              <span className="text-xl font-black text-slate-900 dark:text-white">{om.averageEfficiencyScore}</span>
            </div>
          </div>
          <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">Speed-accuracy calibrated index</p>
        </div>

        <div className="flex flex-col items-center rounded-2xl border border-slate-200 bg-white p-5 text-center shadow-xs dark:border-slate-800 dark:bg-slate-900">
          <span className="mb-3 text-[11px] font-black uppercase tracking-wider text-slate-400">Fluency Standing</span>
          <div className="relative mb-2">
            <RingProgress value={om.overallFluencyScore} color={fluencyColor(om.overallFluencyLevel)} size={88} stroke={9} />
            <div className="absolute inset-0 flex items-center justify-center">
              <span className="text-xl font-black text-slate-900 dark:text-white">{om.overallFluencyScore}</span>
            </div>
          </div>
          <span className={`rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${fluencyBadgeCls(om.overallFluencyLevel)}`}>
            {om.overallFluencyLevel}
          </span>
        </div>
      </div>

      {/* 360° VISUAL CHARTS SECTION */}
      <div className="grid gap-6 lg:grid-cols-2">
        {/* CHART 1: 360° RADAR COMPETENCY POLYGON */}
        <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-xs dark:border-slate-800 dark:bg-slate-900 print:break-inside-avoid">
          <div className="mb-4 flex items-center justify-between border-b border-slate-100 pb-3 dark:border-slate-800">
            <div>
              <h3 className="text-sm font-extrabold text-slate-900 dark:text-slate-100">
                360° Multi-Dimensional Competency Polygon
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Holistic cognitive attributes evaluating accuracy, speed, completion, and efficiency
              </p>
            </div>
            <span className="rounded-full bg-indigo-50 px-2.5 py-0.5 text-[10px] font-extrabold text-indigo-700 border border-indigo-200 dark:bg-indigo-950/70 dark:text-indigo-300 dark:border-indigo-800">
              360° Polygon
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
                  name="Student 360° Profile"
                  dataKey="value"
                  stroke={PALETTE.indigo}
                  fill={PALETTE.indigo}
                  fillOpacity={0.3}
                  strokeWidth={2.5}
                />
                <Tooltip contentStyle={TOOLTIP_BOX} />
                <Legend
                  iconType="circle"
                  iconSize={8}
                  wrapperStyle={{ fontSize: '11px', fontWeight: 700 }}
                />
              </RadarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* CHART 2: SUBJECT ACCURACY VS FLUENCY BAR CHART */}
        <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-xs dark:border-slate-800 dark:bg-slate-900 print:break-inside-avoid">
          <div className="mb-4 flex items-center justify-between border-b border-slate-100 pb-3 dark:border-slate-800">
            <div>
              <h3 className="text-sm font-extrabold text-slate-900 dark:text-slate-100">
                Subject Accuracy vs Cognitive Fluency
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Comparative curriculum mastery and pacing-adjusted fluency index
              </p>
            </div>
            <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-[10px] font-extrabold text-emerald-700 border border-emerald-200 dark:bg-emerald-950/70 dark:text-emerald-300 dark:border-emerald-800">
              Subjects
            </span>
          </div>
          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={subjectChartData} barCategoryGap="25%" barGap={4}>
                <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
                <XAxis dataKey="name" tick={{ fontSize: 10, fontWeight: 700 }} stroke="#64748b" />
                <YAxis domain={[0, 100]} tick={{ fontSize: 10 }} stroke="#64748b" />
                <Tooltip contentStyle={TOOLTIP_BOX} />
                <Legend
                  iconType="circle"
                  iconSize={8}
                  wrapperStyle={{ fontSize: '11px', fontWeight: 700 }}
                />
                <Bar dataKey="Accuracy" fill={PALETTE.indigo} radius={[4, 4, 0, 0]} name="Accuracy %" />
                <Bar dataKey="Fluency" fill={PALETTE.teal} radius={[4, 4, 0, 0]} name="Fluency Score" />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* CHART 3: LONGITUDINAL TRAJECTORY GROWTH AREA CHART */}
        <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-xs dark:border-slate-800 dark:bg-slate-900 print:break-inside-avoid">
          <div className="mb-4 flex items-center justify-between border-b border-slate-100 pb-3 dark:border-slate-800">
            <div>
              <h3 className="text-sm font-extrabold text-slate-900 dark:text-slate-100">
                Longitudinal Assessment Growth Trajectory
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Chronological accuracy and cognitive fluency progression over time
              </p>
            </div>
            <span className="rounded-full bg-purple-50 px-2.5 py-0.5 text-[10px] font-extrabold text-purple-700 border border-purple-200 dark:bg-purple-950/70 dark:text-purple-300 dark:border-purple-800">
              Growth Curve
            </span>
          </div>
          <div className="h-72 w-full">
            {timelineChartData.length > 0 ? (
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={timelineChartData}>
                  <defs>
                    <linearGradient id="stAccGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor={PALETTE.indigo} stopOpacity={0.35} />
                      <stop offset="95%" stopColor={PALETTE.indigo} stopOpacity={0} />
                    </linearGradient>
                    <linearGradient id="stFluGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor={PALETTE.emerald} stopOpacity={0.35} />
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
                    fill="url(#stAccGrad)"
                    strokeWidth={2.5}
                    dot={{ r: 4, fill: PALETTE.indigo }}
                    name="Accuracy %"
                  />
                  <Area
                    type="monotone"
                    dataKey="Fluency"
                    stroke={PALETTE.emerald}
                    fill="url(#stFluGrad)"
                    strokeWidth={2.5}
                    dot={{ r: 4, fill: PALETTE.emerald }}
                    name="Fluency Score"
                  />
                </AreaChart>
              </ResponsiveContainer>
            ) : (
              <div className="flex h-full w-full flex-col items-center justify-center text-center p-4">
                <span className="text-2xl mb-1">📈</span>
                <p className="text-xs font-bold text-slate-700 dark:text-slate-300">
                  No longitudinal assessment data recorded yet
                </p>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
                  Chronological accuracy and fluency curves will plot as assessments are completed
                </p>
              </div>
            )}
          </div>
        </div>

        {/* CHART 4: QUESTION RESPONSE OUTCOME DONUT */}
        <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-xs dark:border-slate-800 dark:bg-slate-900 print:break-inside-avoid">
          <div className="mb-4 flex items-center justify-between border-b border-slate-100 pb-3 dark:border-slate-800">
            <div>
              <h3 className="text-sm font-extrabold text-slate-900 dark:text-slate-100">
                Item Response Outcome Breakdown
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Proportion of correct, incorrect, timed out, and skipped responses
              </p>
            </div>
            <span className="rounded-full bg-sky-50 px-2.5 py-0.5 text-[10px] font-extrabold text-sky-700 border border-sky-200 dark:bg-sky-950/70 dark:text-sky-300 dark:border-sky-800">
              {om.totalQuestionsAttempted} Questions
            </span>
          </div>
          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={
                    questionOutcomeData.length
                      ? questionOutcomeData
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
                  {(questionOutcomeData.length ? questionOutcomeData : [{ color: PALETTE.indigo }]).map(
                    (entry, index) => (
                      <Cell key={`q-cell-${index}`} fill={entry.color} />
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

      {/* STRENGTHS & FOCUS AREAS */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-xs dark:border-slate-800 dark:bg-slate-900 print:break-inside-avoid">
          <h3 className="flex items-center gap-2 text-base font-extrabold text-slate-900 dark:text-slate-100">
            <span className="flex h-7 w-7 items-center justify-center rounded-xl bg-emerald-100 text-xs font-black text-emerald-700 dark:bg-emerald-950/80 dark:text-emerald-300">
              ✓
            </span>
            Demonstrated Academic Strengths
          </h3>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Subjects and cognitive domains with accuracy ≥70% and rapid, consistent response pacing.
          </p>
          <div className="mt-4 flex flex-wrap gap-2">
            {strengths.length > 0 ? (
              strengths.map((s, i) => (
                <span
                  key={i}
                  className="rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-1.5 text-xs font-bold text-emerald-800 dark:border-emerald-900/60 dark:bg-emerald-950/40 dark:text-emerald-300"
                >
                  {s}
                </span>
              ))
            ) : (
              <span className="text-xs italic text-slate-500">No specific strengths flagged yet</span>
            )}
          </div>
        </div>

        <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-xs dark:border-slate-800 dark:bg-slate-900 print:break-inside-avoid">
          <h3 className="flex items-center gap-2 text-base font-extrabold text-slate-900 dark:text-slate-100">
            <span className="flex h-7 w-7 items-center justify-center rounded-xl bg-rose-100 text-xs font-black text-rose-700 dark:bg-rose-950/80 dark:text-rose-300">
              !
            </span>
            Areas Requiring Focus &amp; Intervention
          </h3>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Accuracy below 50% or response pacing exceeding calibrated item time limits (&gt;20s/item).
          </p>
          <div className="mt-4 flex flex-wrap gap-2">
            {areasRequiringAttention.length > 0 ? (
              areasRequiringAttention.map((a, i) => (
                <span
                  key={i}
                  className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-1.5 text-xs font-bold text-rose-800 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-300"
                >
                  {a}
                </span>
              ))
            ) : (
              <span className="text-xs font-bold text-emerald-600 dark:text-emerald-400">
                No critical focus areas detected — excellent pacing &amp; accuracy across all subjects.
              </span>
            )}
          </div>
        </div>
      </div>

      {/* SUBJECT PERFORMANCE CARDS */}
      <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-xs dark:border-slate-800 dark:bg-slate-900 print:break-inside-avoid">
        <h3 className="text-base font-extrabold text-slate-900 dark:text-slate-100">
          Subject Mastery &amp; Response Telemetry
        </h3>
        <p className="mb-5 mt-1 text-xs text-slate-500 dark:text-slate-400">
          Curriculum breakdown per subject with pacing telemetry and fluency score
        </p>
        {subjectPerformance.length > 0 ? (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {subjectPerformance.map((sub) => (
              <div
                key={sub.subjectId}
                className="rounded-2xl border border-slate-200 bg-slate-50/60 p-4 dark:border-slate-800 dark:bg-slate-800/40"
              >
                <div className="mb-3 flex items-center justify-between">
                  <span className="text-sm font-bold text-slate-900 dark:text-slate-100">
                    {formatSubjectName(sub.name)}
                  </span>
                  {sub.accuracy >= 70 ? (
                    <span className="rounded-lg bg-emerald-100 px-2.5 py-0.5 text-[11px] font-black text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300">
                      Mastered
                    </span>
                  ) : sub.accuracy >= 50 ? (
                    <span className="rounded-lg bg-blue-100 px-2.5 py-0.5 text-[11px] font-black text-blue-800 dark:bg-blue-950 dark:text-blue-300">
                      Progressing
                    </span>
                  ) : (
                    <span className="rounded-lg bg-rose-100 px-2.5 py-0.5 text-[11px] font-black text-rose-800 dark:bg-rose-950 dark:text-rose-300">
                      Needs Support
                    </span>
                  )}
                </div>
                <div className="space-y-2.5">
                  <div>
                    <div className="mb-1 flex justify-between text-[11px]">
                      <span className="text-slate-500 font-semibold dark:text-slate-400">Accuracy</span>
                      <span className="font-extrabold" style={{ color: accColor(sub.accuracy) }}>
                        {sub.accuracy}%
                      </span>
                    </div>
                    <div className="h-2.5 overflow-hidden rounded-full bg-slate-200 dark:bg-slate-700">
                      <div
                        className="h-full rounded-full"
                        style={{ width: `${sub.accuracy}%`, backgroundColor: accColor(sub.accuracy) }}
                      />
                    </div>
                  </div>
                  <div className="flex justify-between text-xs text-slate-500 dark:text-slate-400 pt-1">
                    <span>Speed: <strong className="text-slate-800 dark:text-slate-200">{sub.speedSeconds}s/item</strong></span>
                    <span>Assessments: <strong className="text-slate-800 dark:text-slate-200">{sub.examsCount}</strong></span>
                    <span>Fluency: <strong className="text-indigo-600 dark:text-indigo-400">{sub.fluencyScore}</strong></span>
                  </div>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <p className="text-sm italic text-slate-500">No completed subject assessments logged yet</p>
        )}
      </div>

      {/* ASSESSMENT TIMELINE */}
      <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-xs dark:border-slate-800 dark:bg-slate-900">
        <h3 className="text-base font-extrabold text-slate-900 dark:text-slate-100">
          Assessment Timeline &amp; Telemetry Log
        </h3>
        <p className="mb-6 mt-1 text-xs text-slate-500 dark:text-slate-400">
          Full chronological evaluation log — click &quot;View Question-by-Question Review&quot; for granular item review
        </p>
        {timeline.length > 0 ? (
          <div className="space-y-5">
            {timeline.map((item) => {
              const totalExp = item.totalExpectedTimeSeconds ?? 0;
              const totalAct = item.durationSeconds;
              const qExp = item.expectedPerQuestionSeconds ?? 0;
              const qAct = item.averageResponseTimeSeconds;
              const totalFaster = totalAct <= totalExp;
              const totalPct = totalExp > 0 ? Math.min((totalAct / totalExp) * 100, 100) : 0;
              const accCls = item.accuracy >= 70 ? 'bg-emerald-400' : item.accuracy >= 50 ? 'bg-indigo-400' : 'bg-rose-400';
              return (
                <div
                  key={item.attemptId}
                  className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs dark:border-slate-800 dark:bg-slate-800/40 print:break-inside-avoid"
                >
                  <div className={`h-1.5 ${accCls}`} />
                  <div className="p-5">
                    <div className="mb-3 flex flex-wrap items-start gap-2">
                      <span className="rounded-lg bg-indigo-100 px-2.5 py-0.5 text-xs font-extrabold text-indigo-800 dark:bg-indigo-950 dark:text-indigo-300">
                        {formatSubjectName(item.subjectName)}
                      </span>
                      <h4 className="flex-1 text-base font-bold text-slate-900 dark:text-slate-100">
                        {formatExamTitle(item.examTitle)}
                      </h4>
                      <span className="rounded-lg bg-slate-100 px-2.5 py-0.5 text-xs font-semibold text-slate-500 dark:bg-slate-700 dark:text-slate-300">
                        {new Date(item.date).toLocaleDateString(undefined, { dateStyle: 'medium' })}
                      </span>
                    </div>
                    <p className="mb-4 text-xs text-slate-500 dark:text-slate-400">
                      Class: <strong className="text-slate-700 dark:text-slate-200">{formatClassName(item.className)}</strong> · Term: <strong className="text-slate-700 dark:text-slate-200">{formatTermName(item.termName)}</strong> · Session: <strong className="text-slate-700 dark:text-slate-200">{formatSessionName(item.sessionName)}</strong>
                    </p>
                    <div className="mb-5 grid grid-cols-2 gap-3 sm:grid-cols-5">
                      <div className="rounded-xl border border-indigo-100 bg-indigo-50/60 p-3 text-center dark:border-indigo-900/50 dark:bg-indigo-950/40">
                        <span className="block text-xl font-black text-indigo-700 dark:text-indigo-300">
                          {item.score}<span className="text-sm font-semibold text-indigo-400">/{item.totalMarks}</span>
                        </span>
                        <span className="text-[11px] font-bold uppercase tracking-wide text-indigo-400">Score</span>
                      </div>
                      <div
                        className="rounded-xl border p-3 text-center"
                        style={{
                          backgroundColor: `${accColor(item.accuracy)}15`,
                          borderColor: `${accColor(item.accuracy)}30`,
                        }}
                      >
                        <span className="block text-xl font-black" style={{ color: accColor(item.accuracy) }}>
                          {item.accuracy}%
                        </span>
                        <span className="text-[11px] font-bold uppercase tracking-wide" style={{ color: accColor(item.accuracy) }}>
                          Accuracy
                        </span>
                      </div>
                      <div className="rounded-xl border border-sky-100 bg-sky-50/60 p-3 text-center dark:border-sky-900/50 dark:bg-sky-950/40">
                        <span className="block text-xl font-black text-sky-700 dark:text-sky-300">
                          {qAct}s
                        </span>
                        <span className="text-[11px] font-bold uppercase tracking-wide text-sky-400">Avg Speed</span>
                      </div>
                      <div className="rounded-xl border border-cyan-100 bg-cyan-50/60 p-3 text-center dark:border-cyan-900/50 dark:bg-cyan-950/40">
                        <span className="block text-xl font-black text-cyan-700 dark:text-cyan-300">
                          {item.speedScore !== null && item.speedScore !== undefined ? item.speedScore : '—'}
                        </span>
                        <span className="text-[11px] font-bold uppercase tracking-wide text-cyan-400">Speed Score</span>
                      </div>
                      <div
                        className="rounded-xl border p-3 text-center"
                        style={{
                          backgroundColor: `${fluencyColor(item.fluencyLevel)}12`,
                          borderColor: `${fluencyColor(item.fluencyLevel)}28`,
                        }}
                      >
                        <span className="block text-xl font-black" style={{ color: fluencyColor(item.fluencyLevel) }}>
                          {item.fluencyScore}
                        </span>
                        <span className="text-[11px] font-bold uppercase tracking-wide" style={{ color: fluencyColor(item.fluencyLevel) }}>
                          Fluency
                        </span>
                      </div>
                    </div>
                    {totalExp > 0 && (
                      <div className="mb-4 rounded-xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-700 dark:bg-slate-800/50">
                        <h5 className="mb-3 text-[11px] font-bold uppercase tracking-wider text-slate-400">
                          Pacing Telemetry vs Calibrated Time Limit
                        </h5>
                        <div className="space-y-4">
                          <div>
                            <p className="mb-1.5 text-[11px] font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                              Total Assessment Duration
                            </p>
                            <div className="grid grid-cols-2 gap-4">
                              <div>
                                <p className="mb-1 text-[11px] text-slate-400">Expected limit</p>
                                <div className="h-3 w-full rounded-full bg-slate-200 dark:bg-slate-700" />
                                <p className="mt-1 text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                                  {fmtSecs(totalExp)}
                                </p>
                              </div>
                              <div>
                                <p className="mb-1 text-[11px] text-slate-400">Actual used</p>
                                <div className="h-3 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-700">
                                  <div
                                    className={`h-full rounded-full ${totalFaster ? 'bg-emerald-400' : 'bg-rose-400'}`}
                                    style={{ width: `${totalPct}%` }}
                                  />
                                </div>
                                <p className={`mt-1 text-[11px] font-semibold ${totalFaster ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'}`}>
                                  {fmtSecs(totalAct)}{' '}
                                  {totalFaster ? `⚡ ${fmtSecs(totalExp - totalAct)} faster` : `⏳ ${fmtSecs(totalAct - totalExp)} over limit`}
                                </p>
                              </div>
                            </div>
                          </div>
                          {qExp > 0 && (
                            <div>
                              <p className="mb-1.5 text-[11px] font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                                Item Pacing
                              </p>
                              <PacingBar actual={qAct} expected={qExp} />
                            </div>
                          )}
                        </div>
                      </div>
                    )}
                    <div className="mb-4 grid grid-cols-2 gap-2 text-xs sm:grid-cols-4">
                      <div className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 dark:border-slate-700 dark:bg-slate-800">
                        <span className="block font-medium text-slate-400">Questions</span>
                        <span className="font-bold text-slate-900 dark:text-white">{item.totalQuestions} total</span>
                        <span className="block text-[11px] text-slate-400">
                          {item.questionsAnswered} answered · {item.questionsUnanswered} skipped
                        </span>
                      </div>
                      <div className="rounded-xl border border-emerald-100 bg-emerald-50 px-3 py-2 dark:border-emerald-900/50 dark:bg-emerald-950/40">
                        <span className="block font-medium text-emerald-600 dark:text-emerald-400">Correct</span>
                        <span className="text-base font-black text-emerald-800 dark:text-emerald-200">
                          {item.correctAnswers}
                        </span>
                      </div>
                      <div className="rounded-xl border border-rose-100 bg-rose-50 px-3 py-2 dark:border-rose-900/50 dark:bg-rose-950/40">
                        <span className="block font-medium text-rose-500 dark:text-rose-400">Incorrect</span>
                        <span className="text-base font-black text-rose-800 dark:text-rose-200">
                          {item.incorrectAnswers}
                        </span>
                      </div>
                      <div className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 dark:border-slate-700 dark:bg-slate-800">
                        <span className="block font-medium text-slate-400">Response Range</span>
                        <span className="font-bold text-slate-900 dark:text-white">
                          {item.fastestResponseSeconds}s – {item.slowestResponseSeconds}s
                        </span>
                      </div>
                    </div>
                    <button
                      onClick={() => openReviewModal(item.attemptId)}
                      className="w-full rounded-xl bg-indigo-600 py-2.5 text-xs font-bold text-white shadow-sm transition hover:bg-indigo-700 print:hidden"
                    >
                      View Question-by-Question Review
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <p className="text-sm italic text-slate-500">No completed assessment records logged yet.</p>
        )}
      </div>

      {/* CLASS HISTORY */}
      <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-xs dark:border-slate-800 dark:bg-slate-900 print:break-inside-avoid">
        <h3 className="mb-4 text-base font-extrabold text-slate-900 dark:text-slate-100">
          Academic Progression &amp; Class History
        </h3>
        {classHistories.length > 0 ? (
          <div className="space-y-3">
            {classHistories.map((h) => (
              <div
                key={h.id}
                className="flex items-center justify-between rounded-2xl border border-slate-200 bg-slate-50/60 p-4 dark:border-slate-800 dark:bg-slate-800/40"
              >
                <div>
                  <span className="font-bold text-slate-900 dark:text-slate-100">
                    {h.class?.name ?? 'Class'}{h.arm ? ` (${h.arm.name})` : ''}
                  </span>
                  <span className="ml-3 text-xs text-slate-500 dark:text-slate-400">
                    Session: {h.session?.name}
                  </span>
                </div>
                <div className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                  {new Date(h.startDate).toLocaleDateString()}
                  {h.endDate ? ` - ${new Date(h.endDate).toLocaleDateString()}` : ' (Current)'}
                </div>
              </div>
            ))}
          </div>
        ) : (
          <p className="text-sm italic text-slate-500">No class progression history recorded.</p>
        )}
      </div>

      {/* QUESTION REVIEW MODAL */}
      {selectedAttemptId && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-sm">
          <div className="max-h-[90vh] w-full max-w-4xl overflow-y-auto rounded-3xl border border-slate-200 bg-white shadow-2xl dark:border-slate-800 dark:bg-slate-900">
            <div className="sticky top-0 z-10 flex items-center justify-between border-b border-slate-200 bg-white/95 p-5 backdrop-blur-sm dark:border-slate-800 dark:bg-slate-900/95">
              <div>
                <h3 className="text-lg font-bold text-slate-900 dark:text-white">
                  {reviewDetail ? reviewDetail.exam.title : 'Loading...'}
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Question-by-question response and pacing breakdown
                </p>
              </div>
              <button
                onClick={() => setSelectedAttemptId(null)}
                className="rounded-xl p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
              >
                ✕
              </button>
            </div>
            <div className="p-5">
              {reviewLoading ? (
                <div className="py-16 text-center">
                  <div className="inline-block h-8 w-8 animate-spin rounded-full border-4 border-indigo-600 border-t-transparent" />
                  <p className="mt-3 text-sm font-medium text-slate-500">Fetching question logs...</p>
                </div>
              ) : reviewDetail ? (() => {
                const strategy = reviewDetail.exam.scoringStrategy ?? 'MANUAL_LEGACY';
                const isTcfaStandard = strategy === 'TCFA_STANDARD';
                const isDynamicPct = strategy === 'DYNAMIC_PERCENTAGE';
                const isStrategyEngine = isTcfaStandard || isDynamicPct;

                const totalExamMarks = Number(reviewDetail.totalMarks ?? reviewDetail.exam.totalMarks ?? 100);
                const snapshot = reviewDetail.exam.scoringSnapshot as Record<string, unknown> | undefined;

                const knowledgePct = isDynamicPct
                  ? Number(snapshot?.knowledgePercentage ?? 50)
                  : isTcfaStandard
                  ? Number(snapshot?.knowledgePercentage ?? 50)
                  : 100;
                const speedPct = isDynamicPct
                  ? Number(snapshot?.speedPercentage ?? 50)
                  : isTcfaStandard
                  ? Number(snapshot?.speedPercentage ?? 50)
                  : 0;

                const knowledgePool = Number(((totalExamMarks * knowledgePct) / 100).toFixed(2));
                const speedPool = Number(((totalExamMarks * speedPct) / 100).toFixed(2));

                const totalQuestionsCount = reviewDetail.answers.length || 1;
                const kqPerQuestion = Number((knowledgePool / totalQuestionsCount).toFixed(2));
                const maxSpeedPerQuestion = Number((speedPool / totalQuestionsCount).toFixed(2));
                const maxPerQuestion = Number((totalExamMarks / totalQuestionsCount).toFixed(2));

                const knowledgeMarksEarned = reviewDetail.answers
                  .filter((a) => a.isCorrect)
                  .reduce(
                    (sum, a) =>
                      sum +
                      (isStrategyEngine
                        ? Number(a.marksAwarded ?? 0)
                        : (a.marksAwarded != null && Number(a.marksAwarded) > 0
                          ? Number(a.marksAwarded)
                          : (Number(a.question?.marks) || 1) * Number(reviewDetail.exam.correctScore ?? 1))),
                    0,
                  );

                const answersSpeedBonus = reviewDetail.answers.reduce(
                  (sum, a) => sum + Number(a.speedBonusAwarded ?? 0),
                  0,
                );

                const speedScoreEarned = isStrategyEngine
                  ? answersSpeedBonus
                  : (Number(reviewDetail.totalSpeedBonus) || answersSpeedBonus);

                const totalEarnedScore = Math.min(
                  totalExamMarks,
                  Number((knowledgeMarksEarned + speedScoreEarned).toFixed(2)),
                );

                const finalScorePct = Math.min(
                  100,
                  Math.round(
                    isStrategyEngine
                      ? (totalEarnedScore / (totalExamMarks || 1)) * 100
                      : (knowledgeMarksEarned / (totalExamMarks || 1)) * 100 + speedScoreEarned,
                  ),
                );

                const accuracyPct = Math.round(
                  reviewDetail.cognitiveResult?.accuracy ?? Number(reviewDetail.accuracyScore ?? 0),
                );

                return (
                <div className="space-y-4">
                  {/* Top Scorecard */}
                  <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 rounded-2xl border border-slate-200 bg-slate-50 p-4 text-xs font-semibold dark:border-slate-800 dark:bg-slate-800/50">
                    <div className="rounded-xl border border-zinc-200 bg-white p-3 dark:border-zinc-700 dark:bg-zinc-900">
                      <span className="block text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                        {isStrategyEngine ? 'Knowledge Score' : 'Base Score'}
                      </span>
                      <strong className="text-base font-black text-slate-900 dark:text-white">
                        {parseFloat(knowledgeMarksEarned.toFixed(2))} / {knowledgePool}
                      </strong>
                      <span className="block text-[10px] text-slate-400">
                        {knowledgePct}% pool · {kqPerQuestion} / item
                      </span>
                    </div>

                    <div className="rounded-xl border border-amber-200 bg-amber-50/50 p-3 dark:border-amber-900/40 dark:bg-amber-950/30">
                      <span className="block text-[10px] font-bold uppercase tracking-wider text-amber-700 dark:text-amber-400">
                        {isStrategyEngine ? 'Speed Score' : '⚡ Speed Bonus'}
                      </span>
                      <strong className="text-base font-black text-amber-800 dark:text-amber-300">
                        {parseFloat(speedScoreEarned.toFixed(2))} / {speedPool}
                      </strong>
                      <span className="block text-[10px] text-amber-600/70 dark:text-amber-400/70">
                        {speedPct}% speed pool
                      </span>
                    </div>

                    <div className="rounded-xl border border-indigo-200 bg-indigo-50/50 p-3 dark:border-indigo-900/40 dark:bg-indigo-950/30">
                      <span className="block text-[10px] font-bold uppercase tracking-wider text-indigo-700 dark:text-indigo-400">
                        {isStrategyEngine ? 'Final TCFA Score' : 'Final Score'}
                      </span>
                      <strong className="text-base font-black text-indigo-900 dark:text-indigo-200">
                        {parseFloat(totalEarnedScore.toFixed(2))} / {totalExamMarks}
                      </strong>
                      <span className="block text-[10px] text-indigo-600 dark:text-indigo-400">
                        {finalScorePct}% · {isStrategyEngine ? 'Knowledge + Speed' : 'Capped at 100%'}
                      </span>
                    </div>

                    <div className="rounded-xl border border-emerald-200 bg-emerald-50/50 p-3 dark:border-emerald-900/40 dark:bg-emerald-950/30">
                      <span className="block text-[10px] font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-400">
                        Accuracy & Fluency
                      </span>
                      <strong className="text-base font-black text-emerald-900 dark:text-emerald-200">
                        {accuracyPct}%
                      </strong>
                      <span className="block text-[10px] text-purple-700 dark:text-purple-300">
                        CFI: {reviewDetail.cognitiveResult?.fluencyScore ?? '—'} ({reviewDetail.cognitiveResult?.fluencyLevel ?? 'STANDARD'})
                      </span>
                    </div>
                  </div>

                  {reviewDetail.answers.map((ans, index) => {
                    const isCorrect = ans.isCorrect;
                    const timedOut = ans.timedOut;
                    const expected = ans.question.timeLimitSeconds ?? reviewDetail.exam.perQuestionTimeSeconds ?? 60;
                    const actual = ans.timeTakenSeconds ?? 0;
                    const optTexts: Record<string, string> = {
                      A: ans.question.optionA,
                      B: ans.question.optionB,
                      C: ans.question.optionC,
                      D: ans.question.optionD,
                    };
                    return (
                      <div key={ans.id} className="overflow-hidden rounded-2xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
                        <div className={`h-1.5 ${isCorrect ? 'bg-emerald-400' : timedOut ? 'bg-rose-500' : 'bg-amber-400'}`} />
                        <div className="p-4">
                          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                            <span className="rounded-md bg-indigo-100 px-2.5 py-0.5 text-xs font-bold text-indigo-800 dark:bg-indigo-950 dark:text-indigo-300">
                              Q{index + 1}
                            </span>
                            <div className="flex flex-wrap items-center gap-2">
                              <span className={`rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${isCorrect ? 'bg-emerald-100 text-emerald-800 border-emerald-300 dark:bg-emerald-950 dark:text-emerald-300 dark:border-emerald-800' : timedOut ? 'bg-amber-100 text-amber-800 border-amber-300 dark:bg-amber-950 dark:text-amber-300 dark:border-amber-800' : 'bg-rose-100 text-rose-800 border-rose-300 dark:bg-rose-950 dark:text-rose-300 dark:border-rose-800'}`}>
                                {isCorrect ? '✓ Correct' : timedOut ? '⏰ Timed Out' : '✗ Incorrect'}
                              </span>
                              {(() => {
                                const wDeduct = Number(reviewDetail.exam.wrongDeduction ?? 0);
                                const isIncorrect = !isCorrect && !timedOut;
                                const qDeduct = isIncorrect && wDeduct > 0 ? Number(((Number(ans.question.marks) || 1) * wDeduct).toFixed(2)) : 0;
                                const earnedK = isCorrect ? (Number(ans.marksAwarded ?? kqPerQuestion)) : (qDeduct > 0 ? -qDeduct : 0);
                                const earnedS = Number(ans.speedBonusAwarded ?? 0);
                                const qTotal = Number((earnedK + earnedS).toFixed(2));

                                if (isStrategyEngine) {
                                  return (
                                    <div className="flex flex-wrap items-center gap-1 text-[11px]">
                                      <span className={`rounded-md border px-2 py-0.5 font-bold ${
                                        earnedK > 0
                                          ? 'border-slate-200 bg-slate-100 text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300'
                                          : earnedK < 0
                                          ? 'border-rose-300 bg-rose-50 text-rose-800 dark:border-rose-800 dark:bg-rose-950 dark:text-rose-300'
                                          : 'border-slate-200 bg-slate-100 text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-400'
                                      }`}>
                                        Knowledge: {earnedK > 0 ? `+${parseFloat(earnedK.toFixed(2))}` : parseFloat(earnedK.toFixed(2))} / {kqPerQuestion}
                                      </span>
                                      {qDeduct > 0 && (
                                        <span className="rounded-md border border-rose-300 bg-rose-50 px-2 py-0.5 font-bold text-rose-800 dark:border-rose-800 dark:bg-rose-950 dark:text-rose-300">
                                          Wrong Deduction: -{qDeduct} marks
                                        </span>
                                      )}
                                      {earnedS > 0 && (
                                        <span className="rounded-md border border-amber-300 bg-amber-50 px-2 py-0.5 font-bold text-amber-800 dark:border-amber-700 dark:bg-amber-950 dark:text-amber-300">
                                          Speed: +{parseFloat(earnedS.toFixed(2))} / {maxSpeedPerQuestion}
                                        </span>
                                      )}
                                      <span className={`rounded-md border px-2 py-0.5 font-bold ${
                                        qTotal > 0
                                          ? 'border-indigo-200 bg-indigo-50 text-indigo-800 dark:border-indigo-800 dark:bg-indigo-950 dark:text-indigo-300'
                                          : qTotal < 0
                                          ? 'border-rose-300 bg-rose-50 text-rose-800 dark:border-rose-800 dark:bg-rose-950 dark:text-rose-300'
                                          : 'border-slate-200 bg-slate-100 text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300'
                                      }`}>
                                        Total: {qTotal > 0 ? `+${parseFloat(qTotal.toFixed(2))}` : parseFloat(qTotal.toFixed(2))} / {maxPerQuestion}
                                      </span>
                                    </div>
                                  );
                                }

                                const rawMarks = Number(ans.question.marks) || 1;
                                const qBase = rawMarks * Number(reviewDetail.exam.correctScore ?? 1);
                                const earnedBase = isCorrect ? qBase : (qDeduct > 0 ? -qDeduct : 0);
                                const bonus = Number(ans.speedBonusAwarded || 0);
                                const totalContr = Number((earnedBase + bonus).toFixed(2));

                                return (
                                  <div className="flex flex-wrap items-center gap-1 text-[11px]">
                                    <span className={`rounded-md border px-2 py-0.5 font-bold ${
                                      earnedBase > 0
                                        ? 'border-slate-200 bg-slate-100 text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300'
                                        : earnedBase < 0
                                        ? 'border-rose-300 bg-rose-50 text-rose-800 dark:border-rose-800 dark:bg-rose-950 dark:text-rose-300'
                                        : 'border-slate-200 bg-slate-100 text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-400'
                                    }`}>
                                      Knowledge: {earnedBase > 0 ? `+${earnedBase}` : earnedBase} / {qBase}
                                    </span>
                                    {qDeduct > 0 && (
                                      <span className="rounded-md border border-rose-300 bg-rose-50 px-2 py-0.5 font-bold text-rose-800 dark:border-rose-800 dark:bg-rose-950 dark:text-rose-300">
                                        Wrong Deduction: -{qDeduct} marks
                                      </span>
                                    )}
                                    {bonus > 0 && (
                                      <span className="rounded-md border border-amber-300 bg-amber-50 px-2 py-0.5 font-bold text-amber-800 dark:border-amber-700 dark:bg-amber-950 dark:text-amber-300">
                                        Speed: +{bonus}
                                      </span>
                                    )}
                                    <span className={`rounded-md border px-2 py-0.5 font-bold ${
                                      totalContr > 0
                                        ? 'border-indigo-200 bg-indigo-50 text-indigo-800 dark:border-indigo-800 dark:bg-indigo-950 dark:text-indigo-300'
                                        : totalContr < 0
                                        ? 'border-rose-300 bg-rose-50 text-rose-800 dark:border-rose-800 dark:bg-rose-950 dark:text-rose-300'
                                        : 'border-slate-200 bg-slate-100 text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300'
                                    }`}>
                                      Total: {totalContr > 0 ? `+${totalContr}` : totalContr}
                                    </span>
                                  </div>
                                );
                              })()}
                            </div>
                          </div>
                          <p className="mb-4 text-sm font-medium text-slate-800 dark:text-slate-200">{ans.question.questionText}</p>
                          {/* Multiple Choice Options */}
                          <div className="mb-4 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                            {(['A', 'B', 'C', 'D'] as const).map((letter) => {
                              const optText = optTexts[letter];
                              if (optText == null || optText.trim() === '') return null;
                              const isSelected = ans.selectedAnswer === letter;
                              const isCorrectOpt = ans.question.correctAnswer === letter;

                              let containerCls =
                                'border-slate-200 bg-slate-50 text-slate-800 dark:border-slate-800 dark:bg-slate-800/50 dark:text-slate-200';
                              let badgeEl = null;

                              if (isSelected && isCorrectOpt) {
                                containerCls =
                                  'border-emerald-500 bg-emerald-50 text-emerald-950 ring-2 ring-emerald-500/20 dark:border-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-200';
                                badgeEl = (
                                  <span className="ml-auto shrink-0 rounded-md bg-emerald-200 px-2 py-0.5 text-[10px] font-black text-emerald-900 dark:bg-emerald-900 dark:text-emerald-200">
                                    ✓ Your Answer (Correct)
                                  </span>
                                );
                              } else if (isSelected && !isCorrectOpt) {
                                containerCls =
                                  'border-rose-500 bg-rose-50 text-rose-950 ring-2 ring-rose-500/20 dark:border-rose-700 dark:bg-rose-950/60 dark:text-rose-200';
                                badgeEl = (
                                  <span className="ml-auto shrink-0 rounded-md bg-rose-200 px-2 py-0.5 text-[10px] font-black text-rose-900 dark:bg-rose-900 dark:text-rose-200">
                                    ✗ Your Answer (Incorrect)
                                  </span>
                                );
                              } else if (isCorrectOpt) {
                                containerCls =
                                  'border-emerald-300 bg-emerald-50/40 text-emerald-950 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-200';
                                badgeEl = (
                                  <span className="ml-auto shrink-0 rounded-md bg-emerald-100 px-2 py-0.5 text-[10px] font-black text-emerald-800 dark:bg-emerald-900/60 dark:text-emerald-300">
                                    ✓ Correct Answer
                                  </span>
                                );
                              }

                              return (
                                <div
                                  key={letter}
                                  className={`flex items-start gap-3 rounded-xl border p-3 text-xs ${containerCls}`}
                                >
                                  <span
                                    className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-lg text-xs font-black ${
                                      isSelected && isCorrectOpt
                                        ? 'bg-emerald-600 text-white'
                                        : isSelected && !isCorrectOpt
                                        ? 'bg-rose-600 text-white'
                                        : isCorrectOpt
                                        ? 'bg-emerald-600 text-white'
                                        : 'bg-slate-200 text-slate-700 dark:bg-slate-700 dark:text-slate-300'
                                    }`}
                                  >
                                    {letter}
                                  </span>
                                  <span className="font-semibold leading-snug flex-1">{optText}</span>
                                  {badgeEl}
                                </div>
                              );
                            })}
                          </div>

                          {/* Answer Comparison Summary */}
                          <div className="mb-4 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                            <div
                              className={`rounded-xl border p-3 text-xs ${
                                isCorrect
                                  ? 'border-emerald-200 bg-emerald-50/60 text-emerald-950 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-200'
                                  : timedOut
                                  ? 'border-amber-200 bg-amber-50/60 text-amber-950 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-200'
                                  : 'border-rose-200 bg-rose-50/60 text-rose-950 dark:border-rose-800 dark:bg-rose-950/40 dark:text-rose-200'
                              }`}
                            >
                              <span className="block font-bold text-[10px] uppercase opacity-75 mb-1">
                                Your Selected Answer
                              </span>
                              {ans.selectedAnswer ? (
                                <div className="flex items-start gap-1.5">
                                  <strong className="text-sm shrink-0">{ans.selectedAnswer}:</strong>
                                  <span className="font-semibold text-xs leading-snug">
                                    {optTexts[ans.selectedAnswer] || ans.selectedAnswer}
                                  </span>
                                </div>
                              ) : (
                                <span className="font-semibold italic text-amber-700 dark:text-amber-300">
                                  ⏰ No answer provided (Timed out / Skipped)
                                </span>
                              )}
                            </div>

                            {ans.question.correctAnswer && (
                              <div className="rounded-xl border border-emerald-200 bg-emerald-50/60 p-3 text-xs text-emerald-950 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-200">
                                <span className="block font-bold text-[10px] uppercase text-emerald-700 dark:text-emerald-300 mb-1">
                                  Official Correct Answer
                                </span>
                                <div className="flex items-start gap-1.5">
                                  <strong className="text-sm shrink-0 text-emerald-900 dark:text-white">
                                    {ans.question.correctAnswer}:
                                  </strong>
                                  <span className="font-semibold text-xs leading-snug text-emerald-950 dark:text-emerald-100">
                                    {optTexts[ans.question.correctAnswer] || ans.question.correctAnswer}
                                  </span>
                                  <span className="ml-auto font-black text-emerald-700 dark:text-emerald-300">✓</span>
                                </div>
                              </div>
                            )}
                          </div>

                          {ans.question.explanation && (
                            <div className="mb-4 rounded-xl border border-indigo-200 bg-indigo-50/70 p-3 text-xs text-indigo-950 dark:border-indigo-900/50 dark:bg-indigo-950/40 dark:text-indigo-200">
                              <span className="block font-black uppercase text-[10px] text-indigo-800 dark:text-indigo-300 mb-0.5">
                                💡 Explanation
                              </span>
                              <p className="font-medium">{ans.question.explanation}</p>
                            </div>
                          )}

                          <div className="rounded-xl border border-slate-100 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-800/50">
                            <PacingBar actual={actual} expected={expected} />
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              );
            })() : null}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
