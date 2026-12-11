import { NextResponse } from 'next/server';
import { findUserByEmail, createUser, sanitizeUser } from '@/lib/data';
import { hashPassword, createSessionToken, getSessionCookieName, getSessionCookieOptions } from '@/lib/auth/session';

export async function POST(request) {
  try {
    const body = await request.json();
    const name = String(body.name || '').trim();
    const email = String(body.email || '').trim().toLowerCase();
    const password = String(body.password || '');
    const phone = String(body.phone || '').trim();
    const city = String(body.city || '').trim();

    if (!name) return NextResponse.json({ error: 'Name is required.' }, { status: 400 });
    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return NextResponse.json({ error: 'A valid email is required.' }, { status: 400 });
    if (password.length < 8) return NextResponse.json({ error: 'Password must be at least 8 characters.' }, { status: 400 });
    if (phone && phone.length > 40) return NextResponse.json({ error: 'Phone number is too long.' }, { status: 400 });
    if (city && city.length > 80) return NextResponse.json({ error: 'City is too long.' }, { status: 400 });

    const existing = await findUserByEmail(email);
    if (existing) return NextResponse.json({ error: 'An account with this email already exists.' }, { status: 409 });

    const user = await createUser({ name, email, passwordHash: hashPassword(password), phone, city });
    const token = createSessionToken(user);

    const res = NextResponse.json({
      user: sanitizeUser(user),
    });
    res.cookies.set(getSessionCookieName(), token, getSessionCookieOptions());
    return res;
  } catch (err) {
    return NextResponse.json({ error: 'Failed to create account.' }, { status: 500 });
  }
}
