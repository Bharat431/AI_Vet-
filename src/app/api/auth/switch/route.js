import { NextResponse } from 'next/server';
import { findUserById, sanitizeUser } from '@/lib/data';
import { createSessionToken, getSessionCookieName, getSessionCookieOptions } from '@/lib/auth/session';

/**
 * Demo/local owner switcher.
 * Switches the active session to another existing owner profile.
 * NOTE: This is intentionally a local-demo convenience (no password prompt).
 * For production, replace with real multi-account auth.
 */
export async function POST(request) {
  try {
    const body = await request.json().catch(() => ({}));
    const userId = String(body.userId || '');
    if (!userId) return NextResponse.json({ error: 'userId is required.' }, { status: 400 });

    const user = await findUserById(userId);
    if (!user) return NextResponse.json({ error: 'User not found.' }, { status: 404 });

    const token = createSessionToken(user);
    const res = NextResponse.json({ ok: true, user: sanitizeUser(user) });
    res.cookies.set(getSessionCookieName(), token, getSessionCookieOptions());
    return res;
  } catch {
    return NextResponse.json({ error: 'Failed to switch owner.' }, { status: 500 });
  }
}
