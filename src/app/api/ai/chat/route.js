import { NextResponse } from 'next/server';
import { getCurrentUser } from '@/lib/auth/server';
import { runChat, getSelection } from '@/lib/ai/service';

/**
 * Chat endpoint used by the AI Assistant UI.
 * Supports pet/record context and returns source/disclaimer metadata so the UI
 * can clearly indicate live vs fallback/rate-limited responses.
 */
export async function POST(request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  try {
    const body = await request.json();
    const messages = Array.isArray(body.messages) ? body.messages : [];
    const task = body.task || 'triage_notes';
    const provider = body.provider; // optional override
    const model = body.model || body.modelId; // optional override
    const petContext = body.petContext && typeof body.petContext === 'object' ? body.petContext : null;
    const recordContext = body.recordContext && typeof body.recordContext === 'object' ? body.recordContext : null;

    const trimmed = messages
      .filter((m) => m && typeof m.content === 'string' && typeof m.role === 'string')
      .map((m) => ({ role: m.role, content: m.content.slice(0, 8000) }))
      .slice(-20);

    if (trimmed.length === 0) {
      return NextResponse.json({ error: 'At least one message is required.' }, { status: 400 });
    }

    const result = await runChat({ messages: trimmed, task, provider, model, petContext, recordContext });
    const active = await getSelection();

    return NextResponse.json({
      ok: true,
      reply: {
        role: 'assistant',
        content: result.content,
      },
      meta: {
        provider: result.provider,
        model: result.model,
        task: result.task,
        usage: result.usage || null,
        activeProvider: active.provider,
        activeModel: active.modelId,
        source: result.source || 'live_api',
        disclaimer: result.disclaimer || null,
        reason: result.meta?.reason || null,
        status: result.meta?.status || null,
      },
    });
  } catch (err) {
    const status = err?.status && Number.isInteger(err.status) ? err.status : 500;
    const isRateLimited = status === 429;
    return NextResponse.json(
      {
        error: isRateLimited
          ? 'The AI provider is rate-limited right now (free tier). Please wait a moment and try again.'
          : (err?.message || 'AI request failed.'),
        code: isRateLimited ? 'rate_limited' : 'ai_error',
      },
      { status }
    );
  }
}
