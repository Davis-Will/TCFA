'use client';

import {
  createContext,
  isValidElement,
  useCallback,
  useContext,
  useEffect,
  useState,
  type ButtonHTMLAttributes,
  type InputHTMLAttributes,
  type ReactNode,
  type SelectHTMLAttributes,
  type TextareaHTMLAttributes,
} from 'react';
import Link from 'next/link';

export function cn(
  ...parts: Array<string | false | null | undefined>
): string {
  return parts.filter(Boolean).join(' ');
}

/* ------------------------------------------------------------------ Button */

type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger';
type ButtonSize = 'sm' | 'md';

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  loading?: boolean;
}

const BUTTON_VARIANTS: Record<ButtonVariant, string> = {
  primary:
    'bg-indigo-600 text-white hover:bg-indigo-700 focus-visible:outline-indigo-600 disabled:bg-indigo-300 dark:bg-indigo-600 dark:hover:bg-indigo-500',
  secondary:
    'bg-white text-zinc-900 font-bold border border-zinc-300 hover:bg-zinc-50 focus-visible:outline-zinc-400 disabled:text-zinc-400 dark:bg-zinc-800 dark:text-slate-100 dark:border-zinc-700 dark:hover:bg-zinc-700',
  ghost:
    'bg-transparent text-zinc-800 font-semibold hover:bg-zinc-100 hover:text-zinc-950 focus-visible:outline-zinc-400 dark:text-slate-200 dark:hover:bg-zinc-800 dark:hover:text-white',
  danger:
    'bg-red-600 text-white hover:bg-red-700 focus-visible:outline-red-600 disabled:bg-red-300',
};

const BUTTON_SIZES: Record<ButtonSize, string> = {
  sm: 'px-2.5 py-1.5 text-xs rounded-lg',
  md: 'px-3.5 py-2 text-sm rounded-lg',
};

export function Button({
  variant = 'primary',
  size = 'md',
  loading = false,
  disabled,
  className,
  children,
  ...rest
}: ButtonProps) {
  return (
    <button
      {...rest}
      disabled={disabled || loading}
      className={cn(
        'inline-flex items-center justify-center gap-1.5 font-medium transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 disabled:cursor-not-allowed',
        BUTTON_VARIANTS[variant],
        BUTTON_SIZES[size],
        className,
      )}
    >
      {loading && <Spinner className="h-3.5 w-3.5" />}
      {children}
    </button>
  );
}

/* ------------------------------------------------------------------- Input */

interface FieldShellProps {
  label?: string;
  hint?: string;
  error?: string;
  children: ReactNode;
}

function FieldShell({ label, hint, error, children }: FieldShellProps) {
  return (
    <label className="block">
      {label && (
        <span className="mb-1 block text-sm font-bold text-zinc-900 dark:text-slate-100">
          {label}
        </span>
      )}
      {children}
      {error ? (
        <span className="mt-1 block text-xs font-semibold text-red-600">{error}</span>
      ) : hint ? (
        <span className="mt-1 block text-xs font-medium text-zinc-700 dark:text-slate-300">{hint}</span>
      ) : null}
    </label>
  );
}

const FIELD_CLASSES =
  'w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm font-semibold text-zinc-900 placeholder:text-zinc-500 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-100 disabled:bg-zinc-50 disabled:text-zinc-500 dark:bg-zinc-800 dark:text-slate-100 dark:border-zinc-700 dark:placeholder:text-zinc-400';

interface InputProps extends InputHTMLAttributes<HTMLInputElement> {
  label?: string;
  hint?: string;
  error?: string;
  showPasswordToggle?: boolean;
}

export function Input({
  label,
  hint,
  error,
  className,
  type,
  showPasswordToggle = true,
  ...rest
}: InputProps) {
  const [showPassword, setShowPassword] = useState(false);
  const isPassword = type === 'password';

  if (isPassword && showPasswordToggle) {
    return (
      <FieldShell label={label} hint={hint} error={error}>
        <div className="relative">
          <input
            {...rest}
            type={showPassword ? 'text' : 'password'}
            className={cn(FIELD_CLASSES, 'pr-10', error && 'border-red-400', className)}
          />
          <button
            type="button"
            onClick={() => setShowPassword((prev) => !prev)}
            tabIndex={-1}
            aria-label={showPassword ? 'Hide password' : 'Show password'}
            className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-zinc-400 hover:text-zinc-700 dark:text-zinc-500 dark:hover:text-zinc-200 focus:outline-none transition-colors rounded"
          >
            {showPassword ? (
              <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M13.875 18.825A10.05 10.05 0 0112 19c-4.478 0-8.268-2.943-9.543-7a9.97 9.97 0 011.563-3.029m5.858.908a3 3 0 114.243 4.243M9.878 9.878l4.242 4.242M9.88 9.88l-3.29-3.29m7.532 7.532l3.29 3.29M3 3l18 18" />
              </svg>
            ) : (
              <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
                <path strokeLinecap="round" strokeLinejoin="round" d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" />
              </svg>
            )}
          </button>
        </div>
      </FieldShell>
    );
  }

  return (
    <FieldShell label={label} hint={hint} error={error}>
      <input
        {...rest}
        type={type}
        className={cn(FIELD_CLASSES, error && 'border-red-400', className)}
      />
    </FieldShell>
  );
}

interface TextareaProps extends TextareaHTMLAttributes<HTMLTextAreaElement> {
  label?: string;
  hint?: string;
  error?: string;
}

export function Textarea({
  label,
  hint,
  error,
  className,
  ...rest
}: TextareaProps) {
  return (
    <FieldShell label={label} hint={hint} error={error}>
      <textarea
        {...rest}
        className={cn(FIELD_CLASSES, 'min-h-24 resize-y', error && 'border-red-400', className)}
      />
    </FieldShell>
  );
}

interface SelectProps extends SelectHTMLAttributes<HTMLSelectElement> {
  label?: string;
  hint?: string;
  error?: string;
  children: ReactNode;
}

export function Select({
  label,
  hint,
  error,
  className,
  children,
  ...rest
}: SelectProps) {
  return (
    <FieldShell label={label} hint={hint} error={error}>
      <select
        {...rest}
        className={cn(FIELD_CLASSES, 'cursor-pointer', error && 'border-red-400', className)}
      >
        {children}
      </select>
    </FieldShell>
  );
}

/* ------------------------------------------------------------------- Card */

interface CardProps {
  title?: string;
  description?: string;
  actions?: ReactNode;
  className?: string;
  onClick?: React.MouseEventHandler<HTMLDivElement>;
  children: ReactNode;
}

export function Card({ title, description, actions, className, onClick, children }: CardProps) {
  return (
    <div
      onClick={onClick}
      className={cn(
        'rounded-2xl border border-zinc-200 bg-white shadow-sm dark:border-zinc-800 dark:bg-zinc-900',
        className,
      )}
    >
      {(title || actions) && (
        <div className="flex items-center justify-between gap-3 border-b border-zinc-100 px-5 py-4 dark:border-zinc-800">
          <div>
            {title && (
              <h2 className="text-sm font-extrabold text-zinc-950 dark:text-slate-100">{title}</h2>
            )}
            {description && (
              <p className="mt-0.5 text-xs font-semibold text-zinc-800 dark:text-slate-300">{description}</p>
            )}
          </div>
          {actions && <div className="flex items-center gap-2">{actions}</div>}
        </div>
      )}
      <div className="p-5">{children}</div>
    </div>
  );
}

/* ------------------------------------------------------------------ Badge */

const BADGE_COLORS: Record<string, string> = {
  green: 'bg-emerald-50 text-emerald-800 ring-emerald-600/30 dark:bg-emerald-950/80 dark:text-emerald-200 dark:ring-emerald-800',
  amber: 'bg-amber-50 text-amber-800 ring-amber-600/30 dark:bg-amber-950/80 dark:text-amber-200 dark:ring-amber-800',
  red: 'bg-red-50 text-red-800 ring-red-600/30 dark:bg-red-950/80 dark:text-red-200 dark:ring-red-800',
  blue: 'bg-sky-50 text-sky-800 ring-sky-600/30 dark:bg-sky-950/80 dark:text-sky-200 dark:ring-sky-800',
  gray: 'bg-zinc-100 text-zinc-700 ring-zinc-500/30 dark:bg-zinc-800 dark:text-slate-200 dark:ring-zinc-700',
  indigo: 'bg-indigo-50 text-indigo-800 ring-indigo-600/30 dark:bg-indigo-950/80 dark:text-indigo-200 dark:ring-indigo-800',
  purple: 'bg-violet-50 text-violet-800 ring-violet-600/30 dark:bg-violet-950/80 dark:text-violet-200 dark:ring-violet-800',
  success: 'bg-emerald-50 text-emerald-800 ring-emerald-600/30 dark:bg-emerald-950/80 dark:text-emerald-200 dark:ring-emerald-800',
  warning: 'bg-amber-50 text-amber-800 ring-amber-600/30 dark:bg-amber-950/80 dark:text-amber-200 dark:ring-amber-800',
  danger: 'bg-red-50 text-red-800 ring-red-600/30 dark:bg-red-950/80 dark:text-red-200 dark:ring-red-800',
  primary: 'bg-blue-50 text-blue-800 ring-blue-600/30 dark:bg-blue-950/80 dark:text-blue-200 dark:ring-blue-800',
  accent: 'bg-teal-50 text-teal-800 ring-teal-600/30 dark:bg-teal-950/80 dark:text-teal-200 dark:ring-teal-800',
};

export function Badge({
  color = 'gray',
  children,
  className,
}: {
  color?: keyof typeof BADGE_COLORS | string;
  children: ReactNode;
  className?: string;
}) {
  const palette =
    BADGE_COLORS[color as keyof typeof BADGE_COLORS] ?? BADGE_COLORS.gray;
  return (
    <span
      className={cn(
        'inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium ring-1 ring-inset',
        palette,
        className,
      )}
    >
      {children}
    </span>
  );
}

/* --------------------------------------------------------------- PageHeader */

export function PageHeader({
  title,
  description,
  actions,
}: {
  title: string;
  description?: string;
  actions?: ReactNode;
}) {
  return (
    <div className="mb-6 flex flex-wrap items-start justify-between gap-3">
      <div>
        <h1 className="text-2xl font-black tracking-tight text-zinc-950 dark:text-slate-100">
          {title}
        </h1>
        {description && (
          <p className="mt-1 text-sm font-semibold text-zinc-800 dark:text-slate-200">{description}</p>
        )}
      </div>
      {actions && <div className="flex items-center gap-2">{actions}</div>}
    </div>
  );
}

/* ------------------------------------------------------------- EmptyState */

export function EmptyState({
  title,
  description,
  action,
}: {
  title: string;
  description?: string;
  action?: ReactNode;
}) {
  return (
    <div className="rounded-2xl border border-dashed border-zinc-300 bg-white p-10 text-center dark:border-zinc-700 dark:bg-zinc-900">
      <p className="text-sm font-extrabold text-zinc-900 dark:text-slate-100">{title}</p>
      {description && (
        <p className="mt-1 text-xs font-semibold text-zinc-700 dark:text-slate-300">{description}</p>
      )}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

/* ---------------------------------------------------------------- Spinner */

export function Spinner({ className }: { className?: string }) {
  return (
    <svg
      className={cn('h-4 w-4 animate-spin text-current', className)}
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
    >
      <circle
        className="opacity-25"
        cx="12"
        cy="12"
        r="10"
        stroke="currentColor"
        strokeWidth="4"
      />
      <path
        className="opacity-75"
        fill="currentColor"
        d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z"
      />
    </svg>
  );
}

export function LoadingRow({ label = 'Loading…' }: { label?: string }) {
  return (
    <div className="flex items-center justify-center gap-2 py-10 text-sm text-zinc-500">
      <Spinner />
      {label}
    </div>
  );
}

/* ------------------------------------------------------------ ErrorBanner */

export function ErrorBanner({ message }: { message: string }) {
  return (
    <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
      {message}
    </div>
  );
}

/* ------------------------------------------------------------------ Modal */

interface ModalProps {
  open: boolean;
  title: string;
  onClose: () => void;
  children: ReactNode;
  footer?: ReactNode;
  size?: 'sm' | 'md' | 'lg' | 'xl' | '2xl' | '3xl' | '4xl' | '5xl' | '6xl' | '7xl' | 'full';
  className?: string;
}

const MODAL_SIZES: Record<string, string> = {
  sm: 'max-w-sm',
  md: 'max-w-md',
  lg: 'max-w-lg',
  xl: 'max-w-xl',
  '2xl': 'max-w-2xl',
  '3xl': 'max-w-3xl',
  '4xl': 'max-w-4xl',
  '5xl': 'max-w-5xl',
  '6xl': 'max-w-6xl',
  '7xl': 'max-w-7xl',
  full: 'max-w-[95vw]',
};

export function Modal({
  open,
  title,
  onClose,
  children,
  footer,
  size = 'lg',
  className,
}: ModalProps) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  const widthClass = MODAL_SIZES[size] ?? 'max-w-lg';

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-zinc-950/60 backdrop-blur-xs p-4 sm:p-8"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className={cn(
          'w-full rounded-2xl bg-white shadow-2xl transition-all dark:bg-zinc-900 dark:border dark:border-zinc-800',
          widthClass,
          className,
        )}
      >
        <div className="flex items-center justify-between border-b border-zinc-100 px-6 py-4 dark:border-zinc-800">
          <h2 className="text-base font-extrabold text-zinc-950 dark:text-slate-100">{title}</h2>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 text-zinc-400 transition-colors hover:bg-zinc-100 hover:text-zinc-700 dark:hover:bg-zinc-800 dark:hover:text-slate-200"
            aria-label="Close"
          >
            <svg className="h-5 w-5" viewBox="0 0 20 20" fill="currentColor">
              <path d="M6.28 5.22a.75.75 0 00-1.06 1.06L8.94 10l-3.72 3.72a.75.75 0 101.06 1.06L10 11.06l3.72 3.72a.75.75 0 101.06-1.06L11.06 10l3.72-3.72a.75.75 0 00-1.06-1.06L10 8.94 6.28 5.22z" />
            </svg>
          </button>
        </div>
        <div className="px-6 py-5 text-zinc-900 dark:text-slate-100">{children}</div>
        {footer && (
          <div className="flex items-center justify-end gap-2 border-t border-zinc-100 px-6 py-4 dark:border-zinc-800">
            {footer}
          </div>
        )}
      </div>
    </div>
  );
}

/* ------------------------------------------------------------- Pagination */

export function Pagination({
  page,
  totalPages,
  total,
  onPage,
}: {
  page: number;
  totalPages: number;
  total?: number;
  onPage: (page: number) => void;
}) {
  return (
    <div className="mt-4 flex items-center justify-between text-sm font-semibold text-zinc-700 dark:text-slate-300">
      <span>
        {total !== undefined ? `${total} record${total === 1 ? '' : 's'}` : ' '}
      </span>
      <div className="flex items-center gap-1">
        <Button
          variant="secondary"
          size="sm"
          disabled={page <= 1}
          onClick={() => onPage(page - 1)}
        >
          Previous
        </Button>
        <span className="px-2 font-bold text-zinc-900 dark:text-slate-100">
          Page {page} of {Math.max(totalPages, 1)}
        </span>
        <Button
          variant="secondary"
          size="sm"
          disabled={page >= totalPages}
          onClick={() => onPage(page + 1)}
        >
          Next
        </Button>
      </div>
    </div>
  );
}

/* ---------------------------------------------------------------- Skeleton */

export function Skeleton({ className }: { className?: string }) {
  return (
    <div
      className={cn(
        'animate-pulse rounded-lg bg-zinc-200 dark:bg-slate-700',
        className,
      )}
    />
  );
}

export function SkeletonCard() {
  return (
    <div className="flex h-full flex-col justify-between rounded-2xl border border-zinc-200/80 bg-white p-5 shadow-xs dark:border-zinc-800 dark:bg-zinc-900">
      <div>
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <Skeleton className="h-10 w-10 rounded-xl" />
            <Skeleton className="h-4 w-20" />
          </div>
          <Skeleton className="h-2 w-2 rounded-full" />
        </div>
        <div className="mt-4 space-y-1.5">
          <Skeleton className="h-9 w-16" />
          <Skeleton className="h-3.5 w-24" />
        </div>
      </div>
      <div className="mt-3">
        <Skeleton className="h-8 w-full rounded-lg" />
      </div>
    </div>
  );
}

export function SkeletonTable({ rows = 5 }: { rows?: number }) {
  return (
    <div className="space-y-3">
      {Array.from({ length: rows }).map((_, i) => (
        <div key={i} className="flex items-center gap-4">
          <Skeleton className="h-3 flex-1" />
          <Skeleton className="h-3 w-24" />
          <Skeleton className="h-3 w-16" />
        </div>
      ))}
    </div>
  );
}

/* ---------------------------------------------------------------- StatCard */

export interface StatCardProps {
  label: string;
  value: string | number;
  hint?: string;
  href?: string;
  tone?: 'primary' | 'success' | 'warning' | 'danger' | 'accent' | 'default';
  icon?:
    | 'schools'
    | 'students'
    | 'teachers'
    | 'exams'
    | 'classes'
    | 'overview'
    | 'reports'
    | 'results'
    | React.ReactNode;
  showTrend?: boolean;
}

const STAT_ICONS: Record<string, React.ReactNode> = {
  schools: (
    <>
      <path d="M3 21h18" />
      <path d="M5 21V7l7-4 7 4v14" />
      <path d="M9 21v-6h6v6" />
      <path d="M9 11h.01M15 11h.01" />
    </>
  ),
  students: (
    <>
      <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" />
      <circle cx="9" cy="7" r="4" />
      <path d="M23 21v-2a4 4 0 0 0-3-3.87" />
      <path d="M16 3.13a4 4 0 0 1 0 7.75" />
    </>
  ),
  teachers: (
    <>
      <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" />
      <circle cx="12" cy="7" r="4" />
    </>
  ),
  exams: (
    <>
      <path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2" />
      <rect x="8" y="2" width="8" height="4" rx="1" />
      <path d="M9 12h6M9 16h6" />
    </>
  ),
  classes: (
    <>
      <path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20" />
      <path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z" />
    </>
  ),
  overview: (
    <>
      <rect x="3" y="3" width="7" height="7" rx="1" />
      <rect x="14" y="3" width="7" height="7" rx="1" />
      <rect x="3" y="14" width="7" height="7" rx="1" />
      <rect x="14" y="14" width="7" height="7" rx="1" />
    </>
  ),
  results: (
    <>
      <path d="M9 11l3 3L22 4" />
      <path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11" />
    </>
  ),
  reports: (
    <>
      <path d="M3 3v18h18" />
      <path d="M18 17V9" />
      <path d="M13 17V5" />
      <path d="M8 17v-3" />
    </>
  ),
};

const STAT_TONE_CONFIG: Record<
  NonNullable<StatCardProps['tone']>,
  {
    iconBg: string;
    dot: string;
    strokeColor: string;
    strokeColorDark: string;
    fillColor: string;
    gradientId: string;
  }
> = {
  primary: {
    iconBg:
      'bg-blue-50 text-blue-600 border border-blue-100/80 dark:bg-blue-950/60 dark:text-blue-400 dark:border-blue-800/40',
    dot: 'bg-blue-500 shadow-xs shadow-blue-500/50',
    strokeColor: '#3b82f6',
    strokeColorDark: '#60a5fa',
    fillColor: '#3b82f6',
    gradientId: 'spark-blue',
  },
  accent: {
    iconBg:
      'bg-sky-50 text-sky-600 border border-sky-100/80 dark:bg-sky-950/60 dark:text-sky-400 dark:border-sky-800/40',
    dot: 'bg-sky-500 shadow-xs shadow-sky-500/50',
    strokeColor: '#0ea5e9',
    strokeColorDark: '#38bdf8',
    fillColor: '#0ea5e9',
    gradientId: 'spark-sky',
  },
  success: {
    iconBg:
      'bg-emerald-50 text-emerald-600 border border-emerald-100/80 dark:bg-emerald-950/60 dark:text-emerald-400 dark:border-emerald-800/40',
    dot: 'bg-emerald-500 shadow-xs shadow-emerald-500/50',
    strokeColor: '#10b981',
    strokeColorDark: '#34d399',
    fillColor: '#10b981',
    gradientId: 'spark-emerald',
  },
  warning: {
    iconBg:
      'bg-amber-50 text-amber-600 border border-amber-100/80 dark:bg-amber-950/60 dark:text-amber-400 dark:border-amber-800/40',
    dot: 'bg-amber-500 shadow-xs shadow-amber-500/50',
    strokeColor: '#f59e0b',
    strokeColorDark: '#fbbf24',
    fillColor: '#f59e0b',
    gradientId: 'spark-amber',
  },
  danger: {
    iconBg:
      'bg-rose-50 text-rose-600 border border-rose-100/80 dark:bg-rose-950/60 dark:text-rose-400 dark:border-rose-800/40',
    dot: 'bg-rose-500 shadow-xs shadow-rose-500/50',
    strokeColor: '#ef4444',
    strokeColorDark: '#f87171',
    fillColor: '#ef4444',
    gradientId: 'spark-rose',
  },
  default: {
    iconBg:
      'bg-zinc-100 text-zinc-600 border border-zinc-200/80 dark:bg-zinc-800 dark:text-zinc-300 dark:border-zinc-700/50',
    dot: 'bg-zinc-400',
    strokeColor: '#71717a',
    strokeColorDark: '#a1a1aa',
    fillColor: '#71717a',
    gradientId: 'spark-zinc',
  },
};

function resolveIcon(icon: StatCardProps['icon'], label: string) {
  if (isValidElement(icon)) return icon;
  const key = (typeof icon === 'string' ? icon : label).toLowerCase();
  if (key.includes('school')) return STAT_ICONS.schools;
  if (key.includes('student') || key.includes('candidate')) return STAT_ICONS.students;
  if (key.includes('teacher') || key.includes('faculty')) return STAT_ICONS.teachers;
  if (key.includes('exam') || key.includes('assessment')) return STAT_ICONS.exams;
  if (key.includes('class')) return STAT_ICONS.classes;
  if (key.includes('result') || key.includes('average') || key.includes('score')) return STAT_ICONS.results;
  if (key.includes('report') || key.includes('speed') || key.includes('time')) return STAT_ICONS.reports;
  if (key.includes('user')) return STAT_ICONS.students;
  return STAT_ICONS.overview;
}

function StatSparkline({
  tone = 'primary',
  toneKey,
}: {
  tone?: NonNullable<StatCardProps['tone']>;
  toneKey?: string;
}) {
  const config = STAT_TONE_CONFIG[tone] ?? STAT_TONE_CONFIG.primary;
  const gradientId = `${config.gradientId}-${toneKey ?? tone}`;

  let linePath = 'M 4 24 C 35 24, 45 18, 75 20 C 105 22, 120 12, 156 8';
  let areaPath = 'M 4 24 C 35 24, 45 18, 75 20 C 105 22, 120 12, 156 8 L 156 32 L 4 32 Z';
  let points = [
    { cx: 4, cy: 24 },
    { cx: 45, cy: 19 },
    { cx: 90, cy: 21 },
    { cx: 125, cy: 13 },
    { cx: 156, cy: 8 },
  ];

  if (tone === 'accent') {
    linePath = 'M 4 26 C 30 26, 50 16, 80 18 C 110 20, 125 10, 156 6';
    areaPath = 'M 4 26 C 30 26, 50 16, 80 18 C 110 20, 125 10, 156 6 L 156 32 L 4 32 Z';
    points = [
      { cx: 4, cy: 26 },
      { cx: 40, cy: 20 },
      { cx: 80, cy: 18 },
      { cx: 120, cy: 11 },
      { cx: 156, cy: 6 },
    ];
  } else if (tone === 'success') {
    linePath = 'M 4 24 C 35 24, 55 20, 85 14 C 115 8, 130 16, 156 10';
    areaPath = 'M 4 24 C 35 24, 55 20, 85 14 C 115 8, 130 16, 156 10 L 156 32 L 4 32 Z';
    points = [
      { cx: 4, cy: 24 },
      { cx: 48, cy: 22 },
      { cx: 85, cy: 14 },
      { cx: 122, cy: 13 },
      { cx: 156, cy: 10 },
    ];
  } else if (tone === 'warning') {
    linePath = 'M 4 26 C 35 14, 60 22, 90 12 C 120 4, 135 16, 156 8';
    areaPath = 'M 4 26 C 35 14, 60 22, 90 12 C 120 4, 135 16, 156 8 L 156 32 L 4 32 Z';
    points = [
      { cx: 4, cy: 26 },
      { cx: 38, cy: 16 },
      { cx: 75, cy: 19 },
      { cx: 110, cy: 8 },
      { cx: 156, cy: 8 },
    ];
  }

  return (
    <div className="mt-3 w-full overflow-hidden">
      <svg
        viewBox="0 0 160 32"
        className="h-8 w-full overflow-visible"
        preserveAspectRatio="none"
        aria-hidden="true"
      >
        <defs>
          <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={config.fillColor} stopOpacity="0.25" />
            <stop offset="100%" stopColor={config.fillColor} stopOpacity="0.0" />
          </linearGradient>
        </defs>
        <path d={areaPath} fill={`url(#${gradientId})`} />
        <path
          d={linePath}
          fill="none"
          stroke={config.strokeColor}
          strokeWidth="2.2"
          strokeLinecap="round"
          strokeLinejoin="round"
          className="dark:hidden"
        />
        <path
          d={linePath}
          fill="none"
          stroke={config.strokeColorDark}
          strokeWidth="2.2"
          strokeLinecap="round"
          strokeLinejoin="round"
          className="hidden dark:inline"
        />
        {points.map((p, idx) => (
          <circle
            key={idx}
            cx={p.cx}
            cy={p.cy}
            r="2.5"
            className="fill-white stroke-2 dark:fill-zinc-900"
            stroke={config.strokeColor}
          />
        ))}
      </svg>
    </div>
  );
}

export function StatCard({
  label,
  value,
  hint,
  href,
  tone = 'primary',
  icon,
  showTrend = true,
}: StatCardProps) {
  const config = STAT_TONE_CONFIG[tone] ?? STAT_TONE_CONFIG.primary;
  const iconElement = resolveIcon(icon, label);

  const cardContent = (
    <div className="group relative flex h-full flex-col justify-between rounded-2xl border border-zinc-200/80 bg-white p-5 shadow-xs transition-all hover:border-zinc-300 hover:shadow-md dark:border-zinc-800 dark:bg-zinc-900/90 dark:hover:border-zinc-700 dark:hover:bg-zinc-900">
      <div>
        {/* Top Header: Icon + Title + (Dot & Optional Chevron) */}
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-3">
            <div
              className={cn(
                'flex h-10 w-10 shrink-0 items-center justify-center rounded-xl transition-transform duration-200 group-hover:scale-105',
                config.iconBg,
              )}
            >
              <svg
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                className="h-5 w-5"
                aria-hidden="true"
              >
                {iconElement}
              </svg>
            </div>
            <p className="text-sm font-extrabold text-zinc-900 dark:text-slate-100">
              {label}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <span className={cn('h-2 w-2 rounded-full', config.dot)} />
            {href && (
              <span
                aria-hidden="true"
                className="text-base font-bold text-zinc-400 transition-all duration-200 group-hover:translate-x-0.5 group-hover:text-zinc-600 dark:text-slate-500 dark:group-hover:text-slate-300"
              >
                ›
              </span>
            )}
          </div>
        </div>

        {/* Metric Value & Supporting Description */}
        <div className="mt-4">
          <p className="text-3xl font-black tracking-tight text-zinc-950 sm:text-4xl dark:text-white">
            {value}
          </p>
          {hint && (
            <p className="mt-1 text-xs font-semibold text-zinc-500 dark:text-slate-400">
              {hint}
            </p>
          )}
        </div>
      </div>

      {/* Sparkline Trend Chart */}
      {showTrend && (
        <StatSparkline tone={tone} toneKey={label.toLowerCase().replace(/\s+/g, '-')} />
      )}
    </div>
  );

  if (href) {
    return (
      <Link
        href={href}
        className="block h-full cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 rounded-2xl"
      >
        {cardContent}
      </Link>
    );
  }

  return cardContent;
}

/* ------------------------------------------------------------- ProgressBar */

interface ProgressBarProps {
  value: number;
  max?: number;
  tone?: 'primary' | 'success' | 'warning' | 'danger';
  className?: string;
}

const PROGRESS_TONES: Record<string, string> = {
  primary: 'bg-primary',
  success: 'bg-success',
  warning: 'bg-warning',
  danger: 'bg-danger',
};

export function ProgressBar({
  value,
  max = 100,
  tone = 'primary',
  className,
}: ProgressBarProps) {
  const pct = Math.min(100, Math.max(0, (value / max) * 100));
  return (
    <div
      className={cn(
        'h-2 w-full overflow-hidden rounded-full bg-zinc-100 dark:bg-slate-700',
        className,
      )}
      role="progressbar"
      aria-valuenow={Math.round(pct)}
      aria-valuemin={0}
      aria-valuemax={100}
    >
      <div
        className={cn('h-full rounded-full transition-all', PROGRESS_TONES[tone])}
        style={{ width: `${pct}%` }}
      />
    </div>
  );
}

/* ----------------------------------------------------------- ConfirmDialog */

interface ConfirmDialogProps {
  open: boolean;
  title: string;
  message: string;
  confirmLabel?: string;
  cancelLabel?: string;
  danger?: boolean;
  loading?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

export function ConfirmDialog({
  open,
  title,
  message,
  confirmLabel = 'Confirm',
  cancelLabel = 'Cancel',
  danger = false,
  loading = false,
  onConfirm,
  onCancel,
}: ConfirmDialogProps) {
  return (
    <Modal
      open={open}
      title={title}
      onClose={onCancel}
      footer={
        <>
          <Button variant="secondary" onClick={onCancel} disabled={loading}>
            {cancelLabel}
          </Button>
          <Button
            variant={danger ? 'danger' : 'primary'}
            onClick={onConfirm}
            loading={loading}
          >
            {confirmLabel}
          </Button>
        </>
      }
    >
      <p className="text-sm text-zinc-700 dark:text-slate-300">{message}</p>
    </Modal>
  );
}

/* ------------------------------------------------------------- UserAvatar */

const AVATAR_SIZES = {
  sm: 'h-7 w-7 text-xs',
  md: 'h-9 w-9 text-sm',
  lg: 'h-12 w-12 text-base',
};

export function UserAvatar({
  name,
  size = 'md',
}: {
  name: string;
  size?: keyof typeof AVATAR_SIZES;
}) {
  const initial = name.trim().charAt(0).toUpperCase() || '?';
  return (
    <span
      aria-hidden="true"
      className={cn(
        'inline-flex shrink-0 items-center justify-center rounded-full bg-primary-soft font-semibold text-primary dark:bg-slate-700 dark:text-sky-300',
        AVATAR_SIZES[size],
      )}
    >
      {initial}
    </span>
  );
}

/* -------------------------------------------------------------- RoleBadge */

const ROLE_BADGE_COLORS: Record<string, string> = {
  SUPER_ADMIN: 'purple',
  SCHOOL_ADMIN: 'primary',
  TEACHER: 'warning',
  STUDENT: 'success',
};

export function RoleBadge({ role }: { role: string }) {
  return (
    <Badge color={ROLE_BADGE_COLORS[role] ?? 'gray'}>
      {role.replace(/_/g, ' ')}
    </Badge>
  );
}

/* ------------------------------------------------------------------- Toast */

type ToastKind = 'success' | 'error' | 'info' | 'warning';

interface ToastItem {
  id: number;
  kind: ToastKind;
  message: string;
}

interface ToastContextValue {
  notify: (message: string, kind?: ToastKind) => void;
}

const ToastContext = createContext<ToastContextValue | null>(null);

const TOAST_STYLES: Record<ToastKind, string> = {
  success: 'border-emerald-200 bg-emerald-50 text-emerald-800',
  error: 'border-red-200 bg-red-50 text-red-800',
  info: 'border-sky-200 bg-sky-50 text-sky-800',
  warning: 'border-amber-200 bg-amber-50 text-amber-800',
};

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const notify = useCallback((message: string, kind: ToastKind = 'success') => {
    const id = Date.now() + Math.random();
    setToasts((prev) => [...prev, { id, kind, message }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4200);
  }, []);

  return (
    <ToastContext.Provider value={{ notify }}>
      {children}
      <div className="pointer-events-none fixed bottom-4 right-4 z-[60] flex w-80 max-w-[calc(100vw-2rem)] flex-col gap-2">
        {toasts.map((toast) => (
          <div
            key={toast.id}
            role="status"
            className={cn(
              'pointer-events-auto rounded-xl border px-4 py-3 text-sm font-medium shadow-lg',
              TOAST_STYLES[toast.kind],
            )}
          >
            {toast.message}
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast(): ToastContextValue {
  const context = useContext(ToastContext);
  if (!context) {
    throw new Error('useToast must be used within a ToastProvider');
  }
  return context;
}

export function ExamTimingPreview({
  durationMinutes,
  questionCount,
  customPerQuestionSeconds,
  isCustomTiming,
}: {
  durationMinutes: number;
  questionCount: number;
  customPerQuestionSeconds?: number;
  isCustomTiming?: boolean;
}) {
  const totalDurationSeconds = durationMinutes * 60;
  const isCustom = Boolean(isCustomTiming) && Boolean(customPerQuestionSeconds && customPerQuestionSeconds > 0);
  
  const calculatedSecondsPerQuestion =
    questionCount > 0
      ? Math.floor(totalDurationSeconds / questionCount)
      : totalDurationSeconds;

  const secondsPerQuestion = isCustom
    ? (customPerQuestionSeconds as number)
    : calculatedSecondsPerQuestion;

  const totalAllocationSeconds = secondsPerQuestion * (questionCount || 1);
  const totalAllocationMinutes = (totalAllocationSeconds / 60).toFixed(2);

  const isTooShort = questionCount > 0 && !isCustom && secondsPerQuestion < 5;
  const hasContradiction =
    isCustom &&
    questionCount > 0 &&
    totalAllocationSeconds > totalDurationSeconds;

  return (
    <div className="space-y-2 rounded-xl border border-indigo-200 bg-indigo-50/70 p-4 text-xs text-indigo-950 dark:border-indigo-900/40 dark:bg-indigo-950/30 dark:text-indigo-100">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-indigo-200/60 pb-2 dark:border-indigo-800/60">
        <span className="font-extrabold uppercase tracking-wider text-indigo-900 dark:text-indigo-200">
          ⏱️ SYSTEM EXAM TIMING &amp; ALLOCATION
        </span>
        <Badge color={isCustom ? 'amber' : isTooShort ? 'red' : 'green'}>
          {isCustom ? '⚡ Advanced Custom Timing' : isTooShort ? '⚠️ Duration Too Short' : '✓ Synchronized System Timing'}
        </Badge>
      </div>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 text-xs">
        <div>
          <span className="block text-zinc-500 dark:text-slate-400">Total Exam Duration:</span>
          <p className="font-bold text-zinc-900 dark:text-slate-100">
            {durationMinutes} mins ({totalDurationSeconds}s)
          </p>
        </div>
        <div>
          <span className="block text-zinc-500 dark:text-slate-400">Attached Questions:</span>
          <p className="font-bold text-zinc-900 dark:text-slate-100">
            {questionCount} questions
          </p>
        </div>
        <div>
          <span className="block text-zinc-500 dark:text-slate-400">Calculated Time / Question:</span>
          <p className="font-bold text-indigo-700 dark:text-indigo-300">
            {questionCount > 0 ? `${secondsPerQuestion} seconds` : 'Auto-calculated on attach'}
          </p>
        </div>
        <div>
          <span className="block text-zinc-500 dark:text-slate-400">Total Allocation:</span>
          <p className="font-bold text-zinc-900 dark:text-slate-100">
            {questionCount > 0 ? `${totalAllocationSeconds}s (${totalAllocationMinutes} mins)` : `${totalDurationSeconds}s`}
          </p>
        </div>
      </div>

      {isTooShort && (
        <div className="mt-2 rounded-lg border border-red-300 bg-red-100/90 p-2.5 text-xs text-red-900 dark:border-red-800 dark:bg-red-950/70 dark:text-red-200">
          <strong>⚠️ Mathematical Fitting Warning:</strong> {durationMinutes} minutes ({totalDurationSeconds}s) is too short for {questionCount} questions ({secondsPerQuestion}s/question). Please increase the exam duration or attach fewer questions.
        </div>
      )}

      {hasContradiction && (
        <div className="mt-2 rounded-lg border border-amber-300 bg-amber-100/90 p-2.5 text-xs text-amber-900 dark:border-amber-800 dark:bg-amber-950/70 dark:text-amber-200">
          <strong>⚠️ Custom Question Timing Contradiction Warning:</strong> Advanced per-question timing ({customPerQuestionSeconds}s × {questionCount} questions = {totalAllocationMinutes} mins) exceeds the configured {durationMinutes}-minute overall exam duration.
        </div>
      )}
    </div>
  );
}
