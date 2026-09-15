import { redirect } from 'next/navigation';
import { requireSession } from '@/lib/session';
import { QuestionsClient } from './questions-client';

const ALLOWED = ['SUPER_ADMIN', 'SCHOOL_ADMIN', 'TEACHER'];

export default async function QuestionsPage() {
  const session = await requireSession();
  if (!ALLOWED.includes(session.user.roleCode)) {
    redirect('/dashboard');
  }
  return <QuestionsClient roleCode={session.user.roleCode} />;
}
