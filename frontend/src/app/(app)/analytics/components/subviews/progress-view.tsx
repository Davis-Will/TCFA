import React from 'react';
import {
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ResponsiveContainer,
} from 'recharts';
import { ChartBox } from '../chart-box';
import { AnalyticsData, CHART_COLORS, TOOLTIP_STYLE } from '../types';

interface ProgressViewProps {
  data: AnalyticsData;
}

export function ProgressView({ data }: ProgressViewProps) {
  const rawTrends = data.trends?.length
    ? data.trends
    : data.points?.length
    ? data.points
    : [];

  const trendData = rawTrends.map((t) => ({
    name: t.label,
    Accuracy: t.accuracyPct,
    Fluency: t.fluencyScore,
  }));

  const hasData = trendData.length > 0;
  const initialFluency = hasData ? trendData[0].Fluency : 0;
  const currentFluency = hasData ? trendData[trendData.length - 1].Fluency : 0;
  const growthDelta = hasData
    ? Math.round((currentFluency - initialFluency) * 10) / 10
    : 0;

  return (
    <div className="space-y-6">
      {/* Growth Metric Highlight Card */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div className="rounded-2xl border border-emerald-200/90 bg-gradient-to-br from-emerald-500/10 via-emerald-500/5 to-transparent p-5 dark:border-emerald-900/60 dark:from-emerald-950/40">
          <span className="text-xs font-black uppercase tracking-wider text-emerald-900 dark:text-emerald-200">
            Cohort Growth Delta
          </span>
          <p className="mt-2 text-3xl font-black tracking-tight text-emerald-600 dark:text-emerald-400">
            {hasData ? (growthDelta >= 0 ? `+${growthDelta}` : growthDelta) : '0'}{' '}
            <span className="text-base font-bold text-emerald-700 dark:text-emerald-300">Points</span>
          </p>
          <span className="text-[11px] font-bold text-zinc-700 dark:text-slate-300">
            {hasData ? 'Improvement vs initial term baseline' : 'No baseline data recorded yet'}
          </span>
        </div>

        <div className="rounded-2xl border border-indigo-200/90 bg-gradient-to-br from-indigo-500/10 via-indigo-500/5 to-transparent p-5 dark:border-indigo-900/60 dark:from-indigo-950/40">
          <span className="text-xs font-black uppercase tracking-wider text-indigo-900 dark:text-indigo-200">
            Baseline Fluency
          </span>
          <p className="mt-2 text-3xl font-black tracking-tight text-indigo-600 dark:text-indigo-400">
            {hasData ? initialFluency : '—'}
          </p>
          <span className="text-[11px] font-bold text-zinc-700 dark:text-slate-300">
            First recorded assessment benchmark
          </span>
        </div>

        <div className="rounded-2xl border border-purple-200/90 bg-gradient-to-br from-purple-500/10 via-purple-500/5 to-transparent p-5 dark:border-purple-900/60 dark:from-purple-950/40">
          <span className="text-xs font-black uppercase tracking-wider text-purple-900 dark:text-purple-200">
            Current Fluency Index
          </span>
          <p className="mt-2 text-3xl font-black tracking-tight text-purple-600 dark:text-purple-400">
            {hasData ? currentFluency : '—'}
          </p>
          <span className="text-[11px] font-bold text-zinc-700 dark:text-slate-300">
            Latest term evaluation standing
          </span>
        </div>
      </div>

      {/* Progress Trajectory Chart */}
      <ChartBox
        title="Cohort Academic Progress Trajectory"
        subtitle="Visualizing progress curves for cognitive fluency and raw accuracy over time"
        badge="Progress Curve"
      >
        {hasData ? (
          <div className="h-80 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={trendData}>
                <defs>
                  <linearGradient id="progGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor={CHART_COLORS.emerald} stopOpacity={0.3} />
                    <stop offset="95%" stopColor={CHART_COLORS.emerald} stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#f4f4f5" />
                <XAxis dataKey="name" tick={{ fontSize: 10, fontWeight: 700 }} stroke="#71717a" />
                <YAxis domain={[0, 100]} tick={{ fontSize: 10 }} stroke="#71717a" />
                <Tooltip contentStyle={TOOLTIP_STYLE} />
                <Legend
                  iconType="circle"
                  iconSize={8}
                  wrapperStyle={{ fontSize: '11px', fontWeight: 700 }}
                />
                <Area
                  type="monotone"
                  dataKey="Accuracy"
                  stroke={CHART_COLORS.indigo}
                  fill="none"
                  strokeWidth={2.5}
                  dot={{ r: 4, fill: CHART_COLORS.indigo }}
                  name="Accuracy %"
                />
                <Area
                  type="monotone"
                  dataKey="Fluency"
                  stroke={CHART_COLORS.emerald}
                  fill="url(#progGrad)"
                  strokeWidth={3}
                  dot={{ r: 5, fill: CHART_COLORS.emerald }}
                  name="Fluency Index"
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        ) : (
          <div className="flex h-80 w-full flex-col items-center justify-center text-center p-4">
            <span className="text-2xl mb-1">📈</span>
            <p className="text-xs font-bold text-zinc-700 dark:text-slate-300">
              No cohort progress records yet
            </p>
            <p className="text-[11px] text-zinc-500 dark:text-slate-400 mt-1">
              Longitudinal progress curves will plot automatically across terms
            </p>
          </div>
        )}
      </ChartBox>
    </div>
  );
}
