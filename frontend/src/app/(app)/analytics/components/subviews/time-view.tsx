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
import { ChartBox } from '../chart-box';
import { StatCard } from '../stat-cards';
import { AnalyticsData, CHART_COLORS, TOOLTIP_STYLE } from '../types';

interface TimeViewProps {
  data: AnalyticsData;
}

export function TimeView({ data }: TimeViewProps) {
  const avgTimeSeconds = data.metrics?.averageTimeSeconds ?? 0;
  const fluencyScore = data.metrics?.fluencyScore ?? 0;
  const completionRate = data.metrics?.completionRate ?? 0;

  const subjectData = (data.subjectBreakdown ?? []).map((s) => ({
    name: s.subject.length > 13 ? s.subject.slice(0, 11) + '…' : s.subject,
    fullName: s.subject,
    Speed: s.avgSpeedSeconds,
    Fluency: s.avgFluencyScore,
  }));

  const defaultSubjectData = [
    { name: 'No Data', fullName: 'No Data', Speed: 0, Fluency: 0 },
  ];
  const displaySubjectData = subjectData.length ? subjectData : defaultSubjectData;

  return (
    <div className="space-y-6">
      {/* Pacing KPI Cards */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatCard
          label="Mean Response Time"
          value={`${avgTimeSeconds}s`}
          sub="Per question item"
          color="purple"
          icon="⚡"
        />
        <StatCard
          label="Cognitive Fluency"
          value={fluencyScore}
          sub="Pacing & accuracy composite"
          color="indigo"
          icon="🎯"
        />
        <StatCard
          label="Completion Rate"
          value={`${completionRate}%`}
          sub="On-time finishes"
          color="emerald"
          icon="⏱️"
        />
        <StatCard
          label="Target Item Window"
          value="60s"
          sub="Calibrated baseline"
          color="amber"
          icon="🎯"
        />
      </div>

      {/* Speed vs Fluency Comparison */}
      <ChartBox
        title="Item Response Speed vs Cognitive Fluency Index"
        subtitle="Analyzing how response speed correlates with composite fluency across curriculum areas"
        badge="Pacing Intelligence"
      >
        <div className="h-80 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart
              data={displaySubjectData}
              barCategoryGap="25%"
              barGap={4}
            >
              <CartesianGrid strokeDasharray="3 3" stroke="#f4f4f5" />
              <XAxis dataKey="name" tick={{ fontSize: 10, fontWeight: 700 }} stroke="#71717a" />
              <YAxis tick={{ fontSize: 10 }} stroke="#71717a" />
              <Tooltip contentStyle={TOOLTIP_STYLE} />
              <Legend
                iconType="circle"
                iconSize={8}
                wrapperStyle={{ fontSize: '11px', fontWeight: 700 }}
              />
              <Bar dataKey="Speed" fill={CHART_COLORS.purple} radius={[4, 4, 0, 0]} name="Avg Response Time (s)" />
              <Bar dataKey="Fluency" fill={CHART_COLORS.indigo} radius={[4, 4, 0, 0]} name="Fluency Index" />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </ChartBox>
    </div>
  );
}
