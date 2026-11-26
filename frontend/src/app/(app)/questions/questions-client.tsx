'use client';

import { useCallback, useEffect, useState } from 'react';
import { apiFetch, ApiError } from '@/lib/api';
import {
  Badge,
  Button,
  Card,
  ConfirmDialog,
  EmptyState,
  ErrorBanner,
  ExamTimingPreview,
  Input,
  LoadingRow,
  Modal,
  Select,
  Textarea,
  useToast,
} from '@/components/ui';
import { BulkUploadQuestionsModal } from '@/components/bulk-upload-modal';

type AnswerKey = 'A' | 'B' | 'C' | 'D';
type DifficultyLevel = 'LOW' | 'MEDIUM' | 'HIGH' | 'EXCEPTIONAL';
type ExamStatusValue = 'DRAFT' | 'PUBLISHED' | 'LIVE' | 'COMPLETED' | 'CANCELLED';

const ANSWER_KEYS: AnswerKey[] = ['A', 'B', 'C', 'D'];
const DIFFICULTY_LEVELS: DifficultyLevel[] = [
  'LOW',
  'MEDIUM',
  'HIGH',
  'EXCEPTIONAL',
];

interface SelectOption {
  id: string;
  name: string;
  classId?: string;
  class?: { id: string; name: string };
}

interface SchoolOption {
  id: string;
  name: string;
  code: string;
}

interface ExamItem {
  id: string;
  title: string;
  status: ExamStatusValue;
  class: { id?: string; name?: string } | null;
  subject: { id?: string; name?: string } | null;
  term: { id?: string; name?: string } | null;
  session: { id?: string; name?: string } | null;
}

interface ExamsResponse {
  items: ExamItem[];
  pagination: { page: number; limit: number; total: number; totalPages: number };
}

export type QuestionTypeValue = 'OBJECTIVE' | 'ESSAY';

interface ExamQuestion {
  id: string;
  questionType?: QuestionTypeValue;
  questionText: string;
  optionA: string;
  optionB: string;
  optionC: string;
  optionD: string;
  correctAnswer: AnswerKey;
  expectedAnswer?: string | null;
  rubric?: unknown;
  markingGuidance?: string | null;
  difficultyLevel: DifficultyLevel;
  marks: number;
  timeLimitSeconds: number | null;
  explanation: string | null;
  isActive: boolean;
}

interface ExamContextData {
  id: string;
  title: string;
  status: ExamStatusValue;
  school?: { id: string; name: string; code: string };
  session?: { id: string; name: string };
  term?: { id: string; name: string };
  class?: { id: string; name: string };
  arm?: { id: string; name: string };
  subject?: { id: string; name: string };
}

interface ExamQuestionsResponse {
  examId?: string;
  exam?: ExamContextData;
  totalMarks: number;
  questions: ExamQuestion[];
}

interface QuestionPayload {
  questionType?: QuestionTypeValue;
  questionText: string;
  optionA?: string;
  optionB?: string;
  optionC?: string;
  optionD?: string;
  correctAnswer?: AnswerKey;
  expectedAnswer?: string;
  markingGuidance?: string;
  rubric?: unknown;
  difficultyLevel: DifficultyLevel;
  marks: number;
  timeLimitSeconds?: number;
  explanation?: string;
}

interface QuestionFormState {
  questionType: QuestionTypeValue;
  questionText: string;
  optionA: string;
  optionB: string;
  optionC: string;
  optionD: string;
  correctAnswer: AnswerKey;
  expectedAnswer: string;
  markingGuidance: string;
  difficultyLevel: DifficultyLevel;
  marks: string;
  timeLimitSeconds: string;
  explanation: string;
}

interface Filters {
  schoolId: string;
  sessionId: string;
  termId: string;
  subjectId: string;
  classId: string;
}

const EXAM_STATUS_COLORS: Record<ExamStatusValue, string> = {
  DRAFT: 'gray',
  PUBLISHED: 'green',
  LIVE: 'indigo',
  COMPLETED: 'purple',
  CANCELLED: 'red',
};

const ANSWER_COLORS: Record<AnswerKey, string> = {
  A: 'green',
  B: 'blue',
  C: 'amber',
  D: 'purple',
};

const DIFFICULTY_COLORS: Record<DifficultyLevel, string> = {
  LOW: 'green',
  MEDIUM: 'amber',
  HIGH: 'red',
  EXCEPTIONAL: 'purple',
};

function emptyForm(): QuestionFormState {
  return {
    questionType: 'OBJECTIVE',
    questionText: '',
    optionA: '',
    optionB: '',
    optionC: '',
    optionD: '',
    correctAnswer: 'A',
    expectedAnswer: '',
    markingGuidance: '',
    difficultyLevel: 'MEDIUM',
    marks: '1',
    timeLimitSeconds: '',
    explanation: '',
  };
}

function formFromQuestion(question: ExamQuestion): QuestionFormState {
  return {
    questionType: question.questionType ?? 'OBJECTIVE',
    questionText: question.questionText,
    optionA: question.optionA ?? '',
    optionB: question.optionB ?? '',
    optionC: question.optionC ?? '',
    optionD: question.optionD ?? '',
    correctAnswer: question.correctAnswer ?? 'A',
    expectedAnswer: question.expectedAnswer ?? '',
    markingGuidance: question.markingGuidance ?? '',
    difficultyLevel: question.difficultyLevel,
    marks: String(question.marks),
    timeLimitSeconds:
      question.timeLimitSeconds != null ? String(question.timeLimitSeconds) : '',
    explanation: question.explanation ?? '',
  };
}

function buildQuestionPayload(form: QuestionFormState): QuestionPayload {
  const time = form.timeLimitSeconds.trim();
  const isEssay = form.questionType === 'ESSAY';
  const payload: QuestionPayload = {
    questionType: form.questionType,
    questionText: form.questionText.trim(),
    difficultyLevel: form.difficultyLevel,
    marks: Number(form.marks) || 1,
  };
  if (isEssay) {
    if (form.expectedAnswer.trim()) {
      payload.expectedAnswer = form.expectedAnswer.trim();
    }
    if (form.markingGuidance.trim()) {
      payload.markingGuidance = form.markingGuidance.trim();
    }
  } else {
    payload.optionA = form.optionA.trim();
    payload.optionB = form.optionB.trim();
    payload.optionC = form.optionC.trim();
    payload.optionD = form.optionD.trim();
    payload.correctAnswer = form.correctAnswer;
  }
  if (time !== '' && Number.isInteger(Number(time)) && Number(time) >= 3) {
    payload.timeLimitSeconds = Number(time);
  }
  if (form.explanation.trim()) {
    payload.explanation = form.explanation.trim();
  }
  return payload;
}

export function QuestionsClient({ roleCode }: { roleCode: string }) {
  const isSuper = roleCode === 'SUPER_ADMIN';
  const canCreate = isSuper || roleCode === 'SCHOOL_ADMIN' || roleCode === 'TEACHER';
  const { notify } = useToast();

  const [schools, setSchools] = useState<SchoolOption[]>([]);
  const [sessions, setSessions] = useState<SelectOption[]>([]);
  const [terms, setTerms] = useState<SelectOption[]>([]);
  const [subjects, setSubjects] = useState<SelectOption[]>([]);
  const [classes, setClasses] = useState<SelectOption[]>([]);
  const [filters, setFilters] = useState<Filters>({
    schoolId: '',
    sessionId: '',
    termId: '',
    subjectId: '',
    classId: '',
  });

  const [exams, setExams] = useState<ExamItem[]>([]);
  const [examsLoading, setExamsLoading] = useState(false);
  const [examsError, setExamsError] = useState('');

  const [selectedExam, setSelectedExam] = useState<ExamItem | null>(null);
  const [examContext, setExamContext] = useState<ExamContextData | null>(null);
  const [questions, setQuestions] = useState<ExamQuestion[]>([]);
  const [totalMarks, setTotalMarks] = useState(0);
  const [questionsLoading, setQuestionsLoading] = useState(false);
  const [questionsError, setQuestionsError] = useState('');
  const [actionBusy, setActionBusy] = useState(false);

  const [createOpen, setCreateOpen] = useState(false);
  const [createExamOpen, setCreateExamOpen] = useState(false);
  const [editQuestion, setEditQuestion] = useState<ExamQuestion | null>(null);
  const [bulkOpen, setBulkOpen] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState<ExamQuestion | null>(null);

  function handleTopNewQuestionClick() {
    if (selectedExam) {
      if (selectedExam.status === 'DRAFT') {
        setCreateOpen(true);
      } else {
        notify('Questions can only be added to DRAFT exams.', 'error');
      }
      return;
    }
    const draftExam = exams.find((e) => e.status === 'DRAFT');
    if (draftExam) {
      selectExam(draftExam);
      setCreateOpen(true);
      return;
    }
    setCreateExamOpen(true);
  }

  const loadSchools = useCallback(() => {
    apiFetch<{ items: SchoolOption[] }>('schools?limit=100')
      .then((data) => setSchools(data.items))
      .catch(() => {
        // non-fatal
      });
  }, []);

  const loadTerms = useCallback((sessionId: string) => {
    if (!sessionId) {
      setTerms([]);
      return;
    }
    apiFetch<SelectOption[]>(`academics/sessions/${sessionId}/terms`)
      .then(setTerms)
      .catch(() => setTerms([]));
  }, []);

  const loadSessions = useCallback((schoolId: string) => {
    const qs = schoolId ? `?schoolId=${schoolId}` : '';
    apiFetch<(SelectOption & { isCurrent?: boolean })[]>(`academics/sessions${qs}`)
      .then((data) => {
        setSessions(data);
        if (data.length > 0) {
          const active = data.find((s) => s.isCurrent) ?? data[0];
          loadTerms(active.id);
        }
      })
      .catch(() => setSessions([]));
  }, [loadTerms]);

  const loadClasses = useCallback((schoolId: string) => {
    const qs = schoolId ? `?schoolId=${schoolId}` : '';
    apiFetch<SelectOption[]>(`classes${qs}`)
      .then(setClasses)
      .catch(() => setClasses([]));
  }, []);

  const loadSubjects = useCallback((schoolId: string, classId: string) => {
    const params = new URLSearchParams();
    if (schoolId) params.set('schoolId', schoolId);
    if (classId) params.set('classId', classId);
    apiFetch<SelectOption[]>(`subjects?${params.toString()}`)
      .then(setSubjects)
      .catch(() => setSubjects([]));
  }, []);

  const loadExams = useCallback((f: Filters, isSuperAdmin: boolean) => {
    if ((isSuperAdmin && !f.schoolId) || !f.classId) {
      return;
    }
    const params = new URLSearchParams({ limit: '100' });
    if (isSuperAdmin && f.schoolId) params.set('schoolId', f.schoolId);
    if (f.classId) params.set('classId', f.classId);
    if (f.subjectId) params.set('subjectId', f.subjectId);
    if (f.termId) params.set('termId', f.termId);
    apiFetch<ExamsResponse>(`exams?${params.toString()}`)
      .then((data) => {
        setExams(data.items);
        setExamsError('');
      })
      .catch((e) => {
        setExams([]);
        setExamsError(
          e instanceof ApiError ? e.message : 'Failed to load exams',
        );
      })
      .finally(() => setExamsLoading(false));
  }, []);

  const loadQuestions = useCallback((examId: string) => {
    apiFetch<ExamQuestionsResponse>(`questions/exams/${examId}`)
      .then((data) => {
        setQuestions(data.questions);
        setTotalMarks(data.totalMarks);
        if (data.exam) setExamContext(data.exam);
        setQuestionsError('');
      })
      .catch((e) => {
        setQuestions([]);
        setTotalMarks(0);
        setExamContext(null);
        setQuestionsError(
          e instanceof ApiError ? e.message : 'Failed to load questions',
        );
      })
      .finally(() => setQuestionsLoading(false));
  }, []);

  useEffect(() => {
    if (isSuper) void loadSchools();
    void loadSessions(filters.schoolId);
    void loadClasses(filters.schoolId);
    void loadSubjects(filters.schoolId, filters.classId);
    void loadExams(filters, isSuper);
  }, [
    isSuper,
    loadSchools,
    loadSessions,
    loadClasses,
    loadSubjects,
    loadExams,
    filters,
  ]);

  function applyFilter(key: keyof Filters, value: string) {
    const next: Filters = { ...filters, [key]: value };
    if (key === 'schoolId') {
      next.sessionId = '';
      next.termId = '';
      next.subjectId = '';
      next.classId = '';
      setTerms([]);
    }
    if (key === 'sessionId') {
      next.termId = '';
      setTerms([]);
      if (value) loadTerms(value);
    }
    setSelectedExam(null);
    setExamContext(null);
    setQuestions([]);
    setTotalMarks(0);
    if ((isSuper && !next.schoolId) || !next.classId) {
      setExams([]);
      setExamsLoading(false);
    } else {
      setExamsLoading(true);
    }
    setFilters(next);
  }

  function selectExam(exam: ExamItem) {
    setSelectedExam(exam);
    setExamContext(null);
    setQuestions([]);
    setTotalMarks(0);
    setQuestionsLoading(true);
    loadQuestions(exam.id);
  }

  function backToExams() {
    setSelectedExam(null);
    setExamContext(null);
    setQuestions([]);
    setTotalMarks(0);
    setEditQuestion(null);
  }

  function refreshQuestions() {
    if (selectedExam) loadQuestions(selectedExam.id);
  }

  async function moveQuestion(index: number, direction: 'UP' | 'DOWN') {
    if (!selectedExam) return;
    const newQuestions = [...questions];
    const targetIndex = direction === 'UP' ? index - 1 : index + 1;
    if (targetIndex < 0 || targetIndex >= newQuestions.length) return;
    const temp = newQuestions[index];
    newQuestions[index] = newQuestions[targetIndex];
    newQuestions[targetIndex] = temp;
    setQuestions(newQuestions);

    try {
      setActionBusy(true);
      await apiFetch(`questions/exams/${selectedExam.id}/reorder`, {
        method: 'PATCH',
        body: JSON.stringify({ questionIds: newQuestions.map((q) => q.id) }),
      });
      notify('Question order updated');
    } catch (e) {
      notify(e instanceof ApiError ? e.message : 'Reorder failed', 'error');
      refreshQuestions();
    } finally {
      setActionBusy(false);
    }
  }

  async function duplicateQuestion(q: ExamQuestion) {
    if (!selectedExam) return;
    try {
      setActionBusy(true);
      await apiFetch(`questions/exams/${selectedExam.id}`, {
        method: 'POST',
        body: JSON.stringify({
          questionText: `${q.questionText} (Copy)`,
          optionA: q.optionA,
          optionB: q.optionB,
          optionC: q.optionC,
          optionD: q.optionD,
          correctAnswer: q.correctAnswer,
          difficultyLevel: q.difficultyLevel,
          marks: q.marks,
          timeLimitSeconds: q.timeLimitSeconds ?? undefined,
          explanation: q.explanation ?? undefined,
        }),
      });
      notify('Question duplicated inside exam');
      refreshQuestions();
    } catch (e) {
      notify(e instanceof ApiError ? e.message : 'Duplicate failed', 'error');
    } finally {
      setActionBusy(false);
    }
  }

  const isDraft = selectedExam?.status === 'DRAFT';

  const importSources = selectedExam
    ? exams.filter(
        (exam) =>
          exam.id !== selectedExam.id &&
          (selectedExam.class?.id
            ? exam.class?.id === selectedExam.class?.id
            : true),
      )
    : [];

  function handleDeleted() {
    setConfirmDelete(null);
    setActionBusy(true);
    const id = confirmDelete!.id;
    apiFetch(`questions/${id}`, { method: 'DELETE' })
      .then(() => notify('Question deleted'))
      .catch((e) => {
        notify(e instanceof ApiError ? e.message : 'Failed to delete question', 'error');
      })
      .finally(() => {
        setActionBusy(false);
        refreshQuestions();
      });
  }

  return (
    <div className="space-y-6">
      {/* Executive Hero Banner */}
      <div className="relative overflow-hidden rounded-3xl bg-gradient-to-r from-zinc-900 via-indigo-950 to-slate-900 p-6 sm:p-8 text-white shadow-xl dark:from-zinc-950 dark:via-indigo-950 dark:to-zinc-900">
        <div className="absolute -right-10 -top-10 h-64 w-64 rounded-full bg-indigo-500/10 blur-3xl" />
        <div className="relative z-10 flex flex-col justify-between gap-6 md:flex-row md:items-center">
          <div className="space-y-2 max-w-2xl">
            <div className="inline-flex items-center gap-2 rounded-full bg-white/10 px-3 py-1 text-xs font-bold text-indigo-200 backdrop-blur-md border border-white/15">
              <span className="h-2 w-2 rounded-full bg-emerald-400 animate-pulse" />
              ASSESSMENT QUESTION BANK ENGINE
            </div>
            <h1 className="text-3xl font-black tracking-tight text-white sm:text-4xl">
              Question Bank &amp; Item Authoring
            </h1>
            <p className="text-sm font-medium text-slate-300 leading-relaxed">
              Author questions, assign marks, set per-question parameters, and manage exam item pools.
            </p>
          </div>

          {canCreate && (
            <div className="flex flex-wrap items-center gap-3">
              <button
                onClick={handleTopNewQuestionClick}
                className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-indigo-500 via-purple-600 to-pink-600 hover:from-indigo-600 hover:to-pink-700 text-white px-5 py-2.5 text-xs font-black shadow-lg shadow-indigo-500/30 transition-all hover:scale-[1.02] active:scale-[0.98]"
              >
                + New Question
              </button>
              <button
                onClick={() => setCreateExamOpen(true)}
                className="inline-flex items-center gap-2 rounded-xl bg-white/10 hover:bg-white/20 text-white backdrop-blur-md border border-white/20 px-4 py-2.5 text-xs font-extrabold transition-all hover:scale-[1.02] active:scale-[0.98] shadow-sm"
              >
                + Create Exam
              </button>
            </div>
          )}
        </div>
      </div>

      {examsError && <ErrorBanner message={examsError} />}

      <Card
        title="Filters"
        description="Pick a session, term, subject, and class to narrow the exam list."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            {isSuper && (
              <Select
                aria-label="School"
                value={filters.schoolId}
                onChange={(e) => applyFilter('schoolId', e.target.value)}
                className="w-44"
              >
                <option value="">All schools</option>
                {schools.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </Select>
            )}
            <Select
              aria-label="Session"
              value={filters.sessionId}
              onChange={(e) => applyFilter('sessionId', e.target.value)}
              className="w-40"
            >
              <option value="">All sessions</option>
              {sessions.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </Select>
            <Select
              aria-label="Term"
              value={filters.termId}
              onChange={(e) => applyFilter('termId', e.target.value)}
              className="w-36"
              disabled={!filters.sessionId}
            >
              <option value="">
                {filters.sessionId ? 'All terms' : 'Select session first'}
              </option>
              {terms.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name}
                </option>
              ))}
            </Select>
            <Select
              aria-label="Subject"
              value={filters.subjectId}
              onChange={(e) => applyFilter('subjectId', e.target.value)}
              className="w-40"
            >
              <option value="">All subjects</option>
              {subjects.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </Select>
            <Select
              aria-label="Class"
              value={filters.classId}
              onChange={(e) => applyFilter('classId', e.target.value)}
              className="w-36"
            >
              <option value="">All classes</option>
              {classes.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </Select>
          </div>
        }
      >
        <p className="text-xs text-zinc-500">
          Choose an exam below to manage its questions.
        </p>
      </Card>

      <div className="mb-4 rounded-xl border border-blue-200 bg-blue-50/60 p-4 text-sm text-blue-950 shadow-xs">
        <div className="flex items-center gap-2 font-semibold text-blue-900">
          <span>💡</span> How Question Management Works in TCFA
        </div>
        <p className="mt-1 text-xs text-blue-800 leading-relaxed">
          Questions in TCFA are context-aware and belong directly to an <strong>Exam</strong> (under School → Class → Subject → Exam).
          To add or bulk upload questions, choose an exam from the list below and click <strong>+ New Question</strong> or <strong>Bulk Upload</strong>.
          Note: Questions can only be created or modified on exams in <strong>DRAFT</strong> status.
        </p>
      </div>

      <div className="mt-4">
        <Card title="Exams List" description="Select an exam below to add, edit, reorder, or bulk upload questions.">
          {isSuper && !filters.schoolId ? (
            <EmptyState
              title="School Selection Required"
              description="Please select a School and Class from the filter above to view and manage questions."
            />
          ) : !filters.classId ? (
            <EmptyState
              title="Class Selection Required"
              description="Please select a Class from the filter above to view exams and manage questions for that class."
            />
          ) : examsLoading ? (
            <LoadingRow label="Loading exams…" />
          ) : exams.length === 0 ? (
            <div className="py-8 text-center">
              <p className="text-base font-bold text-zinc-900 dark:text-white">No exams found for questions</p>
              <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400 max-w-md mx-auto">
                Questions in TCFA are organized under an Exam container (School → Class → Subject → Exam). Create an exam for your class & subject to start creating and uploading questions immediately.
              </p>
              {canCreate && (
                <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
                  <Button onClick={() => setCreateExamOpen(true)}>
                    + Create Exam & Add Questions
                  </Button>
                </div>
              )}
            </div>
          ) : (
            <ul className="divide-y divide-zinc-100 rounded-2xl border border-zinc-200 dark:divide-zinc-800 dark:border-zinc-800">
              {exams.map((exam) => {
                const selected = selectedExam?.id === exam.id;
                const isDraftExam = exam.status === 'DRAFT';
                const meta = [
                  exam.subject?.name,
                  exam.class?.name,
                  exam.term?.name,
                  exam.session?.name,
                ].filter((value): value is string => Boolean(value));
                return (
                  <li key={exam.id} className="p-4 hover:bg-zinc-50/80 transition-colors dark:hover:bg-zinc-800/50">
                    <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                      <div className="min-w-0 flex-1 cursor-pointer" onClick={() => selectExam(exam)}>
                        <div className="flex items-center gap-2">
                          <p className="truncate text-base font-bold text-zinc-900 transition-colors hover:text-indigo-600 dark:text-white dark:hover:text-indigo-400">
                            {exam.title}
                          </p>
                          <Badge color={EXAM_STATUS_COLORS[exam.status] ?? 'gray'}>
                            {exam.status}
                          </Badge>
                        </div>
                        <p className="mt-1 text-xs font-semibold text-zinc-500 dark:text-zinc-400">
                          {meta.length > 0 ? meta.join(' · ') : '—'}
                        </p>
                      </div>
                      <div className="flex flex-wrap items-center gap-2 pt-2 sm:pt-0">
                        {canCreate && isDraftExam && (
                          <>
                            <Button
                              size="sm"
                              variant="secondary"
                              onClick={() => {
                                selectExam(exam);
                                setCreateOpen(true);
                              }}
                            >
                              + New Question
                            </Button>
                            <Button
                              size="sm"
                              variant="secondary"
                              onClick={() => {
                                selectExam(exam);
                                setBulkOpen(true);
                              }}
                            >
                              Bulk Upload
                            </Button>
                            <Button
                              size="sm"
                              variant="secondary"
                              onClick={() => {
                                selectExam(exam);
                                setImportOpen(true);
                              }}
                            >
                              Import / Copy
                            </Button>
                          </>
                        )}
                        <Button
                          size="sm"
                          variant={selected ? 'primary' : 'secondary'}
                          onClick={() => selectExam(exam)}
                        >
                          {selected ? 'Managing ↓' : 'Open Exam →'}
                        </Button>
                      </div>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </Card>
      </div>

      {selectedExam && (
        <div className="mt-4">
          <button
            type="button"
            onClick={backToExams}
            className="mb-3 text-sm font-bold text-zinc-500 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-white"
          >
            ← Choose another exam
          </button>

          <div className="mb-4 rounded-2xl border border-indigo-200 bg-indigo-50/70 p-4 text-xs text-indigo-950 shadow-xs dark:border-indigo-900/50 dark:bg-indigo-950/40 dark:text-indigo-200">
            <div className="flex items-center justify-between">
              <span className="font-bold uppercase tracking-wider text-indigo-700 dark:text-indigo-300">Exam Ownership Context & Hierarchy</span>
              <Badge color={EXAM_STATUS_COLORS[selectedExam.status] ?? 'gray'}>
                {selectedExam.status}
              </Badge>
            </div>
            <div className="mt-2 grid grid-cols-2 gap-3 sm:grid-cols-4">
              <div>School: <strong className="text-indigo-900 dark:text-white">{examContext?.school?.name ?? 'Derived'}</strong></div>
              <div>Class / Arm: <strong className="text-indigo-900 dark:text-white">{examContext?.class?.name ?? selectedExam.class?.name ?? 'Derived'} {examContext?.arm?.name ? `(${examContext.arm.name})` : ''}</strong></div>
              <div>Subject: <strong className="text-indigo-900 dark:text-white">{examContext?.subject?.name ?? selectedExam.subject?.name ?? 'Derived'}</strong></div>
              <div>Session / Term: <strong className="text-indigo-900 dark:text-white">{examContext?.session?.name ?? selectedExam.session?.name ?? 'Derived'} - {examContext?.term?.name ?? selectedExam.term?.name ?? 'Derived'}</strong></div>
            </div>
          </div>

          <div className="mb-4">
            <ExamTimingPreview
              durationMinutes={30}
              questionCount={questions.length}
            />
          </div>

          <Card
            title={selectedExam.title}
            description={`${questions.length} question${
              questions.length === 1 ? '' : 's'
            } · Total marks: ${totalMarks}`}
            actions={
              canCreate ? (
                <div className="flex flex-wrap items-center gap-2">
                  {!isDraft && (
                    <span className="text-xs font-medium text-amber-600">
                      Only DRAFT exams can be edited.
                    </span>
                  )}
                  <Button
                    size="sm"
                    variant="secondary"
                    disabled={!isDraft}
                    onClick={() => setBulkOpen(true)}
                  >
                    Bulk add
                  </Button>
                  <Button
                    size="sm"
                    variant="secondary"
                    disabled={!isDraft}
                    onClick={() => setImportOpen(true)}
                  >
                    Import / Copy
                  </Button>
                  <Button
                    size="sm"
                    disabled={!isDraft}
                    onClick={() => setCreateOpen(true)}
                  >
                    New question
                  </Button>
                </div>
              ) : undefined
            }
          >
            {questionsLoading ? (
              <LoadingRow label="Loading questions…" />
            ) : questionsError ? (
              <ErrorBanner message={questionsError} />
            ) : questions.length === 0 ? (
              <EmptyState
                title="No questions yet"
                description="Add a question to this exam to get started."
              />
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full border-collapse text-left text-sm">
                  <thead>
                    <tr className="border-b border-zinc-100 text-xs uppercase tracking-wide text-zinc-400">
                      <th className="px-3 py-2 font-medium">#</th>
                      <th className="px-3 py-2 font-medium">Question Text & Options</th>
                      <th className="px-3 py-2 font-medium">Answer</th>
                      <th className="px-3 py-2 font-medium">Difficulty</th>
                      <th className="px-3 py-2 font-medium">Marks</th>
                      <th className="px-3 py-2 font-medium">Time</th>
                      <th className="px-3 py-2 font-medium text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800">
                    {questions.map((q, idx) => {
                      const isEssay = q.questionType === 'ESSAY';
                      return (
                      <tr key={q.id}>
                        <td className="px-3 py-3 text-xs font-bold text-zinc-600 dark:text-slate-400">{idx + 1}</td>
                        <td className="px-3 py-3">
                          <div className="flex items-center gap-2 mb-1">
                            <span className={`inline-flex items-center px-2 py-0.5 rounded text-[10px] font-black uppercase tracking-wider ${
                              isEssay
                                ? 'bg-purple-100 text-purple-800 dark:bg-purple-950/60 dark:text-purple-300 border border-purple-300 dark:border-purple-800'
                                : 'bg-blue-100 text-blue-800 dark:bg-blue-950/60 dark:text-blue-300 border border-blue-300 dark:border-blue-800'
                            }`}>
                              {isEssay ? '✍️ Essay / Open' : '🔘 Objective (MCQ)'}
                            </span>
                          </div>
                          <p className="font-bold text-zinc-950 dark:text-slate-100">
                            {q.questionText}
                          </p>
                          {isEssay ? (
                            <div className="mt-1.5 space-y-1 text-xs text-zinc-600 dark:text-slate-400">
                              {q.expectedAnswer && (
                                <p><strong className="text-zinc-700 dark:text-slate-300">Expected Reference:</strong> {q.expectedAnswer}</p>
                              )}
                              {q.markingGuidance && (
                                <p><strong className="text-zinc-700 dark:text-slate-300">Grading Guidance:</strong> {q.markingGuidance}</p>
                              )}
                            </div>
                          ) : (
                            <ul className="mt-1.5 grid grid-cols-1 gap-1 text-xs font-semibold text-zinc-700 dark:text-slate-300 sm:grid-cols-2">
                              <li className={q.correctAnswer === 'A' ? 'font-black text-emerald-700 dark:text-emerald-300' : ''}>A. {q.optionA}</li>
                              <li className={q.correctAnswer === 'B' ? 'font-black text-emerald-700 dark:text-emerald-300' : ''}>B. {q.optionB}</li>
                              <li className={q.correctAnswer === 'C' ? 'font-black text-emerald-700 dark:text-emerald-300' : ''}>C. {q.optionC}</li>
                              <li className={q.correctAnswer === 'D' ? 'font-black text-emerald-700 dark:text-emerald-300' : ''}>D. {q.optionD}</li>
                            </ul>
                          )}
                        </td>
                        <td className="px-3 py-3">
                          {isEssay ? (
                            <span className="inline-flex items-center gap-1 rounded-md bg-purple-50 px-2 py-1 text-xs font-bold text-purple-700 dark:bg-purple-950/50 dark:text-purple-300 border border-purple-200 dark:border-purple-800">
                              AI + Teacher
                            </span>
                          ) : (
                            <Badge color={ANSWER_COLORS[q.correctAnswer] ?? 'gray'}>
                              {q.correctAnswer}
                            </Badge>
                          )}
                        </td>
                        <td className="px-3 py-3">
                          <Badge
                            color={
                              DIFFICULTY_COLORS[q.difficultyLevel] ?? 'gray'
                            }
                          >
                            {q.difficultyLevel}
                          </Badge>
                        </td>
                        <td className="px-3 py-3 text-zinc-700 font-semibold">{q.marks}</td>
                        <td className="px-3 py-3 text-zinc-700">
                          {q.timeLimitSeconds != null
                            ? `${q.timeLimitSeconds}s`
                            : '—'}
                        </td>
                        <td className="px-3 py-3 text-right">
                          {canCreate && isDraft ? (
                            <div className="flex items-center justify-end gap-1.5">
                              <Button
                                size="sm"
                                variant="secondary"
                                disabled={idx === 0 || actionBusy}
                                onClick={() => void moveQuestion(idx, 'UP')}
                                title="Move Up"
                              >
                                ↑
                              </Button>
                              <Button
                                size="sm"
                                variant="secondary"
                                disabled={idx === questions.length - 1 || actionBusy}
                                onClick={() => void moveQuestion(idx, 'DOWN')}
                                title="Move Down"
                              >
                                ↓
                              </Button>
                              <Button
                                size="sm"
                                variant="secondary"
                                disabled={actionBusy}
                                onClick={() => void duplicateQuestion(q)}
                                title="Duplicate Question"
                              >
                                Copy
                              </Button>
                              <Button
                                size="sm"
                                variant="secondary"
                                onClick={() => setEditQuestion(q)}
                              >
                                Edit
                              </Button>
                              <Button
                                size="sm"
                                variant="ghost"
                                onClick={() => setConfirmDelete(q)}
                              >
                                Delete
                              </Button>
                            </div>
                          ) : (
                            <span className="text-xs text-zinc-400">
                              Read only
                            </span>
                          )}
                        </td>
                      </tr>
                    );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </Card>
        </div>
      )}

      {createOpen && selectedExam && (
        <QuestionEditorModal
          examId={selectedExam.id}
          onClose={() => setCreateOpen(false)}
          onSaved={() => {
            setCreateOpen(false);
            refreshQuestions();
            notify('Question created');
          }}
        />
      )}

      {editQuestion && selectedExam && (
        <QuestionEditorModal
          examId={selectedExam.id}
          question={editQuestion}
          onClose={() => setEditQuestion(null)}
          onSaved={() => {
            setEditQuestion(null);
            refreshQuestions();
            notify('Question updated');
          }}
        />
      )}

      {bulkOpen && selectedExam && (
        <BulkUploadQuestionsModal
          examId={selectedExam.id}
          examTitle={selectedExam.title}
          onClose={() => setBulkOpen(false)}
          onImported={() => {
            setBulkOpen(false);
            refreshQuestions();
            notify('Questions uploaded');
          }}
        />
      )}

      {importOpen && selectedExam && (
        <ImportModal
          targetExam={selectedExam}
          sourceExams={importSources}
          onClose={() => setImportOpen(false)}
          onImported={() => {
            setImportOpen(false);
            refreshQuestions();
            notify('Questions imported');
          }}
        />
      )}

      <ConfirmDialog
        open={confirmDelete !== null}
        title="Delete question"
        message="Permanently delete this question from the exam? This cannot be undone."
        confirmLabel="Delete question"
        danger
        loading={actionBusy}
        onConfirm={handleDeleted}
        onCancel={() => setConfirmDelete(null)}
      />

      {createExamOpen && (
        <QuickCreateExamModal
          roleCode={roleCode}
          schoolId={filters.schoolId}
          classes={classes}
          subjects={subjects}
          sessions={sessions}
          onClose={() => setCreateExamOpen(false)}
          onCreated={(newExam) => {
            setCreateExamOpen(false);
            loadExams(filters, isSuper);
            selectExam(newExam);
            setCreateOpen(true);
            notify('Exam container created! Now add your questions.');
          }}
        />
      )}
    </div>
  );
}

/* --------------------------------------------------------- question editor */

function QuestionEditorModal({
  examId,
  question,
  onClose,
  onSaved,
}: {
  examId: string;
  question?: ExamQuestion;
  onClose: () => void;
  onSaved: () => void;
}) {
  const isEdit = question != null;
  const [form, setForm] = useState<QuestionFormState>(() =>
    isEdit ? formFromQuestion(question) : emptyForm(),
  );
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const isEssay = form.questionType === 'ESSAY';
  const time = form.timeLimitSeconds.trim();
  const timeValid =
    time === '' || (Number.isInteger(Number(time)) && Number(time) >= 3);
  const canSubmit =
    form.questionText.trim() !== '' &&
    (isEssay ||
      (form.optionA.trim() !== '' &&
        form.optionB.trim() !== '' &&
        form.optionC.trim() !== '' &&
        form.optionD.trim() !== '')) &&
    Number(form.marks) >= 0 &&
    timeValid &&
    !submitting;

  async function submit() {
    setSubmitting(true);
    setError('');
    try {
      const payload = buildQuestionPayload(form);
      if (isEdit) {
        await apiFetch(`questions/${question.id}`, {
          method: 'PATCH',
          body: JSON.stringify(payload),
        });
      } else {
        await apiFetch(`questions/exams/${examId}`, {
          method: 'POST',
          body: JSON.stringify(payload),
        });
      }
      onSaved();
    } catch (e) {
      setError(
        e instanceof ApiError
          ? e.message
          : isEdit
            ? 'Failed to update question'
            : 'Failed to create question',
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Modal
      open
      title={isEdit ? 'Edit question' : 'New question'}
      onClose={onClose}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={() => void submit()} disabled={!canSubmit} loading={submitting}>
            {isEdit ? 'Save changes' : 'Save question'}
          </Button>
        </>
      }
    >
      <div className="max-h-[70vh] space-y-4 overflow-y-auto pr-1">
        {error && <ErrorBanner message={error} />}

        {/* Question Type Toggle */}
        <div>
          <label className="mb-1 block text-xs font-bold uppercase tracking-wider text-zinc-600 dark:text-slate-400">
            Question Format
          </label>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => setForm({ ...form, questionType: 'OBJECTIVE' })}
              className={`flex items-center justify-center gap-2 rounded-xl border p-2.5 text-xs font-bold transition-all ${
                !isEssay
                  ? 'border-indigo-600 bg-indigo-50 text-indigo-900 shadow-xs dark:border-indigo-500 dark:bg-indigo-950/60 dark:text-indigo-200'
                  : 'border-zinc-200 bg-white text-zinc-700 hover:bg-zinc-50 dark:border-zinc-700 dark:bg-zinc-800 dark:text-slate-300'
              }`}
            >
              <span>🔘 Objective (Multiple Choice)</span>
            </button>
            <button
              type="button"
              onClick={() => setForm({ ...form, questionType: 'ESSAY' })}
              className={`flex items-center justify-center gap-2 rounded-xl border p-2.5 text-xs font-bold transition-all ${
                isEssay
                  ? 'border-purple-600 bg-purple-50 text-purple-900 shadow-xs dark:border-purple-500 dark:bg-purple-950/60 dark:text-purple-200'
                  : 'border-zinc-200 bg-white text-zinc-700 hover:bg-zinc-50 dark:border-zinc-700 dark:bg-zinc-800 dark:text-slate-300'
              }`}
            >
              <span>✍️ Essay (Written Response)</span>
            </button>
          </div>
        </div>

        <Textarea
          label={isEssay ? 'Essay Prompt / Question Instructions' : 'Question Prompt'}
          value={form.questionText}
          onChange={(e) => setForm({ ...form, questionText: e.target.value })}
          placeholder={isEssay ? 'e.g. Discuss the socio-economic impacts of climate change in West Africa…' : 'Type the question…'}
        />

        {/* Objective Options */}
        {!isEssay ? (
          <div>
            <p className="mb-1 text-sm font-bold text-zinc-700 dark:text-slate-300">Options</p>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              <Input
                label="Option A"
                value={form.optionA}
                onChange={(e) => setForm({ ...form, optionA: e.target.value })}
              />
              <Input
                label="Option B"
                value={form.optionB}
                onChange={(e) => setForm({ ...form, optionB: e.target.value })}
              />
              <Input
                label="Option C"
                value={form.optionC}
                onChange={(e) => setForm({ ...form, optionC: e.target.value })}
              />
              <Input
                label="Option D"
                value={form.optionD}
                onChange={(e) => setForm({ ...form, optionD: e.target.value })}
              />
            </div>
          </div>
        ) : (
          /* Essay Guidance & Reference Response */
          <div className="space-y-3 rounded-2xl border border-purple-200 bg-purple-50/50 p-4 dark:border-purple-900/60 dark:bg-purple-950/30">
            <div className="flex items-center gap-2">
              <span className="text-sm font-bold text-purple-900 dark:text-purple-300">
                📝 Essay Evaluation Guidance (For AI & Grader Reference)
              </span>
            </div>
            <Textarea
              label="Expected Reference Answer / Model Points (Optional)"
              value={form.expectedAnswer}
              onChange={(e) => setForm({ ...form, expectedAnswer: e.target.value })}
              placeholder="Key facts, concepts, arguments, or model points that a high-scoring response should cover…"
            />
            <Textarea
              label="Marking Guidance & Scoring Rubric Notes (Optional)"
              value={form.markingGuidance}
              onChange={(e) => setForm({ ...form, markingGuidance: e.target.value })}
              placeholder="e.g. 5 marks for introduction and definition, 10 marks for 3 detailed points, 5 marks for conclusion and clarity."
            />
          </div>
        )}

        <div className="grid grid-cols-2 gap-3">
          {!isEssay ? (
            <Select
              label="Correct answer"
              value={form.correctAnswer}
              onChange={(e) =>
                setForm({ ...form, correctAnswer: e.target.value as AnswerKey })
              }
            >
              {ANSWER_KEYS.map((key) => (
                <option key={key} value={key}>
                  {key}
                </option>
              ))}
            </Select>
          ) : (
            <div>
              <label className="mb-1 block text-xs font-bold text-zinc-700 dark:text-slate-300">
                Grading Mode
              </label>
              <div className="rounded-lg border border-purple-200 bg-white px-3 py-2 text-xs font-semibold text-purple-900 dark:border-purple-800 dark:bg-zinc-800 dark:text-purple-200">
                AI Suggested + Teacher Review
              </div>
            </div>
          )}
          <Select
            label="Difficulty"
            value={form.difficultyLevel}
            onChange={(e) =>
              setForm({
                ...form,
                difficultyLevel: e.target.value as DifficultyLevel,
              })
            }
          >
            {DIFFICULTY_LEVELS.map((level) => (
              <option key={level} value={level}>
                {level.replace('_', ' ')}
              </option>
            ))}
          </Select>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <Input
            label="Marks"
            type="number"
            min={0}
            value={form.marks}
            onChange={(e) => setForm({ ...form, marks: e.target.value })}
          />
          <Input
            label="Time limit (seconds, optional)"
            type="number"
            min={3}
            value={form.timeLimitSeconds}
            onChange={(e) =>
              setForm({ ...form, timeLimitSeconds: e.target.value })
            }
          />
        </div>

        <Textarea
          label="Explanation / Teacher Comments (optional)"
          value={form.explanation}
          onChange={(e) => setForm({ ...form, explanation: e.target.value })}
        />
      </div>
    </Modal>
  );
}

/* --------------------------------------------------------------- bulk add */

/* ----------------------------------------------------------------- import */

function ImportModal({
  targetExam,
  sourceExams,
  onClose,
  onImported,
}: {
  targetExam: ExamItem;
  sourceExams: ExamItem[];
  onClose: () => void;
  onImported: () => void;
}) {
  const [sourceExamId, setSourceExamId] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  async function submit() {
    if (!sourceExamId) return;
    setSubmitting(true);
    setError('');
    try {
      await apiFetch('questions/import', {
        method: 'POST',
        body: JSON.stringify({
          sourceExamId,
          targetExamId: targetExam.id,
        }),
      });
      onImported();
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Import failed');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Modal
      open
      title="Import questions"
      onClose={onClose}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button
            onClick={() => void submit()}
            disabled={!sourceExamId}
            loading={submitting}
          >
            Import all questions
          </Button>
        </>
      }
    >
      <div className="space-y-3">
        {error && <ErrorBanner message={error} />}
        <p className="text-sm text-zinc-600">
          Copy all questions from another exam of the same class into{' '}
          <span className="font-medium text-zinc-900">{targetExam.title}</span>.
        </p>
        <Select
          label="Source exam"
          value={sourceExamId}
          onChange={(e) => setSourceExamId(e.target.value)}
        >
          <option value="">Select source exam</option>
          {sourceExams.map((exam) => (
            <option key={exam.id} value={exam.id}>
              {exam.title} ({exam.status})
            </option>
          ))}
        </Select>
        {sourceExams.length === 0 && (
          <p className="text-xs text-zinc-500">
            No other exams found for this class. Adjust the exam filters so the
            source exam appears in the list.
          </p>
        )}
      </div>
    </Modal>
  );
}

/* -------------------------------------------------------- quick create exam */

function QuickCreateExamModal({
  roleCode,
  schoolId,
  classes,
  subjects,
  sessions,
  onClose,
  onCreated,
}: {
  roleCode: string;
  schoolId?: string;
  classes: SelectOption[];
  subjects: SelectOption[];
  sessions: (SelectOption & { isCurrent?: boolean })[];
  onClose: () => void;
  onCreated: (newExam: ExamItem) => void;
}) {
  const isTeacherRole = roleCode === 'TEACHER';
  const preselectSubjectId =
    isTeacherRole && subjects.length === 1 ? subjects[0].id : '';
  const preselectClassId =
    isTeacherRole && classes.length === 1 ? classes[0].id : '';
  const activeSession = sessions.find((s) => s.isCurrent) ?? sessions[0];
  const preselectSessionId = activeSession?.id ?? '';

  const [form, setForm] = useState({
    title: '',
    classId: preselectClassId,
    subjectId: preselectSubjectId,
    sessionId: preselectSessionId,
    termId: '',
  });

  const [terms, setTerms] = useState<SelectOption[]>([]);
  const [termsLoading, setTermsLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!form.sessionId) return;
    let isMounted = true;
    apiFetch<SelectOption[]>(`academics/sessions/${form.sessionId}/terms`)
      .then((data) => {
        if (!isMounted) return;
        setTerms(data);
        if (data.length > 0 && !form.termId) {
          const activeTerm =
            (data as (SelectOption & { isCurrent?: boolean })[]).find(
              (t) => t.isCurrent,
            ) ?? data[0];
          setForm((prev) => (prev.termId ? prev : { ...prev, termId: activeTerm.id }));
        }
      })
      .catch(() => {
        if (isMounted) setTerms([]);
      })
      .finally(() => {
        if (isMounted) setTermsLoading(false);
      });
    return () => {
      isMounted = false;
    };
  }, [form.sessionId, form.termId]);

  const canSubmit =
    form.title.trim() !== '' &&
    form.classId !== '' &&
    form.subjectId !== '' &&
    form.termId !== '' &&
    !submitting;

  async function submit() {
    setSubmitting(true);
    setError('');
    try {
      const created = await apiFetch<ExamItem>('exams', {
        method: 'POST',
        body: JSON.stringify({
          title: form.title.trim(),
          schoolId: schoolId || undefined,
          classId: form.classId,
          subjectId: form.subjectId,
          sessionId: form.sessionId || undefined,
          termId: form.termId || undefined,
          perQuestionTimeSeconds: 60,
        }),
      });
      onCreated(created);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Failed to create exam');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Modal
      open
      title="Create Exam Container"
      onClose={onClose}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button
            onClick={() => void submit()}
            disabled={!canSubmit}
            loading={submitting}
          >
            Create & Add Questions
          </Button>
        </>
      }
    >
      <div className="space-y-3">
        {error && <ErrorBanner message={error} />}
        <p className="text-xs text-zinc-500">
          Questions in TCFA require an Exam container (School → Class → Subject → Exam). Create the exam container below to start adding questions immediately.
        </p>

        <Input
          label="Exam Title"
          value={form.title}
          onChange={(e) => setForm({ ...form, title: e.target.value })}
          placeholder="e.g. First Term Mathematics Exam"
        />

        <div className="grid grid-cols-2 gap-3">
          <Select
            label="Class"
            value={form.classId}
            onChange={(e) => {
              const newClassId = e.target.value;
              const validSub = subjects.find(
                (s) =>
                  s.id === form.subjectId &&
                  (s.classId === newClassId || s.class?.id === newClassId),
              );
              setForm({
                ...form,
                classId: newClassId,
                subjectId: validSub ? form.subjectId : '',
              });
            }}
          >
            <option value="">Select class</option>
            {classes.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </Select>

          <Select
            label="Subject"
            value={form.subjectId}
            onChange={(e) => setForm({ ...form, subjectId: e.target.value })}
            disabled={!form.classId && isTeacherRole}
          >
            <option value="">
              {!form.classId
                ? 'Select a class first'
                : 'Select subject'}
            </option>
            {(form.classId
              ? subjects.filter(
                  (s) => s.classId === form.classId || s.class?.id === form.classId,
                )
              : subjects
            ).map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </Select>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <Select
            label="Session"
            value={form.sessionId}
            onChange={(e) =>
              setForm({ ...form, sessionId: e.target.value, termId: '' })
            }
          >
            <option value="">Select session</option>
            {sessions.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </Select>

          <Select
            label="Term"
            value={form.termId}
            onChange={(e) => setForm({ ...form, termId: e.target.value })}
            disabled={!form.sessionId || termsLoading}
          >
            <option value="">
              {termsLoading ? 'Loading…' : 'Select term'}
            </option>
            {terms.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name}
              </option>
            ))}
          </Select>
        </div>
      </div>
    </Modal>
  );
}
