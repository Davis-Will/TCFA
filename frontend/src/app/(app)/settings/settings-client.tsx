'use client';

import { Card, PageHeader, RoleBadge } from '@/components/ui';
import { useTheme } from '@/components/theme-provider';
import type { AuthUser } from '@/lib/auth-client';

export function SettingsClient({ user }: { user: AuthUser }) {
  const { theme, setTheme } = useTheme();

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <PageHeader
        title="Settings"
        description="Your account and platform preferences."
      />

      {/* Theme & Visual Appearance */}
      <Card title="Theme & Appearance" description="Choose your preferred visual theme. Your choice is saved automatically.">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <button
            type="button"
            onClick={() => setTheme('dark')}
            className={`flex items-start gap-3 rounded-2xl border p-4 text-left transition-all ${
              theme === 'dark'
                ? 'border-indigo-500 bg-indigo-500/10 dark:bg-indigo-950/40 ring-2 ring-indigo-500 shadow-sm'
                : 'border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/60 hover:border-zinc-300 dark:hover:border-zinc-700'
            }`}
          >
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-zinc-900 text-lg text-white shadow-xs">
              🌙
            </span>
            <div>
              <div className="flex items-center gap-2">
                <span className="text-sm font-extrabold text-zinc-900 dark:text-white">Dark Mode</span>
                {theme === 'dark' && (
                  <span className="rounded-full bg-indigo-600 px-2 py-0.5 text-[10px] font-bold text-white">
                    Active (Default)
                  </span>
                )}
              </div>
              <p className="mt-1 text-xs text-zinc-500 dark:text-slate-400">
                Deep navy & near-black surfaces with TCFA blue accents and high contrast typography.
              </p>
            </div>
          </button>

          <button
            type="button"
            onClick={() => setTheme('light')}
            className={`flex items-start gap-3 rounded-2xl border p-4 text-left transition-all ${
              theme === 'light'
                ? 'border-indigo-500 bg-indigo-500/10 dark:bg-indigo-950/40 ring-2 ring-indigo-500 shadow-sm'
                : 'border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/60 hover:border-zinc-300 dark:hover:border-zinc-700'
            }`}
          >
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-100 text-lg text-amber-900 shadow-xs">
              ☀️
            </span>
            <div>
              <div className="flex items-center gap-2">
                <span className="text-sm font-extrabold text-zinc-900 dark:text-white">Light Mode</span>
                {theme === 'light' && (
                  <span className="rounded-full bg-indigo-600 px-2 py-0.5 text-[10px] font-bold text-white">
                    Active
                  </span>
                )}
              </div>
              <p className="mt-1 text-xs text-zinc-500 dark:text-slate-400">
                Warm milk off-white & crisp white surfaces with TCFA blue interactive styling.
              </p>
            </div>
          </button>
        </div>
      </Card>

      <Card title="Account">
        <dl className="grid gap-4 sm:grid-cols-2">
          <div>
            <dt className="text-xs font-bold uppercase tracking-wide text-zinc-600 dark:text-slate-400">
              Name
            </dt>
            <dd className="mt-1 text-sm font-bold text-zinc-950 dark:text-slate-100">
              {user.firstName} {user.lastName}
            </dd>
          </div>
          <div>
            <dt className="text-xs font-bold uppercase tracking-wide text-zinc-600 dark:text-slate-400">
              Role
            </dt>
            <dd className="mt-1">
              <RoleBadge role={user.roleCode} />
            </dd>
          </div>
          <div>
            <dt className="text-xs font-bold uppercase tracking-wide text-zinc-600 dark:text-slate-400">
              Email
            </dt>
            <dd className="mt-1 text-sm font-bold text-zinc-950 dark:text-slate-100">
              {user.email}
            </dd>
          </div>
          <div>
            <dt className="text-xs font-bold uppercase tracking-wide text-zinc-600 dark:text-slate-400">
              School ID
            </dt>
            <dd className="mt-1 text-sm font-bold text-zinc-950 dark:text-slate-100">
              {user.schoolId ?? '—'}
            </dd>
          </div>
        </dl>
      </Card>

      <Card title="Exam behaviour">
        <ul className="space-y-2 text-sm font-medium leading-relaxed text-zinc-800 dark:text-slate-200">
          <li>• One question is shown at a time, with a strict per-question timer.</li>
          <li>• You cannot go back or change an answer once it is submitted.</li>
          <li>• A question that times out is marked incorrect and counts as zero.</li>
        </ul>
      </Card>

      <Card title="Privacy">
        <p className="text-sm font-medium leading-relaxed text-zinc-800 dark:text-slate-200">
          AI-generated insights are produced only after an exam is completed.
          They summarise your accuracy, speed, and weak topics — they never run
          during an exam.
        </p>
      </Card>
    </div>
  );
}
