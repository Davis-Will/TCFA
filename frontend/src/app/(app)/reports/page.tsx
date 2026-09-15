import { redirect } from 'next/navigation';
import { requireSession } from '@/lib/session';
import { ReportsClient } from './reports-client';

const ALLOWED = ['SUPER_ADMIN', 'SCHOOL_ADMIN', 'TEACHER'];

export default async function ReportsPage() {
  const session = await requireSession();
  if (!ALLOWED.includes(session.user.roleCode)) {
    redirect('/dashboard');
  }
  return <ReportsClient roleCode={session.user.roleCode} />;
}
