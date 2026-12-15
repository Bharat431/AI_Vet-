/**
 * Server-side security/HTTP helpers.
 * - Keeps error responses clean (no stack traces / secrets)
 * - Provides small utilities for client IP extraction and safe JSON parsing
 */

export function getClientIp(request) {
  // Best-effort for local/dev and common proxy setups.
  const xf = request.headers.get('x-forwarded-for');
  if (xf) return xf.split(',')[0].trim().slice(0, 120) || 'unknown';
  const xr = request.headers.get('x-real-ip');
  if (xr) return xr.trim().slice(0, 120) || 'unknown';
  return 'local';
}

export async function readJsonBody(request, { maxBytes = 64 * 1024 } = {}) {
  // Limit body size to reduce abuse / oversized payloads.
  const contentLength = request.headers.get('content-length');
  if (contentLength && Number(contentLength) > maxBytes) {
    const err = new Error('Request body is too large.');
    err.status = 413;
    throw err;
  }
  const text = await request.text();
  if (text.length > maxBytes) {
    const err = new Error('Request body is too large.');
    err.status = 413;
    throw err;
  }
  if (!text) return {};
  try {
    return JSON.parse(text);
  } catch {
    const err = new Error('Invalid JSON body.');
    err.status = 400;
    throw err;
  }
}

export function jsonError(message, status = 400, extra = {}, headers = {}) {
  return Response.json(
    { error: message, ...extra },
    { status, headers }
  );
}

export function jsonOk(data, status = 200, headers = {}) {
  return Response.json(data, { status, headers });
}

export function safeErrorMessage(err, fallback = 'Request failed.') {
  // Never leak internal stack traces or provider secrets, but do surface
  // provider/session errors so the user gets an actionable message.
  const clean = (value) => String(value || '')
    .replace(/[\u0000-\u001F\u007F]/g, ' ')
    .replace(/(sk-|nvapi-|gsk_)[A-Za-z0-9._-]+/gi, '$1[redacted]')
    .trim()
    .slice(0, 500);

  if (err?.publicMessage) return clean(err.publicMessage);
  if (err?.status === 429) return clean(err.message) || 'Too many requests. Please try again later.';
  if (err?.code === 'provider_error' || err?.code === 'provider_not_configured' || err?.code === 'rate_limited') {
    return clean(err.message) || fallback;
  }
  if (err?.status && err.status >= 400 && err.status < 500) return clean(err.message) || fallback;
  return fallback;
}
