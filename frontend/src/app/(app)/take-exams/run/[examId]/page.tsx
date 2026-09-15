import { redirect } from 'next/navigation';
import { requireSession } from '@/lib/session';
import { ExamRunnerClient } from './exam-runner-client';

export default async function ExamRunPage({
  params,
}: {
  params: Promise<{ examId: string }>;
}) {
  const session = await requireSession();
  if (session.user.roleCode !== 'STUDENT') {
    redirect('/dashboard');
  }
  const { examId } = await params;
  return <ExamRunnerClient examId={examId} />;
}
