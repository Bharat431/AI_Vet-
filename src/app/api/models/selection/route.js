import { NextResponse } from 'next/server';
import { getCurrentUser } from '@/lib/auth/server';
import { getSelection, setSelection, isProviderConfigured, normalizeTask } from '@/lib/ai/service';

export async function GET() {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const selection = await getSelection();
  return NextResponse.json({
    selection, // { provider, modelId, task }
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
    const provider = body?.provider;
    const modelId = body?.modelId ?? body?.model ?? ''; // accept `model` for convenience
    const task = normalizeTask(body?.task || 'triage_notes');

    const selection = await setSelection({ provider, modelId, task });
    return NextResponse.json({ ok: true, selection });
  } catch (err) {
    return NextResponse.json({ error: err?.message || 'Failed to save model selection.' }, { status: 500 });
  }
}
