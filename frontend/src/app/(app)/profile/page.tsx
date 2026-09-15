import { requireSession } from '@/lib/session';
import { ProfileClient } from './profile-client';

export default async function ProfilePage() {
  const session = await requireSession();
  return <ProfileClient user={session.user} />;
}
