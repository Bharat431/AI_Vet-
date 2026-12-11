import { NextResponse } from 'next/server';
import { getCurrentUser } from '@/lib/auth/server';
import { getSelection, setSelection } from '@/lib/ai/service';
import { readJsonBody, getClientIp, safeErrorMessage } from '@/lib/server/http';
import { checkRateLimit, rateLimitError } from '@/lib/server/rateLimit';
import { asEnum, asTrimmedString } from '@/lib/server/validate';

const TASKS = ['triage_notes', 'care_checklist', 'prescription_explainer'];
const PROVIDERS = ['nvidia', 'openrouter', 'openai', 'mock'];

export async function GET() {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  const selection = await getSelection();
  return NextResponse.json({ selection });
}

export async function POST(request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  try {
    const rl = checkRateLimit(`models:select:${user.id}:${getClientIp(request)}`, { limit: 30, windowMs: 5 * 60 * 1000 });
    if (!rl.ok) {
      const e = rateLimitError(rl);
      return NextResponse.json(e.body, { status: e.status, headers: e.headers });
    }

    const body = await readJsonBody(request, { maxBytes: 4 * 1024 });
    const provider = asEnum(body.provider, PROVIDERS, null);
    const modelId = asTrimmedString(body.modelId || body.model, { max: 120, allowEmpty: true }) || '';
    const task = asEnum(body.task, TASKS, null);

    if (!provider) return NextResponse.json({ error: 'Invalid provider.' }, { status: 400 });
    if (!task) return NextResponse.json({ error: 'Invalid task.' }, { status: 400 });
    if (body.modelId !== undefined && typeof body.modelId !== 'string' && typeof body.model !== 'string') {
      return NextResponse.json({ error: 'Invalid modelId.' }, { status: 400 });
    }

    const selection = await setSelection({ provider, modelId, task });
    return NextResponse.json({ ok: true, selection });
  } catch (err) {
    return NextResponse.json({ error: safeErrorMessage(err, 'Failed to save model selection.') }, { status: err?.status || 500 });
  }
}
