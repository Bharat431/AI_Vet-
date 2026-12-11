import { NextResponse } from 'next/server';
import { getCurrentUser } from '@/lib/auth/server';
import { getSelection, setSelection, isProviderConfigured, getModelCatalog, normalizeTask } from '@/lib/ai/service';

/**
 * Backward-compatible settings endpoint for the existing UI.
 * Also exposes the same selection shape ({provider, modelId, task}).
 */
export async function GET() {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const selection = await getSelection();
  const catalogData = await getModelCatalog({ refreshIfEmpty: false });

  return NextResponse.json({
    active: { provider: selection.provider, model: selection.modelId, task: selection.task },
    selection,
    catalog: catalogData.catalog,
    catalogMeta: catalogData.catalogMeta,
    lastRefreshedAt: catalogData.lastRefreshedAt,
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
    const body = await request.json();
    const { provider, model, modelId, task } = body || {};
    const selection = await setSelection({
      provider,
      modelId: modelId || model,
      task: normalizeTask(task || 'triage_notes'),
    });
    return NextResponse.json({
      ok: true,
      active: { provider: selection.provider, model: selection.modelId, task: selection.task },
      selection,
    });
  } catch {
    return NextResponse.json({ error: 'Failed to save AI settings.' }, { status: 500 });
  }
}
