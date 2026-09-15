import { redirect } from 'next/navigation';
import { requireSession } from '@/lib/session';
import { UpcomingExamsClient } from './upcoming-exams-client';

export default async function UpcomingExamsPage() {
  const session = await requireSession();
  if (session.user.roleCode !== 'STUDENT') {
    redirect('/dashboard');
  }
  return <UpcomingExamsClient />;
}
