import { NextResponse } from 'next/server';
import { getCurrentUser } from '@/lib/auth/server';
import { refreshModelCatalog, getSelection, isProviderConfigured, suggestModelForTask } from '@/lib/ai/service';
import { getSettings } from '@/lib/data';

/**
 * Legacy-compatible endpoint (kept for the existing UI).
 * New code should prefer GET /api/models and POST /api/models/refresh.
 */
export async function GET() {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const settings = await getSettings();
  const selection = await getSelection();
  return NextResponse.json({
    active: { provider: selection.provider, model: selection.modelId, task: selection.task },
    selection,
    catalog: settings.ai?.modelCatalog || {},
    catalogMeta: settings.ai?.catalogMeta || {},
    lastRefreshedAt: settings.ai?.lastRefreshedAt || null,
    providers: {
      nvidia: { configured: isProviderConfigured('nvidia') },
      openrouter: { configured: isProviderConfigured('openrouter') },
      openai: { configured: isProviderConfigured('openai') },
      mock: { configured: true },
    },
  });
}

export async function POST(request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  try {
    const body = await request.json().catch(() => ({}));
    const provider = body.provider || 'all'; // 'all' | 'nvidia' | 'openrouter' | 'openai'
    const task = body.task || null;
    const preferredProvider = body.preferredProvider || null;
    const refreshed = await refreshModelCatalog({ provider });

    // Back-compat: include a single `suggestion` when a task was requested (older UI expects this).
    let suggestion = null;
    if (task) {
      suggestion = suggestModelForTask({
        task,
        catalog: refreshed.catalog,
        preferredProvider: preferredProvider || (provider !== 'all' ? provider : null),
      });
    }

    return NextResponse.json({
      ok: true,
      provider,
      ...refreshed,
      suggestion,
      selection: await getSelection(),
    });
  } catch (err) {
    return NextResponse.json({ error: 'Failed to refresh models.' }, { status: 500 });
  }
}
