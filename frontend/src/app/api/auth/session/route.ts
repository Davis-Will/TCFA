import { NextResponse } from 'next/server';
import { getSession } from '@/lib/session';

export async function GET() {
  const session = await getSession();
  if (!session) {
    return NextResponse.json({ success: true, data: null }, { status: 200 });
  }
  return NextResponse.json(
    { success: true, data: { user: session.user } },
    { status: 200 },
  );
}
