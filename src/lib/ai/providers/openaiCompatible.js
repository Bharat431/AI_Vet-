/**
 * Shared helpers for OpenAI-compatible chat/completions providers.
 * NVIDIA NIM and OpenRouter both expose OpenAI-style endpoints.
 *
 * Security note: API keys are passed in from server-side provider modules only.
 */

export async function fetchJson(url, options = {}, timeoutMs = 15000) {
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
  maxTokens = 900,
  extraHeaders = {},
  provider,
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
  });

  const content = data?.choices?.[0]?.message?.content ?? '';
  return {
    content,
    model: data?.model || model,
    provider,
    usage: data?.usage || null,
    id: data?.id || null,
  };
}
