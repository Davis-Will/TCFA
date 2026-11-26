'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { apiFetch, ApiError } from '@/lib/api';
import {
  ErrorBanner,
  LoadingRow,
  PageHeader,
} from '@/components/ui';

interface ReviewAnswer {
  id: string;
  questionId: string;
  sequenceOrder: number;
  selectedAnswer: string | null;
  essayText?: string | null;
  essayStatus?: string | null;
  essayScore?: number | null;
  isAnswered: boolean;
  isCorrect: boolean;
  timedOut: boolean;
  marksAwarded: number;
  speedBonusAwarded: number;
  timeTakenSeconds: number | null;
  responseTimeMs: number | null;
  essayEvaluation?: {
    feedback?: string | null;
    aiScore?: number | null;
    teacherScore?: number | null;
    status?: string | null;
    confidenceScore?: number | null;
  } | null;
  question: {
    questionType?: string | null;
    questionText: string;
    optionA?: string | null;
    optionB?: string | null;
    optionC?: string | null;
    optionD?: string | null;
    correctAnswer?: string | null;
    expectedAnswer?: string | null;
    markingGuidance?: string | null;
    explanation?: string | null;
    marks?: number;
    timeLimitSeconds?: number | null;
  };
}

interface ReviewData {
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
  exam: {
    title: string;
    durationSeconds?: number;
    perQuestionTimeSeconds?: number | null;
    scoringStrategy?: 'MANUAL_LEGACY' | 'TCFA_STANDARD' | 'DYNAMIC_PERCENTAGE' | null;
    scoringSnapshot?: Record<string, unknown> | null;
    speedBonusEnabled?: boolean;
    speedBonusTiers?: unknown;
    totalMarks?: number | string;
    correctScore?: number | string | null;
    wrongDeduction?: number | string | null;
    timeoutScore?: number | string | null;
  };
  cognitiveResult: {
    accuracy: number;
    fluencyLevel: string;
    speedSeconds: number;
    computedAt: string;
  } | null;
  answers: ReviewAnswer[];
}

export function ReviewClient({
  examId,
  attemptId,
}: {
  examId: string;
  attemptId: string;
  roleCode?: string;
}) {
  const [review, setReview] = useState<ReviewData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [filter, setFilter] = useState<'all' | 'correct' | 'pending' | 'wrong' | 'timedout'>('all');

  useEffect(() => {
    apiFetch<ReviewData>(`exams/${examId}/attempts/${attemptId}`)
      .then((data) => {
        setReview(data);
        setLoading(false);
      })
      .catch((e) => {
        setError(e instanceof ApiError ? e.message : 'Failed to load review');
        setLoading(false);
      });
  }, [examId, attemptId]);

  const isPendingAnswer = (a: ReviewAnswer) => {
    const isEssay = a.question.questionType === 'ESSAY' || a.essayText != null;
    return isEssay && !a.isCorrect && Number(a.marksAwarded ?? 0) === 0 && a.essayStatus !== 'TEACHER_GRADED' && !a.timedOut;
  };

  const filteredQuestions = review
    ? review.answers.filter((a) => {
        if (filter === 'correct') return a.isCorrect;
        if (filter === 'pending') return isPendingAnswer(a);
        if (filter === 'wrong') return !a.isCorrect && !a.timedOut && !isPendingAnswer(a);
        if (filter === 'timedout') return a.timedOut;
        return true;
      })
    : [];

  const pendingCount = review ? review.answers.filter(isPendingAnswer).length : 0;
  const correctCount = review ? review.answers.filter((a) => a.isCorrect).length : 0;
  const incorrectCount = review ? review.answers.filter((a) => !a.isCorrect && !a.timedOut && !isPendingAnswer(a)).length : 0;
  const timeoutCount = review ? review.answers.filter((a) => a.timedOut).length : 0;

  const FILTER_TABS: Array<{
    key: typeof filter;
    label: string;
    count: number;
  }> = review
    ? [
        { key: 'all', label: 'All Questions', count: review.answers.length },
        ...(pendingCount > 0
          ? [{ key: 'pending' as const, label: '⏳ Pending Grading', count: pendingCount }]
          : []),
        { key: 'correct', label: '✓ Correct', count: correctCount },
        { key: 'wrong', label: '✗ Incorrect', count: incorrectCount },
        { key: 'timedout', label: '⏰ Timed Out', count: timeoutCount },
      ]
    : [];

  const totalExamMarks = Number(review?.totalMarks ?? 0) || Number(review?.exam?.totalMarks ?? 0) || 100;
  const totalQuestionsCount = review?.answers?.length || 1;

  const wrongDeduction = Number(review?.exam?.wrongDeduction ?? 0);
  const totalWrongDeductions = Number((incorrectCount * wrongDeduction).toFixed(2));

  // Compute knowledge marks earned
  const rawKnowledgeMarks = review
    ? review.answers
        .filter((a) => a.isCorrect)
        .reduce(
          (sum, a) =>
            sum +
            (a.marksAwarded != null && Number(a.marksAwarded) > 0
              ? Number(a.marksAwarded)
              : (Number(a.question?.marks) || 1) * Number(review.exam?.correctScore ?? 1)),
          0,
        )
    : 0;

  const knowledgeMarksEarned = Math.max(0, Number((rawKnowledgeMarks - totalWrongDeductions).toFixed(2)));

  // Final score obtained
  const totalEarnedScore = review
    ? Math.min(
        totalExamMarks,
        Number((Number(review.totalMarksObtained) || knowledgeMarksEarned).toFixed(2)),
      )
    : 0;

  const accuracyPct = Math.round(
    review?.cognitiveResult?.accuracy ?? Number(review?.accuracyScore ?? 0),
  );

  const examDuration = review?.exam?.durationSeconds ?? (totalQuestionsCount * 10);
  const authoritativeItemLimit =
    review?.exam?.perQuestionTimeSeconds && review.exam.perQuestionTimeSeconds > 0
      ? review.exam.perQuestionTimeSeconds
      : Math.floor(examDuration / totalQuestionsCount);

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <PageHeader
        title="Question-by-Question Review"
        description={review ? `Detailed response analysis for ${review.exam.title}` : undefined}
      />

      {error && (
        <div className="mb-4 space-y-4">
          <ErrorBanner message={error} />
          {error.toLowerCase().includes('in progress') && (
            <div className="rounded-2xl border border-indigo-200 bg-indigo-50 p-5 text-center dark:border-indigo-900/50 dark:bg-indigo-950/30">
              <p className="text-sm font-bold text-indigo-900 dark:text-indigo-200">
                This examination is still in progress. Results are not available until the attempt is submitted.
              </p>
              <div className="mt-3">
                <Link
                  href={`/take-exams/run/${examId}`}
                  className="inline-flex items-center justify-center rounded-xl bg-indigo-600 px-4 py-2 text-xs font-bold text-white shadow-sm transition hover:bg-indigo-700"
                >
                  Resume Examination →
                </Link>
              </div>
            </div>
          )}
        </div>
      )}

      {loading && <LoadingRow label="Loading question review logs…" />}

      {!loading && !error && review && (
        <div className="space-y-6">
          {/* TOP SUMMARY SCORECARD */}
          {/* TOP SUMMARY SCORECARD */}
          <div className="rounded-3xl border border-zinc-200 bg-white p-6 shadow-sm dark:border-zinc-800 dark:bg-zinc-900">
            {pendingCount > 0 && (
              <div className="mb-4 rounded-2xl border border-purple-200 bg-purple-50/80 p-4 dark:border-purple-900/60 dark:bg-purple-950/40 text-purple-900 dark:text-purple-200">
                <div className="flex items-center gap-2">
                  <span className="text-base">⏳</span>
                  <h4 className="text-xs font-black uppercase tracking-wider">
                    Written Essay Responses Under Academic Review
                  </h4>
                </div>
                <p className="mt-1 text-xs text-purple-800/90 dark:text-purple-300/90 leading-relaxed">
                  {pendingCount} written essay response{pendingCount > 1 ? 's are' : ' is'} currently awaiting teacher evaluation and AI advisory grading. Objective scores are computed below; final marks and feedback will be updated once grading is completed.
                </p>
              </div>
            )}

            <div className="flex flex-col gap-6 sm:flex-row sm:items-center">
              <div className="flex shrink-0 items-center justify-center">
                <div className="flex h-24 w-24 flex-col items-center justify-center rounded-2xl border-4 border-indigo-100 bg-indigo-50 dark:border-indigo-900 dark:bg-indigo-950/50">
                  <span className="text-2xl font-black text-indigo-700 dark:text-indigo-300">
                    {accuracyPct}%
                  </span>
                  <span className="text-[10px] font-bold uppercase tracking-wider text-indigo-500">
                    Accuracy
                  </span>
                </div>
              </div>

              <dl className="grid flex-1 grid-cols-2 gap-2 text-xs sm:grid-cols-4 lg:grid-cols-6">
                <div className="rounded-2xl border border-zinc-100 bg-zinc-50/70 p-3 dark:border-zinc-800 dark:bg-zinc-800/40">
                  <dt className="font-bold uppercase tracking-wide text-zinc-500 dark:text-slate-400">Score</dt>
                  <dd className="mt-1 text-base font-black text-zinc-950 dark:text-white">
                    {parseFloat(totalEarnedScore.toFixed(2))}
                  </dd>
                  <span className="text-[10px] text-zinc-400">
                    / {totalExamMarks} marks
                  </span>
                </div>
                <div className="rounded-2xl border border-emerald-100 bg-emerald-50/70 p-3 dark:border-emerald-950 dark:bg-emerald-950/40">
                  <dt className="font-bold uppercase tracking-wide text-emerald-600 dark:text-emerald-400">Correct</dt>
                  <dd className="mt-1 text-base font-black text-emerald-700 dark:text-emerald-300">
                    {correctCount}
                  </dd>
                  <span className="text-[10px] text-emerald-600/70 dark:text-emerald-400/70">
                    of {review.answers.length}
                  </span>
                </div>
                {pendingCount > 0 && (
                  <div className="rounded-2xl border border-purple-100 bg-purple-50/70 p-3 dark:border-purple-950 dark:bg-purple-950/40">
                    <dt className="font-bold uppercase tracking-wide text-purple-600 dark:text-purple-400">Pending</dt>
                    <dd className="mt-1 text-base font-black text-purple-700 dark:text-purple-300">
                      {pendingCount}
                    </dd>
                    <span className="text-[10px] text-purple-600/70 dark:text-purple-400/70">
                      essay reviews
                    </span>
                  </div>
                )}
                <div className="rounded-2xl border border-rose-100 bg-rose-50/70 p-3 dark:border-rose-950 dark:bg-rose-950/40">
                  <dt className="font-bold uppercase tracking-wide text-rose-600 dark:text-rose-400">Incorrect</dt>
                  <dd className="mt-1 text-base font-black text-rose-700 dark:text-rose-300">
                    {incorrectCount}
                  </dd>
                  <span className="text-[10px] text-rose-600/70 dark:text-rose-400/70">
                    wrong answers
                  </span>
                </div>
                <div className="rounded-2xl border border-amber-100 bg-amber-50/70 p-3 dark:border-amber-950 dark:bg-amber-950/40">
                  <dt className="font-bold uppercase tracking-wide text-amber-600 dark:text-amber-400">Timeouts</dt>
                  <dd className="mt-1 text-base font-black text-amber-700 dark:text-amber-300">
                    {timeoutCount}
                  </dd>
                  <span className="text-[10px] text-amber-600/70 dark:text-amber-400/70">
                    unanswered
                  </span>
                </div>
              </dl>
            </div>
          </div>

          {/* FILTER TABS */}
          <div className="flex flex-wrap gap-2">
            {FILTER_TABS.map((tab) => (
              <button
                key={tab.key}
                type="button"
                onClick={() => setFilter(tab.key)}
                className={`rounded-xl px-4 py-2 text-xs font-bold transition-all ${
                  filter === tab.key
                    ? 'bg-indigo-600 text-white shadow-md shadow-indigo-500/20'
                    : 'border border-zinc-200 bg-white text-zinc-600 hover:bg-zinc-50 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300 dark:hover:bg-zinc-800'
                }`}
              >
                {tab.label}{' '}
                <span
                  className={
                    filter === tab.key ? 'text-indigo-200' : 'text-zinc-400'
                  }
                >
                  ({tab.count})
                </span>
              </button>
            ))}
          </div>

          {/* QUESTION ITEMS LIST */}
          {filteredQuestions.length === 0 ? (
            <div className="rounded-3xl border border-zinc-200 bg-white p-12 text-center text-zinc-500 dark:border-zinc-800 dark:bg-zinc-900">
              <p className="text-sm font-bold">No questions found in this category.</p>
            </div>
          ) : (
            filteredQuestions.map((a) => {
              const optTexts: Record<string, string | null | undefined> = {
                A: a.question.optionA,
                B: a.question.optionB,
                C: a.question.optionC,
                D: a.question.optionD,
              };

              const isEssay = a.question.questionType === 'ESSAY' || a.essayText != null;
              const isPending = isPendingAnswer(a);

              const timeSec =
                a.responseTimeMs != null
                  ? (a.responseTimeMs / 1000).toFixed(1)
                  : a.timeTakenSeconds != null
                  ? Number(a.timeTakenSeconds).toFixed(1)
                  : null;

              const expectedLimit = authoritativeItemLimit;

              return (
                <div
                  key={a.id}
                  className="overflow-hidden rounded-3xl border border-zinc-200 bg-white shadow-xs dark:border-zinc-800 dark:bg-zinc-900"
                >
                  {/* Color-coded accent strip */}
                  <div
                    className={`h-2 ${
                      a.isCorrect
                        ? 'bg-emerald-500'
                        : isPending
                        ? 'bg-purple-500'
                        : a.timedOut
                        ? 'bg-amber-500'
                        : a.isAnswered
                        ? 'bg-rose-500'
                        : 'bg-zinc-400'
                    }`}
                  />

                  <div className="space-y-4 p-6">
                    {/* Header: Question sequence + status badge + marks */}
                    <div className="flex flex-wrap items-center justify-between gap-3 border-b border-zinc-100 pb-3 dark:border-zinc-800">
                      <div className="flex items-center gap-2">
                        <span className="flex h-7 w-7 items-center justify-center rounded-xl bg-zinc-900 text-xs font-black text-white dark:bg-zinc-100 dark:text-zinc-900">
                          {a.sequenceOrder}
                        </span>
                        <span className="text-xs font-black uppercase tracking-wider text-zinc-400">
                          Question {a.sequenceOrder}
                        </span>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          className={`inline-flex items-center gap-1 rounded-full border px-3 py-1 text-xs font-black ${
                            a.isCorrect
                              ? 'border-emerald-300 bg-emerald-50 text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950/70 dark:text-emerald-300'
                              : isPending
                              ? 'border-purple-300 bg-purple-50 text-purple-800 dark:border-purple-800 dark:bg-purple-950/70 dark:text-purple-300'
                              : a.timedOut
                              ? 'border-amber-300 bg-amber-50 text-amber-800 dark:border-amber-800 dark:bg-amber-950/70 dark:text-amber-300'
                              : a.isAnswered
                              ? 'border-rose-300 bg-rose-50 text-rose-800 dark:border-rose-800 dark:bg-rose-950/70 dark:text-rose-300'
                              : 'border-zinc-300 bg-zinc-100 text-zinc-700 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-300'
                          }`}
                        >
                          {a.isCorrect
                            ? '✓ Correct'
                            : isPending
                            ? '⏳ Pending Teacher / AI Grading'
                            : a.timedOut
                            ? '⏰ Timed Out'
                            : a.isAnswered
                            ? '✗ Incorrect'
                            : '— Skipped'}
                        </span>

                        {/* Marks Badge */}
                        <div className="flex items-center gap-1.5 text-xs">
                          {isPending ? (
                            <span className="rounded-xl border border-purple-200 bg-purple-50 px-2.5 py-1 font-bold text-purple-900 dark:border-purple-800 dark:bg-purple-950/60 dark:text-purple-300">
                              Status: <strong className="text-purple-800 dark:text-purple-200">⏳ Pending Grading</strong> (Max {a.question.marks || 1} marks)
                            </span>
                          ) : (
                            <span className={`rounded-xl border px-2.5 py-1 font-bold ${
                              a.isCorrect
                                ? 'border-emerald-200 bg-emerald-50 text-emerald-900 dark:border-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
                                : 'border-zinc-200 bg-zinc-50 text-zinc-600 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-400'
                            }`}>
                              Marks Awarded: <strong className="font-black">{Number(a.marksAwarded || 0)} / {a.question.marks || 1}</strong>
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    {/* Question text */}
                    <div className="space-y-1">
                      {isEssay && (
                        <span className="inline-flex items-center gap-1 rounded-md bg-purple-100 px-2 py-0.5 text-[10px] font-black uppercase tracking-wider text-purple-900 dark:bg-purple-950/70 dark:text-purple-300 border border-purple-300 dark:border-purple-800">
                          ✍️ Essay / Written Response
                        </span>
                      )}
                      <p className="text-base font-bold text-zinc-950 leading-relaxed dark:text-slate-100">
                        {a.question.questionText}
                      </p>
                    </div>

                    {!isEssay ? (
                      <>
                        {/* All 4 Multiple-Choice Options with Full Text */}
                        <div className="space-y-2">
                          <span className="block text-[11px] font-black uppercase tracking-wider text-zinc-400">
                            Answer Choices
                          </span>
                          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                            {(['A', 'B', 'C', 'D'] as const).map((letter) => {
                              const optText = optTexts[letter];
                              if (optText == null || optText.trim() === '') return null;

                              const isSelected = a.selectedAnswer === letter;
                              const isCorrectOpt = a.question.correctAnswer === letter;

                              let containerCls =
                                'border-zinc-200 bg-zinc-50/70 text-zinc-800 dark:border-zinc-800 dark:bg-zinc-800/40 dark:text-zinc-200';
                              let badgeEl = null;

                              if (isSelected && isCorrectOpt) {
                                containerCls =
                                  'border-emerald-500 bg-emerald-50/80 text-emerald-950 ring-2 ring-emerald-500/20 dark:border-emerald-600 dark:bg-emerald-950/60 dark:text-emerald-200';
                                badgeEl = (
                                  <span className="ml-auto shrink-0 inline-flex items-center gap-1 rounded-md bg-emerald-200/80 px-2 py-0.5 text-[10px] font-black text-emerald-900 dark:bg-emerald-900 dark:text-emerald-200">
                                    ✓ Your Answer (Correct)
                                  </span>
                                );
                              } else if (isSelected && !isCorrectOpt) {
                                containerCls =
                                  'border-rose-500 bg-rose-50/80 text-rose-950 ring-2 ring-rose-500/20 dark:border-rose-600 dark:bg-rose-950/60 dark:text-rose-200';
                                badgeEl = (
                                  <span className="ml-auto shrink-0 inline-flex items-center gap-1 rounded-md bg-rose-200/80 px-2 py-0.5 text-[10px] font-black text-rose-900 dark:bg-rose-900 dark:text-rose-200">
                                    ✗ Your Answer (Incorrect)
                                  </span>
                                );
                              } else if (isCorrectOpt) {
                                containerCls =
                                  'border-emerald-400 bg-emerald-50/40 text-emerald-950 dark:border-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-200';
                                badgeEl = (
                                  <span className="ml-auto shrink-0 inline-flex items-center gap-1 rounded-md bg-emerald-100 px-2 py-0.5 text-[10px] font-black text-emerald-800 dark:bg-emerald-900/60 dark:text-emerald-300">
                                    ✓ Correct Answer
                                  </span>
                                );
                              }

                              return (
                                <div
                                  key={letter}
                                  className={`flex items-start gap-3 rounded-2xl border p-3.5 transition-all ${containerCls}`}
                                >
                                  <span
                                    className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-xl text-xs font-black ${
                                      isSelected && isCorrectOpt
                                        ? 'bg-emerald-600 text-white'
                                        : isSelected && !isCorrectOpt
                                        ? 'bg-rose-600 text-white'
                                        : isCorrectOpt
                                        ? 'bg-emerald-600 text-white'
                                        : 'bg-zinc-200 text-zinc-700 dark:bg-zinc-700 dark:text-zinc-300'
                                    }`}
                                  >
                                    {letter}
                                  </span>
                                  <div className="flex-1 min-w-0">
                                    <p className="text-sm font-semibold leading-snug">{optText}</p>
                                  </div>
                                  {badgeEl}
                                </div>
                              );
                            })}
                          </div>
                        </div>

                        {/* Answer Comparison Callout Cards */}
                        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 pt-1">
                          {/* Student's Answer */}
                          <div
                            className={`rounded-2xl border p-4 text-xs ${
                              a.isCorrect
                                ? 'border-emerald-300 bg-emerald-50/70 text-emerald-950 dark:border-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-200'
                                : a.timedOut
                                ? 'border-amber-300 bg-amber-50/70 text-amber-950 dark:border-amber-800 dark:bg-amber-950/50 dark:text-amber-200'
                                : 'border-rose-300 bg-rose-50/70 text-rose-950 dark:border-rose-800 dark:bg-rose-950/50 dark:text-rose-200'
                            }`}
                          >
                            <span className="block font-black uppercase tracking-wider text-[10px] opacity-75 mb-1.5">
                              Your Selected Answer
                            </span>
                            {a.selectedAnswer ? (
                              <div className="flex items-start gap-2">
                                <span className="text-base font-black shrink-0">{a.selectedAnswer}:</span>
                                <span className="text-sm font-bold leading-snug">
                                  {optTexts[a.selectedAnswer] || a.selectedAnswer}
                                </span>
                              </div>
                            ) : (
                              <p className="text-xs font-bold italic text-amber-800 dark:text-amber-300">
                                ⏰ No answer provided (Timed out / Skipped)
                              </p>
                            )}
                          </div>

                          {/* Correct Answer */}
                          {a.question.correctAnswer && (
                            <div className="rounded-2xl border border-emerald-300 bg-emerald-50/70 p-4 text-xs text-emerald-950 dark:border-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-200">
                              <span className="block font-black uppercase tracking-wider text-[10px] text-emerald-800 dark:text-emerald-300 mb-1.5">
                                Official Correct Answer
                              </span>
                              <div className="flex items-start gap-2">
                                <span className="text-base font-black text-emerald-900 dark:text-white shrink-0">
                                  {a.question.correctAnswer}:
                                </span>
                                <span className="text-sm font-bold text-emerald-950 dark:text-emerald-100 leading-snug">
                                  {optTexts[a.question.correctAnswer] || a.question.correctAnswer}
                                </span>
                                <span className="ml-auto font-black text-emerald-700 dark:text-emerald-300">✓</span>
                              </div>
                            </div>
                          )}
                        </div>
                      </>
                    ) : (
                      /* Essay Response Review Card */
                      <div className="space-y-3 pt-1">
                        <div className="rounded-2xl border border-purple-200 bg-purple-50/60 p-4 text-xs text-purple-950 dark:border-purple-900/50 dark:bg-purple-950/40 dark:text-purple-200">
                          <div className="flex items-center justify-between mb-2">
                            <span className="font-black uppercase tracking-wider text-[10px] text-purple-900 dark:text-purple-300">
                              Student Submitted Essay Response
                            </span>
                            <span className="text-[11px] font-semibold text-purple-700 dark:text-purple-300">
                              {a.essayText?.trim() ? a.essayText.trim().split(/\s+/).length : 0} words
                            </span>
                          </div>
                          {a.essayText ? (
                            <p className="whitespace-pre-wrap text-sm leading-relaxed text-zinc-900 dark:text-zinc-100 font-normal">
                              {a.essayText}
                            </p>
                          ) : (
                            <p className="text-xs font-bold italic text-amber-800 dark:text-amber-300">
                              ⏰ No essay response written (Timed out / Blank)
                            </p>
                          )}
                        </div>

                        {/* Grading feedback if available */}
                        {a.essayEvaluation?.feedback && (
                          <div className="rounded-2xl border border-indigo-200 bg-indigo-50/80 p-4 text-xs text-indigo-950 dark:border-indigo-900/50 dark:bg-indigo-950/40 dark:text-indigo-200">
                            <span className="block font-black uppercase tracking-wider text-indigo-900 dark:text-indigo-300 mb-1">
                              💬 Evaluator Feedback
                            </span>
                            <p className="text-sm leading-relaxed font-medium">
                              {a.essayEvaluation.feedback}
                            </p>
                          </div>
                        )}
                      </div>
                    )}

                    {/* Explanation */}
                    {a.question.explanation && (
                      <div className="rounded-2xl border border-indigo-200 bg-indigo-50/80 p-4 text-xs text-indigo-950 dark:border-indigo-900/50 dark:bg-indigo-950/40 dark:text-indigo-200">
                        <span className="block font-black uppercase tracking-wider text-indigo-900 dark:text-indigo-300 mb-1.5">
                          💡 Question Explanation &amp; Rationale
                        </span>
                        <p className="text-sm font-medium leading-relaxed">{a.question.explanation}</p>
                      </div>
                    )}

                    {/* Response Telemetry & Pacing Footer */}
                    <div className="flex flex-wrap items-center justify-between gap-3 border-t border-zinc-100 pt-3 text-xs dark:border-zinc-800">
                      <div className="flex items-center gap-2">
                        <span className="font-bold text-zinc-500 dark:text-zinc-400">Response Time:</span>
                        <span className="font-extrabold text-zinc-950 dark:text-white">
                          {timeSec ? `${timeSec}s` : '—'}
                        </span>
                        {timeSec && expectedLimit > 0 && (
                          <span
                            className={`rounded-md px-2 py-0.5 text-[10px] font-bold ${
                              Number(timeSec) <= expectedLimit
                                ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300'
                                : 'bg-rose-100 text-rose-800 dark:bg-rose-950 dark:text-rose-300'
                            }`}
                          >
                            {Number(timeSec) <= expectedLimit
                              ? `⚡ ${(expectedLimit - Number(timeSec)).toFixed(1)}s under limit`
                              : `⏳ ${(Number(timeSec) - expectedLimit).toFixed(1)}s over limit`}
                          </span>
                        )}
                      </div>

                      <span className="text-zinc-500 dark:text-slate-400 text-xs font-semibold">
                        Item limit: <strong className="text-zinc-950 dark:text-slate-100">{expectedLimit}s</strong>
                      </span>
                    </div>
                  </div>
                </div>
              );
            })
          )}

          <div className="flex justify-end pt-2">
            <Link
              href="/results"
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-indigo-600 px-5 py-2.5 text-xs font-bold text-white shadow-md shadow-indigo-500/20 transition-all hover:bg-indigo-700"
            >
              ← Back to My Results
            </Link>
          </div>
        </div>
      )}
    </div>
  );
}
