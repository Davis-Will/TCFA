import { redirect } from 'next/navigation';
import { requireSession } from '@/lib/session';
import { TeachersClient } from './teachers-client';

const ALLOWED = ['SUPER_ADMIN', 'SCHOOL_ADMIN'];

export default async function TeachersPage() {
  const session = await requireSession();
  if (!ALLOWED.includes(session.user.roleCode)) {
    redirect('/dashboard');
  }
  return <TeachersClient roleCode={session.user.roleCode} />;
}
