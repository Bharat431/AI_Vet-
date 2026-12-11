import { NextResponse } from 'next/server';
import { findUserByEmail } from '@/lib/data';
import { verifyPassword, createSessionToken, getSessionCookieName, getSessionCookieOptions } from '@/lib/auth/session';

export async function POST(request) {
  try {
    const body = await request.json();
    const email = String(body.email || '').trim().toLowerCase();
    const password = String(body.password || '');

    if (!email || !password) {
      return NextResponse.json({ error: 'Email and password are required.' }, { status: 400 });
    }

    const user = await findUserByEmail(email);
    if (!user || !verifyPassword(password, user.passwordHash)) {
      return NextResponse.json({ error: 'Invalid email or password.' }, { status: 401 });
    }

    const token = createSessionToken(user);
    const res = NextResponse.json({
      user: { id: user.id, name: user.name, email: user.email },
    });
    res.cookies.set(getSessionCookieName(), token, getSessionCookieOptions());
    return res;
  } catch (err) {
    return NextResponse.json({ error: 'Failed to sign in.' }, { status: 500 });
  }
}
