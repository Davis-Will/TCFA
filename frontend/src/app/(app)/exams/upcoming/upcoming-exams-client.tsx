'use client';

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

export function UpcomingExamsClient() {
  const [exams, setExams] = useState<AvailableExam[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = useCallback(() => {
    apiFetch<AvailableExam[]>('exams/mine')
      .then((data) => {
        const now = Date.now();
        const items = Array.isArray(data) ? data : [];
        setExams(
          items
            .filter(
              (exam) =>
                exam &&
                exam.startTime &&
                new Date(exam.startTime).getTime() > now,
            )
            .sort(
              (a, b) =>
                new Date(a?.startTime ?? 0).getTime() -
                new Date(b?.startTime ?? 0).getTime(),
            ),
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
        title="Upcoming Exams"
        description="Exams scheduled for your class that have not opened yet."
      />

      {error && (
        <div className="mb-4">
          <ErrorBanner message={error} />
        </div>
      )}

      <Card title="Scheduled">
        {loading ? (
          <LoadingRow />
        ) : exams.length === 0 ? (
          <EmptyState
            title="No upcoming exams"
            description="Exams scheduled for the future will appear here."
          />
        ) : (
          <ul className="divide-y divide-zinc-100 dark:divide-zinc-800">
            {exams.map((exam) => (
              <li key={exam.id} className="py-4">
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
                    {exam._count.questions} questions
                  </Badge>
                  <Badge color="gray">
                    {exam.durationSeconds}s ({Math.round(exam.durationSeconds / 60)}m)
                  </Badge>
                  {exam.hasPassword && (
                    <Badge color="amber">🔒 Protected</Badge>
                  )}
                </div>
                {exam.startTime && (
                  <p className="mt-1.5 text-xs font-bold text-amber-600 dark:text-amber-400">
                    Opens {new Date(exam.startTime).toLocaleString()}
                  </p>
                )}
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
}
