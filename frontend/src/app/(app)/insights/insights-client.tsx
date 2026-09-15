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

interface AiInsight {
  id: string;
  schoolId: string;
  type: string;
  title: string;
  content: string;
  recommendations: unknown;
  metrics: unknown;
  exam?: { title: string };
  class?: { name: string };
  generatedAt: string;
}

interface LatestInsight {
  studentId: string;
  examId: string;
  type: string;
  title: string;
  content: string;
  recommendations: unknown;
  metrics: unknown;
}

interface StudentInsightsResponse {
  insights: AiInsight[];
  latestInsight: LatestInsight | null;
}

const TYPE_COLORS: Record<string, string> = {
  STUDENT: 'indigo',
  CLASS: 'blue',
  EXAM: 'green',
  SCHOOL: 'purple',
};

export function InsightsClient({ studentId }: { studentId: string }) {
  const [data, setData] = useState<StudentInsightsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = useCallback(() => {
    // NOTE: `studentId` is currently passed as the logged-in user's id from the
    // page. GET /insights/student/:id expects the STUDENT record id (the `id`
    // from GET /analytics/students items, not `userId`). Map `userId -> student.id`
    // in the caller before hitting the endpoint if a user id is supplied.
    apiFetch<StudentInsightsResponse>(`insights/student/${studentId}`)
      .then((res) => {
        setData(res);
        setLoading(false);
      })
      .catch((e) => {
        setError(e instanceof ApiError ? e.message : 'Failed to load insights');
        setLoading(false);
      });
  }, [studentId]);

  useEffect(() => {
    void load();
  }, [load]);

  const insights = data?.insights ?? [];
  const latestInsight = data?.latestInsight ?? null;

  return (
    <div className="mx-auto max-w-4xl">
      <PageHeader
        title="My Insights"
        description="Post-exam interpretation of your results and recommendations."
      />

      {error && (
        <div className="mb-4">
          <ErrorBanner message={error} />
        </div>
      )}

      {loading ? (
        <LoadingRow label="Loading insights…" />
      ) : !latestInsight && insights.length === 0 ? (
        <EmptyState
          title="No insights yet"
          description="Complete at least one exam — your personal insights are generated automatically after each attempt."
        />
      ) : (
        <div className="space-y-4">
          {latestInsight && (
            <Card>
              <div className="mb-2 flex flex-wrap items-center gap-2">
                <Badge color={TYPE_COLORS[latestInsight.type] ?? 'gray'}>
                  {latestInsight.type.replace('_', ' ')}
                </Badge>
                <span className="text-xs text-zinc-400">Latest result</span>
              </div>
              <h3 className="text-sm font-semibold text-zinc-900">
                {latestInsight.title}
              </h3>
              <p className="mt-1 text-sm text-zinc-600">
                {latestInsight.content}
              </p>
              {Array.isArray(latestInsight.recommendations) &&
                latestInsight.recommendations.length > 0 && (
                  <div className="mt-3 rounded-xl bg-indigo-50 p-3">
                    <p className="text-xs font-semibold uppercase tracking-wide text-indigo-500">
                      Recommendations
                    </p>
                    <ul className="mt-1 list-disc space-y-1 pl-4 text-sm text-zinc-700">
                      {latestInsight.recommendations.map((r, i) => (
                        <li key={i}>{String(r)}</li>
                      ))}
                    </ul>
                  </div>
                )}
            </Card>
          )}

          {insights.map((insight) => (
            <Card key={insight.id}>
              <div className="mb-2 flex flex-wrap items-center gap-2">
                <Badge color={TYPE_COLORS[insight.type] ?? 'gray'}>
                  {insight.type.replace('_', ' ')}
                </Badge>
                <span className="text-xs text-zinc-400">
                  {new Date(insight.generatedAt).toLocaleString()}
                </span>
              </div>
              <h3 className="text-sm font-semibold text-zinc-900">
                {insight.title}
              </h3>
              <p className="mt-1 text-sm text-zinc-600">{insight.content}</p>
              {insight.exam && (
                <p className="mt-1 text-xs text-zinc-400">
                  Exam: {insight.exam.title}
                </p>
              )}
              {Array.isArray(insight.recommendations) &&
                insight.recommendations.length > 0 && (
                  <div className="mt-3 rounded-xl bg-indigo-50 p-3">
                    <p className="text-xs font-semibold uppercase tracking-wide text-indigo-500">
                      Recommendations
                    </p>
                    <ul className="mt-1 list-disc space-y-1 pl-4 text-sm text-zinc-700">
                      {insight.recommendations.map((r, i) => (
                        <li key={i}>{String(r)}</li>
                      ))}
                    </ul>
                  </div>
                )}
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
