import { redirect } from 'next/navigation';
import { requireSession } from '@/lib/session';
import { QuestionReviewClient } from './question-review-client';

export default async function QuestionReviewPage() {
  const session = await requireSession();
  if (session.user.roleCode !== 'STUDENT') {
    redirect('/dashboard');
  }
  return <QuestionReviewClient />;
}
