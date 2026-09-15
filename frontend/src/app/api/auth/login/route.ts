import { NextResponse } from 'next/server';
import { createSession } from '@/lib/session';

const API_URL = process.env.API_URL ?? 'http://127.0.0.1:5000/api/v1';

interface LoginResponse {
  success: boolean;
  data?: {
    accessToken: string;
    user: {
      id: string;
      email: string;
      firstName: string;
      lastName: string;
      username: string;
      schoolId: string | null;
      roleId: string;
      roleCode: string;
    };
  };
  message?: string;
  timestamp?: string;
}

export async function POST(request: Request) {
  let body: { email?: string; password?: string };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { success: false, message: 'Invalid request body' },
      { status: 400 },
    );
  }

  if (!body.email || !body.password) {
    return NextResponse.json(
      { success: false, message: 'Email and password are required' },
      { status: 400 },
    );
  }

  let res: Response;
  try {
    res = await fetch(`${API_URL}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: body.email, password: body.password }),
      cache: 'no-store',
    });
  } catch {
    return NextResponse.json(
      { success: false, message: 'Unable to reach the server. Check your connection.' },
      { status: 503 },
    );
  }

  const data = (await res.json()) as LoginResponse;

  if (!res.ok || !data.success || !data.data) {
    const message =
      data.message ?? 'Login failed. Please check your credentials.';
    return NextResponse.json({ success: false, message }, { status: res.status });
  }

  await createSession({
    token: data.data.accessToken,
    user: data.data.user,
  });

  return NextResponse.json(
    { success: true, data: { user: data.data.user } },
    { status: 200 },
  );
}
