import { redirect } from 'next/navigation';
import { requireSession } from '@/lib/session';
import { InsightsClient } from './insights-client';

export default async function InsightsPage() {
  const session = await requireSession();
  if (session.user.roleCode !== 'STUDENT') {
    redirect('/dashboard');
  }
  return <InsightsClient studentId={session.user.id} />;
}
