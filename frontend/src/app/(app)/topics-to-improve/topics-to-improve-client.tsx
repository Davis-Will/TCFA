'use client';

import { useEffect, useState } from 'react';
import { apiFetch, ApiError } from '@/lib/api';
import {
  Badge,
  Card,
  EmptyState,
  ErrorBanner,
  LoadingRow,
  PageHeader,
  ProgressBar,
} from '@/components/ui';

interface CognitiveResult {
  id: string;
  attemptId: string;
  studentId: string;
  examId: string;
  accuracy: number;
  speedSeconds: number;
  speedScore: number;
  consistency: number;
  efficiency: number;
  fluencyScore: number;
  fluencyLevel: string;
  computedAt: string;
}

interface Attempt {
  exam: string;
  term: string;
  class: string;
  submittedAt: string;
  cognitiveResult: CognitiveResult | null;
}

interface StudentDetail {
  student: { id: string; name: string; admissionNumber: string | null };
  attempts: Attempt[];
  classHistory: Array<{
    session: string;
    class: string;
    arm: string | null;
    startDate: string;
    endDate: string | null;
  }>;
}

const fmt = (n: number): string =>
  n.toLocaleString(undefined, { maximumFractionDigits: 1 });

function hasResult(a: Attempt): a is Attempt & { cognitiveResult: CognitiveResult } {
  return a.cognitiveResult !== null;
}

export function TopicsToImproveClient({ studentId }: { studentId: string }) {
  const [data, setData] = useState<StudentDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [termId, setTermId] = useState<string>('');
  const [terms, setTerms] = useState<Array<{ id: string; name: string; session?: { name: string } }>>([]);

  const handleTermChange = (id: string) => {
    setTermId(id);
    setLoading(true);
  };

  useEffect(() => {
    apiFetch<Array<{ id: string; name: string; session?: { name: string } }>>('academics/terms')
      .then((t) => {
        setTerms(t);
        setTermId((prev) => (prev && !t.some((term) => term.id === prev) ? '' : prev));
      })
      .catch(() => setTerms([]));
  }, []);

  useEffect(() => {
    const query = termId ? `?termId=${encodeURIComponent(termId)}` : '';
    apiFetch<StudentDetail>(`analytics/students/${studentId}${query}`)
      .then((res) => {
        setData(res);
        setLoading(false);
      })
      .catch((e) => {
        setError(
          e instanceof ApiError ? e.message : 'Failed to load focus areas',
        );
        setLoading(false);
      });
  }, [studentId, termId]);

  if (loading) {
    return (
      <div className="mx-auto max-w-4xl space-y-4">
        <LoadingRow label="Loading focus areas…" />
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="mx-auto max-w-4xl space-y-4">
        <ErrorBanner message={error} />
      </div>
    );
  }

  const attempts = Array.isArray(data?.attempts) ? data.attempts : [];
  const completed = attempts.filter(hasResult);
  const ranked = completed
    .slice()
    .sort((a, b) => a.cognitiveResult.accuracy - b.cognitiveResult.accuracy);

  return (
    <div className="mx-auto max-w-4xl space-y-4">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <PageHeader
          title="Topics to Improve"
          description="Ranked by accuracy — the exams where you lost the most marks. Topic-level analysis is not available; this is derived from your per-exam cognitive scores."
        />
        <div className="flex items-center gap-2">
          <label className="text-xs font-bold text-zinc-700 dark:text-slate-300">Term Filter:</label>
          <select
            value={termId}
            onChange={(e) => handleTermChange(e.target.value)}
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

      {ranked.length === 0 ? (
        <EmptyState
          title="No focus areas yet"
          description="Once you complete exams, your weakest areas will be ranked here."
        />
      ) : (
        <Card title="Priority focus areas">
          <ul className="space-y-4">
            {ranked.map((a, index) => {
              const c = a.cognitiveResult;
              return (
                <li key={`${a.submittedAt}-${index}`}>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-base font-extrabold text-zinc-950 dark:text-slate-100">
                        {index + 1}. {a.exam}
                        <span className="ml-2 text-xs font-semibold text-zinc-600 dark:text-slate-400">
                          {a.term}
                        </span>
                      </p>
                      <p className="mt-0.5 text-xs font-semibold text-zinc-700 dark:text-slate-300">
                        {a.class} ·{' '}
                        {new Date(a.submittedAt).toLocaleDateString()} ·{' '}
                        {fmt(c.speedSeconds)}s avg response
                      </p>
                    </div>
                    <div className="flex shrink-0 items-center gap-2">
                      <Badge color={c.accuracy >= 50 ? 'amber' : 'red'}>
                        {Math.round(c.accuracy)}% accuracy
                      </Badge>
                      <Badge color="purple">
                        {fmt(c.fluencyScore)}% fluency
                      </Badge>
                      <span className="text-xs font-extrabold text-zinc-800 dark:text-slate-200">
                        {c.fluencyLevel}
                      </span>
                    </div>
                  </div>
                  <ProgressBar
                    value={c.accuracy}
                    tone="danger"
                    className="mt-1.5"
                  />
                </li>
              );
            })}
          </ul>
        </Card>
      )}
    </div>
  );
}
