import { NextResponse } from 'next/server';
import { listUsers, sanitizeUser } from '@/lib/data';
import { getCurrentUser } from '@/lib/auth/server';
import { checkRateLimit, rateLimitError } from '@/lib/server/rateLimit';
import { getClientIp } from '@/lib/server/http';

/**
 * Returns owner profiles for the demo "owner switcher".
 * Password hashes are never returned. This is a local/demo convenience.
 */
export async function GET(request) {
  const current = await getCurrentUser();
  if (!current) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  // Light rate limit to avoid scraping/enumeration in demo deployments.
  const rl = checkRateLimit(`profiles:${current.id}:${getClientIp(request)}`, { limit: 60, windowMs: 5 * 60 * 1000 });
  if (!rl.ok) {
    const e = rateLimitError(rl);
    return NextResponse.json(e.body, { status: e.status, headers: e.headers });
  }

  const users = await listUsers();
  return NextResponse.json({
    profiles: users.map(sanitizeUser),
    currentUserId: current.id,
  });
}
