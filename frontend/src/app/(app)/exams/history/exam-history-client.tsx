'use client';

import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { apiFetch, ApiError } from '@/lib/api';
import {
  Badge,
  Card,
  EmptyState,
  ErrorBanner,
  LoadingRow,
  PageHeader,
} from '@/components/ui';

interface ScoreResult {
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
    id: string;
    title: string;
    subject: { name: string };
  };
  cognitiveResult: {
    accuracy: number;
    fluencyLevel: string;
    computedAt: string;
  } | null;
}

function formatTime(total: number): string {
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${m}m ${String(s).padStart(2, '0')}s`;
}

export function ExamHistoryClient() {
  const [results, setResults] = useState<ScoreResult[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = useCallback(() => {
    apiFetch<ScoreResult[]>('exams/mine/results')
      .then((data) => setResults(data))
      .catch((e) => {
        setError(e instanceof ApiError ? e.message : 'Failed to load history');
      })
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <div className="mx-auto max-w-4xl">
      <PageHeader
        title="Exam History"
        description="Every exam you have completed, with scores and rank."
      />

      {error && (
        <div className="mb-4">
          <ErrorBanner message={error} />
        </div>
      )}

      <Card title="Completed exams">
        {loading ? (
          <LoadingRow />
        ) : results.length === 0 ? (
          <EmptyState
            title="No completed exams yet"
            description="Your exam history will appear here once you finish an exam."
          />
        ) : (
          <ul className="divide-y divide-zinc-100">
            {results.map((result) => {
              const percentage =
                result.cognitiveResult?.accuracy ??
                Number(result.accuracyScore);
              const resultDate =
                result.cognitiveResult?.computedAt ??
                result.submittedAt ??
                result.startedAt;
              const totalPossible = Number(result.totalMarks) || 100;
              const totalEarned = Math.min(
                totalPossible,
                Number(
                  (
                    Number(result.totalMarksObtained) +
                    Number(result.totalSpeedBonus ?? 0)
                  ).toFixed(2),
                ),
              );
              const finalPercentage = Math.min(
                100,
                Math.round((totalEarned / (totalPossible || 1)) * 100),
              );
              return (
                <li key={result.id} className="py-4">
                  <div className="flex flex-wrap items-center justify-between gap-4">
                    <div className="min-w-0 flex-1">
                      <p className="text-base font-extrabold text-zinc-950 dark:text-slate-100">
                        {result.exam.title}
                      </p>
                      <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                        <Badge color="indigo">
                          {result.exam.subject.name}
                        </Badge>
                        <span className="text-xs font-semibold text-zinc-600 dark:text-slate-400">
                          ·{' '}
                          {resultDate
                            ? new Date(resultDate).toLocaleDateString()
                            : '—'}
                        </span>
                      </div>
                      <div className="mt-2 flex flex-wrap items-center gap-3 text-xs font-semibold text-zinc-700 dark:text-slate-300">
                        <span className="rounded-lg bg-indigo-50 px-2 py-0.5 text-indigo-800 dark:bg-indigo-950/60 dark:text-indigo-300">
                          Knowledge:{' '}
                          <strong className="text-indigo-950 dark:text-white">
                            {parseFloat((Number(result.totalMarksObtained) || 0).toFixed(2))}
                          </strong>
                        </span>
                        <span className="rounded-lg bg-amber-50 px-2 py-0.5 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300">
                          Speed:{' '}
                          <strong className="text-amber-950 dark:text-amber-200">
                            +{parseFloat((Number(result.totalSpeedBonus) || 0).toFixed(2))}
                          </strong>
                        </span>
                        <span className="rounded-lg bg-emerald-50 px-2 py-0.5 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300">
                          Final Score:{' '}
                          <strong className="text-emerald-950 dark:text-emerald-200">
                            {totalEarned} / {totalPossible}
                          </strong>
                        </span>
                        <span>
                          Correct:{' '}
                          <strong className="text-emerald-600 dark:text-emerald-400">
                            {result.totalCorrect}
                          </strong>
                          {' / '}
                          {result.totalAnswered} questions
                        </span>
                        <span>
                          Timeouts:{' '}
                          <strong className="text-amber-600 dark:text-amber-400">
                            {result.totalTimeouts}
                          </strong>
                        </span>
                        <span>
                          Time:{' '}
                          <strong className="text-zinc-950 dark:text-slate-100">
                            {formatTime(result.totalTimeSpentSeconds)}
                          </strong>
                        </span>
                      </div>
                    </div>
                    <div className="flex shrink-0 items-center gap-3">
                      <div className="text-right">
                        <p className="text-2xl font-black text-indigo-600 dark:text-indigo-400">
                          {finalPercentage}%
                        </p>
                        <p className="text-[10px] font-bold text-zinc-400 dark:text-slate-500">
                          {Math.round(percentage)}% Accuracy
                        </p>
                        {result.cognitiveResult && (
                          <p className="text-[11px] font-extrabold uppercase tracking-wider text-indigo-700 dark:text-indigo-300">
                            {result.cognitiveResult.fluencyLevel}
                          </p>
                        )}
                      </div>
                      <Link href={`/results/${result.examId}/${result.id}`}>
                        <span className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-indigo-200 bg-indigo-50 px-3.5 py-2 text-xs font-extrabold text-indigo-700 transition-all hover:bg-indigo-100 dark:border-indigo-800 dark:bg-indigo-950/60 dark:text-indigo-300 dark:hover:bg-indigo-900/60">
                          Review
                        </span>
                      </Link>
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </Card>
    </div>
  );
}
