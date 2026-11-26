import { redirect } from 'next/navigation';
import { requireSession } from '@/lib/session';
import { ExamsClient } from './exams-client';

const ALLOWED = [
  'SUPER_ADMIN',
  'SCHOOL_ADMIN',
  'TEACHER',
  'FORM_TEACHER',
];

export default async function ExamsPage() {
  const session = await requireSession();
  if (!ALLOWED.includes(session.user.roleCode)) {
    redirect('/dashboard');
  }
  return <ExamsClient roleCode={session.user.roleCode} />;
}
