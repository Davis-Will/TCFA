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
import { formatClassName, toTitleCase } from '@/lib/formatters';

interface ClassViewProps {
  data: AnalyticsData;
  isArmView?: boolean;
  onSelectClass?: (id: string) => void;
  onSelectArm?: (id: string) => void;
}

export function ClassView({
  data,
  isArmView = false,
  onSelectClass,
  onSelectArm,
}: ClassViewProps) {
  const classesList = isArmView ? data.arms ?? [] : data.classes ?? [];

  const classBarData = classesList.map((c) => {
    const rawName = c.name
      ? formatClassName(c.name)
      : c.className
      ? `${formatClassName(c.className)} ${toTitleCase(c.armName) || ''}`
      : 'Class';
    return {
      id: c.id,
      name: rawName.length > 12 ? rawName.slice(0, 10) + '…' : rawName,
      fullName: rawName,
      Score: c.averageScorePct ?? c.averageAccuracyPct ?? 0,
      PassRate: c.passRatePct ?? 0,
      Students: c.studentsCount,
      Attempts: c.completedAttemptsCount ?? c.completedAttempts ?? 0,
    };
  });

  const defaultClassData = [
    {
      id: 'default',
      name: 'No Data',
      fullName: 'No Data',
      Score: 0,
      PassRate: 0,
      Students: 0,
      Attempts: 0,
    },
  ];
  const displayClassData = classBarData.length ? classBarData : defaultClassData;

  return (
    <div className="space-y-6">
      <div className="grid gap-5 lg:grid-cols-2">
        {/* Score vs Pass Rate by Class */}
        <ChartBox
          title={`${isArmView ? 'Class Arm' : 'Class'} Score & Pass Rate`}
          subtitle="Comparative academic performance and pass percentage"
          badge="Outcomes"
        >
          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={displayClassData}
                barCategoryGap="25%"
                barGap={3}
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
                <Bar dataKey="Score" fill={CHART_COLORS.indigo} radius={[4, 4, 0, 0]} name="Score %" />
                <Bar dataKey="PassRate" fill={CHART_COLORS.emerald} radius={[4, 4, 0, 0]} name="Pass Rate %" />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </ChartBox>

        {/* Student Enrollment */}
        <ChartBox
          title="Student Cohort Size"
          subtitle="Total enrolled students per instructional cohort"
          badge="Enrollment"
        >
          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={displayClassData}
                barCategoryGap="30%"
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#f4f4f5" />
                <XAxis dataKey="name" tick={{ fontSize: 10, fontWeight: 700 }} stroke="#71717a" />
                <YAxis tick={{ fontSize: 10 }} stroke="#71717a" allowDecimals={false} />
                <Tooltip contentStyle={TOOLTIP_STYLE} />
                <Bar dataKey="Students" fill={CHART_COLORS.sky} radius={[4, 4, 0, 0]} name="Enrolled Students" />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </ChartBox>
      </div>

      {/* Class Directory Table */}
      <Card
        title={`${isArmView ? 'Class Arm' : 'Class'} Performance Summary`}
        description="Click any row to drill down into corresponding subjects and assessments"
        className="overflow-x-auto"
      >
        <table className="w-full text-left text-xs">
          <thead>
            <tr className="border-b border-zinc-200 dark:border-zinc-800">
              <th className="pb-3 text-[11px] font-black uppercase tracking-wider text-zinc-800 dark:text-slate-100">
                Cohort Name
              </th>
              <th className="pb-3 text-[11px] font-black uppercase tracking-wider text-zinc-800 dark:text-slate-100">
                Enrolled Students
              </th>
              <th className="pb-3 text-[11px] font-black uppercase tracking-wider text-zinc-800 dark:text-slate-100">
                Exams Delivered
              </th>
              <th className="pb-3 text-[11px] font-black uppercase tracking-wider text-zinc-800 dark:text-slate-100">
                Completed Attempts
              </th>
              <th className="pb-3 text-[11px] font-black uppercase tracking-wider text-zinc-800 dark:text-slate-100">
                Average Score
              </th>
              <th className="pb-3 text-[11px] font-black uppercase tracking-wider text-zinc-800 dark:text-slate-100">
                Pass Rate
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800">
            {classesList.map((c) => {
              const displayName = c.name
                ? formatClassName(c.name)
                : c.className
                ? `${formatClassName(c.className)} ${toTitleCase(c.armName) || ''}`
                : 'Class';
              return (
                <tr
                  key={c.id}
                  onClick={() =>
                    isArmView ? onSelectArm?.(c.id) : onSelectClass?.(c.id)
                  }
                  className="cursor-pointer hover:bg-zinc-50 dark:hover:bg-zinc-800/50"
                >
                  <td className="py-3 font-bold text-indigo-600 dark:text-indigo-400 hover:underline">
                    {displayName}
                  </td>
                  <td className="py-3 font-semibold text-zinc-800 dark:text-slate-200">{c.studentsCount}</td>
                  <td className="py-3 font-semibold text-zinc-800 dark:text-slate-200">{c.examsCount}</td>
                  <td className="py-3 font-black text-indigo-600 dark:text-indigo-400">
                    {c.completedAttemptsCount ?? c.completedAttempts ?? 0}
                  </td>
                  <td className="py-3 font-black text-emerald-600 dark:text-emerald-400">
                    {c.averageScorePct ?? c.averageAccuracyPct ?? 0}%
                  </td>
                  <td className="py-3 font-black text-indigo-700 dark:text-indigo-300">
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
