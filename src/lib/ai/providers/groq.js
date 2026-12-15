import { listOpenAICompatibleModels, chatOpenAICompatible } from './openaiCompatible';

const provider = 'groq';

const CURATED_GROQ_MODELS = [
  { id: 'llama-3.3-70b-versatile', name: 'Llama 3.3 70B Versatile (Groq)', provider },
  { id: 'llama-3.1-8b-instant', name: 'Llama 3.1 8B Instant (Groq)', provider },
  { id: 'gemma2-9b-it', name: 'Gemma 2 9B IT (Groq)', provider },
];

export function getGroqConfig() {
  return {
    baseUrl: process.env.GROQ_BASE_URL || 'https://api.groq.com/openai/v1',
    apiKey: process.env.GROQ_API_KEY || '',
    defaultModel: process.env.GROQ_DEFAULT_MODEL || 'llama-3.3-70b-versatile',
  };
}

export async function listModels() {
  const { baseUrl, apiKey } = getGroqConfig();
  if (!apiKey) return { models: CURATED_GROQ_MODELS, warning: 'GROQ_API_KEY not configured; showing curated Groq models.', source: 'curated' };
  try {
    const live = await listOpenAICompatibleModels({ baseUrl, apiKey, provider });
    const liveModels = Array.isArray(live.models) ? live.models : [];
    const seen = new Set(liveModels.map((m) => m.id));
    return { models: [...liveModels, ...CURATED_GROQ_MODELS.filter((m) => !seen.has(m.id))], source: 'live+curated' };
  } catch (err) {
    return { models: CURATED_GROQ_MODELS, warning: `Groq model fetch failed (${err?.message || 'unknown error'}); using curated catalog.`, source: 'curated' };
  }
}

export async function chat({ model, messages, temperature, maxTokens }) {
  const { baseUrl, apiKey, defaultModel } = getGroqConfig();
  return chatOpenAICompatible({ baseUrl, apiKey, model: model || defaultModel, messages, temperature, maxTokens, provider });
}
