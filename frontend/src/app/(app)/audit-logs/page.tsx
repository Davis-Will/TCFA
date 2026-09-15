import { redirect } from 'next/navigation';
import { requireSession } from '@/lib/session';
import { AuditLogsClient } from './audit-logs-client';

const ALLOWED = ['SUPER_ADMIN', 'SCHOOL_ADMIN'];

export default async function AuditLogsPage() {
  const session = await requireSession();
  if (!ALLOWED.includes(session.user.roleCode)) {
    redirect('/dashboard');
  }
  return <AuditLogsClient />;
}
