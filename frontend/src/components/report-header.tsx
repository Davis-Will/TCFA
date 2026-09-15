'use client';

import React from 'react';
import {
  formatTermName,
  formatSessionName,
  toTitleCase,
} from '@/lib/formatters';

export interface ReportSchoolInfo {
  name: string;
  code?: string;
  logoUrl?: string | null;
  address?: string | null;
  motto?: string | null;
  section?: string | null;
  phone?: string | null;
  email?: string | null;
}

export interface ReportHeaderProps {
  school: ReportSchoolInfo;
  reportTitle?: string;
  sessionName?: string | null;
  termName?: string | null;
  className?: string | null;
  armName?: string | null;
  subTitleExtra?: React.ReactNode;
  showWatermark?: boolean;
}

/**
 * ReportWatermark: Renders an ultra-subtle, elegant school logo watermark
 * centered in the background of printable report sheets and result cards.
 */
export function ReportWatermark({ logoUrl, schoolName }: { logoUrl?: string | null; schoolName: string }) {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none select-none absolute inset-0 flex items-center justify-center z-0 overflow-hidden print:fixed print:inset-0 print:flex print:items-center print:justify-center print:z-0 print:opacity-100"
    >
      {logoUrl ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={logoUrl}
          alt={`${schoolName} Watermark`}
          className="w-72 h-72 sm:w-96 sm:h-96 md:w-[480px] md:h-[480px] object-contain opacity-[0.045] dark:opacity-[0.03] grayscale print:opacity-[0.08] transition-opacity"
        />
      ) : (
        <div className="flex flex-col items-center justify-center opacity-[0.035] dark:opacity-[0.025] print:opacity-[0.06]">
          <svg className="w-72 h-72 sm:w-96 sm:h-96 text-zinc-900 dark:text-white" fill="currentColor" viewBox="0 0 24 24">
            <path d="M12 2L2 7l10 5 10-5-10-5zM2 17l10 5 10-5M2 12l10 5 10-5" />
          </svg>
        </div>
      )}
    </div>
  );
}

/**
 * ReportHeader: Standardized official header format:
 * 1. SCHOOL NAME (UPPERCASE)
 * 2. Motto (*Italic* & Capitalized / Title Case)
 * 3. Section Name (UPPERCASE)
 * 4. Address (Title Case)
 * 5. Phone / Head of Section contact & Email Address
 * 6. RESULT TITLE (UPPERCASE)
 * 7. Session & Term line
 * Along with the school logo displayed on the side.
 */
export function ReportHeader({
  school,
  reportTitle = 'END OF TERM REPORT SHEET',
  sessionName,
  termName,
  className,
  armName,
  subTitleExtra,
}: ReportHeaderProps) {
  const formattedSession = sessionName ? formatSessionName(sessionName) : null;
  const formattedTerm = termName ? formatTermName(termName) : null;

  // Format Phone Line (e.g. if already contains "Head of Section:", keep, else prefix nicely)
  const phoneText = school.phone?.trim()
    ? school.phone.toLowerCase().startsWith('head of section') ||
      school.phone.toLowerCase().startsWith('phone') ||
      school.phone.toLowerCase().startsWith('tel')
      ? school.phone
      : `Head of Section / Tel: ${school.phone}`
    : null;

  const emailText = school.email?.trim() ? `Email: ${school.email.trim()}` : null;

  return (
    <div className="relative z-10 report-section border-b-2 border-zinc-900 pb-4 dark:border-slate-100">
      <div className="flex items-center justify-between gap-4 sm:gap-6">
        {/* Left Side Logo */}
        <div className="flex-shrink-0">
          {school.logoUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={school.logoUrl}
              alt={`${school.name} Logo`}
              className="h-24 w-24 sm:h-28 sm:w-28 md:h-32 md:w-32 rounded-2xl object-contain border border-zinc-200/90 dark:border-zinc-700 bg-white p-2 shadow-sm print:border-none"
            />
          ) : (
            <div className="flex h-24 w-24 sm:h-28 sm:w-28 md:h-32 md:w-32 items-center justify-center rounded-2xl border border-zinc-200/90 dark:border-zinc-700 bg-zinc-100 dark:bg-zinc-800 text-indigo-700 dark:text-indigo-400 font-black text-2xl sm:text-3xl shadow-sm print:border-none">
              {school.name.slice(0, 2).toUpperCase()}
            </div>
          )}
        </div>

        {/* Center Header Details */}
        <div className="flex-1 text-center space-y-1">
          {/* 1. School Name (UPPERCASE) */}
          <h2 className="text-xl sm:text-2xl md:text-3xl font-black text-zinc-900 uppercase tracking-tight dark:text-slate-100 leading-tight">
            {school.name}
          </h2>

          {/* 2. Motto (*Italic* and Capitalized / Title Case) */}
          {school.motto && (
            <p className="text-xs sm:text-sm font-semibold italic text-zinc-700 dark:text-zinc-300">
              {toTitleCase(school.motto)}
            </p>
          )}

          {/* 3. Section Name (UPPERCASE) */}
          {school.section && (
            <p className="text-xs sm:text-sm font-black text-zinc-800 dark:text-zinc-200 uppercase tracking-wider">
              {school.section.toUpperCase()}
            </p>
          )}

          {/* 4. Address (Title Case) */}
          {school.address && (
            <p className="text-xs sm:text-sm font-medium text-zinc-600 dark:text-slate-400">
              {toTitleCase(school.address)}
            </p>
          )}

          {/* 5. Phone / Head of Section contact & Email Address */}
          {(phoneText || emailText) && (
            <p className="text-xs sm:text-sm font-semibold text-zinc-700 dark:text-slate-300">
              {phoneText}
              {phoneText && emailText && ' • '}
              {emailText}
            </p>
          )}
        </div>

        {/* Right Side Balance Placeholder for Perfect Centering */}
        <div className="hidden sm:block flex-shrink-0 opacity-0 pointer-events-none w-24 sm:w-28 md:w-32">
          <div className="h-24 w-24 sm:h-28 sm:w-28 md:h-32 md:w-32" />
        </div>
      </div>

      {/* Distinct Ruled Line Under School Information */}
      <hr className="my-3.5 border-t-2 border-zinc-800 dark:border-zinc-300 print:border-zinc-900" />

      {/* Assessment Sheet Information Block */}
      <div className="text-center space-y-1">
        {/* 6. Result Title (UPPERCASE) */}
        <h3 className="text-base sm:text-lg md:text-xl font-black text-indigo-900 uppercase tracking-wider dark:text-indigo-300">
          {reportTitle.toUpperCase()}
        </h3>

        {/* 7. Session & Term line */}
        <p className="text-xs sm:text-sm font-bold text-zinc-800 dark:text-slate-200 pt-0.5">
          {formattedSession && (
            <>
              Session: <strong>{formattedSession}</strong>
            </>
          )}
          {formattedSession && formattedTerm && ' • '}
          {formattedTerm && (
            <>
              Term: <strong>{formattedTerm}</strong>
            </>
          )}
          {className && (
            <>
              {' • '}
              Class: <strong>{className}</strong>
              {armName && <strong> ({toTitleCase(armName)})</strong>}
            </>
          )}
        </p>

        {/* Optional extra metadata */}
        {subTitleExtra && (
          <div className="pt-1 text-[11px] font-semibold text-zinc-600 dark:text-slate-400">
            {subTitleExtra}
          </div>
        )}
      </div>
    </div>
  );
}
