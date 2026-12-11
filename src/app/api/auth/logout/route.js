import { NextResponse } from 'next/server';
import { getSessionCookieName, getSessionCookieOptions } from '@/lib/auth/session';

export async function POST(request) {
  const res = NextResponse.json({ ok: true }, { headers: { 'Cache-Control': 'no-store' } });
  res.cookies.set(getSessionCookieName(), '', {
    ...getSessionCookieOptions(request),
    maxAge: 0,
    expires: new Date(0),
  });
  return res;
}
