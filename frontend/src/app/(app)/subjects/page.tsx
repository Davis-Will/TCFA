import { redirect } from 'next/navigation';
import { requireSession } from '@/lib/session';
import { SubjectsClient } from './subjects-client';

const ALLOWED = ['SUPER_ADMIN', 'SCHOOL_ADMIN', 'TEACHER'];

export default async function SubjectsPage() {
  const session = await requireSession();
  if (!ALLOWED.includes(session.user.roleCode)) {
    redirect('/dashboard');
  }
  return <SubjectsClient roleCode={session.user.roleCode} />;
}
