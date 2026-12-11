/**
 * Tiny in-memory TTL cache (per server instance).
 * Used for model catalogs and other read-mostly data.
 */

const store = globalThis.__aivetCache || new Map();
globalThis.__aivetCache = store;

export function cacheGet(key) {
  const entry = store.get(key);
  if (!entry) return null;
  if (entry.expiresAt <= Date.now()) {
    // Keep stale value available for stale-if-error fallback via cacheGetStale.
    return null;
  }
  return entry.value;
}

export function cacheGetStale(key) {
  const entry = store.get(key);
  return entry ? { value: entry.value, expiresAt: entry.expiresAt, stale: entry.expiresAt <= Date.now() } : null;
}

export function cacheSet(key, value, ttlMs) {
  store.set(key, { value, expiresAt: Date.now() + ttlMs });
  return value;
}

export function cacheDelete(key) {
  store.delete(key);
}

export function cacheDeleteByPrefix(prefix) {
  for (const k of store.keys()) {
    if (k.startsWith(prefix)) store.delete(k);
  }
}
