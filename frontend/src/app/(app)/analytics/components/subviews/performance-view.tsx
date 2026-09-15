import React from 'react';
import {
  BarChart,
  Bar,
  RadarChart,
  Radar,
  PolarGrid,
  PolarAngleAxis,
  PolarRadiusAxis,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ResponsiveContainer,
} from 'recharts';
import { Card } from '@/components/ui';
import { ChartBox } from '../chart-box';
import { StatCard } from '../stat-cards';
import { AnalyticsData, CHART_COLORS, TOOLTIP_STYLE } from '../types';

interface PerformanceViewProps {
  data: AnalyticsData;
  onSelectSubject?: (subject: string) => void;
}

export function PerformanceView({ data, onSelectSubject }: PerformanceViewProps) {
  const avgScore = data.metrics?.averageScore ?? 0;
  const passRate = data.metrics?.passRate ?? 0;
  const failRate = data.metrics?.failRate ?? 0;
  const fluencyScore = data.metrics?.fluencyScore ?? 0;
  const avgTimeSeconds = data.metrics?.averageTimeSeconds ?? 0;

  const subjectData = (data.subjectBreakdown ?? []).map((s) => ({
    name: s.subject.length > 15 ? s.subject.slice(0, 13) + '…' : s.subject,
    fullName: s.subject,
    Score: s.avgScorePct,
    Fluency: s.avgFluencyScore,
    Speed: s.avgSpeedSeconds,
    Attempts: s.attempts,
  }));

  const hasSubjectData = subjectData.length > 0;

  const radarData = [
    { metric: 'Score %', value: avgScore, fullMark: 100 },
    { metric: 'Pass Rate', value: passRate, fullMark: 100 },
    { metric: 'Completion', value: data.metrics?.completionRate ?? 0, fullMark: 100 },
    { metric: 'Fluency', value: fluencyScore, fullMark: 100 },
    {
      metric: 'Speed Index',
      value: Math.max(0, Math.min(100, Math.round(100 - (avgTimeSeconds - 20) * 1.5))),
      fullMark: 100,
    },
  ];

  return (
    <div className="space-y-6">
      {/* Stat Cards */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatCard label="Cohort Average Score" value={`${avgScore}%`} color="indigo" icon="🎯" />
        <StatCard label="Pass Rate" value={`${passRate}%`} color="emerald" icon="✅" />
        <StatCard label="Fail Rate" value={`${failRate}%`} color="rose" icon="⚠️" />
        <StatCard label="Composite Fluency" value={fluencyScore} color="purple" icon="⚡" />
      </div>

      {/* Row 1: Horizontal Bar for Scores & Horizontal Bar for Fluency */}
      <div className="grid gap-5 lg:grid-cols-2">
        <ChartBox
          title="Subject Score Distribution"
          subtitle="Horizontal comparison of average student scores"
          badge="Score %"
        >
          {hasSubjectData ? (
            <div className="h-72 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={subjectData}
                  layout="vertical"
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="#f4f4f5" horizontal={false} />
                  <XAxis type="number" domain={[0, 100]} tick={{ fontSize: 10 }} stroke="#71717a" unit="%" />
                  <YAxis
                    type="category"
                    dataKey="name"
                    tick={{ fontSize: 10, fontWeight: 700 }}
                    stroke="#71717a"
                    width={100}
                  />
                  <Tooltip
                    contentStyle={TOOLTIP_STYLE}
                    // eslint-disable-next-line @typescript-eslint/no-explicit-any
                    formatter={(val: any) => [`${val ?? 0}%`, 'Score']}
                  />
                  <Bar dataKey="Score" fill={CHART_COLORS.indigo} radius={[0, 6, 6, 0]} name="Score %" />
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
                Completed assessment scores will appear here by subject
              </p>
            </div>
          )}
        </ChartBox>

        <ChartBox
          title="Cognitive Fluency by Subject"
          subtitle="Fluency index reflecting accuracy combined with response pacing"
          badge="Fluency"
        >
          {hasSubjectData ? (
            <div className="h-72 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={subjectData}
                  layout="vertical"
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="#f4f4f5" horizontal={false} />
                  <XAxis type="number" domain={[0, 100]} tick={{ fontSize: 10 }} stroke="#71717a" />
                  <YAxis
                    type="category"
                    dataKey="name"
                    tick={{ fontSize: 10, fontWeight: 700 }}
                    stroke="#71717a"
                    width={100}
                  />
                  <Tooltip
                    contentStyle={TOOLTIP_STYLE}
                    // eslint-disable-next-line @typescript-eslint/no-explicit-any
                    formatter={(val: any) => [val ?? 0, 'Fluency Index']}
                  />
                  <Bar dataKey="Fluency" fill={CHART_COLORS.teal} radius={[0, 6, 6, 0]} name="Fluency Index" />
                </BarChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <div className="flex h-72 w-full flex-col items-center justify-center text-center p-4">
              <span className="text-2xl mb-1">⚡</span>
              <p className="text-xs font-bold text-zinc-700 dark:text-slate-300">
                No subject fluency data available
              </p>
              <p className="text-[11px] text-zinc-500 dark:text-slate-400 mt-1">
                Student cognitive fluency indices will populate here
              </p>
            </div>
          )}
        </ChartBox>
      </div>

      {/* Row 2: Competency Radar Profile */}
      <ChartBox
        title="Multi-Dimensional Competency Radar"
        subtitle="Holistic polygon comparing accuracy, pass rate, completion, and pacing"
        badge="Radar"
      >
        <div className="h-80 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <RadarChart data={radarData}>
              <PolarGrid stroke="#e4e4e7" />
              <PolarAngleAxis dataKey="metric" tick={{ fontSize: 11, fontWeight: 700, fill: '#3f3f46' }} />
              <PolarRadiusAxis domain={[0, 100]} stroke="#a1a1aa" />
              <Radar
                name="Cohort Profile"
                dataKey="value"
                stroke={CHART_COLORS.indigo}
                fill={CHART_COLORS.indigo}
                fillOpacity={0.25}
                strokeWidth={2}
              />
              <Tooltip contentStyle={TOOLTIP_STYLE} />
              <Legend iconType="circle" iconSize={8} wrapperStyle={{ fontSize: '11px', fontWeight: 700 }} />
            </RadarChart>
          </ResponsiveContainer>
        </div>
      </ChartBox>

      {/* Breakdown Table */}
      <Card
        title="Subject Performance Records"
        description="Detailed telemetry breakdown by curriculum subject"
        className="overflow-x-auto"
      >
        <table className="w-full text-left text-xs">
          <thead>
            <tr className="border-b border-zinc-200 dark:border-zinc-800">
              <th className="pb-3 text-[11px] font-black uppercase tracking-wider text-zinc-800 dark:text-slate-100">
                Subject
              </th>
              <th className="pb-3 text-[11px] font-black uppercase tracking-wider text-zinc-800 dark:text-slate-100">
                Attempts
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
            {(data.subjectBreakdown ?? []).length > 0 ? (
              (data.subjectBreakdown ?? []).map((s, idx) => (
                <tr
                  key={idx}
                  onClick={() => onSelectSubject?.(s.subject)}
                  className="cursor-pointer hover:bg-zinc-50 dark:hover:bg-zinc-800/50"
                >
                  <td className="py-3 font-bold text-indigo-600 dark:text-indigo-400 hover:underline">
                    {s.subject}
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
                  No subject performance records available.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </Card>
    </div>
  );
}
