import { redirect } from 'next/navigation';
import { requireSession } from '@/lib/session';
import { TopicsToImproveClient } from './topics-to-improve-client';

export default async function TopicsToImprovePage() {
  const session = await requireSession();
  if (session.user.roleCode !== 'STUDENT') {
    redirect('/dashboard');
  }
  return <TopicsToImproveClient studentId={session.user.id} />;
}
