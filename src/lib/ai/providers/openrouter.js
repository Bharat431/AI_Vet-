import { listOpenAICompatibleModels, chatOpenAICompatible } from './openaiCompatible';

const provider = 'openrouter';

export function getOpenRouterConfig() {
  return {
    baseUrl: process.env.OPENROUTER_BASE_URL || 'https://openrouter.ai/api/v1',
    apiKey: process.env.OPENROUTER_API_KEY || '',
    defaultModel: process.env.OPENROUTER_DEFAULT_MODEL || 'meta-llama/llama-3.1-70b-instruct',
  };
}

const CURATED_OPENROUTER_MODELS = [
  { id: 'openrouter/free', name: 'OpenRouter Free Router', provider },
  { id: 'nvidia/nemotron-3-super-120b-a12b:free', name: 'NVIDIA Nemotron 3 Super 120B A12B (free)', provider },
  { id: 'nvidia/nemotron-3.5-lightning:free', name: 'NVIDIA Nemotron 3.5 Lightning (free)', provider },
  { id: 'google/gemma-4-26b-a4b-it:free', name: 'Google Gemma 4 26B A4B IT (free)', provider },
  { id: 'meta/muse-ember-1.1:free', name: 'Meta Muse Ember 1.1 (free)', provider },
];

export async function listModels() {
  const { baseUrl, apiKey } = getOpenRouterConfig();
  const extraHeaders = {
    'HTTP-Referer': process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3000',
    'X-Title': process.env.NEXT_PUBLIC_APP_NAME || 'AI Vet Task',
  };
  if (!apiKey) {
    return { models: CURATED_OPENROUTER_MODELS, warning: 'OPENROUTER_API_KEY not configured; showing curated working OpenRouter models.', source: 'curated' };
  }
  try {
    const live = await listOpenAICompatibleModels({ baseUrl, apiKey, provider, extraHeaders });
    const liveModels = Array.isArray(live.models) ? live.models : [];
    const seen = new Set(liveModels.map((m) => m.id));
    const merged = [...liveModels, ...CURATED_OPENROUTER_MODELS.filter((m) => !seen.has(m.id))];
    return { models: merged, source: 'live+curated', warning: live.warning || null };
  } catch (err) {
    return { models: CURATED_OPENROUTER_MODELS, warning: `OpenRouter model fetch failed (${err?.message || 'unknown error'}); using curated catalog.`, source: 'curated' };
  }
}

export async function chat({ model, messages, temperature, maxTokens }) {
  const { baseUrl, apiKey, defaultModel } = getOpenRouterConfig();
  const extraHeaders = {
    'HTTP-Referer': process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3000',
    'X-Title': process.env.NEXT_PUBLIC_APP_NAME || 'AI Vet Task',
  };
  return chatOpenAICompatible({
    baseUrl,
    apiKey,
    model: model || defaultModel,
    messages,
    temperature,
    maxTokens,
    extraHeaders,
    provider,
  });
}
