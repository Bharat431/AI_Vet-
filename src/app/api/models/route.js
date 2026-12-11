import { NextResponse } from 'next/server';
import { getCurrentUser } from '@/lib/auth/server';
import { getModelCatalog, getSelection, isProviderConfigured } from '@/lib/ai/service';

export async function GET() {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  // Refresh-if-empty gives a good first-run experience (uses curated NVIDIA catalog / live OpenRouter when keyed).
  const catalogData = await getModelCatalog({ refreshIfEmpty: true });
  const selection = await getSelection();

  return NextResponse.json({
    providers: {
      nvidia: { configured: isProviderConfigured('nvidia'), label: 'NVIDIA NIM (build.nvidia.com)' },
      openrouter: { configured: isProviderConfigured('openrouter'), label: 'OpenRouter' },
      openai: { configured: isProviderConfigured('openai'), label: 'OpenAI (optional)' },
    },
    catalog: catalogData.catalog, // grouped/tagged by provider
    catalogMeta: catalogData.catalogMeta,
    lastRefreshedAt: catalogData.lastRefreshedAt,
    suggestions: catalogData.suggestions, // per veterinary task
    selection,
  });
}
