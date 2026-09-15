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

interface AttendanceViewProps {
  data: AnalyticsData;
}

export function AttendanceView({ data }: AttendanceViewProps) {
  const classesList = data.classes ?? data.arms ?? [];

  const chartData = classesList.map((c) => {
    const rawName = c.name || (c.className ? `${c.className} ${c.armName || ''}` : 'Cohort');
    return {
      name: rawName.length > 12 ? rawName.slice(0, 10) + '…' : rawName,
      fullName: rawName,
      Students: c.studentsCount,
      Completed: c.completedAttemptsCount ?? c.completedAttempts ?? 0,
      Pass: c.passRatePct ?? 0,
      Fail: c.failRatePct ?? (c.passRatePct ? 100 - c.passRatePct : 0),
    };
  });

  const defaultAttendanceData = [
    { name: 'No Data', fullName: 'No Data', Students: 0, Completed: 0, Pass: 0, Fail: 0 },
  ];
  const displayAttendanceData = chartData.length ? chartData : defaultAttendanceData;

  return (
    <div className="space-y-6">
      <div className="grid gap-5 lg:grid-cols-2">
        {/* Enrollment vs Completion Volume */}
        <ChartBox
          title="Cohort Participation Volume"
          subtitle="Enrolled students vs completed assessment submissions"
          badge="Engagement"
        >
          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={displayAttendanceData}
                barCategoryGap="25%"
                barGap={3}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#f4f4f5" />
                <XAxis dataKey="name" tick={{ fontSize: 10, fontWeight: 700 }} stroke="#71717a" />
                <YAxis tick={{ fontSize: 10 }} stroke="#71717a" allowDecimals={false} />
                <Tooltip contentStyle={TOOLTIP_STYLE} />
                <Legend
                  iconType="circle"
                  iconSize={8}
                  wrapperStyle={{ fontSize: '11px', fontWeight: 700 }}
                />
                <Bar dataKey="Students" fill={CHART_COLORS.sky} radius={[4, 4, 0, 0]} name="Enrolled Students" />
                <Bar dataKey="Completed" fill={CHART_COLORS.emerald} radius={[4, 4, 0, 0]} name="Completed Submissions" />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </ChartBox>

        {/* Pass vs Fail Stacked */}
        <ChartBox
          title="Assessment Outcome Proportions"
          subtitle="Stacked pass rate vs fail rate percentage per cohort"
          badge="Outcomes"
        >
          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={displayAttendanceData}
                barCategoryGap="25%"
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#f4f4f5" />
                <XAxis dataKey="name" tick={{ fontSize: 10, fontWeight: 700 }} stroke="#71717a" />
                <YAxis domain={[0, 100]} tick={{ fontSize: 10 }} stroke="#71717a" unit="%" />
                <Tooltip contentStyle={TOOLTIP_STYLE} />
                <Legend
                  iconType="circle"
                  iconSize={8}
                  wrapperStyle={{ fontSize: '11px', fontWeight: 700 }}
                />
                <Bar dataKey="Pass" fill={CHART_COLORS.emerald} stackId="a" name="Pass Rate %" radius={[0, 0, 0, 0]} />
                <Bar dataKey="Fail" fill={CHART_COLORS.rose} stackId="a" name="Fail Rate %" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </ChartBox>
      </div>

      {/* Attendance Table */}
      <Card
        title="Attendance & Submission Summary"
        description="Detailed record of completion volume and pass rate by class"
        className="overflow-x-auto"
      >
        <table className="w-full text-left text-xs">
          <thead>
            <tr className="border-b border-zinc-200 dark:border-zinc-800">
              <th className="pb-3 text-[11px] font-black uppercase tracking-wider text-zinc-800 dark:text-slate-100">
                Cohort
              </th>
              <th className="pb-3 text-[11px] font-black uppercase tracking-wider text-zinc-800 dark:text-slate-100">
                Enrolled
              </th>
              <th className="pb-3 text-[11px] font-black uppercase tracking-wider text-zinc-800 dark:text-slate-100">
                Exams Delivered
              </th>
              <th className="pb-3 text-[11px] font-black uppercase tracking-wider text-zinc-800 dark:text-slate-100">
                Completed Attempts
              </th>
              <th className="pb-3 text-[11px] font-black uppercase tracking-wider text-zinc-800 dark:text-slate-100">
                Pass Rate
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800">
            {classesList.map((c, i) => {
              const displayName =
                c.name || (c.className ? `${c.className} ${c.armName || ''}` : 'Cohort');
              return (
                <tr key={i} className="hover:bg-zinc-50 dark:hover:bg-zinc-800/50">
                  <td className="py-3 font-bold text-indigo-600 dark:text-indigo-400">
                    {displayName}
                  </td>
                  <td className="py-3 font-semibold text-zinc-800 dark:text-slate-200">{c.studentsCount}</td>
                  <td className="py-3 font-semibold text-zinc-800 dark:text-slate-200">{c.examsCount}</td>
                  <td className="py-3 font-black text-indigo-600 dark:text-indigo-400">
                    {c.completedAttemptsCount ?? c.completedAttempts ?? 0}
                  </td>
                  <td className="py-3 font-black text-emerald-600 dark:text-emerald-400">
                    {c.passRatePct ?? '—'}%
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </Card>
    </div>
  );
}
