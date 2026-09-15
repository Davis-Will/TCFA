import { redirect } from 'next/navigation';
import { requireSession } from '@/lib/session';
import { SettingsClient } from './settings-client';

export default async function SettingsPage() {
  const session = await requireSession();
  if (session.user.roleCode !== 'STUDENT') {
    redirect('/dashboard');
  }
  return <SettingsClient user={session.user} />;
}
