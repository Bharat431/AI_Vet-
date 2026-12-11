import crypto from 'crypto';

const COOKIE_NAME = 'aivet_session';
const SESSION_TTL_SECONDS = 60 * 60 * 24 * 7; // 7 days

function getSecret() {
  // Demo-only secret. In production set AUTH_SECRET to a long random value.
  return process.env.AUTH_SECRET || 'dev-insecure-secret-change-me';
}

function base64url(input) {
  return Buffer.from(input).toString('base64url');
}

function unbase64url(input) {
  return Buffer.from(input, 'base64url').toString('utf8');
}

function sign(payloadB64) {
  return crypto.createHmac('sha256', getSecret()).update(payloadB64).digest('base64url');
}

export function createSessionToken(user) {
  const payload = {
    sub: user.id,
    email: user.email,
    name: user.name,
    exp: Math.floor(Date.now() / 1000) + SESSION_TTL_SECONDS,
  };
  const payloadB64 = base64url(JSON.stringify(payload));
  const sig = sign(payloadB64);
  return `${payloadB64}.${sig}`;
}

export function verifySessionToken(token) {
  if (!token || typeof token !== 'string' || !token.includes('.')) return null;
  const [payloadB64, sig] = token.split('.');
  if (!payloadB64 || !sig) return null;
  const expected = sign(payloadB64);
  // Timing-safe compare
  const a = Buffer.from(sig);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  try {
    const payload = JSON.parse(unbase64url(payloadB64));
    if (!payload?.sub || !payload?.exp) return null;
    if (payload.exp < Math.floor(Date.now() / 1000)) return null;
    return payload;
  } catch {
    return null;
  }
}

export function hashPassword(password) {
  // Simple salted scrypt hash for demo/local use.
  // For production use a vetted auth library (NextAuth, Lucia, etc.) and a dedicated user store.
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(String(password), salt, 64).toString('hex');
  return `scrypt:${salt}:${derived}`;
}

export function verifyPassword(password, stored) {
  if (!stored || typeof stored !== 'string') return false;
  const [scheme, salt, hash] = stored.split(':');
  if (scheme !== 'scrypt' || !salt || !hash) return false;
  const derived = crypto.scryptSync(String(password), salt, 64);
  const hashBuf = Buffer.from(hash, 'hex');
  if (hashBuf.length !== derived.length) return false;
  return crypto.timingSafeEqual(hashBuf, derived);
}

export function getSessionCookieName() {
  return COOKIE_NAME;
}

function getRequestProtocol(request) {
  if (!request) return '';
  let urlProtocol = '';
  try {
    const url = new URL(request.url);
    urlProtocol = url.protocol.replace(':', '').toLowerCase();
    const host = url.hostname.toLowerCase();
    // Never trust a proxy header to force Secure on a loopback HTTP request.
    if (host === 'localhost' || host === '127.0.0.1' || host === '::1') return urlProtocol;
  } catch {
    return '';
  }
  // Honor reverse-proxy headers so HTTPS deployments behind a proxy still get
  // a Secure cookie. Direct requests fall back to the request URL protocol.
  const forwarded = request.headers?.get?.('x-forwarded-proto');
  if (forwarded) return String(forwarded).split(',')[0].trim().toLowerCase();
  return urlProtocol;
}

export function isSecureRequest(request) {
  return getRequestProtocol(request) === 'https';
}

export function getSessionCookieOptions(request) {
  // Only mark the cookie Secure when the current request is actually HTTPS.
  // Setting Secure on http://localhost makes browsers silently drop the cookie,
  // which leaves the user stuck on the login screen.
  return {
    httpOnly: true,
    sameSite: 'lax',
    secure: isSecureRequest(request),
    path: '/',
    maxAge: SESSION_TTL_SECONDS,
  };
}
