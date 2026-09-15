'use client';

import { useTheme } from '@/components/theme-provider';
import { cn } from '@/components/ui';

export function ThemeToggle({
  variant = 'compact',
  className,
}: {
  variant?: 'compact' | 'button' | 'dropdown-item';
  className?: string;
}) {
  const { theme, toggleTheme } = useTheme();
  const isDark = theme === 'dark';

  if (variant === 'dropdown-item') {
    return (
      <button
        type="button"
        onClick={toggleTheme}
        className={cn(
          'flex w-full items-center justify-between rounded-lg px-3 py-2 text-sm text-zinc-700 hover:bg-zinc-100 dark:text-slate-200 dark:hover:bg-slate-700 transition-colors',
          className,
        )}
        aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
      >
        <span className="flex items-center gap-2">
          <span>{isDark ? '🌙' : '☀️'}</span>
          <span>Theme: {isDark ? 'Dark Mode' : 'Light Mode'}</span>
        </span>
        <span className="text-xs font-semibold text-zinc-400 dark:text-slate-400">
          {isDark ? 'Toggle ☀️' : 'Toggle 🌙'}
        </span>
      </button>
    );
  }

  if (variant === 'button') {
    return (
      <button
        type="button"
        onClick={toggleTheme}
        className={cn(
          'inline-flex items-center gap-2 rounded-xl border border-zinc-200 bg-white px-3 py-1.5 text-xs font-bold text-zinc-800 shadow-2xs hover:bg-zinc-50 hover:border-zinc-300 dark:border-zinc-800 dark:bg-zinc-900 dark:text-slate-200 dark:hover:bg-zinc-800 transition-all',
          className,
        )}
        aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
        title={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
      >
        <span>{isDark ? '🌙' : '☀️'}</span>
        <span>{isDark ? 'Dark Mode' : 'Light Mode'}</span>
      </button>
    );
  }

  return (
    <button
      type="button"
      onClick={toggleTheme}
      className={cn(
        'group relative flex h-9 items-center gap-2 rounded-xl border border-zinc-200/80 bg-zinc-100/80 px-2.5 py-1 text-xs font-bold text-zinc-700 transition-all hover:border-indigo-300 hover:bg-zinc-200/60 dark:border-zinc-800 dark:bg-zinc-900 dark:text-slate-200 dark:hover:border-zinc-700 dark:hover:bg-zinc-800 shadow-2xs cursor-pointer',
        className,
      )}
      aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
      title={isDark ? 'Current: Dark Mode (Click to switch to Light Mode)' : 'Current: Light Mode (Click to switch to Dark Mode)'}
    >
      <span className="text-sm transition-transform group-hover:scale-110">
        {isDark ? '🌙' : '☀️'}
      </span>
      <span className="hidden sm:inline-block font-extrabold text-[11px] uppercase tracking-wider">
        {isDark ? 'Dark' : 'Light'}
      </span>
    </button>
  );
}
