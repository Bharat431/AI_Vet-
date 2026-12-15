import { NextResponse } from 'next/server';
import { getCurrentUser } from '@/lib/auth/server';
import { getSelection, getProviderStatus } from '@/lib/ai/service';
import { getSettings } from '@/lib/data';

export async function GET() {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  const [selection, settings] = await Promise.all([getSelection(), getSettings()]);
  const providers = getProviderStatus();
  return NextResponse.json({
    ok: true,
    active: { provider: selection.provider, model: selection.modelId, task: selection.task },
    providers,
    lastRefreshedAt: settings?.ai?.lastRefreshedAt || null,
    catalogMeta: settings?.ai?.catalogMeta || {},
  });
}
