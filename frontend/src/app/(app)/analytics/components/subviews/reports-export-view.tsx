import React from 'react';
import { Badge, Button, Card } from '@/components/ui';
import { AnalyticsData } from '../types';

interface ReportsExportViewProps {
  data: AnalyticsData;
  onDownloadCSV: () => void;
}

export function ReportsExportView({
  data,
  onDownloadCSV,
}: ReportsExportViewProps) {
  const rows = data.rows ?? [];
  const recordCount = data.recordCount ?? rows.length;

  return (
    <div className="space-y-6">
      {/* ACTIVE WEIGHTING BAR */}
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
              Authoritative 3-component composite formula used to score Cognitive Fluency
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1.5 rounded-xl border border-indigo-200/80 bg-white/90 px-3 py-1.5 shadow-2xs dark:border-indigo-900/50 dark:bg-slate-900/80">
            <span className="h-2 w-2 rounded-full bg-indigo-500" />
            <span className="text-xs font-bold text-slate-700 dark:text-slate-300">Accuracy:</span>
            <strong className="text-xs font-black text-indigo-600 dark:text-indigo-400">50%</strong>
          </div>
          <div className="flex items-center gap-1.5 rounded-xl border border-sky-200/80 bg-white/90 px-3 py-1.5 shadow-2xs dark:border-sky-900/50 dark:bg-slate-900/80">
            <span className="h-2 w-2 rounded-full bg-sky-500" />
            <span className="text-xs font-bold text-slate-700 dark:text-slate-300">Speed Score:</span>
            <strong className="text-xs font-black text-sky-600 dark:text-sky-400">40%</strong>
          </div>
          <div className="flex items-center gap-1.5 rounded-xl border border-amber-200/80 bg-white/90 px-3 py-1.5 shadow-2xs dark:border-amber-900/50 dark:bg-slate-900/80">
            <span className="h-2 w-2 rounded-full bg-amber-500" />
            <span className="text-xs font-bold text-slate-700 dark:text-slate-300">Consistency:</span>
            <strong className="text-xs font-black text-amber-600 dark:text-amber-400">10%</strong>
          </div>
          <Badge color="indigo" className="font-mono font-bold">
            Total: 100%
          </Badge>
        </div>
      </div>

      <Card
        title="Full Assessment & Response Telemetry Report"
        description={`Raw granular evaluation records ready for reporting and administrative export (${recordCount} records available)`}
        actions={
          <div className="flex items-center gap-2">
            <Button size="sm" onClick={onDownloadCSV}>
              📥 Download CSV
            </Button>
            <Button size="sm" variant="secondary" onClick={() => window.print()}>
              🖨️ Print PDF
            </Button>
          </div>
        }
        className="overflow-x-auto"
      >
        <div className="max-h-[600px] overflow-y-auto">
          <table className="w-full text-left text-xs">
            <thead className="sticky top-0 bg-white dark:bg-zinc-900 shadow-xs">
              <tr className="border-b border-zinc-200 dark:border-zinc-800">
                <th className="py-2.5 text-[11px] font-black uppercase tracking-wider text-zinc-800 dark:text-slate-100">
                  Student Name
                </th>
                <th className="py-2.5 text-[11px] font-black uppercase tracking-wider text-zinc-800 dark:text-slate-100">
                  Class Cohort
                </th>
                <th className="py-2.5 text-[11px] font-black uppercase tracking-wider text-zinc-800 dark:text-slate-100">
                  Assessment
                </th>
                <th className="py-2.5 text-[11px] font-black uppercase tracking-wider text-zinc-800 dark:text-slate-100">
                  Subject
                </th>
                <th className="py-2.5 text-[11px] font-black uppercase tracking-wider text-zinc-800 dark:text-slate-100">
                  Score %
                </th>
                <th className="py-2.5 text-[11px] font-black uppercase tracking-wider text-zinc-800 dark:text-slate-100">
                  Speed
                </th>
                <th className="py-2.5 text-[11px] font-black uppercase tracking-wider text-zinc-800 dark:text-slate-100">
                  Fluency
                </th>
                <th className="py-2.5 text-[11px] font-black uppercase tracking-wider text-zinc-800 dark:text-slate-100">
                  Result
                </th>
                <th className="py-2.5 text-[11px] font-black uppercase tracking-wider text-zinc-800 dark:text-slate-100">
                  Date
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800">
              {rows.slice(0, 100).map((r, idx) => (
                <tr key={idx} className="hover:bg-zinc-50 dark:hover:bg-zinc-800/50">
                  <td className="py-2.5 font-bold text-zinc-950 dark:text-slate-100">
                    {r.studentName}
                  </td>
                  <td className="py-2.5 font-semibold text-zinc-800 dark:text-slate-200">
                    {r.className}
                  </td>
                  <td className="py-2.5 font-semibold text-zinc-800 dark:text-slate-200">
                    {r.examTitle}
                  </td>
                  <td className="py-2.5 font-semibold text-zinc-800 dark:text-slate-200">{r.subject}</td>
                  <td className="py-2.5 font-black text-indigo-600 dark:text-indigo-400">
                    {r.scorePercentage}%
                  </td>
                  <td className="py-2.5 font-semibold text-zinc-800 dark:text-slate-200">
                    {r.speedSeconds}s
                  </td>
                  <td className="py-2.5 font-black text-purple-600 dark:text-purple-400">
                    {r.fluencyScore}
                  </td>
                  <td className="py-2.5">
                    <Badge color={r.passed ? 'green' : 'red'}>
                      {r.passed ? 'Passed' : 'Failed'}
                    </Badge>
                  </td>
                  <td className="py-2.5 font-medium text-zinc-600 dark:text-slate-400">
                    {r.date ? new Date(r.date).toLocaleDateString() : '—'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}
