import { NextResponse } from 'next/server';
import { findUserById, sanitizeUser } from '@/lib/data';
import { createSessionToken, getSessionCookieName, getSessionCookieOptions } from '@/lib/auth/session';
import { readJsonBody, getClientIp, safeErrorMessage } from '@/lib/server/http';
import { checkRateLimit, rateLimitError } from '@/lib/server/rateLimit';
import { asTrimmedString } from '@/lib/server/validate';

/**
 * Demo/local owner switcher.
 * Switches the active session to another existing owner profile.
 * NOTE: This is intentionally a local-demo convenience (no password prompt).
 * For production, replace with real multi-account auth.
 */
export async function POST(request) {
  try {
    const ip = getClientIp(request);
    const rl = checkRateLimit(`switch:${ip}`, { limit: 20, windowMs: 10 * 60 * 1000 });
    if (!rl.ok) {
      const e = rateLimitError(rl, 'Too many profile switches. Please wait and try again.');
      return NextResponse.json(e.body, { status: e.status, headers: e.headers });
    }

    const body = await readJsonBody(request, { maxBytes: 2 * 1024 });
    const userId = asTrimmedString(body.userId, { max: 80, allowEmpty: false });
    if (!userId) return NextResponse.json({ error: 'userId is required.' }, { status: 400 });

    const user = await findUserById(userId);
    if (!user) return NextResponse.json({ error: 'User not found.' }, { status: 404 });

    const token = createSessionToken(user);
    const res = NextResponse.json({ ok: true, user: sanitizeUser(user) });
    res.cookies.set(getSessionCookieName(), token, getSessionCookieOptions(request));
    return res;
  } catch (err) {
    const status = err?.status || 500;
    return NextResponse.json({ error: safeErrorMessage(err, 'Failed to switch owner.') }, { status });
  }
}
