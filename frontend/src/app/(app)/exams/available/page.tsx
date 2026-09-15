import { redirect } from 'next/navigation';
import { requireSession } from '@/lib/session';
import { AvailableExamsClient } from './available-exams-client';

export default async function AvailableExamsPage() {
  const session = await requireSession();
  if (session.user.roleCode !== 'STUDENT') {
    redirect('/dashboard');
  }
  return <AvailableExamsClient />;
}
