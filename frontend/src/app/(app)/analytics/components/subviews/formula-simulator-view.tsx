import React, { useEffect, useState } from 'react';
import {
  PieChart,
  Pie,
  Cell,
  RadarChart,
  Radar,
  PolarGrid,
  PolarAngleAxis,
  PolarRadiusAxis,
  Tooltip,
  Legend,
  ResponsiveContainer,
} from 'recharts';
import { Badge, Card } from '@/components/ui';
import { ChartBox } from '../chart-box';
import { CHART_COLORS, TOOLTIP_STYLE } from '../types';
import { apiFetch } from '@/lib/api';

interface ActiveFluencyConfig {
  id: string;
  name: string;
  version?: number;
  accuracyWeight: number;
  speedWeight: number;
  consistencyWeight: number;
  scope?: string;
  status?: string;
}

export function FormulaSimulatorView() {
  const [accuracy, setAccuracy] = useState(82);
  const [speed, setSpeed] = useState(78);
  const [consistency, setConsistency] = useState(88);
  const [completion, setCompletion] = useState(95);

  const [weights, setWeights] = useState({
    accuracyWeight: 50,
    speedWeight: 40,
    consistencyWeight: 10,
    configName: 'TCFA Standard Fluency Matrix v2.0',
    badgeText: 'Active Weights: 50/40/10',
  });

  useEffect(() => {
    let active = true;
    apiFetch<ActiveFluencyConfig>('scoring/cognitive-fluency/current')
      .then((cfg) => {
        if (!active || !cfg) return;
        setWeights({
          accuracyWeight: cfg.accuracyWeight ?? 50,
          speedWeight: cfg.speedWeight ?? 40,
          consistencyWeight: cfg.consistencyWeight ?? 10,
          configName: cfg.name ?? 'TCFA Standard Fluency Matrix v2.0',
          badgeText: `Active Weights: ${cfg.accuracyWeight ?? 50}/${cfg.speedWeight ?? 40}/${cfg.consistencyWeight ?? 10}`,
        });
      })
      .catch(() => {
        // fallback to default 50/40/10
      });
    return () => {
      active = false;
    };
  }, []);

  const wAcc = weights.accuracyWeight / 100;
  const wSpd = weights.speedWeight / 100;
  const wCns = weights.consistencyWeight / 100;

  const calculatedScore =
    Math.round(
      (accuracy * wAcc + speed * wSpd + consistency * wCns) * 10,
    ) / 10;

  const fluencyTier =
    calculatedScore >= 85
      ? { label: 'EXCEPTIONAL', color: 'purple', text: 'Top 5% Cognitive Fluency' }
      : calculatedScore >= 70
      ? { label: 'HIGH FLUENCY', color: 'green', text: 'Above Average Precision & Speed' }
      : calculatedScore >= 50
      ? { label: 'MODERATE FLUENCY', color: 'blue', text: 'Standard Competency Benchmark' }
      : { label: 'NEEDS INTERVENTION', color: 'red', text: 'Requires Remedial Pacing & Practice' };

  const weightPieData = [
    {
      name: `Accuracy (${weights.accuracyWeight}%)`,
      value: weights.accuracyWeight,
      color: CHART_COLORS.indigo,
    },
    {
      name: `Speed Score (${weights.speedWeight}%)`,
      value: weights.speedWeight,
      color: CHART_COLORS.sky,
    },
    {
      name: `Consistency (${weights.consistencyWeight}%)`,
      value: weights.consistencyWeight,
      color: CHART_COLORS.amber,
    },
  ];

  const radarData = [
    { metric: `Accuracy (${weights.accuracyWeight}%)`, value: accuracy, fullMark: 100 },
    { metric: `Speed Score (${weights.speedWeight}%)`, value: speed, fullMark: 100 },
    { metric: `Consistency (${weights.consistencyWeight}%)`, value: consistency, fullMark: 100 },
    { metric: 'Completion (Diagnostic)', value: completion, fullMark: 100 },
  ];

  return (
    <div className="space-y-6">
      {/* ACTIVE WEIGHTING SUMMARY BAR */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-indigo-100 bg-gradient-to-r from-indigo-50/80 via-sky-50/50 to-purple-50/80 p-4 dark:border-indigo-950/60 dark:from-indigo-950/30 dark:via-sky-950/20 dark:to-purple-950/30">
        <div className="flex items-center gap-2">
          <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-indigo-600 text-sm font-bold text-white shadow-xs">
            ⚡
          </span>
          <div>
            <h4 className="text-xs font-black uppercase tracking-wider text-slate-800 dark:text-slate-200">
              Active CFI Weighting Configuration
            </h4>
            <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
              {weights.configName}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1.5 rounded-xl border border-indigo-200/80 bg-white/90 px-3 py-1.5 shadow-2xs dark:border-indigo-900/50 dark:bg-slate-900/80">
            <span className="h-2 w-2 rounded-full bg-indigo-500" />
            <span className="text-xs font-bold text-slate-700 dark:text-slate-300">Accuracy:</span>
            <strong className="text-xs font-black text-indigo-600 dark:text-indigo-400">{weights.accuracyWeight}%</strong>
          </div>
          <div className="flex items-center gap-1.5 rounded-xl border border-sky-200/80 bg-white/90 px-3 py-1.5 shadow-2xs dark:border-sky-900/50 dark:bg-slate-900/80">
            <span className="h-2 w-2 rounded-full bg-sky-500" />
            <span className="text-xs font-bold text-slate-700 dark:text-slate-300">Speed Score:</span>
            <strong className="text-xs font-black text-sky-600 dark:text-sky-400">{weights.speedWeight}%</strong>
          </div>
          <div className="flex items-center gap-1.5 rounded-xl border border-amber-200/80 bg-white/90 px-3 py-1.5 shadow-2xs dark:border-amber-900/50 dark:bg-slate-900/80">
            <span className="h-2 w-2 rounded-full bg-amber-500" />
            <span className="text-xs font-bold text-slate-700 dark:text-slate-300">Consistency:</span>
            <strong className="text-xs font-black text-amber-600 dark:text-amber-400">{weights.consistencyWeight}%</strong>
          </div>
          <Badge color="indigo" className="font-mono font-bold">
            Total: {weights.accuracyWeight + weights.speedWeight + weights.consistencyWeight}%
          </Badge>
        </div>
      </div>

      {/* Formula Model Explanation Card */}
      <Card
        title="TCFA Cognitive Fluency Index (CFI) Standard Model"
        description="Authoritative composite evaluation formula combining accuracy, dynamic question response speed, and normalized pacing consistency"
        actions={<Badge color="indigo">{weights.badgeText}</Badge>}
      >
        <div className="space-y-4">
          <div className="rounded-xl border border-indigo-200/90 bg-indigo-50/70 p-4 dark:border-indigo-900/50 dark:bg-indigo-950/40">
            <span className="text-xs font-black uppercase tracking-wider text-indigo-900 dark:text-indigo-200">
              Authoritative Composite CFI Formula Specification
            </span>
            <p className="mt-1 font-mono text-sm font-black text-indigo-900 dark:text-indigo-200">
              CFI = ({wAcc.toFixed(2)} × Accuracy) + ({wSpd.toFixed(2)} × SpeedScore) + ({wCns.toFixed(2)} × Consistency)
            </p>
          </div>

          <div className="grid gap-5 lg:grid-cols-2">
            {/* Weight Breakdown Pie */}
            <ChartBox
              title="Formula Component Weights"
              subtitle="Authoritative contribution of each core cognitive dimension to CFI"
              badge="Weights"
            >
              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={weightPieData}
                      dataKey="value"
                      nameKey="name"
                      cx="50%"
                      cy="50%"
                      innerRadius={50}
                      outerRadius={80}
                      paddingAngle={4}
                      label={({ name }) => (typeof name === 'string' ? name.split(' ')[0] : '')}
                      labelLine={false}
                    >
                      {weightPieData.map((entry, index) => (
                        <Cell key={`w-${index}`} fill={entry.color} />
                      ))}
                    </Pie>
                    <Tooltip
                      contentStyle={TOOLTIP_STYLE}
                      // eslint-disable-next-line @typescript-eslint/no-explicit-any
                      formatter={(v: any) => [`${v ?? 0}%`, 'Weight']}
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

            {/* Live Radar Profile */}
            <ChartBox
              title="Interactive Parameter Polygon"
              subtitle="Real-time multi-dimensional representation of simulated parameters"
              badge="Live Simulation"
            >
              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <RadarChart data={radarData}>
                    <PolarGrid stroke="#e4e4e7" />
                    <PolarAngleAxis
                      dataKey="metric"
                      tick={{ fontSize: 10, fontWeight: 700, fill: '#71717a' }}
                    />
                    <PolarRadiusAxis angle={30} domain={[0, 100]} stroke="#a1a1aa" />
                    <Radar
                      name="Simulation Profile"
                      dataKey="value"
                      stroke={CHART_COLORS.indigo}
                      fill={CHART_COLORS.indigo}
                      fillOpacity={0.45}
                    />
                    <Tooltip contentStyle={TOOLTIP_STYLE} />
                  </RadarChart>
                </ResponsiveContainer>
              </div>
            </ChartBox>
          </div>

          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4 text-xs">
            <div className="rounded-xl bg-zinc-50 p-3.5 dark:bg-zinc-800/60 border border-zinc-100 dark:border-zinc-800">
              <span className="font-bold text-zinc-950 dark:text-slate-100">1. Accuracy Component ({weights.accuracyWeight}%)</span>
              <p className="text-zinc-600 dark:text-slate-300 mt-1 font-mono text-[11px]">
                (Correct Answers / Answered Questions) × 100
              </p>
            </div>
            <div className="rounded-xl bg-zinc-50 p-3.5 dark:bg-zinc-800/60 border border-zinc-100 dark:border-zinc-800">
              <span className="font-bold text-zinc-950 dark:text-slate-100">2. Speed Score Component ({weights.speedWeight}%)</span>
              <p className="text-zinc-600 dark:text-slate-300 mt-1 font-mono text-[11px]">
                max(0, min(100, ((TimeLimit − TimeUsed + 1) / TimeLimit) × 100))
              </p>
            </div>
            <div className="rounded-xl bg-zinc-50 p-3.5 dark:bg-zinc-800/60 border border-zinc-100 dark:border-zinc-800">
              <span className="font-bold text-zinc-950 dark:text-slate-100">3. Consistency Component ({weights.consistencyWeight}%)</span>
              <p className="text-zinc-600 dark:text-slate-300 mt-1 font-mono text-[11px]">
                max(0, min(100, (1 − StdDev(TimeUtilization)) × 100))
              </p>
            </div>
            <div className="rounded-xl bg-zinc-50 p-3.5 dark:bg-zinc-800/60 border border-zinc-100 dark:border-zinc-800">
              <span className="font-bold text-zinc-950 dark:text-slate-100">4. Diagnostic Completion Rate (Excluded from CFI)</span>
              <p className="text-zinc-600 dark:text-slate-300 mt-1 font-mono text-[11px]">
                (Answered Questions / Total Assigned Questions) × 100
              </p>
            </div>
          </div>

          <div className="rounded-xl border border-amber-200/90 bg-amber-50/80 p-3.5 text-xs text-amber-900 dark:border-amber-900/60 dark:bg-amber-950/40 dark:text-amber-200">
            <strong>⚠️ Scientific Disclaimer:</strong> The TCFA Cognitive Fluency Index measures test-taking accuracy and response pacing indicators. It is not a clinical or psychometric IQ measurement.
          </div>
        </div>
      </Card>

      {/* Interactive Simulator Card */}
      <Card
        title="Interactive Cognitive Fluency Simulator"
        description="Adjust candidate parameters dynamically to evaluate fluency composite outcomes"
      >
        <div className="space-y-6">
          <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-4">
            {/* Accuracy Slider */}
            <div>
              <div className="flex items-center justify-between">
                <label className="text-xs font-black text-zinc-900 dark:text-slate-100">
                  Accuracy: {accuracy}%
                </label>
                <span className="text-[10px] font-bold text-indigo-600 dark:text-indigo-400">
                  +{(accuracy * wAcc).toFixed(1)} pts ({weights.accuracyWeight}%)
                </span>
              </div>
              <input
                type="range"
                min="0"
                max="100"
                value={accuracy}
                onChange={(e) => setAccuracy(Number(e.target.value))}
                className="mt-2 w-full h-2 rounded-lg bg-zinc-200 dark:bg-zinc-700 accent-indigo-600 cursor-pointer"
              />
            </div>

            {/* Speed Slider */}
            <div>
              <div className="flex items-center justify-between">
                <label className="text-xs font-black text-zinc-900 dark:text-slate-100">
                  Speed Score: {speed}
                </label>
                <span className="text-[10px] font-bold text-sky-600 dark:text-sky-400">
                  +{(speed * wSpd).toFixed(1)} pts ({weights.speedWeight}%)
                </span>
              </div>
              <input
                type="range"
                min="0"
                max="100"
                value={speed}
                onChange={(e) => setSpeed(Number(e.target.value))}
                className="mt-2 w-full h-2 rounded-lg bg-zinc-200 dark:bg-zinc-700 accent-sky-600 cursor-pointer"
              />
            </div>

            {/* Consistency Slider */}
            <div>
              <div className="flex items-center justify-between">
                <label className="text-xs font-black text-zinc-900 dark:text-slate-100">
                  Consistency: {consistency}%
                </label>
                <span className="text-[10px] font-bold text-amber-600 dark:text-amber-400">
                  +{(consistency * wCns).toFixed(1)} pts ({weights.consistencyWeight}%)
                </span>
              </div>
              <input
                type="range"
                min="0"
                max="100"
                value={consistency}
                onChange={(e) => setConsistency(Number(e.target.value))}
                className="mt-2 w-full h-2 rounded-lg bg-zinc-200 dark:bg-zinc-700 accent-amber-600 cursor-pointer"
              />
            </div>

            {/* Completion Slider (Diagnostic) */}
            <div>
              <div className="flex items-center justify-between">
                <label className="text-xs font-black text-zinc-900 dark:text-slate-100">
                  Completion: {completion}%
                </label>
                <span className="text-[10px] font-bold text-emerald-600 dark:text-emerald-400">
                  Diagnostic Metric
                </span>
              </div>
              <input
                type="range"
                min="0"
                max="100"
                value={completion}
                onChange={(e) => setCompletion(Number(e.target.value))}
                className="mt-2 w-full h-2 rounded-lg bg-zinc-200 dark:bg-zinc-700 accent-emerald-600 cursor-pointer"
              />
            </div>
          </div>

          {/* Result Banner */}
          <div className="flex flex-col sm:flex-row items-center justify-between gap-4 rounded-2xl bg-gradient-to-r from-indigo-50 via-purple-50 to-pink-50 p-5 dark:from-indigo-950/40 dark:via-purple-950/30 dark:to-pink-950/30 border border-indigo-200/80 dark:border-indigo-800/60">
            <div>
              <span className="text-xs font-bold text-zinc-700 dark:text-slate-300">
                Simulated Cognitive Fluency Index (CFI)
              </span>
              <p className="text-4xl font-black text-indigo-600 dark:text-indigo-400">
                {calculatedScore}
              </p>
              <p className="text-xs font-semibold text-zinc-600 dark:text-slate-400 mt-0.5">
                {fluencyTier.text}
              </p>
            </div>
            <Badge color={fluencyTier.color as 'purple' | 'green' | 'blue' | 'red'}>
              {fluencyTier.label}
            </Badge>
          </div>
        </div>
      </Card>
    </div>
  );
}
