import * as nvidia from './providers/nvidia';
import * as openrouter from './providers/openrouter';
import * as openai from './providers/openai';
import * as groq from './providers/groq';
import { getSettings, updateSettings } from '@/lib/data';
import { cacheGet, cacheGetStale, cacheSet } from '@/lib/server/cache';

/**
 * AI service facade (server-only).
 *
 * Responsibilities:
 * - Provider registry (NVIDIA NIM / OpenRouter / Groq / OpenAI, all real APIs)
 * - Model catalog refresh + caching (local settings.json)
 * - Task-aware model suggestions for veterinary features
 * - Active selection persistence ({ provider, modelId, task })
 * - Inference with a safe non-diagnostic system prompt and clear provider errors
 * - No mock provider and no fake/model-less fallback responses
 *
 * Security: API keys are read from process.env inside provider modules.
 * This module must only be imported by server code (route handlers / server libs).
 */

// Only real, server-configured providers are exposed. There is intentionally no mock provider.
const PROVIDERS = { nvidia, openrouter, openai, groq };
const REAL_PROVIDERS = ['nvidia', 'openrouter', 'openai', 'groq'];
const PUBLIC_PROVIDERS = ['nvidia', 'openrouter']; // primary real providers for UI
const MODEL_CACHE_TTL_MS = Math.max(60_000, Number(process.env.AI_MODEL_CACHE_TTL_MS || 10 * 60 * 1000));

// Guaranteed working / requested models surfaced in selectors even if live catalog misses them.
const PINNED_MODELS = {
  openrouter: [
    { id: 'openrouter/free', name: 'OpenRouter Free Router' },
    { id: 'nvidia/nemotron-3-super-120b-a12b:free', name: 'NVIDIA Nemotron 3 Super 120B A12B (free)' },
    { id: 'nvidia/nemotron-3.5-lightning:free', name: 'NVIDIA Nemotron 3.5 Lightning (free)' },
    { id: 'google/gemma-4-26b-a4b-it:free', name: 'Google Gemma 4 26B A4B IT (free)' },
    { id: 'meta/muse-ember-1.1:free', name: 'Meta Muse Ember 1.1 (free)' },
  ],
  nvidia: [
    { id: 'meta/llama-3.1-70b-instruct', name: 'Meta Llama 3.1 70B Instruct' },
    { id: 'nvidia/nemotron-3.5-lightning-30b-a3b', name: 'NVIDIA Nemotron 3.5 Lightning 30B A3B' },
    { id: 'nvidia/nemotron-3.5-bolt-e4b', name: 'NVIDIA Nemotron 3.5 Bolt E4B' },
  ],
};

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
  return PROVIDERS[name] || PROVIDERS[preferredDefaultProvider()];
}

export function listProviderNames() {
  return Object.keys(PROVIDERS);
}

/** Safe, key-free provider status used by status/settings routes. */
export function getProviderStatus() {
  return REAL_PROVIDERS.reduce((acc, name) => {
    const cfg = getProviderConfig(name);
    const configured = isProviderConfigured(name);
    acc[name] = {
      configured,
      status: configured ? 'Configured' : 'Missing API key',
      hasKey: Boolean(cfg.apiKey),
      baseUrl: cfg.baseUrl,
      defaultModel: cfg.defaultModel,
    };
    return acc;
  }, {});
}

export function getProviderConfig(provider) {
  switch (provider) {
    case 'nvidia': return nvidia.getNvidiaConfig();
    case 'openrouter': return openrouter.getOpenRouterConfig();
    case 'openai': return openai.getOpenAIConfig();
    case 'groq': return groq.getGroqConfig();
    default: return { baseUrl: '', apiKey: '', defaultModel: '' };
  }
}

export function isProviderConfigured(provider) {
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
function preferredDefaultProvider() {
  const env = process.env.AI_DEFAULT_PROVIDER;
  if (env && PROVIDERS[env] && env !== 'mock') return env;
  if (isProviderConfigured('openrouter')) return 'openrouter';
  if (isProviderConfigured('groq')) return 'groq';
  if (isProviderConfigured('nvidia')) return 'nvidia';
  // keep a real provider as default in UI; status endpoint will show missing key if not configured
  return 'openrouter';
}

export async function getSelection() {
  const settings = await getSettings();
  const ai = settings.ai || {};
  let provider = PROVIDERS[ai.activeProvider] ? ai.activeProvider : preferredDefaultProvider();
  // Never surface mock as the active/default provider in the product UI.
  if (provider === 'mock') provider = preferredDefaultProvider();
  const cfg = getProviderConfig(provider);
  const task = normalizeTask(ai.activeTask || 'triage_notes');
  let modelId = ai.activeModel || '';
  // Ignore legacy demo/mock model IDs and missing values.
  if (!modelId || /^vet-mock/i.test(modelId)) {
    modelId = PINNED_MODELS[provider]?.[0]?.id || cfg.defaultModel || '';
  }
  return { provider, modelId, task };
}

export async function setSelection({ provider, modelId, task }) {
  const nextProvider = (PROVIDERS[provider] && provider !== 'mock') ? provider : preferredDefaultProvider();
  const cfg = getProviderConfig(nextProvider);
  const nextModel = (modelId && !/^vet-mock/i.test(modelId))
    ? modelId
    : (cfg.defaultModel || PINNED_MODELS[nextProvider]?.[0]?.id || '');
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
 * Refresh model catalogs. For provider='all' (default) refreshes every real provider.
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
    ok: true,
    refreshedAt: settings.ai.lastRefreshedAt,
    catalog,
    catalogMeta: settings.ai.catalogMeta || {},
    lastRefreshedAt: settings.ai.lastRefreshedAt,
    suggestions: buildSuggestionsForAllTasks(catalog),
    selection: await getSelection(),
    providers: getProviderStatus(),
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

  const isEmpty = PUBLIC_PROVIDERS.every((p) => !Array.isArray(catalog[p]) || catalog[p].length === 0);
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
    providers: getProviderStatus(),
    suggestions: buildSuggestionsForAllTasks(catalog),
  };
}

function mergePinned(provider, models = []) {
  const pinned = (PINNED_MODELS[provider] || []).map((m) => ({ ...m, provider, pinned: true, source: 'pinned' }));
  const seen = new Set();
  const out = [];
  for (const m of [...pinned, ...models]) {
    const id = m?.id;
    if (!id || seen.has(id)) continue;
    seen.add(id);
    out.push({ ...m, provider, name: m.name || m.id });
  }
  // keep pinned at top, rest follow
  const pinnedIds = new Set(pinned.map((m) => m.id));
  return out.sort((a,b) => (pinnedIds.has(b.id) - pinnedIds.has(a.id)) || (a.name||a.id).localeCompare(b.name||b.id));
}

function pickPublicCatalog(modelCatalog = {}) {
  // Expose real providers used by the product UI; pin requested working models.
  return {
    nvidia: mergePinned('nvidia', Array.isArray(modelCatalog.nvidia) ? modelCatalog.nvidia : []),
    openrouter: mergePinned('openrouter', Array.isArray(modelCatalog.openrouter) ? modelCatalog.openrouter : []),
    groq: Array.isArray(modelCatalog.groq) ? mergePinned('groq', modelCatalog.groq) : [],
    openai: Array.isArray(modelCatalog.openai) ? mergePinned('openai', modelCatalog.openai) : [],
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
  // Prefer providers that are actually configured; keep real-provider UI focus.
  const base = PUBLIC_PROVIDERS.filter((p) => isProviderConfigured(p));
  const configuredFirst = base.length ? [...base, ...PUBLIC_PROVIDERS.filter((p)=>!base.includes(p))] : [...PUBLIC_PROVIDERS];
  const providerOrder = preferredProvider
    ? [preferredProvider, ...configuredFirst.filter((p) => p !== preferredProvider)]
    : configuredFirst;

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

function defaultModelForTask(task, preferredProvider = 'openrouter') {
  const provider = REAL_PROVIDERS.includes(preferredProvider) ? preferredProvider : (isProviderConfigured('openrouter') ? 'openrouter' : 'nvidia');
  const defaults = {
    openrouter: {
      triage_notes: 'nvidia/nemotron-3-super-120b-a12b:free',
      care_checklist: 'google/gemma-4-26b-a4b-it:free',
      prescription_explainer: 'openrouter/free',
    },
    nvidia: {
      triage_notes: 'meta/llama-3.1-70b-instruct',
      care_checklist: 'nvidia/nemotron-3.5-lightning-30b-a3b',
      prescription_explainer: 'nvidia/nemotron-3.5-bolt-e4b',
    },
    groq: {
      triage_notes: 'llama-3.3-70b-versatile',
      care_checklist: 'llama-3.1-8b-instant',
      prescription_explainer: 'gemma2-9b-it',
    },
    openai: {
      triage_notes: 'gpt-4o-mini',
      care_checklist: 'gpt-4o-mini',
      prescription_explainer: 'gpt-4o-mini',
    },
  };
  const modelId = defaults[provider]?.[task] || getProviderConfig(provider).defaultModel || PINNED_MODELS[provider]?.[0]?.id;
  const modelName = (PINNED_MODELS[provider] || []).find((m)=>m.id===modelId)?.name || modelId;
  return {
    provider,
    modelId,
    name: modelName,
    score: 0,
    reason: reasonForTask(task) + ' (recommended working model.)',
  };
}

function scoreModelForTask(modelId, provider, task) {
  const id = String(modelId).toLowerCase();
  let score = 0;

  // Prefer configured real providers slightly; availability matters in practice.
  if (provider === 'openrouter') score += isProviderConfigured('openrouter') ? 28 : 14;
  if (provider === 'nvidia') score += isProviderConfigured('nvidia') ? 26 : 13;
  if (provider === 'openai') score += isProviderConfigured('openai') ? 18 : 8;
  // Strongly prefer requested working models.
  const pinnedIds = new Set((PINNED_MODELS[provider]||[]).map(m=>m.id));
  if (pinnedIds.has(String(modelId))) score += 40;

  // General capability/quality heuristics.
  if (/gpt-4o|claude|llama-3\.(1|2|3)|qwen2\.5|mistral-large|deepseek|nemotron/.test(id)) score += 20;
  if (/70b|405b|large|pro|versatile|bolt|super/.test(id)) score += 10;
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

  // Clear error when provider is not configured (no mock fallback).
  if (!isProviderConfigured(requestedProvider)) {
    const err = new Error(`${requestedProvider} API key is not configured. Add the key to .env.local (NVIDIA_API_KEY / OPENROUTER_API_KEY) and restart the server.`);
    err.status = 400;
    err.code = 'provider_not_configured';
    err.meta = { requestedProvider, requestedModel, task: normalizedTask };
    throw err;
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
    // Surface real provider errors clearly (no mock fallback).
    const status = err?.status || 500;
    const msg = err?.message || 'Provider request failed';
    const wrapped = new Error(`Live ${requestedProvider} request failed${status ? ` (HTTP ${status})` : ''}: ${msg}`);
    wrapped.status = status;
    wrapped.code = status === 429 ? 'rate_limited' : 'provider_error';
    wrapped.meta = { requestedProvider, requestedModel, task: normalizedTask, reason: msg };
    throw wrapped;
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
    'ownerName', 'name', 'category', 'species', 'breed', 'age', 'weight', 'sex', 'symptoms', 'conditions', 'medications', 'notes', 'allergies',
    'appointmentDate', 'appointmentTime', 'appointmentReason', 'appointmentStatus', 'appointmentClinic', 'appointmentNotes',
    'appointmentsSummary', 'allPetsSummary', 'prescriptionsSummary',
    // Selected prescription/history record context (when provided by the UI).
    'recordType', 'recordMedication', 'recordDosage', 'recordSchedule', 'recordInstructions',
    'recordVisitSummary', 'recordStatus', 'recordDate', 'recordPrescribedBy', 'recordClinic'
  ];
  const out = {};
  for (const key of allowed) {
    if (petContext[key] === undefined || petContext[key] === null) continue;
    const val = String(petContext[key]).replace(/[\u0000-\u001F\u007F]/g, ' ').trim().slice(0, 8000);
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
    'Use the provided pet/owner/appointment/prescription context as the source of truth.',
    'When the user asks about a pet, their pet, appointments, checkups, or care, explicitly include: the pet profile details (name, category/species, breed, age, weight, allergies, notes), the appointment date and time (and reason/status) for that pet when available, and the owner name.',
    'If multiple pets exist and the question is ambiguous, list each pet with those details clearly.',
    'If critical information is missing, state what is missing and ask a brief follow-up question.',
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
  const conversation = Array.isArray(messages) ? messages : [];

  // Merge record context into pet context so the model can reference the selected item.
  const mergedContext = mergePetAndRecordContext(petContext, recordContext);

  // Single-turn requests reuse infer() for consistent task formatting and disclaimers.
  if (conversation.length <= 1) {
    const lastUser = [...conversation].reverse().find((m) => m.role === 'user')?.content || '';
    const inferred = await infer({
      provider: selectedProvider,
      modelId: selectedModel,
      task: normalizedTask,
      prompt: lastUser,
      petContext: mergedContext,
    });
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

  // Multi-turn: one direct live call with the full system context, preserving history.
  if (!isProviderConfigured(selectedProvider)) {
    const err = new Error(`${selectedProvider} API key is not configured. Add the key to .env.local and restart the server.`);
    err.status = 400;
    err.code = 'provider_not_configured';
    err.meta = { requestedProvider: selectedProvider, requestedModel: selectedModel, task: normalizedTask };
    throw err;
  }

  const system = buildSystemPrompt(normalizedTask);
  const contextBlock = buildContextBlock(mergedContext);
  const finalMessages = [
    { role: 'system', content: system + (contextBlock ? '\n\n' + contextBlock : '') },
    ...conversation,
  ];

  try {
    const p = getProvider(selectedProvider);
    const result = await p.chat({ model: selectedModel, messages: finalMessages, task: normalizedTask });
    return {
      ...result,
      provider: selectedProvider,
      model: result.model || selectedModel,
      task: normalizedTask,
      disclaimer: NON_DIAGNOSTIC_DISCLAIMER,
      source: 'live_api',
      meta: { ...(result.meta || {}), task: normalizedTask, usage: result.usage || null },
    };
  } catch (err) {
    // Surface real provider failures; never substitute a mock answer.
    const status = err?.status || 500;
    const wrapped = new Error(`Live ${selectedProvider} request failed${status ? ` (HTTP ${status})` : ''}: ${err?.message || 'unknown error'}`);
    wrapped.status = status;
    wrapped.code = status === 429 ? 'rate_limited' : 'provider_error';
    wrapped.meta = { requestedProvider: selectedProvider, requestedModel: selectedModel, reason: err?.message || 'Provider request failed' };
    throw wrapped;
  }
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
    .map(([k, v]) => `- ${k}: ${String(v).slice(0, 8000)}`);
  if (lines.length === 0) return '';
  return 'Active context (use when relevant):\n' + lines.join('\n');
}
