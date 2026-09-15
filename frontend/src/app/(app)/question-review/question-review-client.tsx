'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { apiFetch, ApiError } from '@/lib/api';
import {
  Badge,
  Card,
  EmptyState,
  ErrorBanner,
  LoadingRow,
  PageHeader,
} from '@/components/ui';

interface AvailableExam {
  id: string;
  title: string;
  status: string;
  class: { name: string };
  arm: { name: string } | null;
  subject: { name: string };
  _count: { questions: number };
  attempts: Array<{ id: string; status: string }>;
}

const FINISHED = ['COMPLETED', 'SUBMITTED', 'TIMED_OUT', 'ABANDONED'];

const ATTEMPT_COLORS: Record<string, string> = {
  COMPLETED: 'green',
  SUBMITTED: 'green',
  TIMED_OUT: 'red',
  ABANDONED: 'red',
};

export function QuestionReviewClient() {
  const [exams, setExams] = useState<AvailableExam[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [termId, setTermId] = useState<string>('');
  const [terms, setTerms] = useState<Array<{ id: string; name: string; session?: { name: string } }>>([]);

  useEffect(() => {
    apiFetch<Array<{ id: string; name: string; session?: { name: string } }>>('academics/terms')
      .then((t) => {
        setTerms(t);
        setTermId((prev) => (prev && !t.some((term) => term.id === prev) ? '' : prev));
      })
      .catch(() => setTerms([]));
  }, []);

  const load = useCallback(() => {
    apiFetch<AvailableExam[]>('exams/mine')
      .then((data) => setExams(data))
      .catch((e) => {
        setError(e instanceof ApiError ? e.message : 'Failed to load exams');
      })
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const finished = exams.filter((exam) => {
    const isFinished = exam.attempts.some((a) => FINISHED.includes(a.status));
    if (!isFinished) return false;
    if (!termId) return true;
    return (exam as unknown as { termId?: string; term?: { name?: string } }).termId === termId ||
      (exam as unknown as { term?: { name?: string } }).term?.name?.toLowerCase().includes(termId.toLowerCase());
  });

  return (
    <div className="mx-auto max-w-4xl space-y-4">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <PageHeader
          title="Question Review"
          description="Step through every question after an exam — your answer, the correct one, and the explanation."
        />
        <div className="flex items-center gap-2">
          <label className="text-xs font-bold text-zinc-700 dark:text-slate-300">Term Filter:</label>
          <select
            value={termId}
            onChange={(e) => setTermId(e.target.value)}
            className="rounded-lg border border-zinc-300 bg-white px-3 py-1.5 text-xs font-bold text-zinc-900 shadow-sm dark:border-zinc-700 dark:bg-zinc-800 dark:text-slate-100"
          >
            <option value="">All Terms (Active Session)</option>
            {terms.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name}
              </option>
            ))}
          </select>
        </div>
      </div>

      {error && (
        <div className="mb-4">
          <ErrorBanner message={error} />
        </div>
      )}

      <Card title="Exams you can review">
        {loading ? (
          <LoadingRow />
        ) : finished.length === 0 ? (
          <EmptyState
            title="Nothing to review yet"
            description="Complete an exam to unlock its question-by-question review."
          />
        ) : (
          <ul className="divide-y divide-zinc-100">
            {finished.map((exam) => {
              const attempt = exam.attempts.find((a) =>
                FINISHED.includes(a.status),
              );
              const attemptStatus = attempt?.status;
              return (
                <li key={exam.id} className="py-4">
                  <div className="flex flex-wrap items-center justify-between gap-4">
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-bold text-zinc-900 dark:text-slate-100">
                        {exam.title}
                      </p>
                      <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                        <Badge color="indigo">{exam.subject.name}</Badge>
                        <span className="text-xs font-semibold text-zinc-700 dark:text-slate-300">
                          {exam.class.name}
                          {exam.arm ? ` · Arm ${exam.arm.name}` : ''}
                        </span>
                        <Badge color="gray">
                          {exam._count.questions} questions
                        </Badge>
                        {attemptStatus && (
                          <Badge
                            color={ATTEMPT_COLORS[attemptStatus] ?? 'gray'}
                          >
                            {attemptStatus.replace('_', ' ')}
                          </Badge>
                        )}
                      </div>
                    </div>
                    {attempt && (
                      <Link
                        href={`/results/${exam.id}/${attempt.id}`}
                        className="inline-flex items-center gap-1 rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-bold text-white shadow-sm transition-colors hover:bg-indigo-500"
                      >
                        Review Questions →
                      </Link>
                    )}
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
