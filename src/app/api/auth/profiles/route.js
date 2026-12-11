import { NextResponse } from 'next/server';
import { listUsers, sanitizeUser } from '@/lib/data';
import { getCurrentUser } from '@/lib/auth/server';

/**
 * Returns owner profiles for the demo "owner switcher".
 * Password hashes are never returned. This is a local/demo convenience.
 */
export async function GET() {
  const current = await getCurrentUser();
  if (!current) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const users = await listUsers();
  return NextResponse.json({
    profiles: users.map(sanitizeUser),
    currentUserId: current.id,
  });
}
