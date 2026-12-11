import { NextResponse } from 'next/server';
import { findUserByEmail, createUser, sanitizeUser } from '@/lib/data';
import { hashPassword, createSessionToken, getSessionCookieName, getSessionCookieOptions } from '@/lib/auth/session';
import { readJsonBody, getClientIp, safeErrorMessage } from '@/lib/server/http';
import { checkRateLimit, rateLimitError } from '@/lib/server/rateLimit';
import { asTrimmedString, asEmail } from '@/lib/server/validate';

export async function POST(request) {
  try {
    // Rate limit signup attempts (per IP) to reduce abuse.
    const rl = checkRateLimit(`signup:${getClientIp(request)}`, { limit: 10, windowMs: 10 * 60 * 1000 });
    if (!rl.ok) {
      const e = rateLimitError(rl, 'Too many signup attempts. Please wait and try again.');
      return NextResponse.json(e.body, { status: e.status, headers: e.headers });
    }

    const body = await readJsonBody(request, { maxBytes: 16 * 1024 });
    const name = asTrimmedString(body?.name, { max: 80, allowEmpty: false });
    const email = asEmail(body?.email);
    const password = typeof body?.password === 'string' ? body.password : '';
    const phone = asTrimmedString(body?.phone, { max: 40, allowEmpty: true }) ?? '';
    const city = asTrimmedString(body?.city, { max: 80, allowEmpty: true }) ?? '';

    if (!name) return NextResponse.json({ error: 'Name is required.' }, { status: 400 });
    if (!email) return NextResponse.json({ error: 'A valid email is required.' }, { status: 400 });
    if (password.length < 8 || password.length > 128) {
      return NextResponse.json({ error: 'Password must be 8-128 characters.' }, { status: 400 });
    }

    const existing = await findUserByEmail(email);
    if (existing) return NextResponse.json({ error: 'An account with this email already exists.' }, { status: 409 });

    const user = await createUser({ name, email, passwordHash: hashPassword(password), phone, city });
    const token = createSessionToken(user);

    const res = NextResponse.json(
      { user: sanitizeUser(user) },
      { status: 201, headers: { 'Cache-Control': 'no-store' } }
    );
    res.cookies.set(getSessionCookieName(), token, getSessionCookieOptions(request));
    return res;
  } catch (err) {
    const status = err?.status || 500;
    return NextResponse.json({ error: safeErrorMessage(err, 'Failed to create account.') }, { status });
  }
}
