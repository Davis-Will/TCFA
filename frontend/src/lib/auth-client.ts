export interface AuthUser {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
  username: string;
  schoolId: string | null;
  roleId: string;
  roleCode: string;
}

export async function getSession(): Promise<AuthUser | null> {
  const res = await fetch('/api/auth/session', { cache: 'no-store' });
  if (!res.ok) return null;
  const payload = await res.json();
  return payload.data?.user ?? null;
}

export async function signIn(email: string, password: string): Promise<AuthUser> {
  const res = await fetch('/api/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password }),
  });
  const payload = await res.json().catch(() => null);

  if (!res.ok || !payload?.success) {
    const message =
      payload?.message ?? 'Login failed. Please check your credentials.';
    const error = new Error(message) as Error & { status?: number };
    error.status = res.status;
    throw error;
  }

  return payload.data.user as AuthUser;
}

export async function signOut(): Promise<void> {
  await fetch('/api/auth/logout', { method: 'POST' });
}
