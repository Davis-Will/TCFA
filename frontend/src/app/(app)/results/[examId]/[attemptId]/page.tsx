import { redirect } from 'next/navigation';
import { requireSession } from '@/lib/session';
import { ReviewClient } from './review-client';

export default async function ReviewPage({
  params,
}: {
  params: Promise<{ examId: string; attemptId: string }>;
}) {
  const session = await requireSession();
  if (session.user.roleCode !== 'STUDENT') {
    redirect('/dashboard');
  }
  const { examId, attemptId } = await params;
  return <ReviewClient examId={examId} attemptId={attemptId} />;
}
