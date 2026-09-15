import { redirect } from 'next/navigation';
import { requireSession } from '@/lib/session';
import { PerformanceClient } from './performance-client';

export default async function PerformancePage() {
  const session = await requireSession();
  if (session.user.roleCode !== 'STUDENT') {
    redirect('/dashboard');
  }
  return <PerformanceClient studentId={session.user.id} />;
}
