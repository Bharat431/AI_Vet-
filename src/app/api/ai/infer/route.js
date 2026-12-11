import { NextResponse } from 'next/server';
import { getCurrentUser } from '@/lib/auth/server';
import { infer, normalizeTask } from '@/lib/ai/service';

export async function POST(request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  try {
    const body = await request.json();
    const prompt = String(body?.prompt || '').trim();
    const provider = body?.provider;
    const modelId = body?.modelId || body?.model || '';
    const task = normalizeTask(body?.task || 'triage_notes');
    const petContext = body?.petContext && typeof body.petContext === 'object' ? body.petContext : null;

    if (!prompt) {
      return NextResponse.json({ error: 'prompt is required.' }, { status: 400 });
    }
    if (prompt.length > 8000) {
      return NextResponse.json({ error: 'prompt is too long (max 8000 characters).' }, { status: 400 });
    }

    const result = await infer({ provider, modelId, task, prompt, petContext });

    // Required response shape.
    return NextResponse.json({
      provider: result.provider,
      modelId: result.modelId,
      reply: result.reply,
      disclaimer: result.disclaimer,
      source: result.source, // 'live_api' | 'fallback_mock' | 'fallback_mock_error' | 'fallback_mock_rate_limited'
      meta: result.meta || null,
    });
  } catch (err) {
    const status = err?.status && Number.isInteger(err.status) ? err.status : 500;
    return NextResponse.json(
      { error: err?.message || 'AI inference failed.' },
      { status }
    );
  }
}
