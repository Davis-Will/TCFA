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
import { Badge, Card } from '@/components/ui';
import { ChartBox } from '../chart-box';
import { AnalyticsData, CHART_COLORS, TOOLTIP_STYLE } from '../types';

interface TeacherViewProps {
  data: AnalyticsData;
}

export function TeacherView({ data }: TeacherViewProps) {
  const teachers = data.teachers ?? [];

  const teacherBarData = teachers.slice(0, 10).map((t) => ({
    name: t.name.split(' ')[0],
    fullName: t.name,
    Score: t.averageScorePct,
    Fluency: t.fluencyIndex ?? 0,
    Exams: t.examsCount,
  }));

  const defaultTeacherData = [
    { name: 'No Data', fullName: 'No Data', Score: 0, Fluency: 0, Exams: 0 },
  ];
  const displayTeacherData = teacherBarData.length ? teacherBarData : defaultTeacherData;

  const avgTeacherScore = Math.round(
    teachers.reduce((acc, t) => acc + t.averageScorePct, 0) / Math.max(1, teachers.length)
  );
  const avgTeacherFluency = Math.round(
    teachers.reduce((acc, t) => acc + (t.fluencyIndex ?? 0), 0) / Math.max(1, teachers.length)
  );

  const radarData = [
    { metric: 'Cohort Score', value: avgTeacherScore, fullMark: 100 },
    { metric: 'Fluency Index', value: avgTeacherFluency, fullMark: 100 },
    {
      metric: 'Exam Volume',
      value: Math.min(
        100,
        Math.round(
          (teachers.reduce((a, t) => a + t.examsCount, 0) / Math.max(1, teachers.length)) * 10
        )
      ),
      fullMark: 100,
    },
    {
      metric: 'Candidate Reach',
      value: Math.min(
        100,
        Math.round(
          (teachers.reduce((a, t) => a + (t.studentsAssessed ?? t.attemptsCount), 0) /
            Math.max(1, teachers.length)) * 2
        )
      ),
      fullMark: 100,
    },
    {
      metric: 'Response Pacing',
      value: Math.max(
        0,
        Math.min(
          100,
          Math.round(
            100 -
              (teachers.reduce((a, t) => a + (t.averageResponseTimeSeconds ?? 45), 0) /
                Math.max(1, teachers.length))
          )
        )
      ),
      fullMark: 100,
    },
  ];

  return (
    <div className="space-y-6">
      <div className="grid gap-5 lg:grid-cols-2">
        {/* Teacher Effectiveness Radar */}
        <ChartBox
          title="Teacher Impact Multi-Axis Profile"
          subtitle="Holistic assessment delivery indicators across all instructors"
          badge="Impact"
        >
          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <RadarChart data={radarData}>
                <PolarGrid stroke="#e4e4e7" />
                <PolarAngleAxis
                  dataKey="metric"
                  tick={{ fontSize: 11, fontWeight: 700, fill: '#3f3f46' }}
                />
                <PolarRadiusAxis domain={[0, 100]} stroke="#a1a1aa" />
                <Radar
                  name="Instruction Profile"
                  dataKey="value"
                  stroke={CHART_COLORS.violet}
                  fill={CHART_COLORS.violet}
                  fillOpacity={0.25}
                  strokeWidth={2}
                />
                <Tooltip contentStyle={TOOLTIP_STYLE} />
              </RadarChart>
            </ResponsiveContainer>
          </div>
        </ChartBox>

        {/* Teacher Score & Fluency Comparison */}
        <ChartBox
          title="Teacher Student Performance Comparison"
          subtitle="Average student score and fluency across teacher assignments"
          badge="Comparison"
        >
          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={displayTeacherData}
                barCategoryGap="25%"
                barGap={3}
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
                <Bar dataKey="Score" fill={CHART_COLORS.violet} radius={[4, 4, 0, 0]} name="Score %" />
                <Bar dataKey="Fluency" fill={CHART_COLORS.teal} radius={[4, 4, 0, 0]} name="Fluency Index" />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </ChartBox>
      </div>

      {/* Teacher Directory Table */}
      <Card
        title="Teacher Assessment Effectiveness Records"
        description="Assessment metrics, student performance averages, and effectiveness ratings"
        className="overflow-x-auto"
      >
        <table className="w-full text-left text-xs">
          <thead>
            <tr className="border-b border-zinc-200 dark:border-zinc-800">
              <th className="pb-3 text-[11px] font-black uppercase tracking-wider text-zinc-800 dark:text-slate-100">
                Teacher
              </th>
              <th className="pb-3 text-[11px] font-black uppercase tracking-wider text-zinc-800 dark:text-slate-100">
                Assigned Scope
              </th>
              <th className="pb-3 text-[11px] font-black uppercase tracking-wider text-zinc-800 dark:text-slate-100">
                Exams Set
              </th>
              <th className="pb-3 text-[11px] font-black uppercase tracking-wider text-zinc-800 dark:text-slate-100">
                Students Assessed
              </th>
              <th className="pb-3 text-[11px] font-black uppercase tracking-wider text-zinc-800 dark:text-slate-100">
                Avg Score %
              </th>
              <th className="pb-3 text-[11px] font-black uppercase tracking-wider text-zinc-800 dark:text-slate-100">
                Avg Speed
              </th>
              <th className="pb-3 text-[11px] font-black uppercase tracking-wider text-zinc-800 dark:text-slate-100">
                Fluency Index
              </th>
              <th className="pb-3 text-[11px] font-black uppercase tracking-wider text-zinc-800 dark:text-slate-100">
                Effectiveness Rating
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800">
            {teachers.map((t) => (
              <tr key={t.id} className="hover:bg-zinc-50 dark:hover:bg-zinc-800/50">
                <td className="py-3 font-bold text-zinc-950 dark:text-slate-100">{t.name}</td>
                <td className="py-3 font-semibold text-zinc-800 dark:text-slate-200">
                  {t.assignedClasses || t.assignedSubjects || 'General Faculty'}
                </td>
                <td className="py-3 font-bold text-zinc-900 dark:text-slate-100">{t.examsCount}</td>
                <td className="py-3 font-bold text-zinc-900 dark:text-slate-100">
                  {t.studentsAssessed ?? t.attemptsCount}
                </td>
                <td className="py-3 font-black text-indigo-600 dark:text-indigo-400">
                  {t.averageScorePct}%
                </td>
                <td className="py-3 font-semibold text-zinc-800 dark:text-slate-200">
                  {t.averageResponseTimeSeconds ?? 0}s
                </td>
                <td className="py-3 font-black text-emerald-600 dark:text-emerald-400">
                  {t.fluencyIndex ?? 0}
                </td>
                <td className="py-3">
                  <Badge
                    color={
                      t.rating === 'EXCEPTIONAL'
                        ? 'purple'
                        : t.rating === 'EXCELLENT'
                        ? 'green'
                        : 'blue'
                    }
                  >
                    {t.rating || 'EXCELLENT'}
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
