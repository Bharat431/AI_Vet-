import { listOpenAICompatibleModels, chatOpenAICompatible } from './openaiCompatible';

const provider = 'openrouter';

export function getOpenRouterConfig() {
  return {
    baseUrl: process.env.OPENROUTER_BASE_URL || 'https://openrouter.ai/api/v1',
    apiKey: process.env.OPENROUTER_API_KEY || '',
    defaultModel: process.env.OPENROUTER_DEFAULT_MODEL || 'meta-llama/llama-3.1-70b-instruct',
  };
}

export async function listModels() {
  const { baseUrl, apiKey } = getOpenRouterConfig();
  // OpenRouter recommends (but does not require) these headers for attribution.
  const extraHeaders = {
    'HTTP-Referer': process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3000',
    'X-Title': process.env.NEXT_PUBLIC_APP_NAME || 'AI Vet Task',
  };
  return listOpenAICompatibleModels({ baseUrl, apiKey, provider, extraHeaders });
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
