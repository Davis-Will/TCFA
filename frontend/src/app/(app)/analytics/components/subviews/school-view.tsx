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

interface SchoolViewProps {
  data: AnalyticsData;
  onSelectSchool?: (schoolId: string) => void;
}

export function SchoolView({ data, onSelectSchool }: SchoolViewProps) {
  const schools = data.schools ?? [];

  const schoolData = schools.map((s) => ({
    id: s.id,
    name: s.name.length > 14 ? s.name.slice(0, 12) + '…' : s.name,
    fullName: s.name,
    Accuracy: s.averageAccuracyPct,
    Fluency: s.averageFluencyScore,
    Students: s.studentsCount,
    Teachers: s.teachersCount,
    Exams: s.examsCount,
    Attempts: s.completedAttempts,
  }));

  const defaultSchoolData = [
    {
      id: 'default',
      name: 'No Schools',
      fullName: 'No Schools',
      Accuracy: 0,
      Fluency: 0,
      Students: 0,
      Teachers: 0,
      Exams: 0,
      Attempts: 0,
    },
  ];
  const displaySchoolData = schoolData.length ? schoolData : defaultSchoolData;

  return (
    <div className="space-y-6">
      {/* School Comparison Chart */}
      <ChartBox
        title="Institutional Performance Comparison"
        subtitle="Comparative cohort accuracy and cognitive fluency across schools"
        badge="Institutions"
      >
        <div className="h-80 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart
              data={displaySchoolData}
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
              <Bar dataKey="Accuracy" fill={CHART_COLORS.indigo} radius={[4, 4, 0, 0]} name="Avg Accuracy %" />
              <Bar dataKey="Fluency" fill={CHART_COLORS.emerald} radius={[4, 4, 0, 0]} name="Fluency Index" />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </ChartBox>

      {/* School Directory Table */}
      <Card
        title="School Performance Directory"
        description="Select any institution to filter analytics and view class-level insights"
        className="overflow-x-auto"
      >
        <table className="w-full text-left text-xs">
          <thead>
            <tr className="border-b border-zinc-200 dark:border-zinc-800">
              <th className="pb-3 text-[11px] font-black uppercase tracking-wider text-zinc-800 dark:text-slate-100">
                School Name
              </th>
              <th className="pb-3 text-[11px] font-black uppercase tracking-wider text-zinc-800 dark:text-slate-100">
                Code
              </th>
              <th className="pb-3 text-[11px] font-black uppercase tracking-wider text-zinc-800 dark:text-slate-100">
                Students
              </th>
              <th className="pb-3 text-[11px] font-black uppercase tracking-wider text-zinc-800 dark:text-slate-100">
                Teachers
              </th>
              <th className="pb-3 text-[11px] font-black uppercase tracking-wider text-zinc-800 dark:text-slate-100">
                Exams
              </th>
              <th className="pb-3 text-[11px] font-black uppercase tracking-wider text-zinc-800 dark:text-slate-100">
                Avg Accuracy
              </th>
              <th className="pb-3 text-[11px] font-black uppercase tracking-wider text-zinc-800 dark:text-slate-100">
                Fluency Score
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800">
            {schools.map((sch) => (
              <tr
                key={sch.id}
                onClick={() => onSelectSchool?.(sch.id)}
                className="cursor-pointer hover:bg-zinc-50 dark:hover:bg-zinc-800/50"
              >
                <td className="py-3 font-bold text-indigo-600 dark:text-indigo-400 hover:underline">
                  {sch.name}
                </td>
                <td className="py-3 font-semibold text-zinc-800 dark:text-slate-200">{sch.code}</td>
                <td className="py-3 font-bold text-zinc-900 dark:text-slate-100">{sch.studentsCount}</td>
                <td className="py-3 font-bold text-zinc-900 dark:text-slate-100">{sch.teachersCount}</td>
                <td className="py-3 font-bold text-zinc-900 dark:text-slate-100">{sch.examsCount}</td>
                <td className="py-3 font-black text-indigo-600 dark:text-indigo-400">
                  {sch.averageAccuracyPct}%
                </td>
                <td className="py-3 font-black text-emerald-600 dark:text-emerald-400">
                  {sch.averageFluencyScore}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </Card>
    </div>
  );
}
