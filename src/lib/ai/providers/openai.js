import { listOpenAICompatibleModels, chatOpenAICompatible } from './openaiCompatible';

const provider = 'openai';

export function getOpenAIConfig() {
  return {
    baseUrl: process.env.OPENAI_BASE_URL || 'https://api.openai.com/v1',
    apiKey: process.env.OPENAI_API_KEY || '',
    defaultModel: process.env.OPENAI_DEFAULT_MODEL || 'gpt-4o-mini',
  };
}

export async function listModels() {
  const { baseUrl, apiKey } = getOpenAIConfig();
  return listOpenAICompatibleModels({ baseUrl, apiKey, provider });
}

export async function chat({ model, messages, temperature, maxTokens }) {
  const { baseUrl, apiKey, defaultModel } = getOpenAIConfig();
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
