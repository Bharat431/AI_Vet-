/**
 * Shared helpers for OpenAI-compatible chat/completions providers.
 * NVIDIA NIM and OpenRouter both expose OpenAI-style endpoints.
 *
 * Security note: API keys are passed in from server-side provider modules only.
 */

// Free hosted models can take longer than 15s to respond; keep enough headroom
// for chat completions while still failing deterministically on stalled providers.
export async function fetchJson(url, options = {}, timeoutMs = 60000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, { ...options, signal: controller.signal });
    const text = await res.text();
    let data = null;
    try { data = text ? JSON.parse(text) : null; } catch { data = { raw: text }; }
    if (!res.ok) {
      const message = data?.error?.message || data?.message || `Request failed (${res.status})`;
      const err = new Error(message);
      err.status = res.status;
      err.data = data;
      throw err;
    }
    return data;
  } finally {
    clearTimeout(timer);
  }
}

export function normalizeModel(item, provider) {
  // Accepts a variety of model list shapes and returns a consistent object.
  const id = item?.id || item?.name || item?.model || '';
  if (!id) return null;
  return {
    id,
    name: item?.name || item?.id || id,
    provider,
    description: item?.description || '',
    contextLength: item?.context_length || item?.contextLength || null,
  };
}

export async function listOpenAICompatibleModels({ baseUrl, apiKey, provider, extraHeaders = {} }) {
  if (!apiKey) {
    return { models: [], warning: `${provider} API key not configured`, source: 'missing_key' };
  }
  const url = `${baseUrl.replace(/\/$/, '')}/models`;
  const data = await fetchJson(url, {
    method: 'GET',
    headers: {
      'Authorization': `Bearer ${apiKey}`,
      ...extraHeaders,
    },
  });
  const items = Array.isArray(data?.data) ? data.data : Array.isArray(data?.models) ? data.models : [];
  const models = items.map((m) => normalizeModel(m, provider)).filter(Boolean);
  return { models, source: 'live' };
}

export async function chatOpenAICompatible({
  baseUrl,
  apiKey,
  model,
  messages,
  temperature = 0.3,
  // Free routers may pick reasoning models; leave enough budget for the final answer.
  maxTokens = 4096,
  extraHeaders = {},
  provider,
  timeoutMs = 120000,
}) {
  if (!apiKey) {
    const err = new Error(`${provider} API key not configured`);
    err.status = 400;
    throw err;
  }
  const url = `${baseUrl.replace(/\/$/, '')}/chat/completions`;
  const data = await fetchJson(url, {
    method: 'POST',
    headers: {
      'Authorization': `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
      ...extraHeaders,
    },
    body: JSON.stringify({
      model,
      messages,
      temperature,
      max_tokens: maxTokens,
      stream: false,
    }),
  }, timeoutMs);

  const ch = data?.choices?.[0] || {};
  const message = ch.message || {};
  const rawContent = message.content;
  let content = '';
  if (typeof rawContent === 'string') {
    content = rawContent;
  } else if (Array.isArray(rawContent)) {
    content = rawContent
      .map((part) => (typeof part === 'string' ? part : (part?.text || part?.content || '')))
      .join('\n');
  }

  if (!String(content).trim()) {
    const ranOutOfBudget = ch?.finish_reason === 'length' || ch?.native_finish_reason === 'length';
    const err = new Error(ranOutOfBudget
      ? 'The provider used its token budget before returning a final answer. Try again or choose a different model.'
      : 'The provider returned an empty answer. Try again or choose a different model.');
    err.status = 502;
    err.code = 'empty_provider_response';
    throw err;
  }

  return {
    content: String(content),
    model: data?.model || model,
    provider,
    usage: data?.usage || null,
    id: data?.id || null,
  };
}
