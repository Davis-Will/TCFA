import React from 'react';
import {
  LineChart,
  Line,
  AreaChart,
  Area,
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

interface TrendViewProps {
  data: AnalyticsData;
}

export function TrendView({ data }: TrendViewProps) {
  const rawTrends = data.trends?.length
    ? data.trends
    : data.points?.length
    ? data.points
    : [];

  const trendData = rawTrends.map((t) => ({
    name: t.label,
    Accuracy: t.accuracyPct,
    Fluency: t.fluencyScore,
    Attempts: t.attempts,
  }));

  return (
    <div className="space-y-6">
      <div className="grid gap-5 lg:grid-cols-2">
        {/* Line Chart: Accuracy & Fluency */}
        <ChartBox
          title="Accuracy & Fluency Trajectory"
          subtitle="Longitudinal tracking of cohort scoring and cognitive fluency across terms"
          badge="Longitudinal Trend"
        >
          {trendData.length > 0 ? (
            <div className="h-72 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={trendData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#f4f4f5" />
                  <XAxis dataKey="name" tick={{ fontSize: 10, fontWeight: 700 }} stroke="#71717a" />
                  <YAxis domain={[0, 100]} tick={{ fontSize: 10 }} stroke="#71717a" />
                  <Tooltip contentStyle={TOOLTIP_STYLE} />
                  <Legend
                    iconType="circle"
                    iconSize={8}
                    wrapperStyle={{ fontSize: '11px', fontWeight: 700 }}
                  />
                  <Line
                    type="monotone"
                    dataKey="Accuracy"
                    stroke={CHART_COLORS.indigo}
                    strokeWidth={3}
                    dot={{ r: 5, fill: CHART_COLORS.indigo }}
                    activeDot={{ r: 7 }}
                    name="Accuracy %"
                  />
                  <Line
                    type="monotone"
                    dataKey="Fluency"
                    stroke={CHART_COLORS.emerald}
                    strokeWidth={3}
                    dot={{ r: 5, fill: CHART_COLORS.emerald }}
                    activeDot={{ r: 7 }}
                    name="Fluency Index"
                  />
                </LineChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <div className="flex h-72 w-full flex-col items-center justify-center text-center p-4">
              <span className="text-2xl mb-1">📈</span>
              <p className="text-xs font-bold text-zinc-700 dark:text-slate-300">
                No longitudinal trend data available
              </p>
              <p className="text-[11px] text-zinc-500 dark:text-slate-400 mt-1">
                Accuracy and fluency trajectory curves will plot as assessments are completed across terms
              </p>
            </div>
          )}
        </ChartBox>

        {/* Area Chart: Attempt Volume */}
        <ChartBox
          title="Assessment Volume Growth"
          subtitle="Total completed candidate attempts per assessment period"
          badge="Volume"
        >
          {trendData.length > 0 ? (
            <div className="h-72 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={trendData}>
                  <defs>
                    <linearGradient id="volGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor={CHART_COLORS.sky} stopOpacity={0.35} />
                      <stop offset="95%" stopColor={CHART_COLORS.sky} stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="#f4f4f5" />
                  <XAxis dataKey="name" tick={{ fontSize: 10, fontWeight: 700 }} stroke="#71717a" />
                  <YAxis tick={{ fontSize: 10 }} stroke="#71717a" allowDecimals={false} />
                  <Tooltip contentStyle={TOOLTIP_STYLE} />
                  <Area
                    type="monotone"
                    dataKey="Attempts"
                    stroke={CHART_COLORS.sky}
                    fill="url(#volGrad)"
                    strokeWidth={2.5}
                    dot={{ r: 4, fill: CHART_COLORS.sky }}
                    name="Completed Attempts"
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <div className="flex h-72 w-full flex-col items-center justify-center text-center p-4">
              <span className="text-2xl mb-1">📊</span>
              <p className="text-xs font-bold text-zinc-700 dark:text-slate-300">
                No assessment volume records yet
              </p>
              <p className="text-[11px] text-zinc-500 dark:text-slate-400 mt-1">
                Attempt volume bars will populate as candidates submit assessments in each term
              </p>
            </div>
          )}
        </ChartBox>
      </div>

      {/* Historical Records Table */}
      <Card
        title="Historical Cohort Telemetry Records"
        description="Term-by-term aggregated metrics documenting academic progression"
        className="overflow-x-auto"
      >
        <table className="w-full text-left text-xs">
          <thead>
            <tr className="border-b border-zinc-200 dark:border-zinc-800">
              <th className="pb-3 text-[11px] font-black uppercase tracking-wider text-zinc-800 dark:text-slate-100">
                Evaluation Period
              </th>
              <th className="pb-3 text-[11px] font-black uppercase tracking-wider text-zinc-800 dark:text-slate-100">
                Total Attempts
              </th>
              <th className="pb-3 text-[11px] font-black uppercase tracking-wider text-zinc-800 dark:text-slate-100">
                Accuracy %
              </th>
              <th className="pb-3 text-[11px] font-black uppercase tracking-wider text-zinc-800 dark:text-slate-100">
                Cognitive Fluency Index
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800">
            {trendData.length > 0 ? (
              trendData.map((t, idx) => (
                <tr key={idx} className="hover:bg-zinc-50 dark:hover:bg-zinc-800/50">
                  <td className="py-3 font-bold text-zinc-950 dark:text-slate-100">{t.name}</td>
                  <td className="py-3 font-bold text-indigo-600 dark:text-indigo-400">{t.Attempts}</td>
                  <td className="py-3 font-black text-emerald-600 dark:text-emerald-400">{t.Accuracy}%</td>
                  <td className="py-3 font-black text-indigo-900 dark:text-indigo-200">{t.Fluency}</td>
                </tr>
              ))
            ) : (
              <tr>
                <td colSpan={4} className="py-8 text-center text-xs font-semibold text-zinc-500 dark:text-slate-400">
                  No evaluation records available for the selected session and school.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </Card>
    </div>
  );
}
