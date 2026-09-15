import { redirect } from 'next/navigation';
import { requireSession } from '@/lib/session';
import { SchoolsClient } from './schools-client';

export default async function SchoolsPage() {
  const session = await requireSession();
  if (session.user.roleCode !== 'SUPER_ADMIN') {
    redirect('/dashboard');
  }
  return <SchoolsClient />;
}
