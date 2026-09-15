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
import { formatSubjectName, formatTermName } from '@/lib/formatters';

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

interface SubjectRow {
  name: string;
  examCount: number;
  accuracy: number;
  fluency: number;
  avgSpeed: number;
  terms: Set<string>;
}

function hasResult(a: Attempt): a is Attempt & { cognitiveResult: CognitiveResult } {
  return a.cognitiveResult !== null;
}

export function SubjectPerformanceClient({ studentId }: { studentId: string }) {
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
          e instanceof ApiError
            ? e.message
            : 'Failed to load subject performance',
        );
        setLoading(false);
      });
  }, [studentId, termId]);

  if (loading) {
    return (
      <div className="mx-auto max-w-4xl space-y-4">
        <LoadingRow label="Loading subject performance…" />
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

  const bySubject = new Map<string, SubjectRow>();
  for (const a of data.attempts) {
    if (!hasResult(a)) continue;
    const c = a.cognitiveResult;
    const current = bySubject.get(a.exam) ?? {
      name: a.exam,
      examCount: 0,
      accuracy: 0,
      fluency: 0,
      avgSpeed: 0,
      terms: new Set<string>(),
    };
    current.examCount += 1;
    current.accuracy += c.accuracy;
    current.fluency += c.fluencyScore;
    current.avgSpeed += c.speedSeconds;
    current.terms.add(a.term);
    bySubject.set(a.exam, current);
  }

  const rows = [...bySubject.values()].map((s) => ({
    name: s.name,
    examCount: s.examCount,
    accuracy: s.accuracy / s.examCount,
    fluency: s.fluency / s.examCount,
    avgSpeed: s.avgSpeed / s.examCount,
    terms: [...s.terms].map(formatTermName).join(' · '),
  }));

  return (
    <div className="mx-auto max-w-4xl space-y-4">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <PageHeader
          title="Subject Performance"
          description="Accuracy, fluency, and response times aggregated by subject."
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
                {formatTermName(t.name)}
              </option>
            ))}
          </select>
        </div>
      </div>

      {rows.length === 0 ? (
        <EmptyState
          title="No subject data yet"
          description="Complete exams across subjects to unlock this breakdown."
        />
      ) : (
        <Card title="By subject">
          <ul className="divide-y divide-zinc-100 dark:divide-zinc-800">
            {rows.map((row) => (
              <li key={row.name} className="py-4">
                <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="text-base font-extrabold text-zinc-950 dark:text-slate-100">
                      {formatSubjectName(row.name)}
                    </p>
                    <Badge color="gray">
                      {row.examCount} exam{row.examCount === 1 ? '' : 's'}
                    </Badge>
                    <span className="text-xs font-semibold text-zinc-600 dark:text-slate-400">
                      {row.terms}
                    </span>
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
                  Avg fluency: {Math.round(row.fluency)}% · Avg response:{' '}
                  {row.avgSpeed.toFixed(1)}s per question
                </p>
              </li>
            ))}
          </ul>
        </Card>
      )}
    </div>
  );
}
