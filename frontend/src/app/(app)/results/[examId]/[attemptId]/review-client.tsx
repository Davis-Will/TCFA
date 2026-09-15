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
  isAnswered: boolean;
  isCorrect: boolean;
  timedOut: boolean;
  marksAwarded: number;
  speedBonusAwarded: number;
  timeTakenSeconds: number | null;
  responseTimeMs: number | null;
  question: {
    questionText: string;
    optionA?: string | null;
    optionB?: string | null;
    optionC?: string | null;
    optionD?: string | null;
    correctAnswer?: string | null;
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
  const [filter, setFilter] = useState<'all' | 'correct' | 'wrong' | 'timedout'>('all');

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

  const filteredQuestions = review
    ? review.answers.filter((a) => {
        if (filter === 'correct') return a.isCorrect;
        if (filter === 'wrong') return !a.isCorrect && !a.timedOut;
        if (filter === 'timedout') return a.timedOut;
        return true;
      })
    : [];

  const FILTER_TABS: Array<{
    key: typeof filter;
    label: string;
    count: number;
  }> = review
    ? [
        { key: 'all', label: 'All Questions', count: review.answers.length },
        {
          key: 'correct',
          label: 'Correct',
          count: review.answers.filter((a) => a.isCorrect).length,
        },
        {
          key: 'wrong',
          label: 'Incorrect',
          count: review.answers.filter((a) => !a.isCorrect && !a.timedOut).length,
        },
        {
          key: 'timedout',
          label: 'Timed Out',
          count: review.answers.filter((a) => a.timedOut).length,
        },
      ]
    : [];

  // Strategy resolution & component pools
  const strategy = review?.exam?.scoringStrategy ?? 'MANUAL_LEGACY';
  const isTcfaStandard = strategy === 'TCFA_STANDARD';
  const isDynamicPct = strategy === 'DYNAMIC_PERCENTAGE';
  const isStrategyEngine = isTcfaStandard || isDynamicPct;

  const totalExamMarks = Number(review?.totalMarks ?? 0) || Number(review?.exam?.totalMarks ?? 0) || 100;
  const snapshot = review?.exam?.scoringSnapshot as Record<string, unknown> | undefined;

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

  const totalQuestionsCount = review?.answers?.length || 1;
  const kqPerQuestion = Number((knowledgePool / totalQuestionsCount).toFixed(2));
  const maxSpeedPerQuestion = Number((speedPool / totalQuestionsCount).toFixed(2));
  const maxPerQuestion = Number((totalExamMarks / totalQuestionsCount).toFixed(2));

  const wrongDeduction = Number(review?.exam?.wrongDeduction ?? 0);
  const correctCount = review ? review.answers.filter((a) => a.isCorrect).length : 0;
  const incorrectCount = review ? review.answers.filter((a) => !a.isCorrect && !a.timedOut).length : 0;
  const timeoutCount = review ? review.answers.filter((a) => a.timedOut).length : 0;
  const totalWrongDeductions = Number((incorrectCount * wrongDeduction).toFixed(2));

  // Compute knowledge marks earned
  const rawKnowledgeMarks = review
    ? review.answers
        .filter((a) => a.isCorrect)
        .reduce(
          (sum, a) =>
            sum +
            (isStrategyEngine
              ? Number(a.marksAwarded ?? 0)
              : (a.marksAwarded != null && Number(a.marksAwarded) > 0
                ? Number(a.marksAwarded)
                : (Number(a.question?.marks) || 1) * Number(review.exam?.correctScore ?? 1))),
          0,
        )
    : 0;

  const knowledgeMarksEarned = Math.max(0, Number((rawKnowledgeMarks - totalWrongDeductions).toFixed(2)));

  // Compute speed score earned
  const answersSpeedBonus = review
    ? review.answers.reduce(
        (sum, a) => sum + Number(a.speedBonusAwarded ?? 0),
        0,
      )
    : 0;

  const speedScoreEarned = review
    ? isStrategyEngine
      ? answersSpeedBonus
      : (Number(review.totalSpeedBonus) || answersSpeedBonus)
    : 0;

  // Final score obtained = Knowledge Score + Speed Score
  const totalEarnedScore = review
    ? Math.min(
        totalExamMarks,
        Number((knowledgeMarksEarned + speedScoreEarned).toFixed(2)),
      )
    : 0;

  const finalScorePct = Math.min(
    100,
    Math.round(
      isStrategyEngine
        ? (totalEarnedScore / (totalExamMarks || 1)) * 100
        : (knowledgeMarksEarned / (totalExamMarks || 1)) * 100 + speedScoreEarned,
    ),
  );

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
          <div className="rounded-3xl border border-zinc-200 bg-white p-6 shadow-sm dark:border-zinc-800 dark:bg-zinc-900">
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

              <dl className="grid flex-1 grid-cols-2 gap-2 text-xs sm:grid-cols-4 lg:grid-cols-7">
                {isStrategyEngine ? (
                  <>
                    <div className="rounded-2xl border border-zinc-100 bg-zinc-50/70 p-3 dark:border-zinc-800 dark:bg-zinc-800/40">
                      <dt className="font-bold uppercase tracking-wide text-zinc-500 dark:text-slate-400">Knowledge</dt>
                      <dd className="mt-1 text-base font-black text-zinc-950 dark:text-white">
                        {parseFloat(knowledgeMarksEarned.toFixed(2))}
                      </dd>
                      <span className="text-[10px] text-zinc-400">
                        / {knowledgePool} pool
                      </span>
                    </div>
                    <div className="rounded-2xl border border-amber-100 bg-amber-50/70 p-3 dark:border-amber-900/50 dark:bg-amber-950/40">
                      <dt className="font-bold uppercase tracking-wide text-amber-600 dark:text-amber-400">Speed Score</dt>
                      <dd className="mt-1 text-base font-black text-amber-700 dark:text-amber-300">
                        {parseFloat(speedScoreEarned.toFixed(2))}
                      </dd>
                      <span className="text-[10px] text-amber-600/70 dark:text-amber-400/70">
                        / {speedPool} pool
                      </span>
                    </div>
                    <div className="rounded-2xl border border-indigo-100 bg-indigo-50/70 p-3 dark:border-indigo-900/50 dark:bg-indigo-950/40">
                      <dt className="font-bold uppercase tracking-wide text-indigo-600 dark:text-indigo-400">Final TCFA</dt>
                      <dd className="mt-1 text-base font-black text-indigo-700 dark:text-indigo-300">
                        {parseFloat(totalEarnedScore.toFixed(2))}
                      </dd>
                      <span className="text-[10px] text-indigo-500 dark:text-indigo-400">
                        / {totalExamMarks} ({finalScorePct}%)
                      </span>
                    </div>
                  </>
                ) : (
                  <>
                    <div className="rounded-2xl border border-zinc-100 bg-zinc-50/70 p-3 dark:border-zinc-800 dark:bg-zinc-800/40">
                      <dt className="font-bold uppercase tracking-wide text-zinc-500 dark:text-slate-400">Knowledge</dt>
                      <dd className="mt-1 text-base font-black text-zinc-950 dark:text-white">
                        {parseFloat(knowledgeMarksEarned.toFixed(2))}
                      </dd>
                      <span className="text-[10px] text-zinc-400">
                        / {totalExamMarks} marks
                      </span>
                    </div>
                    <div className="rounded-2xl border border-amber-100 bg-amber-50/70 p-3 dark:border-amber-900/50 dark:bg-amber-950/40">
                      <dt className="font-bold uppercase tracking-wide text-amber-600 dark:text-amber-400">Speed Score</dt>
                      <dd className="mt-1 text-base font-black text-amber-700 dark:text-amber-300">
                        +{parseFloat(speedScoreEarned.toFixed(2))}
                      </dd>
                      <span className="text-[10px] text-amber-600/70 dark:text-amber-400/70">
                        Speed bonus
                      </span>
                    </div>
                    <div className="rounded-2xl border border-indigo-100 bg-indigo-50/70 p-3 dark:border-indigo-900/50 dark:bg-indigo-950/40">
                      <dt className="font-bold uppercase tracking-wide text-indigo-600 dark:text-indigo-400">Final Score</dt>
                      <dd className="mt-1 text-base font-black text-indigo-700 dark:text-indigo-300">
                        {parseFloat(totalEarnedScore.toFixed(2))}
                      </dd>
                      <span className="text-[10px] text-indigo-500 dark:text-indigo-400">
                        / {totalExamMarks} ({finalScorePct}%)
                      </span>
                    </div>
                  </>
                )}
                <div className="rounded-2xl border border-emerald-100 bg-emerald-50/70 p-3 dark:border-emerald-950 dark:bg-emerald-950/40">
                  <dt className="font-bold uppercase tracking-wide text-emerald-600 dark:text-emerald-400">Correct</dt>
                  <dd className="mt-1 text-base font-black text-emerald-700 dark:text-emerald-300">
                    {correctCount}
                  </dd>
                  <span className="text-[10px] text-emerald-600/70 dark:text-emerald-400/70">
                    of {review.answers.length}
                  </span>
                </div>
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
                <div className="rounded-2xl border border-rose-200 bg-rose-50/90 p-3 dark:border-rose-900/60 dark:bg-rose-950/50">
                  <dt className="font-bold uppercase tracking-wide text-rose-700 dark:text-rose-300">Wrong Deduct</dt>
                  <dd className="mt-1 text-base font-black text-rose-800 dark:text-rose-200">
                    {totalWrongDeductions > 0 ? `-${totalWrongDeductions}` : '0'}
                  </dd>
                  <span className="text-[10px] text-rose-600/80 dark:text-rose-400/80">
                    {wrongDeduction > 0 ? `-${wrongDeduction}/wrong` : '0 penalty'}
                  </span>
                </div>
              </dl>
            </div>
          </div>

          {/* Score Composition Breakdown Card (for TCFA Standard & Dynamic Percentage) */}
          {isStrategyEngine && (
            <div className="rounded-2xl border border-indigo-200 bg-indigo-50/60 p-4 dark:border-indigo-900/60 dark:bg-indigo-950/30">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="text-base">⚖️</span>
                  <h4 className="text-xs font-bold uppercase tracking-wider text-indigo-900 dark:text-indigo-300">
                    {isTcfaStandard ? 'TCFA Standard 50/50 Speed Band Engine' : 'Dynamic Percentage Linear Decay'} — Score Composition
                  </h4>
                </div>
                <span className="text-[11px] font-semibold text-indigo-800/80 dark:text-indigo-300/80">
                  Formula: Final Score = Knowledge ({knowledgePct}%) + Speed ({speedPct}%) · Total Exam Marks: {totalExamMarks}
                </span>
              </div>
              <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-3">
                <div className="rounded-xl border border-indigo-200/80 bg-white p-3 dark:border-indigo-800/60 dark:bg-zinc-900">
                  <span className="block text-[10px] font-bold uppercase tracking-wider text-zinc-500 dark:text-slate-400">Knowledge Component</span>
                  <div className="mt-1 flex items-baseline gap-1.5">
                    <span className="text-base font-black text-zinc-900 dark:text-white">{parseFloat(knowledgeMarksEarned.toFixed(2))}</span>
                    <span className="text-xs text-zinc-400">/ {knowledgePool} pts</span>
                  </div>
                  <span className="text-[10px] text-indigo-600 dark:text-indigo-400">{kqPerQuestion} pts per correct question</span>
                </div>
                <div className="rounded-xl border border-indigo-200/80 bg-white p-3 dark:border-indigo-800/60 dark:bg-zinc-900">
                  <span className="block text-[10px] font-bold uppercase tracking-wider text-zinc-500 dark:text-slate-400">Speed Component</span>
                  <div className="mt-1 flex items-baseline gap-1.5">
                    <span className="text-base font-black text-amber-600 dark:text-amber-400">+{parseFloat(speedScoreEarned.toFixed(2))}</span>
                    <span className="text-xs text-zinc-400">/ {speedPool} pts</span>
                  </div>
                  <span className="text-[10px] text-amber-600/80 dark:text-amber-400/80">Max {maxSpeedPerQuestion} pts speed score per question</span>
                </div>
                <div className="rounded-xl border border-indigo-300 bg-indigo-50 p-3 dark:border-indigo-700/60 dark:bg-indigo-950/60">
                  <span className="block text-[10px] font-bold uppercase tracking-wider text-indigo-900 dark:text-indigo-300">Total TCFA Score</span>
                  <div className="mt-1 flex items-baseline gap-1.5">
                    <span className="text-base font-black text-indigo-900 dark:text-indigo-200">{parseFloat(totalEarnedScore.toFixed(2))}</span>
                    <span className="text-xs text-indigo-400">/ {totalExamMarks} pts ({finalScorePct}%)</span>
                  </div>
                  <span className="text-[10px] text-indigo-700 dark:text-indigo-300">Accuracy: {accuracyPct}% ({review.answers.filter(a => a.isCorrect).length}/{review.answers.length})</span>
                </div>
              </div>
            </div>
          )}

          {/* Configured Speed Bonus Tiers Card (for Legacy Manual) */}
          {!isStrategyEngine && Boolean(review.exam.speedBonusEnabled && review.exam.speedBonusTiers)
            ? (() => {
                let rawTiers: Array<Record<string, unknown>> = [];
                if (typeof review.exam.speedBonusTiers === 'string') {
                  try {
                    rawTiers = JSON.parse(review.exam.speedBonusTiers);
                  } catch {
                    rawTiers = [];
                  }
                } else if (Array.isArray(review.exam.speedBonusTiers)) {
                  rawTiers = review.exam.speedBonusTiers as Array<Record<string, unknown>>;
                } else if (typeof review.exam.speedBonusTiers === 'object' && review.exam.speedBonusTiers !== null) {
                  rawTiers = Object.values(review.exam.speedBonusTiers) as Array<Record<string, unknown>>;
                }

                const validTiers = rawTiers
                  .map((t) => ({
                    maxSeconds: Number(
                      t.maxSeconds ??
                        t.secondsThreshold ??
                        t.seconds ??
                        t.threshold ??
                        t.time ??
                        0,
                    ),
                    bonusMarks: Number(
                      t.bonusMarks ??
                        t.bonus ??
                        t.points ??
                        t.marks ??
                        0,
                    ),
                  }))
                  .filter((t) => t.maxSeconds > 0 && t.bonusMarks > 0)
                  .sort((a, b) => a.maxSeconds - b.maxSeconds);

                if (validTiers.length === 0) return null;

                return (
                  <div className="rounded-2xl border border-amber-200 bg-amber-50/60 p-4 dark:border-amber-900/60 dark:bg-amber-950/30">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="text-base">⚡</span>
                        <h4 className="text-xs font-bold uppercase tracking-wider text-amber-900 dark:text-amber-300">
                          Configured Speed Bonus Threshold Tiers
                        </h4>
                      </div>
                      <span className="text-[11px] font-semibold text-amber-800/80 dark:text-amber-300/80">
                        Question-level · Non-cumulative · Capped at 100%
                      </span>
                    </div>
                    <div className="mt-3 flex flex-wrap gap-2">
                      {validTiers.map((tier, idx) => (
                        <div
                          key={idx}
                          className="inline-flex items-center gap-1.5 rounded-xl border border-amber-300/80 bg-white px-3 py-1.5 text-xs font-bold text-zinc-900 shadow-xs dark:border-amber-700/60 dark:bg-zinc-900 dark:text-slate-100"
                        >
                          <span className="text-zinc-500 dark:text-slate-400">
                            Response ≤ {tier.maxSeconds}s:
                          </span>
                          <strong className="text-amber-600 dark:text-amber-400">
                            +{tier.bonusMarks} marks
                          </strong>
                        </div>
                      ))}
                    </div>
                  </div>
                );
              })()
            : null}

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
                        : a.timedOut
                        ? 'bg-amber-500'
                        : a.isAnswered
                        ? 'bg-rose-500'
                        : 'bg-zinc-400'
                    }`}
                  />

                  <div className="space-y-4 p-6">
                    {/* Header: Question sequence + status badge + marks + bonus */}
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
                              : a.timedOut
                              ? 'border-amber-300 bg-amber-50 text-amber-800 dark:border-amber-800 dark:bg-amber-950/70 dark:text-amber-300'
                              : a.isAnswered
                              ? 'border-rose-300 bg-rose-50 text-rose-800 dark:border-rose-800 dark:bg-rose-950/70 dark:text-rose-300'
                              : 'border-zinc-300 bg-zinc-100 text-zinc-700 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-300'
                          }`}
                        >
                          {a.isCorrect
                            ? '✓ Correct'
                            : a.timedOut
                            ? '⏰ Timed Out'
                            : a.isAnswered
                            ? '✗ Incorrect'
                            : '— Skipped'}
                        </span>
                        {(() => {
                          const isIncorrect = !a.isCorrect && !a.timedOut && a.isAnswered;
                          const rawMarks = Number(a.question.marks) || 1;
                          const qDeduction = isIncorrect && wrongDeduction > 0 ? Number((rawMarks * wrongDeduction).toFixed(2)) : 0;

                          if (isStrategyEngine) {
                            const earnedK = a.isCorrect ? Number(a.marksAwarded ?? kqPerQuestion) : (qDeduction > 0 ? -qDeduction : 0);
                            const earnedS = Number(a.speedBonusAwarded ?? 0);
                            const qTotal = earnedK + earnedS;

                            return (
                              <div className="flex flex-wrap items-center gap-1.5 text-xs">
                                <span className={`rounded-xl border px-2.5 py-1 font-bold ${
                                  earnedK > 0
                                    ? 'border-indigo-200 bg-indigo-50 text-indigo-800 dark:border-indigo-800 dark:bg-indigo-950/60 dark:text-indigo-300'
                                    : earnedK < 0
                                    ? 'border-rose-300 bg-rose-50 text-rose-800 dark:border-rose-800 dark:bg-rose-950/60 dark:text-rose-300'
                                    : 'border-zinc-200 bg-zinc-50 text-zinc-600 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-400'
                                }`}>
                                  Knowledge: <strong className={earnedK < 0 ? 'text-rose-600 dark:text-rose-400' : 'text-zinc-950 dark:text-white'}>{earnedK > 0 ? `+${parseFloat(earnedK.toFixed(2))}` : parseFloat(earnedK.toFixed(2))}</strong> / {kqPerQuestion}
                                </span>
                                {qDeduction > 0 && (
                                  <span className="rounded-xl border border-rose-300 bg-rose-50 px-2.5 py-1 font-bold text-rose-800 dark:border-rose-800 dark:bg-rose-950/60 dark:text-rose-300">
                                    Wrong Deduction: <strong className="font-black text-rose-900 dark:text-rose-200">-{qDeduction} marks</strong>
                                  </span>
                                )}
                                <span className={`rounded-xl border px-2.5 py-1 font-bold ${
                                  earnedS > 0
                                    ? 'border-amber-300 bg-amber-50 text-amber-800 dark:border-amber-700/60 dark:bg-amber-950/60 dark:text-amber-300'
                                    : 'border-zinc-200 bg-zinc-50 text-zinc-600 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-400'
                                }`}>
                                  Speed Score: <strong className="font-black text-amber-900 dark:text-amber-200">+{parseFloat(earnedS.toFixed(2))}</strong> / {maxSpeedPerQuestion}
                                </span>
                                <span className={`rounded-xl border px-2.5 py-1 font-bold ${
                                  qTotal > 0
                                    ? 'border-emerald-300 bg-emerald-50 text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
                                    : qTotal < 0
                                    ? 'border-rose-300 bg-rose-50 text-rose-800 dark:border-rose-800 dark:bg-rose-950/60 dark:text-rose-300'
                                    : 'border-zinc-200 bg-zinc-50 text-zinc-700 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-300'
                                }`}>
                                  Question Total: <strong className="font-black">{qTotal > 0 ? `+${parseFloat(qTotal.toFixed(2))}` : parseFloat(qTotal.toFixed(2))}</strong> / {maxPerQuestion}
                                </span>
                              </div>
                            );
                          }

                          const qBase =
                            rawMarks *
                            Number(review.exam.correctScore ?? 1);
                          const earnedBase = a.isCorrect ? qBase : (qDeduction > 0 ? -qDeduction : 0);
                          const bonus = Number(a.speedBonusAwarded || 0);
                          const totalContribution = earnedBase + bonus;

                          return (
                            <div className="flex flex-wrap items-center gap-1.5 text-xs">
                              <span className={`rounded-xl border px-2.5 py-1 font-bold ${
                                earnedBase > 0
                                  ? 'border-indigo-200 bg-indigo-50 text-indigo-800 dark:border-indigo-800 dark:bg-indigo-950/60 dark:text-indigo-300'
                                  : earnedBase < 0
                                  ? 'border-rose-300 bg-rose-50 text-rose-800 dark:border-rose-800 dark:bg-rose-950/60 dark:text-rose-300'
                                  : 'border-zinc-200 bg-zinc-50 text-zinc-600 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-400'
                              }`}>
                                Knowledge: <strong className={earnedBase < 0 ? 'text-rose-600 dark:text-rose-400' : 'text-zinc-950 dark:text-white'}>{earnedBase > 0 ? `+${earnedBase}` : earnedBase}</strong> / {qBase}
                              </span>
                              {qDeduction > 0 && (
                                <span className="rounded-xl border border-rose-300 bg-rose-50 px-2.5 py-1 font-bold text-rose-800 dark:border-rose-800 dark:bg-rose-950/60 dark:text-rose-300">
                                  Wrong Deduction: <strong className="font-black text-rose-900 dark:text-rose-200">-{qDeduction} marks</strong>
                                </span>
                              )}
                              <span className={`rounded-xl border px-2.5 py-1 font-bold ${
                                bonus > 0
                                  ? 'border-amber-300 bg-amber-50 text-amber-800 dark:border-amber-700/60 dark:bg-amber-950/60 dark:text-amber-300'
                                  : 'border-zinc-200 bg-zinc-50 text-zinc-600 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-400'
                              }`}>
                                Speed Score: <strong className="font-black text-amber-900 dark:text-amber-200">+{bonus}</strong>
                              </span>
                              <span className={`rounded-xl border px-2.5 py-1 font-bold ${
                                totalContribution > 0
                                  ? 'border-emerald-300 bg-emerald-50 text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
                                  : totalContribution < 0
                                  ? 'border-rose-300 bg-rose-50 text-rose-800 dark:border-rose-800 dark:bg-rose-950/60 dark:text-rose-300'
                                  : 'border-zinc-200 bg-zinc-50 text-zinc-700 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-300'
                              }`}>
                                Question Total: <strong className="font-black">{totalContribution > 0 ? `+${totalContribution}` : totalContribution}</strong>
                              </span>
                            </div>
                          );
                        })()}
                      </div>
                    </div>

                    {/* Question text */}
                    <div className="space-y-1">
                      <p className="text-base font-bold text-zinc-950 leading-relaxed dark:text-slate-100">
                        {a.question.questionText}
                      </p>
                    </div>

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
