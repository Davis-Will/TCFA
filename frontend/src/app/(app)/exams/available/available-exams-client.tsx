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

interface AvailableExam {
  id: string;
  title: string;
  description: string | null;
  status: string;
  startTime: string | null;
  endTime: string | null;
  durationSeconds: number;
  perQuestionTimeSeconds: number | null;
  totalMarks: number | string;
  hasPassword?: boolean;
  class: { name: string };
  arm: { name: string } | null;
  subject: { name: string };
  _count: { questions: number };
  attempts: Array<{ status: string }>;
}

const TAKABLE_STATUSES = ['PUBLISHED', 'LIVE'];

export function AvailableExamsClient() {
  const [exams, setExams] = useState<AvailableExam[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = useCallback(() => {
    apiFetch<AvailableExam[]>('exams/mine')
      .then((data) => {
        const now = Date.now();
        const items = Array.isArray(data) ? data : [];
        setExams(
          items.filter((exam) => {
            if (!exam || !TAKABLE_STATUSES.includes(exam.status)) return false;
            if (Array.isArray(exam.attempts) && exam.attempts.length > 0) return false;
            if (exam.startTime && new Date(exam.startTime).getTime() > now)
              return false;
            if (exam.endTime && new Date(exam.endTime).getTime() < now)
              return false;
            return true;
          }),
        );
      })
      .catch((e) => {
        setError(e instanceof ApiError ? e.message : 'Failed to load exams');
      })
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <div className="mx-auto max-w-4xl">
      <PageHeader
        title="Available Exams"
        description="Exams you can start right now. One question at a time, no backtracking."
      />

      {error && (
        <div className="mb-4">
          <ErrorBanner message={error} />
        </div>
      )}

      <Card title="Ready to take">
        {loading ? (
          <LoadingRow />
        ) : exams.length === 0 ? (
          <EmptyState
            title="Nothing available right now"
            description="Exams you can take will appear here when they are published for your class."
          />
        ) : (
          <ul className="divide-y divide-zinc-100 dark:divide-zinc-800">
            {exams.map((exam) => (
              <li key={exam.id} className="py-4">
                <div className="flex items-start justify-between gap-4">
                  <div className="min-w-0 flex-1">
                    <p className="text-base font-extrabold text-zinc-950 dark:text-slate-100">
                      {exam.title}
                    </p>
                    {exam.description && (
                      <p className="mt-0.5 text-xs font-semibold text-zinc-600 dark:text-slate-300">
                        {exam.description}
                      </p>
                    )}
                    <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                      <Badge color="indigo">{exam.subject.name}</Badge>
                      <span className="text-xs font-semibold text-zinc-600 dark:text-slate-300">
                        {exam.class.name}
                        {exam.arm ? ` · Arm ${exam.arm.name}` : ''}
                      </span>
                      <Badge color="gray">
                        {Number(exam.totalMarks)} marks
                      </Badge>
                      <Badge color="gray">
                        {exam._count.questions} questions
                      </Badge>
                      <Badge color="gray">
                        {exam.durationSeconds}s ({Math.round(exam.durationSeconds / 60)}m)
                      </Badge>
                      {exam.hasPassword && (
                        <Badge color="amber">🔒 Protected</Badge>
                      )}
                    </div>
                    {exam.endTime && (
                      <p className="mt-1 text-xs font-medium text-zinc-500 dark:text-slate-400">
                        Closes {new Date(exam.endTime).toLocaleString()}
                      </p>
                    )}
                  </div>
                  <Link href={`/take-exams/run/${exam.id}`}>
                    <span className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-bold text-white shadow-sm transition-colors hover:bg-indigo-700">
                      Start exam →
                    </span>
                  </Link>
                </div>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
}
