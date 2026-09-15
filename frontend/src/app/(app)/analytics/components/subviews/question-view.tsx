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
import { Badge, Card } from '@/components/ui';
import { ChartBox } from '../chart-box';
import { AnalyticsData, CHART_COLORS, TOOLTIP_STYLE } from '../types';

interface QuestionViewProps {
  data: AnalyticsData;
}

export function QuestionView({ data }: QuestionViewProps) {
  const questions = data.questions ?? [];

  const chartData = questions.slice(0, 12).map((q, idx) => ({
    name: `Q${idx + 1}: ${q.questionText.slice(0, 14)}…`,
    fullName: q.questionText,
    Correct: q.correctPct ?? q.accuracyPct ?? 0,
    Wrong: q.incorrectPct ?? 0,
    Timeout: q.timeoutPct ?? 0,
  }));

  const defaultQuestionData = [
    { name: 'No Questions', fullName: 'No Questions', Correct: 0, Wrong: 0, Timeout: 0 },
  ];
  const displayChartData = chartData.length ? chartData : defaultQuestionData;

  const atRiskCount = questions.filter((q) => q.isAtRisk || (q.correctPct ?? q.accuracyPct ?? 0) < 40).length;

  return (
    <div className="space-y-6">
      {/* Top Bar Chart: Item Response Distribution */}
      <ChartBox
        title="Question Response Breakdown (Correct vs Incorrect vs Timeout)"
        subtitle="Stacked telemetry profile for first 12 questions — identifies at-risk test items"
        badge={`${atRiskCount} At-Risk Items`}
      >
        <div className="h-80 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart
              data={displayChartData}
              barCategoryGap="20%"
            >
              <CartesianGrid strokeDasharray="3 3" stroke="#f4f4f5" />
              <XAxis
                dataKey="name"
                tick={{ fontSize: 9, fontWeight: 700 }}
                angle={-25}
                textAnchor="end"
                height={55}
                stroke="#71717a"
              />
              <YAxis domain={[0, 100]} tick={{ fontSize: 10 }} stroke="#71717a" unit="%" />
              <Tooltip
                contentStyle={TOOLTIP_STYLE}
                // eslint-disable-next-line @typescript-eslint/no-explicit-any
                formatter={(v: any) => [`${v ?? 0}%`, '']}
              />
              <Legend
                verticalAlign="top"
                iconType="circle"
                iconSize={8}
                wrapperStyle={{ fontSize: '11px', fontWeight: 700, paddingBottom: '10px' }}
              />
              <Bar dataKey="Correct" fill={CHART_COLORS.emerald} stackId="a" name="Correct %" radius={[0, 0, 0, 0]} />
              <Bar dataKey="Wrong" fill={CHART_COLORS.rose} stackId="a" name="Incorrect %" radius={[0, 0, 0, 0]} />
              <Bar dataKey="Timeout" fill={CHART_COLORS.amber} stackId="a" name="Timed Out %" radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </ChartBox>

      {/* Questions Distractor Analysis Table */}
      <Card
        title="Question Item & Distractor Telemetry"
        description="Granular performance per question, highlighting common misconceptions and timeout risks"
        className="overflow-x-auto"
      >
        <table className="w-full text-left text-xs">
          <thead>
            <tr className="border-b border-zinc-200 dark:border-zinc-800">
              <th className="pb-3 text-[11px] font-black uppercase tracking-wider text-zinc-800 dark:text-slate-100">
                Question Text
              </th>
              <th className="pb-3 text-[11px] font-black uppercase tracking-wider text-zinc-800 dark:text-slate-100">
                Subject
              </th>
              <th className="pb-3 text-[11px] font-black uppercase tracking-wider text-zinc-800 dark:text-slate-100">
                Attempts
              </th>
              <th className="pb-3 text-[11px] font-black uppercase tracking-wider text-zinc-800 dark:text-slate-100">
                Correct %
              </th>
              <th className="pb-3 text-[11px] font-black uppercase tracking-wider text-zinc-800 dark:text-slate-100">
                Incorrect %
              </th>
              <th className="pb-3 text-[11px] font-black uppercase tracking-wider text-zinc-800 dark:text-slate-100">
                Timeout %
              </th>
              <th className="pb-3 text-[11px] font-black uppercase tracking-wider text-zinc-800 dark:text-slate-100">
                Frequent Distractor
              </th>
              <th className="pb-3 text-[11px] font-black uppercase tracking-wider text-zinc-800 dark:text-slate-100">
                Item Status
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800">
            {questions.map((q) => (
              <tr key={q.id} className="hover:bg-zinc-50 dark:hover:bg-zinc-800/50">
                <td className="py-3 max-w-sm font-bold text-zinc-900 dark:text-slate-100 truncate">
                  {q.questionText}
                </td>
                <td className="py-3 font-semibold text-zinc-800 dark:text-slate-200">{q.subject}</td>
                <td className="py-3 font-bold text-zinc-900 dark:text-slate-100">{q.totalAttempts}</td>
                <td className="py-3 font-black text-emerald-600 dark:text-emerald-400">
                  {q.correctPct ?? q.accuracyPct ?? 0}%
                </td>
                <td className="py-3 font-bold text-rose-600 dark:text-rose-400">
                  {q.incorrectPct ?? 0}%
                </td>
                <td className="py-3 font-bold text-amber-600 dark:text-amber-400">
                  {q.timeoutPct ?? 0}%
                </td>
                <td className="py-3 font-bold text-zinc-800 dark:text-slate-200">
                  {q.mostSelectedWrongOption || 'None'}
                </td>
                <td className="py-3">
                  {q.isAtRisk || (q.correctPct ?? q.accuracyPct ?? 0) < 40 ? (
                    <Badge color="red">Review Needed</Badge>
                  ) : (
                    <Badge color="green">Calibrated</Badge>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </Card>
    </div>
  );
}
