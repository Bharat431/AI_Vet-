import * as nvidia from './providers/nvidia';
import * as openrouter from './providers/openrouter';
import * as openai from './providers/openai';
import * as mock from './providers/mock';
import { getSettings, updateSettings } from '@/lib/data';
import { cacheGet, cacheGetStale, cacheSet } from '@/lib/server/cache';

/**
 * AI service facade (server-only).
 *
 * Responsibilities:
 * - Provider registry (NVIDIA NIM / OpenRouter / OpenAI / mock fallback)
 * - Model catalog refresh + caching (local settings.json)
 * - Task-aware model suggestions for veterinary features
 * - Active selection persistence ({ provider, modelId, task })
 * - Inference with safe non-diagnostic system prompt and graceful fallback
 *
 * Security: API keys are read from process.env inside provider modules.
 * This module must only be imported by server code (route handlers / server libs).
 */

const PROVIDERS = { nvidia, openrouter, openai, mock };
const REAL_PROVIDERS = ['nvidia', 'openrouter', 'openai'];
const MODEL_CACHE_TTL_MS = Math.max(60_000, Number(process.env.AI_MODEL_CACHE_TTL_MS || 10 * 60 * 1000));

export const VET_TASKS = {
  triage_notes: {
    id: 'triage_notes',
    label: 'Triage notes',
    description: 'Structured pet symptom organization and red-flag questions (non-diagnostic assistant).',
  },
  care_checklist: {
    id: 'care_checklist',
    label: 'Care checklist',
    description: 'Daily care, feeding, hydration, or post-visit follow-up checklists.',
  },
  prescription_explainer: {
    id: 'prescription_explainer',
    label: 'Prescription explainer',
    description: 'Plain-language explanation of vet prescription schedules and owner questions.',
  },
};

export const NON_DIAGNOSTIC_DISCLAIMER =
  'This assistant provides general, non-diagnostic information for pet owners. It is not a substitute for a licensed veterinarian. If your pet may be in distress or symptoms are severe, worsening, or sudden, contact a veterinarian or emergency animal clinic immediately.';

export function getProvider(name) {
  return PROVIDERS[name] || PROVIDERS.mock;
}

export function listProviderNames() {
  return Object.keys(PROVIDERS);
}

export function getProviderConfig(provider) {
  switch (provider) {
    case 'nvidia': return nvidia.getNvidiaConfig();
    case 'openrouter': return openrouter.getOpenRouterConfig();
    case 'openai': return openai.getOpenAIConfig();
    case 'mock': return { baseUrl: 'local', apiKey: 'not-required', defaultModel: 'vet-mock-triage' };
    default: return { baseUrl: '', apiKey: '', defaultModel: '' };
  }
}

export function isProviderConfigured(provider) {
  if (provider === 'mock') return true;
  const cfg = getProviderConfig(provider);
  return Boolean(cfg.apiKey);
}

/**
 * Normalize task IDs (supports the required task names and a few friendly aliases).
 */
export function normalizeTask(input = '') {
  const t = String(input).toLowerCase().trim();
  if (['triage_notes', 'triage', 'symptom-triage', 'symptom_triage', 'symptoms'].includes(t)) return 'triage_notes';
  if (['care_checklist', 'care-plan', 'care_plan', 'checklist', 'care'].includes(t)) return 'care_checklist';
  if (['prescription_explainer', 'prescription-qa', 'prescription_qa', 'prescription', 'meds'].includes(t)) return 'prescription_explainer';
  // Heuristic fallback for free-text inputs.
  if (/(triage|symptom|red flag|vomit|bleed|seizure|pain|letharg|emergency)/.test(t)) return 'triage_notes';
  if (/(care|checklist|feeding|hydration|post-visit|follow up|recovery|discharge)/.test(t)) return 'care_checklist';
  if (/(prescription|medication|dose|dosage|pill|refill|schedule|label)/.test(t)) return 'prescription_explainer';
  return 'triage_notes';
}

/** Persisted selection shape required by the API: { provider, modelId, task } */
export async function getSelection() {
  const settings = await getSettings();
  const ai = settings.ai || {};
  const provider = PROVIDERS[ai.activeProvider] ? ai.activeProvider : (process.env.AI_DEFAULT_PROVIDER || 'mock');
  const cfg = getProviderConfig(provider);
  const task = normalizeTask(ai.activeTask || 'triage_notes');
  const modelId = ai.activeModel || cfg.defaultModel || '';
  return { provider, modelId, task };
}

export async function setSelection({ provider, modelId, task }) {
  const nextProvider = PROVIDERS[provider] ? provider : 'mock';
  const cfg = getProviderConfig(nextProvider);
  const nextModel = modelId || cfg.defaultModel || '';
  const nextTask = normalizeTask(task || 'triage_notes');

  await updateSettings((current) => ({
    ...current,
    ai: {
      ...current.ai,
      activeProvider: nextProvider,
      activeModel: nextModel,
      activeTask: nextTask,
    },
  }));

  return { provider: nextProvider, modelId: nextModel, task: nextTask };
}

/**
 * Refresh model catalogs. For provider='all' (default) refreshes nvidia/openrouter/openai.
 * The mock provider is included only when explicitly requested.
 */
export async function refreshModelCatalog({ provider = 'all', force = false } = {}) {
  const targets = provider === 'all' ? [...REAL_PROVIDERS] : [provider];
  const cacheKey = `models:${provider}`;
  if (!force) {
    const cached = cacheGet(cacheKey);
    if (cached) return cached;
  }

  const results = {};
  const meta = {};

  await Promise.all(targets.map(async (name) => {
    const p = getProvider(name);
    try {
      const { models, warning, source } = await p.listModels();
      results[name] = (models || []).map((m) => ({
        id: m.id,
        name: m.name || m.id,
        provider: name,
        description: m.description || '',
        contextLength: m.contextLength || null,
      }));
      meta[name] = {
        source: source || (isProviderConfigured(name) ? 'live' : 'curated'),
        configured: isProviderConfigured(name),
        warning: warning || null,
        count: results[name].length,
        refreshedAt: new Date().toISOString(),
      };
    } catch (err) {
      // Graceful fallback: keep an empty/curated result and expose safe error text.
      results[name] = [];
      meta[name] = {
        source: 'error',
        configured: isProviderConfigured(name),
        warning: String(err?.message || 'Failed to fetch models').slice(0, 300),
        count: 0,
        refreshedAt: new Date().toISOString(),
      };
    }
  }));

  // Also ensure mock catalog exists (useful for demo mode visibility).
  if (!results.mock) {
    const mockList = (await mock.listModels()).models || [];
    results.mock = mockList.map((m) => ({ ...m, provider: 'mock' }));
  }

  const settings = await updateSettings((current) => ({
    ...current,
    ai: {
      ...current.ai,
      modelCatalog: { ...(current.ai?.modelCatalog || {}), ...results },
      catalogMeta: { ...(current.ai?.catalogMeta || {}), ...meta },
      lastRefreshedAt: new Date().toISOString(),
    },
  }));

  const catalog = pickPublicCatalog(settings.ai.modelCatalog);
  const payload = {
    catalog,
    catalogMeta: settings.ai.catalogMeta || {},
    lastRefreshedAt: settings.ai.lastRefreshedAt,
    suggestions: buildSuggestionsForAllTasks(catalog),
  };
  cacheSet(cacheKey, payload, MODEL_CACHE_TTL_MS);
  if (provider === 'all') cacheSet('models:all', payload, MODEL_CACHE_TTL_MS);
  return payload;
}

/** Return catalog grouped/tagged by provider (nvidia/openrouter/openai). */
export async function getModelCatalog({ refreshIfEmpty = false } = {}) {
  const settings = await getSettings();
  let catalog = pickPublicCatalog(settings.ai?.modelCatalog || {});
  let lastRefreshedAt = settings.ai?.lastRefreshedAt || null;
  let catalogMeta = settings.ai?.catalogMeta || {};

  const isEmpty = REAL_PROVIDERS.every((p) => !Array.isArray(catalog[p]) || catalog[p].length === 0);
  if (refreshIfEmpty && isEmpty) {
    const refreshed = await refreshModelCatalog({ provider: 'all' });
    catalog = refreshed.catalog;
    lastRefreshedAt = refreshed.lastRefreshedAt;
    catalogMeta = refreshed.catalogMeta;
  }

  return {
    catalog,
    catalogMeta,
    lastRefreshedAt,
    suggestions: buildSuggestionsForAllTasks(catalog),
  };
}

function pickPublicCatalog(modelCatalog = {}) {
  // Only expose the real providers by default (spec names these three).
  return {
    nvidia: Array.isArray(modelCatalog.nvidia) ? modelCatalog.nvidia : [],
    openrouter: Array.isArray(modelCatalog.openrouter) ? modelCatalog.openrouter : [],
    openai: Array.isArray(modelCatalog.openai) ? modelCatalog.openai : [],
  };
}

export function buildSuggestionsForAllTasks(catalog = {}) {
  return {
    triage_notes: suggestModelForTask({ task: 'triage_notes', catalog }).suggestion,
    care_checklist: suggestModelForTask({ task: 'care_checklist', catalog }).suggestion,
    prescription_explainer: suggestModelForTask({ task: 'prescription_explainer', catalog }).suggestion,
  };
}

/**
 * Convenience helper for route handlers that already have a catalog loaded.
 * Kept synchronous so it can be used while assembling API responses.
 */
export function getSuggestions(catalog = {}) {
  return buildSuggestionsForAllTasks(catalog);
}

/**
 * Task-aware model suggestion.
 * Transparent heuristics over model ids/names; easy to replace later.
 */
export function suggestModelForTask({ task, catalog = {}, preferredProvider }) {
  const normalizedTask = normalizeTask(task);
  const providerOrder = preferredProvider
    ? [preferredProvider, ...REAL_PROVIDERS.filter((p) => p !== preferredProvider)]
    : [...REAL_PROVIDERS];

  const scored = [];
  for (const provider of providerOrder) {
    const models = Array.isArray(catalog[provider]) ? catalog[provider] : [];
    for (const m of models) {
      scored.push({
        provider,
        modelId: m.id,
        name: m.name || m.id,
        score: scoreModelForTask(m.id, provider, normalizedTask),
        reason: reasonForTask(normalizedTask),
      });
    }
  }

  // If no real models are cached, suggest a sensible default per provider/task.
  if (scored.length === 0) {
    const fallback = defaultModelForTask(normalizedTask, preferredProvider);
    return { task: normalizedTask, suggestion: fallback, alternatives: [] };
  }

  scored.sort((a, b) => b.score - a.score || a.provider.localeCompare(b.provider));
  return {
    task: normalizedTask,
    suggestion: scored[0],
    alternatives: scored.slice(1, 5),
  };
}

function defaultModelForTask(task, preferredProvider = 'nvidia') {
  const provider = REAL_PROVIDERS.includes(preferredProvider) ? preferredProvider : 'nvidia';
  const defaults = {
    nvidia: {
      triage_notes: 'meta/llama-3.1-70b-instruct',
      care_checklist: 'meta/llama-3.1-70b-instruct',
      prescription_explainer: 'meta/llama-3.1-8b-instruct',
    },
    openrouter: {
      triage_notes: 'meta-llama/llama-3.1-70b-instruct',
      care_checklist: 'meta-llama/llama-3.1-70b-instruct',
      prescription_explainer: 'meta-llama/llama-3.1-8b-instruct',
    },
    openai: {
      triage_notes: 'gpt-4o-mini',
      care_checklist: 'gpt-4o-mini',
      prescription_explainer: 'gpt-4o-mini',
    },
  };
  const modelId = defaults[provider]?.[task] || getProviderConfig(provider).defaultModel;
  return {
    provider,
    modelId,
    name: modelId,
    score: 0,
    reason: reasonForTask(task) + ' (default suggestion; refresh models for live catalog.)',
  };
}

function scoreModelForTask(modelId, provider, task) {
  const id = String(modelId).toLowerCase();
  let score = 0;

  // Prefer configured real providers slightly; availability matters in practice.
  if (provider === 'nvidia') score += isProviderConfigured('nvidia') ? 24 : 14;
  if (provider === 'openrouter') score += isProviderConfigured('openrouter') ? 22 : 13;
  if (provider === 'openai') score += isProviderConfigured('openai') ? 20 : 12;

  // General capability/quality heuristics.
  if (/gpt-4o|claude|llama-3\.(1|2|3)|qwen2\.5|mistral-large|deepseek|nemotron/.test(id)) score += 20;
  if (/70b|405b|large|pro/.test(id)) score += 10;
  if (/8b|7b|mini|small|nano|lite|3b/.test(id)) score += 5;

  // Task-specific nudges.
  if (task === 'triage_notes') {
    // Needs careful reasoning + structured output.
    if (/70b|large|gpt-4o|claude|llama-3\.1|nemotron/.test(id)) score += 14;
    if (/instruct|chat/.test(id)) score += 6;
  }
  if (task === 'care_checklist') {
    // Needs clear structure and practical instruction-following.
    if (/instruct|chat|gpt-4o|claude|llama-3/.test(id)) score += 12;
    if (/70b|large|8b|mini/.test(id)) score += 6;
  }
  if (task === 'prescription_explainer') {
    // Needs plain-language explanation and conservative instruction-following.
    if (/instruct|chat|gpt-4o|claude|llama-3|qwen/.test(id)) score += 14;
    if (/mini|8b|70b/.test(id)) score += 4;
  }

  // Penalize non-chat / non-text models.
  if (/embed|embedding|rerank|whisper|tts|guard|vision-only|image/.test(id)) score -= 100;
  return score;
}

function reasonForTask(task) {
  switch (task) {
    case 'triage_notes':
      return 'Prefers instruction-tuned models with strong reasoning for structured symptom summaries and red-flag questions (non-diagnostic).';
    case 'care_checklist':
      return 'Prefers instruction-following models that produce clear, practical step-by-step checklists.';
    case 'prescription_explainer':
      return 'Prefers instruction-following models that explain prescription schedules in plain language conservatively.';
    default:
      return 'Balanced general-purpose recommendation.';
  }
}

/**
 * Core inference function used by /api/ai/infer.
 * Accepts { provider, modelId, task, prompt, petContext }.
 * Returns { provider, modelId, reply, disclaimer, source }.
 */
export async function infer({ provider, modelId, task, prompt, petContext }) {
  const normalizedTask = normalizeTask(task);
  const selection = await getSelection();
  const requestedProvider = PROVIDERS[provider] ? provider : selection.provider;
  const cfg = getProviderConfig(requestedProvider);
  const requestedModel = modelId || (requestedProvider === selection.provider ? selection.modelId : '') || cfg.defaultModel;

  const userContent = buildUserPrompt(prompt, petContext, normalizedTask);
  const messages = [
    { role: 'system', content: buildSystemPrompt(normalizedTask) },
    { role: 'user', content: userContent },
  ];

  // Graceful fallback when provider is not configured.
  if (!isProviderConfigured(requestedProvider)) {
    const mockResult = await mock.chat({ model: 'vet-mock-triage', messages, task: normalizedTask });
    return {
      provider: 'mock',
      modelId: mockResult.model || 'vet-mock-triage',
      reply: mockResult.content,
      disclaimer: NON_DIAGNOSTIC_DISCLAIMER,
      source: 'fallback_mock',
      meta: {
        requestedProvider,
        requestedModel,
        reason: `${requestedProvider} is not configured (missing API key). Returned mock fallback.`,
        task: normalizedTask,
      },
    };
  }

  try {
    const p = getProvider(requestedProvider);
    const result = await p.chat({ model: requestedModel, messages, task: normalizedTask });
    return {
      provider: requestedProvider,
      modelId: result.model || requestedModel,
      reply: result.content,
      disclaimer: NON_DIAGNOSTIC_DISCLAIMER,
      source: 'live_api',
      meta: {
        task: normalizedTask,
        usage: result.usage || null,
      },
    };
  } catch (err) {
    // Graceful fallback on rate limit / provider errors (keeps app usable).
    const status = err?.status;
    const isRateLimited = status === 429;
    const mockResult = await mock.chat({ model: 'vet-mock-triage', messages, task: normalizedTask });
    return {
      provider: 'mock',
      modelId: mockResult.model || 'vet-mock-triage',
      reply:
        `${mockResult.content}\n\n` +
        `---\n` +
        `[Fallback notice] Live ${requestedProvider} request failed${status ? ` (HTTP ${status})` : ''}: ${err?.message || 'unknown error'}. ` +
        `Showing demo fallback response.`,
      disclaimer: NON_DIAGNOSTIC_DISCLAIMER,
      source: isRateLimited ? 'fallback_mock_rate_limited' : 'fallback_mock_error',
      meta: {
        requestedProvider,
        requestedModel,
        reason: err?.message || 'Provider request failed',
        status: status || null,
        task: normalizedTask,
      },
    };
  }
}

function buildUserPrompt(prompt, petContext, task) {
  const parts = [];
  if (petContext && typeof petContext === 'object') {
    const safe = sanitizePetContext(petContext);
    const lines = Object.entries(safe)
      .filter(([, v]) => v !== undefined && v !== null && String(v).trim() !== '')
      .map(([k, v]) => `- ${k}: ${v}`);
    if (lines.length > 0) {
      parts.push('Pet context:');
      parts.push(lines.join('\n'));
      parts.push('');
    }
  }
  parts.push('Owner request:');
  parts.push(String(prompt || '').trim() || '(no prompt provided)');
  // Small nudge for structured outputs per task.
  if (task === 'triage_notes') {
    parts.push('\nPlease format the response with clear headings: Summary, Observed signs, Red flags, Questions to ask the vet, What to do now.');
  } else if (task === 'care_checklist') {
    parts.push('\nPlease format the response as a practical checklist with sections (Daily care, Feeding/hydration, Medications/supplies if mentioned, Monitoring, When to contact the vet).');
  } else if (task === 'prescription_explainer') {
    parts.push('\nPlease format the response with: Plain-language explanation, Schedule/table if helpful, Common safety reminders, Questions to confirm with the prescribing vet.');
  }
  return parts.join('\n');
}

function sanitizePetContext(petContext) {
  // Only pass through expected, non-sensitive fields. Avoid dumping arbitrary objects / secrets.
  const allowed = [
    'name', 'species', 'breed', 'age', 'weight', 'sex', 'symptoms', 'conditions', 'medications', 'notes', 'allergies',
    // Selected prescription/history record context (when provided by the UI).
    'recordType', 'recordMedication', 'recordDosage', 'recordSchedule', 'recordInstructions',
    'recordVisitSummary', 'recordStatus', 'recordDate', 'recordPrescribedBy', 'recordClinic'
  ];
  const out = {};
  for (const key of allowed) {
    if (petContext[key] === undefined || petContext[key] === null) continue;
    const val = String(petContext[key]).replace(/[\u0000-\u001F\u007F]/g, ' ').trim().slice(0, 300);
    if (val) out[key] = val;
  }
  return out;
}

export function buildSystemPrompt(task) {
  const normalized = normalizeTask(task);
  const base = [
    'You are a veterinary assistant for a pet-owner app.',
    NON_DIAGNOSTIC_DISCLAIMER,
    'Be clear, calm, and practical. Use plain language.',
    'Do not guess or invent diagnoses, dosages, or treatment plans.',
    'When medication is involved, be conservative and advise confirming instructions with the prescribing veterinarian.',
    'If critical information is missing, ask a brief follow-up question.',
  ];

  const taskLines = {
    triage_notes:
      'Task: triage_notes. Help organize reported symptoms and history into structured notes, list possible red flags to watch for, and suggest what to tell/ask a veterinarian. Do not diagnose.',
    care_checklist:
      'Task: care_checklist. Create a safe, practical daily care/follow-up checklist (feeding, hydration, activity, monitoring, when to contact a vet) based on the owner input. Do not diagnose.',
    prescription_explainer:
      'Task: prescription_explainer. Explain prescription instructions in plain language, including schedule clarity and safety reminders. Do not prescribe or change dosing; defer to the prescribing vet for any changes.',
  };

  return [...base, taskLines[normalized] || taskLines.triage_notes].join(' ');
}

/**
 * Chat helper used by /api/ai/chat.
 * Supports optional pet/record context and preserves multi-turn messages when possible.
 * Returns { content, provider, model, task, disclaimer, source, meta }.
 */
export async function runChat({ messages, task = 'triage_notes', provider, model, petContext = null, recordContext = null }) {
  const active = await getSelection();
  const selectedProvider = PROVIDERS[provider] ? provider : active.provider;
  const selectedModel = model || (selectedProvider === active.provider ? active.modelId : getProviderConfig(selectedProvider).defaultModel);
  const normalizedTask = normalizeTask(task);

  // Merge record context into pet context so the model can reference the selected item.
  const mergedContext = mergePetAndRecordContext(petContext, recordContext);

  // For single-turn or fallback scenarios, use infer() for consistent fallback/disclaimer behavior.
  const lastUser = [...(messages || [])].reverse().find((m) => m.role === 'user')?.content || '';
  const inferred = await infer({
    provider: selectedProvider,
    modelId: selectedModel,
    task: normalizedTask,
    prompt: lastUser,
    petContext: mergedContext,
  });

  // If the caller passed a multi-turn conversation and the provider is live, do a direct call
  // so context is preserved (while still enforcing the same system prompt).
  if (inferred.source === 'live_api' && Array.isArray(messages) && messages.length > 1) {
    const system = buildSystemPrompt(normalizedTask);
    const contextBlock = buildContextBlock(mergedContext);
    const finalMessages = [
      { role: 'system', content: system + (contextBlock ? '\n\n' + contextBlock : '') },
      ...messages,
    ];
    const p = getProvider(selectedProvider);
    try {
      const result = await p.chat({ model: selectedModel, messages: finalMessages, task: normalizedTask });
      return {
        ...result,
        provider: selectedProvider,
        model: result.model || selectedModel,
        task: normalizedTask,
        disclaimer: NON_DIAGNOSTIC_DISCLAIMER,
        source: 'live_api',
      };
    } catch (err) {
      // Fall back gracefully (rate limits / provider errors).
      const status = err?.status;
      const isRateLimited = status === 429;
      const mockResult = await mock.chat({ model: 'vet-mock-triage', messages: finalMessages, task: normalizedTask });
      return {
        content:
          `${mockResult.content}\n\n---\n[Fallback notice] Live ${selectedProvider} request failed${status ? ` (HTTP ${status})` : ''}: ${err?.message || 'unknown error'}. Showing demo fallback response.`,
        provider: 'mock',
        model: mockResult.model || 'vet-mock-triage',
        task: normalizedTask,
        disclaimer: NON_DIAGNOSTIC_DISCLAIMER,
        source: isRateLimited ? 'fallback_mock_rate_limited' : 'fallback_mock_error',
        meta: { requestedProvider: selectedProvider, requestedModel: selectedModel, reason: err?.message || 'Provider request failed', status: status || null },
      };
    }
  }

  return {
    content: inferred.reply,
    provider: inferred.provider,
    model: inferred.modelId,
    task: normalizedTask,
    disclaimer: inferred.disclaimer,
    source: inferred.source,
    meta: inferred.meta,
  };
}

function mergePetAndRecordContext(petContext, recordContext) {
  const base = (petContext && typeof petContext === 'object') ? { ...petContext } : {};
  if (recordContext && typeof recordContext === 'object') {
    // Flatten a selected prescription/history record into context for the model.
    const r = recordContext;
    if (r.entryType) base.recordType = r.entryType;
    if (r.medication) base.recordMedication = r.medication;
    if (r.dosage) base.recordDosage = r.dosage;
    if (r.schedule) base.recordSchedule = r.schedule;
    if (r.instructions) base.recordInstructions = r.instructions;
    if (r.visitSummary) base.recordVisitSummary = r.visitSummary;
    if (r.status) base.recordStatus = r.status;
    if (r.date) base.recordDate = r.date;
    if (r.prescribedBy) base.recordPrescribedBy = r.prescribedBy;
    if (r.clinic) base.recordClinic = r.clinic;
  }
  return Object.keys(base).length ? base : null;
}

function buildContextBlock(context) {
  if (!context || typeof context !== 'object') return '';
  const lines = Object.entries(context)
    .filter(([, v]) => v !== undefined && v !== null && String(v).trim() !== '')
    .map(([k, v]) => `- ${k}: ${String(v).slice(0, 500)}`);
  if (lines.length === 0) return '';
  return 'Active context (use when relevant):\n' + lines.join('\n');
}
