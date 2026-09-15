import { redirect } from 'next/navigation';
import { requireSession } from '@/lib/session';
import { ResultsClient } from './results-client';

export default async function ResultsPage() {
  const session = await requireSession();
  if (session.user.roleCode !== 'STUDENT') {
    redirect('/dashboard');
  }
  return <ResultsClient />;
}
