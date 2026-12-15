import { NextResponse } from 'next/server';
import { getCurrentUser } from '@/lib/auth/server';
import { getSelection, setSelection, getModelCatalog, getSuggestions, getProviderStatus } from '@/lib/ai/service';
import { getSettings } from '@/lib/data';
import { readJsonBody, safeErrorMessage } from '@/lib/server/http';
import { asEnum, asTrimmedString } from '@/lib/server/validate';

const TASKS = ['triage_notes', 'care_checklist', 'prescription_explainer'];
const PROVIDERS = ['nvidia', 'openrouter', 'openai', 'groq'];

export async function GET() {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const [selection, catalog, settings] = await Promise.all([getSelection(), getModelCatalog({ refreshIfEmpty: false }), getSettings()]);
  return NextResponse.json({
    active: { provider: selection.provider, model: selection.modelId, task: selection.task },
    selection,
    ...catalog,
    providers: catalog.providers || getProviderStatus(),
    lastRefreshedAt: settings.ai.lastRefreshedAt || null,
    suggestions: getSuggestions(catalog.catalog),
  });
}

export async function POST(request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  try {
    const body = await readJsonBody(request, { maxBytes: 4 * 1024 });
    const provider = body.provider !== undefined ? asEnum(body.provider, PROVIDERS, null) : undefined;
    const modelId = body.modelId !== undefined || body.model !== undefined
      ? (asTrimmedString(body.modelId || body.model, { max: 120, allowEmpty: true }) ?? '')
      : undefined;
    const task = body.task !== undefined ? asEnum(body.task, TASKS, null) : undefined;

    if (body.provider !== undefined && !provider) return NextResponse.json({ error: 'Invalid provider.' }, { status: 400 });
    if (body.task !== undefined && !task) return NextResponse.json({ error: 'Invalid task.' }, { status: 400 });

    const selection = await setSelection({
      ...(provider ? { provider } : {}),
      ...(modelId !== undefined ? { modelId } : {}),
      ...(task ? { task } : {}),
    });
    return NextResponse.json({ ok: true, active: { provider: selection.provider, model: selection.modelId, task: selection.task }, selection });
  } catch (err) {
    return NextResponse.json({ error: safeErrorMessage(err, 'Failed to save AI settings.') }, { status: err?.status || 500 });
  }
}
