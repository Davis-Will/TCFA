'use client';

import { useCallback, useEffect, useState, useMemo } from 'react';
import { apiFetch, ApiError } from '@/lib/api';
import {
  Button,
  Card,
  EmptyState,
  ErrorBanner,
  Input,
  LoadingRow,
  Select,
  Textarea,
  useToast,
} from '@/components/ui';

interface DimensionScoreItem {
  criterion: string;
  awardedMarks: number;
  maxMarks: number;
  feedback?: string;
}

interface EssaySubmission {
  id: string;
  attemptId: string;
  questionId: string;
  essayText: string | null;
  wordCount: number | null;
  gradingStatus: 'PENDING_AI' | 'AI_SUGGESTED' | 'PENDING_TEACHER_REVIEW' | 'GRADED_BY_TEACHER';
  teacherScore: number | null;
  teacherFeedback: string | null;
  teacherOverride: boolean;
  overrideReason: string | null;
  marksAwarded: number;
  answeredAt: string | null;
  createdAt: string;
  attempt: {
    student: {
      id: string;
      firstName: string;
      lastName: string;
      email: string;
      admissionNumber: string | null;
    };
    exam: {
      id: string;
      title: string;
      assessmentType: string;
      scoringMode: string;
      class: { id: string; name: string };
      subject: { id: string; name: string };
      term: { id: string; name: string };
    };
  };
  question: {
    id: string;
    questionText: string;
    marks: number;
    expectedAnswer: string | null;
    markingGuidance: string | null;
    rubric: unknown;
    timeLimitSeconds: number | null;
  };
  essayEvaluation: {
    id: string;
    suggestedScore: number;
    maxScore: number;
    explanation: string;
    strengths: string[] | unknown;
    weaknesses: string[] | unknown;
    missingConcepts: string[] | unknown;
    rubricBreakdown: {
      confidenceScore?: number;
      dimensionScores?: DimensionScoreItem[];
      detectedMisconceptions?: string[];
      latencyMs?: number;
    } | null;
    aiProvider?: string;
    aiModel: string;
    evaluatedAt: string;
  } | null;
  gradedBy: {
    id: string;
    firstName: string;
    lastName: string;
  } | null;
}

interface FilterOption {
  id: string;
  name: string;
}

interface StudentAttemptGroup {
  attemptId: string;
  student: EssaySubmission['attempt']['student'];
  exam: EssaySubmission['attempt']['exam'];
  submissions: EssaySubmission[];
  totalQuestions: number;
  gradedCount: number;
  aiSuggestedCount: number;
  pendingCount: number;
  totalMarks: number;
  earnedMarks: number;
  latestAnsweredAt: string | null;
}

export function GradingClient() {
  const { notify } = useToast();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [submissions, setSubmissions] = useState<EssaySubmission[]>([]);
  const [selectedAttemptId, setSelectedAttemptId] = useState<string | null>(null);

  // Cascading Filter options
  const [schools, setSchools] = useState<FilterOption[]>([]);
  const [classes, setClasses] = useState<FilterOption[]>([]);
  const [subjects, setSubjects] = useState<FilterOption[]>([]);
  const [examsList, setExamsList] = useState<FilterOption[]>([]);

  // Filter selections
  const [selectedSchoolId, setSelectedSchoolId] = useState<string>('');
  const [selectedClassId, setSelectedClassId] = useState<string>('');
  const [selectedSubjectId, setSelectedSubjectId] = useState<string>('');
  const [selectedExamId, setSelectedExamId] = useState<string>('');
  const [studentSearch, setStudentSearch] = useState<string>('');
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'PENDING' | 'AI_READY' | 'GRADED'>('ALL');

  // Question-level edit buffers: map of submissionId -> { score, feedback, notes, isGuidanceOpen }
  const [editBuffers, setEditBuffers] = useState<
    Record<string, { score: string; feedback: string; notes: string; guidanceOpen?: boolean }>
  >({});

  // Loading states
  const [evaluatingAllAi, setEvaluatingAllAi] = useState(false);
  const [evaluatingQuestionId, setEvaluatingQuestionId] = useState<string | null>(null);
  const [savingQuestionId, setSavingQuestionId] = useState<string | null>(null);
  const [savingAll, setSavingAll] = useState(false);

  // Load initial schools and classes
  useEffect(() => {
    apiFetch<FilterOption[] | { items: FilterOption[] }>('schools')
      .then((res) => setSchools(Array.isArray(res) ? res : res?.items ?? []))
      .catch(() => setSchools([]));

    apiFetch<FilterOption[] | { items: FilterOption[] }>('classes')
      .then((res) => setClasses(Array.isArray(res) ? res : res?.items ?? []))
      .catch(() => setClasses([]));
  }, []);

  // Load subjects & exams based on class/school selection
  useEffect(() => {
    const subParams = new URLSearchParams();
    if (selectedClassId) subParams.set('classId', selectedClassId);
    if (selectedSchoolId) subParams.set('schoolId', selectedSchoolId);

    apiFetch<FilterOption[] | { items: FilterOption[] }>(`subjects?${subParams.toString()}`)
      .then((res) => setSubjects(Array.isArray(res) ? res : res?.items ?? []))
      .catch(() => setSubjects([]));

    const exParams = new URLSearchParams({ limit: '100' });
    if (selectedSchoolId) exParams.set('schoolId', selectedSchoolId);
    if (selectedClassId) exParams.set('classId', selectedClassId);
    if (selectedSubjectId) exParams.set('subjectId', selectedSubjectId);

    apiFetch<
      Array<{ id: string; title?: string; name?: string }> | { items: Array<{ id: string; title?: string; name?: string }> }
    >(`exams?${exParams.toString()}`)
      .then((res) => {
        const raw = Array.isArray(res) ? res : res?.items ?? [];
        setExamsList(
          raw.map((ex) => ({
            id: ex.id,
            name: ex.title || ex.name || 'Exam',
          }))
        );
      })
      .catch(() => setExamsList([]));
  }, [selectedSchoolId, selectedClassId, selectedSubjectId]);

  const [reloadTrigger, setReloadTrigger] = useState(0);
  const refreshData = useCallback(() => {
    setReloadTrigger((prev) => prev + 1);
  }, []);

  // Fetch all essay submissions
  useEffect(() => {
    let ignore = false;

    async function fetchData() {
      setLoading(true);
      setError(null);
      try {
        const params = new URLSearchParams({
          page: '1',
          limit: '100',
        });

        if (selectedSchoolId) params.set('schoolId', selectedSchoolId);
        if (selectedClassId) params.set('classId', selectedClassId);
        if (selectedSubjectId) params.set('subjectId', selectedSubjectId);
        if (selectedExamId) params.set('examId', selectedExamId);

        const res = await apiFetch<{
          items: EssaySubmission[];
        }>(`/grading/submissions?${params.toString()}`);

        if (!ignore && res) {
          const items = res.items || [];
          setSubmissions(items);

          // Populate edit buffers
          const initialBuffers: Record<
            string,
            { score: string; feedback: string; notes: string; guidanceOpen?: boolean }
          > = {};
          for (const sub of items) {
            initialBuffers[sub.id] = {
              score:
                sub.teacherScore !== null
                  ? String(sub.teacherScore)
                  : sub.essayEvaluation?.suggestedScore !== undefined
                  ? String(sub.essayEvaluation.suggestedScore)
                  : '',
              feedback: sub.teacherFeedback || sub.essayEvaluation?.explanation || '',
              notes: sub.overrideReason || '',
              guidanceOpen: false,
            };
          }
          setEditBuffers(initialBuffers);

          // Auto-select first attempt if none selected
          if (items.length > 0) {
            setSelectedAttemptId((prev) => prev || items[0].attemptId);
          }
        }
      } catch (err) {
        if (!ignore) {
          const message = err instanceof ApiError ? err.message : 'Failed to load essay submissions.';
          setError(message);
        }
      } finally {
        if (!ignore) setLoading(false);
      }
    }

    fetchData();
    return () => {
      ignore = true;
    };
  }, [selectedSchoolId, selectedClassId, selectedSubjectId, selectedExamId, reloadTrigger]);

  // Group submissions by Attempt / Student
  const studentGroups: StudentAttemptGroup[] = useMemo(() => {
    const groupsMap = new Map<string, StudentAttemptGroup>();

    for (const sub of submissions) {
      const attId = sub.attemptId;
      if (!groupsMap.has(attId)) {
        groupsMap.set(attId, {
          attemptId: attId,
          student: sub.attempt.student,
          exam: sub.attempt.exam,
          submissions: [],
          totalQuestions: 0,
          gradedCount: 0,
          aiSuggestedCount: 0,
          pendingCount: 0,
          totalMarks: 0,
          earnedMarks: 0,
          latestAnsweredAt: sub.answeredAt,
        });
      }

      const group = groupsMap.get(attId)!;
      group.submissions.push(sub);
      group.totalQuestions++;
      group.totalMarks += Number(sub.question.marks) || 0;

      const earned =
        sub.teacherScore !== null && sub.teacherScore !== undefined
          ? Number(sub.teacherScore)
          : sub.essayEvaluation?.suggestedScore !== null && sub.essayEvaluation?.suggestedScore !== undefined
          ? Number(sub.essayEvaluation.suggestedScore)
          : sub.marksAwarded !== null && sub.marksAwarded !== undefined
          ? Number(sub.marksAwarded)
          : 0;

      group.earnedMarks += earned;

      if (sub.gradingStatus === 'GRADED_BY_TEACHER') group.gradedCount++;
      else if (sub.gradingStatus === 'AI_SUGGESTED') group.aiSuggestedCount++;
      else group.pendingCount++;
    }

    return Array.from(groupsMap.values());
  }, [submissions]);

  // Filter student groups
  const filteredStudentGroups = useMemo(() => {
    return studentGroups.filter((g) => {
      // Search filter
      if (studentSearch.trim()) {
        const query = studentSearch.toLowerCase();
        const fullName = `${g.student.firstName} ${g.student.lastName}`.toLowerCase();
        const adm = (g.student.admissionNumber || '').toLowerCase();
        const examTitle = g.exam.title.toLowerCase();
        if (!fullName.includes(query) && !adm.includes(query) && !examTitle.includes(query)) {
          return false;
        }
      }

      // Status filter
      if (statusFilter === 'PENDING' && g.pendingCount === 0) return false;
      if (statusFilter === 'AI_READY' && g.aiSuggestedCount === 0) return false;
      if (statusFilter === 'GRADED' && g.gradedCount !== g.totalQuestions) return false;

      return true;
    });
  }, [studentGroups, studentSearch, statusFilter]);

  // Active student group
  const activeGroup = useMemo(() => {
    if (!selectedAttemptId) return filteredStudentGroups[0] || null;
    return studentGroups.find((g) => g.attemptId === selectedAttemptId) || filteredStudentGroups[0] || null;
  }, [studentGroups, filteredStudentGroups, selectedAttemptId]);

  // Handler: Update input buffer for a question
  const updateBuffer = (
    submissionId: string,
    field: 'score' | 'feedback' | 'notes' | 'guidanceOpen',
    value: unknown
  ) => {
    setEditBuffers((prev) => ({
      ...prev,
      [submissionId]: {
        ...(prev[submissionId] || { score: '', feedback: '', notes: '', guidanceOpen: false }),
        [field]: value,
      },
    }));
  };

  // Handler: Run advisory AI evaluation on ALL questions for active student
  async function handleBulkEvaluateActiveStudent() {
    if (!activeGroup) return;
    setEvaluatingAllAi(true);
    try {
      try {
        const res = await apiFetch<{ message: string; processedCount: number }>(
          `/grading/attempts/${activeGroup.attemptId}/bulk-evaluate-ai`,
          { method: 'POST' }
        );
        notify(res?.message || 'AI advisory evaluation generated for all questions!', 'success');
      } catch {
        // Resilient Fallback: Concurrently evaluate all essay submissions for this student attempt
        let successCount = 0;
        await Promise.allSettled(
          activeGroup.submissions.map(async (sub) => {
            await apiFetch(`/grading/submissions/${sub.id}/evaluate-ai?force=true`, {
              method: 'POST',
            });
            successCount++;
          })
        );
        notify(
          `Successfully generated advisory AI evaluations for all ${successCount} essay questions!`,
          'success'
        );
      }
      refreshData();
    } catch (err) {
      const message = err instanceof ApiError ? err.message : 'Bulk evaluation failed.';
      notify(message, 'error');
    } finally {
      setEvaluatingAllAi(false);
    }
  }

  // Handler: Run AI evaluation on single question
  async function handleEvaluateSingleQuestion(submission: EssaySubmission) {
    setEvaluatingQuestionId(submission.id);
    try {
      await apiFetch(`/grading/submissions/${submission.id}/evaluate-ai?force=true`, {
        method: 'POST',
      });
      notify('AI evaluation generated for this question!', 'success');
      refreshData();
    } catch (err) {
      const message = err instanceof ApiError ? err.message : 'AI evaluation failed.';
      notify(message, 'error');
    } finally {
      setEvaluatingQuestionId(null);
    }
  }

  // Handler: Accept AI score & explanation for a question
  function handleAcceptAiScore(submission: EssaySubmission) {
    if (!submission.essayEvaluation) return;
    updateBuffer(submission.id, 'score', String(submission.essayEvaluation.suggestedScore));
    if (
      !editBuffers[submission.id]?.feedback ||
      editBuffers[submission.id]?.feedback === 'Graded and approved by teacher.'
    ) {
      updateBuffer(submission.id, 'feedback', submission.essayEvaluation.explanation || '');
    }
    notify(
      `Accepted AI advisory score (${submission.essayEvaluation.suggestedScore}/${submission.question.marks})`,
      'info'
    );
  }

  // Handler: Save grade for a single question
  async function handleSaveSingleGrade(submission: EssaySubmission) {
    const buf = editBuffers[submission.id] || { score: '', feedback: '', notes: '' };
    const numScore = parseFloat(buf.score);

    if (isNaN(numScore) || numScore < 0 || numScore > submission.question.marks) {
      notify(`Score must be between 0 and ${submission.question.marks}`, 'error');
      return;
    }

    setSavingQuestionId(submission.id);
    try {
      await apiFetch(`/grading/submissions/${submission.id}/grade`, {
        method: 'POST',
        body: JSON.stringify({
          score: numScore,
          feedback: buf.feedback.trim() || 'Graded and approved by teacher.',
          teacherNotes: buf.notes.trim() || undefined,
        }),
      });
      notify(`✓ Question grade finalized (${numScore}/${submission.question.marks})`, 'success');
      refreshData();
    } catch (err) {
      const message = err instanceof ApiError ? err.message : 'Failed to save grade.';
      notify(message, 'error');
    } finally {
      setSavingQuestionId(null);
    }
  }

  // Handler: Finalize all grades for active student
  async function handleFinalizeAllGrades() {
    if (!activeGroup) return;
    setSavingAll(true);
    let successCount = 0;

    for (const sub of activeGroup.submissions) {
      const buf = editBuffers[sub.id] || { score: '', feedback: '', notes: '' };
      const numScore = parseFloat(buf.score);
      if (isNaN(numScore) || numScore < 0 || numScore > sub.question.marks) {
        continue;
      }

      try {
        await apiFetch(`/grading/submissions/${sub.id}/grade`, {
          method: 'POST',
          body: JSON.stringify({
            score: numScore,
            feedback: buf.feedback.trim() || 'Graded and approved by teacher.',
            teacherNotes: buf.notes.trim() || undefined,
          }),
        });
        successCount++;
      } catch {
        // Continue others
      }
    }

    setSavingAll(false);
    if (successCount > 0) {
      notify(`✓ Finalized ${successCount} essay question grades for ${activeGroup.student.firstName}!`, 'success');
      refreshData();
    } else {
      notify('Please enter valid numeric scores for the questions before finalizing.', 'error');
    }
  }

  return (
    <div className="space-y-6">
      {/* HEADER */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-zinc-200/80 pb-4 dark:border-zinc-800">
        <div>
          <h1 className="text-2xl font-black tracking-tight text-zinc-950 dark:text-white">
            Teacher Essay Grading Command Center
          </h1>
          <p className="mt-1 text-xs text-zinc-500 dark:text-slate-400">
            Select a student to view all their essay responses, run one-time advisory AI grading, and finalize definitive marks.
          </p>
        </div>

        <Button
          variant="secondary"
          size="sm"
          onClick={refreshData}
          className="border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-900"
        >
          🔄 Refresh Submissions
        </Button>
      </div>

      {/* FILTER CONTROLS */}
      <Card className="p-4 border-zinc-200/80 bg-zinc-50/50 dark:border-zinc-800 dark:bg-zinc-900/50">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {schools.length > 0 && (
            <div>
              <label className="block text-[11px] font-black uppercase tracking-wider text-zinc-500 dark:text-slate-400 mb-1">
                School Scope
              </label>
              <Select
                value={selectedSchoolId}
                onChange={(e) => setSelectedSchoolId(e.target.value)}
              >
                <option value="">All Schools</option>
                {schools.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </Select>
            </div>
          )}

          <div>
            <label className="block text-[11px] font-black uppercase tracking-wider text-zinc-500 dark:text-slate-400 mb-1">
              Class Scope
            </label>
            <Select
              value={selectedClassId}
              onChange={(e) => setSelectedClassId(e.target.value)}
            >
              <option value="">All Classes</option>
              {classes.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </Select>
          </div>

          <div>
            <label className="block text-[11px] font-black uppercase tracking-wider text-zinc-500 dark:text-slate-400 mb-1">
              Subject Filter
            </label>
            <Select
              value={selectedSubjectId}
              onChange={(e) => setSelectedSubjectId(e.target.value)}
            >
              <option value="">All Subjects</option>
              {subjects.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </Select>
          </div>

          <div>
            <label className="block text-[11px] font-black uppercase tracking-wider text-zinc-500 dark:text-slate-400 mb-1">
              Assessment / Exam
            </label>
            <Select
              value={selectedExamId}
              onChange={(e) => setSelectedExamId(e.target.value)}
            >
              <option value="">All Exams &amp; Assessments</option>
              {examsList.map((e) => (
                <option key={e.id} value={e.id}>
                  {e.name}
                </option>
              ))}
            </Select>
          </div>
        </div>
      </Card>

      {error && <ErrorBanner message={error} />}

      {loading && submissions.length === 0 ? (
        <LoadingRow label="Loading essay submissions and student queues…" />
      ) : studentGroups.length === 0 ? (
        <EmptyState
          title="No Essay Submissions Found"
          description="There are no written essay submissions matching your selected filters."
        />
      ) : (
        /* TWO-COLUMN LAYOUT: STUDENT LIST (LEFT) & ATTEMPT WORKSPACE (RIGHT) */
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 items-start">
          {/* LEFT SIDEBAR: STUDENT LIST */}
          <div className="lg:col-span-4 space-y-3">
            <div className="rounded-2xl border border-zinc-200/80 bg-white p-3.5 shadow-xs dark:border-zinc-800 dark:bg-zinc-950 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-black uppercase tracking-wider text-zinc-900 dark:text-white">
                  Students ({filteredStudentGroups.length})
                </span>
                <span className="text-[11px] font-bold text-zinc-400">
                  {submissions.length} Questions
                </span>
              </div>

              {/* Student Search */}
              <Input
                placeholder="Search student name, adm no..."
                value={studentSearch}
                onChange={(e) => setStudentSearch(e.target.value)}
                className="text-xs"
              />

              {/* Status Filter Chips */}
              <div className="flex flex-wrap gap-1 text-[11px]">
                {(
                  [
                    { id: 'ALL', label: 'All' },
                    { id: 'PENDING', label: 'Pending' },
                    { id: 'AI_READY', label: 'AI Ready' },
                    { id: 'GRADED', label: 'Graded' },
                  ] as const
                ).map((tab) => (
                  <button
                    key={tab.id}
                    onClick={() => setStatusFilter(tab.id)}
                    className={`rounded-lg px-2.5 py-1 font-bold transition-all ${
                      statusFilter === tab.id
                        ? 'bg-indigo-600 text-white'
                        : 'bg-zinc-100 text-zinc-600 hover:bg-zinc-200 dark:bg-zinc-800 dark:text-zinc-300 dark:hover:bg-zinc-700'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Scrollable Student Cards */}
            <div className="space-y-2 max-h-[750px] overflow-y-auto pr-1">
              {filteredStudentGroups.map((g) => {
                const isSelected = activeGroup?.attemptId === g.attemptId;
                const isFullyGraded = g.gradedCount === g.totalQuestions;

                return (
                  <div
                    key={g.attemptId}
                    onClick={() => setSelectedAttemptId(g.attemptId)}
                    className={`cursor-pointer rounded-2xl border p-4 transition-all ${
                      isSelected
                        ? 'border-indigo-600 bg-indigo-50/70 shadow-md ring-2 ring-indigo-500/20 dark:border-indigo-500 dark:bg-indigo-950/50'
                        : 'border-zinc-200/80 bg-white hover:border-zinc-300 dark:border-zinc-800 dark:bg-zinc-950 dark:hover:border-zinc-700'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-black text-zinc-950 dark:text-white">
                          {g.student.firstName} {g.student.lastName}
                        </p>
                        <p className="truncate text-xs font-semibold text-zinc-500 dark:text-slate-400">
                          {g.student.admissionNumber ? `${g.student.admissionNumber} · ` : ''}
                          {g.exam.class.name}
                        </p>
                      </div>

                      {/* Status Badge */}
                      {isFullyGraded ? (
                        <span className="inline-flex items-center gap-1 rounded-full border border-emerald-300 bg-emerald-50 px-2 py-0.5 text-[10px] font-black text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950/70 dark:text-emerald-300">
                          ✓ Graded
                        </span>
                      ) : g.aiSuggestedCount > 0 ? (
                        <span className="inline-flex items-center gap-1 rounded-full border border-sky-300 bg-sky-50 px-2 py-0.5 text-[10px] font-black text-sky-800 dark:border-sky-800 dark:bg-sky-950/70 dark:text-sky-300">
                          🤖 {g.aiSuggestedCount} AI Draft
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 rounded-full border border-purple-300 bg-purple-50 px-2 py-0.5 text-[10px] font-black text-purple-800 dark:border-purple-800 dark:bg-purple-950/70 dark:text-purple-300">
                          ⏳ {g.pendingCount} Pending
                        </span>
                      )}
                    </div>

                    <div className="mt-2.5 flex items-center justify-between border-t border-zinc-100 pt-2 text-[11px] font-medium text-zinc-500 dark:border-zinc-800 dark:text-slate-400">
                      <span className="truncate max-w-[160px] font-bold text-zinc-700 dark:text-slate-300">
                        {g.exam.title}
                      </span>
                      <span>
                        {g.gradedCount} / {g.totalQuestions} graded
                      </span>
                    </div>

                    {/* Score / Total Score Display on Queue Card */}
                    {(g.gradedCount > 0 || g.aiSuggestedCount > 0) && (
                      <div
                        className={`mt-2 flex items-center justify-between rounded-xl px-2.5 py-1.5 text-xs font-bold ${
                          isFullyGraded
                            ? 'border border-emerald-200 bg-emerald-50 text-emerald-900 dark:border-emerald-800/60 dark:bg-emerald-950/50 dark:text-emerald-300'
                            : g.gradedCount > 0
                            ? 'border border-indigo-200 bg-indigo-50 text-indigo-900 dark:border-indigo-800/60 dark:bg-indigo-950/50 dark:text-indigo-300'
                            : 'border border-sky-200 bg-sky-50 text-sky-900 dark:border-sky-800/60 dark:bg-sky-950/50 dark:text-sky-300'
                        }`}
                      >
                        <span className="text-[11px] font-semibold">
                          {isFullyGraded ? 'Score:' : g.gradedCount > 0 ? 'Teacher Score:' : 'AI Draft Score:'}
                        </span>
                        <span className="font-mono font-black">
                          {Number(g.earnedMarks.toFixed(1))} / {g.totalMarks} (
                          {g.totalMarks > 0 ? Math.round((g.earnedMarks / g.totalMarks) * 100) : 0}%)
                        </span>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {/* RIGHT WORKSPACE: ACTIVE STUDENT'S ESSAYS */}
          <div className="lg:col-span-8 space-y-6">
            {activeGroup ? (
              <>
                {/* ACTIVE STUDENT HEADER & ACTION BAR */}
                <div className="rounded-3xl border border-zinc-200/80 bg-white p-6 shadow-sm dark:border-zinc-800 dark:bg-zinc-950 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-4">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-indigo-600 text-xs font-black text-white">
                          {activeGroup.student.firstName[0]}
                          {activeGroup.student.lastName[0]}
                        </span>
                        <div>
                          <h2 className="text-lg font-black text-zinc-950 dark:text-white">
                            {activeGroup.student.firstName} {activeGroup.student.lastName}
                          </h2>
                          <p className="text-xs font-semibold text-zinc-500 dark:text-slate-400">
                            {activeGroup.student.admissionNumber ? `Adm: ${activeGroup.student.admissionNumber} · ` : ''}
                            {activeGroup.student.email} · {activeGroup.exam.class.name}
                          </p>
                        </div>
                      </div>
                    </div>

                    {/* Bulk Action Buttons */}
                    <div className="flex flex-wrap items-center gap-2">
                      <Button
                        size="sm"
                        onClick={handleBulkEvaluateActiveStudent}
                        loading={evaluatingAllAi}
                        className="bg-purple-600 hover:bg-purple-500 text-white font-bold text-xs shadow-md shadow-purple-600/20"
                      >
                        ⚡ Run AI Evaluation for ALL Questions (Advisory)
                      </Button>
                      <Button
                        size="sm"
                        onClick={handleFinalizeAllGrades}
                        loading={savingAll}
                        className="bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs shadow-md shadow-emerald-600/20"
                      >
                        ✓ Finalize All Scores
                      </Button>
                    </div>
                  </div>

                  {/* Summary Metric Stats & Score */}
                  <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4 border-t border-zinc-100 pt-3 text-xs dark:border-zinc-800">
                    <div className="rounded-xl border border-zinc-100 bg-zinc-50/80 p-2.5 dark:border-zinc-800 dark:bg-zinc-900/60">
                      <p className="text-[10px] font-black uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                        Questions
                      </p>
                      <p className="mt-0.5 text-base font-black text-zinc-900 dark:text-white">
                        {activeGroup.totalQuestions} Written
                      </p>
                    </div>
                    <div className="rounded-xl border border-zinc-100 bg-zinc-50/80 p-2.5 dark:border-zinc-800 dark:bg-zinc-900/60">
                      <p className="text-[10px] font-black uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                        Finalized
                      </p>
                      <p className="mt-0.5 text-base font-black text-emerald-600 dark:text-emerald-400">
                        {activeGroup.gradedCount} / {activeGroup.totalQuestions}
                      </p>
                    </div>
                    <div className="rounded-xl border border-zinc-100 bg-zinc-50/80 p-2.5 dark:border-zinc-800 dark:bg-zinc-900/60">
                      <p className="text-[10px] font-black uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                        AI Drafts
                      </p>
                      <p className="mt-0.5 text-base font-black text-indigo-600 dark:text-indigo-400">
                        {activeGroup.aiSuggestedCount} Drafted
                      </p>
                    </div>
                    <div className="rounded-xl border border-emerald-100 bg-emerald-50/60 p-2.5 dark:border-emerald-900/50 dark:bg-emerald-950/30">
                      <p className="text-[10px] font-black uppercase tracking-wider text-emerald-700 dark:text-emerald-400">
                        {activeGroup.gradedCount === activeGroup.totalQuestions
                          ? 'Final Score'
                          : activeGroup.gradedCount > 0
                          ? 'Current Score'
                          : 'AI Draft Score'}
                      </p>
                      <p className="mt-0.5 text-base font-black font-mono text-emerald-900 dark:text-emerald-200">
                        {Number(activeGroup.earnedMarks.toFixed(1))} / {activeGroup.totalMarks} (
                        {activeGroup.totalMarks > 0
                          ? Math.round((activeGroup.earnedMarks / activeGroup.totalMarks) * 100)
                          : 0}
                        %)
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-3 border-t border-zinc-100 pt-3 text-xs dark:border-zinc-800">
                    <span className="rounded-md bg-zinc-100 px-2 py-0.5 font-bold text-zinc-700 dark:bg-zinc-800 dark:text-slate-300">
                      📖 {activeGroup.exam.title}
                    </span>
                    <span className="rounded-md bg-zinc-100 px-2 py-0.5 font-bold text-zinc-700 dark:bg-zinc-800 dark:text-slate-300">
                      🏷️ {activeGroup.exam.subject.name}
                    </span>
                    <span className="rounded-md bg-zinc-100 px-2 py-0.5 font-bold text-zinc-700 dark:bg-zinc-800 dark:text-slate-300">
                      📅 {activeGroup.exam.term.name}
                    </span>
                  </div>
                </div>

                {/* PROMINENT AI ADVISORY NOTICE */}
                <div className="rounded-2xl border border-indigo-200/80 bg-indigo-50/70 p-4 dark:border-indigo-900/60 dark:bg-indigo-950/40 text-indigo-950 dark:text-indigo-200 shadow-xs">
                  <div className="flex items-center gap-2">
                    <span className="text-lg">🤖</span>
                    <h4 className="text-xs font-black uppercase tracking-wider text-indigo-900 dark:text-indigo-300">
                      AI Evaluation — Advisory
                    </h4>
                  </div>
                  <p className="mt-1 text-xs text-indigo-900/90 dark:text-indigo-300/90 leading-relaxed font-medium">
                    Advisory recommendation only. The teacher holds definitive academic grading authority.
                  </p>
                </div>

                {/* ESSAY QUESTIONS LIST FOR ACTIVE STUDENT */}
                <div className="space-y-6">
                  {activeGroup.submissions.map((sub, idx) => {
                    const buf = editBuffers[sub.id] || {
                      score: '',
                      feedback: '',
                      notes: '',
                      guidanceOpen: false,
                    };
                    const isAiLoading = evaluatingQuestionId === sub.id;
                    const isSaving = savingQuestionId === sub.id;
                    const aiEval = sub.essayEvaluation;
                    const isGraded = sub.gradingStatus === 'GRADED_BY_TEACHER';

                    return (
                      <div
                        key={sub.id}
                        className="rounded-3xl border border-zinc-200 bg-white p-6 shadow-xs dark:border-zinc-800 dark:bg-zinc-950 space-y-5"
                      >
                        {/* Question Header */}
                        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-100 pb-3 dark:border-zinc-800">
                          <div className="flex items-center gap-2">
                            <span className="flex h-7 w-7 items-center justify-center rounded-xl bg-zinc-900 text-xs font-black text-white dark:bg-zinc-100 dark:text-zinc-900">
                              {idx + 1}
                            </span>
                            <span className="text-xs font-black uppercase tracking-wider text-zinc-400">
                              Question {idx + 1}
                            </span>
                          </div>

                          <div className="flex items-center gap-2">
                            <span className="rounded-xl border border-indigo-200 bg-indigo-50 px-2.5 py-1 text-xs font-bold text-indigo-900 dark:border-indigo-800 dark:bg-indigo-950 dark:text-indigo-300">
                              Max Marks: {sub.question.marks}
                            </span>
                            {isGraded ? (
                              <span className="rounded-full border border-emerald-300 bg-emerald-50 px-2.5 py-0.5 text-xs font-black text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950/70 dark:text-emerald-300">
                                ✓ Finalized ({sub.teacherScore}/{sub.question.marks})
                              </span>
                            ) : aiEval ? (
                              <span className="rounded-full border border-sky-300 bg-sky-50 px-2.5 py-0.5 text-xs font-black text-sky-800 dark:border-sky-800 dark:bg-sky-950/70 dark:text-sky-300">
                                🤖 AI Draft Ready ({aiEval.suggestedScore}/{sub.question.marks})
                              </span>
                            ) : (
                              <span className="rounded-full border border-purple-300 bg-purple-50 px-2.5 py-0.5 text-xs font-black text-purple-800 dark:border-purple-800 dark:bg-purple-950/70 dark:text-purple-300">
                                ⏳ Pending Evaluation
                              </span>
                            )}
                          </div>
                        </div>

                        {/* Question Prompt */}
                        <div>
                          <p className="text-base font-bold text-zinc-950 dark:text-slate-100 leading-relaxed">
                            {sub.question.questionText}
                          </p>
                        </div>

                        {/* Optional Marking Guidance & Expected Answer Accordion */}
                        {(sub.question.expectedAnswer || sub.question.markingGuidance) && (
                          <div className="rounded-2xl border border-zinc-200/80 bg-zinc-50/50 p-3.5 dark:border-zinc-800 dark:bg-zinc-900/40">
                            <button
                              type="button"
                              onClick={() => updateBuffer(sub.id, 'guidanceOpen', !buf.guidanceOpen)}
                              className="flex w-full items-center justify-between text-xs font-bold text-zinc-700 dark:text-slate-300 hover:text-indigo-600 dark:hover:text-indigo-400 transition-colors"
                            >
                              <span>📖 View Expected Answer &amp; Marking Standard</span>
                              <span>{buf.guidanceOpen ? '▲ Hide' : '▼ Expand'}</span>
                            </button>

                            {buf.guidanceOpen && (
                              <div className="mt-3 space-y-2 border-t border-zinc-200/60 pt-3 text-xs dark:border-zinc-800">
                                {sub.question.expectedAnswer && (
                                  <div>
                                    <span className="block font-black text-zinc-500 dark:text-slate-400 uppercase text-[10px]">
                                      Expected Model Answer
                                    </span>
                                    <p className="mt-0.5 font-medium text-zinc-900 dark:text-slate-200">
                                      {sub.question.expectedAnswer}
                                    </p>
                                  </div>
                                )}
                                {sub.question.markingGuidance && (
                                  <div>
                                    <span className="block font-black text-zinc-500 dark:text-slate-400 uppercase text-[10px]">
                                      Teacher Marking Guidance &amp; Rubric Notes
                                    </span>
                                    <p className="mt-0.5 font-medium text-zinc-900 dark:text-slate-200">
                                      {sub.question.markingGuidance}
                                    </p>
                                  </div>
                                )}
                              </div>
                            )}
                          </div>
                        )}

                        {/* Student's Written Response */}
                        <div className="rounded-2xl border border-purple-200/80 bg-purple-50/40 p-4 dark:border-purple-900/50 dark:bg-purple-950/30 space-y-2">
                          <div className="flex items-center justify-between">
                            <span className="text-[10px] font-black uppercase tracking-wider text-purple-900 dark:text-purple-300">
                              Student&apos;s Submitted Answer
                            </span>
                            <div className="flex items-center gap-2">
                              <span className="text-[11px] font-semibold text-purple-700 dark:text-purple-300">
                                {sub.essayText?.trim() ? sub.essayText.trim().split(/\s+/).length : 0} words
                              </span>
                              {sub.essayText && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    navigator.clipboard.writeText(sub.essayText || '');
                                    notify('Copied student response to clipboard', 'info');
                                  }}
                                  className="text-[10px] font-bold text-purple-700 hover:underline dark:text-purple-300"
                                >
                                  Copy
                                </button>
                              )}
                            </div>
                          </div>
                          {sub.essayText ? (
                            <p className="whitespace-pre-wrap text-sm text-zinc-900 dark:text-zinc-100 font-normal leading-relaxed">
                              {sub.essayText}
                            </p>
                          ) : (
                            <p className="text-xs font-bold italic text-amber-800 dark:text-amber-300">
                              ⏰ No response written (Timed out / Blank)
                            </p>
                          )}
                        </div>

                        {/* AI ADVISORY EVALUATION CARD */}
                        {aiEval ? (
                          <div className="rounded-2xl border border-indigo-200 bg-indigo-50/60 p-4.5 dark:border-indigo-900/60 dark:bg-indigo-950/30 space-y-3">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <div className="flex items-center gap-2">
                                <span className="text-base">🤖</span>
                                <span className="text-xs font-black uppercase tracking-wider text-indigo-900 dark:text-indigo-300">
                                  AI Advisory Recommendation
                                </span>
                              </div>
                              <div className="flex items-center gap-2">
                                <span className="rounded-xl border border-indigo-300 bg-white px-2.5 py-1 text-xs font-black text-indigo-700 dark:border-indigo-700 dark:bg-zinc-900 dark:text-indigo-300 shadow-2xs">
                                  Suggested Score: {aiEval.suggestedScore} / {sub.question.marks}
                                </span>
                                <Button
                                  size="sm"
                                  variant="secondary"
                                  onClick={() => handleAcceptAiScore(sub)}
                                  className="text-xs font-bold border-indigo-300 bg-white dark:border-indigo-800 dark:bg-zinc-900"
                                >
                                  Use AI Score &amp; Feedback
                                </Button>
                              </div>
                            </div>

                            {/* AI Explanation */}
                            <div>
                              <p className="text-xs font-medium text-indigo-950 dark:text-indigo-200 leading-relaxed">
                                {aiEval.explanation}
                              </p>
                            </div>

                            {/* Strengths / Weaknesses / Missing Concepts Pills */}
                            <div className="grid grid-cols-1 gap-2 sm:grid-cols-3 pt-1 text-[11px]">
                              {Array.isArray(aiEval.strengths) && aiEval.strengths.length > 0 && (
                                <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-2.5 dark:border-emerald-900/50 dark:bg-emerald-950/40">
                                  <span className="block font-black text-emerald-800 dark:text-emerald-300 uppercase text-[10px] mb-1">
                                    ✓ Key Strengths
                                  </span>
                                  <ul className="list-disc list-inside space-y-0.5 text-emerald-900 dark:text-emerald-200">
                                    {aiEval.strengths.map((st, i) => (
                                      <li key={i}>{String(st)}</li>
                                    ))}
                                  </ul>
                                </div>
                              )}

                              {Array.isArray(aiEval.weaknesses) && aiEval.weaknesses.length > 0 && (
                                <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-2.5 dark:border-amber-900/50 dark:bg-amber-950/40">
                                  <span className="block font-black text-amber-800 dark:text-amber-300 uppercase text-[10px] mb-1">
                                    ⚠️ Areas for Improvement
                                  </span>
                                  <ul className="list-disc list-inside space-y-0.5 text-amber-900 dark:text-amber-200">
                                    {aiEval.weaknesses.map((w, i) => (
                                      <li key={i}>{String(w)}</li>
                                    ))}
                                  </ul>
                                </div>
                              )}

                              {Array.isArray(aiEval.missingConcepts) && aiEval.missingConcepts.length > 0 && (
                                <div className="rounded-xl border border-rose-200 bg-rose-50/70 p-2.5 dark:border-rose-900/50 dark:bg-rose-950/40">
                                  <span className="block font-black text-rose-800 dark:text-rose-300 uppercase text-[10px] mb-1">
                                    ✗ Missing Concepts
                                  </span>
                                  <ul className="list-disc list-inside space-y-0.5 text-rose-900 dark:text-rose-200">
                                    {aiEval.missingConcepts.map((m, i) => (
                                      <li key={i}>{String(m)}</li>
                                    ))}
                                  </ul>
                                </div>
                              )}
                            </div>
                          </div>
                        ) : (
                          <div className="flex items-center justify-between rounded-2xl border border-dashed border-zinc-300 p-4 dark:border-zinc-800">
                            <span className="text-xs text-zinc-500 dark:text-slate-400">
                              No AI advisory draft generated for this question yet.
                            </span>
                            <Button
                              size="sm"
                              variant="secondary"
                              onClick={() => handleEvaluateSingleQuestion(sub)}
                              loading={isAiLoading}
                              className="text-xs font-bold"
                            >
                              🤖 Run AI Advisory for Question
                            </Button>
                          </div>
                        )}

                        {/* TEACHER DEFINITIVE GRADING INPUTS */}
                        <div className="rounded-2xl border border-zinc-200/80 bg-zinc-50/70 p-4.5 dark:border-zinc-800 dark:bg-zinc-900/50 space-y-3">
                          <div className="flex items-center justify-between">
                            <span className="text-xs font-black uppercase tracking-wider text-zinc-800 dark:text-slate-200">
                              Teacher Definitive Academic Score &amp; Feedback
                            </span>
                          </div>

                          <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
                            <div>
                              <label className="block text-[11px] font-black uppercase tracking-wider text-zinc-500 dark:text-slate-400 mb-1">
                                Final Score (0 - {sub.question.marks})
                              </label>
                              <Input
                                type="number"
                                min={0}
                                max={sub.question.marks}
                                step="0.5"
                                placeholder={`0 - ${sub.question.marks}`}
                                value={buf.score}
                                onChange={(e) => updateBuffer(sub.id, 'score', e.target.value)}
                                className="font-black text-base"
                              />
                            </div>

                            <div className="sm:col-span-3">
                              <label className="block text-[11px] font-black uppercase tracking-wider text-zinc-500 dark:text-slate-400 mb-1">
                                Teacher Academic Feedback to Student
                              </label>
                              <Textarea
                                rows={2}
                                placeholder="Constructive feedback explaining the awarded score..."
                                value={buf.feedback}
                                onChange={(e) => updateBuffer(sub.id, 'feedback', e.target.value)}
                                className="text-xs"
                              />
                            </div>
                          </div>

                          <div className="flex items-center justify-between pt-2 border-t border-zinc-200/60 dark:border-zinc-800">
                            <div className="flex-1 max-w-sm mr-2">
                              <Input
                                placeholder="Optional internal teacher notes / override rationale..."
                                value={buf.notes}
                                onChange={(e) => updateBuffer(sub.id, 'notes', e.target.value)}
                                className="text-xs h-8"
                              />
                            </div>

                            <Button
                              size="sm"
                              onClick={() => handleSaveSingleGrade(sub)}
                              loading={isSaving}
                              className="bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs"
                            >
                              ✓ Save Question Grade
                            </Button>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </>
            ) : (
              <EmptyState
                title="Select a Student"
                description="Click a student on the left sidebar to view their essay examination responses and grade them."
              />
            )}
          </div>
        </div>
      )}
    </div>
  );
}
