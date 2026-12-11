import { cookies } from 'next/headers';
import { verifySessionToken, getSessionCookieName } from './session';
import { findUserById } from '@/lib/data';

/**
 * Server-side helpers for reading the current session/user.
 * Used by server components and route handlers.
 */

export async function getSession() {
  const cookieStore = await cookies();
  const token = cookieStore.get(getSessionCookieName())?.value;
  const payload = verifySessionToken(token);
  if (!payload) return null;
  return {
    userId: payload.sub,
    email: payload.email,
    name: payload.name,
    exp: payload.exp,
  };
}

export async function getCurrentUser() {
  const session = await getSession();
  if (!session) return null;
  const user = await findUserById(session.userId);
  if (!user) return null;
  // Never expose passwordHash to callers.
  const { passwordHash, ...safe } = user;
  return safe;
}

export async function requireUser() {
  const user = await getCurrentUser();
  if (!user) {
    const err = new Error('Unauthorized');
    err.status = 401;
    throw err;
  }
  return user;
}
