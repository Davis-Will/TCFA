import { redirect } from 'next/navigation';
import { requireSession } from '@/lib/session';
import { ExamHistoryClient } from './exam-history-client';

export default async function ExamHistoryPage() {
  const session = await requireSession();
  if (session.user.roleCode !== 'STUDENT') {
    redirect('/dashboard');
  }
  return <ExamHistoryClient />;
}
