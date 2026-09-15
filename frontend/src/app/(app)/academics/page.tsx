import { redirect } from 'next/navigation';
import { requireSession } from '@/lib/session';
import { AcademicsClient } from './academics-client';

const ALLOWED = ['SUPER_ADMIN', 'SCHOOL_ADMIN'];

export default async function AcademicsPage() {
  const session = await requireSession();
  if (!ALLOWED.includes(session.user.roleCode)) {
    redirect('/dashboard');
  }
  return <AcademicsClient roleCode={session.user.roleCode} />;
}
