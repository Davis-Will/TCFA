import React from 'react';
import Link from 'next/link';
import {
  PieChart,
  Pie,
  Cell,
  Tooltip,
  Legend,
  ResponsiveContainer,
} from 'recharts';
import { Badge, Card } from '@/components/ui';
import { ChartBox } from '../chart-box';
import { StatCard } from '../stat-cards';
import { AnalyticsData, PIE_PALETTE, TOOLTIP_STYLE } from '../types';

interface AssessmentViewProps {
  data: AnalyticsData;
}

export function AssessmentView({ data }: AssessmentViewProps) {
  const totalExams = data.totals?.totalExams ?? data.totals?.exams ?? 0;
  const totalAttempts = data.totals?.totalAttempts ?? 0;
  const completedAttempts = data.totals?.completedAttempts ?? 0;

  const statusMap = data.statusBreakdown ?? {};
  const statusPieData = Object.entries(statusMap)
    .filter(([, val]) => val > 0)
    .map(([status, count], i) => ({
      name: status,
      value: count,
      color: PIE_PALETTE[i % PIE_PALETTE.length],
    }));

  const statusList = [
    { label: 'DRAFT', count: statusMap.DRAFT ?? 0, color: 'bg-zinc-100 text-zinc-800 dark:bg-zinc-800 dark:text-zinc-200', bar: 'bg-zinc-400' },
    { label: 'PUBLISHED', count: statusMap.PUBLISHED ?? 0, color: 'bg-sky-50 text-sky-800 dark:bg-sky-950 dark:text-sky-300', bar: 'bg-sky-500' },
    { label: 'LIVE', count: statusMap.LIVE ?? 0, color: 'bg-amber-50 text-amber-800 dark:bg-amber-950 dark:text-amber-300', bar: 'bg-amber-500' },
    { label: 'COMPLETED', count: statusMap.COMPLETED ?? 0, color: 'bg-emerald-50 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300', bar: 'bg-emerald-500' },
    { label: 'CANCELLED', count: statusMap.CANCELLED ?? 0, color: 'bg-rose-50 text-rose-800 dark:bg-rose-950 dark:text-rose-300', bar: 'bg-rose-500' },
  ];

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatCard label="Total Assessments" value={totalExams} color="indigo" icon="📝" />
        <StatCard label="Total Candidate Attempts" value={totalAttempts} color="purple" icon="👥" />
        <StatCard label="Completed Submissions" value={completedAttempts} color="emerald" icon="✅" />
        <StatCard
          label="Active Assessments"
          value={statusMap.LIVE ?? 0}
          sub={`${statusMap.PUBLISHED ?? 0} published`}
          color="amber"
          icon="⚡"
        />
      </div>

      <div className="grid gap-5 lg:grid-cols-2">
        {/* Status Distribution Pie */}
        <ChartBox
          title="Assessment Status Breakdown"
          subtitle="Proportion of assessments across lifecycle stages"
          badge="Status"
        >
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={
                    statusPieData.length
                      ? statusPieData
                      : [{ name: 'COMPLETED', value: 1, color: PIE_PALETTE[0] }]
                  }
                  dataKey="value"
                  nameKey="name"
                  cx="50%"
                  cy="50%"
                  outerRadius={85}
                  innerRadius={45}
                  paddingAngle={3}
                  label={({ name, value }) => `${name} (${value})`}
                  labelLine={false}
                >
                  {(statusPieData.length ? statusPieData : [{ color: PIE_PALETTE[0] }]).map(
                    (entry, idx) => (
                      <Cell key={`status-${idx}`} fill={entry.color} />
                    )
                  )}
                </Pie>
                <Tooltip contentStyle={TOOLTIP_STYLE} />
                <Legend
                  iconType="circle"
                  iconSize={8}
                  wrapperStyle={{ fontSize: '11px', fontWeight: 700 }}
                />
              </PieChart>
            </ResponsiveContainer>
          </div>
        </ChartBox>

        {/* Status Breakdown Progress Bars */}
        <ChartBox
          title="Lifecycle Summary"
          subtitle="Real-time volume per assessment status"
          badge="Counts"
        >
          <div className="space-y-3 pt-1">
            {statusList.map((st) => {
              const pct = totalExams > 0 ? Math.round((st.count / totalExams) * 100) : 0;
              return (
                <div
                  key={st.label}
                  className="flex items-center justify-between rounded-xl border border-zinc-100 bg-zinc-50/60 px-4 py-2.5 dark:border-zinc-800/80 dark:bg-zinc-800/40"
                >
                  <div className="flex items-center gap-3">
                    <span className={`rounded-lg px-2 py-0.5 text-xs font-black ${st.color}`}>
                      {st.label}
                    </span>
                    <span className="text-xs font-bold text-zinc-600 dark:text-slate-300">
                      {pct}%
                    </span>
                  </div>
                  <div className="flex items-center gap-4">
                    <div className="h-2 w-28 overflow-hidden rounded-full bg-zinc-200 dark:bg-zinc-700">
                      <div
                        className={`h-full rounded-full ${st.bar}`}
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                    <span className="w-8 text-right text-sm font-black text-zinc-900 dark:text-slate-100">
                      {st.count}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        </ChartBox>
      </div>

      {/* Assessment Table */}
      <Card
        title="Assessment Inventory"
        description="Comprehensive list of created assessments with timing and attempt telemetry"
        className="overflow-x-auto"
      >
        <table className="w-full text-left text-xs">
          <thead>
            <tr className="border-b border-zinc-200 dark:border-zinc-800">
              <th className="pb-3 text-[11px] font-black uppercase tracking-wider text-zinc-800 dark:text-slate-100">
                Exam Title
              </th>
              <th className="pb-3 text-[11px] font-black uppercase tracking-wider text-zinc-800 dark:text-slate-100">
                Subject
              </th>
              <th className="pb-3 text-[11px] font-black uppercase tracking-wider text-zinc-800 dark:text-slate-100">
                Class
              </th>
              <th className="pb-3 text-[11px] font-black uppercase tracking-wider text-zinc-800 dark:text-slate-100">
                Questions
              </th>
              <th className="pb-3 text-[11px] font-black uppercase tracking-wider text-zinc-800 dark:text-slate-100">
                Duration
              </th>
              <th className="pb-3 text-[11px] font-black uppercase tracking-wider text-zinc-800 dark:text-slate-100">
                Attempts
              </th>
              <th className="pb-3 text-[11px] font-black uppercase tracking-wider text-zinc-800 dark:text-slate-100">
                Status
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800">
            {(data.exams ?? []).map((exam) => (
              <tr key={exam.id} className="hover:bg-zinc-50 dark:hover:bg-zinc-800/50">
                <td className="py-3 font-bold text-indigo-600 dark:text-indigo-400">
                  <Link href={`/exams?id=${exam.id}`} className="hover:underline">
                    {exam.title}
                  </Link>
                </td>
                <td className="py-3 font-semibold text-zinc-800 dark:text-slate-200">{exam.subject}</td>
                <td className="py-3 font-semibold text-zinc-800 dark:text-slate-200">{exam.className}</td>
                <td className="py-3 font-bold text-zinc-900 dark:text-slate-100">{exam.totalQuestions} items</td>
                <td className="py-3 font-bold text-zinc-900 dark:text-slate-100">{exam.durationMinutes} mins</td>
                <td className="py-3 font-black text-indigo-600 dark:text-indigo-400">{exam.attemptsCount}</td>
                <td className="py-3">
                  <Badge
                    color={
                      exam.status === 'COMPLETED'
                        ? 'green'
                        : exam.status === 'LIVE'
                        ? 'amber'
                        : exam.status === 'PUBLISHED'
                        ? 'blue'
                        : 'gray'
                    }
                  >
                    {exam.status}
                  </Badge>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </Card>
    </div>
  );
}
