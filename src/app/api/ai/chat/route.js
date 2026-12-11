import { NextResponse } from 'next/server';
import { getCurrentUser } from '@/lib/auth/server';
import { runChat, getSelection } from '@/lib/ai/service';
import { readJsonBody, getClientIp, safeErrorMessage } from '@/lib/server/http';
import { checkRateLimit, rateLimitError } from '@/lib/server/rateLimit';
import { asTrimmedString, asEnum, isPlainObject, limitText } from '@/lib/server/validate';

const TASKS = ['triage_notes', 'care_checklist', 'prescription_explainer'];
const PROVIDERS = ['nvidia', 'openrouter', 'openai', 'mock'];

function sanitizePetContext(ctx) {
  if (!isPlainObject(ctx)) return null;
  const out = {};
  const allowed = ['name','species','breed','age','weight','conditions','notes','allergies','recordType','recordMedication','recordDosage','recordSchedule','recordInstructions','recordVisitSummary','recordStatus','recordDate','recordPrescribedBy','recordClinic'];
  for (const k of allowed) {
    if (ctx[k] !== undefined && ctx[k] !== null && String(ctx[k]).trim() !== '') out[k] = limitText(ctx[k], 300);
  }
  return Object.keys(out).length ? out : null;
}

/**
 * Chat endpoint used by the AI Assistant UI.
 * Supports pet/record context and returns source/disclaimer metadata so the UI
 * can clearly indicate live vs fallback/rate-limited responses.
 */
export async function POST(request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  try {
    // Rate limit expensive AI endpoint (per user + IP).
    const ip = getClientIp(request);
    const rl = checkRateLimit(`ai:chat:${user.id}:${ip}`, { limit: 20, windowMs: 10 * 60 * 1000 });
    if (!rl.ok) {
      const e = rateLimitError(rl, 'AI rate limit reached. Please wait before trying again.');
      return NextResponse.json(e.body, { status: e.status, headers: e.headers });
    }

    const body = await readJsonBody(request, { maxBytes: 40 * 1024 });
    const messages = Array.isArray(body.messages) ? body.messages : [];
    const task = asEnum(body.task || 'triage_notes', TASKS, 'triage_notes');
    const provider = body.provider ? asEnum(body.provider, PROVIDERS, null) : undefined;
    const model = asTrimmedString(body.model || body.modelId, { max: 120, allowEmpty: true }) || undefined;
    const petContext = sanitizePetContext(body.petContext);
    const recordContext = sanitizePetContext(body.recordContext);

    const trimmed = messages
      .filter((m) => isPlainObject(m) && typeof m.content === 'string' && typeof m.role === 'string')
      .map((m) => ({
        role: ['user', 'assistant'].includes(m.role) ? m.role : 'user',
        content: limitText(m.content, 12000),
      }))
      .filter((m) => m.content.trim().length > 0)
      .slice(-12);

    if (trimmed.length === 0) {
      return NextResponse.json({ error: 'At least one message is required.' }, { status: 400 });
    }

    const result = await runChat({ messages: trimmed, task, provider, model, petContext, recordContext });
    const active = await getSelection();

    return NextResponse.json({
      ok: true,
      reply: { role: 'assistant', content: result.content },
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
          ? 'The AI provider is rate-limited right now. Please wait a moment and try again.'
          : safeErrorMessage(err, 'AI request failed.'),
        code: isRateLimited ? 'rate_limited' : 'ai_error',
      },
      { status }
    );
  }
}
