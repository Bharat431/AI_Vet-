import { NextResponse } from 'next/server';
import { getCurrentUser } from '@/lib/auth/server';
import { updateUser } from '@/lib/data';
import { readJsonBody, safeErrorMessage } from '@/lib/server/http';
import { asTrimmedString } from '@/lib/server/validate';
import { createSessionToken, getSessionCookieName, getSessionCookieOptions } from '@/lib/auth/session';

export async function GET() {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  return NextResponse.json({ profile: { id: user.id, name: user.name, email: user.email, phone: user.phone || '', city: user.city || '' } });
}

export async function PATCH(request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  try {
    const body = await readJsonBody(request, { maxBytes: 4 * 1024 });
    const patch = {};
    if (body.name !== undefined) {
      const name = asTrimmedString(body.name, { max: 80, allowEmpty: false });
      if (!name) return NextResponse.json({ error: 'Owner name is required.' }, { status: 400 });
      patch.name = name;
    }
    if (body.phone !== undefined) patch.phone = asTrimmedString(body.phone, { max: 40, allowEmpty: true }) ?? '';
    if (body.city !== undefined) patch.city = asTrimmedString(body.city, { max: 80, allowEmpty: true }) ?? '';
    if (!Object.keys(patch).length) return NextResponse.json({ error: 'No valid fields to update.' }, { status: 400 });
    const updated = await updateUser(user.id, patch);
    if (!updated) return NextResponse.json({ error: 'Profile not found.' }, { status: 404 });
    const response = NextResponse.json({ profile: { id: updated.id, name: updated.name, email: updated.email, phone: updated.phone || '', city: updated.city || '' } });
    // Keep the session name in sync with the persisted owner profile.
    response.cookies.set(getSessionCookieName(), createSessionToken(updated), getSessionCookieOptions(request));
    return response;
  } catch (err) {
    return NextResponse.json({ error: safeErrorMessage(err, 'Failed to update owner profile.') }, { status: err?.status || 500 });
  }
}
