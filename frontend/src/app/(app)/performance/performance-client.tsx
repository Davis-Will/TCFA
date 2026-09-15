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

interface ClassHistoryEntry {
  session: string;
  class: string;
  arm: string | null;
  startDate: string;
  endDate: string | null;
}

interface StudentDetail {
  student: { id: string; name: string; admissionNumber: string | null };
  attempts: Attempt[];
  classHistory: ClassHistoryEntry[];
}

interface SubjectRow {
  name: string;
  count: number;
  accuracy: number;
  fluency: number;
}

const fmt = (n: number): string =>
  n.toLocaleString(undefined, { maximumFractionDigits: 1 });

function hasResult(a: Attempt): a is Attempt & { cognitiveResult: CognitiveResult } {
  return a.cognitiveResult !== null;
}

export function PerformanceClient({ studentId }: { studentId: string }) {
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
        setError(e instanceof ApiError ? e.message : 'Failed to load performance');
        setLoading(false);
      });
  }, [studentId, termId]);

  if (loading) {
    return (
      <div className="mx-auto max-w-4xl space-y-4">
        <LoadingRow label="Loading performance…" />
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
  const latest = completed[0] ?? null;
  const avgAccuracy = completed.length
    ? completed.reduce((s, a) => s + a.cognitiveResult.accuracy, 0) /
      completed.length
    : 0;
  const avgSpeed = completed.length
    ? completed.reduce((s, a) => s + a.cognitiveResult.speedSeconds, 0) /
      completed.length
    : 0;
  const bySubject = new Map<string, SubjectRow>();
  for (const a of completed) {
    const cur = bySubject.get(a.exam) ?? {
      name: a.exam,
      count: 0,
      accuracy: 0,
      fluency: 0,
    };
    cur.count += 1;
    cur.accuracy += a.cognitiveResult.accuracy;
    cur.fluency += a.cognitiveResult.fluencyScore;
    bySubject.set(a.exam, cur);
  }
  const subjectRows = [...bySubject.values()]
    .map((s) => ({ ...s, accuracy: s.accuracy / s.count, fluency: s.fluency / s.count }))
    .sort((a, b) => b.accuracy - a.accuracy);

  return (
    <div className="mx-auto max-w-4xl space-y-4">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <PageHeader
          title="My Performance"
          description={`Post-exam analysis for ${data?.student?.name ?? 'Student'}${
            data?.student?.admissionNumber ? ` (${data.student.admissionNumber})` : ''
          }.`}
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

      {attempts.length === 0 && (data?.classHistory ?? []).length === 0 ? (
        <EmptyState
          title="No performance data yet"
          description="Complete an exam to unlock your personalised performance insights."
        />
      ) : (
        <div className="space-y-6">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-2xl border border-zinc-200 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-900">
              <p className="text-xs font-bold uppercase tracking-wide text-zinc-600 dark:text-slate-400">
                Exams taken
              </p>
              <p className="mt-1 text-2xl font-black text-zinc-950 dark:text-slate-100">
                {attempts.length}
              </p>
            </div>
            <div className="rounded-2xl border border-zinc-200 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-900">
              <p className="text-xs font-bold uppercase tracking-wide text-zinc-600 dark:text-slate-400">
                Latest accuracy
              </p>
              <p className="mt-1 text-2xl font-black text-indigo-600 dark:text-indigo-400">
                {latest ? `${fmt(latest.cognitiveResult.accuracy)}%` : '—'}
              </p>
            </div>
            <div className="rounded-2xl border border-zinc-200 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-900">
              <p className="text-xs font-bold uppercase tracking-wide text-zinc-600 dark:text-slate-400">
                Average accuracy
              </p>
              <p className="mt-1 text-2xl font-black text-emerald-600 dark:text-emerald-400">
                {completed.length ? `${fmt(avgAccuracy)}%` : '—'}
              </p>
            </div>
            <div className="rounded-2xl border border-zinc-200 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-900">
              <p className="text-xs font-bold uppercase tracking-wide text-zinc-600 dark:text-slate-400">
                Avg response
              </p>
              <p className="mt-1 text-2xl font-black text-zinc-950 dark:text-slate-100">
                {completed.length ? `${fmt(avgSpeed)}s` : '—'}
              </p>
            </div>
          </div>

          {attempts.length > 0 && (
            <Card title="Recent attempts">
              <ul className="divide-y divide-zinc-100 dark:divide-zinc-800">
                {attempts.slice(0, 10).map((a, i) => {
                  const c = a.cognitiveResult;
                  return (
                    <li
                      key={`${a.submittedAt}-${i}`}
                      className="flex items-center justify-between gap-4 py-3"
                    >
                      <div className="min-w-0">
                        <p className="text-base font-extrabold text-zinc-950 dark:text-slate-100">
                          {a.exam}
                        </p>
                        <p className="text-xs font-semibold text-zinc-600 dark:text-slate-400">
                          {a.term} · {a.class} ·{' '}
                          {new Date(a.submittedAt).toLocaleDateString()}
                        </p>
                        {c && (
                          <p className="mt-0.5 text-xs font-medium text-indigo-700 dark:text-indigo-300">
                            Fluency {fmt(c.fluencyScore)}% ({c.fluencyLevel}) ·
                            Efficiency {fmt(c.efficiency)}%
                          </p>
                        )}
                      </div>
                      <div className="flex shrink-0 items-center gap-3">
                        {c ? (
                          <>
                            <Badge color="indigo">{c.fluencyLevel}</Badge>
                            <span className="text-lg font-black text-indigo-600 dark:text-indigo-400">
                              {Math.round(c.accuracy)}%
                            </span>
                          </>
                        ) : (
                          <Badge color="gray">pending</Badge>
                        )}
                      </div>
                    </li>
                  );
                })}
              </ul>
            </Card>
          )}

          {subjectRows.length > 0 && (
            <Card title="By subject">
              <ul className="divide-y divide-zinc-100 dark:divide-zinc-800">
                {subjectRows.map((row) => (
                  <li key={row.name} className="py-4">
                    <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="text-base font-bold text-zinc-950 dark:text-slate-100">
                          {row.name}
                        </p>
                        <Badge color="gray">
                          {row.count} exam{row.count === 1 ? '' : 's'}
                        </Badge>
                      </div>
                      <span className="text-lg font-black text-indigo-600 dark:text-indigo-400">
                        {Math.round(row.accuracy)}%
                      </span>
                    </div>
                    <ProgressBar
                      value={row.accuracy}
                      tone={row.accuracy >= 50 ? 'success' : 'warning'}
                    />
                    <p className="mt-1 text-xs font-semibold text-zinc-600 dark:text-slate-400">
                      Avg fluency: {Math.round(row.fluency)}%
                    </p>
                  </li>
                ))}
              </ul>
            </Card>
          )}

          {data.classHistory.length > 0 && (
            <Card title="Class history">
              <ul className="divide-y divide-zinc-100 dark:divide-zinc-800">
                {data.classHistory.map((h, i) => (
                  <li key={i} className="py-2.5 text-sm font-semibold text-zinc-800 dark:text-slate-200">
                    <span className="font-extrabold text-zinc-950 dark:text-slate-100">{h.class}</span>
                    {h.arm ? ` (${h.arm})` : ''} · {h.session} ·{' '}
                    {new Date(h.startDate).toLocaleDateString()} →{' '}
                    {h.endDate
                      ? new Date(h.endDate).toLocaleDateString()
                      : 'present'}
                  </li>
                ))}
              </ul>
            </Card>
          )}
        </div>
      )}
    </div>
  );
}
