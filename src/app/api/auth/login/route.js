import { NextResponse } from 'next/server';
import { findUserByEmail } from '@/lib/data';
import { verifyPassword, createSessionToken, getSessionCookieName, getSessionCookieOptions } from '@/lib/auth/session';
import { readJsonBody, getClientIp, safeErrorMessage } from '@/lib/server/http';
import { checkRateLimit, rateLimitError } from '@/lib/server/rateLimit';
import { asEmail } from '@/lib/server/validate';

export async function POST(request) {
  try {
    // Rate limit login attempts (per IP + email) to slow brute-force attempts.
    const ip = getClientIp(request);
    const bodyForKey = await request.clone().json().catch(() => ({}));
    const emailKey = typeof bodyForKey?.email === 'string' ? bodyForKey.email.toLowerCase().trim().slice(0, 120) : 'unknown';
    const rl = checkRateLimit(`login:${ip}:${emailKey}`, { limit: 15, windowMs: 10 * 60 * 1000 });
    if (!rl.ok) {
      const e = rateLimitError(rl, 'Too many sign-in attempts. Please wait before trying again.');
      return NextResponse.json(e.body, { status: e.status, headers: e.headers });
    }

    const body = await readJsonBody(request, { maxBytes: 8 * 1024 });
    const email = asEmail(body?.email);
    const password = typeof body?.password === 'string' ? body.password : '';

    if (!email || !password) {
      return NextResponse.json({ error: 'Email and password are required.' }, { status: 400 });
    }
    if (password.length > 128) {
      return NextResponse.json({ error: 'Invalid email or password.' }, { status: 401 });
    }

    const user = await findUserByEmail(email);
    if (!user || !verifyPassword(password, user.passwordHash)) {
      return NextResponse.json({ error: 'Invalid email or password.' }, { status: 401 });
    }

    const token = createSessionToken(user);
    const res = NextResponse.json(
      { user: { id: user.id, name: user.name, email: user.email } },
      { headers: { 'Cache-Control': 'no-store' } }
    );
    res.cookies.set(getSessionCookieName(), token, getSessionCookieOptions(request));
    return res;
  } catch (err) {
    const status = err?.status || 500;
    return NextResponse.json({ error: safeErrorMessage(err, 'Failed to sign in.') }, { status });
  }
}
