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
import { formatStudentName, formatClassName } from '@/lib/formatters';

interface RankingViewProps {
  data: AnalyticsData;
}

export function RankingView({ data }: RankingViewProps) {
  const leaderboard = data.leaderboard?.length
    ? data.leaderboard
    : (data.items ?? []).map((s, idx) => ({
        rank: idx + 1,
        studentId: s.id,
        name: s.name,
        className: s.class,
        completedExams: s.completedExams,
        avgAccuracyPct: s.avgAccuracy,
        fluencyScore: s.avgFluency,
      }));

  const chartData = leaderboard.slice(0, 15).map((l) => {
    const formatted = formatStudentName(l.name);
    return {
      name: formatted.split(' ')[0],
      fullName: formatted,
      Accuracy: l.avgAccuracyPct,
      Fluency: l.fluencyScore,
    };
  });

  const defaultChartData = [
    { name: 'No Data', fullName: 'No Data', Accuracy: 0, Fluency: 0 },
  ];
  const displayChartData = chartData.length ? chartData : defaultChartData;

  return (
    <div className="space-y-6">
      {/* Leaderboard Chart */}
      <ChartBox
        title="Top Student Academic Leaderboard (Top 15)"
        subtitle="Comparing highest-performing students across raw accuracy and cognitive fluency"
        badge="Rankings"
      >
        <div className="h-80 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart
              data={displayChartData}
              barCategoryGap="22%"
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
              <Bar dataKey="Fluency" fill={CHART_COLORS.emerald} radius={[4, 4, 0, 0]} name="Fluency Index" />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </ChartBox>

      {/* Leaderboard Table */}
      <Card
        title="TCFA Official Academic Standings"
        description="Comprehensive ranking sorted by composite cognitive fluency score"
        className="overflow-x-auto"
      >
        <table className="w-full text-left text-xs">
          <thead>
            <tr className="border-b border-zinc-200 dark:border-zinc-800">
              <th className="pb-3 text-[11px] font-black uppercase tracking-wider text-zinc-800 dark:text-slate-100">
                Rank
              </th>
              <th className="pb-3 text-[11px] font-black uppercase tracking-wider text-zinc-800 dark:text-slate-100">
                Student Name
              </th>
              <th className="pb-3 text-[11px] font-black uppercase tracking-wider text-zinc-800 dark:text-slate-100">
                Class Cohort
              </th>
              <th className="pb-3 text-[11px] font-black uppercase tracking-wider text-zinc-800 dark:text-slate-100">
                Completed Exams
              </th>
              <th className="pb-3 text-[11px] font-black uppercase tracking-wider text-zinc-800 dark:text-slate-100">
                Avg Accuracy
              </th>
              <th className="pb-3 text-[11px] font-black uppercase tracking-wider text-zinc-800 dark:text-slate-100">
                Cognitive Fluency Score
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800">
            {leaderboard.map((item, idx) => (
              <tr
                key={idx}
                className={`hover:bg-zinc-50 dark:hover:bg-zinc-800/50 ${
                  idx === 0
                    ? 'bg-amber-500/5 dark:bg-amber-950/20'
                    : idx === 1
                    ? 'bg-zinc-500/5 dark:bg-zinc-800/20'
                    : idx === 2
                    ? 'bg-orange-500/5 dark:bg-orange-950/20'
                    : ''
                }`}
              >
                <td className="py-3 font-black text-sm">
                  {idx === 0
                    ? '🥇 #1'
                    : idx === 1
                    ? '🥈 #2'
                    : idx === 2
                    ? '🥉 #3'
                    : `#${item.rank ?? idx + 1}`}
                </td>
                <td className="py-3 font-bold text-zinc-950 dark:text-slate-100">{formatStudentName(item.name)}</td>
                <td className="py-3 font-semibold text-zinc-800 dark:text-slate-200">{formatClassName(item.className)}</td>
                <td className="py-3 font-bold text-zinc-900 dark:text-slate-100">{item.completedExams}</td>
                <td className="py-3 font-black text-emerald-600 dark:text-emerald-400">
                  {item.avgAccuracyPct}%
                </td>
                <td className="py-3 font-black text-indigo-900 dark:text-indigo-200 text-sm">
                  {item.fluencyScore}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </Card>
    </div>
  );
}
