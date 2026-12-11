import { NextResponse } from 'next/server';
import { getCurrentUser } from '@/lib/auth/server';
import { getSettings } from '@/lib/data';
import { getModelCatalog, getSuggestions, getSelection } from '@/lib/ai/service';
import { getClientIp } from '@/lib/server/http';
import { checkRateLimit, rateLimitError } from '@/lib/server/rateLimit';

export async function GET(request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  // Light rate limit for catalog reads.
  const rl = checkRateLimit(`models:get:${user.id}:${getClientIp(request)}`, { limit: 60, windowMs: 5 * 60 * 1000 });
  if (!rl.ok) {
    const e = rateLimitError(rl);
    return NextResponse.json(e.body, { status: e.status, headers: e.headers });
  }

  const catalog = await getModelCatalog();
  const settings = await getSettings();
  const selection = await getSelection();
  return NextResponse.json({
    ...catalog,
    lastRefreshedAt: settings.ai.lastRefreshedAt || null,
    suggestions: getSuggestions(catalog.catalog),
    selection,
  });
}
