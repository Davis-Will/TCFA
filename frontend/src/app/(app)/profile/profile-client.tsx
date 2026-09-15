'use client';

import { useEffect, useState } from 'react';
import { Card, PageHeader, RoleBadge, UserAvatar } from '@/components/ui';
import { ReportWatermark } from '@/components/report-header';
import { apiFetch } from '@/lib/api';
import type { AuthUser } from '@/lib/auth-client';

export function ProfileClient({ user }: { user: AuthUser }) {
  const [school, setSchool] = useState<{
    id: string;
    name: string;
    code: string;
    logoUrl: string | null;
    motto?: string | null;
    section?: string | null;
    address?: string | null;
    phone?: string | null;
    email?: string | null;
  } | null>(null);

  useEffect(() => {
    if (!user.schoolId) return;
    apiFetch<{
      id: string;
      name: string;
      code: string;
      logoUrl: string | null;
      motto?: string | null;
      section?: string | null;
      address?: string | null;
      phone?: string | null;
      email?: string | null;
    }>(`schools/${user.schoolId}`)
      .then((s) => setSchool(s))
      .catch(() => setSchool(null));
  }, [user.schoolId]);

  return (
    <div className="relative mx-auto max-w-2xl space-y-6">
      {school && <ReportWatermark logoUrl={school.logoUrl} schoolName={school.name} />}

      <PageHeader
        title="Profile"
        description="Your account and institution information."
      />

      <Card title="Account details">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-4">
            <UserAvatar name={`${user.firstName} ${user.lastName}`} size="lg" />
            <div>
              <p className="text-lg font-extrabold text-zinc-950 dark:text-slate-100">
                {user.firstName} {user.lastName}
              </p>
              <RoleBadge role={user.roleCode} />
            </div>
          </div>
          {school?.logoUrl && (
            <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-xl border border-zinc-200 bg-white p-1.5 shadow-2xs dark:border-zinc-700 dark:bg-zinc-800">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={school.logoUrl} alt={school.name} className="h-full w-full object-contain" />
            </div>
          )}
        </div>
      </Card>

      <Card title="Personal information">
        <dl className="grid gap-4 sm:grid-cols-2">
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
              Username
            </dt>
            <dd className="mt-1 text-sm font-bold text-zinc-950 dark:text-slate-100">
              {user.username}
            </dd>
          </div>
          <div>
            <dt className="text-xs font-bold uppercase tracking-wide text-zinc-600 dark:text-slate-400">
              User ID
            </dt>
            <dd className="mt-1 text-sm font-mono font-semibold text-zinc-950 dark:text-slate-100">
              {user.id}
            </dd>
          </div>
          <div>
            <dt className="text-xs font-bold uppercase tracking-wide text-zinc-600 dark:text-slate-400">
              School / Institution
            </dt>
            <dd className="mt-1 text-sm font-bold text-zinc-950 dark:text-slate-100">
              {school ? `${school.name} (${school.code})` : user.schoolId ? user.schoolId : 'Global Administrator'}
            </dd>
          </div>
        </dl>
      </Card>
    </div>
  );
}
