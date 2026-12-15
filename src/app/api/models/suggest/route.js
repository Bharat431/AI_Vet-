import { NextResponse } from 'next/server';
import { getCurrentUser } from '@/lib/auth/server';
import { getModelCatalog, getSelection, suggestModelForTask } from '@/lib/ai/service';
import { readJsonBody, safeErrorMessage } from '@/lib/server/http';
import { asEnum, asTrimmedString } from '@/lib/server/validate';

const TASKS = ['triage_notes', 'care_checklist', 'prescription_explainer'];
const PROVIDERS = ['nvidia', 'openrouter', 'groq', 'openai'];

async function buildSuggestion({ task, preferredProvider }) {
  const [catalog, selection] = await Promise.all([getModelCatalog(), getSelection()]);
  const provider = preferredProvider || selection.provider;
  const result = suggestModelForTask({
    task,
    catalog: catalog.catalog,
    preferredProvider: PROVIDERS.includes(provider) ? provider : selection.provider,
  });
  return {
    ok: true,
    task: result.task,
    ...result,
    selection,
    lastRefreshedAt: catalog.lastRefreshedAt,
    providers: catalog.providers || {},
  };
}

export async function GET(request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  const url = new URL(request.url);
  const task = asEnum(url.searchParams.get('task'), TASKS, 'triage_notes');
  const preferredProvider = asEnum(url.searchParams.get('provider'), PROVIDERS, null);
  return NextResponse.json(await buildSuggestion({ task, preferredProvider }));
}

export async function POST(request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  try {
    const body = await readJsonBody(request, { maxBytes: 2 * 1024 }).catch(() => ({}));
    const task = asEnum(body?.task, TASKS, 'triage_notes');
    const preferredProvider = asEnum(body?.provider, PROVIDERS, null);
    return NextResponse.json(await buildSuggestion({ task, preferredProvider }));
  } catch (err) {
    return NextResponse.json({ error: safeErrorMessage(err, 'Failed to suggest a model.') }, { status: err?.status || 500 });
  }
}
