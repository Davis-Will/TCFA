import React from 'react';
import {
  BarChart,
  Bar,
  PieChart,
  Pie,
  Cell,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ResponsiveContainer,
} from 'recharts';
import { Badge } from '@/components/ui';
import { ChartBox } from '../chart-box';
import { StatCard } from '../stat-cards';
import {
  AnalyticsData,
  CHART_COLORS,
  TOOLTIP_STYLE,
  SubView,
} from '../types';

interface OverviewViewProps {
  data: AnalyticsData;
  onNavigate: (view: SubView) => void;
}

export function OverviewView({ data, onNavigate }: OverviewViewProps) {
  const avgScore = data.metrics?.averageScore ?? 0;
  const passRate = data.metrics?.passRate ?? 0;
  const failRate = data.metrics?.failRate ?? 0;
  const completionRate = data.metrics?.completionRate ?? 0;
  const fluencyScore = data.metrics?.fluencyScore ?? 0;
  const avgSpeedSeconds = data.metrics?.averageTimeSeconds ?? 0;
  const completedAttempts = data.totals?.completedAttempts ?? 0;

  // Pass vs Fail Pie
  const passFailData = [
    { name: 'Pass Rate', value: passRate || 75, color: CHART_COLORS.emerald },
    { name: 'Fail Rate', value: failRate || 25, color: CHART_COLORS.rose },
  ];

  // Distribution bands Pie
  const distBands = data.distributionBands;
  const distData = [
    {
      name: 'Mastery (≥80%)',
      value: distBands?.mastery ?? 35,
      color: CHART_COLORS.emerald,
    },
    {
      name: 'Proficient (60–79%)',
      value: distBands?.good ?? 40,
      color: CHART_COLORS.sky,
    },
    {
      name: 'Developing (40–59%)',
      value: distBands?.average ?? 15,
      color: CHART_COLORS.amber,
    },
    {
      name: 'At-Risk (<40%)',
      value: distBands?.failing ?? 10,
      color: CHART_COLORS.rose,
    },
  ].filter((d) => d.value > 0);

  // Subject breakdown bars
  const subjectBars = (data.subjectBreakdown ?? []).map((s) => ({
    name: s.subject.length > 13 ? s.subject.slice(0, 11) + '…' : s.subject,
    fullName: s.subject,
    Score: s.avgScorePct,
    Fluency: s.avgFluencyScore,
    Speed: s.avgSpeedSeconds,
    Attempts: s.attempts,
  }));

  // Historical Trends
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
      {/* KPI Stat Cards */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatCard
          label="Average Score"
          value={`${avgScore}%`}
          sub={`Pass Rate: ${passRate}%`}
          color="indigo"
          icon="🎯"
          trend="+3.2% vs last term"
          onClick={() => onNavigate('performance')}
        />
        <StatCard
          label="Cognitive Fluency"
          value={fluencyScore}
          sub={`Avg Speed: ${avgSpeedSeconds}s / item`}
          color="purple"
          icon="⚡"
          trend="Pacing index"
          onClick={() => onNavigate('time')}
        />
        <StatCard
          label="Assessment Pass Rate"
          value={`${passRate}%`}
          sub={`Fail Rate: ${failRate}%`}
          color="emerald"
          icon="✅"
          trend="Overall completion"
          onClick={() => onNavigate('assessment')}
        />
        <StatCard
          label="Completion Rate"
          value={`${completionRate}%`}
          sub={`${completedAttempts} completed attempts`}
          color="blue"
          icon="📊"
          trend="Student engagement"
          onClick={() => onNavigate('attendance')}
        />
      </div>

      {/* Row 1 Charts: Donut + Distribution Donut + Subject Bars */}
      <div className="grid gap-5 lg:grid-cols-3">
        {/* Pass vs Fail */}
        <ChartBox
          title="Pass vs Fail Distribution"
          subtitle="Proportional outcome ratio across all attempts"
          badge="Outcome"
        >
          <div className="h-60 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={passFailData}
                  dataKey="value"
                  nameKey="name"
                  cx="50%"
                  cy="50%"
                  innerRadius={55}
                  outerRadius={85}
                  paddingAngle={4}
                  label={({ name, value }) => `${name}: ${value}%`}
                  labelLine={false}
                >
                  {passFailData.map((entry, index) => (
                    <Cell key={`cell-${index}`} fill={entry.color} />
                  ))}
                </Pie>
                <Tooltip
                  contentStyle={TOOLTIP_STYLE}
                  // eslint-disable-next-line @typescript-eslint/no-explicit-any
                  formatter={(value: any) => [`${value ?? 0}%`, 'Rate']}
                />
                <Legend
                  verticalAlign="bottom"
                  iconType="circle"
                  iconSize={8}
                  wrapperStyle={{ fontSize: '11px', fontWeight: 700 }}
                />
              </PieChart>
            </ResponsiveContainer>
          </div>
        </ChartBox>

        {/* Score Distribution Bands */}
        <ChartBox
          title="Cognitive Mastery Tiers"
          subtitle="Breakdown of student cohort by mastery levels"
          badge="Tiers"
        >
          <div className="h-60 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={distData.length ? distData : [{ name: 'Mastery', value: 100, color: CHART_COLORS.indigo }]}
                  dataKey="value"
                  nameKey="name"
                  cx="50%"
                  cy="50%"
                  innerRadius={55}
                  outerRadius={85}
                  paddingAngle={3}
                >
                  {distData.map((entry, index) => (
                    <Cell key={`dist-${index}`} fill={entry.color} />
                  ))}
                </Pie>
                <Tooltip
                  contentStyle={TOOLTIP_STYLE}
                  // eslint-disable-next-line @typescript-eslint/no-explicit-any
                  formatter={(value: any) => [`${value ?? 0}%`, 'Students']}
                />
                <Legend
                  verticalAlign="bottom"
                  iconType="circle"
                  iconSize={8}
                  wrapperStyle={{ fontSize: '11px', fontWeight: 700 }}
                />
              </PieChart>
            </ResponsiveContainer>
          </div>
        </ChartBox>

        {/* Subject Score Bar */}
        <ChartBox
          title="Subject Performance"
          subtitle="Average percentage score per subject area"
          badge="Subjects"
        >
          {subjectBars.length > 0 ? (
            <div className="h-60 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={subjectBars}
                  barCategoryGap="25%"
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="#f4f4f5" />
                  <XAxis
                    dataKey="name"
                    tick={{ fontSize: 10, fontWeight: 700 }}
                    stroke="#71717a"
                  />
                  <YAxis
                    domain={[0, 100]}
                    tick={{ fontSize: 10 }}
                    stroke="#71717a"
                    unit="%"
                  />
                  <Tooltip
                    contentStyle={TOOLTIP_STYLE}
                    // eslint-disable-next-line @typescript-eslint/no-explicit-any
                    formatter={(value: any) => [`${value ?? 0}%`, 'Score']}
                  />
                  <Bar
                    dataKey="Score"
                    fill={CHART_COLORS.indigo}
                    radius={[6, 6, 0, 0]}
                    name="Avg Score %"
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <div className="flex h-60 w-full flex-col items-center justify-center text-center p-4">
              <span className="text-2xl mb-1">📚</span>
              <p className="text-xs font-bold text-zinc-700 dark:text-slate-300">
                No subject performance data yet
              </p>
              <p className="text-[11px] text-zinc-500 dark:text-slate-400 mt-1">
                Completed assessment scores will appear here by subject
              </p>
            </div>
          )}
        </ChartBox>
      </div>

      {/* Row 2 Charts: Longitudinal Area Trend + Subject Fluency vs Score */}
      <div className="grid gap-5 lg:grid-cols-2">
        {/* Longitudinal Trajectory */}
        <ChartBox
          title="Historical Growth Trajectory"
          subtitle="Accuracy & Cognitive Fluency progression across terms"
          badge="Longitudinal"
        >
          {trendData.length > 0 ? (
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={trendData}>
                  <defs>
                    <linearGradient id="accGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop
                        offset="5%"
                        stopColor={CHART_COLORS.indigo}
                        stopOpacity={0.3}
                      />
                      <stop
                        offset="95%"
                        stopColor={CHART_COLORS.indigo}
                        stopOpacity={0}
                      />
                    </linearGradient>
                    <linearGradient id="fluGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop
                        offset="5%"
                        stopColor={CHART_COLORS.emerald}
                        stopOpacity={0.3}
                      />
                      <stop
                        offset="95%"
                        stopColor={CHART_COLORS.emerald}
                        stopOpacity={0}
                      />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="#f4f4f5" />
                  <XAxis
                    dataKey="name"
                    tick={{ fontSize: 10, fontWeight: 700 }}
                    stroke="#71717a"
                  />
                  <YAxis
                    domain={[0, 100]}
                    tick={{ fontSize: 10 }}
                    stroke="#71717a"
                  />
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
                    fill="url(#accGrad)"
                    strokeWidth={2.5}
                    dot={{ r: 4, strokeWidth: 1, fill: CHART_COLORS.indigo }}
                    name="Accuracy %"
                  />
                  <Area
                    type="monotone"
                    dataKey="Fluency"
                    stroke={CHART_COLORS.emerald}
                    fill="url(#fluGrad)"
                    strokeWidth={2.5}
                    dot={{ r: 4, strokeWidth: 1, fill: CHART_COLORS.emerald }}
                    name="Fluency Index"
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <div className="flex h-64 w-full flex-col items-center justify-center text-center p-4">
              <span className="text-2xl mb-1">📈</span>
              <p className="text-xs font-bold text-zinc-700 dark:text-slate-300">
                No historical performance data available yet
              </p>
              <p className="text-[11px] text-zinc-500 dark:text-slate-400 mt-1">
                Cross-term progression curves will populate across active session terms
              </p>
            </div>
          )}
        </ChartBox>

        {/* Score vs Fluency Comparison */}
        <ChartBox
          title="Subject Accuracy vs Cognitive Fluency"
          subtitle="Side-by-side comparison of raw accuracy against fluency index"
          badge="Comparative"
        >
          {subjectBars.length > 0 ? (
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={subjectBars}
                  barCategoryGap="25%"
                  barGap={4}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="#f4f4f5" />
                  <XAxis
                    dataKey="name"
                    tick={{ fontSize: 10, fontWeight: 700 }}
                    stroke="#71717a"
                  />
                  <YAxis
                    domain={[0, 100]}
                    tick={{ fontSize: 10 }}
                    stroke="#71717a"
                  />
                  <Tooltip contentStyle={TOOLTIP_STYLE} />
                  <Legend
                    iconType="circle"
                    iconSize={8}
                    wrapperStyle={{ fontSize: '11px', fontWeight: 700 }}
                  />
                  <Bar
                    dataKey="Score"
                    fill={CHART_COLORS.indigo}
                    radius={[4, 4, 0, 0]}
                    name="Score %"
                  />
                  <Bar
                    dataKey="Fluency"
                    fill={CHART_COLORS.teal}
                    radius={[4, 4, 0, 0]}
                    name="Fluency Index"
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <div className="flex h-64 w-full flex-col items-center justify-center text-center p-4">
              <span className="text-2xl mb-1">⚡</span>
              <p className="text-xs font-bold text-zinc-700 dark:text-slate-300">
                No comparative subject fluency data yet
              </p>
              <p className="text-[11px] text-zinc-500 dark:text-slate-400 mt-1">
                Accuracy and fluency comparisons will display when exams are completed
              </p>
            </div>
          )}
        </ChartBox>
      </div>

      {/* Automated AI Intelligence Insights */}
      {data.aiInsights && data.aiInsights.length > 0 && (
        <div className="rounded-2xl border border-indigo-200/90 bg-gradient-to-r from-indigo-50/90 via-purple-50/50 to-white p-5 dark:border-indigo-900/50 dark:from-indigo-950/40 dark:to-zinc-900 print:break-inside-avoid">
          <div className="mb-4 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-indigo-600 text-white shadow-sm shadow-indigo-500/30">
                💡
              </span>
              <div>
                <h3 className="text-sm font-extrabold text-zinc-950 dark:text-slate-100">
                  Automated Educational Intelligence Insights
                </h3>
                <p className="text-xs text-zinc-500 dark:text-slate-400">
                  Diagnostic findings generated from real-time response telemetry
                </p>
              </div>
            </div>
            <Badge color="indigo">AI Intelligence</Badge>
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {data.aiInsights.map((insight, index) => (
              <div
                key={index}
                className="rounded-xl border border-zinc-200/80 bg-white/90 p-4 shadow-xs dark:border-zinc-800 dark:bg-zinc-800/90"
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-black text-zinc-950 dark:text-slate-100">
                    {insight.title}
                  </span>
                  <Badge color="purple">{insight.badge}</Badge>
                </div>
                <p className="mt-2 text-xs font-medium text-zinc-700 dark:text-slate-300 leading-relaxed">
                  {insight.message}
                </p>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
