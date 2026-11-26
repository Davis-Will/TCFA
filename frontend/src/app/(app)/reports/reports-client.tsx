'use client';

import { useCallback, useEffect, useState } from 'react';
import { apiFetch, ApiError } from '@/lib/api';
import {
  Badge,
  EmptyState,
  ErrorBanner,
} from '@/components/ui';
import {
  ReportHeader,
  ReportWatermark,
} from '@/components/report-header';
import {
  formatSubjectName,
  formatStudentName,
  formatClassName,
  formatTermName,
  formatSessionName,
  formatExamTitle,
  toTitleCase,
} from '@/lib/formatters';

interface SelectOption {
  id: string;
  name: string;
  code?: string;
  arms?: Array<{ id: string; name: string }>;
}

interface StudentReportBreakdown {
  subjectName: string;
  scoreObtained: number;
  totalMarks: number;
  percentage: number;
  accuracyPct: number;
  speedScore: number;
  speedSeconds: number;
  consistencyPct: number;
  fluencyIndex: number;
}

interface StudentClassSubjectRow {
  subjectId: string;
  subjectName: string;
  isAssessed: boolean;
  scoreObtained: number | null;
  totalMarks: number | null;
  percentageScore: number | null;
  classAveragePct: number | null;
  classHighestScore: number | null;
  classLowestScore: number | null;
  positionInSubject: number | null;
  totalRankedInSubject: number;
  accuracyPct: number | null;
  speedScore: number | null;
  speedSeconds: number | null;
  consistencyPct: number | null;
  completionRatePct: number | null;
  fluencyIndex: number | null;
  grade: string;
  remark: string;
}

interface StudentReportRow {
  rank: number | null;
  studentId: string;
  studentName: string;
  studentCode: string;
  gender?: string | null;
  className: string;
  armName: string | null;
  isAssessed?: boolean;
  status?: string;
  totalScoreObtained: number | null;
  totalPossibleScore: number | null;
  percentageScore: number | null;
  baseAcademicScore?: number | null;
  speedBonus?: number | null;
  correctCount: number;
  incorrectCount: number;
  unansweredCount: number;
  timeoutCount: number;
  accuracyPct: number | null;
  averageResponseTimeSeconds: number | null;
  speedScore: number | null;
  consistencyPct: number | null;
  completionRatePct: number | null;
  cognitiveFluencyIndex: number | null;
  periodCfi?: number | null;
  passed: boolean | null;
  grade?: string;
  academicRemark?: string;
  subjectBreakdown: StudentReportBreakdown[];
  allClassSubjects?: StudentClassSubjectRow[];
}

interface ClassPerformanceReportData {
  school: {
    name: string;
    code: string;
    logoUrl?: string | null;
    address?: string | null;
    motto?: string | null;
    section?: string | null;
    phone?: string | null;
  };
  meta: {
    academicSession: string;
    term: string;
    className: string;
    armName: string | null;
    subjectName: string | null;
    examTitle: string | null;
    period: string;
    generatedAt: string;
    rankingMethod: string;
    rankingLabel: string;
    classSubjects?: Array<{ id: string; name: string }>;
    gradingScale?: Array<{ grade: string; minScore: number; remark: string }>;
  };
  summary: {
    totalStudentsInClass: number;
    assessedStudentsCount: number;
    averageScorePct: number | null;
    classAccuracyPct: number | null;
    averageSpeedScore: number | null;
    averageConsistencyPct: number | null;
    averageResponseTimeSeconds: number | null;
    completionRatePct: number | null;
    passRatePct: number | null;
    highestScorePct: number | null;
    highestScoreStudentName?: string | null;
    lowestScorePct: number | null;
    lowestScoreStudentName?: string | null;
    highestAccuracyPct: number | null;
    highestAccuracyStudentName?: string | null;
    highestSpeedScore: number | null;
    highestSpeedStudentName?: string | null;
    fastestResponseTimeSeconds: number | null;
    fastestStudentName?: string | null;
    averageFluencyScore: number | null;
  };
  students: StudentReportRow[];
}

export function getRemarkFromGradingScale(
  score: number | null | undefined,
  scale?: Array<{ grade: string; minScore: number; remark: string }> | null,
): string {
  if (score === null || score === undefined || isNaN(score)) return 'Not Assessed';
  if (!scale || !Array.isArray(scale) || scale.length === 0) return 'N/A';
  const sorted = [...scale].sort((a, b) => b.minScore - a.minScore);
  for (const rule of sorted) {
    if (score >= rule.minScore) {
      return rule.remark || rule.grade;
    }
  }
  return sorted[sorted.length - 1]?.remark || sorted[sorted.length - 1]?.grade || 'N/A';
}

function getDynamicFormTeacherRemark(st: StudentReportRow): string {
  const name = st.studentName.split(' ')[0] || st.studentName;
  const fullName = st.studentName;
  const accuracy = st.accuracyPct ?? 0;
  const score = st.percentageScore ?? 0;

  if (!st.isAssessed || st.percentageScore === null) {
    return `${fullName} has no recorded assessment attempts for this reporting period. Form evaluation is pending completion of scheduled assessments.`;
  }

  const seed = (fullName + (st.studentCode || '') + st.className)
    .split('')
    .reduce((acc, char) => acc + char.charCodeAt(0), 0);

  // Find student's best & struggling subject if available
  const assessedSubjects = (st.allClassSubjects || []).filter(
    (s) => s.isAssessed && s.percentageScore !== null,
  );
  const bestSub =
    assessedSubjects.length > 0
      ? assessedSubjects.reduce(
          (max, s) =>
            s.percentageScore! > max.percentageScore! ? s : max,
          assessedSubjects[0],
        )
      : null;
  const weakSub =
    assessedSubjects.length > 1
      ? assessedSubjects.reduce(
          (min, s) =>
            s.percentageScore! < min.percentageScore! ? s : min,
          assessedSubjects[0],
        )
      : null;

  const pick = <T,>(arr: T[], offset = 0): T => arr[(seed + offset) % arr.length];

  if (score >= 85) {
    const openings = [
      `An exceptional academic triumph by ${fullName}!`,
      `Outstanding demonstration of intellectual mastery and diligence by ${fullName}.`,
      `${fullName} delivered a tour de force this term with an extraordinary ${score}% overall score.`,
      `Remarkable scholarship! ${name} has showcased top-tier cognitive agility and academic discipline.`,
    ];
    const bodies = [
      `Demonstrating a sharp accuracy rate of ${accuracy}% and rapid cognitive fluency (${st.cognitiveFluencyIndex} CFI), ${name} ranks #${st.rank} in ${st.className}.`,
      `With an accuracy of ${accuracy}% alongside decisive problem-solving, ${name} consistently sets the benchmark in ${st.className}.`,
      `${name} combines deep conceptual understanding with rapid execution, ranking #${st.rank} among peers.`,
    ];
    const closings = [
      bestSub && bestSub.percentageScore && bestSub.percentageScore >= 80
        ? `Particularly stellar in ${bestSub.subjectName} (${bestSub.percentageScore}%). Keep aiming for global heights!`
        : `Consistently exemplary across subjects. Maintain this commendable momentum.`,
      `A role model for classroom excellence. Commended for exemplary commitment to learning.`,
      `Superb effort. Keep nurturing this curiosity and leadership in future assessments.`,
    ];
    return `${pick(openings, 1)} ${pick(bodies, 2)} ${pick(closings, 3)}`;
  }

  if (score >= 70) {
    const openings = [
      `A very commendable academic outing by ${fullName}.`,
      `${fullName} achieved a strong ${score}% overall average with admirable dedication.`,
      `Impressive performance! ${name} exhibits steady intellectual growth and high capability.`,
      `Good academic fortitude shown by ${fullName} throughout this assessment cycle.`,
    ];
    const bodies = [
      `Securing an accuracy of ${accuracy}% (Ranked #${st.rank} in ${st.className}), ${name} demonstrates clear mastery in core curriculum topics.`,
      `${name} shows solid analytical competence with ${accuracy}% response accuracy and strong focus.`,
      `With consistent study habits, ${name} tackled diverse questions smoothly and placed #${st.rank} in class.`,
    ];
    const closings = [
      bestSub && bestSub.percentageScore && bestSub.percentageScore >= 70
        ? `Standout capability observed in ${bestSub.subjectName}. Polishing minor revision gaps will unlock distinction honors.`
        : `Focusing on consistency in timed practice will readily propel ${name} into top distinctions.`,
      `Well-earned result. Continued enthusiasm and targeted practice will yield even greater heights.`,
      `A commendable term. Keep pushing for mastery in every subject area.`,
    ];
    return `${pick(openings, 2)} ${pick(bodies, 3)} ${pick(closings, 4)}`;
  }

  if (score >= 55) {
    const openings = [
      `${fullName} posted a satisfactory performance of ${score}% overall.`,
      `A promising effort by ${fullName}, reflecting a respectable grasp of foundational concepts.`,
      `${name} achieved a fair score of ${score}%, demonstrating notable potential for growth.`,
      `Solid foundational work from ${fullName} this term, placing #${st.rank} in ${st.className}.`,
    ];
    const bodies = [
      `With an accuracy of ${accuracy}%, ${name} is progressing well but would benefit from refined time pacing and revision.`,
      `Shows positive engagement across subjects, though occasional lapses in question timing impacted final scores.`,
      `There is genuine potential evident, and reinforcing key textbook concepts will stabilize academic confidence.`,
    ];
    const closings = [
      weakSub && weakSub.percentageScore && weakSub.percentageScore < 50
        ? `Dedicated revision in ${weakSub.subjectName} (${weakSub.percentageScore}%) is advised to bolster overall standing.`
        : `With deliberate daily study habits, higher performance tiers are well within reach.`,
      `Consistent practice on complex questions will significantly lift accuracy and speed.`,
      `Encouraged to actively participate in class review sessions to consolidate subject grasp.`,
    ];
    return `${pick(openings, 3)} ${pick(bodies, 4)} ${pick(closings, 5)}`;
  }

  if (score >= 40) {
    const openings = [
      `${fullName} earned a score of ${score}% this term, pointing to areas requiring structured support.`,
      `A modest academic result from ${fullName}. There is room for meaningful improvement with guided focus.`,
      `${name} attained ${score}% overall (Rank #${st.rank}). Targeted academic interventions are necessary.`,
      `${fullName} showed effort, but the current ${score}% average highlights learning gaps that need prompt attention.`,
    ];
    const bodies = [
      `Current question accuracy (${accuracy}%) suggests partial comprehension of fundamental topics under timed conditions.`,
      `${name} encountered challenges in pacing and concept retention across several assessed areas.`,
      `Frequent timeouts or hurried responses have affected performance consistency.`,
    ];
    const closings = [
      weakSub
        ? `Immediate remedial review in ${weakSub.subjectName} alongside guided practice will bring valuable recovery.`
        : `Structured tutoring and closer homework supervision are recommended to reinforce core topics.`,
      `A disciplined study schedule and regular mock revisions will help rebuild confidence and subject grasp.`,
      `With committed effort and teacher guidance, ${name} can steadily elevate overall grades next term.`,
    ];
    return `${pick(openings, 4)} ${pick(bodies, 5)} ${pick(closings, 6)}`;
  }

  // Critical / Below 40%
  const openings = [
    `${fullName} completed the term with an overall score of ${score}%, indicating an urgent need for academic remediation.`,
    `A challenging assessment cycle for ${fullName} (${score}% overall). Proactive, structured assistance is required.`,
    `${name} scored ${score}% (Rank #${st.rank} in ${st.className}). Immediate, focused intervention is advised.`,
    `Performance overview for ${fullName} (${score}%) reveals significant conceptual and pacing hurdles.`,
  ];
  const bodies = [
    `Recorded accuracy of ${accuracy}% demonstrates difficulties in navigating exam questions within allotted time limits.`,
    `Fundamental subject concepts require thorough re-teaching and systematic reinforcement.`,
    `${name} struggled with timed decision-making, resulting in unattempted and hurried answers.`,
  ];
  const closings = [
    weakSub
      ? `Priority remedial focus is strongly recommended, especially in ${weakSub.subjectName} (${weakSub.percentageScore}%). Close parent-teacher collaboration is key.`
      : `Intensive one-on-one remedial sessions and step-by-step foundation drills are urgently advised.`,
    `Establishing a monitored study routine and revisiting fundamental syllabus modules will foster steady recovery.`,
    `With persistent effort, patient guidance, and targeted support, ${name} can rebuild foundational knowledge and thrive.`,
  ];
  return `${pick(openings, 5)} ${pick(bodies, 6)} ${pick(closings, 7)}`;
}

function sortReportStudents(rawList: StudentReportRow[] | undefined, rankingMethod: string): StudentReportRow[] {
  if (!rawList) return [];

  const assessed = rawList.filter((s) => s.isAssessed);
  const unassessed = rawList.filter((s) => !s.isAssessed);

  const sortFns: Record<string, (a: StudentReportRow, b: StudentReportRow) => number> = {
    OVERALL_BEST: (a, b) => (b.cognitiveFluencyIndex ?? 0) - (a.cognitiveFluencyIndex ?? 0),
    COGNITIVE_FLUENCY: (a, b) => (b.cognitiveFluencyIndex ?? 0) - (a.cognitiveFluencyIndex ?? 0),
    HIGHEST_FLUENCY: (a, b) => (b.cognitiveFluencyIndex ?? 0) - (a.cognitiveFluencyIndex ?? 0),
    HIGHEST_SCORE: (a, b) => (b.percentageScore ?? 0) - (a.percentageScore ?? 0),
    ACADEMIC_SCORE: (a, b) => (b.percentageScore ?? 0) - (a.percentageScore ?? 0),
    HIGHEST_ACCURACY: (a, b) => (b.accuracyPct ?? 0) - (a.accuracyPct ?? 0),
    HIGHEST_SPEED: (a, b) => (b.speedScore ?? 0) - (a.speedScore ?? 0),
    FASTEST_RESPONSE: (a, b) => (a.averageResponseTimeSeconds ?? 999) - (b.averageResponseTimeSeconds ?? 999),
    BEST_SPEED_ACCURACY: (a, b) =>
      (b.speedScore ?? 0) * 0.45 +
      (b.accuracyPct ?? 0) * 0.55 -
      ((a.speedScore ?? 0) * 0.45 + (a.accuracyPct ?? 0) * 0.55),
    LOWEST_PERFORMANCE: (a, b) => (a.percentageScore ?? 0) - (b.percentageScore ?? 0),
    ALPHABETICAL: (a, b) => a.studentName.localeCompare(b.studentName),
  };

  const fn = sortFns[rankingMethod] ?? sortFns.OVERALL_BEST;
  const sortedAssessed = [...assessed].sort((a, b) => {
    const primary = fn(a, b);
    if (Math.abs(primary) > 0.001) return primary;
    const bPct = b.percentageScore ?? 0;
    const aPct = a.percentageScore ?? 0;
    if (Math.abs(bPct - aPct) > 0.001) return bPct - aPct;
    const bAcc = b.accuracyPct ?? 0;
    const aAcc = a.accuracyPct ?? 0;
    if (Math.abs(bAcc - aAcc) > 0.001) return bAcc - aAcc;
    const bSpd = b.speedScore ?? 0;
    const aSpd = a.speedScore ?? 0;
    if (Math.abs(bSpd - aSpd) > 0.001) return bSpd - aSpd;
    const bCns = b.consistencyPct ?? 0;
    const aCns = a.consistencyPct ?? 0;
    if (Math.abs(bCns - aCns) > 0.001) return bCns - aCns;
    return a.studentName.localeCompare(b.studentName);
  });

  const rankedAssessed = sortedAssessed.map((st, idx) => ({ ...st, rank: idx + 1 }));
  const sortedUnassessed = [...unassessed].sort((a, b) => a.studentName.localeCompare(b.studentName));
  const rankedUnassessed = sortedUnassessed.map((st) => ({ ...st, rank: null }));

  return [...rankedAssessed, ...rankedUnassessed];
}

export function ReportsClient({ roleCode }: { roleCode: string }) {
  const isSuper = roleCode === 'SUPER_ADMIN';

  // Filters
  const [schools, setSchools] = useState<SelectOption[]>([]);
  const [classes, setClasses] = useState<SelectOption[]>([]);
  const [arms, setArms] = useState<SelectOption[]>([]);
  const [terms, setTerms] = useState<SelectOption[]>([]);
  const [subjects, setSubjects] = useState<SelectOption[]>([]);
  const [exams, setExams] = useState<SelectOption[]>([]);
  const [students, setStudents] = useState<SelectOption[]>([]);

  const [schoolId, setSchoolId] = useState('');
  const [classId, setClassId] = useState('');
  const [armId, setArmId] = useState('');
  const [termId, setTermId] = useState('');
  const [subjectId, setSubjectId] = useState('');
  const [examId, setExamId] = useState('');
  const [studentId, setStudentId] = useState('');
  const [rankingMethod, setRankingMethod] = useState<string>('OVERALL_BEST');
  const [reportMode, setReportMode] = useState<'CLASS_PERFORMANCE' | 'CLASS_SUMMARY' | 'INDIVIDUAL_REPORT'>('CLASS_PERFORMANCE');
  const [broadsheetLayout, setBroadsheetLayout] = useState<'MATRIX' | 'CARDS'>('MATRIX');

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [report, setReport] = useState<ClassPerformanceReportData | null>(null);

  const [activeSession, setActiveSession] = useState<{ id: string; name: string } | null>(null);

  // Load cascading filter options
  useEffect(() => {
    if (isSuper) {
      apiFetch<SelectOption[] | { items: SelectOption[] }>('schools')
        .then((res) => setSchools(Array.isArray(res) ? res : res?.items ?? []))
        .catch(() => {});
    }

    const classQs = schoolId ? `?schoolId=${schoolId}` : '';
    apiFetch<SelectOption[] | { items: SelectOption[] }>(`classes${classQs}`)
      .then((res) => setClasses(Array.isArray(res) ? res : res?.items ?? []))
      .catch(() => {});

    const sessionQs = schoolId ? `?schoolId=${schoolId}` : '';
    apiFetch<{ id: string; name: string }>(`academics/sessions/active${sessionQs}`)
      .then((sess) => setActiveSession(sess))
      .catch(() => setActiveSession(null));

    const termQs = schoolId ? `?schoolId=${schoolId}` : '';
    apiFetch<unknown[] | { items: unknown[] }>(`academics/terms${termQs}`)
      .then((res) => {
        const raw = Array.isArray(res) ? res : res?.items ?? [];
        const options: SelectOption[] = raw.map((t) => {
          const item = t as Record<string, unknown>;
          const termName = (item.name as string) || 'Term';
          const isCurrent = Boolean(item.isCurrent);
          return {
            id: item.id as string,
            name: `${termName}${isCurrent ? ' (Current)' : ''}`,
          };
        });
        setTerms(options);
        setTermId((prev) => (prev && !options.some((t) => t.id === prev) ? '' : prev));
      })
      .catch(() => setTerms([]));
  }, [isSuper, schoolId]);

  // Load arms & class-scoped subjects when class changes
  useEffect(() => {
    if (!classId) return;

    apiFetch<SelectOption[]>(`classes/${classId}/arms`)
      .then((res) => setArms(res ?? []))
      .catch(() => setArms([]));

    apiFetch<SelectOption[]>(`subjects?classId=${classId}`)
      .then((res) => setSubjects(res ?? []))
      .catch(() => setSubjects([]));

    apiFetch<unknown[] | { items: unknown[] }>(`students?classId=${classId}`)
      .then((res) => {
        const raw = Array.isArray(res) ? res : res?.items ?? [];
        setStudents(
          raw.map((s) => {
            const item = s as Record<string, unknown>;
            const user = item.user as Record<string, unknown> | undefined;
            const firstName = (user?.firstName ?? item.firstName ?? '') as string;
            const lastName = (user?.lastName ?? item.lastName ?? '') as string;
            const name = `${firstName} ${lastName}`.trim() || (item.name as string) || 'Student';
            return { id: (item.id ?? item.userId) as string, name };
          }),
        );
      })
      .catch(() => setStudents([]));
  }, [classId]);

  // Load exams when class or subject changes
  useEffect(() => {
    const params = new URLSearchParams();
    if (classId) params.set('classId', classId);
    if (subjectId) params.set('subjectId', subjectId);
    if (termId) params.set('termId', termId);

    apiFetch<unknown[] | { items: unknown[] }>(`exams?${params.toString()}`)
      .then((res) => {
        const raw = Array.isArray(res) ? res : res?.items ?? [];
        setExams(
          raw.map((ex) => {
            const item = ex as Record<string, unknown>;
            return { id: item.id as string, name: (item.name ?? item.title ?? 'Exam') as string };
          }),
        );
      })
      .catch(() => setExams([]));
  }, [classId, subjectId, termId]);

  // Fetch Report
  const fetchReport = useCallback(() => {
    const params = new URLSearchParams();
    if (schoolId) params.set('schoolId', schoolId);
    if (classId) params.set('classId', classId);
    if (armId) params.set('armId', armId);
    if (termId) params.set('termId', termId);
    if (subjectId) params.set('subjectId', subjectId);
    if (examId) params.set('examId', examId);
    if (studentId) params.set('studentId', studentId);
    if (rankingMethod) params.set('rankingMethod', rankingMethod);

    Promise.resolve().then(() => {
      setLoading(true);
      setError('');
    });

    apiFetch<ClassPerformanceReportData>(`reports/class-performance?${params.toString()}`)
      .then((res) => {
        setReport(res);
        setLoading(false);
      })
      .catch((err: unknown) => {
        setError(err instanceof ApiError ? err.message : 'Failed to generate class performance report');
        setReport(null);
        setLoading(false);
      });
  }, [schoolId, classId, armId, termId, subjectId, examId, studentId, rankingMethod]);

  // Auto-fetch when filters change
  useEffect(() => {
    fetchReport();
  }, [fetchReport]);

  function handleResetFilters() {
    setSchoolId('');
    setClassId('');
    setArmId('');
    setTermId('');
    setSubjectId('');
    setExamId('');
    setStudentId('');
    setRankingMethod('OVERALL_BEST');
    setReportMode('CLASS_PERFORMANCE');
  }

  function handlePrint() {
    window.print();
  }

  function handleExportCsv() {
    if (!report || !sortedStudents.length) return;

    function escapeCsv(val: string | number | null | undefined): string {
      if (val === null || val === undefined) return '""';
      const str = String(val);
      if (str.includes('"') || str.includes(',') || str.includes('\n') || str.includes('\r')) {
        return `"${str.replace(/"/g, '""')}"`;
      }
      return `"${str}"`;
    }

    const rows: string[][] = [];

    if (reportMode === 'CLASS_SUMMARY') {
      const headers = [
        'Rank',
        'Student Name',
        'Admission No',
        'Gender',
        'Class',
        'Arm',
        ...classSubjects.flatMap((cs) => [
          `${cs.name} Score (%)`,
          `${cs.name} Grade`,
          `${cs.name} Remark`,
        ]),
        'Total Score Obtained',
        'Total Possible Score',
        'Average Score (%)',
        'Final Grade',
        'Remark',
        'Cognitive Fluency Index (CFI)',
        'Accuracy Rate (%)',
        'Speed Score',
      ];
      rows.push(headers);

      sortedStudents.forEach((st) => {
        const rowData: string[] = [
          st.rank ? String(st.rank) : '-',
          st.studentName,
          st.studentCode,
          st.gender || '-',
          st.className,
          st.armName || '-',
        ];

        classSubjects.forEach((cs) => {
          const sub = st.allClassSubjects?.find((s) => s.subjectId === cs.id);
          if (sub && sub.isAssessed && sub.percentageScore !== null) {
            rowData.push(
              `${sub.percentageScore}%`,
              sub.grade || '-',
              sub.remark || '-',
            );
          } else {
            rowData.push('-', '-', '-');
          }
        });

        rowData.push(
          st.totalScoreObtained !== null ? String(st.totalScoreObtained) : '-',
          st.totalPossibleScore !== null ? String(st.totalPossibleScore) : '-',
          st.percentageScore !== null ? `${st.percentageScore}%` : '-',
          st.grade || '-',
          st.academicRemark || '-',
          st.cognitiveFluencyIndex !== null ? String(st.cognitiveFluencyIndex) : '-',
          st.accuracyPct !== null ? `${st.accuracyPct}%` : '-',
          st.speedScore !== null ? String(st.speedScore) : '-',
        );

        rows.push(rowData);
      });
    } else {
      const headers = [
        'Rank',
        'Student Name',
        'Admission No',
        'Gender',
        'Class',
        'Arm',
        'Total Score Obtained',
        'Total Possible Score',
        'Percentage Score (%)',
        'Grade',
        'Academic Remark',
        'Passed/Failed',
        'Cognitive Fluency Index (CFI)',
        'Accuracy Rate (%)',
        'Speed Score',
        'Avg Response Time (s)',
        'Consistency Rate (%)',
        'Completion Rate (%)',
      ];
      rows.push(headers);

      sortedStudents.forEach((st) => {
        rows.push([
          st.rank ? String(st.rank) : '-',
          st.studentName,
          st.studentCode,
          st.gender || '-',
          st.className,
          st.armName || '-',
          st.totalScoreObtained !== null ? String(st.totalScoreObtained) : '-',
          st.totalPossibleScore !== null ? String(st.totalPossibleScore) : '-',
          st.percentageScore !== null ? `${st.percentageScore}%` : '-',
          st.grade || '-',
          st.academicRemark || '-',
          st.passed === true ? 'Passed' : st.passed === false ? 'Failed' : '-',
          st.cognitiveFluencyIndex !== null ? String(st.cognitiveFluencyIndex) : '-',
          st.accuracyPct !== null ? `${st.accuracyPct}%` : '-',
          st.speedScore !== null ? String(st.speedScore) : '-',
          st.averageResponseTimeSeconds !== null ? `${st.averageResponseTimeSeconds}s` : '-',
          st.consistencyPct !== null ? `${st.consistencyPct}%` : '-',
          st.completionRatePct !== null ? `${st.completionRatePct}%` : '-',
        ]);
      });
    }

    const csvContent = rows.map((r) => r.map(escapeCsv).join(',')).join('\r\n');
    const filename = `${report.meta.className.replace(/\s+/g, '_')}_${reportMode}_${report.meta.term.replace(/\s+/g, '_')}_${new Date().toISOString().slice(0, 10)}.csv`;

    const blob = new Blob(['\uFEFF' + csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.setAttribute('href', url);
    link.setAttribute('download', filename);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  }

  const classSubjects = report?.meta.classSubjects ?? [];

  // Reactive Client Sorting by Ranking Criteria across ALL view modes
  const sortedStudents = sortReportStudents(report?.students, rankingMethod);
  const studentsToRender = studentId
    ? sortedStudents.filter((s) => s.studentId === studentId || s.studentCode === studentId)
    : sortedStudents;

  return (
    <div className="space-y-6">
      {/* Executive Hero Banner & Actions (Non-Printable) */}
      <div className="relative overflow-hidden rounded-3xl bg-gradient-to-r from-zinc-900 via-indigo-950 to-slate-900 p-6 sm:p-8 text-white shadow-xl print:hidden dark:from-zinc-950 dark:via-indigo-950 dark:to-zinc-900">
        <div className="absolute -right-10 -top-10 h-64 w-64 rounded-full bg-indigo-500/10 blur-3xl" />
        <div className="absolute right-40 -bottom-10 h-48 w-48 rounded-full bg-purple-500/10 blur-2xl" />

        <div className="relative z-10 flex flex-col justify-between gap-6 md:flex-row md:items-center">
          <div className="space-y-2 max-w-2xl">
            <div className="flex flex-wrap items-center gap-2">
              <div className="inline-flex items-center gap-2 rounded-full bg-white/10 px-3 py-1 text-xs font-bold text-indigo-200 backdrop-blur-md border border-white/15">
                <span className="h-2 w-2 rounded-full bg-emerald-400 animate-pulse" />
                SPIP ACADEMIC REPORTING &amp; INTELLIGENCE ENGINE
              </div>
              {activeSession && (
                <div className="inline-flex items-center gap-2 rounded-full bg-indigo-500/20 px-3 py-1 text-xs font-extrabold text-indigo-100 backdrop-blur-md border border-indigo-400/30">
                  <span>📅</span> Active Session: {activeSession.name}
                </div>
              )}
            </div>
            <h1 className="text-3xl font-black tracking-tight text-white sm:text-4xl">
              Class &amp; Student Performance Reporting
            </h1>
            <p className="text-sm font-medium text-slate-300 leading-relaxed">
              Authoritative End-of-Term Executive Summaries, Multi-Subject Broad Sheet Matrixes, and Student Report Booklets.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <button
              onClick={fetchReport}
              className="inline-flex items-center gap-2 rounded-xl bg-white/10 hover:bg-white/20 text-white backdrop-blur-md border border-white/20 px-4 py-2.5 text-xs font-extrabold transition-all hover:scale-[1.02] active:scale-[0.98] shadow-sm"
            >
              <svg className="w-4 h-4 text-indigo-300" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
              </svg>
              Refresh Data
            </button>
            <button
              onClick={handleExportCsv}
              disabled={!report || sortedStudents.length === 0}
              className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 disabled:cursor-not-allowed text-white px-4 py-2.5 text-xs font-black shadow-lg shadow-emerald-600/30 transition-all hover:scale-[1.02] active:scale-[0.98]"
            >
              <svg className="w-4 h-4 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M12 10v6m0 0l-3-3m3 3l3-3m2 8H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
              </svg>
              Export Excel / CSV
            </button>
            <button
              onClick={handlePrint}
              className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-indigo-500 via-purple-600 to-pink-600 hover:from-indigo-600 hover:to-pink-700 text-white px-5 py-2.5 text-xs font-black shadow-lg shadow-indigo-500/30 transition-all hover:scale-[1.02] active:scale-[0.98]"
            >
              <svg className="w-4 h-4 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M17 17h2a2 2 0 002-2v-4a2 2 0 00-2-2H5a2 2 0 00-2 2v4a2 2 0 002 2h2m2 4h6a2 2 0 002-2v-4a2 2 0 00-2-2H9a2 2 0 00-2 2v4a2 2 0 002 2zm8-12V5a2 2 0 00-2-2H9a2 2 0 00-2 2v4h10z" />
              </svg>
              Export PDF / Print Booklet
            </button>
          </div>
        </div>
      </div>

      {/* Filter Parameters & Ranking Controls Card (Print: Hidden) */}
      <div className="rounded-2xl border border-zinc-200/90 dark:border-zinc-800 bg-white/90 dark:bg-zinc-900/90 backdrop-blur-xl p-5 shadow-sm space-y-4 print:hidden">
        <div className="flex flex-wrap items-center justify-between border-b border-zinc-200/80 pb-3 gap-2 dark:border-zinc-800">
          <div className="flex items-center gap-2">
            <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-indigo-100 dark:bg-indigo-950/70 text-indigo-700 dark:text-indigo-300 font-black text-sm">
              🎛️
            </div>
            <div>
              <h3 className="text-sm font-black text-zinc-900 dark:text-slate-100 uppercase tracking-wider">
                Scope Parameters &amp; Ranking Options
              </h3>
              <p className="text-[11px] text-zinc-500 dark:text-slate-400">
                Filter class results, arms, subjects, terms, and choose your ranking criteria.
              </p>
            </div>
          </div>

          {(schoolId || classId || armId || subjectId || examId || studentId || rankingMethod !== 'OVERALL_BEST') && (
            <button
              onClick={handleResetFilters}
              className="inline-flex items-center gap-1 text-xs font-extrabold text-indigo-600 dark:text-indigo-400 hover:text-indigo-800 dark:hover:text-indigo-300 transition-colors"
            >
              <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M6 18L18 6M6 6l12 12" />
              </svg>
              Reset All Filters
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4 text-xs">
          {isSuper && (
            <div>
              <label className="text-[11px] font-black uppercase tracking-wider text-zinc-500 dark:text-slate-400 mb-1.5 block">
                School Scope
              </label>
              <select
                value={schoolId}
                onChange={(e) => setSchoolId(e.target.value)}
                className="w-full rounded-xl border border-zinc-200 dark:border-zinc-700/80 bg-zinc-50/60 dark:bg-zinc-800/80 p-2.5 text-xs font-extrabold text-zinc-900 dark:text-slate-100 shadow-xs focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 hover:border-zinc-300 dark:hover:border-zinc-600 transition-all"
              >
                <option value="">All Schools</option>
                {schools.map((s) => (
                  <option key={s.id} value={s.id}>{s.name}</option>
                ))}
              </select>
            </div>
          )}

          <div>
            <label className="text-[11px] font-black uppercase tracking-wider text-zinc-500 dark:text-slate-400 mb-1.5 block">
              Class Scope
            </label>
            <select
              value={classId}
              onChange={(e) => {
                const val = e.target.value;
                setClassId(val);
                setArmId('');
                setSubjectId('');
                setExamId('');
                setStudentId('');
                if (!val) {
                  setArms([]);
                  setSubjects([]);
                  setStudents([]);
                  setExams([]);
                }
              }}
              className="w-full rounded-xl border border-zinc-200 dark:border-zinc-700/80 bg-zinc-50/60 dark:bg-zinc-800/80 p-2.5 text-xs font-extrabold text-zinc-900 dark:text-slate-100 shadow-xs focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 hover:border-zinc-300 dark:hover:border-zinc-600 transition-all"
            >
              <option value="">All Classes</option>
              {classes.map((c) => (
                <option key={c.id} value={c.id}>{formatClassName(c.name)}</option>
              ))}
            </select>
          </div>

          <div>
            <label className="text-[11px] font-black uppercase tracking-wider text-zinc-500 dark:text-slate-400 mb-1.5 block">
              Arm Filter
            </label>
            <select
              value={armId}
              onChange={(e) => setArmId(e.target.value)}
              className="w-full rounded-xl border border-zinc-200 dark:border-zinc-700/80 bg-zinc-50/60 dark:bg-zinc-800/80 p-2.5 text-xs font-extrabold text-zinc-900 dark:text-slate-100 shadow-xs focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 hover:border-zinc-300 dark:hover:border-zinc-600 transition-all"
            >
              <option value="">All Class Arms</option>
              {arms.map((a) => (
                <option key={a.id} value={a.id}>{toTitleCase(a.name)}</option>
              ))}
            </select>
          </div>

          <div>
            <label className="text-[11px] font-black uppercase tracking-wider text-zinc-500 dark:text-slate-400 mb-1.5 block">
              Academic Term
            </label>
            <select
              value={termId}
              onChange={(e) => setTermId(e.target.value)}
              className="w-full rounded-xl border border-zinc-200 dark:border-zinc-700/80 bg-zinc-50/60 dark:bg-zinc-800/80 p-2.5 text-xs font-extrabold text-zinc-900 dark:text-slate-100 shadow-xs focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 hover:border-zinc-300 dark:hover:border-zinc-600 transition-all"
            >
              <option value="">All Terms (Active Session)</option>
              {terms.map((t) => (
                <option key={t.id} value={t.id}>{formatTermName(t.name)}</option>
              ))}
            </select>
          </div>

          <div>
            <label className="text-[11px] font-black uppercase tracking-wider text-zinc-500 dark:text-slate-400 mb-1.5 block">
              Subject Scope
            </label>
            <select
              value={subjectId}
              onChange={(e) => setSubjectId(e.target.value)}
              className="w-full rounded-xl border border-zinc-200 dark:border-zinc-700/80 bg-zinc-50/60 dark:bg-zinc-800/80 p-2.5 text-xs font-extrabold text-zinc-900 dark:text-slate-100 shadow-xs focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 hover:border-zinc-300 dark:hover:border-zinc-600 transition-all"
            >
              <option value="">All Class Subjects</option>
              {subjects.map((s) => (
                <option key={s.id} value={s.id}>{formatSubjectName(s.name)}</option>
              ))}
            </select>
          </div>

          <div>
            <label className="text-[11px] font-black uppercase tracking-wider text-zinc-500 dark:text-slate-400 mb-1.5 block">
              Specific Exam
            </label>
            <select
              value={examId}
              onChange={(e) => setExamId(e.target.value)}
              className="w-full rounded-xl border border-zinc-200 dark:border-zinc-700/80 bg-zinc-50/60 dark:bg-zinc-800/80 p-2.5 text-xs font-extrabold text-zinc-900 dark:text-slate-100 shadow-xs focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 hover:border-zinc-300 dark:hover:border-zinc-600 transition-all"
            >
              <option value="">All Exams</option>
              {exams.map((ex) => (
                <option key={ex.id} value={ex.id}>{formatExamTitle(ex.name)}</option>
              ))}
            </select>
          </div>

          <div>
            <label className="text-[11px] font-black uppercase tracking-wider text-zinc-500 dark:text-slate-400 mb-1.5 block">
              Student Filter (Optional)
            </label>
            <select
              value={studentId}
              onChange={(e) => {
                setStudentId(e.target.value);
                if (e.target.value) setReportMode('INDIVIDUAL_REPORT');
              }}
              className="w-full rounded-xl border border-zinc-200 dark:border-zinc-700/80 bg-zinc-50/60 dark:bg-zinc-800/80 p-2.5 text-xs font-extrabold text-zinc-900 dark:text-slate-100 shadow-xs focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 hover:border-zinc-300 dark:hover:border-zinc-600 transition-all"
            >
              <option value="">Entire Class / Arm Batch (All Students)</option>
              {students.map((st) => (
                <option key={st.id} value={st.id}>{formatStudentName(st.name)}</option>
              ))}
            </select>
          </div>

          {/* Unified Ranking Criteria Card in Filter Grid */}
          <div className="col-span-1 sm:col-span-2 lg:col-span-4 rounded-xl border-2 border-indigo-200 dark:border-indigo-900/80 bg-indigo-50/50 dark:bg-indigo-950/30 p-3 space-y-1.5">
            <div className="flex items-center justify-between">
              <label className="text-[11px] font-black uppercase tracking-wider text-indigo-950 dark:text-indigo-200 flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-full bg-indigo-600 animate-ping" />
                Unified Ranking Criteria (Applies to All Views)
              </label>
              <span className="text-[10px] font-bold text-indigo-700 dark:text-indigo-300 bg-indigo-100 dark:bg-indigo-900/70 px-2 py-0.5 rounded-md">
                Deterministic Tie-Breakers Active
              </span>
            </div>
            <select
              value={rankingMethod}
              onChange={(e) => setRankingMethod(e.target.value)}
              className="w-full rounded-xl border border-indigo-400 bg-white dark:bg-zinc-900 p-2.5 text-xs font-black text-indigo-950 dark:text-indigo-200 shadow-sm focus:border-indigo-600 focus:ring-2 focus:ring-indigo-500/40 hover:border-indigo-500 transition-all"
            >
              <option value="OVERALL_BEST">1. Overall Best (Cognitive Fluency Index)</option>
              <option value="HIGHEST_SCORE">2. Highest Academic Score (%)</option>
              <option value="HIGHEST_ACCURACY">3. Highest Accuracy Rate (%)</option>
              <option value="HIGHEST_SPEED">4. Highest Standardized Speed Score</option>
              <option value="FASTEST_RESPONSE">5. Fastest Response Time (Seconds)</option>
              <option value="BEST_SPEED_ACCURACY">6. Best Speed + Accuracy Balance</option>
              <option value="HIGHEST_FLUENCY">7. Highest Cognitive Fluency Index</option>
              <option value="LOWEST_PERFORMANCE">8. Lowest Academic Performance (Remedial Focus)</option>
              <option value="ALPHABETICAL">9. Alphabetical Order (Student Name)</option>
            </select>
          </div>
        </div>
      </div>

      {/* Segmented View Mode Tabs Switcher (Floating Segment Bar) */}
      <div className="p-1.5 bg-zinc-100/90 dark:bg-zinc-800/80 rounded-2xl border border-zinc-200/80 dark:border-zinc-700/80 flex items-center justify-between gap-1 shadow-inner print:hidden">
        <button
          onClick={() => setReportMode('CLASS_PERFORMANCE')}
          className={`flex-1 flex items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-xs font-black transition-all ${
            reportMode === 'CLASS_PERFORMANCE'
              ? 'bg-white dark:bg-zinc-900 text-indigo-600 dark:text-indigo-400 font-extrabold shadow-md shadow-zinc-200/50 dark:shadow-none border border-zinc-200/80 dark:border-zinc-700/80 scale-[1.01]'
              : 'text-zinc-600 dark:text-slate-400 hover:text-zinc-900 dark:hover:text-slate-100 hover:bg-zinc-200/50 dark:hover:bg-zinc-700/40'
          }`}
        >
          <span>📊</span>
          <span>End of Term Executive Summary</span>
        </button>

        <button
          onClick={() => setReportMode('CLASS_SUMMARY')}
          className={`flex-1 flex items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-xs font-black transition-all ${
            reportMode === 'CLASS_SUMMARY'
              ? 'bg-white dark:bg-zinc-900 text-indigo-600 dark:text-indigo-400 font-extrabold shadow-md shadow-zinc-200/50 dark:shadow-none border border-zinc-200/80 dark:border-zinc-700/80 scale-[1.01]'
              : 'text-zinc-600 dark:text-slate-400 hover:text-zinc-900 dark:hover:text-slate-100 hover:bg-zinc-200/50 dark:hover:bg-zinc-700/40'
          }`}
        >
          <span>📋</span>
          <span>Class Summary Broad Sheet (Matrix)</span>
        </button>

        <button
          onClick={() => setReportMode('INDIVIDUAL_REPORT')}
          className={`flex-1 flex items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-xs font-black transition-all ${
            reportMode === 'INDIVIDUAL_REPORT'
              ? 'bg-white dark:bg-zinc-900 text-indigo-600 dark:text-indigo-400 font-extrabold shadow-md shadow-zinc-200/50 dark:shadow-none border border-zinc-200/80 dark:border-zinc-700/80 scale-[1.01]'
              : 'text-zinc-600 dark:text-slate-400 hover:text-zinc-900 dark:hover:text-slate-100 hover:bg-zinc-200/50 dark:hover:bg-zinc-700/40'
          }`}
        >
          <span>📄</span>
          <span>Individual Student Report Cards (Batch)</span>
        </button>
      </div>

      {/* Main Report Body */}
      {error && <ErrorBanner message={error} />}

      {loading ? (
        <div className="flex h-64 flex-col items-center justify-center gap-3 rounded-2xl border border-zinc-200 bg-white p-8 dark:border-zinc-800 dark:bg-zinc-900">
          <div className="h-9 w-9 animate-spin rounded-full border-4 border-indigo-600 border-t-transparent" />
          <span className="text-xs font-semibold text-zinc-600 dark:text-slate-300">
            Generating Official Authoritative Academic Report...
          </span>
        </div>
      ) : !report ? (
        <EmptyState
          title="No Report Data Available"
          description="No records matching current report parameters were found."
        />
      ) : (
        <div className="printable-report space-y-8">
          {/* ========================================================================= */}
          {/* MODE 1: END OF TERM EXECUTIVE CLASS SUMMARY & INTELLIGENCE REPORT          */}
          {/* ========================================================================= */}
          {reportMode === 'CLASS_PERFORMANCE' && (
            <div className="report-card relative overflow-hidden space-y-6 rounded-2xl border border-zinc-200 bg-white p-6 shadow-sm dark:border-zinc-800 dark:bg-zinc-900">
              <ReportWatermark logoUrl={report.school.logoUrl} schoolName={report.school.name} />
              <ReportHeader
                school={report.school}
                reportTitle={`END OF TERM SUMMARY REPORT FOR: ${formatTermName(report.meta.term)} - ${formatSessionName(report.meta.academicSession)}`}
                sessionName={report.meta.academicSession}
                termName={report.meta.term}
                className={formatClassName(report.meta.className)}
                armName={report.meta.armName}
                subTitleExtra={
                  <>
                    Enrolled Pupils: <strong>{report.summary.totalStudentsInClass}</strong> • Assessed: <strong>{report.summary.assessedStudentsCount}</strong> • Class Academic Average: <strong>{report.summary.averageScorePct !== null ? `${report.summary.averageScorePct}% (${report.summary.assessedStudentsCount} of ${report.summary.totalStudentsInClass} assessed)` : 'N/A'}</strong> • Pass Rate: <strong>{report.summary.passRatePct !== null ? `${report.summary.passRatePct}% (${sortedStudents.filter((s) => s.isAssessed && s.passed).length}/${report.summary.assessedStudentsCount} assessed)` : 'N/A'}</strong> • Ranked By: <strong>{toTitleCase(rankingMethod.replace(/_/g, ' '))}</strong>
                  </>
                }
              />

              {/* EXECUTIVE CLASS SUMMARY TABLE */}
              <div className="overflow-x-auto rounded-xl border border-zinc-300 dark:border-zinc-700">
                <table className="w-full text-left text-xs border-collapse">
                  <thead>
                    <tr className="border-b-2 border-zinc-900 bg-zinc-100 text-zinc-900 dark:border-slate-100 dark:bg-zinc-800 dark:text-slate-100 font-bold uppercase text-[11px]">
                      <th className="p-2.5 text-center w-12 border-r border-zinc-300 dark:border-zinc-700">#</th>
                      <th className="p-2.5 border-r border-zinc-300 dark:border-zinc-700">Student&apos;s Name</th>
                      <th className="p-2.5 border-r border-zinc-300 dark:border-zinc-700">Admission No.</th>
                      <th className="p-2.5 border-r border-zinc-300 dark:border-zinc-700">Gender</th>
                      <th className="p-2.5 text-right border-r border-zinc-300 dark:border-zinc-700">Total Score</th>
                      <th className="p-2.5 text-right border-r border-zinc-300 dark:border-zinc-700">Average %</th>
                      <th className="p-2.5 text-right border-r border-zinc-300 dark:border-zinc-700">Accuracy %</th>
                      <th className="p-2.5 text-right border-r border-zinc-300 dark:border-zinc-700">Speed</th>
                      <th className="p-2.5 text-right border-r border-zinc-300 dark:border-zinc-700">Consistency</th>
                      <th className="p-2.5 text-right border-r border-zinc-300 dark:border-zinc-700">CFI</th>
                      <th className="p-2.5 text-center border-r border-zinc-300 dark:border-zinc-700">Position</th>
                      <th className="p-2.5 text-center">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-zinc-200 dark:divide-zinc-800">
                    {sortedStudents.map((st) => (
                      <tr key={st.studentId} className="hover:bg-zinc-50 dark:hover:bg-zinc-800/50 font-medium">
                        <td className="p-2.5 text-center font-black text-zinc-900 dark:text-slate-100 border-r border-zinc-200 dark:border-zinc-700">
                          {st.rank !== null ? st.rank : '—'}
                        </td>
                        <td className="p-2.5 font-extrabold text-zinc-900 dark:text-slate-100 border-r border-zinc-200 dark:border-zinc-700">
                          {formatStudentName(st.studentName)}
                        </td>
                        <td className="p-2.5 text-zinc-600 dark:text-slate-400 font-mono text-[11px] border-r border-zinc-200 dark:border-zinc-700">
                          {st.studentCode}
                        </td>
                        <td className="p-2.5 text-zinc-700 dark:text-slate-300 border-r border-zinc-200 dark:border-zinc-700">
                          {st.gender ? toTitleCase(st.gender) : '—'}
                        </td>
                        <td className="p-2.5 text-right font-bold text-zinc-800 dark:text-slate-200 border-r border-zinc-200 dark:border-zinc-700">
                          {st.isAssessed && st.percentageScore !== null ? (
                            <div>
                              <span className="font-extrabold text-zinc-900 dark:text-slate-100">{st.percentageScore}%</span>
                              {st.totalScoreObtained !== null && st.totalPossibleScore !== null && (
                                <span className="text-[10px] text-zinc-400 dark:text-slate-500 block font-normal">
                                  {st.totalScoreObtained} / {st.totalPossibleScore}
                                </span>
                              )}
                            </div>
                          ) : (
                            '—'
                          )}
                        </td>
                        <td className="p-2.5 text-right font-extrabold text-indigo-700 dark:text-indigo-300 border-r border-zinc-200 dark:border-zinc-700">
                          {st.isAssessed && st.percentageScore !== null ? `${st.percentageScore}%` : '—'}
                        </td>
                        <td className="p-2.5 text-right font-bold text-emerald-700 dark:text-emerald-300 border-r border-zinc-200 dark:border-zinc-700">
                          {st.isAssessed && st.accuracyPct !== null ? `${st.accuracyPct}%` : '—'}
                        </td>
                        <td className="p-2.5 text-right font-medium text-sky-700 dark:text-sky-300 border-r border-zinc-200 dark:border-zinc-700">
                          {st.isAssessed && st.speedScore !== null ? (
                            <>
                              <span className="font-bold text-sky-700 dark:text-sky-300">{st.speedScore}</span>
                              <span className="text-[10px] text-zinc-400 dark:text-slate-500 block">
                                {st.averageResponseTimeSeconds}s avg
                              </span>
                            </>
                          ) : (
                            '—'
                          )}
                        </td>
                        <td className="p-2.5 text-right font-bold text-amber-700 dark:text-amber-300 border-r border-zinc-200 dark:border-zinc-700">
                          {st.isAssessed && st.consistencyPct !== null ? `${st.consistencyPct}%` : '—'}
                        </td>
                        <td className="p-2.5 text-right font-black text-purple-700 dark:text-purple-300 border-r border-zinc-200 dark:border-zinc-700">
                          {st.isAssessed && st.cognitiveFluencyIndex !== null ? (
                            <span>
                              {st.cognitiveFluencyIndex}{' '}
                              <span className="text-[10px] font-bold text-indigo-600 dark:text-indigo-400">
                                ({getRemarkFromGradingScale(st.cognitiveFluencyIndex, report?.meta?.gradingScale)})
                              </span>
                            </span>
                          ) : (
                            '—'
                          )}
                        </td>
                        <td className="p-2.5 text-center font-black text-indigo-900 dark:text-indigo-200 border-r border-zinc-200 dark:border-zinc-700">
                          {st.isAssessed && st.rank !== null ? `${st.rank}${st.rank === 1 ? 'st' : st.rank === 2 ? 'nd' : st.rank === 3 ? 'rd' : 'th'}` : 'N/A'}
                        </td>
                        <td className="p-2.5 text-center">
                          <Badge color={!st.isAssessed ? 'zinc' : st.passed ? 'green' : 'red'}>
                            {!st.isAssessed ? 'Not Assessed' : st.passed ? 'Pass' : 'Fail'}
                          </Badge>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* INTELLIGENCE MATTERS & ANALYTICAL INSIGHTS PANEL */}
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4 pt-2">
                <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-4 text-xs dark:border-emerald-900/60 dark:bg-emerald-950/30">
                  <span className="font-black text-emerald-900 dark:text-emerald-200 uppercase tracking-wider text-[11px]">
                    {report.summary.assessedStudentsCount < report.summary.totalStudentsInClass
                      ? '🏆 Top Assessed Academic Performers'
                      : '🏆 Top Academic Performers'}
                  </span>
                  <div className="mt-2 space-y-1">
                    {report.summary.highestScorePct !== null ? (
                      <p className="text-zinc-800 dark:text-slate-200">
                        Score Leader:{' '}
                        <strong>
                          {report.summary.highestScoreStudentName || 'Top Student'} (
                          {report.summary.highestScorePct}%)
                        </strong>
                      </p>
                    ) : null}
                    {report.summary.highestAccuracyPct !== null ? (
                      <p className="text-zinc-800 dark:text-slate-200">
                        Accuracy Leader:{' '}
                        <strong>
                          {report.summary.highestAccuracyStudentName || 'Top Student'} (
                          {report.summary.highestAccuracyPct}%)
                        </strong>
                      </p>
                    ) : null}
                  </div>
                </div>

                <div className="rounded-xl border border-sky-200 bg-sky-50/70 p-4 text-xs dark:border-sky-900/60 dark:bg-sky-950/30">
                  <span className="font-black text-sky-900 dark:text-sky-200 uppercase tracking-wider text-[11px]">
                    ⚡ Fluency &amp; Speed Diagnostics
                  </span>
                  <div className="mt-2 space-y-1">
                    {report.summary.highestSpeedScore !== null ? (
                      <p className="text-zinc-800 dark:text-slate-200">
                        Top Speed Index:{' '}
                        <strong>
                          {report.summary.highestSpeedStudentName || 'Top Student'} (
                          {report.summary.highestSpeedScore} pts)
                        </strong>
                      </p>
                    ) : null}
                    {report.summary.fastestResponseTimeSeconds !== null ? (
                      <p className="text-zinc-800 dark:text-slate-200">
                        Fastest Pacing:{' '}
                        <strong>
                          {report.summary.fastestStudentName || 'Top Student'} (
                          {report.summary.fastestResponseTimeSeconds}s/q)
                        </strong>
                      </p>
                    ) : null}
                  </div>
                </div>

                <div className="rounded-xl border border-purple-200 bg-purple-50/70 p-4 text-xs dark:border-purple-900/60 dark:bg-purple-950/30">
                  <span className="font-black text-purple-900 dark:text-purple-200 uppercase tracking-wider text-[11px]">
                    🧠 Class Cognitive Fluency Aggregate
                  </span>
                  <div className="mt-2 space-y-1">
                    <p className="text-zinc-800 dark:text-slate-200">
                      Mean Class CFI:{' '}
                      <strong className="text-purple-700 dark:text-purple-300">
                        {report.summary.averageFluencyScore !== null ? `${report.summary.averageFluencyScore} pts (${getRemarkFromGradingScale(report.summary.averageFluencyScore, report?.meta?.gradingScale)})` : 'N/A'}
                      </strong>
                    </p>
                    <p className="text-zinc-800 dark:text-slate-200">
                      Mean Consistency:{' '}
                      <strong>
                        {report.summary.averageConsistencyPct !== null ? `${report.summary.averageConsistencyPct}%` : 'N/A'}
                      </strong>
                    </p>
                  </div>
                </div>

                <div className="rounded-xl border border-indigo-200 bg-indigo-50/70 p-4 text-xs dark:border-indigo-900/60 dark:bg-indigo-950/30">
                  <span className="font-black text-indigo-900 dark:text-indigo-200 uppercase tracking-wider text-[11px]">
                    🎯 Form Teacher Recommendations
                  </span>
                  <p className="mt-2 text-[11px] leading-relaxed text-zinc-700 dark:text-slate-300">
                    {report.summary.averageScorePct === null
                      ? `No student assessment data recorded for this reporting period. Recommendations will populate once examinations are completed.`
                      : report.summary.averageScorePct >= 75
                        ? `Class exhibits exceptional academic mastery (${report.summary.averageScorePct}% overall average). Focus on advanced cognitive enrichment and challenge assessments.`
                        : report.summary.averageScorePct >= 60
                          ? `Class demonstrates steady performance with a ${report.summary.passRatePct}% pass rate. Recommend targeted practice in time-restricted question modules.`
                          : `Class average stands at ${report.summary.averageScorePct}%. Priority remedial sessions on foundational topics are recommended.`}
                  </p>
                </div>
              </div>
            </div>
          )}

          {/* ========================================================================= */}
          {/* MODE 2: CLASS SUMMARY BROAD SHEET (STICKY MATRIX TABLE + CARDS TOGGLE)    */}
          {/* ========================================================================= */}
          {reportMode === 'CLASS_SUMMARY' && (
            <div className="report-card relative overflow-hidden space-y-4 rounded-2xl border border-zinc-200 bg-white p-6 shadow-sm dark:border-zinc-800 dark:bg-zinc-900">
              <ReportWatermark logoUrl={report.school.logoUrl} schoolName={report.school.name} />
              <ReportHeader
                school={report.school}
                reportTitle="CLASS ACADEMIC SUBJECT BROAD SHEET"
                sessionName={report.meta.academicSession}
                termName={report.meta.term}
                className={formatClassName(report.meta.className)}
                armName={report.meta.armName}
                subTitleExtra={
                  <>
                    Enrolled: <strong>{report.summary.totalStudentsInClass}</strong> • Assessed: <strong>{report.summary.assessedStudentsCount}</strong> • Class Average: <strong>{report.summary.averageScorePct !== null ? `${report.summary.averageScorePct}%` : 'N/A'}</strong> • Sorted by: <strong>{toTitleCase(rankingMethod.replace(/_/g, ' '))}</strong>
                  </>
                }
              />

              <div className="flex flex-col gap-3 border-b border-zinc-200 pb-3 sm:flex-row sm:items-center sm:justify-between dark:border-zinc-800">
                <div>
                  <h4 className="text-sm font-black text-zinc-900 dark:text-slate-100 uppercase tracking-wider">
                    Detailed Matrix View
                  </h4>
                  <p className="text-xs text-zinc-600 dark:text-slate-400">
                    Subject scores and grades across all pupils.
                  </p>
                </div>

                <div className="flex items-center gap-2 print:hidden">
                  <button
                    onClick={() => setBroadsheetLayout('MATRIX')}
                    className={`rounded-lg px-3 py-1.5 text-xs font-bold transition-colors ${
                      broadsheetLayout === 'MATRIX'
                        ? 'bg-indigo-600 text-white shadow-sm'
                        : 'border border-zinc-300 bg-white text-zinc-700 hover:bg-zinc-50 dark:border-zinc-700 dark:bg-zinc-800 dark:text-slate-200'
                    }`}
                  >
                    📊 Horizontal Matrix Table
                  </button>
                  <button
                    onClick={() => setBroadsheetLayout('CARDS')}
                    className={`rounded-lg px-3 py-1.5 text-xs font-bold transition-colors ${
                      broadsheetLayout === 'CARDS'
                        ? 'bg-indigo-600 text-white shadow-sm'
                        : 'border border-zinc-300 bg-white text-zinc-700 hover:bg-zinc-50 dark:border-zinc-700 dark:bg-zinc-800 dark:text-slate-200'
                    }`}
                  >
                    🃏 Student Subject Cards
                  </button>
                </div>
              </div>

              {/* MATRIX LAYOUT WITH STICKY PINNED LEFT COLUMNS & CLEAN INLINE SCORE BADGES */}
              {broadsheetLayout === 'MATRIX' ? (
                <div className="overflow-x-auto rounded-xl border border-zinc-300 shadow-inner dark:border-zinc-700 max-w-full">
                  <table className="w-full text-left text-xs border-collapse">
                    <thead>
                      <tr className="border-b-2 border-zinc-900 bg-zinc-100 text-zinc-900 dark:border-slate-100 dark:bg-zinc-800 dark:text-slate-100 font-bold uppercase text-[11px]">
                        <th className="sticky left-0 z-20 bg-zinc-100 p-3 text-center w-12 border-r border-zinc-300 dark:bg-zinc-800 dark:border-zinc-700 shadow-sm">
                          Rank
                        </th>
                        <th className="sticky left-12 z-20 bg-zinc-100 p-3 border-r border-zinc-300 min-w-[180px] dark:bg-zinc-800 dark:border-zinc-700 shadow-sm">
                          Student Name
                        </th>
                        <th className="sticky left-[228px] z-20 bg-zinc-100 p-3 border-r border-zinc-300 min-w-[130px] dark:bg-zinc-800 dark:border-zinc-700 shadow-sm">
                          Admission No.
                        </th>
                        {classSubjects.map((sub) => (
                          <th key={sub.id} className="whitespace-nowrap px-4 py-3 text-center border-r border-zinc-200 dark:border-zinc-700 min-w-[140px]">
                            {formatSubjectName(sub.name)}
                          </th>
                        ))}
                        <th className="whitespace-nowrap px-4 py-3 text-right border-r border-zinc-200 dark:border-zinc-700 min-w-[110px]">
                          Total Score
                        </th>
                        <th className="whitespace-nowrap px-4 py-3 text-right border-r border-zinc-200 dark:border-zinc-700 min-w-[100px]">
                          Average %
                        </th>
                        <th className="whitespace-nowrap px-4 py-3 text-center min-w-[90px]">
                          Status
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-zinc-200 dark:divide-zinc-800">
                      {sortedStudents.map((st) => (
                        <tr key={st.studentId} className="hover:bg-zinc-50 dark:hover:bg-zinc-800/50">
                          <td className="sticky left-0 z-10 bg-white p-3 text-center font-black text-zinc-900 border-r border-zinc-200 dark:bg-zinc-900 dark:text-slate-100 dark:border-zinc-700 shadow-sm">
                            {st.rank !== null ? `#${st.rank}` : '—'}
                          </td>
                          <td className="sticky left-12 z-10 bg-white p-3 font-bold text-zinc-900 border-r border-zinc-200 dark:bg-zinc-900 dark:text-slate-100 dark:border-zinc-700 shadow-sm whitespace-nowrap">
                            {formatStudentName(st.studentName)}
                          </td>
                          <td className="sticky left-[228px] z-10 bg-white p-3 text-zinc-600 dark:text-slate-400 font-mono text-[11px] border-r border-zinc-200 dark:bg-zinc-900 dark:border-zinc-700 shadow-sm whitespace-nowrap">
                            {st.studentCode}
                          </td>
                          {classSubjects.map((cs) => {
                            const subRow = st.allClassSubjects?.find((x) => x.subjectId === cs.id || x.subjectName === cs.name);
                            return (
                              <td key={cs.id} className="whitespace-nowrap px-4 py-3 text-center border-r border-zinc-200 dark:border-zinc-700">
                                {subRow && subRow.isAssessed && subRow.percentageScore !== null ? (
                                  <div className="inline-flex items-center gap-1.5">
                                    <span className="font-extrabold text-indigo-700 dark:text-indigo-300">
                                      {subRow.scoreObtained}/{subRow.totalMarks}
                                    </span>
                                    <span className="rounded px-1.5 py-0.5 text-[10px] font-black bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200">
                                      {subRow.percentageScore}%
                                    </span>
                                  </div>
                                ) : (
                                  <span className="text-[11px] font-medium text-zinc-400 dark:text-slate-500 italic">
                                    --
                                  </span>
                                )}
                              </td>
                            );
                          })}
                          <td className="whitespace-nowrap px-4 py-3 text-right font-bold text-zinc-800 dark:text-slate-200 border-r border-zinc-200 dark:border-zinc-700">
                            {st.isAssessed && st.percentageScore !== null ? (
                              <div>
                                <span className="font-black text-zinc-900 dark:text-slate-100">{st.percentageScore}%</span>
                                {st.totalScoreObtained !== null && st.totalPossibleScore !== null && (
                                  <span className="text-[10px] text-zinc-400 dark:text-slate-500 block font-normal">
                                    {st.totalScoreObtained} / {st.totalPossibleScore}
                                  </span>
                                )}
                              </div>
                            ) : '—'}
                          </td>
                          <td className="whitespace-nowrap px-4 py-3 text-right font-black text-indigo-700 dark:text-indigo-300 border-r border-zinc-200 dark:border-zinc-700">
                            {st.isAssessed && st.percentageScore !== null ? `${st.percentageScore}%` : '—'}
                          </td>
                          <td className="whitespace-nowrap px-4 py-3 text-center">
                            <Badge color={!st.isAssessed ? 'zinc' : st.passed ? 'green' : 'red'}>
                              {!st.isAssessed ? 'Not Assessed' : st.passed ? 'Pass' : 'Fail'}
                            </Badge>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                    <tfoot>
                      <tr className="border-t-2 border-zinc-900 bg-zinc-100 font-black text-zinc-900 dark:border-slate-100 dark:bg-zinc-800 dark:text-slate-100">
                        <td colSpan={3} className="sticky left-0 z-10 bg-zinc-100 p-3 text-right uppercase border-r border-zinc-300 dark:bg-zinc-800 dark:border-zinc-700 shadow-sm whitespace-nowrap">
                          Class Subject Average %
                        </td>
                        {classSubjects.map((cs) => {
                          const assessedForSub = sortedStudents.map((s) => s.allClassSubjects?.find((x) => x.subjectId === cs.id || x.subjectName === cs.name)).filter((x) => x && x.isAssessed && x.percentageScore !== null);
                          const avg = assessedForSub.length > 0 ? Math.round((assessedForSub.reduce((acc, x) => acc + (x?.percentageScore ?? 0), 0) / assessedForSub.length) * 10) / 10 : 0;
                          return (
                            <td key={cs.id} className="whitespace-nowrap px-4 py-3 text-center border-r border-zinc-300 dark:border-zinc-700 font-black text-indigo-800 dark:text-indigo-300">
                              {assessedForSub.length > 0 ? `${avg}%` : 'N/A'}
                            </td>
                          );
                        })}
                        <td colSpan={3} className="whitespace-nowrap px-4 py-3 text-right text-indigo-900 dark:text-indigo-200">
                          Overall Class Average: {report.summary.averageScorePct !== null ? `${report.summary.averageScorePct}%` : 'N/A'}
                        </td>
                      </tr>
                    </tfoot>
                  </table>
                </div>
              ) : (
                /* STUDENT CARDS GRID FOR HIGH SUBJECT COUNT CLASSES */
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                  {sortedStudents.map((st) => (
                    <div key={st.studentId} className="rounded-xl border border-zinc-300 bg-zinc-50/70 p-4 space-y-3 dark:border-zinc-700 dark:bg-zinc-800/50">
                      <div className="flex items-center justify-between border-b border-zinc-200 pb-2 dark:border-zinc-700">
                        <div>
                          <span className="text-xs font-black text-indigo-700 dark:text-indigo-300 uppercase">
                            {st.rank !== null ? `#${st.rank} Position` : 'Unranked'}
                          </span>
                          <h5 className="font-extrabold text-zinc-900 dark:text-slate-100 text-sm">
                            {formatStudentName(st.studentName)}
                          </h5>
                          <span className="text-[11px] font-mono text-zinc-500">ID: {st.studentCode}</span>
                        </div>
                        <div className="text-right">
                          <Badge color={!st.isAssessed ? 'zinc' : st.passed ? 'green' : 'red'}>
                            {!st.isAssessed ? 'Not Assessed' : `${st.percentageScore}%`}
                          </Badge>
                          <span className="block mt-1 text-[10px] font-bold text-purple-700 dark:text-purple-300">
                            {st.isAssessed && st.cognitiveFluencyIndex !== null ? `${st.cognitiveFluencyIndex} CFI` : '—'}
                          </span>
                        </div>
                      </div>

                      <div className="space-y-1.5 text-xs">
                        {(st.allClassSubjects ?? []).map((sub) => (
                          <div key={sub.subjectId} className="flex items-center justify-between border-b border-zinc-200/50 pb-1 text-[11px] dark:border-zinc-700/50">
                            <span className="font-semibold text-zinc-800 dark:text-slate-200">{formatSubjectName(sub.subjectName)}</span>
                            {sub.isAssessed && sub.percentageScore !== null ? (
                              <span className="font-bold text-indigo-700 dark:text-indigo-300">
                                {sub.scoreObtained}/{sub.totalMarks} ({sub.percentageScore}%) • Grade {sub.grade}
                              </span>
                            ) : (
                              <span className="text-[10px] text-zinc-400 italic">Not Assessed</span>
                            )}
                          </div>
                        ))}
                      </div>

                      <div className="flex items-center justify-between pt-1 text-[11px] font-bold text-zinc-600 dark:text-slate-400">
                        <span>Total: {st.isAssessed && st.totalScoreObtained !== null ? `${st.totalScoreObtained} / ${st.totalPossibleScore}` : '—'}</span>
                        <span>Class Rank: {st.rank !== null ? `#${st.rank}` : 'N/A'}</span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* ========================================================================= */}
          {/* MODE 3: INDIVIDUAL STUDENT REPORT CARDS (BATCH FOR ALL CLASS PUPILS)      */}
          {/* ========================================================================= */}
          {reportMode === 'INDIVIDUAL_REPORT' && (
            <div className="space-y-8">
              {studentsToRender.map((st) => (
                <div key={st.studentId} className="report-card relative overflow-hidden space-y-6 rounded-2xl border border-zinc-200 bg-white p-6 shadow-sm break-after-page dark:border-zinc-800 dark:bg-zinc-900">
                  <ReportWatermark logoUrl={report.school.logoUrl} schoolName={report.school.name} />
                  <ReportHeader
                    school={report.school}
                    reportTitle="END OF TERM REPORT SHEET"
                    sessionName={report.meta.academicSession}
                    termName={report.meta.term}
                    className={formatClassName(st.className)}
                    armName={st.armName}
                  />

                  {/* Pupil Identification & Comprehensive Performance Grid */}
                  <div className="rounded-xl border border-zinc-300 bg-zinc-50 p-4 dark:border-zinc-700 dark:bg-zinc-800/60 space-y-3">
                    {/* Academic Profile */}
                    <div className="grid grid-cols-2 gap-3 sm:grid-cols-5 text-xs font-semibold border-b border-zinc-200 dark:border-zinc-700/80 pb-3">
                      <div>
                        <span className="text-zinc-500 dark:text-slate-400">Pupil&apos;s Full Name:</span>
                        <p className="text-sm font-black text-zinc-900 dark:text-slate-100">{formatStudentName(st.studentName)}</p>
                      </div>
                      <div>
                        <span className="text-zinc-500 dark:text-slate-400">Admission No:</span>
                        <p className="text-sm font-mono font-bold text-zinc-800 dark:text-slate-200">{st.studentCode}</p>
                      </div>
                      <div>
                        <span className="text-zinc-500 dark:text-slate-400">Gender:</span>
                        <p className="text-sm font-bold text-zinc-800 dark:text-slate-200">{st.gender ? toTitleCase(st.gender) : '—'}</p>
                      </div>
                      <div>
                        <span className="text-zinc-500 dark:text-slate-400">Class &amp; Arm:</span>
                        <p className="text-sm font-bold text-zinc-800 dark:text-slate-200">{formatClassName(st.className)} ({toTitleCase(st.armName) || 'Main'})</p>
                      </div>
                      <div>
                        <span className="text-zinc-500 dark:text-slate-400">Position in Class:</span>
                        <p className="text-sm font-black text-indigo-600 dark:text-indigo-400">
                          {st.isAssessed && st.rank !== null ? `#${st.rank} of ${report.summary.assessedStudentsCount} assessed` : 'N/A'}
                        </p>
                      </div>
                      <div>
                        <span className="text-zinc-500 dark:text-slate-400">Total Score:</span>
                        <p className="text-sm font-bold text-zinc-800 dark:text-slate-200">
                          {st.isAssessed && st.percentageScore !== null
                            ? `${st.percentageScore}% (${st.totalScoreObtained} / ${st.totalPossibleScore})`
                            : '—'}
                        </p>
                      </div>
                      <div>
                        <span className="text-zinc-500 dark:text-slate-400">Academic Score (%):</span>
                        <p className="text-sm font-black text-indigo-700 dark:text-indigo-300">
                          {st.isAssessed && st.percentageScore !== null ? `${st.percentageScore}%` : 'N/A'}
                        </p>
                      </div>
                      <div>
                        <span className="text-zinc-500 dark:text-slate-400">Class Academic Average:</span>
                        <p className="text-sm font-bold text-zinc-800 dark:text-slate-200">
                          {report.summary.averageScorePct !== null ? `${report.summary.averageScorePct}% (${report.summary.assessedStudentsCount} assessed)` : 'N/A'}
                        </p>
                      </div>
                      <div>
                        <span className="text-zinc-500 dark:text-slate-400">Academic Status:</span>
                        <p className="text-sm font-black">
                          <span className={!st.isAssessed ? 'text-zinc-500 dark:text-slate-400' : st.passed ? 'text-emerald-600 dark:text-emerald-400' : 'text-red-600 dark:text-red-400'}>
                            {!st.isAssessed ? 'NOT ASSESSED' : st.passed ? 'PASSED' : 'FAILED'}
                          </span>
                        </p>
                      </div>
                    </div>

                    {/* Cognitive Fluency Profile */}
                    <div className="grid grid-cols-2 gap-3 sm:grid-cols-5 text-xs font-semibold pt-1">
                      <div>
                        <span className="text-zinc-500 dark:text-slate-400">Cognitive Fluency (CFI):</span>
                        <p className="text-sm font-black text-purple-700 dark:text-purple-300">
                          {st.isAssessed && st.cognitiveFluencyIndex !== null
                            ? `${st.cognitiveFluencyIndex} pts (${getRemarkFromGradingScale(st.cognitiveFluencyIndex, report?.meta?.gradingScale)})`
                            : 'N/A'}
                        </p>
                      </div>
                      <div>
                        <span className="text-zinc-500 dark:text-slate-400">Accuracy Rate:</span>
                        <p className="text-sm font-black text-emerald-600 dark:text-emerald-400">
                          {st.isAssessed && st.accuracyPct !== null ? `${st.accuracyPct}%` : 'N/A'}
                        </p>
                      </div>
                      <div>
                        <span className="text-zinc-500 dark:text-slate-400">Speed Score:</span>
                        <p className="text-sm font-black text-sky-600 dark:text-sky-400">
                          {st.isAssessed && st.speedScore !== null ? (
                            <>
                              {st.speedScore} <span className="text-[10px] font-normal text-zinc-400">({st.averageResponseTimeSeconds}s avg)</span>
                            </>
                          ) : (
                            'N/A'
                          )}
                        </p>
                      </div>
                      <div>
                        <span className="text-zinc-500 dark:text-slate-400">Pacing Consistency:</span>
                        <p className="text-sm font-black text-amber-600 dark:text-amber-400">
                          {st.isAssessed && st.consistencyPct !== null ? `${st.consistencyPct}%` : 'N/A'}
                        </p>
                      </div>
                      <div>
                        <span className="text-zinc-500 dark:text-slate-400">Completion Rate:</span>
                        <p className="text-sm font-bold text-zinc-800 dark:text-slate-200">
                          {st.isAssessed && st.completionRatePct !== null ? `${st.completionRatePct}%` : 'N/A'}
                        </p>
                      </div>
                    </div>
                  </div>

                  {/* ALL-SUBJECT PERFORMANCE BROAD SHEET TABLE FOR PUPIL */}
                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <h4 className="text-sm font-black text-zinc-900 dark:text-slate-100 uppercase tracking-wider">
                        Subject Performance Breakdown ({st.allClassSubjects?.length ?? st.subjectBreakdown.length} Subjects Taught)
                      </h4>
                    </div>

                    <div className="overflow-x-auto rounded-xl border border-zinc-300 dark:border-zinc-700">
                      <table className="w-full text-left text-xs border-collapse">
                        <thead>
                          <tr className="border-b-2 border-zinc-300 bg-zinc-100 text-zinc-900 dark:border-zinc-700 dark:bg-zinc-800 dark:text-slate-100 font-bold uppercase text-[11px]">
                            <th className="p-2.5">Subject</th>
                            <th className="p-2.5 text-right">Score / Total</th>
                            <th className="p-2.5 text-right">Academic %</th>
                            <th className="p-2.5 text-right">Accuracy %</th>
                            <th className="p-2.5 text-right">Speed</th>
                            <th className="p-2.5 text-right">Consistency</th>
                            <th className="p-2.5 text-right">Subject CFI</th>
                            <th className="p-2.5 text-right">Class Avg %</th>
                            <th className="p-2.5 text-center">Subject Position</th>
                            <th className="p-2.5 text-center">Grade</th>
                            <th className="p-2.5 text-left">Academic Remark</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-zinc-200 dark:divide-zinc-800">
                          {(st.allClassSubjects ?? []).map((sub) => (
                            <tr key={sub.subjectId} className="hover:bg-zinc-50 dark:hover:bg-zinc-800/50">
                              <td className="p-2.5 font-bold text-zinc-900 dark:text-slate-100">
                                {formatSubjectName(sub.subjectName)}
                              </td>
                              <td className="p-2.5 text-right font-semibold text-zinc-800 dark:text-slate-200">
                                {sub.isAssessed && sub.scoreObtained !== null ? `${sub.scoreObtained} / ${sub.totalMarks}` : 'N/A'}
                              </td>
                              <td className="p-2.5 text-right font-extrabold text-indigo-700 dark:text-indigo-300">
                                {sub.isAssessed && sub.percentageScore !== null ? `${sub.percentageScore}%` : 'N/A'}
                              </td>
                              <td className="p-2.5 text-right font-semibold text-emerald-700 dark:text-emerald-300">
                                {sub.isAssessed && sub.accuracyPct !== null ? `${sub.accuracyPct}%` : 'N/A'}
                              </td>
                              <td className="p-2.5 text-right font-medium text-sky-700 dark:text-sky-300">
                                {sub.isAssessed && sub.speedScore !== null ? sub.speedScore : 'N/A'}
                              </td>
                              <td className="p-2.5 text-right font-medium text-amber-700 dark:text-amber-300">
                                {sub.isAssessed && sub.consistencyPct !== null ? `${sub.consistencyPct}%` : 'N/A'}
                              </td>
                              <td className="p-2.5 text-right font-black text-purple-700 dark:text-purple-300">
                                {sub.isAssessed && sub.fluencyIndex !== null ? sub.fluencyIndex : 'N/A'}
                              </td>
                              <td className="p-2.5 text-right font-medium text-zinc-600 dark:text-slate-400">
                                {sub.classAveragePct !== null ? `${sub.classAveragePct}%` : 'N/A'}
                              </td>
                              <td className="p-2.5 text-center font-bold text-zinc-900 dark:text-slate-100">
                                {sub.isAssessed && sub.positionInSubject ? `${sub.positionInSubject}${sub.positionInSubject === 1 ? 'st' : sub.positionInSubject === 2 ? 'nd' : sub.positionInSubject === 3 ? 'rd' : 'th'} of ${sub.totalRankedInSubject}` : 'N/A'}
                              </td>
                              <td className="p-2.5 text-center">
                                <span className={`inline-block px-2 py-0.5 rounded text-xs font-black ${
                                  sub.grade === 'A' ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200' :
                                  sub.grade.startsWith('B') ? 'bg-blue-100 text-blue-800 dark:bg-blue-950 dark:text-blue-200' :
                                  sub.grade.startsWith('C') ? 'bg-indigo-100 text-indigo-800 dark:bg-indigo-950 dark:text-indigo-200' :
                                  sub.grade === 'D' || sub.grade === 'E' ? 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-200' :
                                  sub.grade === 'F' ? 'bg-red-100 text-red-800 dark:bg-red-950 dark:text-red-200' :
                                  'bg-zinc-100 text-zinc-600 dark:bg-zinc-800 dark:text-slate-400'
                                }`}>
                                  {sub.grade}
                                </span>
                              </td>
                              <td className="p-2.5 font-bold text-xs text-zinc-700 dark:text-slate-300">
                                {toTitleCase(sub.remark)}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>

                  {/* ACTIVE SYSTEM GRADING SCALE LEGEND */}
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 pt-2">
                    <div className="rounded-xl border border-zinc-200 bg-zinc-50/60 p-3 text-xs dark:border-zinc-800 dark:bg-zinc-800/40">
                      <h5 className="font-bold text-zinc-900 dark:text-slate-100 mb-2 uppercase tracking-wider text-[11px]">
                        Academic Grading Scale &amp; Interpretation Key
                      </h5>
                      {report.meta.gradingScale && report.meta.gradingScale.length > 0 ? (
                        <div className="grid grid-cols-2 gap-2 text-[11px]">
                          {report.meta.gradingScale.map((rule, idx) => (
                            <div key={idx} className="flex items-center justify-between border-b border-zinc-200/60 pb-0.5 dark:border-zinc-700/60">
                              <span className="font-bold text-zinc-800 dark:text-slate-200">
                                Grade {rule.grade} <span className="font-normal text-zinc-500 dark:text-slate-400">(&ge; {rule.minScore}%)</span>
                              </span>
                              <span className="font-semibold text-zinc-600 dark:text-slate-300">({rule.remark})</span>
                            </div>
                          ))}
                        </div>
                      ) : (
                        <div className="text-[11px] text-amber-600 dark:text-amber-400 italic py-2">
                          Academic Grading Scale &amp; Remarks not configured by Administrator (N/A)
                        </div>
                      )}
                    </div>

                    {/* FORM TEACHER'S ACADEMIC REMARK */}
                    <div className="rounded-xl border border-indigo-200 bg-indigo-50/60 p-3 text-xs dark:border-indigo-900/60 dark:bg-indigo-950/30">
                      <h5 className="font-bold text-indigo-900 dark:text-indigo-200 mb-1 uppercase tracking-wider text-[11px]">
                        Form Teacher&apos;s &amp; Academic Remark
                      </h5>
                      <p className="text-zinc-700 dark:text-slate-300 text-[11px] leading-relaxed">
                        {getDynamicFormTeacherRemark(st)}
                      </p>
                    </div>
                  </div>

                  {/* Document Footer */}
                  <div className="report-section pt-3 border-t border-zinc-200 dark:border-zinc-800 flex items-center justify-between text-[11px] text-zinc-500 dark:text-slate-400 font-mono">
                    <span>TCFA | Timed Cognitive Fluency Assessment</span>
                    <span>Student ID: {st.studentCode}</span>
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* Official Academic Document Footer */}
          <div className="report-section pt-4 border-t border-zinc-200 dark:border-zinc-800 flex items-center justify-between text-[11px] text-zinc-500 dark:text-slate-400 font-mono">
            <span>TCFA | Timed Cognitive Fluency Assessment</span>
            <span>Generated: {new Date(report.meta.generatedAt).toLocaleString()}</span>
          </div>
        </div>
      )}
    </div>
  );
}
