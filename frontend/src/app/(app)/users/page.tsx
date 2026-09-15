import { redirect } from 'next/navigation';
import { requireSession } from '@/lib/session';
import { UsersClient } from './users-client';

const ALLOWED = ['SUPER_ADMIN', 'SCHOOL_ADMIN'];

export default async function UsersPage() {
  const session = await requireSession();
  if (!ALLOWED.includes(session.user.roleCode)) {
    redirect('/dashboard');
  }
  return <UsersClient roleCode={session.user.roleCode} />;
}
