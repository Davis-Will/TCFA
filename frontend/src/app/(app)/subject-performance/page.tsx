import { redirect } from 'next/navigation';
import { requireSession } from '@/lib/session';
import { SubjectPerformanceClient } from './subject-performance-client';

export default async function SubjectPerformancePage() {
  const session = await requireSession();
  if (session.user.roleCode !== 'STUDENT') {
    redirect('/dashboard');
  }
  return <SubjectPerformanceClient studentId={session.user.id} />;
}
