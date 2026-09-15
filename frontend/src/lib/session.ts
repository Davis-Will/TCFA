import 'server-only';

import { SignJWT, jwtVerify } from 'jose';
import type { JWTPayload } from 'jose';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { cache } from 'react';

export const SESSION_COOKIE = 'spip_session';
const SESSION_TTL_MS = 8 * 60 * 60 * 1000;
const COOKIE_SECURE = process.env.COOKIE_SECURE === 'true';

export interface SessionUser {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
  username: string;
  schoolId: string | null;
  roleId: string;
  roleCode: string;
}

export interface SessionData {
  token: string;
  user: SessionUser;
}

function getSecret(): Uint8Array {
  const secret =
    process.env.SESSION_SECRET ||
    'tcfa-jwt-secret-session-token-fallback-key-for-local-and-dev-mode-32char';
  return new TextEncoder().encode(secret);
}

async function signSession(payload: SessionData): Promise<string> {
  return new SignJWT({ ...payload } as JWTPayload)
    .setProtectedHeader({ alg: 'HS256' })
    .setIssuedAt()
    .setExpirationTime('8h')
    .sign(getSecret());
}

export async function decryptSession(
  value: string | undefined,
): Promise<SessionData | null> {
  if (!value) return null;
  try {
    const { payload } = await jwtVerify(value, getSecret(), {
      algorithms: ['HS256'],
    });
    return (payload as unknown as SessionData) ?? null;
  } catch {
    return null;
  }
}

export async function createSession(session: SessionData) {
  const cookieStore = await cookies();
  cookieStore.set(SESSION_COOKIE, await signSession(session), {
    httpOnly: true,
    secure: COOKIE_SECURE,
    sameSite: 'lax',
    path: '/',
    maxAge: SESSION_TTL_MS / 1000,
  });
}

export async function deleteSession() {
  const cookieStore = await cookies();
  cookieStore.delete(SESSION_COOKIE);
}

export const getSession = cache(async (): Promise<SessionData | null> => {
  const cookieStore = await cookies();
  return decryptSession(cookieStore.get(SESSION_COOKIE)?.value);
});

export const requireSession = cache(async (): Promise<SessionData> => {
  const session = await getSession();
  if (!session) {
    redirect('/login');
  }
  return session;
});
