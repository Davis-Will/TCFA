import React from 'react';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ResponsiveContainer,
} from 'recharts';
import { Card } from '@/components/ui';
import { ChartBox } from '../chart-box';
import { AnalyticsData, CHART_COLORS, TOOLTIP_STYLE } from '../types';
import { formatSubjectName } from '@/lib/formatters';

interface SubjectViewProps {
  data: AnalyticsData;
  onSelectSubject?: (subject: string) => void;
}

export function SubjectView({ data, onSelectSubject }: SubjectViewProps) {
  const subjects = data.subjectBreakdown ?? [];

  const subjectData = subjects.map((s) => {
    const formatted = formatSubjectName(s.subject);
    return {
      name: formatted.length > 13 ? formatted.slice(0, 11) + '…' : formatted,
      fullName: formatted,
      Score: s.avgScorePct,
      Fluency: s.avgFluencyScore,
      Speed: s.avgSpeedSeconds,
      Attempts: s.attempts,
    };
  });

  const hasData = subjectData.length > 0;

  return (
    <div className="space-y-6">
      <div className="grid gap-5 lg:grid-cols-2">
        {/* Score vs Fluency */}
        <ChartBox
          title="Subject Score & Fluency Comparison"
          subtitle="Direct comparison of accuracy percentages and cognitive fluency indices"
          badge="Score & Fluency"
        >
          {hasData ? (
            <div className="h-72 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={subjectData}
                  barCategoryGap="25%"
                  barGap={4}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="#f4f4f5" />
                  <XAxis dataKey="name" tick={{ fontSize: 10, fontWeight: 700 }} stroke="#71717a" />
                  <YAxis domain={[0, 100]} tick={{ fontSize: 10 }} stroke="#71717a" />
                  <Tooltip contentStyle={TOOLTIP_STYLE} />
                  <Legend
                    iconType="circle"
                    iconSize={8}
                    wrapperStyle={{ fontSize: '11px', fontWeight: 700 }}
                  />
                  <Bar dataKey="Score" fill={CHART_COLORS.indigo} radius={[4, 4, 0, 0]} name="Avg Score %" />
                  <Bar dataKey="Fluency" fill={CHART_COLORS.teal} radius={[4, 4, 0, 0]} name="Fluency Index" />
                </BarChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <div className="flex h-72 w-full flex-col items-center justify-center text-center p-4">
              <span className="text-2xl mb-1">📚</span>
              <p className="text-xs font-bold text-zinc-700 dark:text-slate-300">
                No subject score data available
              </p>
              <p className="text-[11px] text-zinc-500 dark:text-slate-400 mt-1">
                Curriculum subject accuracy metrics will populate here upon assessment completion
              </p>
            </div>
          )}
        </ChartBox>

        {/* Avg Response Speed */}
        <ChartBox
          title="Average Response Pacing by Subject"
          subtitle="Mean response time per item in seconds (Lower indicates faster recall)"
          badge="Pacing"
        >
          {hasData ? (
            <div className="h-72 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={subjectData}
                  barCategoryGap="30%"
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="#f4f4f5" />
                  <XAxis dataKey="name" tick={{ fontSize: 10, fontWeight: 700 }} stroke="#71717a" />
                  <YAxis tick={{ fontSize: 10 }} stroke="#71717a" unit="s" />
                  <Tooltip
                    contentStyle={TOOLTIP_STYLE}
                    // eslint-disable-next-line @typescript-eslint/no-explicit-any
                    formatter={(v: any) => [`${v ?? 0}s`, 'Avg Speed']}
                  />
                  <Bar dataKey="Speed" fill={CHART_COLORS.amber} radius={[4, 4, 0, 0]} name="Response Speed (s)" />
                </BarChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <div className="flex h-72 w-full flex-col items-center justify-center text-center p-4">
              <span className="text-2xl mb-1">⏱️</span>
              <p className="text-xs font-bold text-zinc-700 dark:text-slate-300">
                No subject pacing data available
              </p>
              <p className="text-[11px] text-zinc-500 dark:text-slate-400 mt-1">
                Mean question response speed by subject will plot here
              </p>
            </div>
          )}
        </ChartBox>
      </div>

      {/* Subject Table */}
      <Card
        title="Subject Mastery & Benchmark Directory"
        description="Comprehensive curriculum performance metrics across all assessments"
        className="overflow-x-auto"
      >
        <table className="w-full text-left text-xs">
          <thead>
            <tr className="border-b border-zinc-200 dark:border-zinc-800">
              <th className="pb-3 text-[11px] font-black uppercase tracking-wider text-zinc-800 dark:text-slate-100">
                Subject
              </th>
              <th className="pb-3 text-[11px] font-black uppercase tracking-wider text-zinc-800 dark:text-slate-100">
                Total Attempts
              </th>
              <th className="pb-3 text-[11px] font-black uppercase tracking-wider text-zinc-800 dark:text-slate-100">
                Average Score
              </th>
              <th className="pb-3 text-[11px] font-black uppercase tracking-wider text-zinc-800 dark:text-slate-100">
                Average Speed
              </th>
              <th className="pb-3 text-[11px] font-black uppercase tracking-wider text-zinc-800 dark:text-slate-100">
                Fluency Score
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800">
            {subjects.length > 0 ? (
              subjects.map((s, idx) => (
                <tr
                  key={idx}
                  onClick={() => onSelectSubject?.(s.subject)}
                  className="cursor-pointer hover:bg-zinc-50 dark:hover:bg-zinc-800/50"
                >
                  <td className="py-3 font-bold text-indigo-600 dark:text-indigo-400 hover:underline">
                    {formatSubjectName(s.subject)}
                  </td>
                  <td className="py-3 font-semibold text-zinc-800 dark:text-slate-200">{s.attempts}</td>
                  <td className="py-3 font-black text-indigo-600 dark:text-indigo-400">{s.avgScorePct}%</td>
                  <td className="py-3 font-semibold text-zinc-800 dark:text-slate-200">{s.avgSpeedSeconds}s</td>
                  <td className="py-3 font-black text-emerald-600 dark:text-emerald-400">{s.avgFluencyScore}</td>
                </tr>
              ))
            ) : (
              <tr>
                <td colSpan={5} className="py-8 text-center text-xs font-semibold text-zinc-500 dark:text-slate-400">
                  No subject performance records available for this session and cohort.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </Card>
    </div>
  );
}
