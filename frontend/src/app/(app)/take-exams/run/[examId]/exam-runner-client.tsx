'use client';

import Link from 'next/link';
import { useCallback, useEffect, useRef, useState } from 'react';
import { apiFetch, ApiError } from '@/lib/api';
import { Button, LoadingRow } from '@/components/ui';

type AnswerKey = 'A' | 'B' | 'C' | 'D';

interface ExamInfo {
  id: string;
  title: string;
  description: string | null;
  durationSeconds: number;
  perQuestionTimeSeconds: number | null;
  totalMarks: number;
  correctScore?: number | null;
  wrongDeduction?: number | null;
  timeoutScore?: number | null;
  hasPassword?: boolean;
  speedBonusEnabled?: boolean;
  speedBonusTiers?: Array<{ maxSeconds?: number; secondsThreshold?: number; bonusMarks: number }> | string | null;
  subject: { name: string };
  class: { name: string };
  arm: { name: string } | null;
  _count: { questions: number };
  attempts: Array<{ id: string; status: string }>;
}

interface QuestionPayload {
  attemptId: string;
  question: {
    id: string;
    questionType?: 'OBJECTIVE' | 'ESSAY';
    questionText: string;
    optionA: string;
    optionB: string;
    optionC: string;
    optionD: string;
    marks: number;
    timeLimitSeconds: number;
    remainingSeconds?: number;
    difficultyLevel: string;
  };
  overallRemainingSeconds?: number;
  sequenceOrder: number;
  totalQuestions: number;
  justStarted?: boolean;
}

type StartResponse =
  | { attemptId: string; completed: true; message?: string }
  | QuestionPayload;

type CurrentResponse = { completed: true } | QuestionPayload;

interface AttemptResult {
  id: string;
  status: string;
  startedAt: string | null;
  submittedAt: string | null;
  totalAnswered: number;
  totalCorrect: number;
  totalTimeouts: number;
  totalMarksObtained: number;
  totalSpeedBonus?: number;
  totalMarks: number;
  accuracyScore: number;
  totalTimeSpentSeconds: number;
  answers?: Array<{
    id: string;
    gradingStatus?: string;
    teacherScore?: number | null;
    essayText?: string | null;
    marksAwarded?: number;
    question?: {
      id: string;
      questionType?: string;
      marks?: number;
    };
  }>;
  cognitiveResult: {
    accuracy: number;
    speedSeconds: number;
    consistency: number;
    efficiency: number;
    fluencyScore: number;
    fluencyLevel: string;
  } | null;
}

const OPTION_KEYS: Array<{ key: AnswerKey; field: 'optionA' | 'optionB' | 'optionC' | 'optionD' }> = [
  { key: 'A', field: 'optionA' },
  { key: 'B', field: 'optionB' },
  { key: 'C', field: 'optionC' },
  { key: 'D', field: 'optionD' },
];

const FINISHED_ATTEMPTS = ['COMPLETED', 'TIMED_OUT', 'ABANDONED'];

function formatSeconds(total: number): string {
  const m = Math.floor(Math.max(0, total) / 60);
  const s = Math.max(0, total) % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export function ExamRunnerClient({ examId }: { examId: string }) {
  const [phase, setPhase] = useState<'loading' | 'intro' | 'question' | 'finished' | 'error'>('loading');
  const [exam, setExam] = useState<ExamInfo | null>(null);
  const [question, setQuestion] = useState<QuestionPayload | null>(null);
  const [attemptId, setAttemptId] = useState('');
  const [remaining, setRemaining] = useState(0);
  const [overallRemaining, setOverallRemaining] = useState(0);
  const [selected, setSelected] = useState<AnswerKey | null>(null);
  const [essayText, setEssayText] = useState('');
  const [accessPasswordInput, setAccessPasswordInput] = useState('');
  const [showAccessPassword, setShowAccessPassword] = useState(false);
  const [submittingAnswer, setSubmittingAnswer] = useState(false);
  const [confirmEndOpen, setConfirmEndOpen] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState<AttemptResult | null>(null);

  const submittedRef = useRef(false);
  const essayTextRef = useRef('');
  const examStartTimeRef = useRef<number | null>(null);

  const handleEssayChange = (text: string) => {
    setEssayText(text);
    essayTextRef.current = text;
  };

  const showQuestion = useCallback((payload: QuestionPayload) => {
    setAttemptId(payload.attemptId);
    setQuestion(payload);
    setRemaining(payload.question.remainingSeconds ?? payload.question.timeLimitSeconds);
    if (payload.overallRemainingSeconds != null) {
      setOverallRemaining(payload.overallRemainingSeconds);
    }
    setSelected(null);
    setEssayText('');
    essayTextRef.current = '';
    submittedRef.current = false;
    setPhase('question');
  }, []);

  const submitAttempt = useCallback((attId: string) => {
    setSubmittingAnswer(true);
    return apiFetch<AttemptResult>(`attempts/${attId}/submit`, {
      method: 'POST',
    })
      .then((res) => {
        setResult(res);
        setPhase('finished');
      })
      .catch(() => {
        // Fallback: If attempt was already finalized (status === COMPLETED), fetch the result directly
        return apiFetch<AttemptResult>(`attempts/${attId}/result`)
          .then((res) => {
            setResult(res);
            setPhase('finished');
          })
          .catch((e) => {
            setError(e instanceof ApiError ? e.message : 'Failed to submit exam');
          });
      })
      .finally(() => setSubmittingAnswer(false));
  }, []);

  useEffect(() => {
    apiFetch<ExamInfo[]>('exams/mine')
      .then((list) => {
        const found = list.find((e) => e.id === examId);
        if (!found) {
          setError('This exam is not available to you.');
          setPhase('error');
          return;
        }
        setExam(found);
        setPhase('intro');
      })
      .catch((e) => {
        setError(e instanceof ApiError ? e.message : 'Failed to load exam');
        setPhase('error');
      });
  }, [examId]);

  const startExam = useCallback(() => {
    setSubmittingAnswer(true);
    setError('');
    apiFetch<StartResponse>(`exams/${examId}/attempts`, {
      method: 'POST',
      body: JSON.stringify({ password: accessPasswordInput.trim() || undefined }),
    })
      .then((data) => {
        setAttemptId(data.attemptId);
        examStartTimeRef.current = Date.now();
        if (exam) {
          setOverallRemaining(exam.durationSeconds);
        }
        if ('completed' in data) {
          return submitAttempt(data.attemptId);
        }
        showQuestion(data);
      })
      .catch((e) => {
        setError(e instanceof ApiError ? e.message : 'Failed to start exam');
      })
      .finally(() => setSubmittingAnswer(false));
  }, [examId, exam, accessPasswordInput, showQuestion, submitAttempt]);

  const resumeExam = useCallback(
    (attId: string) => {
      setSubmittingAnswer(true);
      setError('');
      apiFetch<CurrentResponse>(`attempts/${attId}/current`)
        .then((data) => {
          if (exam) {
            setOverallRemaining(exam.durationSeconds);
          }
          if ('completed' in data) {
            return submitAttempt(attId);
          }
          showQuestion(data);
        })
        .catch((e) => {
          setError(e instanceof ApiError ? e.message : 'Failed to resume exam');
        })
        .finally(() => setSubmittingAnswer(false));
    },
    [exam, showQuestion, submitAttempt],
  );

  const submitAnswer = useCallback(
    (answerKey: AnswerKey | null, timedOut = false, customEssayText?: string) => {
      if (!question || submittedRef.current) return;
      submittedRef.current = true;
      setSelected(answerKey);
      setSubmittingAnswer(true);
      setError('');

      const textToSubmit = customEssayText !== undefined ? customEssayText : essayTextRef.current;
      const isEssay = question.question.questionType === 'ESSAY';
      const isTimedOut = timedOut || (!isEssay && answerKey === null);

      apiFetch<{ completed: boolean; nextQuestion: QuestionPayload | null }>(
        `attempts/${attemptId}/answer`,
        {
          method: 'POST',
          body: JSON.stringify({
            selectedAnswer: answerKey ?? undefined,
            essayText: isEssay ? (textToSubmit.trim() || undefined) : undefined,
            timedOut: isTimedOut,
          }),
        },
      )
        .then((res) => {
          if (res.completed || !res.nextQuestion) {
            return submitAttempt(attemptId);
          }
          showQuestion(res.nextQuestion);
        })
        .catch((e) => {
          submittedRef.current = false;
          setError(e instanceof ApiError ? e.message : 'Failed to save answer');
        })
        .finally(() => setSubmittingAnswer(false));
    },
    [question, attemptId, showQuestion, submitAttempt],
  );

  // Overall Exam Countdown Timer & Per-Question Countdown Timer
  useEffect(() => {
    if (phase !== 'question' || !question || !exam) return;

    const timer = window.setInterval(() => {
      // Question timer decrement
      setRemaining((prev) => {
        if (prev <= 1) {
          window.clearInterval(timer);
          if (!submittedRef.current) {
            submitAnswer(null, true);
          }
          return 0;
        }
        return prev - 1;
      });

      // Overall timer decrement
      setOverallRemaining((prev) => {
        if (prev <= 1) {
          window.clearInterval(timer);
          if (!submittedRef.current) {
            submitAttempt(attemptId);
          }
          return 0;
        }
        return prev - 1;
      });
    }, 1000);

    return () => window.clearInterval(timer);
  }, [phase, question, exam, attemptId, submitAnswer, submitAttempt]);

  // Prevent right-click & DevTools shortcuts during exam mode
  useEffect(() => {
    if (phase !== 'question') return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (
        e.key === 'F12' ||
        (e.ctrlKey && e.shiftKey && (e.key === 'I' || e.key === 'J' || e.key === 'C')) ||
        (e.ctrlKey && e.key === 'u')
      ) {
        e.preventDefault();
        e.stopPropagation();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [phase]);

  // Loading Screen
  if (phase === 'loading') {
    return (
      <div className="flex h-screen w-full items-center justify-center bg-slate-950 text-slate-100">
        <LoadingRow label="Preparing secure examination environment…" />
      </div>
    );
  }

  // Error Screen
  if (phase === 'error') {
    return (
      <div className="flex h-screen w-full flex-col items-center justify-center bg-slate-950 p-6 text-slate-100">
        <div className="w-full max-w-md space-y-4 rounded-2xl border border-red-900/60 bg-slate-900 p-6 text-center">
          <div className="text-4xl text-red-500">⚠️</div>
          <h2 className="text-xl font-bold text-slate-100">Unable to Start Exam</h2>
          <p className="text-sm text-slate-400">{error || 'An error occurred while setting up the examination.'}</p>
          <div className="pt-2">
            <Link
              href="/take-exams"
              className="inline-flex items-center justify-center rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-indigo-500"
            >
              ← Return to Available Exams
            </Link>
          </div>
        </div>
      </div>
    );
  }

  // PRE-EXAM INSTRUCTION SCREEN
  if (phase === 'intro' && exam) {
    const attempt = exam.attempts[0] ?? null;
    const finished = attempt !== null && FINISHED_ATTEMPTS.includes(attempt.status);
    const inProgress = attempt?.status === 'IN_PROGRESS';
    const qCount = exam._count.questions || 1;
    const calculatedPerQ = Math.floor(exam.durationSeconds / qCount);
    const durationMins = Math.round(exam.durationSeconds / 60);

    return (
      <div className="flex min-h-screen w-full items-center justify-center bg-slate-950 p-4 text-slate-100 sm:p-8">
        <div className="w-full max-w-2xl space-y-6 rounded-3xl border border-slate-800 bg-slate-900/90 p-6 shadow-2xl backdrop-blur sm:p-8">
          <div>
            <div className="flex items-center gap-2">
              <span className="rounded-full bg-indigo-950 px-3 py-1 text-xs font-bold uppercase tracking-wider text-indigo-400 border border-indigo-800/60">
                Official Examination
              </span>
            </div>
            <h1 className="mt-3 text-2xl font-black tracking-tight text-white sm:text-3xl">
              {exam.title}
            </h1>
            <p className="mt-1 text-sm text-slate-400">
              {exam.subject.name} · {exam.class.name}
              {exam.arm ? ` (Arm ${exam.arm.name})` : ''}
            </p>
          </div>

          {/* Timing & Question Breakdown Cards */}
          <div className="grid grid-cols-2 gap-3 text-xs sm:grid-cols-4">
            <div className="rounded-2xl border border-slate-800 bg-slate-950/60 p-3.5">
              <span className="block text-slate-500">Questions</span>
              <strong className="text-base text-slate-100">{qCount} Questions</strong>
            </div>
            <div className="rounded-2xl border border-slate-800 bg-slate-950/60 p-3.5">
              <span className="block text-slate-500">Exam Duration</span>
              <strong className="text-base text-slate-100">{durationMins} Mins ({exam.durationSeconds}s)</strong>
            </div>
            <div className="rounded-2xl border border-indigo-900/60 bg-indigo-950/40 p-3.5">
              <span className="block text-indigo-300">Time / Question</span>
              <strong className="text-base text-indigo-200">{calculatedPerQ}s / Question</strong>
            </div>
            <div className="rounded-2xl border border-slate-800 bg-slate-950/60 p-3.5">
              <span className="block text-slate-500">Total Marks</span>
              <strong className="text-base text-slate-100">{Number(exam.totalMarks)} Marks</strong>
            </div>
          </div>

          {/* Speed Bonus Incentive Card */}
          {exam.speedBonusEnabled && exam.speedBonusTiers && (() => {
            let rawTiers: Array<{ maxSeconds?: number; secondsThreshold?: number; bonusMarks: number }> = [];
            if (typeof exam.speedBonusTiers === 'string') {
              try {
                rawTiers = JSON.parse(exam.speedBonusTiers);
              } catch {
                rawTiers = [];
              }
            } else if (Array.isArray(exam.speedBonusTiers)) {
              rawTiers = exam.speedBonusTiers as Array<{ maxSeconds?: number; secondsThreshold?: number; bonusMarks: number }>;
            }

            const validTiers = rawTiers
              .map((t) => ({
                maxSeconds: Number(t.maxSeconds ?? t.secondsThreshold ?? 0),
                bonusMarks: Number(t.bonusMarks ?? 0),
              }))
              .filter((t) => t.maxSeconds > 0 && t.bonusMarks > 0)
              .sort((a, b) => a.maxSeconds - b.maxSeconds);

            if (validTiers.length === 0) return null;

            return (
              <div className="rounded-2xl border border-amber-500/40 bg-amber-950/40 p-4 text-xs text-amber-200">
                <div className="flex items-center gap-2">
                  <span className="text-base">⚡</span>
                  <p className="font-bold text-amber-300">Cognitive Speed Bonus Active:</p>
                </div>
                <p className="mt-1 text-slate-300">Earn sequential bonus marks for quick, accurate responses:</p>
                <div className="mt-2 flex flex-wrap gap-2">
                  {validTiers.map((tier, idx) => (
                    <span
                      key={idx}
                      className="rounded-xl border border-amber-500/40 bg-amber-900/50 px-2.5 py-1 text-[11px] font-bold text-amber-200"
                    >
                      ≤ {tier.maxSeconds}s: <strong className="text-white">+{tier.bonusMarks} pts</strong>
                    </span>
                  ))}
                </div>
              </div>
            );
          })()}

          {/* Important Rules */}
          <div className="rounded-2xl border border-amber-900/40 bg-amber-950/30 p-4 text-xs text-amber-200">
            <p className="font-bold text-amber-300">⚠️ Examination Rules &amp; Protocols:</p>
            <ul className="mt-2 space-y-1.5 text-amber-200/90">
              <li>• Questions appear one at a time. Once an answer is selected, it persists and advances automatically.</li>
              <li>• <strong>No Backtracking</strong>: You cannot return to a previous question.</li>
              <li>• Unanswered questions automatically advance when their per-question timer expires.</li>
              <li>• Ensure you have a stable connection before clicking Start.</li>
            </ul>
          </div>

          {/* Password Prompt If Required */}
          {(exam.hasPassword || Boolean((exam as unknown as { accessPassword?: string }).accessPassword)) && !inProgress && (
            <div className="space-y-2.5 rounded-2xl border border-indigo-500/40 bg-indigo-950/70 p-4 shadow-lg">
              <div className="flex items-center justify-between">
                <label className="block text-xs font-black uppercase tracking-wider text-indigo-300">
                  🔒 Exam Access Password Required
                </label>
                <span className="rounded-full bg-indigo-900/90 px-2.5 py-0.5 text-[10px] font-bold text-indigo-200 border border-indigo-700/60">
                  Protected Assessment
                </span>
              </div>
              <div className="relative">
                <input
                  type="text"
                  name="examAccessPasscode"
                  id="exam-access-passcode"
                  autoComplete="off"
                  autoCorrect="off"
                  autoCapitalize="off"
                  spellCheck={false}
                  data-lpignore="true"
                  data-1p-ignore="true"
                  data-form-type="other"
                  style={
                    {
                      WebkitTextSecurity: showAccessPassword ? 'none' : 'disc',
                    } as React.CSSProperties
                  }
                  placeholder="Enter access passcode from your teacher"
                  value={accessPasswordInput}
                  onChange={(e) => setAccessPasswordInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && accessPasswordInput.trim()) {
                      void startExam();
                    }
                  }}
                  className="w-full rounded-xl border border-indigo-600/60 bg-slate-900 px-4 py-3 pr-11 text-sm font-semibold text-white placeholder:text-slate-500 focus:border-indigo-400 focus:ring-2 focus:ring-indigo-500/40 focus:outline-none transition"
                  autoFocus
                />
                <button
                  type="button"
                  onClick={() => setShowAccessPassword((prev) => !prev)}
                  tabIndex={-1}
                  aria-label={showAccessPassword ? 'Hide passcode' : 'Show passcode'}
                  className="absolute right-3 top-1/2 -translate-y-1/2 p-1 text-indigo-400 hover:text-indigo-200 focus:outline-none transition-colors rounded"
                >
                  {showAccessPassword ? (
                    <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                      <path strokeLinecap="round" strokeLinejoin="round" d="M13.875 18.825A10.05 10.05 0 0112 19c-4.478 0-8.268-2.943-9.543-7a9.97 9.97 0 011.563-3.029m5.858.908a3 3 0 114.243 4.243M9.878 9.878l4.242 4.242M9.88 9.88l-3.29-3.29m7.532 7.532l3.29 3.29M3 3l18 18" />
                    </svg>
                  ) : (
                    <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                      <path strokeLinecap="round" strokeLinejoin="round" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
                      <path strokeLinecap="round" strokeLinejoin="round" d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" />
                    </svg>
                  )}
                </button>
              </div>
              <p className="text-[11px] font-medium text-indigo-300/80">
                Your teacher has protected this exam. Enter the password provided by your teacher to begin.
              </p>
            </div>
          )}

          {error && (
            <div className="rounded-xl border border-red-800 bg-red-950 p-3 text-xs font-semibold text-red-200">
              ✕ {error}
            </div>
          )}

          <div className="flex items-center justify-between border-t border-slate-800 pt-4">
            <Link
              href="/take-exams"
              className="text-xs font-semibold text-slate-400 transition hover:text-slate-200"
            >
              ← Cancel &amp; Back
            </Link>

            {finished ? (
              <span className="text-sm font-semibold text-slate-400">Exam already completed</span>
            ) : (
              <Button
                onClick={
                  inProgress && attempt
                    ? () => resumeExam(attempt.id)
                    : () => {
                        if (
                          (exam.hasPassword ||
                            Boolean((exam as unknown as { accessPassword?: string }).accessPassword)) &&
                          !accessPasswordInput.trim()
                        ) {
                          setError('Please enter the exam access password to start.');
                          return;
                        }
                        void startExam();
                      }
                }
                loading={submittingAnswer}
                className="bg-indigo-600 px-8 py-3 text-base font-bold text-white hover:bg-indigo-500 shadow-lg shadow-indigo-600/30"
              >
                {inProgress ? 'Resume Examination →' : 'START EXAM →'}
              </Button>
            )}
          </div>
        </div>
      </div>
    );
  }

  // ACTIVE DEDICATED FULL-SCREEN EXAM MODE
  if (phase === 'question' && question && exam) {
    const isEssay = question.question.questionType === 'ESSAY';
    // Filter out null, undefined, empty-string, or whitespace-only option fields
    const validOptions = OPTION_KEYS.filter((opt) => {
      const text = question.question[opt.field];
      return typeof text === 'string' && text.trim().length > 0;
    });

    const progressPercentage = Math.round((question.sequenceOrder / question.totalQuestions) * 100);
    const wordCount = essayText.trim() ? essayText.trim().split(/\s+/).length : 0;
    const charCount = essayText.length;

    return (
      <div
        onContextMenu={(e) => e.preventDefault()}
        className="flex h-screen w-full flex-col justify-between bg-slate-950 text-slate-100 select-none overflow-hidden"
      >
        {/* TOP DEDICATED EXAM HEADER BAR */}
        <header className="flex h-16 shrink-0 items-center justify-between border-b border-slate-800 bg-slate-900/90 px-4 backdrop-blur sm:px-8">
          <div className="min-w-0">
            <h2 className="truncate text-base font-bold text-white sm:text-lg">
              {exam.title}
            </h2>
            <p className="truncate text-xs text-slate-400">
              {exam.subject.name} · {exam.class.name}
            </p>
          </div>

          <div className="flex items-center gap-3">
            {/* Overall Remaining Timer */}
            <div className="flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-950 px-3 py-1.5 text-xs font-mono font-bold text-slate-200">
              <span className="text-slate-400">OVERALL:</span>
              <span className="text-indigo-400">{formatSeconds(overallRemaining)}</span>
            </div>

            {/* Per-Question Live Timer */}
            <div
              className={`flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-mono font-bold transition ${
                remaining <= 5
                  ? 'border-red-600 bg-red-950 text-red-200 animate-pulse'
                  : 'border-indigo-800 bg-indigo-950 text-indigo-200'
              }`}
            >
              <span className="text-indigo-400">Q-TIMER:</span>
              <span>{remaining}s</span>
            </div>

            {/* Controlled End Exam Button */}
            <Button
              variant="secondary"
              size="sm"
              onClick={() => setConfirmEndOpen(true)}
              className="border-slate-700 bg-slate-800 text-xs font-semibold text-slate-300 hover:bg-slate-700"
            >
              End Exam
            </Button>
          </div>
        </header>

        {/* MAIN QUESTION AREA */}
        <main className="flex-1 overflow-y-auto p-4 sm:p-8 flex items-center justify-center">
          <div className="w-full max-w-3xl space-y-6">
            {/* Progress Badges */}
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800/80 pb-3">
              <div className="flex items-center gap-2">
                <span className="rounded-full bg-indigo-950 px-3 py-1 text-xs font-bold uppercase tracking-wider text-indigo-300 border border-indigo-800/50">
                  Question {question.sequenceOrder} of {question.totalQuestions}
                </span>
                {isEssay && (
                  <span className="rounded-full bg-purple-950 px-3 py-1 text-xs font-bold uppercase tracking-wider text-purple-300 border border-purple-800/50">
                    ✍️ Essay Response
                  </span>
                )}
              </div>

              <div className="flex gap-2 text-xs">
                <span className="rounded-lg bg-slate-800 px-2.5 py-1 font-medium text-slate-300">
                  {Number(question.question.marks || 1) *
                    Number(exam?.correctScore ?? 1)}{' '}
                  {Number(question.question.marks || 1) *
                    Number(exam?.correctScore ?? 1) ===
                  1
                    ? 'Mark'
                    : 'Marks'}
                </span>
                <span className="rounded-lg bg-slate-800 px-2.5 py-1 font-medium text-slate-300">
                  Difficulty: {question.question.difficultyLevel}
                </span>
              </div>
            </div>

            {/* Prominent Question Text */}
            <div className="py-2">
              <h1 className="text-xl font-bold leading-relaxed text-slate-100 sm:text-2xl md:text-3xl">
                {question.question.questionText}
              </h1>
            </div>

            {/* Objective vs Essay Form */}
            {!isEssay ? (
              /* Answer Selection Cards (Only Valid Non-Empty Options Rendered!) */
              <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
                {validOptions.map((opt) => {
                  const optText = question.question[opt.field];
                  const isSelected = selected === opt.key;
                  return (
                    <button
                      key={opt.key}
                      type="button"
                      disabled={submittingAnswer}
                      onClick={() => submitAnswer(opt.key)}
                      className={`group flex items-center gap-4 rounded-2xl border-2 p-4 text-left transition-all sm:p-5 ${
                        isSelected
                          ? 'border-indigo-500 bg-indigo-950/80 text-white shadow-lg shadow-indigo-950/50'
                          : 'border-slate-800 bg-slate-900/90 text-slate-200 hover:border-indigo-600 hover:bg-slate-800/90'
                      }`}
                    >
                      <span
                        className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-sm font-black transition ${
                          isSelected
                            ? 'bg-indigo-600 text-white'
                            : 'bg-slate-800 text-slate-400 group-hover:bg-indigo-900 group-hover:text-indigo-200'
                        }`}
                      >
                        {opt.key}
                      </span>
                      <span className="text-base font-semibold leading-normal sm:text-lg">
                        {optText}
                      </span>
                    </button>
                  );
                })}
              </div>
            ) : (
              /* Essay Typing Response Box */
              <div className="space-y-4">
                <div className="relative">
                  <textarea
                    rows={8}
                    value={essayText}
                    onChange={(e) => handleEssayChange(e.target.value)}
                    placeholder="Type your essay / written response here in full sentences and paragraphs…"
                    className="w-full rounded-2xl border-2 border-slate-700 bg-slate-900 p-4 text-base font-normal text-slate-100 placeholder-slate-500 focus:border-purple-500 focus:outline-hidden focus:ring-1 focus:ring-purple-500 transition shadow-inner leading-relaxed select-text"
                  />
                  <div className="absolute bottom-3 right-3 flex items-center gap-2 text-[11px] font-bold text-slate-400 bg-slate-950/80 px-2.5 py-1 rounded-lg border border-slate-800">
                    <span>{wordCount} words</span>
                    <span>·</span>
                    <span>{charCount} chars</span>
                  </div>
                </div>

                <div className="flex items-center justify-between">
                  <p className="text-xs text-slate-400">
                    💡 Responses are scored via AI assistance and confirmed by your teacher.
                  </p>
                  <Button
                    onClick={() => submitAnswer(null, false, essayText)}
                    loading={submittingAnswer}
                    disabled={essayText.trim().length === 0}
                    className="bg-purple-600 px-6 py-2.5 text-sm font-bold text-white hover:bg-purple-500 shadow-lg shadow-purple-600/30"
                  >
                    Submit Essay Response →
                  </Button>
                </div>
              </div>
            )}

            {error && (
              <div className="rounded-xl border border-red-800 bg-red-950/90 p-3 text-xs font-bold text-red-200">
                ✕ {error}
              </div>
            )}
          </div>
        </main>

        {/* BOTTOM INFORMATIONAL PROGRESS BAR */}
        <footer className="shrink-0 border-t border-slate-800 bg-slate-900/90 p-4 sm:px-8">
          <div className="mx-auto flex max-w-3xl items-center gap-4">
            <span className="text-xs font-semibold text-slate-400">
              Progress: {progressPercentage}% Complete
            </span>
            <div className="h-2 flex-1 overflow-hidden rounded-full bg-slate-800">
              <div
                className="h-full bg-indigo-500 transition-all duration-300"
                style={{ width: `${progressPercentage}%` }}
              />
            </div>
          </div>
        </footer>

        {/* Controlled End Exam Confirmation Dialog */}
        {confirmEndOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-xs p-4">
            <div className="w-full max-w-md space-y-4 rounded-3xl border border-slate-800 bg-slate-900 p-6 text-slate-100 shadow-2xl">
              <h3 className="text-lg font-bold text-white">End Examination?</h3>
              <p className="text-sm text-slate-300">
                Are you sure you want to end the examination now? Unanswered questions will remain unanswered and receive zero marks.
              </p>
              <div className="flex justify-end gap-3 pt-2">
                <Button
                  variant="secondary"
                  onClick={() => setConfirmEndOpen(false)}
                  className="border-slate-700 bg-slate-800 text-xs text-slate-300 hover:bg-slate-700"
                >
                  Continue Exam
                </Button>
                <Button
                  onClick={() => {
                    setConfirmEndOpen(false);
                    submitAttempt(attemptId);
                  }}
                  loading={submittingAnswer}
                  className="bg-red-600 text-xs font-bold text-white hover:bg-red-500"
                >
                  Confirm & End Exam
                </Button>
              </div>
            </div>
          </div>
        )}
      </div>
    );
  }

  // EXAM RESULTS & REVIEW SUMMARY SCREEN (`phase === 'finished'`)
  if (phase === 'finished' && result && exam) {
    const hasPendingEssays =
      result.answers?.some(
        (a) =>
          (a.question?.questionType === 'ESSAY' || a.essayText != null) &&
          a.gradingStatus !== 'TEACHER_GRADED' &&
          a.teacherScore == null,
      ) ?? false;

    const totalMarks = Number(result.totalMarks) || Number(exam.totalMarks) || 100;
    const totalEarned = Number((Number(result.totalMarksObtained) || 0).toFixed(2));
    const percentage =
      totalMarks > 0
        ? Math.min(100, Math.round((totalEarned / totalMarks) * 100))
        : Math.round(result.accuracyScore || 0);

    const incorrectCount = Math.max(0, result.totalAnswered - result.totalCorrect);
    const durationMins = Math.floor((result.totalTimeSpentSeconds || 0) / 60);
    const durationSecs = (result.totalTimeSpentSeconds || 0) % 60;

    if (hasPendingEssays) {
      return (
        <div className="flex min-h-screen w-full items-center justify-center bg-slate-950 p-4 text-slate-100 sm:p-8">
          <div className="w-full max-w-2xl space-y-6 rounded-3xl border border-purple-900/50 bg-slate-900/95 p-6 shadow-2xl backdrop-blur sm:p-8">
            <div className="text-center space-y-3">
              <div className="mx-auto flex h-20 w-20 items-center justify-center rounded-full border-4 border-purple-500/40 bg-purple-950/70 text-3xl font-black text-purple-300">
                ⏳
              </div>
              <h2 className="text-2xl font-black text-white">Written Assessment Submitted</h2>
              <p className="text-sm text-slate-400">
                {exam.title} · {exam.subject.name} ({exam.class.name})
              </p>
            </div>

            <div className="rounded-2xl border border-purple-800/60 bg-purple-950/40 p-4 text-xs text-purple-200">
              <div className="flex items-center gap-2">
                <span className="text-base">📝</span>
                <strong className="text-purple-300 font-bold text-sm">Under Academic Review &amp; Grading</strong>
              </div>
              <p className="mt-1.5 text-slate-300 leading-relaxed">
                Your written essay responses have been securely submitted. Written assessments undergo teacher grading (with advisory AI scoring assistance). Your final score and teacher feedback will be available under <strong>My Results</strong> once grading is finalized.
              </p>
            </div>

            <div className="grid grid-cols-2 gap-3 text-xs sm:grid-cols-4">
              <div className="rounded-2xl border border-slate-800 bg-slate-950/60 p-3.5">
                <span className="block text-slate-500 uppercase tracking-wider text-[10px] font-bold">Questions</span>
                <strong className="text-base text-slate-100">
                  {result.totalAnswered} / {exam._count?.questions || result.totalAnswered} Answered
                </strong>
              </div>
              <div className="rounded-2xl border border-slate-800 bg-slate-950/60 p-3.5">
                <span className="block text-slate-500 uppercase tracking-wider text-[10px] font-bold">Time Spent</span>
                <strong className="text-base text-slate-100">
                  {durationMins}m {durationSecs}s
                </strong>
              </div>
              <div className="rounded-2xl border border-purple-900/60 bg-purple-950/50 p-3.5">
                <span className="block text-purple-300 uppercase tracking-wider text-[10px] font-bold">Status</span>
                <strong className="text-sm text-purple-200">⏳ Pending Grading</strong>
              </div>
              <div className="rounded-2xl border border-slate-800 bg-slate-950/60 p-3.5">
                <span className="block text-slate-500 uppercase tracking-wider text-[10px] font-bold">Total Marks</span>
                <strong className="text-base text-slate-100">{totalMarks} Marks</strong>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-end gap-3 border-t border-slate-800 pt-4">
              <Link
                href={`/results/${examId}/${attemptId}`}
                className="inline-flex items-center justify-center rounded-xl border border-purple-800 bg-purple-950 px-4 py-2.5 text-xs font-bold text-purple-200 transition hover:bg-purple-900"
              >
                Review Submitted Answers →
              </Link>
              <Link
                href="/take-exams"
                className="inline-flex items-center justify-center rounded-xl bg-indigo-600 px-5 py-2.5 text-xs font-bold text-white transition hover:bg-indigo-500"
              >
                Back to Available Exams
              </Link>
            </div>
          </div>
        </div>
      );
    }

    return (
      <div className="flex min-h-screen w-full items-center justify-center bg-slate-950 p-4 text-slate-100 sm:p-8">
        <div className="w-full max-w-2xl space-y-6 rounded-3xl border border-slate-800 bg-slate-900/90 p-6 shadow-2xl backdrop-blur sm:p-8">
          <div className="text-center space-y-2">
            <div className="mx-auto flex h-20 w-20 items-center justify-center rounded-full border-4 border-indigo-500/40 bg-indigo-950/60 text-2xl font-black text-indigo-300">
              {percentage}%
            </div>
            <h2 className="text-2xl font-bold text-white">Examination Completed</h2>
            <p className="text-sm text-slate-400">
              {exam.title} · {exam.subject.name} ({exam.class.name})
            </p>
          </div>

          {/* Clean Academic Score Breakdown */}
          <div className="grid grid-cols-2 gap-3 text-xs sm:grid-cols-4">
            <div className="rounded-2xl border border-indigo-500/30 bg-indigo-950/40 p-3.5">
              <span className="block text-indigo-300 uppercase tracking-wider text-[10px] font-bold">Score Obtained</span>
              <strong className="text-lg text-indigo-200">
                {totalEarned} / {totalMarks}
              </strong>
              <span className="block text-[10px] text-indigo-400/80 mt-0.5">
                {percentage}% Score
              </span>
            </div>
            <div className="rounded-2xl border border-emerald-500/30 bg-emerald-950/40 p-3.5">
              <span className="block text-emerald-300 uppercase tracking-wider text-[10px] font-bold">Correct</span>
              <strong className="text-lg text-emerald-300">{result.totalCorrect}</strong>
              <span className="block text-[10px] text-emerald-400/80 mt-0.5">
                of {result.totalAnswered} answered
              </span>
            </div>
            <div className="rounded-2xl border border-rose-500/30 bg-rose-950/30 p-3.5">
              <span className="block text-rose-300 uppercase tracking-wider text-[10px] font-bold">Incorrect</span>
              <strong className="text-lg text-rose-300">{incorrectCount}</strong>
              <span className="block text-[10px] text-rose-400/80 mt-0.5">
                wrong answers
              </span>
            </div>
            <div className="rounded-2xl border border-amber-500/30 bg-amber-950/30 p-3.5">
              <span className="block text-amber-300 uppercase tracking-wider text-[10px] font-bold">Timeouts</span>
              <strong className="text-lg text-amber-400">{result.totalTimeouts}</strong>
              <span className="block text-[10px] text-amber-400/80 mt-0.5">
                unanswered
              </span>
            </div>
          </div>

          <div className="flex justify-end gap-3 border-t border-slate-800 pt-4">
            <Link
              href={`/results/${examId}/${attemptId}`}
              className="inline-flex items-center justify-center rounded-xl border border-indigo-800 bg-indigo-950 px-4 py-2.5 text-xs font-bold text-indigo-200 transition hover:bg-indigo-900"
            >
              Review Question Details →
            </Link>
            <Link
              href="/take-exams"
              className="inline-flex items-center justify-center rounded-xl bg-indigo-600 px-5 py-2.5 text-xs font-bold text-white transition hover:bg-indigo-500"
            >
              Back to Available Exams
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return null;
}
