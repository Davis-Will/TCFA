import StudentProfileClient from './student-profile-client';

interface StudentProfilePageProps {
  params: Promise<{ id: string }>;
}

export default async function StudentProfilePage({ params }: StudentProfilePageProps) {
  const { id } = await params;
  return <StudentProfileClient studentId={id} />;
}
