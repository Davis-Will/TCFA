import { redirect } from 'next/navigation';
import { requireSession } from '@/lib/session';
import { AnalyticsClient } from './analytics-client';

const ALLOWED = ['SUPER_ADMIN', 'SCHOOL_ADMIN', 'TEACHER'];

export default async function AnalyticsPage() {
  const session = await requireSession();
  if (!ALLOWED.includes(session.user.roleCode)) {
    redirect('/dashboard');
  }
  return <AnalyticsClient roleCode={session.user.roleCode} />;
}
