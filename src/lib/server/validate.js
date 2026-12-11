/**
 * Small validation/sanitization helpers for API payloads.
 * Keep rules strict and predictable; return clear 400 errors.
 */

export function isPlainObject(value) {
  return !!value && typeof value === 'object' && !Array.isArray(value);
}

export function asTrimmedString(value, { max = 200, allowEmpty = true } = {}) {
  if (value === undefined || value === null) return allowEmpty ? '' : null;
  if (typeof value !== 'string') return null;
  const s = value.trim();
  if (!allowEmpty && !s) return null;
  if (s.length > max) return s.slice(0, max);
  return s;
}

export function asEmail(value) {
  const s = asTrimmedString(value, { max: 254, allowEmpty: false });
  if (s === null) return null;
  const email = s.toLowerCase();
  // Conservative email check (good enough for demo validation).
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return null;
  return email;
}

export function asEnum(value, allowed, fallback = null) {
  const s = asTrimmedString(value, { max: 50, allowEmpty: false });
  if (s === null) return fallback;
  return allowed.includes(s) ? s : fallback;
}

export function asNumberOrEmpty(value, { min = -Infinity, max = Infinity } = {}) {
  if (value === '' || value === undefined || value === null) return '';
  const n = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(n)) return null;
  if (n < min || n > max) return null;
  return n;
}

export function asDateString(value, { allowEmpty = true } = {}) {
  const s = asTrimmedString(value, { max: 20, allowEmpty });
  if (s === null) return null;
  if (s === '') return '';
  // YYYY-MM-DD
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return null;
  const d = new Date(`${s}T00:00:00Z`);
  if (Number.isNaN(d.getTime())) return null;
  return s;
}

export function asTimeString(value, { allowEmpty = true } = {}) {
  const s = asTrimmedString(value, { max: 10, allowEmpty });
  if (s === null) return null;
  if (s === '') return '';
  // HH:MM (24h)
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(s)) return null;
  return s;
}

export function pickObject(value) {
  return isPlainObject(value) ? value : {};
}

export function limitText(value, max) {
  return String(value ?? '').slice(0, max);
}
