import { listOpenAICompatibleModels, chatOpenAICompatible } from './openaiCompatible';

/**
 * NVIDIA NIM (build.nvidia.com) provider adapter.
 * - Uses OpenAI-compatible endpoints.
 * - Model catalog: attempts live /v1/models fetch when key is configured,
 *   then merges/falls back to a curated list of known NVIDIA NIM chat models.
 *   This keeps the app usable even when model listing is unavailable.
 */

const provider = 'nvidia';

// Curated NVIDIA NIM model IDs (chat-capable). This is a safe fallback catalog.
const CURATED_NVIDIA_MODELS = [
  { id: 'meta/llama-3.1-70b-instruct', name: 'Meta Llama 3.1 70B Instruct (NVIDIA NIM)', provider },
  { id: 'nvidia/nemotron-3.5-lightning-30b-a3b', name: 'NVIDIA Nemotron 3.5 Lightning 30B A3B (NVIDIA NIM)', provider },
  { id: 'nvidia/nemotron-3.5-bolt-e4b', name: 'NVIDIA Nemotron 3.5 Bolt E4B (NVIDIA NIM)', provider },
  { id: 'meta/llama-3.1-8b-instruct', name: 'Llama 3.1 8B Instruct (NVIDIA NIM)', provider },
  { id: 'meta/llama-3.2-3b-instruct', name: 'Llama 3.2 3B Instruct (NVIDIA NIM)', provider },
  { id: 'mistralai/mistral-large-2-instruct', name: 'Mistral Large 2 Instruct (NVIDIA NIM)', provider },
  { id: 'mistralai/mixtral-8x22b-instruct-v0.1', name: 'Mixtral 8x22B Instruct (NVIDIA NIM)', provider },
  { id: 'google/gemma-2-27b-it', name: 'Gemma 2 27B IT (NVIDIA NIM)', provider },
  { id: 'nvidia/nemotron-4-340b-instruct', name: 'Nemotron-4 340B Instruct (NVIDIA NIM)', provider },
];

export function getNvidiaConfig() {
  return {
    baseUrl: process.env.NVIDIA_BASE_URL || 'https://integrate.api.nvidia.com/v1',
    apiKey: process.env.NVIDIA_API_KEY || '', // server-only
    defaultModel: process.env.NVIDIA_DEFAULT_MODEL || 'meta/llama-3.1-70b-instruct',
  };
}

export function getCuratedModels() {
  return CURATED_NVIDIA_MODELS.map((m) => ({ ...m }));
}

export async function listModels() {
  const { baseUrl, apiKey } = getNvidiaConfig();
  const curated = getCuratedModels();

  // No key: return curated catalog so the UI can still show/select NVIDIA models.
  if (!apiKey) {
    return {
      models: curated,
      warning: 'NVIDIA_API_KEY not configured; showing curated NVIDIA NIM model catalog (live refresh unavailable).',
      source: 'curated',
    };
  }

  // Try live fetch; fall back to curated on any error.
  try {
    const live = await listOpenAICompatibleModels({ baseUrl, apiKey, provider });
    const liveModels = Array.isArray(live.models) ? live.models : [];
    if (liveModels.length > 0) {
      // Merge: keep live models and append curated ones not present.
      const seen = new Set(liveModels.map((m) => m.id));
      const merged = [...liveModels, ...curated.filter((m) => !seen.has(m.id))];
      return { models: merged, source: 'live+curated' };
    }
    return { models: curated, warning: 'NVIDIA /v1/models returned no models; using curated catalog.', source: 'curated' };
  } catch (err) {
    return {
      models: curated,
      warning: `NVIDIA live model fetch failed (${err?.message || 'unknown error'}); using curated catalog.`,
      source: 'curated',
    };
  }
}

export async function chat({ model, messages, temperature, maxTokens }) {
  const { baseUrl, apiKey, defaultModel } = getNvidiaConfig();
  return chatOpenAICompatible({
    baseUrl,
    apiKey,
    model: model || defaultModel,
    messages,
    temperature,
    maxTokens,
    provider,
  });
}
