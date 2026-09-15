import React from 'react';
import { Card } from '@/components/ui';

export type StatColor =
  | 'indigo'
  | 'emerald'
  | 'blue'
  | 'purple'
  | 'amber'
  | 'rose'
  | 'teal';

interface StatCardProps {
  label: string;
  value: string | number;
  sub?: string;
  color: StatColor;
  icon?: string;
  trend?: string;
  onClick?: () => void;
}

export function StatCard({
  label,
  value,
  sub,
  color,
  icon,
  trend,
  onClick,
}: StatCardProps) {
  const colorMap: Record<
    StatColor,
    { bg: string; text: string; border: string; glow: string }
  > = {
    indigo: {
      bg: 'from-indigo-500/10 via-indigo-500/5 to-transparent dark:from-indigo-950/40',
      text: 'text-indigo-600 dark:text-indigo-400',
      border: 'hover:border-indigo-400 dark:hover:border-indigo-600',
      glow: 'bg-indigo-500/10 text-indigo-700 dark:text-indigo-300',
    },
    emerald: {
      bg: 'from-emerald-500/10 via-emerald-500/5 to-transparent dark:from-emerald-950/40',
      text: 'text-emerald-600 dark:text-emerald-400',
      border: 'hover:border-emerald-400 dark:hover:border-emerald-600',
      glow: 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300',
    },
    blue: {
      bg: 'from-sky-500/10 via-sky-500/5 to-transparent dark:from-sky-950/40',
      text: 'text-sky-600 dark:text-sky-400',
      border: 'hover:border-sky-400 dark:hover:border-sky-600',
      glow: 'bg-sky-500/10 text-sky-700 dark:text-sky-300',
    },
    purple: {
      bg: 'from-purple-500/10 via-purple-500/5 to-transparent dark:from-purple-950/40',
      text: 'text-purple-600 dark:text-purple-400',
      border: 'hover:border-purple-400 dark:hover:border-purple-600',
      glow: 'bg-purple-500/10 text-purple-700 dark:text-purple-300',
    },
    amber: {
      bg: 'from-amber-500/10 via-amber-500/5 to-transparent dark:from-amber-950/40',
      text: 'text-amber-600 dark:text-amber-400',
      border: 'hover:border-amber-400 dark:hover:border-amber-600',
      glow: 'bg-amber-500/10 text-amber-700 dark:text-amber-300',
    },
    rose: {
      bg: 'from-rose-500/10 via-rose-500/5 to-transparent dark:from-rose-950/40',
      text: 'text-rose-600 dark:text-rose-400',
      border: 'hover:border-rose-400 dark:hover:border-rose-600',
      glow: 'bg-rose-500/10 text-rose-700 dark:text-rose-300',
    },
    teal: {
      bg: 'from-teal-500/10 via-teal-500/5 to-transparent dark:from-teal-950/40',
      text: 'text-teal-600 dark:text-teal-400',
      border: 'hover:border-teal-400 dark:hover:border-teal-600',
      glow: 'bg-teal-500/10 text-teal-700 dark:text-teal-300',
    },
  };

  const style = colorMap[color];

  return (
    <Card
      onClick={onClick}
      className={`relative overflow-hidden p-4 bg-gradient-to-br ${style.bg} border-zinc-200/90 dark:border-zinc-800 ${
        onClick
          ? `cursor-pointer transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md ${style.border}`
          : ''
      } print:border-zinc-300 print:shadow-none`}
    >
      <div className="flex items-start justify-between">
        <span className="text-xs font-black uppercase tracking-wider text-zinc-900 dark:text-slate-100">
          {label}
        </span>
        {icon && (
          <span className={`flex h-7 w-7 items-center justify-center rounded-xl text-sm ${style.glow}`}>
            {icon}
          </span>
        )}
      </div>
      <p className={`mt-2 text-2xl sm:text-3xl font-black tracking-tight ${style.text}`}>
        {value}
      </p>
      <div className="mt-1 flex items-center justify-between">
        {sub && (
          <span className="text-[11px] font-bold text-zinc-700 dark:text-slate-300">
            {sub}
          </span>
        )}
        {trend && (
          <span className="text-[10px] font-extrabold text-emerald-600 dark:text-emerald-400">
            {trend}
          </span>
        )}
      </div>
    </Card>
  );
}
