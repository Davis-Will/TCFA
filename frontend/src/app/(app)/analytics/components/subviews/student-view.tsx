import React from 'react';
import Link from 'next/link';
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
import { Badge, Card } from '@/components/ui';
import { ChartBox } from '../chart-box';
import { AnalyticsData, CHART_COLORS, TOOLTIP_STYLE } from '../types';
import { formatStudentName, formatClassName, toTitleCase } from '@/lib/formatters';

interface StudentViewProps {
  data: AnalyticsData;
}

export function StudentView({ data }: StudentViewProps) {
  const students = data.items ?? [];

  const topStudents = students.slice(0, 15).map((st) => {
    const formatted = formatStudentName(st.name);
    return {
      name: formatted.split(' ')[0],
      fullName: formatted,
      Accuracy: st.avgAccuracy,
      Fluency: st.avgFluency,
      Exams: st.completedExams,
    };
  });

  const defaultTopStudents = [
    { name: 'No Students', fullName: 'No Students', Accuracy: 0, Fluency: 0, Exams: 0 },
  ];
  const displayStudents = topStudents.length ? topStudents : defaultTopStudents;

  return (
    <div className="space-y-6">
      <div className="grid gap-5 lg:grid-cols-2">
        {/* Accuracy vs Fluency Chart */}
        <ChartBox
          title="Student Accuracy & Fluency"
          subtitle="Top 15 cohort members — Accuracy % vs Cognitive Fluency"
          badge="Cohort"
        >
          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={displayStudents}
                barCategoryGap="25%"
                barGap={3}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#f4f4f5" />
                <XAxis dataKey="name" tick={{ fontSize: 9, fontWeight: 700 }} stroke="#71717a" />
                <YAxis domain={[0, 100]} tick={{ fontSize: 10 }} stroke="#71717a" />
                <Tooltip contentStyle={TOOLTIP_STYLE} />
                <Legend
                  iconType="circle"
                  iconSize={8}
                  wrapperStyle={{ fontSize: '11px', fontWeight: 700 }}
                />
                <Bar dataKey="Accuracy" fill={CHART_COLORS.indigo} radius={[4, 4, 0, 0]} name="Accuracy %" />
                <Bar dataKey="Fluency" fill={CHART_COLORS.emerald} radius={[4, 4, 0, 0]} name="Fluency Score" />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </ChartBox>

        {/* Exams Completed per Student */}
        <ChartBox
          title="Assessment Participation Volume"
          subtitle="Total exams completed per student"
          badge="Participation"
        >
          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={displayStudents}
                barCategoryGap="30%"
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#f4f4f5" />
                <XAxis dataKey="name" tick={{ fontSize: 9, fontWeight: 700 }} stroke="#71717a" />
                <YAxis tick={{ fontSize: 10 }} stroke="#71717a" allowDecimals={false} />
                <Tooltip contentStyle={TOOLTIP_STYLE} />
                <Bar dataKey="Exams" fill={CHART_COLORS.violet} radius={[4, 4, 0, 0]} name="Completed Exams" />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </ChartBox>
      </div>

      {/* Student Table */}
      <Card
        title="Student Performance Directory"
        description="Comprehensive roster of student performance and cognitive fluency indices"
        className="overflow-x-auto"
      >
        <table className="w-full text-left text-xs">
          <thead>
            <tr className="border-b border-zinc-200 dark:border-zinc-800">
              <th className="pb-3 text-[11px] font-black uppercase tracking-wider text-zinc-800 dark:text-slate-100">
                Student Name
              </th>
              <th className="pb-3 text-[11px] font-black uppercase tracking-wider text-zinc-800 dark:text-slate-100">
                Class / Arm
              </th>
              <th className="pb-3 text-[11px] font-black uppercase tracking-wider text-zinc-800 dark:text-slate-100">
                Completed Exams
              </th>
              <th className="pb-3 text-[11px] font-black uppercase tracking-wider text-zinc-800 dark:text-slate-100">
                Avg Accuracy
              </th>
              <th className="pb-3 text-[11px] font-black uppercase tracking-wider text-zinc-800 dark:text-slate-100">
                Avg Fluency
              </th>
              <th className="pb-3 text-[11px] font-black uppercase tracking-wider text-zinc-800 dark:text-slate-100">
                Account Status
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800">
            {students.map((st) => (
              <tr key={st.id} className="hover:bg-zinc-50 dark:hover:bg-zinc-800/50">
                <td className="py-3 font-bold text-indigo-600 dark:text-indigo-400">
                  <Link href={`/students/${st.id}`} className="hover:underline">
                    {formatStudentName(st.name)}
                  </Link>
                </td>
                <td className="py-3 font-semibold text-zinc-800 dark:text-slate-200">
                  {formatClassName(st.class)} {st.arm ? `(${toTitleCase(st.arm)})` : ''}
                </td>
                <td className="py-3 font-bold text-zinc-900 dark:text-slate-100">{st.completedExams}</td>
                <td className="py-3 font-black text-indigo-600 dark:text-indigo-400">{st.avgAccuracy}%</td>
                <td className="py-3 font-black text-emerald-600 dark:text-emerald-400">{st.avgFluency}</td>
                <td className="py-3">
                  <Badge color={st.status === 'ACTIVE' ? 'green' : 'gray'}>
                    {st.status || 'ACTIVE'}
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
