/**
 * Lightweight in-memory rate limiter (per server instance).
 * Suitable for local/dev and small single-instance deployments.
 * For multi-instance production, back this with Redis.
 */

const buckets = globalThis.__aivetRateBuckets || new Map();
globalThis.__aivetRateBuckets = buckets;

function now() { return Date.now(); }

export function checkRateLimit(key, { limit, windowMs }) {
  const t = now();
  const entry = buckets.get(key);
  if (!entry || entry.resetAt <= t) {
    const next = { count: 1, resetAt: t + windowMs };
    buckets.set(key, next);
    return { ok: true, remaining: limit - 1, resetAt: next.resetAt, limit };
  }
  if (entry.count >= limit) {
    return { ok: false, remaining: 0, resetAt: entry.resetAt, limit, retryAfterSec: Math.max(1, Math.ceil((entry.resetAt - t) / 1000)) };
  }
  entry.count += 1;
  return { ok: true, remaining: Math.max(0, limit - entry.count), resetAt: entry.resetAt, limit };
}

export function rateLimitHeaders(result) {
  const headers = {
    'X-RateLimit-Limit': String(result.limit),
    'X-RateLimit-Remaining': String(result.remaining),
    'X-RateLimit-Reset': String(Math.ceil(result.resetAt / 1000)),
  };
  if (!result.ok && result.retryAfterSec) headers['Retry-After'] = String(result.retryAfterSec);
  return headers;
}

export function rateLimitError(result, message = 'Too many requests. Please slow down and try again.') {
  return {
    status: 429,
    body: { error: message, code: 'rate_limited', retryAfterSec: result.retryAfterSec || 1 },
    headers: rateLimitHeaders(result),
  };
}
