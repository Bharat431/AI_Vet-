import { NextResponse } from 'next/server';
import { getCurrentUser } from '@/lib/auth/server';
import { getSelection, infer } from '@/lib/ai/service';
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

export async function POST(request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  try {
    const ip = getClientIp(request);
    const rl = checkRateLimit(`ai:infer:${user.id}:${ip}`, { limit: 20, windowMs: 10 * 60 * 1000 });
    if (!rl.ok) {
      const e = rateLimitError(rl, 'AI rate limit reached. Please wait before trying again.');
      return NextResponse.json(e.body, { status: e.status, headers: e.headers });
    }

    const body = await readJsonBody(request, { maxBytes: 24 * 1024 });
    const active = await getSelection();

    const provider = asEnum(body.provider || active.provider, PROVIDERS, active.provider);
    const task = asEnum(body.task || active.task, TASKS, 'triage_notes');
    const modelId = asTrimmedString(body.modelId || body.model || active.modelId, { max: 120, allowEmpty: true }) || '';
    const prompt = asTrimmedString(body.prompt, { max: 4000, allowEmpty: false });
    const petContext = sanitizePetContext(body.petContext);

    if (!prompt) return NextResponse.json({ error: 'A prompt is required.' }, { status: 400 });

    const result = await infer({ provider, modelId, task, prompt, petContext });
    return NextResponse.json(result);
  } catch (err) {
    const status = err?.status && Number.isInteger(err.status) ? err.status : 500;
    return NextResponse.json({
      error: safeErrorMessage(err, 'AI inference failed.'),
      code: status === 429 ? 'rate_limited' : 'ai_error',
    }, { status });
  }
}
