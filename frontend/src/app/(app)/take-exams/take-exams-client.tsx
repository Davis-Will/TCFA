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
  examDate: string | null;
  startTime: string | null;
  endTime: string | null;
  durationSeconds: number;
  perQuestionTimeSeconds: number | null;
  totalMarks: number | string;
  hasPassword?: boolean;
  speedBonusEnabled?: boolean;
  subject: { name: string };
  class: { name: string };
  arm: { name: string } | null;
  _count: { questions: number };
  attempts: Array<{ status: string }>;
}

const ATTEMPT_STATUS_COLORS: Record<string, string> = {
  NOT_STARTED: 'gray',
  IN_PROGRESS: 'amber',
  COMPLETED: 'green',
  TIMED_OUT: 'red',
  ABANDONED: 'red',
};

const FINISHED = ['COMPLETED', 'TIMED_OUT', 'ABANDONED'];

export function TakeExamsClient() {
  const [exams, setExams] = useState<AvailableExam[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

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

  return (
    <div className="mx-auto max-w-4xl">
      <PageHeader
        title="My Exams"
        description="Exams assigned to your class. One question at a time, no backtracking."
      />

      {error && (
        <div className="mb-4">
          <ErrorBanner message={error} />
        </div>
      )}

      <Card title="Available exams">
        {loading ? (
          <LoadingRow />
        ) : exams.length === 0 ? (
          <EmptyState
            title="No exams available right now"
            description="When your school publishes an exam for your class, it will appear here."
          />
        ) : (
          <ul className="divide-y divide-zinc-100">
            {exams.map((exam) => {
              const attemptStatus = exam.attempts[0]?.status ?? null;
              const inProgress = attemptStatus === 'IN_PROGRESS';
              const finished =
                attemptStatus !== null && FINISHED.includes(attemptStatus);
              return (
                <li key={exam.id} className="py-4">
                  <div className="flex items-start justify-between gap-4">
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-bold text-zinc-900 dark:text-slate-100">
                        {exam.title}
                      </p>
                      {exam.description && (
                        <p className="mt-0.5 text-xs font-semibold text-zinc-700 dark:text-slate-300">
                          {exam.description}
                        </p>
                      )}
                      <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                        <Badge color="indigo">{exam.subject.name}</Badge>
                        <span className="text-xs font-semibold text-zinc-700 dark:text-slate-300">
                          {exam.class.name}
                          {exam.arm ? ` · Arm ${exam.arm.name}` : ''}
                        </span>
                        <Badge color="gray">
                          {Number(exam.totalMarks)} marks
                        </Badge>
                        <Badge color="gray">
                          {exam.durationSeconds}s
                        </Badge>
                        <Badge color="gray">
                          {exam._count.questions} questions
                        </Badge>
                        {exam.hasPassword && (
                          <Badge color="amber">
                            🔒 Protected
                          </Badge>
                        )}
                        {exam.speedBonusEnabled && (
                          <Badge color="amber">
                            ⚡ Speed Bonus
                          </Badge>
                        )}
                        {exam.endTime && (
                          <span className="text-xs font-medium text-zinc-500 dark:text-slate-400">
                            Due {new Date(exam.endTime).toLocaleString()}
                          </span>
                        )}
                      </div>
                      {finished && attemptStatus && (
                        <div className="mt-2">
                          <Badge
                            color={
                              ATTEMPT_STATUS_COLORS[attemptStatus] ?? 'gray'
                            }
                          >
                            {attemptStatus.replace('_', ' ')}
                          </Badge>
                        </div>
                      )}
                      {inProgress && (
                        <div className="mt-2">
                          <Badge color="amber">In progress</Badge>
                        </div>
                      )}
                    </div>
                    <div className="shrink-0">
                      {!finished && (
                        <Link href={`/take-exams/run/${exam.id}`}>
                          <span className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-indigo-600 px-3.5 py-2 text-sm font-medium text-white transition-colors hover:bg-indigo-700">
                            {inProgress ? 'Resume exam' : 'Start exam'}
                          </span>
                        </Link>
                      )}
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
