import { NextResponse } from 'next/server';
import { getCurrentUser } from '@/lib/auth/server';
import { getModelCatalog, getSuggestions, getSelection, refreshModelCatalog } from '@/lib/ai/service';
import { getSettings } from '@/lib/data';
import { readJsonBody, getClientIp, safeErrorMessage } from '@/lib/server/http';
import { checkRateLimit, rateLimitError } from '@/lib/server/rateLimit';
import { asEnum } from '@/lib/server/validate';

const PROVIDERS = ['all', 'nvidia', 'openrouter', 'openai', 'groq'];

async function buildResponse() {
  const catalog = await getModelCatalog();
  const settings = await getSettings();
  const selection = await getSelection();
  return {
    ...catalog,
    lastRefreshedAt: settings.ai.lastRefreshedAt || null,
    suggestions: getSuggestions(catalog.catalog),
    selection,
  };
}

export async function GET() {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const data = await buildResponse();
  return NextResponse.json({
    ok: true,
    refreshedAt: data.lastRefreshedAt,
    provider: 'all',
    catalog: data.catalog || {},
    providers: data.providers || {},
    suggestions: data.suggestions || getSuggestions(data.catalog),
    catalogMeta: data.catalogMeta || {},
    lastRefreshedAt: data.lastRefreshedAt,
    selection: data.selection,
  });
}

export async function POST(request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  try {
    // Explicit rate limit for expensive refresh endpoint.
    const rl = checkRateLimit(`models:refresh:${user.id}:${getClientIp(request)}`, { limit: 6, windowMs: 5 * 60 * 1000 });
    if (!rl.ok) {
      const e = rateLimitError(rl, 'Model refresh is rate-limited. Please wait before refreshing again.');
      return NextResponse.json(e.body, { status: e.status, headers: e.headers });
    }

    const body = await readJsonBody(request, { maxBytes: 2 * 1024 }).catch(() => ({}));
    const provider = asEnum(body?.provider || 'all', PROVIDERS, 'all');

    const refreshed = await refreshModelCatalog({ provider, force: true });
    return NextResponse.json({
      ok: true,
      refreshedAt: refreshed.refreshedAt,
      provider,
      catalog: refreshed.catalog || {},
      providers: refreshed.providers || {},
      suggestions: refreshed.suggestions || getSuggestions(refreshed.catalog),
      catalogMeta: refreshed.catalogMeta || {},
      lastRefreshedAt: refreshed.refreshedAt,
      selection: refreshed.selection,
    });
  } catch (err) {
    // On provider failures, return stale catalog if available instead of hard failing.
    try {
      const fallback = await buildResponse();
      if (fallback?.catalog && Object.keys(fallback.catalog).length > 0) {
        return NextResponse.json({
          ok: false,
          error: safeErrorMessage(err, 'Model refresh failed; showing cached catalog.'),
          code: 'refresh_fallback',
          refreshedAt: fallback.lastRefreshedAt,
          provider: 'all',
          catalog: fallback.catalog || {},
          providers: fallback.providers || {},
          suggestions: fallback.suggestions || getSuggestions(fallback.catalog),
          catalogMeta: fallback.catalogMeta || {},
          lastRefreshedAt: fallback.lastRefreshedAt,
          selection: fallback.selection,
        }, { status: 200 });
      }
    } catch {}
    return NextResponse.json({ error: safeErrorMessage(err, 'Failed to refresh model catalog.') }, { status: err?.status || 500 });
  }
}
