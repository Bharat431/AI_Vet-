import { asEnum, asTrimmedString, isPlainObject } from '@/lib/server/validate';

const ROLES = ['user', 'assistant'];
const PROVIDERS = ['nvidia', 'openrouter', 'groq', 'openai'];
const TASKS = ['triage_notes', 'care_checklist', 'prescription_explainer'];
const MAX_MESSAGES = 80;
const MAX_CONTENT = 6000;

export const CHAT_HISTORY_MAX_BODY = 512 * 1024;

function cleanTimestamp(value) {
  const text = asTrimmedString(value, { max: 40, allowEmpty: true });
  if (!text) return new Date().toISOString();
  const date = new Date(text);
  return Number.isNaN(date.getTime()) ? new Date().toISOString() : date.toISOString();
}

export function sanitizeChatMessages(value) {
  if (!Array.isArray(value)) return [];
  const messages = [];
  for (const item of value) {
    if (!isPlainObject(item)) continue;
    const role = asEnum(item.role, ROLES, null);
    const content = asTrimmedString(item.content, { max: MAX_CONTENT, allowEmpty: false });
    if (!role || !content) continue;
    const message = { role, content, ts: cleanTimestamp(item.ts) };
    if (isPlainObject(item.meta)) {
      const meta = {
        provider: asTrimmedString(item.meta.provider, { max: 40, allowEmpty: true }),
        model: asTrimmedString(item.meta.model, { max: 120, allowEmpty: true }),
        source: asTrimmedString(item.meta.source, { max: 40, allowEmpty: true }),
      };
      if (meta.provider || meta.model || meta.source) message.meta = meta;
    }
    messages.push(message);
  }
  return messages.slice(-MAX_MESSAGES);
}

export function deriveChatTitle(messages) {
  const firstUser = messages.find((m) => m.role === 'user')?.content || '';
  const headline = firstUser.split('\n\nAttached record context')[0].replace(/\s+/g, ' ').trim();
  return headline.slice(0, 70) || 'New chat';
}

export function sanitizeChatMeta(body = {}, fallback = {}) {
  return {
    provider: asEnum(body.provider, PROVIDERS, fallback.provider || 'openrouter'),
    model: asTrimmedString(body.modelId || body.model, { max: 120, allowEmpty: true }),
    task: asEnum(body.task, TASKS, fallback.task || 'triage_notes'),
    selectedPetId: asTrimmedString(body.selectedPetId, { max: 80, allowEmpty: true }),
  };
}
