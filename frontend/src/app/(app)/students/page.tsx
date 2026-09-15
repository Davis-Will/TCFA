import { redirect } from 'next/navigation';
import { requireSession } from '@/lib/session';
import { StudentsClient } from './students-client';

const ALLOWED = ['SUPER_ADMIN', 'SCHOOL_ADMIN', 'TEACHER'];

export default async function StudentsPage() {
  const session = await requireSession();
  if (!ALLOWED.includes(session.user.roleCode)) {
    redirect('/dashboard');
  }
  return <StudentsClient roleCode={session.user.roleCode} />;
}
