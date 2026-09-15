'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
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
  Pagination,
  ProgressBar,
  Select,
  Textarea,
  useToast,
} from '@/components/ui';
import { BulkUploadQuestionsModal } from '@/components/bulk-upload-modal';
import {
  formatSubjectName,
  formatClassName,
  formatTermName,
  formatSessionName,
  formatExamTitle,
  toTitleCase,
} from '@/lib/formatters';

interface ClassOption {
  id: string;
  name: string;
  arms: Array<{ id: string; name: string }>;
}

interface SubjectOption {
  id: string;
  name: string;
  code: string;
  classId?: string;
  class?: { id: string; name: string };
}

interface SessionOption {
  id: string;
  name: string;
}

interface TermOption {
  id: string;
  name: string;
}

interface SchoolOption {
  id: string;
  name: string;
  code: string;
}

interface ExamSummary {
  id: string;
  title: string;
  description?: string | null;
  status: string;
  perQuestionTimers?: boolean;
  perQuestionTimeSeconds?: number | null;
  defaultTimeLimitSeconds?: number | null;
  totalMarks?: number | string;
  totalDurationSeconds?: number;
  durationSeconds?: number;
  shuffleQuestions?: boolean;
  shuffleOptions?: boolean;
  startTime?: string | null;
  endTime?: string | null;
  createdAt: string;
  passMark?: number | string | null;
  correctScore?: number | string | null;
  wrongDeduction?: number | string | null;
  timeoutScore?: number | string | null;
  maxQuestions?: number | null;
  showResultImmediately?: boolean;
  accessPassword?: string | null;
  hasPassword?: boolean;
  speedBonusEnabled?: boolean;
  speedBonusTiers?: Array<{ secondsThreshold: number; bonusMarks: number }> | null;
  subjectId: string;
  class: { id: string; name: string };
  classArm?: { id: string; name: string } | null;
  subject: { id: string; name: string; code?: string };
  term: { id: string; name: string };
  session?: { id: string; name: string } | null;
  school?: { id: string; name: string } | null;
  createdBy?: { id: string; firstName: string; lastName: string };
  _count?: { examQuestions?: number; questions?: number; attempts?: number };
}

interface ExamQuestionRow {
  id: string;
  sequenceOrder?: number;
  timeLimitSeconds?: number | null;
  marks?: number | string | null;
  question?: {
    id: string;
    type?: string;
    text?: string;
    difficulty?: string;
    marks?: number;
    timeLimitSeconds?: number;
    explanation?: string | null;
    topic?: { id: string; name: string } | null;
    // structured options array (backend default)
    options?: Array<{
      id: string;
      text: string;
      isCorrect: boolean;
      displayOrder: number;
    }>;
    // legacy flat fields (fallback)
    optionA?: string;
    optionB?: string;
    optionC?: string;
    optionD?: string;
    correctAnswer?: string;
  };
  questionText?: string;
  difficultyLevel?: string;
  // legacy flat fields on the row itself (fallback)
  optionA?: string;
  optionB?: string;
  optionC?: string;
  optionD?: string;
  correctAnswer?: string;
}

interface ExamDetail extends ExamSummary {
  approvedById?: string | null;
  approvedAt?: string | null;
  questionIds?: string[];
  examQuestions?: ExamQuestionRow[];
  questions?: ExamQuestionRow[];
}

type AnswerKey = 'A' | 'B' | 'C' | 'D';

type DifficultyLevel = 'LOW' | 'MEDIUM' | 'HIGH' | 'EXCEPTIONAL';

interface ExamQuestion {
  id: string;
  questionText: string;
  optionA: string;
  optionB: string;
  optionC: string;
  optionD: string;
  correctAnswer: AnswerKey;
  difficultyLevel: DifficultyLevel;
  marks: number;
  timeLimitSeconds: number | null;
  explanation: string | null;
}

interface ExamQuestionsResponse {
  examId: string;
  totalMarks: number;
  questions: ExamQuestion[];
}

interface AttemptRow {
  id: string;
  status: string;
  startedAt: string | null;
  submittedAt: string | null;
  totalMarksObtained: number | string;
  totalSpeedBonus?: number | string;
  totalMarks: number | string;
  accuracyPercentage: number | string;
  totalTimeouts: number;
  student: { id: string; firstName: string; lastName: string; email?: string | null };
}

interface ExamsResponse {
  items: ExamSummary[];
  pagination: { page: number; limit: number; total: number; totalPages: number };
}

interface Filters {
  schoolId: string;
  sessionId: string;
  termId: string;
  status: string;
  subjectId: string;
  classId: string;
  search: string;
}

const STATUS_COLORS: Record<string, string> = {
  DRAFT: 'gray',
  PUBLISHED: 'green',
  LIVE: 'indigo',
  COMPLETED: 'purple',
  CANCELLED: 'red',
};

const FILTER_STATUSES = ['', 'DRAFT', 'PUBLISHED', 'LIVE', 'COMPLETED', 'CANCELLED'];

export function ExamsClient({ roleCode }: { roleCode: string }) {
  const isSuper = roleCode === 'SUPER_ADMIN';
  const isAdmin = isSuper || roleCode === 'SCHOOL_ADMIN';
  const canCreate = isSuper || roleCode === 'SCHOOL_ADMIN' || roleCode === 'TEACHER';
  const { notify } = useToast();

  const [schools, setSchools] = useState<SchoolOption[]>([]);
  const [subjects, setSubjects] = useState<SubjectOption[]>([]);
  const [classes, setClasses] = useState<ClassOption[]>([]);
  const [sessions, setSessions] = useState<SessionOption[]>([]);
  const [terms, setTerms] = useState<TermOption[]>([]);
  const [items, setItems] = useState<ExamSummary[]>([]);
  const [pagination, setPagination] = useState({
    page: 1,
    total: 0,
    totalPages: 1,
  });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [filters, setFilters] = useState<Filters>({
    schoolId: '',
    sessionId: '',
    termId: '',
    status: '',
    subjectId: '',
    classId: '',
    search: '',
  });
  const [createOpen, setCreateOpen] = useState(false);
  const [detail, setDetail] = useState<ExamDetail | null>(null);
  const [bulkExam, setBulkExam] = useState<{ id: string; title: string } | null>(null);
  const [deleteExamTarget, setDeleteExamTarget] = useState<ExamSummary | null>(null);
  const [deletingExam, setDeletingExam] = useState(false);
  const [actionBusyId, setActionBusyId] = useState<string | null>(null);

  const loadSubjects = useCallback((schoolId: string, classId?: string) => {
    const params = new URLSearchParams();
    if (schoolId) params.set('schoolId', schoolId);
    if (classId) params.set('classId', classId);
    apiFetch<SubjectOption[]>(`subjects${params.toString() ? `?${params.toString()}` : ''}`)
      .then((data) => setSubjects(data))
      .catch(() => {
        // non-fatal
      });
  }, []);

  const loadClasses = useCallback((schoolId: string) => {
    const qs = schoolId ? `?schoolId=${schoolId}` : '';
    apiFetch<ClassOption[]>(`classes${qs}`)
      .then((data) => setClasses(data))
      .catch(() => {
        // non-fatal
      });
  }, []);

  const loadSessions = useCallback((schoolId: string) => {
    const qs = schoolId ? `?schoolId=${schoolId}` : '';
    apiFetch<SessionOption[]>(`academics/sessions${qs}`)
      .then((data) => setSessions(data))
      .catch(() => {
        // non-fatal
      });
  }, []);

  const load = useCallback((page: number, f: Filters) => {
    if ((isSuper && !f.schoolId) || !f.classId) {
      return;
    }

    const params = new URLSearchParams({ page: String(page), limit: '10' });
    if (f.schoolId) params.set('schoolId', f.schoolId);
    if (f.sessionId) params.set('sessionId', f.sessionId);
    if (f.termId) params.set('termId', f.termId);
    if (f.status) params.set('status', f.status);
    if (f.subjectId) params.set('subjectId', f.subjectId);
    if (f.classId) params.set('classId', f.classId);
    if (f.search.trim()) params.set('search', f.search.trim());
    apiFetch<ExamsResponse>(`exams?${params.toString()}`)
      .then((data) => {
        setItems(data.items);
        setPagination({
          page: data.pagination.page,
          total: data.pagination.total,
          totalPages: data.pagination.totalPages,
        });
      })
      .catch((e) => {
        setError(e instanceof ApiError ? e.message : 'Failed to load exams');
      })
      .finally(() => setLoading(false));
  }, [isSuper]);

  useEffect(() => {
    void loadSubjects(filters.schoolId, filters.classId);
    void loadClasses(filters.schoolId);
    void loadSessions(filters.schoolId);
    if (isSuper) {
      apiFetch<{ items: SchoolOption[] }>('schools?limit=100')
        .then((data) => setSchools(data.items))
        .catch(() => {
          // non-fatal
        });
    }
    void load(1, filters);
  }, [load, loadSubjects, loadClasses, loadSessions, filters, isSuper]);

  function reload(page: number, f: Filters = filters) {
    if ((isSuper && !f.schoolId) || !f.classId) {
      setItems([]);
      setPagination({ page: 1, total: 0, totalPages: 1 });
      return;
    }
    setLoading(true);
    setError('');
    void load(page, f);
  }

  function loadTerms(sessionId: string) {
    if (!sessionId) {
      setTerms([]);
      return;
    }
    apiFetch<TermOption[]>(`academics/sessions/${sessionId}/terms`)
      .then((data) => setTerms(data))
      .catch(() => setTerms([]));
  }

  function applyFilter(key: keyof Filters, value: string) {
    const next = { ...filters, [key]: value };
    if (key === 'schoolId') {
      next.sessionId = '';
      next.termId = '';
      next.classId = '';
      next.subjectId = '';
      setTerms([]);
      void loadSubjects(value, '');
      void loadClasses(value);
      void loadSessions(value);
    }
    if (key === 'classId') {
      next.subjectId = '';
      void loadSubjects(next.schoolId, value);
    }
    if (key === 'sessionId') {
      next.termId = '';
      setTerms([]);
      void loadTerms(value);
    }
    setFilters(next);
    reload(1, next);
  }

  function refresh() {
    reload(pagination.page);
  }

  async function confirmDeleteExam(examId: string) {
    setDeletingExam(true);
    try {
      await apiFetch(`exams/${examId}`, { method: 'DELETE' });
      notify('Exam and all associated data deleted successfully');
      setDeleteExamTarget(null);
      setDetail(null);
      refresh();
    } catch (e) {
      notify(e instanceof ApiError ? e.message : 'Failed to delete exam', 'error');
    } finally {
      setDeletingExam(false);
    }
  }

  function openDetail(exam: ExamSummary) {
    apiFetch<ExamDetail>(`exams/${exam.id}`)
      .then((data) => setDetail(data))
      .catch((e) => {
        setError(e instanceof ApiError ? e.message : 'Failed to load exam');
      });
  }

  async function handleRowStatusAction(examId: string, action: 'start' | 'complete' | 'uncomplete') {
    setActionBusyId(examId);
    try {
      if (action === 'start') {
        await startExam(examId);
        notify('Exam is now live');
      } else if (action === 'complete') {
        await completeExam(examId);
        notify('Exam marked completed');
      } else if (action === 'uncomplete') {
        await uncompleteExam(examId);
        notify('Exam reopened / uncompleted successfully');
      }
      refresh();
    } catch (e) {
      notify(e instanceof ApiError ? e.message : 'Action failed', 'error');
    } finally {
      setActionBusyId(null);
    }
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
              EXAMINATION CONTROL ENGINE
            </div>
            <h1 className="text-3xl font-black tracking-tight text-white sm:text-4xl">
              Examination Management
            </h1>
            <p className="text-sm font-medium text-slate-300 leading-relaxed">
              Create, configure, publish, and monitor formal cognitive assessments per class, subject, and term.
            </p>
          </div>

          {canCreate && (
            <button
              onClick={() => setCreateOpen(true)}
              className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-indigo-500 via-purple-600 to-pink-600 hover:from-indigo-600 hover:to-pink-700 text-white px-5 py-2.5 text-xs font-black shadow-lg shadow-indigo-500/30 transition-all hover:scale-[1.02] active:scale-[0.98]"
            >
              <svg className="w-4 h-4 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M12 4v16m8-8H4" />
              </svg>
              New Exam
            </button>
          )}
        </div>
      </div>

      {error && <ErrorBanner message={error} />}

      <Card
        title="Examination Directory &amp; Scope"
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
                  {formatSessionName(s.name)}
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
                  {formatTermName(t.name)}
                </option>
              ))}
            </Select>
            <Select
              aria-label="Status"
              value={filters.status}
              onChange={(e) => applyFilter('status', e.target.value)}
              className="w-44"
            >
              <option value="">All statuses</option>
              {FILTER_STATUSES.slice(1).map((s) => (
                <option key={s} value={s}>
                  {toTitleCase(s.replace(/_/g, ' '))}
                </option>
              ))}
            </Select>
            <Select
              aria-label="Class"
              value={filters.classId}
              onChange={(e) => applyFilter('classId', e.target.value)}
              className="w-40"
            >
              <option value="">All classes</option>
              {classes.map((c) => (
                <option key={c.id} value={c.id}>
                  {formatClassName(c.name)}
                </option>
              ))}
            </Select>
            <Select
              aria-label="Subject"
              value={filters.subjectId}
              onChange={(e) => applyFilter('subjectId', e.target.value)}
              className="w-44"
              disabled={!filters.classId}
            >
              <option value="">
                {filters.classId ? 'All subjects in class' : 'Select class first'}
              </option>
              {subjects
                .filter(
                  (s) =>
                    !filters.classId ||
                    s.classId === filters.classId ||
                    s.class?.id === filters.classId,
                )
                .map((s) => (
                  <option key={s.id} value={s.id}>
                    {formatSubjectName(s.name)}
                  </option>
                ))}
            </Select>
            <Input
              aria-label="Search"
              placeholder="Search…"
              value={filters.search}
              onChange={(e) => applyFilter('search', e.target.value)}
              className="w-40"
            />
          </div>
        }
      >
        {loading ? (
          <LoadingRow />
        ) : isSuper && !filters.schoolId ? (
          <div className="py-8 text-center">
            <EmptyState
              title="Select a school to view examinations"
              description="Please choose a school and class from the filters above to load the examination directory."
            />
          </div>
        ) : !filters.classId ? (
          <div className="py-8 text-center">
            <EmptyState
              title="Select a class to view examinations"
              description="Please select a class from the dropdown above to view exams scheduled for that class."
            />
          </div>
        ) : items.length === 0 ? (
          <EmptyState
            title="No exams found"
            description="No examinations have been created for this class yet. Click 'New Exam' to create one."
          />
        ) : (
          <ul className="divide-y divide-zinc-100 dark:divide-zinc-800">
            {items.map((exam) => (
              <li key={exam.id} className="py-4 hover:bg-zinc-50/70 dark:hover:bg-zinc-800/40 px-3 rounded-2xl transition-colors">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-base font-bold text-zinc-900 transition-colors dark:text-white hover:text-indigo-600 dark:hover:text-indigo-400">
                      {formatExamTitle(exam.title)}
                    </p>
                    <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                      <Badge
                        color={STATUS_COLORS[exam.status] ?? 'gray'}
                      >
                        {toTitleCase(exam.status.replace(/_/g, ' '))}
                      </Badge>
                      {exam.subject?.name ? (
                        <Badge color="indigo">
                          {formatSubjectName(exam.subject.name)} {exam.subject.code ? `(${exam.subject.code})` : ''}
                        </Badge>
                      ) : null}
                      {exam.class?.name ? (
                        <span className="text-xs font-semibold text-zinc-700 dark:text-slate-300">
                          {formatClassName(exam.class.name)}
                          {exam.classArm?.name ? ` · ${toTitleCase(exam.classArm.name)}` : ''}
                        </span>
                      ) : null}
                      {exam.term?.name ? (
                        <span className="text-xs font-medium text-zinc-600 dark:text-slate-400">
                          · {formatTermName(exam.term.name)}
                        </span>
                      ) : null}
                      {exam.hasPassword ? (
                        <Badge color="amber">🔒 Protected</Badge>
                      ) : null}
                      {exam.speedBonusEnabled ? (
                        <Badge color="amber">⚡ Speed Bonus</Badge>
                      ) : null}
                    </div>
                    <p className="mt-1 text-xs font-semibold text-zinc-400 dark:text-zinc-500">
                      {Number(exam.totalMarks ?? 0)} marks ·{' '}
                      {exam.durationSeconds ?? exam.totalDurationSeconds ?? 0}s ·{' '}
                      {exam._count?.questions ?? exam._count?.examQuestions ?? 0}{' '}
                      question
                      {(exam._count?.questions ?? exam._count?.examQuestions ?? 0) === 1
                        ? ''
                        : 's'}{' '}
                      · {exam._count?.attempts ?? 0} attempt
                      {(exam._count?.attempts ?? 0) === 1 ? '' : 's'}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    {canCreate && (exam.status === 'PUBLISHED' || exam.status === 'LIVE') && (
                      <Button
                        variant="secondary"
                        size="sm"
                        loading={actionBusyId === exam.id}
                        onClick={() => handleRowStatusAction(exam.id, 'complete')}
                      >
                        ✅ Complete
                      </Button>
                    )}
                    {isAdmin && exam.status === 'COMPLETED' && (
                      <Button
                        variant="secondary"
                        size="sm"
                        loading={actionBusyId === exam.id}
                        onClick={() => handleRowStatusAction(exam.id, 'uncomplete')}
                      >
                        ↩️ Reopen
                      </Button>
                    )}
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => openDetail(exam)}
                    >
                      View / Manage
                    </Button>
                    {canCreate && (
                      <Button
                        variant="danger"
                        size="sm"
                        onClick={() => setDeleteExamTarget(exam)}
                      >
                        🗑️ Delete
                      </Button>
                    )}
                  </div>
                </div>
              </li>
            ))}
          </ul>
        )}
        <Pagination
          page={pagination.page}
          totalPages={pagination.totalPages}
          total={pagination.total}
          onPage={(p) => reload(p)}
        />
      </Card>

      {createOpen && (
        <CreateExamModal
          roleCode={roleCode}
          subjects={subjects}
          classes={classes}
          sessions={sessions}
          onClose={() => setCreateOpen(false)}
          onCreated={(newExam, openBulkUpload) => {
            setCreateOpen(false);
            refresh();
            notify('Exam created');
            if (openBulkUpload && newExam) {
              setBulkExam(newExam);
            }
          }}
        />
      )}
      {detail && (
        <ExamDetailModal
          canEdit={canCreate}
          isAdmin={isAdmin}
          exam={detail}
          classes={classes}
          onClose={() => setDetail(null)}
          onChange={(updated) => {
            setDetail(updated);
            refresh();
          }}
          onDeleteExam={confirmDeleteExam}
        />
      )}
      {bulkExam && (
        <BulkUploadQuestionsModal
          examId={bulkExam.id}
          examTitle={bulkExam.title}
          onClose={() => setBulkExam(null)}
          onImported={() => {
            setBulkExam(null);
            refresh();
            notify('Questions uploaded');
          }}
        />
      )}
      {deleteExamTarget && (
        <ConfirmDialog
          open
          danger
          loading={deletingExam}
          title={`Delete Exam · ${deleteExamTarget.title}`}
          message={`Are you sure you want to permanently delete "${deleteExamTarget.title}" (${deleteExamTarget.status})? This will delete all questions, student attempts, cognitive results, and reports for this exam. This action cannot be undone.`}
          confirmLabel="Delete Exam"
          onConfirm={() => void confirmDeleteExam(deleteExamTarget.id)}
          onCancel={() => setDeleteExamTarget(null)}
        />
      )}
    </div>
  );
}

/* ------------------------------------------------------------ create form */

interface SpeedBonusTier {
  secondsThreshold: number;
  bonusMarks: number;
}

export function parseSpeedBonusTiers(rawInput: unknown): SpeedBonusTier[] {
  if (rawInput === null || rawInput === undefined) {
    return [
      { secondsThreshold: 2, bonusMarks: 5 },
      { secondsThreshold: 5, bonusMarks: 4 },
      { secondsThreshold: 7, bonusMarks: 3 },
      { secondsThreshold: 10, bonusMarks: 2 },
      { secondsThreshold: 11, bonusMarks: 1 },
    ];
  }

  let raw: Array<Record<string, unknown>> = [];
  if (typeof rawInput === 'string') {
    try {
      raw = JSON.parse(rawInput);
    } catch {
      raw = [];
    }
  } else if (Array.isArray(rawInput)) {
    raw = rawInput as Array<Record<string, unknown>>;
  } else if (typeof rawInput === 'object' && rawInput !== null) {
    raw = Object.values(rawInput) as Array<Record<string, unknown>>;
  }

  const parsed = raw
    .map((t) => ({
      secondsThreshold: Number(
        t.secondsThreshold ?? t.maxSeconds ?? t.seconds ?? t.threshold ?? t.time ?? 0,
      ),
      bonusMarks: Number(t.bonusMarks ?? t.bonus ?? t.points ?? t.marks ?? 0),
    }))
    .filter((t) => t.secondsThreshold > 0 && t.bonusMarks > 0)
    .sort((a, b) => a.secondsThreshold - b.secondsThreshold);

  return parsed;
}

function SpeedBonusTierConfig({
  enabled,
  onToggle,
  tiers,
  onChangeTiers,
}: {
  enabled?: boolean;
  onToggle: (enabled: boolean) => void;
  tiers?: SpeedBonusTier[];
  onChangeTiers: (tiers: SpeedBonusTier[]) => void;
}) {
  const currentTiers = tiers ?? [];

  function addTier() {
    const lastSec =
      currentTiers.length > 0
        ? (currentTiers[currentTiers.length - 1].secondsThreshold || 2) + 3
        : 2;
    const lastBonus =
      currentTiers.length > 0
        ? Math.max(1, (currentTiers[currentTiers.length - 1].bonusMarks || 5) - 1)
        : 5;
    onChangeTiers([
      ...currentTiers,
      { secondsThreshold: lastSec, bonusMarks: lastBonus },
    ]);
  }

  function removeTier(idx: number) {
    onChangeTiers(currentTiers.filter((_, i) => i !== idx));
  }

  function updateTier(
    idx: number,
    field: 'secondsThreshold' | 'bonusMarks',
    rawVal: string | number,
  ) {
    const num =
      typeof rawVal === 'number'
        ? rawVal
        : rawVal === ''
          ? 0
          : Number(rawVal);
    const copy = [...currentTiers];
    copy[idx] = { ...copy[idx], [field]: isNaN(num) ? 0 : num };
    onChangeTiers(copy);
  }

  function setPresetTiers() {
    onChangeTiers([
      { secondsThreshold: 2, bonusMarks: 5 },
      { secondsThreshold: 5, bonusMarks: 4 },
      { secondsThreshold: 7, bonusMarks: 3 },
      { secondsThreshold: 10, bonusMarks: 2 },
      { secondsThreshold: 11, bonusMarks: 1 },
    ]);
  }

  const isEnabled = Boolean(enabled);

  return (
    <div className="rounded-2xl border border-indigo-200/80 dark:border-indigo-900/60 bg-indigo-50/40 dark:bg-indigo-950/20 p-4 space-y-3">
      <div className="flex items-start justify-between gap-2">
        <div>
          <label className="flex items-center gap-2 text-sm font-bold text-zinc-900 dark:text-white cursor-pointer">
            <input
              type="checkbox"
              checked={isEnabled}
              onChange={(e) => onToggle(e.target.checked)}
              className="h-4 w-4 rounded border-zinc-300 text-indigo-600 focus:ring-indigo-500"
            />
            Cognitive Fluency &amp; Speed Bonus Marks (TCFA Principle)
          </label>
          <p className="text-xs text-zinc-600 dark:text-zinc-400 mt-0.5">
            Appreciate students who answer quickly. Awards sequential additional marks for correct answers completed within specific time thresholds.
          </p>
        </div>
        {isEnabled && (
          <Button size="sm" variant="secondary" onClick={setPresetTiers}>
            ⚡ Standard Preset (5,4,3,2,1)
          </Button>
        )}
      </div>

      {isEnabled && (
        <div className="space-y-2 pt-2 border-t border-indigo-100 dark:border-indigo-900/40">
          <div className="grid grid-cols-12 gap-2 text-[11px] font-bold uppercase tracking-wider text-zinc-500 dark:text-zinc-400 px-1">
            <span className="col-span-6">If Correct Within (Seconds)</span>
            <span className="col-span-4">Bonus Marks</span>
            <span className="col-span-2 text-right">Action</span>
          </div>

          {currentTiers.map((tier, idx) => (
            <div key={idx} className="grid grid-cols-12 gap-2 items-center">
              <div className="col-span-6 flex items-center gap-1.5">
                <span className="text-xs font-semibold text-zinc-400">≤</span>
                <input
                  type="number"
                  min={1}
                  max={600}
                  value={tier.secondsThreshold === 0 ? '' : (tier.secondsThreshold ?? '')}
                  onChange={(e) => updateTier(idx, 'secondsThreshold', e.target.value)}
                  className="w-full rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-800 px-2.5 py-1.5 text-xs text-zinc-900 dark:text-white font-semibold"
                />
                <span className="text-xs font-medium text-zinc-500">sec</span>
              </div>
              <div className="col-span-4 flex items-center gap-1">
                <span className="text-xs font-semibold text-emerald-600 dark:text-emerald-400">+</span>
                <input
                  type="number"
                  min={0.5}
                  step={0.5}
                  max={50}
                  value={tier.bonusMarks === 0 ? '' : (tier.bonusMarks ?? '')}
                  onChange={(e) => updateTier(idx, 'bonusMarks', e.target.value)}
                  className="w-full rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-800 px-2.5 py-1.5 text-xs font-black text-emerald-700 dark:text-emerald-300"
                />
                <span className="text-xs font-medium text-zinc-500">marks</span>
              </div>
              <div className="col-span-2 text-right">
                <button
                  type="button"
                  onClick={() => removeTier(idx)}
                  className="text-xs font-medium text-red-500 hover:text-red-700 hover:underline"
                >
                  Remove
                </button>
              </div>
            </div>
          ))}

          <div className="pt-1">
            <button
              type="button"
              onClick={addTier}
              className="text-xs font-bold text-indigo-600 dark:text-indigo-400 hover:underline"
            >
              + Add Another Speed Threshold Tier
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

function ExamPasswordViewer({
  password,
}: {
  password?: string | null;
}) {
  const [revealed, setRevealed] = useState(false);
  const [copied, setCopied] = useState(false);

  if (!password) {
    return (
      <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-800/40 p-3 text-xs">
        <span className="font-bold text-zinc-700 dark:text-zinc-300">Exam Access Password:</span>{' '}
        <span className="text-zinc-500 dark:text-zinc-400">None (Open access for assigned class)</span>
      </div>
    );
  }

  async function copy() {
    if (!password) return;
    await navigator.clipboard.writeText(password);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  return (
    <div className="flex items-center justify-between rounded-xl border border-indigo-200 dark:border-indigo-900/60 bg-indigo-50/50 dark:bg-indigo-950/30 p-3.5">
      <div className="min-w-0">
        <span className="text-xs font-bold uppercase tracking-wider text-indigo-600 dark:text-indigo-400 block mb-0.5">
          🔒 Exam Access Password (Teachers can view anytime)
        </span>
        <span className="font-mono text-base font-black text-zinc-900 dark:text-white">
          {revealed ? password : '••••••••••••'}
        </span>
      </div>
      <div className="flex items-center gap-2">
        <Button size="sm" variant="secondary" onClick={() => setRevealed(!revealed)}>
          {revealed ? '🙈 Hide' : '👁️ View Password'}
        </Button>
        <Button size="sm" variant="secondary" onClick={() => void copy()}>
          {copied ? '✓ Copied' : 'Copy'}
        </Button>
      </div>
    </div>
  );
}

type ScoringStrategyType = 'MANUAL_LEGACY' | 'TCFA_STANDARD' | 'DYNAMIC_PERCENTAGE';
type StrategyVisibility = 'HIDDEN' | 'READ_ONLY' | 'TEACHER_CONFIGURABLE' | 'GLOBALLY_ENFORCED';
type GlobalPolicyMode = 'ALLOW_TEACHER_CHOICE' | 'ENFORCE_ONE_STRATEGY';

interface ScoringPolicyData {
  globalMode: GlobalPolicyMode;
  enforcedStrategy: ScoringStrategyType | null;
  manualVisibility: StrategyVisibility;
  tcfaVisibility: StrategyVisibility;
  dynamicVisibility: StrategyVisibility;
  tcfaNumberOfBands: number;
  tcfaBonusSequence: number[];
  tcfaKnowledgePct: number;
  tcfaSpeedPct: number;
  dynamicKnowledgePct: number;
  dynamicSpeedPct: number;
}

function ScoringStrategySection({
  strategy,
  onStrategyChange,
  tcfaKnowledgePct,
  tcfaSpeedPct,
  tcfaNumberOfBands,
  tcfaBonusSequence,
  dynamicKnowledgePct,
  dynamicSpeedPct,
  onChange,
  policy,
  loadingPolicy,
}: {
  strategy: ScoringStrategyType;
  onStrategyChange: (s: ScoringStrategyType) => void;
  tcfaKnowledgePct: string;
  tcfaSpeedPct: string;
  tcfaNumberOfBands: string;
  tcfaBonusSequence: string;
  dynamicKnowledgePct: string;
  dynamicSpeedPct: string;
  onChange: (fields: Partial<Record<string, string>>) => void;
  policy?: ScoringPolicyData | null;
  loadingPolicy?: boolean;
}) {
  const isGloballyEnforced = policy?.globalMode === 'ENFORCE_ONE_STRATEGY';
  const enforcedStrategy = policy?.enforcedStrategy ?? 'TCFA_STANDARD';

  const allOptions: Array<{
    value: ScoringStrategyType;
    label: string;
    desc: string;
    visibility: StrategyVisibility;
  }> = [
    {
      value: 'MANUAL_LEGACY',
      label: 'Manual / Legacy',
      desc: 'Teacher-defined speed tiers',
      visibility: policy?.manualVisibility ?? 'TEACHER_CONFIGURABLE',
    },
    {
      value: 'TCFA_STANDARD',
      label: 'TCFA Standard',
      desc: '50/50 K-S split, speed bands',
      visibility: policy?.tcfaVisibility ?? 'TEACHER_CONFIGURABLE',
    },
    {
      value: 'DYNAMIC_PERCENTAGE',
      label: 'Dynamic %',
      desc: 'Configurable K%/S% + linear decay',
      visibility: policy?.dynamicVisibility ?? 'TEACHER_CONFIGURABLE',
    },
  ];

  // If globally enforced, show all options with non-enforced disabled, or filter to visible when teacher choice
  const visibleOptions = isGloballyEnforced
    ? allOptions
    : allOptions.filter((opt) => opt.visibility !== 'HIDDEN');

  const currentOpt = allOptions.find((o) => o.value === strategy);
  const isReadOnly =
    isGloballyEnforced ||
    (currentOpt ? currentOpt.visibility === 'READ_ONLY' || currentOpt.visibility === 'GLOBALLY_ENFORCED' : false);

  const tcfaK = Number(tcfaKnowledgePct) || 50;
  const tcfaS = Number(tcfaSpeedPct) || 50;
  const dynK = Number(dynamicKnowledgePct) || 50;
  const dynS = Number(dynamicSpeedPct) || 50;
  const tcfaValid = Math.abs(tcfaK + tcfaS - 100) < 0.01;
  const dynValid = Math.abs(dynK + dynS - 100) < 0.01;

  return (
    <div className="rounded-2xl border border-indigo-200 dark:border-indigo-900/60 bg-indigo-50/40 dark:bg-indigo-950/20 p-4 space-y-4">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <span className="text-sm font-extrabold text-indigo-900 dark:text-indigo-200">⚖️ Scoring Strategy</span>
          <span className="text-[11px] text-zinc-500 dark:text-zinc-400">Controls how marks and speed bonuses are calculated</span>
        </div>
        {loadingPolicy && (
          <span className="text-[11px] text-indigo-600 dark:text-indigo-400 animate-pulse font-medium">Checking policy…</span>
        )}
      </div>

      {isGloballyEnforced && (
        <div className="rounded-xl border border-indigo-200 dark:border-indigo-800 bg-indigo-100/70 dark:bg-indigo-950/60 p-3.5 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <span className="text-base">🔒</span>
            <div>
              <span className="text-xs font-bold text-indigo-950 dark:text-indigo-200">
                Scoring Strategy Globally Enforced by Administration
              </span>
              <p className="text-[11px] text-zinc-600 dark:text-zinc-400 mt-0.5">
                School administration enforces <strong>{allOptions.find((o) => o.value === enforcedStrategy)?.label ?? enforcedStrategy}</strong> for all assessments. Teachers cannot change the strategy.
              </p>
            </div>
          </div>
          <Badge color="indigo">Enforced</Badge>
        </div>
      )}

      <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
        {visibleOptions.map((opt) => {
          const isSelected = strategy === opt.value;
          const isDisabled = isGloballyEnforced && opt.value !== enforcedStrategy;

          return (
            <button
              key={opt.value}
              type="button"
              disabled={isDisabled}
              onClick={() => {
                if (!isDisabled) onStrategyChange(opt.value);
              }}
              className={`relative rounded-xl border p-3 text-left transition-all ${
                isSelected
                  ? 'border-indigo-500 bg-indigo-600 text-white shadow-md'
                  : isDisabled
                    ? 'border-zinc-200 dark:border-zinc-800 bg-zinc-100/60 dark:bg-zinc-900/40 text-zinc-400 dark:text-zinc-600 cursor-not-allowed opacity-50'
                    : 'border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-800 text-zinc-700 dark:text-slate-300 hover:border-indigo-300'
              }`}
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-extrabold block">{opt.label}</span>
                {isDisabled && <span className="text-xs">🔒</span>}
                {!isGloballyEnforced && opt.visibility === 'READ_ONLY' && (
                  <span className={`text-[10px] px-1.5 py-0.2 rounded font-bold ${isSelected ? 'bg-indigo-700 text-white' : 'bg-zinc-200 dark:bg-zinc-700 text-zinc-600 dark:text-zinc-300'}`}>
                    Read Only
                  </span>
                )}
              </div>
              <span className={`text-[11px] block mt-0.5 ${isSelected ? 'text-indigo-100' : 'text-zinc-400'}`}>{opt.desc}</span>
            </button>
          );
        })}
      </div>

      {strategy === 'TCFA_STANDARD' && (
        <div className="rounded-xl border border-indigo-200 dark:border-indigo-800 bg-white dark:bg-zinc-900 p-4 space-y-3">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-xs font-bold text-indigo-800 dark:text-indigo-300">TCFA Standard Parameters</p>
              <p className="text-[11px] text-zinc-500">K = M × (Knowledge%) — S = M × (Speed%) — K + S must equal 100%</p>
            </div>
            {isReadOnly && (
              <span className="inline-flex items-center gap-1 text-[11px] font-bold text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/50 border border-amber-200 dark:border-amber-800 px-2 py-0.5 rounded-md">
                🔒 Admin Defaults Enforced
              </span>
            )}
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold text-zinc-700 dark:text-slate-300 mb-1">Knowledge % (K)</label>
              <input
                type="number" min={0} max={100}
                disabled={isReadOnly}
                value={tcfaKnowledgePct}
                onChange={(e) => onChange({ tcfaKnowledgePct: e.target.value, tcfaSpeedPct: String(100 - Number(e.target.value)) })}
                className="w-full rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-800 disabled:bg-zinc-100 dark:disabled:bg-zinc-800/60 disabled:text-zinc-500 disabled:cursor-not-allowed px-3 py-2 text-sm text-zinc-900 dark:text-slate-100"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-zinc-700 dark:text-slate-300 mb-1">Speed % (S)</label>
              <input
                type="number" min={0} max={100}
                disabled={isReadOnly}
                value={tcfaSpeedPct}
                onChange={(e) => onChange({ tcfaSpeedPct: e.target.value, tcfaKnowledgePct: String(100 - Number(e.target.value)) })}
                className="w-full rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-800 disabled:bg-zinc-100 dark:disabled:bg-zinc-800/60 disabled:text-zinc-500 disabled:cursor-not-allowed px-3 py-2 text-sm text-zinc-900 dark:text-slate-100"
              />
            </div>
          </div>
          {!tcfaValid && <p className="text-[11px] font-bold text-red-600">⚠ Knowledge% + Speed% must equal 100% (currently {tcfaK + tcfaS}%)</p>}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold text-zinc-700 dark:text-slate-300 mb-1">Number of Speed Bands</label>
              <input
                type="number" min={1} max={20}
                disabled={isReadOnly}
                value={tcfaNumberOfBands}
                onChange={(e) => onChange({ tcfaNumberOfBands: e.target.value })}
                className="w-full rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-800 disabled:bg-zinc-100 dark:disabled:bg-zinc-800/60 disabled:text-zinc-500 disabled:cursor-not-allowed px-3 py-2 text-sm text-zinc-900 dark:text-slate-100"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-zinc-700 dark:text-slate-300 mb-1">Bonus Sequence (comma-separated)</label>
              <input
                type="text"
                disabled={isReadOnly}
                value={tcfaBonusSequence}
                onChange={(e) => onChange({ tcfaBonusSequence: e.target.value })}
                placeholder="e.g. 5,4,3,2,1"
                className="w-full rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-800 disabled:bg-zinc-100 dark:disabled:bg-zinc-800/60 disabled:text-zinc-500 disabled:cursor-not-allowed px-3 py-2 text-sm text-zinc-900 dark:text-slate-100"
              />
              <p className="text-[11px] text-zinc-400 mt-1">One value per band, fastest first. Count must match bands.</p>
            </div>
          </div>
        </div>
      )}

      {strategy === 'DYNAMIC_PERCENTAGE' && (
        <div className="rounded-xl border border-indigo-200 dark:border-indigo-800 bg-white dark:bg-zinc-900 p-4 space-y-3">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-xs font-bold text-indigo-800 dark:text-indigo-300">Dynamic Percentage Parameters</p>
              <p className="text-[11px] text-zinc-500">Speed bonus decays linearly from Bmax (at t=1s) to 0 (at t=T). K + S must equal 100%.</p>
            </div>
            {isReadOnly && (
              <span className="inline-flex items-center gap-1 text-[11px] font-bold text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/50 border border-amber-200 dark:border-amber-800 px-2 py-0.5 rounded-md">
                🔒 Admin Defaults Enforced
              </span>
            )}
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold text-zinc-700 dark:text-slate-300 mb-1">Knowledge % (Pk)</label>
              <input
                type="number" min={0} max={100}
                disabled={isReadOnly}
                value={dynamicKnowledgePct}
                onChange={(e) => onChange({ dynamicKnowledgePct: e.target.value, dynamicSpeedPct: String(100 - Number(e.target.value)) })}
                className="w-full rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-800 disabled:bg-zinc-100 dark:disabled:bg-zinc-800/60 disabled:text-zinc-500 disabled:cursor-not-allowed px-3 py-2 text-sm text-zinc-900 dark:text-slate-100"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-zinc-700 dark:text-slate-300 mb-1">Speed % (Ps)</label>
              <input
                type="number" min={0} max={100}
                disabled={isReadOnly}
                value={dynamicSpeedPct}
                onChange={(e) => onChange({ dynamicSpeedPct: e.target.value, dynamicKnowledgePct: String(100 - Number(e.target.value)) })}
                className="w-full rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-800 disabled:bg-zinc-100 dark:disabled:bg-zinc-800/60 disabled:text-zinc-500 disabled:cursor-not-allowed px-3 py-2 text-sm text-zinc-900 dark:text-slate-100"
              />
            </div>
          </div>
          {!dynValid && <p className="text-[11px] font-bold text-red-600">⚠ Knowledge% + Speed% must equal 100% (currently {dynK + dynS}%)</p>}
          <div className="rounded-lg bg-indigo-50 dark:bg-indigo-950/40 border border-indigo-200 dark:border-indigo-800 px-3 py-2 text-[11px] text-zinc-600 dark:text-slate-300">
            <strong>Formula:</strong> B(t) = Bmax × (T−t)/(T−1) where Bmax = S/Q, T = time limit per question
          </div>
        </div>
      )}
    </div>
  );
}

interface CreateForm {
  title: string;
  description: string;
  classId: string;
  classArmId: string;
  subjectId: string;
  sessionId: string;
  termId: string;
  durationMinutes: string;
  perQuestionTimers: boolean;
  defaultTimeLimitSeconds: string;
  shuffleQuestions: boolean;
  shuffleOptions: boolean;
  startTime: string;
  endTime: string;
  passMark: string;
  correctScore: string;
  wrongDeduction: string;
  timeoutScore: string;
  maxQuestions: string;
  showResultImmediately: boolean;
  accessPassword: string;
  speedBonusEnabled: boolean;
  speedBonusTiers: SpeedBonusTier[];
  // ── Scoring Strategy ──────────────────────────────────────────────────────
  scoringStrategy: 'MANUAL_LEGACY' | 'TCFA_STANDARD' | 'DYNAMIC_PERCENTAGE';
  tcfaKnowledgePct: string;
  tcfaSpeedPct: string;
  tcfaNumberOfBands: string;
  tcfaBonusSequence: string;  // comma-separated e.g. "5,4,3,2,1"
  dynamicKnowledgePct: string;
  dynamicSpeedPct: string;
}


function emptyForm(): CreateForm {
  return {
    title: '',
    description: '',
    classId: '',
    classArmId: '',
    subjectId: '',
    sessionId: '',
    termId: '',
    durationMinutes: '30',
    perQuestionTimers: true,
    defaultTimeLimitSeconds: '',
    shuffleQuestions: false,
    shuffleOptions: false,
    startTime: '',
    endTime: '',
    passMark: '50',
    correctScore: '',
    wrongDeduction: '',
    timeoutScore: '0',
    maxQuestions: '',
    showResultImmediately: true,
    accessPassword: '',
    speedBonusEnabled: false,
    speedBonusTiers: [
      { secondsThreshold: 2, bonusMarks: 5 },
      { secondsThreshold: 5, bonusMarks: 4 },
      { secondsThreshold: 7, bonusMarks: 3 },
      { secondsThreshold: 10, bonusMarks: 2 },
      { secondsThreshold: 11, bonusMarks: 1 },
    ],
    scoringStrategy: 'MANUAL_LEGACY',
    tcfaKnowledgePct: '50',
    tcfaSpeedPct: '50',
    tcfaNumberOfBands: '5',
    tcfaBonusSequence: '5,4,3,2,1',
    dynamicKnowledgePct: '50',
    dynamicSpeedPct: '50',
  };
}

function CreateExamModal({
  roleCode,
  subjects,
  classes,
  sessions,
  onClose,
  onCreated,
}: {
  roleCode: string;
  subjects: SubjectOption[];
  classes: ClassOption[];
  sessions: SessionOption[];
  onClose: () => void;
  onCreated: (newExam?: { id: string; title: string }, openBulkUpload?: boolean) => void;
}) {
  const isTeacherRole = roleCode === 'TEACHER';
  const preselectSubjectId =
    isTeacherRole && subjects.length === 1 ? subjects[0].id : '';
  const preselectClassId =
    isTeacherRole && classes.length === 1 ? classes[0].id : '';
  const activeSession = sessions.find((s) => (s as unknown as { isCurrent?: boolean }).isCurrent) ?? sessions[0];
  const preselectSessionId =
    (isTeacherRole && sessions.length === 1 ? sessions[0].id : '') || (activeSession?.id ?? '');

  const [form, setForm] = useState<CreateForm>(() => {
    const initial = { ...emptyForm() };
    if (preselectSubjectId) initial.subjectId = preselectSubjectId;
    if (preselectClassId) initial.classId = preselectClassId;
    if (preselectSessionId) initial.sessionId = preselectSessionId;
    return initial;
  });
  const [terms, setTerms] = useState<TermOption[]>([]);
  const [termsLoading, setTermsLoading] = useState(!!form.sessionId);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [policy, setPolicy] = useState<ScoringPolicyData | null>(null);
  const [policyLoading, setPolicyLoading] = useState(true);

  useEffect(() => {
    let isMounted = true;
    apiFetch<ScoringPolicyData>('scoring/policy')
      .then((pol) => {
        if (!isMounted || !pol) return;
        setPolicy(pol);
        setForm((prev) => {
          let targetStrat = prev.scoringStrategy;
          if (pol.globalMode === 'ENFORCE_ONE_STRATEGY' && pol.enforcedStrategy) {
            targetStrat = pol.enforcedStrategy;
          } else if (pol.globalMode === 'ALLOW_TEACHER_CHOICE') {
            if (pol.manualVisibility === 'HIDDEN' && targetStrat === 'MANUAL_LEGACY') {
              if (pol.tcfaVisibility !== 'HIDDEN') {
                targetStrat = 'TCFA_STANDARD';
              } else if (pol.dynamicVisibility !== 'HIDDEN') {
                targetStrat = 'DYNAMIC_PERCENTAGE';
              }
            }
          }
          return {
            ...prev,
            scoringStrategy: targetStrat,
            tcfaKnowledgePct: String(pol.tcfaKnowledgePct ?? 50),
            tcfaSpeedPct: String(pol.tcfaSpeedPct ?? 50),
            tcfaNumberOfBands: String(pol.tcfaNumberOfBands ?? 5),
            tcfaBonusSequence: Array.isArray(pol.tcfaBonusSequence)
              ? pol.tcfaBonusSequence.join(',')
              : '5,4,3,2,1',
            dynamicKnowledgePct: String(pol.dynamicKnowledgePct ?? 50),
            dynamicSpeedPct: String(pol.dynamicSpeedPct ?? 50),
          };
        });
      })
      .catch(() => {
        // non-fatal
      })
      .finally(() => {
        if (isMounted) setPolicyLoading(false);
      });

    return () => {
      isMounted = false;
    };
  }, []);

  useEffect(() => {
    const targetSessionId = form.sessionId || preselectSessionId;
    if (!targetSessionId) return;
    let isMounted = true;
    apiFetch<TermOption[]>(`academics/sessions/${targetSessionId}/terms`)
      .then((data) => {
        if (!isMounted) return;
        setTerms(data);
        if (data.length > 0) {
          const activeTerm = data.find((t) => (t as unknown as { isCurrent?: boolean }).isCurrent) ?? data[0];
          setForm((prev) => (prev.termId ? prev : { ...prev, sessionId: targetSessionId, termId: activeTerm.id }));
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
  }, [form.sessionId, preselectSessionId]);

  async function changeSession(sessionId: string) {
    setForm((prev) => ({ ...prev, sessionId, termId: '' }));
    setTerms([]);
    if (!sessionId) return;
    setTermsLoading(true);
    try {
      const data = await apiFetch<TermOption[]>(`academics/sessions/${sessionId}/terms`);
      setTerms(data);
      if (data.length > 0) {
        const activeTerm = data.find((t) => (t as unknown as { isCurrent?: boolean }).isCurrent) ?? data[0];
        setForm((prev) => ({ ...prev, termId: activeTerm.id }));
      }
    } catch {
      setTerms([]);
    } finally {
      setTermsLoading(false);
    }
  }

  const selectedClass = classes.find((c) => c.id === form.classId);
  const arms = selectedClass?.arms ?? [];

  const availableSubjects = form.classId
    ? subjects.filter(
        (s) => s.classId === form.classId || s.class?.id === form.classId,
      )
    : subjects;

  const handleClassChange = (newClassId: string) => {
    setForm((prev) => {
      const validSub = subjects.find(
        (s) =>
          s.id === prev.subjectId &&
          (s.classId === newClassId || s.class?.id === newClassId),
      );
      return {
        ...prev,
        classId: newClassId,
        classArmId: '',
        subjectId: validSub ? prev.subjectId : '',
      };
    });
  };

  const defaultTime = form.defaultTimeLimitSeconds
    ? Number(form.defaultTimeLimitSeconds)
    : 0;
  const canSubmit =
    form.title.trim() &&
    form.classId &&
    form.subjectId &&
    form.termId &&
    (form.perQuestionTimers ? true : defaultTime >= 10);

  async function submit(openBulkUpload = false) {
    setSubmitting(true);
    setError('');
    try {
      const created = await apiFetch<{ id: string; title: string }>('exams', {
        method: 'POST',
        body: JSON.stringify({
          title: form.title.trim(),
          description: form.description.trim() || undefined,
          classId: form.classId,
          armId: form.classArmId || undefined,
          subjectId: form.subjectId,
          sessionId: form.sessionId || undefined,
          termId: form.termId || undefined,
          durationSeconds: Number(form.durationMinutes || 30) * 60,
          examDate: form.startTime ? new Date(form.startTime).toISOString() : undefined,
          startTime: form.startTime ? new Date(form.startTime).toISOString() : undefined,
          perQuestionTimeSeconds: !form.perQuestionTimers && defaultTime > 0
            ? defaultTime
            : undefined,
          shuffleQuestions: form.shuffleQuestions,
          shuffleOptions: form.shuffleOptions,
          passMark: form.passMark.trim() ? Number(form.passMark) : undefined,
          correctScore: form.correctScore.trim()
            ? Number(form.correctScore)
            : undefined,
          wrongDeduction: form.wrongDeduction.trim()
            ? Number(form.wrongDeduction)
            : undefined,
          timeoutScore: form.timeoutScore.trim()
            ? Number(form.timeoutScore)
            : undefined,
          showResultImmediately: form.showResultImmediately,
          accessPassword: form.accessPassword.trim() || undefined,
          speedBonusEnabled: form.speedBonusEnabled,
          speedBonusTiers: form.speedBonusEnabled
            ? form.speedBonusTiers
                .map((t) => ({
                  secondsThreshold: Number(t.secondsThreshold),
                  bonusMarks: Number(t.bonusMarks),
                }))
                .filter((t) => t.secondsThreshold > 0 && t.bonusMarks > 0)
            : undefined,
          // Scoring strategy
          scoringStrategy: form.scoringStrategy !== 'MANUAL_LEGACY'
            ? form.scoringStrategy
            : undefined,
          ...(form.scoringStrategy === 'TCFA_STANDARD' && {
            tcfaKnowledgePct: Number(form.tcfaKnowledgePct),
            tcfaSpeedPct: Number(form.tcfaSpeedPct),
            tcfaNumberOfBands: Number(form.tcfaNumberOfBands),
            tcfaBonusSequence: form.tcfaBonusSequence
              .split(',')
              .map((n) => Number(n.trim()))
              .filter((n) => !isNaN(n)),
          }),
          ...(form.scoringStrategy === 'DYNAMIC_PERCENTAGE' && {
            dynamicKnowledgePct: Number(form.dynamicKnowledgePct),
            dynamicSpeedPct: Number(form.dynamicSpeedPct),
          }),
        }),
      });
      onCreated(created, openBulkUpload);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Failed to create exam');
    } finally {
      setSubmitting(false);
    }
  }

  function toggle(
    key: 'perQuestionTimers' | 'shuffleQuestions' | 'shuffleOptions',
  ) {
    setForm((prev) => ({ ...prev, [key]: !prev[key] }));
  }

  return (
    <Modal
      open
      title="New exam"
      onClose={onClose}
      size="3xl"
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button
            variant="secondary"
            onClick={() => void submit(true)}
            disabled={!canSubmit}
            loading={submitting}
          >
            Create & Bulk Upload Questions 📥
          </Button>
          <Button onClick={() => void submit(false)} disabled={!canSubmit} loading={submitting}>
            Create exam
          </Button>
        </>
      }
    >
      <div className="max-h-[70vh] space-y-4 overflow-y-auto pr-1">
        {error && <ErrorBanner message={error} />}

        {isTeacherRole && (subjects.length === 0 || classes.length === 0) && (
          <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800 dark:border-amber-800 dark:bg-amber-950 dark:text-amber-100">
            You are not assigned to any{' '}
            {subjects.length === 0 ? 'subjects' : 'classes'} yet. Ask a school
            admin to assign subjects and classes to you before setting exams.
          </div>
        )}

        <Input
          label="Title"
          value={form.title}
          onChange={(e) => setForm({ ...form, title: e.target.value })}
          placeholder="e.g. 2026 First Term Mathematics Exam"
        />
        <Textarea
          label="Description (optional)"
          value={form.description}
          onChange={(e) => setForm({ ...form, description: e.target.value })}
        />

        <div className="grid grid-cols-2 gap-3">
          <Select
            label="Class"
            value={form.classId}
            onChange={(e) => handleClassChange(e.target.value)}
          >
            <option value="">Select class</option>
            {classes.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </Select>
          <Select
            label="Class arm"
            value={form.classArmId}
            onChange={(e) => setForm({ ...form, classArmId: e.target.value })}
            disabled={arms.length === 0}
          >
            <option value="">Whole class</option>
            {arms.map((a) => (
              <option key={a.id} value={a.id}>
                {a.name}
              </option>
            ))}
          </Select>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <Select
            label="Subject"
            value={form.subjectId}
            onChange={(e) => setForm({ ...form, subjectId: e.target.value })}
            disabled={!form.classId && isTeacherRole}
          >
            <option value="">
              {!form.classId
                ? 'Select a class first'
                : availableSubjects.length === 0
                  ? 'No subjects belong to this class'
                  : 'Select subject'}
            </option>
            {availableSubjects.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name} {s.code ? `(${s.code})` : s.class?.name ? `(${s.class.name})` : ''}
              </option>
            ))}
          </Select>
          <Select
            label="Session"
            value={form.sessionId}
            onChange={(e) => void changeSession(e.target.value)}
          >
            <option value="">Select session</option>
            {sessions.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </Select>
        </div>

        <div className="grid grid-cols-2 gap-3">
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
          <Input
            label="Exam Duration (minutes)"
            type="number"
            min={1}
            max={360}
            value={form.durationMinutes}
            onChange={(e) => setForm({ ...form, durationMinutes: e.target.value })}
          />
        </div>

        <ExamTimingPreview
          durationMinutes={Number(form.durationMinutes || 30)}
          questionCount={0}
          customPerQuestionSeconds={!form.perQuestionTimers ? Number(form.defaultTimeLimitSeconds || 0) : undefined}
          isCustomTiming={!form.perQuestionTimers}
        />

        {/* Exam Access Password Section */}
        <div className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50/50 dark:bg-zinc-800/40 p-4 space-y-2">
          <label className="block text-xs font-bold uppercase tracking-wider text-zinc-700 dark:text-zinc-300">
            🔒 Exam Access Password (Optional)
          </label>
          <Input
            placeholder="Leave blank for open exam, or enter access code (e.g. MATH-2026)"
            value={form.accessPassword}
            onChange={(e) => setForm({ ...form, accessPassword: e.target.value })}
          />
          <p className="text-xs text-zinc-500 dark:text-zinc-400">
            If set, students must enter this password before they can start. Teachers can view this password anytime.
          </p>
        </div>

        {/* Scoring Strategy Configuration */}
        <ScoringStrategySection
          strategy={form.scoringStrategy}
          onStrategyChange={(s) => setForm({ ...form, scoringStrategy: s })}
          tcfaKnowledgePct={form.tcfaKnowledgePct}
          tcfaSpeedPct={form.tcfaSpeedPct}
          tcfaNumberOfBands={form.tcfaNumberOfBands}
          tcfaBonusSequence={form.tcfaBonusSequence}
          dynamicKnowledgePct={form.dynamicKnowledgePct}
          dynamicSpeedPct={form.dynamicSpeedPct}
          onChange={(fields) => setForm((prev) => ({ ...prev, ...fields }))}
          policy={policy}
          loadingPolicy={policyLoading}
        />

        {/* Speed Bonus — only for MANUAL_LEGACY */}
        {form.scoringStrategy === 'MANUAL_LEGACY' && (
          <SpeedBonusTierConfig
            enabled={form.speedBonusEnabled}
            onToggle={(enabled) => setForm({ ...form, speedBonusEnabled: enabled })}
            tiers={form.speedBonusTiers}
            onChangeTiers={(tiers) => setForm({ ...form, speedBonusTiers: tiers })}
          />
        )}

        <div className="rounded-lg border border-zinc-200 bg-zinc-50 px-3 py-2 text-xs text-zinc-600">
          One question at a time with per-question timers and no backtracking —
          enforced by platform policy.
        </div>

        {/* Per-Question Timing Toggle Box */}
        <div className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50/70 dark:bg-zinc-800/40 p-4 space-y-3">
          <label className="flex items-start gap-3 cursor-pointer">
            <input
              type="checkbox"
              checked={form.perQuestionTimers}
              onChange={() => toggle('perQuestionTimers')}
              className="mt-0.5 h-4 w-4 rounded border-zinc-300 text-indigo-600 focus:ring-indigo-500"
            />
            <div>
              <span className="text-sm font-bold text-zinc-900 dark:text-slate-100 block">
                Automatic synchronized per-question timing
              </span>
              <span className="text-xs text-zinc-500 dark:text-slate-400 block mt-0.5">
                Calculated automatically from Total Duration ÷ Question Count (Recommended for standard synchronized TCFA assessments).
              </span>
            </div>
          </label>

          {!form.perQuestionTimers && (
            <div className="pt-2 border-t border-zinc-200 dark:border-zinc-700/60 space-y-1.5">
              <Input
                label="Custom fixed time limit per question (seconds)"
                type="number"
                min={5}
                max={3600}
                placeholder="e.g. 30"
                value={form.defaultTimeLimitSeconds}
                onChange={(e) =>
                  setForm({ ...form, defaultTimeLimitSeconds: e.target.value })
                }
              />
              <p className="text-[11px] text-amber-600 dark:text-amber-400 font-medium">
                ⚡ When custom fixed timing is specified, each question will strictly enforce this exact duration.
              </p>
            </div>
          )}
        </div>

        <div className="flex flex-wrap gap-4">
          <label className="flex items-center gap-2 text-sm text-zinc-700">
            <input
              type="checkbox"
              checked={form.shuffleQuestions}
              onChange={() => toggle('shuffleQuestions')}
              className="h-4 w-4 rounded border-zinc-300 text-indigo-600 focus:ring-indigo-500"
            />
            Shuffle questions
          </label>
          <label className="flex items-center gap-2 text-sm text-zinc-700">
            <input
              type="checkbox"
              checked={form.shuffleOptions}
              onChange={() => toggle('shuffleOptions')}
              className="h-4 w-4 rounded border-zinc-300 text-indigo-600 focus:ring-indigo-500"
            />
            Shuffle answer options
          </label>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <Input
            label="Start time (optional)"
            type="datetime-local"
            value={form.startTime}
            onChange={(e) => setForm({ ...form, startTime: e.target.value })}
          />
          <Input
            label="End time (optional)"
            type="datetime-local"
            value={form.endTime}
            onChange={(e) => setForm({ ...form, endTime: e.target.value })}
          />
        </div>

        <div className="rounded-lg border border-zinc-200 p-3">
          <p className="mb-2 text-sm font-semibold text-zinc-900">
            Scoring
          </p>
          <div className="grid grid-cols-2 gap-3">
            <Input
              label="Pass mark (%)"
              type="number"
              min={0}
              max={100}
              value={form.passMark}
              onChange={(e) => setForm({ ...form, passMark: e.target.value })}
            />
            <Input
              label="Marks per correct answer"
              type="number"
              min={0}
              step="0.5"
              placeholder="Use question marks"
              value={form.correctScore}
              onChange={(e) => setForm({ ...form, correctScore: e.target.value })}
            />
            <Input
              label="Wrong answer deduction"
              type="number"
              min={0}
              step="0.5"
              placeholder="None"
              value={form.wrongDeduction}
              onChange={(e) =>
                setForm({ ...form, wrongDeduction: e.target.value })
              }
            />
            <Input
              label="Timeout score"
              type="number"
              min={0}
              step="0.5"
              value={form.timeoutScore}
              onChange={(e) => setForm({ ...form, timeoutScore: e.target.value })}
            />
          </div>
          <label className="mt-2 flex items-center gap-2 text-sm text-zinc-700">
            <input
              type="checkbox"
              checked={form.showResultImmediately}
              onChange={(e) =>
                setForm({
                  ...form,
                  showResultImmediately: e.target.checked,
                })
              }
              className="h-4 w-4 rounded border-zinc-300 text-indigo-600 focus:ring-indigo-500"
            />
            Show result immediately after submission
          </label>
        </div>
      </div>
    </Modal>
  );
}

/* -------------------------------------------------------------- edit form */

interface EditForm {
  title: string;
  description: string;
  classArmId: string;
  durationMinutes: string;
  perQuestionTimers: boolean;
  defaultTimeLimitSeconds: string;
  shuffleQuestions: boolean;
  shuffleOptions: boolean;
  startTime: string;
  endTime: string;
  passMark: string;
  correctScore: string;
  wrongDeduction: string;
  timeoutScore: string;
  maxQuestions: string;
  showResultImmediately: boolean;
  accessPassword: string;
  speedBonusEnabled: boolean;
  speedBonusTiers: SpeedBonusTier[];
  // ── Scoring Strategy ──────────────────────────────────────────────────────
  scoringStrategy: ScoringStrategyType;
  tcfaKnowledgePct: string;
  tcfaSpeedPct: string;
  tcfaNumberOfBands: string;
  tcfaBonusSequence: string;
  dynamicKnowledgePct: string;
  dynamicSpeedPct: string;
}

function examToEditForm(exam: ExamDetail): EditForm {
  const parsedTiers = parseSpeedBonusTiers(exam.speedBonusTiers);
  const snap = (exam as unknown as { scoringSnapshot?: Record<string, unknown> | null }).scoringSnapshot;
  const strat = ((exam as unknown as { scoringStrategy?: string | null }).scoringStrategy as ScoringStrategyType) ?? 'MANUAL_LEGACY';

  return {
    title: exam.title,
    description: exam.description ?? '',
    classArmId: exam.classArm?.id ?? '',
    durationMinutes: String(Math.round((exam.durationSeconds ?? 1800) / 60)),
    perQuestionTimers: exam.perQuestionTimers ?? true,
    defaultTimeLimitSeconds:
      exam.defaultTimeLimitSeconds != null
        ? String(exam.defaultTimeLimitSeconds)
        : '',
    shuffleQuestions: exam.shuffleQuestions ?? false,
    shuffleOptions: exam.shuffleOptions ?? false,
    startTime: exam.startTime ? exam.startTime.slice(0, 16) : '',
    endTime: exam.endTime ? exam.endTime.slice(0, 16) : '',
    passMark: exam.passMark != null ? String(exam.passMark) : '',
    correctScore: exam.correctScore != null ? String(exam.correctScore) : '',
    wrongDeduction:
      exam.wrongDeduction != null ? String(exam.wrongDeduction) : '',
    timeoutScore: exam.timeoutScore != null ? String(exam.timeoutScore) : '',
    maxQuestions: exam.maxQuestions != null ? String(exam.maxQuestions) : '',
    showResultImmediately: exam.showResultImmediately ?? true,
    accessPassword: exam.accessPassword ?? '',
    speedBonusEnabled: exam.speedBonusEnabled ?? false,
    speedBonusTiers:
      parsedTiers.length > 0
        ? parsedTiers
        : [
            { secondsThreshold: 2, bonusMarks: 5 },
            { secondsThreshold: 5, bonusMarks: 4 },
            { secondsThreshold: 7, bonusMarks: 3 },
            { secondsThreshold: 10, bonusMarks: 2 },
            { secondsThreshold: 11, bonusMarks: 1 },
          ],
    scoringStrategy: strat,
    tcfaKnowledgePct: String(snap?.knowledgePercentage ?? 50),
    tcfaSpeedPct: String(snap?.speedPercentage ?? 50),
    tcfaNumberOfBands: String(snap?.numberOfBands ?? 5),
    tcfaBonusSequence: Array.isArray(snap?.bonusSequence)
      ? (snap.bonusSequence as number[]).join(',')
      : '5,4,3,2,1',
    dynamicKnowledgePct: String(snap?.knowledgePercentage ?? 50),
    dynamicSpeedPct: String(snap?.speedPercentage ?? 50),
  };
}

function EditExamModal({
  exam,
  classes,
  onClose,
  onSaved,
}: {
  exam: ExamDetail;
  classes: ClassOption[];
  onClose: () => void;
  onSaved: (exam: ExamDetail) => void;
}) {
  const [form, setForm] = useState<EditForm>(() => examToEditForm(exam));
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [policy, setPolicy] = useState<ScoringPolicyData | null>(null);
  const [policyLoading, setPolicyLoading] = useState(true);

  useEffect(() => {
    let isMounted = true;
    const schoolId = exam.school?.id ?? (exam as unknown as { schoolId?: string }).schoolId;
    const qs = schoolId ? `?schoolId=${schoolId}` : '';
    apiFetch<ScoringPolicyData>(`scoring/policy${qs}`)
      .then((pol) => {
        if (!isMounted || !pol) return;
        setPolicy(pol);
      })
      .catch(() => {
        // non-fatal
      })
      .finally(() => {
        if (isMounted) setPolicyLoading(false);
      });

    return () => {
      isMounted = false;
    };
  }, [exam]);

  const selectedClass = classes.find((c) => c.id === exam.class.id);
  const arms = selectedClass?.arms ?? [];
  const defaultTime = form.defaultTimeLimitSeconds
    ? Number(form.defaultTimeLimitSeconds)
    : 0;
  const canSubmit =
    form.title.trim() &&
    (form.perQuestionTimers ? true : defaultTime >= 10);

  async function submit() {
    setSubmitting(true);
    setError('');
    try {
      const updated = await apiFetch<ExamDetail>(`exams/${exam.id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          title: form.title.trim(),
          description: form.description.trim() || undefined,
          examDate: form.startTime ? new Date(form.startTime).toISOString() : null,
          startTime: form.startTime ? new Date(form.startTime).toISOString() : null,
          durationSeconds: Number(form.durationMinutes || 30) * 60,
          perQuestionTimeSeconds: !form.perQuestionTimers && defaultTime > 0
            ? defaultTime
            : null,
          shuffleQuestions: form.shuffleQuestions,
          shuffleOptions: form.shuffleOptions,
          passMark: form.passMark.trim()
            ? Number(form.passMark)
            : undefined,
          correctScore: form.correctScore.trim()
            ? Number(form.correctScore)
            : undefined,
          wrongDeduction: form.wrongDeduction.trim()
            ? Number(form.wrongDeduction)
            : undefined,
          timeoutScore: form.timeoutScore.trim()
            ? Number(form.timeoutScore)
            : undefined,
          showResultImmediately: form.showResultImmediately,
          accessPassword: form.accessPassword.trim() || null,
          speedBonusEnabled: form.speedBonusEnabled,
          speedBonusTiers: form.speedBonusEnabled
            ? form.speedBonusTiers
                .map((t) => ({
                  secondsThreshold: Number(t.secondsThreshold),
                  bonusMarks: Number(t.bonusMarks),
                }))
                .filter((t) => t.secondsThreshold > 0 && t.bonusMarks > 0)
            : null,
          scoringStrategy: form.scoringStrategy !== 'MANUAL_LEGACY'
            ? form.scoringStrategy
            : undefined,
          ...(form.scoringStrategy === 'TCFA_STANDARD' && {
            tcfaKnowledgePct: Number(form.tcfaKnowledgePct),
            tcfaSpeedPct: Number(form.tcfaSpeedPct),
            tcfaNumberOfBands: Number(form.tcfaNumberOfBands),
            tcfaBonusSequence: form.tcfaBonusSequence
              .split(',')
              .map((n) => Number(n.trim()))
              .filter((n) => !isNaN(n)),
          }),
          ...(form.scoringStrategy === 'DYNAMIC_PERCENTAGE' && {
            dynamicKnowledgePct: Number(form.dynamicKnowledgePct),
            dynamicSpeedPct: Number(form.dynamicSpeedPct),
          }),
        }),
      });
      onSaved(updated);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Failed to update exam');
    } finally {
      setSubmitting(false);
    }
  }

  function toggle(
    key: 'perQuestionTimers' | 'shuffleQuestions' | 'shuffleOptions',
  ) {
    setForm((prev) => ({ ...prev, [key]: !prev[key] }));
  }

  return (
    <Modal
      open
      title={`Edit exam · ${exam.title}`}
      onClose={onClose}
      size="3xl"
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={() => void submit()} disabled={!canSubmit} loading={submitting}>
            Save changes
          </Button>
        </>
      }
    >
      <div className="max-h-[70vh] space-y-4 overflow-y-auto pr-1">
        {error && <ErrorBanner message={error} />}

        <Input
          label="Title"
          value={form.title}
          onChange={(e) => setForm({ ...form, title: e.target.value })}
        />

        <Textarea
          label="Description"
          value={form.description}
          onChange={(e) =>
            setForm({ ...form, description: e.target.value })
          }
        />

        <Input
          label="Exam Duration (minutes)"
          type="number"
          min={1}
          max={360}
          value={form.durationMinutes}
          onChange={(e) => setForm({ ...form, durationMinutes: e.target.value })}
        />

        <ExamTimingPreview
          durationMinutes={Number(form.durationMinutes || 30)}
          questionCount={(exam.examQuestions ?? exam.questions ?? []).length}
          customPerQuestionSeconds={!form.perQuestionTimers ? Number(form.defaultTimeLimitSeconds || 0) : undefined}
          isCustomTiming={!form.perQuestionTimers}
        />

        <Select
          label="Class arm"
          value={form.classArmId}
          onChange={(e) => setForm({ ...form, classArmId: e.target.value })}
          disabled={arms.length === 0}
        >
          <option value="">None (whole class)</option>
          {arms.map((arm) => (
            <option key={arm.id} value={arm.id}>
              Arm {arm.name}
            </option>
          ))}
        </Select>

        {/* Exam Access Password Section */}
        <div className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50/50 dark:bg-zinc-800/40 p-4 space-y-2">
          <label className="block text-xs font-bold uppercase tracking-wider text-zinc-700 dark:text-zinc-300">
            🔒 Exam Access Password
          </label>
          <Input
            placeholder="Leave blank for open exam, or enter access code (e.g. MATH-2026)"
            value={form.accessPassword}
            onChange={(e) => setForm({ ...form, accessPassword: e.target.value })}
          />
          <p className="text-xs text-zinc-500 dark:text-zinc-400">
            If set, students must enter this password before they can start. Teachers can view this password anytime.
          </p>
        </div>

        {/* Scoring Strategy Configuration */}
        <ScoringStrategySection
          strategy={form.scoringStrategy}
          onStrategyChange={(s) => setForm({ ...form, scoringStrategy: s })}
          tcfaKnowledgePct={form.tcfaKnowledgePct}
          tcfaSpeedPct={form.tcfaSpeedPct}
          tcfaNumberOfBands={form.tcfaNumberOfBands}
          tcfaBonusSequence={form.tcfaBonusSequence}
          dynamicKnowledgePct={form.dynamicKnowledgePct}
          dynamicSpeedPct={form.dynamicSpeedPct}
          onChange={(fields) => setForm((prev) => ({ ...prev, ...fields }))}
          policy={policy}
          loadingPolicy={policyLoading}
        />

        {/* Speed Bonus Configuration — only for MANUAL_LEGACY */}
        {form.scoringStrategy === 'MANUAL_LEGACY' && (
          <SpeedBonusTierConfig
            enabled={form.speedBonusEnabled}
            onToggle={(enabled) => setForm({ ...form, speedBonusEnabled: enabled })}
            tiers={form.speedBonusTiers}
            onChangeTiers={(tiers) => setForm({ ...form, speedBonusTiers: tiers })}
          />
        )}

        {/* Per-Question Timing Toggle Box */}
        <div className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50/70 dark:bg-zinc-800/40 p-4 space-y-3">
          <label className="flex items-start gap-3 cursor-pointer">
            <input
              type="checkbox"
              checked={form.perQuestionTimers}
              onChange={(e) =>
                setForm({ ...form, perQuestionTimers: e.target.checked })
              }
              className="mt-0.5 h-4 w-4 rounded border-zinc-300 text-indigo-600 focus:ring-indigo-500"
            />
            <div>
              <span className="text-sm font-bold text-zinc-900 dark:text-slate-100 block">
                Automatic synchronized per-question timing
              </span>
              <span className="text-xs text-zinc-500 dark:text-slate-400 block mt-0.5">
                Calculated automatically from Total Duration ÷ Question Count (Recommended for standard synchronized TCFA assessments).
              </span>
            </div>
          </label>

          {!form.perQuestionTimers && (
            <div className="pt-2 border-t border-zinc-200 dark:border-zinc-700/60 space-y-1.5">
              <Input
                label="Custom fixed time limit per question (seconds)"
                type="number"
                min={5}
                max={3600}
                placeholder="e.g. 30"
                value={form.defaultTimeLimitSeconds}
                onChange={(e) =>
                  setForm({ ...form, defaultTimeLimitSeconds: e.target.value })
                }
              />
              <p className="text-[11px] text-amber-600 dark:text-amber-400 font-medium">
                ⚡ When custom fixed timing is specified, each question will strictly enforce this exact duration.
              </p>
            </div>
          )}
        </div>

        <div className="flex flex-wrap gap-4">
          <label className="flex items-center gap-2 text-sm text-zinc-700">
            <input
              type="checkbox"
              checked={form.shuffleQuestions}
              onChange={() => toggle('shuffleQuestions')}
              className="h-4 w-4 rounded border-zinc-300 text-indigo-600 focus:ring-indigo-500"
            />
            Shuffle questions
          </label>
          <label className="flex items-center gap-2 text-sm text-zinc-700">
            <input
              type="checkbox"
              checked={form.shuffleOptions}
              onChange={() => toggle('shuffleOptions')}
              className="h-4 w-4 rounded border-zinc-300 text-indigo-600 focus:ring-indigo-500"
            />
            Shuffle options
          </label>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <Input
            label="Starts at"
            type="datetime-local"
            value={form.startTime}
            onChange={(e) => setForm({ ...form, startTime: e.target.value })}
          />
          <Input
            label="Ends at"
            type="datetime-local"
            value={form.endTime}
            onChange={(e) => setForm({ ...form, endTime: e.target.value })}
          />
        </div>

        <div className="grid grid-cols-3 gap-3">
          <Input
            label="Pass mark"
            type="number"
            min={0}
            value={form.passMark}
            onChange={(e) => setForm({ ...form, passMark: e.target.value })}
          />
          <Input
            label="Correct score"
            type="number"
            min={0}
            step="0.5"
            placeholder="None"
            value={form.correctScore}
            onChange={(e) =>
              setForm({ ...form, correctScore: e.target.value })
            }
          />
          <Input
            label="Wrong deduction"
            type="number"
            min={0}
            step="0.5"
            placeholder="None"
            value={form.wrongDeduction}
            onChange={(e) =>
              setForm({ ...form, wrongDeduction: e.target.value })
            }
          />
        </div>

        <div>
          <Input
            label="Timeout score"
            type="number"
            min={0}
            step="0.5"
            value={form.timeoutScore}
            onChange={(e) =>
              setForm({ ...form, timeoutScore: e.target.value })
            }
          />
        </div>

        <label className="flex items-center gap-2 text-sm text-zinc-700">
          <input
            type="checkbox"
            checked={form.showResultImmediately}
            onChange={(e) =>
              setForm({ ...form, showResultImmediately: e.target.checked })
            }
            className="h-4 w-4 rounded border-zinc-300 text-indigo-600 focus:ring-indigo-500"
          />
          Show result immediately after submission
        </label>
      </div>
    </Modal>
  );
}

/* ------------------------------------------------------------ detail modal */

function ExamDetailModal({
  canEdit,
  isAdmin,
  exam,
  classes,
  onClose,
  onChange,
  onDeleteExam,
}: {
  canEdit: boolean;
  isAdmin?: boolean;
  exam: ExamDetail;
  classes: ClassOption[];
  onClose: () => void;
  onChange: (exam: ExamDetail) => void;
  onDeleteExam?: (examId: string) => void;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [pickerOpen, setPickerOpen] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const [bulkUploadOpen, setBulkUploadOpen] = useState(false);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [attemptFilter, setAttemptFilter] = useState<'ALL' | 'COMPLETED' | 'IN_PROGRESS' | 'UNFINISHED'>('ALL');
  const [attempts, setAttempts] = useState<AttemptRow[] | null>(null);
  const [attemptsLoading, setAttemptsLoading] = useState(false);
  const [confirmCancel, setConfirmCancel] = useState(false);
  const [editOpen, setEditOpen] = useState(false);
  const [deleteAttemptTarget, setDeleteAttemptTarget] = useState<AttemptRow | null>(null);
  const [deletingAttempt, setDeletingAttempt] = useState(false);
  const [confirmDeleteExam, setConfirmDeleteExam] = useState(false);
  const [deletingExam, setDeletingExam] = useState(false);
  const [inspectAttemptTarget, setInspectAttemptTarget] = useState<AttemptRow | null>(null);
  const { notify } = useToast();
  const isDraft = exam.status === 'DRAFT';

  function run(
    action: () => Promise<ExamDetail>,
    refreshOnDone: boolean,
    successMessage?: string,
  ) {
    setBusy(true);
    setError('');
    action()
      .then((updated) => {
        onChange(updated);
        if (successMessage) notify(successMessage);
        if (refreshOnDone) {
          // handled by parent refresh
        }
      })
      .catch((e) => {
        setError(e instanceof ApiError ? e.message : 'Request failed');
      })
      .finally(() => setBusy(false));
  }

  function loadAttempts() {
    if (attempts || attemptsLoading) return;
    setAttemptsLoading(true);
    apiFetch<AttemptRow[]>(`exams/${exam.id}/attempts`)
      .then((data) => setAttempts(data))
      .catch(() => {
        // non-fatal
      })
      .finally(() => setAttemptsLoading(false));
  }

  async function confirmDeleteAttempt() {
    if (!deleteAttemptTarget) return;
    setDeletingAttempt(true);
    try {
      await apiFetch(`attempts/${deleteAttemptTarget.id}`, { method: 'DELETE' });
      notify('Student attempt deleted successfully');
      setAttempts((prev) => (prev ? prev.filter((a) => a.id !== deleteAttemptTarget.id) : []));
      setDeleteAttemptTarget(null);
      if (exam._count) {
        onChange({
          ...exam,
          _count: {
            ...exam._count,
            attempts: Math.max(0, (exam._count.attempts ?? 1) - 1),
            questions: exam._count.questions ?? 0,
          },
        });
      }
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Failed to delete student attempt');
    } finally {
      setDeletingAttempt(false);
    }
  }

  async function handleDeleteExamInModal() {
    setDeletingExam(true);
    try {
      if (onDeleteExam) {
        onDeleteExam(exam.id);
      } else {
        await apiFetch(`exams/${exam.id}`, { method: 'DELETE' });
        notify('Exam and all associated data deleted successfully');
        onClose();
      }
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Failed to delete exam');
      setDeletingExam(false);
      setConfirmDeleteExam(false);
    }
  }

  function statusAction(
    status: 'LIVE' | 'COMPLETED' | 'CANCELLED',
    label: string,
    successMessage: string,
  ) {
    const danger = status === 'CANCELLED';
    return (
      <Button
        size="sm"
        variant={danger ? 'danger' : 'primary'}
        loading={busy}
        onClick={() => {
          if (danger) {
            setConfirmCancel(true);
            return;
          }
          run(
            status === 'LIVE'
              ? () => startExam(exam.id)
              : () => completeExam(exam.id),
            true,
            successMessage,
          );
        }}
      >
        {label}
      </Button>
    );
  }

  return (
    <Modal
      open
      title={exam.title}
      onClose={onClose}
      size="6xl"
      footer={
        <>
          {error && <ErrorBanner message={error} />}
          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="secondary"
              size="sm"
              onClick={() => setPreviewOpen(true)}
            >
              👁️ Preview exam
            </Button>
            {isDraft && canEdit && (
              <>
                <Button
                  variant="primary"
                  size="sm"
                  loading={busy}
                  onClick={() =>
                    run(() => publishExam(exam.id), true, 'Exam published')
                  }
                >
                  Publish
                </Button>
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => setEditOpen(true)}
                >
                  Edit details
                </Button>
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => setPickerOpen(true)}
                >
                  Manage questions
                </Button>
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => setImportOpen(true)}
                >
                  Import questions
                </Button>
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => setBulkUploadOpen(true)}
                >
                  📥 Bulk upload questions
                </Button>
              </>
            )}
            {exam.status === 'PUBLISHED' && canEdit && (
              <>
                {(exam._count?.attempts ?? 0) === 0 &&
                  statusAction('LIVE', 'Start exam', 'Exam is now live')}
                {statusAction(
                  'COMPLETED',
                  'Mark completed',
                  'Exam marked completed',
                )}
                {statusAction('CANCELLED', 'Cancel', 'Exam cancelled')}
              </>
            )}
            {exam.status === 'LIVE' && canEdit && (
              <>
                {statusAction(
                  'COMPLETED',
                  'Mark completed',
                  'Exam marked completed',
                )}
                {statusAction('CANCELLED', 'Cancel', 'Exam cancelled')}
              </>
            )}
            {exam.status === 'COMPLETED' && isAdmin && (
              <Button
                variant="secondary"
                size="sm"
                loading={busy}
                onClick={() =>
                  run(
                    () => uncompleteExam(exam.id),
                    true,
                    'Exam reopened / uncompleted successfully',
                  )
                }
              >
                ↩️ Reopen / Uncomplete Exam
              </Button>
            )}
            {canEdit && (
              <Button
                variant="danger"
                size="sm"
                loading={deletingExam}
                onClick={() => setConfirmDeleteExam(true)}
              >
                🗑️ Delete Exam
              </Button>
            )}
            <Button variant="secondary" size="sm" onClick={onClose}>
              Close
            </Button>
          </div>
        </>
      }
    >
      <div className="max-h-[70vh] space-y-4 overflow-y-auto pr-1">
        {error && <ErrorBanner message={error} />}

        <div className="flex flex-wrap gap-1.5">
          <Badge color={STATUS_COLORS[exam.status] ?? 'gray'}>
            {exam.status.replace('_', ' ')}
          </Badge>
          {exam.subject?.name && (
            <Badge color="indigo">
              {exam.subject.name} {exam.subject.code ? `(${exam.subject.code})` : ''}
            </Badge>
          )}
          {exam.class?.name && <Badge color="blue">{exam.class.name}</Badge>}
          {exam.classArm?.name && (
            <Badge color="gray">{exam.classArm.name}</Badge>
          )}
          {exam.term?.name && <Badge color="gray">{exam.term.name}</Badge>}
          {exam.session?.name && (
            <Badge color="gray">{exam.session.name}</Badge>
          )}
          {exam.school?.name && (
            <Badge color="gray">{exam.school.name}</Badge>
          )}
        </div>

        <dl className="grid grid-cols-2 gap-3 text-xs sm:grid-cols-4">
          <div className="rounded border border-zinc-100 bg-zinc-50/50 p-2 dark:border-zinc-800 dark:bg-zinc-800/40">
            <dt className="text-zinc-400">Duration</dt>
            <dd className="font-semibold text-zinc-900 dark:text-white">
              {exam.durationSeconds ?? exam.totalDurationSeconds ?? 0}s (
              {Math.round(
                (exam.durationSeconds ?? exam.totalDurationSeconds ?? 0) / 60,
              )}
              m)
            </dd>
          </div>
          <div className="rounded border border-zinc-100 bg-zinc-50/50 p-2 dark:border-zinc-800 dark:bg-zinc-800/40">
            <dt className="text-zinc-400">Per-question time</dt>
            <dd className="font-semibold text-zinc-900 dark:text-white">
              {exam.perQuestionTimeSeconds && exam.perQuestionTimeSeconds > 0
                ? `${exam.perQuestionTimeSeconds}s (Custom Fixed)`
                : (() => {
                    const questionList = exam.examQuestions ?? exam.questions ?? [];
                    const totalQCount = questionList.length || Number(exam._count?.questions ?? exam._count?.examQuestions ?? 0);
                    const examDuration = exam.durationSeconds ?? exam.totalDurationSeconds ?? 1800;
                    const calculatedPerQ = totalQCount > 0 ? Math.floor(examDuration / totalQCount) : 0;
                    return calculatedPerQ > 0 ? `${calculatedPerQ}s (Auto Synchronized)` : 'Auto Synchronized';
                  })()}
            </dd>
          </div>
          <div className="rounded border border-zinc-100 bg-zinc-50/50 p-2 dark:border-zinc-800 dark:bg-zinc-800/40">
            <dt className="text-zinc-400">Pass mark</dt>
            <dd className="font-semibold text-zinc-900 dark:text-white">
              {exam.passMark != null ? `${exam.passMark}%` : '50% (Default)'}
            </dd>
          </div>
          <div className="rounded border border-zinc-100 bg-zinc-50/50 p-2 dark:border-zinc-800 dark:bg-zinc-800/40">
            <dt className="text-zinc-400">Marks / Correct</dt>
            <dd className="font-semibold text-emerald-600 dark:text-emerald-400">
              {exam.correctScore != null ? `${exam.correctScore} marks` : '1.0 (Default)'}
            </dd>
          </div>
          <div className="rounded border border-zinc-100 bg-zinc-50/50 p-2 dark:border-zinc-800 dark:bg-zinc-800/40">
            <dt className="text-zinc-400">Wrong deduction</dt>
            <dd className="font-semibold text-zinc-900 dark:text-white">
              {exam.wrongDeduction != null ? `-${exam.wrongDeduction} marks` : '0 (No penalty)'}
            </dd>
          </div>
          <div className="rounded border border-zinc-100 bg-zinc-50/50 p-2 dark:border-zinc-800 dark:bg-zinc-800/40">
            <dt className="text-zinc-400">Timeout penalty</dt>
            <dd className="font-semibold text-zinc-900 dark:text-white">
              {exam.timeoutScore != null ? `${exam.timeoutScore} marks` : '0 (Zero mark)'}
            </dd>
          </div>
          <div className="rounded border border-zinc-100 bg-zinc-50/50 p-2 dark:border-zinc-800 dark:bg-zinc-800/40">
            <dt className="text-zinc-400">Shuffle questions</dt>
            <dd className="font-semibold text-zinc-900 dark:text-white">
              {exam.shuffleQuestions ? 'Enabled ✓' : 'No'}
            </dd>
          </div>
          <div className="rounded border border-zinc-100 bg-zinc-50/50 p-2 dark:border-zinc-800 dark:bg-zinc-800/40">
            <dt className="text-zinc-400">Shuffle options</dt>
            <dd className="font-semibold text-zinc-900 dark:text-white">
              {exam.shuffleOptions ? 'Enabled ✓' : 'No'}
            </dd>
          </div>
        </dl>

        {/* Exam Access Password Viewer */}
        <ExamPasswordViewer password={exam.accessPassword} />

        {/* SYSTEM EXAM TIMING & ALLOCATION */}
        {(() => {
          const questionList = exam.examQuestions ?? exam.questions ?? [];
          const totalQCount = questionList.length || Number(exam._count?.questions ?? exam._count?.examQuestions ?? 0);
          const examDuration = exam.durationSeconds ?? exam.totalDurationSeconds ?? 1800;
          const calculatedPerQ = totalQCount > 0 ? Math.floor(examDuration / totalQCount) : 0;

          return (
            <div className="rounded-2xl border border-indigo-200 dark:border-indigo-900/60 bg-gradient-to-r from-indigo-50/70 via-purple-50/40 to-slate-50 dark:from-indigo-950/40 dark:via-purple-950/20 dark:to-zinc-900/50 p-4 space-y-3 shadow-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="text-sm">⏱️</span>
                  <span className="text-xs font-black uppercase tracking-wider text-indigo-950 dark:text-indigo-200">
                    System Exam Timing &amp; Allocation
                  </span>
                </div>
                <span className="rounded-full bg-emerald-100 dark:bg-emerald-950/80 px-2.5 py-0.5 text-[11px] font-bold text-emerald-800 dark:text-emerald-300 border border-emerald-300 dark:border-emerald-800 flex items-center gap-1">
                  <span>✓</span> Synchronized System Timing
                </span>
              </div>

              <div className="grid grid-cols-2 gap-3 text-xs sm:grid-cols-4">
                <div className="rounded-xl border border-zinc-200/80 dark:border-zinc-800 bg-white/90 dark:bg-zinc-900/90 p-3 shadow-xs">
                  <span className="text-zinc-500 dark:text-slate-400 block text-[11px] font-medium">Total Exam Duration:</span>
                  <strong className="text-sm text-zinc-900 dark:text-slate-100 font-extrabold block mt-0.5">
                    {Math.round(examDuration / 60)} mins ({examDuration}s)
                  </strong>
                </div>

                <div className="rounded-xl border border-zinc-200/80 dark:border-zinc-800 bg-white/90 dark:bg-zinc-900/90 p-3 shadow-xs">
                  <span className="text-zinc-500 dark:text-slate-400 block text-[11px] font-medium">Attached Questions:</span>
                  <strong className="text-sm text-zinc-900 dark:text-slate-100 font-extrabold block mt-0.5">
                    {totalQCount} question{totalQCount === 1 ? '' : 's'}
                  </strong>
                </div>

                <div className="rounded-xl border border-indigo-200 dark:border-indigo-800/80 bg-indigo-50/90 dark:bg-indigo-950/80 p-3 shadow-xs">
                  <span className="text-indigo-800 dark:text-indigo-300 block text-[11px] font-bold">Calculated Time / Question:</span>
                  <strong className="text-sm text-indigo-900 dark:text-indigo-100 font-black block mt-0.5">
                    {calculatedPerQ > 0 ? `${calculatedPerQ} seconds` : '—'}
                  </strong>
                </div>

                <div className="rounded-xl border border-zinc-200/80 dark:border-zinc-800 bg-white/90 dark:bg-zinc-900/90 p-3 shadow-xs">
                  <span className="text-zinc-500 dark:text-slate-400 block text-[11px] font-medium">Total Allocation:</span>
                  <strong className="text-sm text-zinc-900 dark:text-slate-100 font-extrabold block mt-0.5">
                    {examDuration}s ({(examDuration / 60).toFixed(2)} mins)
                  </strong>
                </div>
              </div>
            </div>
          );
        })()}

        {Boolean(exam.speedBonusEnabled) ? (() => {
          const normalizedTiers = parseSpeedBonusTiers(exam.speedBonusTiers);
          if (normalizedTiers.length === 0) return null;

          return (
            <div className="rounded-2xl border border-amber-300 dark:border-amber-900/60 bg-amber-50/60 dark:bg-amber-950/30 p-4 space-y-3 shadow-xs">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="text-base">⚡</span>
                  <span className="text-xs font-bold uppercase tracking-wider text-amber-900 dark:text-amber-300">
                    Cognitive Fluency &amp; Speed Bonus Marks (TCFA Principle)
                  </span>
                </div>
                <span className="rounded-full bg-amber-100 dark:bg-amber-900/50 px-2.5 py-0.5 text-[11px] font-bold text-amber-800 dark:text-amber-300 border border-amber-300 dark:border-amber-700">
                  Active
                </span>
              </div>
              <p className="text-xs text-zinc-600 dark:text-zinc-400">
                Awards sequential additional marks for correct answers completed within specific time thresholds:
              </p>
              <div className="flex flex-wrap gap-2">
                {normalizedTiers.map((tier, idx) => (
                  <span
                    key={idx}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-white dark:bg-zinc-800 px-3 py-1.5 text-xs font-bold text-zinc-800 dark:text-zinc-200 shadow-sm border border-amber-200 dark:border-zinc-700"
                  >
                    <span className="text-zinc-500 dark:text-zinc-400">≤ {tier.secondsThreshold}s:</span>
                    <span className="text-emerald-600 dark:text-emerald-400 font-black">
                      +{tier.bonusMarks} marks
                    </span>
                  </span>
                ))}
              </div>
            </div>
          );
        })() : null}

        {exam.description && (
          <p className="text-sm text-zinc-600 dark:text-zinc-300">{exam.description}</p>
        )}

        <div>
          <p className="mb-2 text-sm font-semibold text-zinc-900 dark:text-white">
            Questions ({exam._count?.questions ?? exam._count?.examQuestions ?? 0}) · Total Marks:{' '}
            {Number(exam.totalMarks ?? 0)}
          </p>
          {(exam.examQuestions ?? exam.questions ?? []).length === 0 ? (
            <EmptyState
              title="No questions yet"
              description="Add questions or import them from another exam."
            />
          ) : (
            <ul className="divide-y divide-zinc-100 rounded-lg border border-zinc-200 dark:divide-zinc-800 dark:border-zinc-800">
              {(() => {
                const questionList = exam.examQuestions ?? exam.questions ?? [];
                const totalQCount = questionList.length || Number(exam._count?.questions ?? exam._count?.examQuestions ?? 1);
                const examDuration = exam.durationSeconds ?? exam.totalDurationSeconds ?? 1800;
                const calculatedPerQ = Math.floor(examDuration / Math.max(1, totalQCount));
                const defaultExamPerQ = exam.perQuestionTimeSeconds && exam.perQuestionTimeSeconds > 0
                  ? exam.perQuestionTimeSeconds
                  : calculatedPerQ > 0
                    ? calculatedPerQ
                    : 60;

                return questionList.map((row, idx) => {
                  const qText = row.question?.text ?? row.questionText ?? 'Question';
                  const qDiff = row.question?.difficulty ?? row.difficultyLevel ?? 'MEDIUM';
                  const rawMarks = Number(row.marks ?? row.question?.marks ?? 1);
                  const multiplier = Number(exam.correctScore ?? 1);
                  const qMarks = rawMarks * multiplier;
                  const qCustomTime = exam.perQuestionTimers && row.timeLimitSeconds && row.timeLimitSeconds > 0
                    ? row.timeLimitSeconds
                    : (row.question?.timeLimitSeconds && exam.perQuestionTimers ? row.question.timeLimitSeconds : null);
                  const qTime = qCustomTime ?? defaultExamPerQ;
                  const seq = row.sequenceOrder ?? (idx + 1);
                  const optA = row.optionA ?? (row.question as unknown as Record<string, string>)?.optionA;
                  const optB = row.optionB ?? (row.question as unknown as Record<string, string>)?.optionB;
                  const optC = row.optionC ?? (row.question as unknown as Record<string, string>)?.optionC;
                  const optD = row.optionD ?? (row.question as unknown as Record<string, string>)?.optionD;
                  const ans = row.correctAnswer ?? (row.question as unknown as Record<string, string>)?.correctAnswer;

                  return (
                    <li key={row.id ?? idx} className="p-3.5 hover:bg-zinc-50/60 transition dark:hover:bg-zinc-800/40">
                      <div className="flex items-start gap-3">
                        <span className="mt-0.5 shrink-0 rounded bg-zinc-100 px-2 py-0.5 text-xs font-bold text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300">
                          Q{seq}
                        </span>
                        <div className="min-w-0 flex-1 space-y-2">
                          <p className="text-sm font-medium text-zinc-900 dark:text-slate-100">{qText}</p>

                          {(optA || optB) && (
                            <div className="grid grid-cols-1 gap-1 text-xs sm:grid-cols-2">
                              {optA && (
                                <div className={`rounded px-2.5 py-1.5 border ${ans === 'A' ? 'border-emerald-500 bg-emerald-50 font-bold text-emerald-950 dark:bg-emerald-950/60 dark:text-emerald-200' : 'border-zinc-200 bg-zinc-50 dark:border-zinc-800 dark:bg-zinc-800/40'}`}>
                                  A. {optA} {ans === 'A' ? '✓' : ''}
                                </div>
                              )}
                              {optB && (
                                <div className={`rounded px-2.5 py-1.5 border ${ans === 'B' ? 'border-emerald-500 bg-emerald-50 font-bold text-emerald-950 dark:bg-emerald-950/60 dark:text-emerald-200' : 'border-zinc-200 bg-zinc-50 dark:border-zinc-800 dark:bg-zinc-800/40'}`}>
                                  B. {optB} {ans === 'B' ? '✓' : ''}
                                </div>
                              )}
                              {optC && (
                                <div className={`rounded px-2.5 py-1.5 border ${ans === 'C' ? 'border-emerald-500 bg-emerald-50 font-bold text-emerald-950 dark:bg-emerald-950/60 dark:text-emerald-200' : 'border-zinc-200 bg-zinc-50 dark:border-zinc-800 dark:bg-zinc-800/40'}`}>
                                  C. {optC} {ans === 'C' ? '✓' : ''}
                                </div>
                              )}
                              {optD && (
                                <div className={`rounded px-2.5 py-1.5 border ${ans === 'D' ? 'border-emerald-500 bg-emerald-50 font-bold text-emerald-950 dark:bg-emerald-950/60 dark:text-emerald-200' : 'border-zinc-200 bg-zinc-50 dark:border-zinc-800 dark:bg-zinc-800/40'}`}>
                                  D. {optD} {ans === 'D' ? '✓' : ''}
                                </div>
                              )}
                            </div>
                          )}

                          <div className="flex flex-wrap items-center gap-2 text-xs text-zinc-400">
                            <span className="rounded bg-zinc-100 px-1.5 py-0.5 font-semibold text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300">
                              Difficulty: {qDiff}
                            </span>
                            <span>·</span>
                            <span>{qMarks} mark{qMarks === 1 ? '' : 's'}</span>
                            <span>·</span>
                            <span>{qTime}s timer{qCustomTime ? ' (custom)' : ''}</span>
                            {ans && (
                              <>
                                <span>·</span>
                                <span className="font-semibold text-emerald-600 dark:text-emerald-400">
                                  Answer: {ans}
                                </span>
                              </>
                            )}
                          </div>
                        </div>
                      </div>
                    </li>
                  );
                });
              })()}
            </ul>
          )}
        </div>

        <div>
          <div className="mb-2 flex items-center justify-between">
            <p className="text-sm font-bold text-zinc-900 dark:text-white">Student Attempts & Status</p>
            {attempts !== null && attempts.length > 0 && (
              <div className="flex gap-1 text-xs">
                {(['ALL', 'COMPLETED', 'IN_PROGRESS', 'UNFINISHED'] as const).map((st) => (
                  <button
                    key={st}
                    type="button"
                    onClick={() => setAttemptFilter(st)}
                    className={`px-2 py-0.5 rounded text-[11px] font-semibold transition ${attemptFilter === st ? 'bg-indigo-600 text-white' : 'bg-zinc-100 text-zinc-600 hover:bg-zinc-200 dark:bg-zinc-800 dark:text-zinc-300'}`}
                  >
                    {st === 'ALL' ? 'All' : st === 'COMPLETED' ? 'Completed' : st === 'IN_PROGRESS' ? 'In Progress' : 'Unfinished / Timed Out'}
                  </button>
                ))}
              </div>
            )}
          </div>
          {attemptsLoading ? (
            <LoadingRow label="Loading attempts…" />
          ) : attempts === null ? (
            <Button variant="secondary" size="sm" onClick={loadAttempts}>
              Load attempts
            </Button>
          ) : attempts.length === 0 ? (
            <p className="text-sm text-zinc-500 dark:text-zinc-400">No attempts logged for this exam yet.</p>
          ) : (
            <ul className="divide-y divide-zinc-100 rounded-lg border border-zinc-200 dark:divide-zinc-800 dark:border-zinc-800">
              {attempts
                .filter((a) => {
                  if (attemptFilter === 'ALL') return true;
                  if (attemptFilter === 'COMPLETED') return a.status === 'COMPLETED';
                  if (attemptFilter === 'IN_PROGRESS') return a.status === 'IN_PROGRESS';
                  if (attemptFilter === 'UNFINISHED') return a.status === 'TIMED_OUT' || a.status === 'ABANDONED';
                  return true;
                })
                .map((attempt) => {
                  const badgeColor = attempt.status === 'COMPLETED' ? 'green' : attempt.status === 'IN_PROGRESS' ? 'blue' : 'red';
                  const badgeText = attempt.status === 'COMPLETED' ? 'Completed' : attempt.status === 'IN_PROGRESS' ? 'In Progress (Active)' : 'Unfinished / Timed Out';

                  return (
                    <li key={attempt.id} className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between px-4 py-3.5 hover:bg-zinc-50/70 dark:hover:bg-zinc-800/40 transition-colors">
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="text-sm font-bold text-zinc-900 dark:text-white">
                            {attempt.student.firstName} {attempt.student.lastName}
                          </span>
                          <Badge color={badgeColor}>
                            {badgeText}
                          </Badge>
                        </div>
                        {attempt.student.email && (
                          <span className="text-xs font-medium text-zinc-500 dark:text-zinc-400">({attempt.student.email})</span>
                        )}
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-xs font-bold text-zinc-800 dark:text-zinc-200">
                          Score:{' '}
                          {Math.min(
                            Number(attempt.totalMarks) || 100,
                            Number(
                              (
                                Number(attempt.totalMarksObtained) +
                                Number(attempt.totalSpeedBonus ?? 0)
                              ).toFixed(2),
                            ),
                          )}{' '}
                          / {Number(attempt.totalMarks)}
                        </span>
                        <Button
                          size="sm"
                          variant="secondary"
                          onClick={() => setInspectAttemptTarget(attempt)}
                        >
                          👁️ Inspect & Stopping Point
                        </Button>
                        {canEdit && (
                          <Button
                            size="sm"
                            variant="danger"
                            onClick={() => setDeleteAttemptTarget(attempt)}
                          >
                            🗑️ Delete Attempt
                          </Button>
                        )}
                      </div>
                    </li>
                  );
                })}
            </ul>
          )}
        </div>

        <p className="text-xs text-zinc-400">
          Created {new Date(exam.createdAt).toLocaleString()}
          {exam.createdBy &&
            ` by ${exam.createdBy.firstName} ${exam.createdBy.lastName}`}
          {exam.approvedAt &&
            ` · approved ${new Date(exam.approvedAt).toLocaleString()}`}
        </p>
      </div>

      {previewOpen && (
        <ExamPreviewModal
          exam={exam}
          onClose={() => setPreviewOpen(false)}
        />
      )}

      {pickerOpen && (
        <QuestionsManagerModal
          exam={exam}
          onClose={() => setPickerOpen(false)}
          onChanged={(updated) => {
            onChange(updated);
          }}
        />
      )}

      {importOpen && (
        <ImportQuestionsModal
          exam={exam}
          onClose={() => setImportOpen(false)}
          onImported={(updated) => {
            setImportOpen(false);
            onChange(updated);
            notify('Questions imported');
          }}
        />
      )}

      {bulkUploadOpen && (
        <BulkUploadQuestionsModal
          examId={exam.id}
          examTitle={exam.title}
          totalMarks={Number(exam.totalMarks ?? 100)}
          onClose={() => setBulkUploadOpen(false)}
          onImported={() => {
            apiFetch<ExamDetail>(`exams/${exam.id}`)
              .then((updated) => onChange(updated))
              .catch(() => {});
            notify('Questions uploaded');
          }}
        />
      )}

      {editOpen && (
        <EditExamModal
          exam={exam}
          classes={classes}
          onClose={() => setEditOpen(false)}
          onSaved={(updated) => {
            setEditOpen(false);
            const merged: ExamDetail = {
              ...exam,
              ...updated,
              questions: updated.questions && updated.questions.length > 0
                ? updated.questions
                : (exam.questions ?? exam.examQuestions ?? []),
              examQuestions: updated.examQuestions && updated.examQuestions.length > 0
                ? updated.examQuestions
                : (exam.examQuestions ?? exam.questions ?? []),
              _count: updated._count ?? exam._count,
            };
            onChange(merged);
            notify('Exam updated');
            apiFetch<ExamDetail>(`exams/${exam.id}`)
              .then((fresh) => {
                if (fresh) onChange(fresh);
              })
              .catch(() => {});
          }}
        />
      )}

      <ConfirmDialog
        open={confirmCancel}
        title="Cancel exam"
        message={`This will permanently stop "${exam.title}". Students will no longer be able to take it, and the exam cannot be reopened.`}
        confirmLabel="Cancel exam"
        danger
        loading={busy}
        onConfirm={() => {
          setConfirmCancel(false);
          run(
            () => cancelExam(exam.id),
            true,
            'Exam cancelled',
          );
        }}
        onCancel={() => setConfirmCancel(false)}
      />

      {confirmDeleteExam && (
        <ConfirmDialog
          open
          title={`Delete Exam · ${exam.title}`}
          message={`Are you sure you want to permanently delete "${exam.title}" (${exam.status})? This will delete all questions, student attempts, cognitive results, and reports for this exam. This action cannot be undone.`}
          confirmLabel="Delete Exam"
          danger
          loading={deletingExam}
          onConfirm={() => void handleDeleteExamInModal()}
          onCancel={() => setConfirmDeleteExam(false)}
        />
      )}

      {deleteAttemptTarget && (
        <ConfirmDialog
          open
          title="Delete Student Attempt"
          message={`Are you sure you want to delete the exam attempt for ${deleteAttemptTarget.student.firstName} ${deleteAttemptTarget.student.lastName}? This will delete all their recorded answers, response telemetry, and cognitive score for this exam.`}
          confirmLabel="Delete Attempt"
          danger
          loading={deletingAttempt}
          onConfirm={() => void confirmDeleteAttempt()}
          onCancel={() => setDeleteAttemptTarget(null)}
        />
      )}

      {inspectAttemptTarget && (
        <StudentAttemptInspectModal
          attemptId={inspectAttemptTarget.id}
          studentName={`${inspectAttemptTarget.student.firstName} ${inspectAttemptTarget.student.lastName}`}
          examTitle={exam.title}
          onClose={() => setInspectAttemptTarget(null)}
        />
      )}
    </Modal>
  );
}

/* ------------------------------------------- student attempt inspect modal */

interface InspectReviewAnswer {
  id: string;
  questionId: string;
  sequenceOrder: number;
  selectedAnswer: string | null;
  isAnswered: boolean;
  isCorrect: boolean;
  timedOut: boolean;
  marksAwarded?: number;
  speedBonusAwarded?: number;
  timeTakenSeconds: number | null;
  responseTimeMs: number | null;
  questionText?: string | null;
  optionA?: string | null;
  optionB?: string | null;
  optionC?: string | null;
  optionD?: string | null;
  correctAnswer?: string | null;
  question?: {
    id?: string;
    questionText?: string;
    optionA?: string | null;
    optionB?: string | null;
    optionC?: string | null;
    optionD?: string | null;
    correctAnswer?: string | null;
    explanation?: string | null;
    marks?: number;
    timeLimitSeconds?: number | null;
    difficultyLevel?: string;
  };
}

interface InspectReviewData {
  id: string;
  examId: string;
  status: string;
  startedAt: string | null;
  submittedAt: string | null;
  totalAnswered: number;
  totalCorrect: number;
  totalTimeouts: number;
  totalMarksObtained: number | string;
  totalSpeedBonus?: number | string;
  totalMarks: number | string;
  accuracyScore: number | string;
  totalTimeSpentSeconds: number;
  student?: {
    id: string;
    firstName: string;
    lastName: string;
    email?: string | null;
  };
  exam: {
    id?: string;
    title: string;
    durationSeconds?: number;
    perQuestionTimeSeconds?: number | null;
    totalMarks?: number | string;
    correctScore?: number | string | null;
    wrongDeduction?: number | string | null;
    timeoutScore?: number | string | null;
    subject?: { name: string };
    class?: { name: string };
  };
  cognitiveResult?: {
    accuracy: number;
    fluencyLevel: string;
    speedSeconds: number;
    efficiency: number;
    consistency: number;
    fluencyScore: number;
    computedAt: string;
  } | null;
  answers: InspectReviewAnswer[];
}

function StudentAttemptInspectModal({
  attemptId,
  studentName,
  examTitle,
  onClose,
}: {
  attemptId: string;
  studentName: string;
  examTitle: string;
  onClose: () => void;
}) {
  const [data, setData] = useState<InspectReviewData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [filter, setFilter] = useState<'ALL' | 'ANSWERED' | 'TIMED_OUT' | 'UNANSWERED'>('ALL');

  useEffect(() => {
    apiFetch<InspectReviewData>(`attempts/${attemptId}/review`)
      .then((res) => setData(res))
      .catch((e) => setError(e instanceof ApiError ? e.message : 'Failed to load student attempt review'))
      .finally(() => setLoading(false));
  }, [attemptId]);

  const totalQuestions = data?.answers?.length ?? 0;
  const answeredList = data?.answers?.filter((a) => a.isAnswered) ?? [];
  const timedOutList = data?.answers?.filter((a) => a.timedOut) ?? [];
  const unansweredList = data?.answers?.filter((a) => !a.isAnswered && !a.timedOut) ?? [];
  const completedCount = answeredList.length + timedOutList.length;

  const lastActiveSeq = Math.max(
    0,
    ...answeredList.map((a) => a.sequenceOrder),
    ...timedOutList.map((a) => a.sequenceOrder),
  );
  const stoppingQuestionSeq = totalQuestions > 0 ? Math.min(totalQuestions, lastActiveSeq + 1) : 0;
  const isAllDone = data?.status === 'COMPLETED' || (totalQuestions > 0 && completedCount === totalQuestions);

  const filteredAnswers = (data?.answers ?? []).filter((a) => {
    if (filter === 'ALL') return true;
    if (filter === 'ANSWERED') return a.isAnswered;
    if (filter === 'TIMED_OUT') return a.timedOut;
    if (filter === 'UNANSWERED') return !a.isAnswered && !a.timedOut;
    return true;
  });

  return (
    <Modal
      open
      title={`Student Assessment Inspection · ${studentName}`}
      onClose={onClose}
      size="6xl"
      footer={
        <Button variant="secondary" size="sm" onClick={onClose}>
          Close Inspection
        </Button>
      }
    >
      <div className="max-h-[75vh] space-y-5 overflow-y-auto pr-1">
        {loading ? (
          <LoadingRow label="Loading student assessment questions, answers, and stopping telemetry…" />
        ) : error ? (
          <ErrorBanner message={error} />
        ) : !data ? (
          <EmptyState title="No attempt data" description="Unable to load question telemetry for this student attempt." />
        ) : (
          <>
            {/* Context & Metadata Bar */}
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-zinc-200 bg-zinc-50/80 p-4 dark:border-zinc-800 dark:bg-zinc-800/40">
              <div>
                <h3 className="text-base font-extrabold text-zinc-900 dark:text-white">
                  {studentName}
                </h3>
                <p className="text-xs font-semibold text-zinc-500 dark:text-zinc-400">
                  {examTitle} {data.exam?.subject?.name ? `· ${data.exam.subject.name}` : ''} {data.exam?.class?.name ? `· ${data.exam.class.name}` : ''}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <Badge
                  color={
                    data.status === 'COMPLETED'
                      ? 'green'
                      : data.status === 'IN_PROGRESS'
                      ? 'blue'
                      : 'red'
                  }
                >
                  {data.status.replace('_', ' ')}
                </Badge>
                {data.startedAt && (
                  <span className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
                    Started: {new Date(data.startedAt).toLocaleTimeString()}
                  </span>
                )}
                {data.submittedAt && (
                  <span className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
                    Submitted: {new Date(data.submittedAt).toLocaleTimeString()}
                  </span>
                )}
              </div>
            </div>

            {/* Stopping Point Diagnostic Banner */}
            {data.status === 'IN_PROGRESS' ? (
              <div className="rounded-2xl border border-amber-200 bg-amber-50/90 p-5 shadow-xs dark:border-amber-900/50 dark:bg-amber-950/40">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <div className="flex items-start gap-3">
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-500 text-xl font-bold text-white shadow-xs">
                      ⏸️
                    </div>
                    <div>
                      <h4 className="text-sm font-extrabold text-amber-950 dark:text-amber-200">
                        Student is Currently Stopped at Question #{stoppingQuestionSeq} of {totalQuestions}
                      </h4>
                      <p className="mt-0.5 text-xs font-semibold text-amber-800 dark:text-amber-300">
                        {completedCount} of {totalQuestions} questions completed ({totalQuestions > 0 ? Math.round((completedCount / totalQuestions) * 100) : 0}%) · {unansweredList.length} question(s) pending in queue
                      </p>
                    </div>
                  </div>
                  <div className="w-full sm:w-48">
                    <ProgressBar
                      value={completedCount}
                      max={Math.max(1, totalQuestions)}
                      tone="warning"
                    />
                  </div>
                </div>
                <div className="mt-3 rounded-xl bg-amber-100/70 p-3 text-xs font-medium text-amber-950 dark:bg-amber-900/30 dark:text-amber-200">
                  <strong>Teacher Action:</strong> This student is in the middle of taking the exam or has paused. They last completed Question #{lastActiveSeq} and are currently on <strong>Question #{stoppingQuestionSeq}</strong>. You can call their attention or remind them in class to resume and complete their assessment.
                </div>
              </div>
            ) : data.status === 'TIMED_OUT' || data.status === 'ABANDONED' ? (
              <div className="rounded-2xl border border-rose-200 bg-rose-50/90 p-5 shadow-xs dark:border-rose-900/50 dark:bg-rose-950/40">
                <div className="flex items-start gap-3">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-rose-500 text-xl font-bold text-white shadow-xs">
                    ⏱️
                  </div>
                  <div>
                    <h4 className="text-sm font-extrabold text-rose-950 dark:text-rose-200">
                      Assessment Incomplete · Stopped at Question #{stoppingQuestionSeq} of {totalQuestions}
                    </h4>
                    <p className="mt-0.5 text-xs font-semibold text-rose-800 dark:text-rose-300">
                      The attempt ended with {unansweredList.length} unanswered question(s) remaining. Total time spent: {data.totalTimeSpentSeconds}s. Score: {Math.min(Number(data.totalMarks) || 100, Number((Number(data.totalMarksObtained) + Number(data.totalSpeedBonus ?? 0)).toFixed(2)))} / {Number(data.totalMarks)} marks.
                    </p>
                  </div>
                </div>
              </div>
            ) : (
              <div className="rounded-2xl border border-emerald-200 bg-emerald-50/90 p-5 shadow-xs dark:border-emerald-900/50 dark:bg-emerald-950/40">
                <div className="flex items-start gap-3">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-500 text-xl font-bold text-white shadow-xs">
                    ✓
                  </div>
                  <div>
                    <h4 className="text-sm font-extrabold text-emerald-950 dark:text-emerald-200">
                      Assessment Completed · All {totalQuestions} Questions Processed
                    </h4>
                    <p className="mt-0.5 text-xs font-semibold text-emerald-800 dark:text-emerald-300">
                      Final Score: {Math.min(Number(data.totalMarks) || 100, Number((Number(data.totalMarksObtained) + Number(data.totalSpeedBonus ?? 0)).toFixed(2)))} / {Number(data.totalMarks)} marks ({data.accuracyScore}% accuracy) · Total Time: {data.totalTimeSpentSeconds}s · Fluency: {data.cognitiveResult?.fluencyLevel ?? 'STANDARD'}
                    </p>
                  </div>
                </div>
              </div>
            )}

            {/* Telemetry Stats Grid */}
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-7 text-center">
              <div className="rounded-2xl border border-zinc-200 bg-white p-3.5 shadow-xs dark:border-zinc-800 dark:bg-zinc-800/60">
                <p className="text-[11px] font-bold uppercase tracking-wider text-zinc-400">Questions</p>
                <p className="mt-1 text-xl font-black text-zinc-900 dark:text-white">{completedCount} / {totalQuestions}</p>
                <span className="text-[10px] text-zinc-400">{answeredList.length} answered · {timedOutList.length} timed out</span>
              </div>
              <div className="rounded-2xl border border-indigo-100 bg-indigo-50/50 p-3.5 shadow-xs dark:border-indigo-900/30 dark:bg-indigo-950/30">
                <p className="text-[11px] font-bold uppercase tracking-wider text-indigo-600 dark:text-indigo-400">Knowledge Score</p>
                <p className="mt-1 text-xl font-black text-indigo-700 dark:text-indigo-300">
                  {parseFloat((Number(data.totalMarksObtained) || 0).toFixed(2))}
                </p>
                <span className="text-[10px] text-indigo-400/80">Academic knowledge</span>
              </div>
              <div className="rounded-2xl border border-amber-100 bg-amber-50/50 p-3.5 shadow-xs dark:border-amber-900/30 dark:bg-amber-950/30">
                <p className="text-[11px] font-bold uppercase tracking-wider text-amber-600 dark:text-amber-400">Speed Score</p>
                <p className="mt-1 text-xl font-black text-amber-700 dark:text-amber-300">
                  +{parseFloat((Number(data.totalSpeedBonus) || 0).toFixed(2))} pts
                </p>
                <span className="text-[10px] text-amber-500/80">Pacing &amp; fluency</span>
              </div>
              <div className="rounded-2xl border border-emerald-100 bg-emerald-50/50 p-3.5 shadow-xs dark:border-emerald-900/30 dark:bg-emerald-950/30">
                <p className="text-[11px] font-bold uppercase tracking-wider text-emerald-600 dark:text-emerald-400">Final TCFA Score</p>
                <p className="mt-1 text-xl font-black text-emerald-700 dark:text-emerald-300">
                  {Math.min(Number(data.totalMarks) || 100, Number((Number(data.totalMarksObtained) + Number(data.totalSpeedBonus ?? 0)).toFixed(2)))} / {Number(data.totalMarks)}
                </p>
                <span className="text-[10px] text-emerald-500/80">Knowledge + Speed</span>
              </div>
              <div className="rounded-2xl border border-blue-100 bg-blue-50/50 p-3.5 shadow-xs dark:border-blue-900/30 dark:bg-blue-950/30">
                <p className="text-[11px] font-bold uppercase tracking-wider text-blue-600 dark:text-blue-400">Accuracy</p>
                <p className="mt-1 text-xl font-black text-blue-700 dark:text-blue-300">
                  {Math.round(Number(data.accuracyScore))}%
                </p>
                <span className="text-[10px] text-blue-400/80">{data.totalCorrect} correct</span>
              </div>
              <div className="rounded-2xl border border-rose-100 bg-rose-50/50 p-3.5 shadow-xs dark:border-rose-900/30 dark:bg-rose-950/30">
                <p className="text-[11px] font-bold uppercase tracking-wider text-rose-600 dark:text-rose-400">Wrong Deduct</p>
                <p className="mt-1 text-xl font-black text-rose-700 dark:text-rose-300">
                  {(() => {
                    const incorrectCount = Math.max(0, (data.totalAnswered ?? answeredList.length) - data.totalCorrect);
                    const wDeduct = Number(data.exam?.wrongDeduction ?? 0);
                    const totalDeduct = Number((incorrectCount * wDeduct).toFixed(2));
                    return totalDeduct > 0 ? `-${totalDeduct}` : '0';
                  })()}
                </p>
                <span className="text-[10px] text-rose-500/80">
                  {data.exam?.wrongDeduction ? `-${data.exam.wrongDeduction}/wrong` : '0 penalty'}
                </span>
              </div>
              <div className="rounded-2xl border border-purple-100 bg-purple-50/50 p-3.5 shadow-xs dark:border-purple-900/30 dark:bg-purple-950/30">
                <p className="text-[11px] font-bold uppercase tracking-wider text-purple-600 dark:text-purple-400">Fluency Level</p>
                <p className="mt-1 text-lg font-black text-purple-700 dark:text-purple-300 truncate">
                  {data.cognitiveResult?.fluencyLevel ?? 'PROFICIENT'}
                </p>
                <span className="text-[10px] text-purple-400/80">
                  {data.cognitiveResult?.speedSeconds ? `${data.cognitiveResult.speedSeconds.toFixed(1)}s avg` : `${data.totalTimeSpentSeconds}s total`}
                </span>
              </div>
            </div>

            {/* Questions Inspection List */}
            <div className="space-y-3">
              <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between border-b border-zinc-200 pb-3 dark:border-zinc-800">
                <div>
                  <h4 className="text-sm font-extrabold text-zinc-900 dark:text-white">
                    Detailed Question Telemetry & Answer Log
                  </h4>
                  <p className="text-xs text-zinc-500 dark:text-zinc-400">
                    Review each question, student response, option choices, time taken, and stopping position.
                  </p>
                </div>
                <div className="flex flex-wrap gap-1.5 text-xs">
                  {(['ALL', 'ANSWERED', 'TIMED_OUT', 'UNANSWERED'] as const).map((fKey) => {
                    const count =
                      fKey === 'ALL'
                        ? totalQuestions
                        : fKey === 'ANSWERED'
                        ? answeredList.length
                        : fKey === 'TIMED_OUT'
                        ? timedOutList.length
                        : unansweredList.length;
                    return (
                      <button
                        key={fKey}
                        type="button"
                        onClick={() => setFilter(fKey)}
                        className={`rounded-lg px-3 py-1 text-xs font-bold transition-all ${
                          filter === fKey
                            ? 'bg-indigo-600 text-white shadow-xs'
                            : 'bg-zinc-100 text-zinc-600 hover:bg-zinc-200 dark:bg-zinc-800 dark:text-zinc-300 dark:hover:bg-zinc-700'
                        }`}
                      >
                        {fKey === 'ALL'
                          ? `All (${count})`
                          : fKey === 'ANSWERED'
                          ? `Answered (${count})`
                          : fKey === 'TIMED_OUT'
                          ? `Timed Out (${count})`
                          : `Unanswered (${count})`}
                      </button>
                    );
                  })}
                </div>
              </div>

              {filteredAnswers.length === 0 ? (
                <div className="py-8 text-center text-sm font-medium text-zinc-400">
                  No questions match the selected filter.
                </div>
              ) : (
                <div className="space-y-3.5">
                  {filteredAnswers.map((ansRow) => {
                    const qObj = ansRow.question;
                    const qText = ansRow.questionText ?? qObj?.questionText ?? 'Question';
                    const optA = ansRow.optionA ?? qObj?.optionA;
                    const optB = ansRow.optionB ?? qObj?.optionB;
                    const optC = ansRow.optionC ?? qObj?.optionC;
                    const optD = ansRow.optionD ?? qObj?.optionD;
                    const correctAns = ansRow.correctAnswer ?? qObj?.correctAnswer;
                    const selected = ansRow.selectedAnswer;
                    const timeTaken = ansRow.timeTakenSeconds ?? (ansRow.responseTimeMs ? (ansRow.responseTimeMs / 1000).toFixed(1) : null);
                    const qMarks =
                      (Number(qObj?.marks) || 1) *
                      Number(data.exam?.correctScore ?? 1);
                    const isStoppingPosition = !ansRow.isAnswered && !ansRow.timedOut && ansRow.sequenceOrder === stoppingQuestionSeq && !isAllDone;

                    return (
                      <div
                        key={ansRow.id}
                        className={`rounded-2xl border p-4.5 transition-all ${
                          isStoppingPosition
                            ? 'border-amber-400 bg-amber-50/50 shadow-md ring-2 ring-amber-400/20 dark:border-amber-500/60 dark:bg-amber-950/30'
                            : ansRow.isAnswered && ansRow.isCorrect
                            ? 'border-emerald-200 bg-emerald-50/20 dark:border-emerald-900/40 dark:bg-emerald-950/10'
                            : ansRow.isAnswered && !ansRow.isCorrect
                            ? 'border-rose-200 bg-rose-50/20 dark:border-rose-900/40 dark:bg-rose-950/10'
                            : ansRow.timedOut
                            ? 'border-amber-200 bg-amber-50/20 dark:border-amber-900/40 dark:bg-amber-950/10'
                            : 'border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-900/60'
                        }`}
                      >
                        {/* Question Card Top Meta */}
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="rounded-lg bg-zinc-100 px-2.5 py-1 text-xs font-black text-zinc-900 dark:bg-zinc-800 dark:text-white">
                              Q{ansRow.sequenceOrder}
                            </span>
                            {isStoppingPosition && (
                              <Badge color="yellow">
                                📍 Stopping Point · Active Position
                              </Badge>
                            )}
                            <Badge
                              color={
                                ansRow.isCorrect
                                  ? 'green'
                                  : ansRow.timedOut
                                  ? 'yellow'
                                  : ansRow.isAnswered
                                  ? 'red'
                                  : 'gray'
                              }
                            >
                              {ansRow.isCorrect
                                ? '✓ Correct'
                                : ansRow.timedOut
                                ? '⏰ Timed Out'
                                : ansRow.isAnswered
                                ? '✗ Incorrect'
                                : '⚪ Unanswered'}
                            </Badge>
                            {(() => {
                              const isIncorrect = ansRow.isAnswered && !ansRow.isCorrect;
                              const wDeduct = Number(data.exam?.wrongDeduction ?? 0);
                              const qDeduct = isIncorrect && wDeduct > 0 ? Number((qMarks * wDeduct).toFixed(2)) : 0;
                              const earnedK = ansRow.isCorrect ? (ansRow.marksAwarded != null && ansRow.marksAwarded > 0 ? ansRow.marksAwarded : qMarks) : (qDeduct > 0 ? -qDeduct : 0);
                              const earnedS = Number(ansRow.speedBonusAwarded || 0);
                              const qTotal = Number((earnedK + earnedS).toFixed(2));
                              return (
                                <div className="flex flex-wrap items-center gap-1.5 text-xs">
                                  <span className={`rounded-xl border px-2 py-0.5 font-bold ${
                                    earnedK > 0
                                      ? 'border-indigo-200 bg-indigo-50 text-indigo-800 dark:border-indigo-800 dark:bg-indigo-950/60 dark:text-indigo-300'
                                      : earnedK < 0
                                      ? 'border-rose-300 bg-rose-50 text-rose-800 dark:border-rose-800 dark:bg-rose-950/60 dark:text-rose-300'
                                      : 'border-zinc-200 bg-zinc-50 text-zinc-600 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-400'
                                  }`}>
                                    Knowledge: <strong className={earnedK < 0 ? 'text-rose-600 dark:text-rose-400' : 'text-zinc-950 dark:text-white'}>{earnedK > 0 ? `+${earnedK}` : earnedK}</strong> / {qMarks}
                                  </span>
                                  {qDeduct > 0 && (
                                    <span className="rounded-xl border border-rose-300 bg-rose-50 px-2 py-0.5 font-bold text-rose-800 dark:border-rose-800 dark:bg-rose-950/60 dark:text-rose-300">
                                      Wrong Deduction: <strong className="font-black text-rose-900 dark:text-rose-200">-{qDeduct} marks</strong>
                                    </span>
                                  )}
                                  <span className={`rounded-xl border px-2 py-0.5 font-bold ${
                                    earnedS > 0
                                      ? 'border-amber-300 bg-amber-50 text-amber-800 dark:border-amber-700/60 dark:bg-amber-950/60 dark:text-amber-300'
                                      : 'border-zinc-200 bg-zinc-50 text-zinc-600 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-400'
                                  }`}>
                                    Speed Score: <strong className="font-black text-amber-900 dark:text-amber-200">+{earnedS}</strong>
                                  </span>
                                  <span className={`rounded-xl border px-2 py-0.5 font-bold ${
                                    qTotal > 0
                                      ? 'border-emerald-300 bg-emerald-50 text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
                                      : qTotal < 0
                                      ? 'border-rose-300 bg-rose-50 text-rose-800 dark:border-rose-800 dark:bg-rose-950/60 dark:text-rose-300'
                                      : 'border-zinc-200 bg-zinc-50 text-zinc-700 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-300'
                                  }`}>
                                    Question Total: <strong className="font-black">{qTotal > 0 ? `+${qTotal}` : qTotal}</strong>
                                  </span>
                                </div>
                              );
                            })()}
                          </div>
                          <div className="flex items-center gap-3 text-xs font-bold text-zinc-500 dark:text-zinc-400">
                            {timeTaken ? (
                              <span className="flex items-center gap-1 text-indigo-600 dark:text-indigo-400">
                                ⏱️ Time: <strong>{timeTaken}s</strong> {qObj?.timeLimitSeconds ? `(limit: ${qObj.timeLimitSeconds}s)` : ''}
                              </span>
                            ) : qObj?.timeLimitSeconds ? (
                              <span>Timer: {qObj.timeLimitSeconds}s</span>
                            ) : null}
                          </div>
                        </div>

                        {/* Question Text */}
                        <p className="mt-3 text-sm font-semibold text-zinc-900 dark:text-slate-100">
                          {qText}
                        </p>

                        {/* Multiple Choice Options */}
                        <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2 text-xs">
                          {(
                            [
                              { key: 'A', text: optA },
                              { key: 'B', text: optB },
                              { key: 'C', text: optC },
                              { key: 'D', text: optD },
                            ] as const
                          ).map((opt) => {
                            if (!opt.text) return null;
                            const isStudentPick = selected === opt.key;
                            const isCorrectOpt = correctAns === opt.key;

                            let optStyle = 'border-zinc-200 bg-zinc-50 text-zinc-700 dark:border-zinc-800 dark:bg-zinc-800/50 dark:text-zinc-300';
                            let indicator = null;

                            if (isStudentPick && isCorrectOpt) {
                              optStyle = 'border-emerald-500 bg-emerald-50 text-emerald-950 font-bold dark:bg-emerald-950/60 dark:text-emerald-200 dark:border-emerald-600';
                              indicator = <span className="text-emerald-600 dark:text-emerald-400 font-bold ml-auto">✓ Student Answer (Correct)</span>;
                            } else if (isStudentPick && !isCorrectOpt) {
                              optStyle = 'border-rose-500 bg-rose-50 text-rose-950 font-bold dark:bg-rose-950/60 dark:text-rose-200 dark:border-rose-600';
                              indicator = <span className="text-rose-600 dark:text-rose-400 font-bold ml-auto">✗ Student Answer (Incorrect)</span>;
                            } else if (isCorrectOpt) {
                              optStyle = 'border-emerald-400 bg-emerald-50/60 text-emerald-950 dark:bg-emerald-950/30 dark:text-emerald-200 dark:border-emerald-700';
                              indicator = <span className="text-emerald-600 dark:text-emerald-400 font-bold ml-auto">✓ Correct Answer</span>;
                            }

                            return (
                              <div
                                key={opt.key}
                                className={`flex items-center justify-between rounded-xl border p-2.5 transition-all ${optStyle}`}
                              >
                                <span className="mr-2">
                                  <strong>{opt.key}.</strong> {opt.text}
                                </span>
                                {indicator}
                              </div>
                            );
                          })}
                        </div>

                        {/* Explanation Note */}
                        {qObj?.explanation && (
                          <div className="mt-3 rounded-xl bg-zinc-100 p-2.5 text-xs text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300">
                            <strong>Explanation:</strong> {qObj.explanation}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </>
        )}
      </div>
    </Modal>
  );
}

/* ------------------------------------------------------- exam preview modal */

function ExamPreviewModal({
  exam,
  onClose,
}: {
  exam: ExamDetail;
  onClose: () => void;
}) {
  const questions = exam.examQuestions ?? exam.questions ?? [];

  return (
    <Modal
      open
      title={`Preview Exam · ${exam.title}`}
      onClose={onClose}
      size="5xl"
      footer={
        <Button variant="secondary" size="sm" onClick={onClose}>
          Close Preview
        </Button>
      }
    >
      <div className="max-h-[75vh] space-y-4 overflow-y-auto pr-1">
        <div className="rounded-xl border border-blue-200 bg-blue-50/80 p-4 text-xs text-blue-900">
          <div className="flex items-center gap-2 font-bold text-blue-950 text-sm">
            <span>👁️ Teacher Exam Preview Mode</span>
          </div>
          <p className="mt-1">
            This is an interactive preview of how the assessment appears to students. Strict timers, shuffling rules, and question layouts match student delivery.
          </p>
        </div>

        <div className="grid grid-cols-2 gap-2 rounded-xl border border-zinc-200 bg-zinc-50 p-4 text-xs text-zinc-700 sm:grid-cols-3">
          <div>Subject: <strong>{exam.subject?.name ?? 'N/A'}</strong></div>
          <div>Class: <strong>{exam.class?.name ?? 'N/A'}{exam.classArm?.name ? ` (${exam.classArm.name})` : ''}</strong></div>
          <div>Term: <strong>{exam.term?.name ?? 'N/A'}</strong></div>
          <div>Total Questions: <strong>{questions.length}</strong></div>
          <div>Total Marks: <strong>{Number(exam.totalMarks ?? 0)}</strong></div>
          <div>Duration: <strong>{exam.durationSeconds ? `${Math.round(exam.durationSeconds / 60)} mins (${exam.durationSeconds}s)` : 'No limit'}</strong></div>
          <div>Per-Question Timer: <strong>{exam.perQuestionTimeSeconds ? `${exam.perQuestionTimeSeconds}s / question (Custom)` : `${Math.floor((exam.durationSeconds ?? 1800) / Math.max(1, questions.length || 1))}s / question (Calculated)`}</strong></div>
          <div>Pass Mark: <strong>{exam.passMark != null ? `${exam.passMark}%` : '50% (Default)'}</strong></div>
          <div>Marks / Correct: <strong className="text-emerald-700">{exam.correctScore != null ? `${exam.correctScore} marks` : '1.0 (Default)'}</strong></div>
          <div>Wrong Deduction: <strong className="text-red-700">{exam.wrongDeduction != null ? `-${exam.wrongDeduction} marks` : '0 (No penalty)'}</strong></div>
          <div>Timeout Penalty: <strong>{exam.timeoutScore != null ? `${exam.timeoutScore} marks` : '0 (Zero on timeout)'}</strong></div>
          <div>Shuffling: <strong>{exam.shuffleQuestions ? 'Questions ' : ''}{exam.shuffleOptions ? 'Options' : ''} {!exam.shuffleQuestions && !exam.shuffleOptions ? 'Disabled' : ''}</strong></div>
        </div>

        {Boolean(exam.speedBonusEnabled) ? (() => {
          const normalizedTiers = parseSpeedBonusTiers(exam.speedBonusTiers);
          if (normalizedTiers.length === 0) return null;

          return (
            <div className="rounded-xl border border-amber-300 bg-amber-50/60 p-3.5 space-y-2 text-xs">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="text-base">⚡</span>
                  <span className="font-bold uppercase tracking-wider text-amber-900">
                    Cognitive Fluency &amp; Speed Bonus Marks (TCFA Principle)
                  </span>
                </div>
                <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-bold text-amber-800 border border-amber-300">
                  Active
                </span>
              </div>
              <p className="text-zinc-600">
                Awards sequential additional marks for correct answers completed within specific time thresholds:
              </p>
              <div className="flex flex-wrap gap-2">
                {normalizedTiers.map((tier, idx) => (
                  <span
                    key={idx}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-white px-2.5 py-1 font-bold text-zinc-800 shadow-xs border border-amber-200"
                  >
                    <span className="text-zinc-500">≤ {tier.secondsThreshold}s:</span>
                    <span className="text-emerald-600 font-black">
                      +{tier.bonusMarks} marks
                    </span>
                  </span>
                ))}
              </div>
            </div>
          );
        })() : null}

        <div>
          <h4 className="mb-3 text-sm font-bold text-zinc-900">Questions ({questions.length})</h4>
          {questions.length === 0 ? (
            <EmptyState title="No questions in exam" description="Add questions in the question bank or manage questions modal first." />
          ) : (
            <div className="space-y-4">
              {questions.map((row, idx) => {
                const qText = row.question?.text ?? row.questionText ?? `Question ${idx + 1}`;

                // Derive A/B/C/D from structured options[] (backend default) or fall back to flat fields
                const labels = ['A', 'B', 'C', 'D'] as const;
                const structuredOpts = row.question?.options
                  ? [...row.question.options].sort((a, b) => a.displayOrder - b.displayOrder)
                  : [];
                const optionTexts: Record<string, string> =
                  structuredOpts.length > 0
                    ? Object.fromEntries(structuredOpts.map((o, i) => [labels[i] ?? String(i + 1), o.text]))
                    : {
                        A: row.question?.optionA ?? row.optionA ?? '',
                        B: row.question?.optionB ?? row.optionB ?? '',
                        C: row.question?.optionC ?? row.optionC ?? '',
                        D: row.question?.optionD ?? row.optionD ?? '',
                      };
                const correct: string =
                  structuredOpts.length > 0
                    ? (labels[structuredOpts.findIndex((o) => o.isCorrect)] ?? 'A')
                    : (row.question?.correctAnswer ?? row.correctAnswer ?? 'A');

                const rawMarks = Number(row.marks ?? row.question?.marks ?? 1);
                const marks = rawMarks * Number(exam.correctScore ?? 1);
                const calculatedPerQ = Math.floor((exam.durationSeconds ?? 1800) / Math.max(1, questions.length || 1));
                const time = row.timeLimitSeconds ?? row.question?.timeLimitSeconds ?? exam.perQuestionTimeSeconds ?? calculatedPerQ;

                return (
                  <div key={row.id ?? idx} className="rounded-xl border border-zinc-200 bg-white p-4 shadow-xs">
                    <div className="flex items-center justify-between mb-2">
                      <span className="rounded-md bg-indigo-100 px-2 py-0.5 text-xs font-bold text-indigo-900">
                        Q{row.sequenceOrder ?? idx + 1}
                      </span>
                      <div className="flex items-center gap-2 text-xs">
                        <span className="rounded-md bg-zinc-100 px-2 py-0.5 font-medium text-zinc-700">
                          {marks} Mark{marks === 1 ? '' : 's'}
                        </span>
                        <span className="rounded-md bg-amber-50 text-amber-800 border border-amber-200 px-2 py-0.5 font-medium">
                          ⏱️ {time}s limit
                        </span>
                      </div>
                    </div>

                    <p className="text-sm font-medium text-zinc-900 mb-3">{qText}</p>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                      {labels.map((label) => (
                        <div
                          key={label}
                          className={`p-2.5 rounded-lg border ${
                            correct === label
                              ? 'bg-emerald-50 border-emerald-300 font-semibold text-emerald-900'
                              : 'bg-zinc-50 border-zinc-200 text-zinc-700'
                          }`}
                        >
                          <strong>{label}:</strong> {optionTexts[label] ?? ''}{' '}
                          {correct === label && '✓ (Correct)'}
                        </div>
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </Modal>
  );
}

/* ------------------------------------------------------- question manager */

interface QuestionForm {
  questionText: string;
  optionA: string;
  optionB: string;
  optionC: string;
  optionD: string;
  correctAnswer: AnswerKey;
  difficultyLevel: DifficultyLevel;
  marks: string;
  timeLimitSeconds: string;
  explanation: string;
}

function emptyQuestionForm(): QuestionForm {
  return {
    questionText: '',
    optionA: '',
    optionB: '',
    optionC: '',
    optionD: '',
    correctAnswer: 'A',
    difficultyLevel: 'MEDIUM',
    marks: '1',
    timeLimitSeconds: '60',
    explanation: '',
  };
}

function QuestionsManagerModal({
  exam,
  onClose,
  onChanged,
}: {
  exam: ExamDetail;
  onClose: () => void;
  onChanged: (exam: ExamDetail) => void;
}) {
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const [questions, setQuestions] = useState<ExamQuestion[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [form, setForm] = useState<QuestionForm>(emptyQuestionForm);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [bulkUploadOpen, setBulkUploadOpen] = useState(false);

  const loadQuestions = useCallback(() => {
    return apiFetch<ExamQuestionsResponse>(`questions/exams/${exam.id}`)
      .then((data) => setQuestions(data.questions))
      .catch((e) => {
        setError(e instanceof ApiError ? e.message : 'Failed to load questions');
      });
  }, [exam.id]);

  useEffect(() => {
    void loadQuestions().finally(() => setLoading(false));
  }, [loadQuestions]);

  const canSubmit =
    form.questionText.trim() &&
    form.optionA.trim() &&
    form.optionB.trim() &&
    form.optionC.trim() &&
    form.optionD.trim();

  function refreshExam() {
    return apiFetch<ExamDetail>(`exams/${exam.id}`);
  }

  function startEdit(q: ExamQuestion) {
    setEditingId(q.id);
    setForm({
      questionText: q.questionText,
      optionA: q.optionA,
      optionB: q.optionB,
      optionC: q.optionC,
      optionD: q.optionD,
      correctAnswer: q.correctAnswer,
      difficultyLevel: q.difficultyLevel,
      marks: String(q.marks),
      timeLimitSeconds:
        q.timeLimitSeconds != null ? String(q.timeLimitSeconds) : '',
      explanation: q.explanation ?? '',
    });
    scrollContainerRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function cancelEdit() {
    setEditingId(null);
    setForm(emptyQuestionForm());
  }

  function payload() {
    return {
      questionText: form.questionText.trim(),
      optionA: form.optionA.trim(),
      optionB: form.optionB.trim(),
      optionC: form.optionC.trim(),
      optionD: form.optionD.trim(),
      correctAnswer: form.correctAnswer,
      difficultyLevel: form.difficultyLevel,
      marks: form.marks.trim() ? Number(form.marks) : undefined,
      timeLimitSeconds: form.timeLimitSeconds.trim()
        ? Number(form.timeLimitSeconds)
        : undefined,
      explanation: form.explanation.trim() || undefined,
    };
  }

  async function submit() {
    setSubmitting(true);
    setError('');
    try {
      if (editingId) {
        await apiFetch(`questions/${editingId}`, {
          method: 'PATCH',
          body: JSON.stringify(payload()),
        });
      } else {
        await apiFetch(`questions/exams/${exam.id}`, {
          method: 'POST',
          body: JSON.stringify(payload()),
        });
      }
      await loadQuestions();
      onChanged(await refreshExam());
      cancelEdit();
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Failed to save question');
    } finally {
      setSubmitting(false);
    }
  }

  async function deleteQuestion() {
    if (!confirmDeleteId) return;
    setDeleting(true);
    setError('');
    try {
      await apiFetch(`questions/${confirmDeleteId}`, { method: 'DELETE' });
      setConfirmDeleteId(null);
      await loadQuestions();
      onChanged(await refreshExam());
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Failed to delete question');
    } finally {
      setDeleting(false);
    }
  }

  return (
    <Modal
      open
      title={`Manage questions · ${exam.title}`}
      onClose={onClose}
      size="6xl"
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Close
          </Button>
        </>
      }
    >
      <div
        ref={scrollContainerRef}
        className="max-h-[75vh] space-y-4 overflow-y-auto pr-1"
      >
        {error && <ErrorBanner message={error} />}

        <div
          className={`rounded-xl border p-4 transition ${
            editingId
              ? 'border-amber-400 bg-amber-50/40 dark:border-amber-600/60 dark:bg-amber-950/20'
              : 'border-zinc-200 bg-zinc-50/70 dark:border-zinc-700 dark:bg-zinc-800/40'
          }`}
        >
          <div className="mb-3 flex items-center justify-between">
            <div className="flex items-center gap-2">
              {editingId ? (
                <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-bold text-amber-800 dark:bg-amber-900/60 dark:text-amber-200">
                  <span>✏️</span> Editing Question
                </span>
              ) : (
                <p className="text-sm font-bold text-zinc-900 dark:text-slate-100">
                  New Question
                </p>
              )}
            </div>
            <div className="flex items-center gap-2">
              {editingId && (
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={cancelEdit}
                >
                  Cancel edit
                </Button>
              )}
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => setBulkUploadOpen(true)}
              >
                📥 Bulk Upload Questions
              </Button>
            </div>
          </div>
          <div className="space-y-2">
            <Textarea
              label="Question text"
              value={form.questionText}
              onChange={(e) =>
                setForm({ ...form, questionText: e.target.value })
              }
            />
            <div className="grid grid-cols-2 gap-3">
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
            <div className="grid grid-cols-2 gap-3">
              <Select
                label="Correct answer"
                value={form.correctAnswer}
                onChange={(e) =>
                  setForm({
                    ...form,
                    correctAnswer: e.target.value as AnswerKey,
                  })
                }
              >
                <option value="A">A</option>
                <option value="B">B</option>
                <option value="C">C</option>
                <option value="D">D</option>
              </Select>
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
                <option value="LOW">Low</option>
                <option value="MEDIUM">Medium</option>
                <option value="HIGH">High</option>
                <option value="EXCEPTIONAL">Exceptional</option>
              </Select>
              <Input
                label="Marks"
                type="number"
                min={0}
                step="0.5"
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
              label="Explanation (optional)"
              value={form.explanation}
              onChange={(e) =>
                setForm({ ...form, explanation: e.target.value })
              }
            />
            <div className="flex flex-wrap gap-2 pt-1">
              <Button
                size="sm"
                onClick={() => void submit()}
                disabled={!canSubmit || submitting}
                loading={submitting}
              >
                {editingId ? 'Save changes' : 'Add question'}
              </Button>
              {editingId && (
                <Button variant="secondary" size="sm" onClick={cancelEdit}>
                  Cancel edit
                </Button>
              )}
            </div>
          </div>
        </div>

        <div>
          {loading ? (
            <LoadingRow label="Loading questions…" />
          ) : questions.length === 0 ? (
            <EmptyState
              title="No questions yet"
              description="Create the first question above."
            />
          ) : (
            <ul className="divide-y divide-zinc-200 rounded-xl border border-zinc-200 bg-white dark:divide-zinc-800 dark:border-zinc-800 dark:bg-zinc-900/60">
              {questions.map((q, idx) => {
                const qDuration = exam.durationSeconds ?? exam.totalDurationSeconds ?? 1800;
                const qCalcPerQ = questions.length > 0 ? Math.floor(qDuration / questions.length) : 0;
                const qTimerDisplay = exam.perQuestionTimers && q.timeLimitSeconds != null && q.timeLimitSeconds > 0
                  ? `${q.timeLimitSeconds}s (custom)`
                  : exam.perQuestionTimeSeconds && exam.perQuestionTimeSeconds > 0
                    ? `${exam.perQuestionTimeSeconds}s`
                    : qCalcPerQ > 0
                      ? `${qCalcPerQ}s`
                      : '—';

                const isCurrentlyEditing = editingId === q.id;

                return (
                  <li
                    key={q.id}
                    className={`flex items-start gap-3 p-4 transition ${
                      isCurrentlyEditing
                        ? 'bg-amber-50/60 dark:bg-amber-950/30 border-l-4 border-amber-500'
                        : 'hover:bg-zinc-50/70 dark:hover:bg-zinc-800/40'
                    }`}
                  >
                    <span className="mt-0.5 shrink-0 rounded bg-zinc-100 px-2 py-0.5 text-xs font-bold text-zinc-700 dark:bg-zinc-800 dark:text-slate-200">
                      Q{idx + 1}
                    </span>
                    <div className="min-w-0 flex-1 space-y-2">
                      <p className="text-sm font-semibold text-zinc-900 dark:text-slate-100">
                        {q.questionText}
                      </p>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 text-xs">
                        <span
                          className={`rounded px-2.5 py-1 ${
                            q.correctAnswer === 'A'
                              ? 'border border-emerald-300 bg-emerald-100 font-bold text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950 dark:text-emerald-300'
                              : 'bg-zinc-100 text-zinc-700 dark:bg-zinc-800 dark:text-slate-300'
                          }`}
                        >
                          <strong>A:</strong> {q.optionA}
                        </span>
                        <span
                          className={`rounded px-2.5 py-1 ${
                            q.correctAnswer === 'B'
                              ? 'border border-emerald-300 bg-emerald-100 font-bold text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950 dark:text-emerald-300'
                              : 'bg-zinc-100 text-zinc-700 dark:bg-zinc-800 dark:text-slate-300'
                          }`}
                        >
                          <strong>B:</strong> {q.optionB}
                        </span>
                        <span
                          className={`rounded px-2.5 py-1 ${
                            q.correctAnswer === 'C'
                              ? 'border border-emerald-300 bg-emerald-100 font-bold text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950 dark:text-emerald-300'
                              : 'bg-zinc-100 text-zinc-700 dark:bg-zinc-800 dark:text-slate-300'
                          }`}
                        >
                          <strong>C:</strong> {q.optionC}
                        </span>
                        <span
                          className={`rounded px-2.5 py-1 ${
                            q.correctAnswer === 'D'
                              ? 'border border-emerald-300 bg-emerald-100 font-bold text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950 dark:text-emerald-300'
                              : 'bg-zinc-100 text-zinc-700 dark:bg-zinc-800 dark:text-slate-300'
                          }`}
                        >
                          <strong>D:</strong> {q.optionD}
                        </span>
                      </div>
                      <p className="mt-1 text-xs text-zinc-500 dark:text-slate-400">
                        <span className="font-semibold text-zinc-700 dark:text-slate-300">{q.difficultyLevel}</span> ·{' '}
                        <span className="font-semibold text-indigo-600 dark:text-indigo-400">{q.marks} mark{q.marks === 1 ? '' : 's'}</span> ·{' '}
                        <span>{qTimerDisplay} timer</span> ·{' '}
                        <span className="font-bold text-emerald-600 dark:text-emerald-400">Correct: {q.correctAnswer}</span>
                      </p>
                      {q.explanation && (
                        <p className="text-xs text-zinc-600 dark:text-slate-300 bg-zinc-50 dark:bg-zinc-800/60 p-2 rounded-lg border border-zinc-200/60 dark:border-zinc-700/60">
                          💡 <strong className="text-zinc-700 dark:text-slate-200">Explanation:</strong> {q.explanation}
                        </p>
                      )}
                    </div>
                    <div className="flex shrink-0 items-center gap-1">
                      <Button
                        variant={isCurrentlyEditing ? 'primary' : 'ghost'}
                        size="sm"
                        onClick={() => startEdit(q)}
                      >
                        {isCurrentlyEditing ? 'Editing' : 'Edit'}
                      </Button>
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => setConfirmDeleteId(q.id)}
                      >
                        Delete
                      </Button>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </div>

      <ConfirmDialog
        open={confirmDeleteId !== null}
        title="Delete question"
        message="This question will be permanently removed from the exam."
        confirmLabel="Delete question"
        danger
        loading={deleting}
        onConfirm={() => void deleteQuestion()}
        onCancel={() => setConfirmDeleteId(null)}
      />

      {bulkUploadOpen && (
        <BulkUploadQuestionsModal
          examId={exam.id}
          examTitle={exam.title}
          onClose={() => setBulkUploadOpen(false)}
          onImported={() => {
            setBulkUploadOpen(false);
            void loadQuestions();
            void refreshExam().then((updated) => onChanged(updated));
          }}
        />
      )}
    </Modal>
  );
}

/* ------------------------------------------------------- import questions */

function ImportQuestionsModal({
  exam,
  onClose,
  onImported,
}: {
  exam: ExamDetail;
  onClose: () => void;
  onImported: (exam: ExamDetail) => void;
}) {
  const [exams, setExams] = useState<ExamSummary[]>([]);
  const [loading, setLoading] = useState(Boolean(exam?.class?.id));
  const [sourceExamId, setSourceExamId] = useState('');
  const [sourceQuestions, setSourceQuestions] = useState<ExamQuestion[]>([]);
  const [questionsLoading, setQuestionsLoading] = useState(false);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    const classId = exam?.class?.id;
    if (!classId) return;
    const params = new URLSearchParams({ classId, limit: '100' });
    apiFetch<ExamsResponse>(`exams?${params.toString()}`)
      .then((data) => setExams(data.items.filter((e) => e.id !== exam.id)))
      .catch((e) => {
        setError(e instanceof ApiError ? e.message : 'Failed to load exams');
      })
      .finally(() => setLoading(false));
  }, [exam?.id, exam?.class?.id]);

  function selectSource(id: string) {
    setSourceExamId(id);
    setSelected(new Set());
    setSourceQuestions([]);
    if (!id) return;
    setQuestionsLoading(true);
    apiFetch<ExamQuestionsResponse>(`questions/exams/${id}`)
      .then((data) => setSourceQuestions(data.questions))
      .catch((e) => {
        setError(e instanceof ApiError ? e.message : 'Failed to load questions');
      })
      .finally(() => setQuestionsLoading(false));
  }

  function toggleQuestion(id: string) {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  }

  async function submit() {
    setSubmitting(true);
    setError('');
    try {
      const body: {
        sourceExamId: string;
        targetExamId: string;
        questionIds?: string[];
      } = {
        sourceExamId,
        targetExamId: exam.id,
      };
      if (selected.size > 0) body.questionIds = Array.from(selected);
      await apiFetch('questions/import', {
        method: 'POST',
        body: JSON.stringify(body),
      });
      onImported(await apiFetch<ExamDetail>(`exams/${exam.id}`));
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Failed to import questions');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Modal
      open
      title={`Import questions · ${exam.title}`}
      onClose={onClose}
      size="5xl"
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button
            onClick={() => void submit()}
            disabled={!sourceExamId || submitting}
            loading={submitting}
          >
            {selected.size > 0
              ? `Import ${selected.size} question${selected.size === 1 ? '' : 's'}`
              : 'Import all questions'}
          </Button>
        </>
      }
    >
      <div className="max-h-[60vh] space-y-3 overflow-y-auto pr-1">
        {error && <ErrorBanner message={error} />}
        {loading ? (
          <LoadingRow label="Loading exams…" />
        ) : exams.length === 0 ? (
          <EmptyState
            title="No source exams"
            description="No other exams exist for this class to import from."
          />
        ) : (
          <Select
            label="Source exam"
            value={sourceExamId}
            onChange={(e) => selectSource(e.target.value)}
          >
            <option value="">Select exam</option>
            {exams.map((e) => (
              <option key={e.id} value={e.id}>
                {e.title}
              </option>
            ))}
          </Select>
        )}
        {sourceExamId && (
          <>
            {questionsLoading ? (
              <LoadingRow label="Loading source questions…" />
            ) : sourceQuestions.length === 0 ? (
              <EmptyState
                title="No questions"
                description="This exam has no questions to import."
              />
            ) : (
              <>
                <p className="text-xs text-zinc-500">
                  Select questions to import, or leave them all unchecked to
                  import the entire exam.
                </p>
                <ul className="divide-y divide-zinc-100 rounded-lg border border-zinc-200">
                  {sourceQuestions.map((q) => (
                    <li
                      key={q.id}
                      className="flex items-start gap-3 px-3 py-2.5"
                    >
                      <input
                        type="checkbox"
                        checked={selected.has(q.id)}
                        onChange={() => toggleQuestion(q.id)}
                        className="mt-0.5 h-4 w-4 rounded border-zinc-300 text-indigo-600 focus:ring-indigo-500"
                      />
                      <div className="min-w-0 flex-1">
                        <p className="text-sm text-zinc-800">
                          {q.questionText}
                        </p>
                        <p className="mt-0.5 text-xs text-zinc-400">
                          {q.difficultyLevel} · {q.marks} mark
                          {q.marks === 1 ? '' : 's'}
                        </p>
                      </div>
                    </li>
                  ))}
                </ul>
              </>
            )}
          </>
        )}
      </div>
    </Modal>
  );
}

/* ------------------------------------------------------------- api calls */

async function publishExam(id: string) {
  return apiFetch<ExamDetail>(`exams/${id}/publish`, {
    method: 'POST',
  });
}

async function startExam(id: string) {
  return apiFetch<ExamDetail>(`exams/${id}/start`, {
    method: 'POST',
  });
}

async function completeExam(id: string) {
  return apiFetch<ExamDetail>(`exams/${id}/complete`, {
    method: 'POST',
  });
}

async function cancelExam(id: string) {
  return apiFetch<ExamDetail>(`exams/${id}/cancel`, {
    method: 'POST',
  });
}

async function uncompleteExam(id: string) {
  return apiFetch<ExamDetail>(`exams/${id}/uncomplete`, {
    method: 'POST',
  });
}
