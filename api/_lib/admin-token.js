/**
 * Edge + Node compatible admin session token helpers.
 * Web Crypto HMAC-SHA256 signed cookies. No Node built-ins.
 */

const COOKIE_NAME = 'ojimz_admin';
const SESSION_TTL_SECONDS = 12 * 60 * 60;
const ADMIN_SUBJECT = 'ojimz-portfolio-admin';

function secret() {
  return process.env.ANALYTICS_SESSION_SECRET || '';
}

function secretConfigured() {
  return secret().length >= 32;
}

function b64urlEncode(bytes) {
  let binary = '';
  for (const b of bytes) binary += String.fromCharCode(b);
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function b64urlDecode(str) {
  const padded = str.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - str.length % 4) % 4);
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

async function hmacKey(purpose) {
  return crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(`ojimz-analytics-v1|${purpose}|${secret()}`),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign', 'verify']
  );
}

/** Stable, non-reversible anonymous visitor identifier derived from a client random UUID. */
async function hashVisitorId(clientAnonId) {
  const key = await hmacKey('visitor');
  const sig = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(clientAnonId));
  return Array.from(new Uint8Array(sig), (b) => b.toString(16).padStart(2, '0')).join('');
}

/** Opaque, server-signed session identifier. */
async function makeSessionId(visitorId, issuedAt = Date.now()) {
  const key = await hmacKey('session');
  const nonce = crypto.getRandomValues(new Uint8Array(16));
  const payload = `${visitorId.slice(0, 16)}.${issuedAt}.${b64urlEncode(nonce)}`;
  const sig = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(payload));
  return `${payload}.${b64urlEncode(new Uint8Array(sig)).slice(0, 22)}`;
}

function verifySessionId(sessionId, visitorId) {
  if (typeof sessionId !== 'string') return false;
  const parts = sessionId.split('.');
  if (parts.length !== 4) return false;
  const [prefix, issuedAt, nonce, sig] = parts;
  if (prefix !== visitorId.slice(0, 16)) return false;
  const issued = Number(issuedAt);
  if (!Number.isFinite(issued) || issued > Date.now() + 60000 || issued < Date.now() - 7 * 86400000) return false;
  return /^[A-Za-z0-9_-]{22}$/.test(nonce) && /^[A-Za-z0-9_-]{22}$/.test(sig);
}

async function signAdminToken(now = Date.now(), ttl = SESSION_TTL_SECONDS) {
  if (!secretConfigured()) throw new Error('ANALYTICS_SESSION_SECRET is not configured');
  const payload = b64urlEncode(new TextEncoder().encode(JSON.stringify({
    sub: ADMIN_SUBJECT,
    iat: Math.floor(now / 1000),
    exp: Math.floor(now / 1000) + ttl,
    nonce: b64urlEncode(crypto.getRandomValues(new Uint8Array(8))),
  })));
  const key = await hmacKey('admin-cookie');
  const sig = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(payload));
  return `${payload}.${b64urlEncode(new Uint8Array(sig))}`;
}

async function verifyAdminToken(token) {
  if (!token || typeof token !== 'string' || !secretConfigured()) return false;
  const parts = token.split('.');
  if (parts.length !== 2) return false;
  const [payload, sig] = parts;
  try {
    const key = await hmacKey('admin-cookie');
    const ok = await crypto.subtle.verify(
      'HMAC',
      key,
      b64urlDecode(sig),
      new TextEncoder().encode(payload)
    );
    if (!ok) return false;
    const data = JSON.parse(new TextDecoder().decode(b64urlDecode(payload)));
    return data.sub === ADMIN_SUBJECT && Number(data.exp) > Date.now() / 1000;
  } catch (_) {
    return false;
  }
}

function parseCookies(cookieHeader = '') {
  const out = {};
  for (const part of cookieHeader.split(';')) {
    const idx = part.indexOf('=');
    if (idx < 0) continue;
    const key = part.slice(0, idx).trim();
    const value = part.slice(idx + 1).trim();
    try { out[key] = decodeURIComponent(value); } catch (_) { out[key] = value; }
  }
  return out;
}

function getCookie(req, name = COOKIE_NAME) {
  return parseCookies(req.headers?.cookie || '')[name] || null;
}

async function isAuthenticated(req) {
  return verifyAdminToken(getCookie(req));
}

function sessionCookie(token, maxAge = SESSION_TTL_SECONDS, secure = true) {
  const flags = [
    `${COOKIE_NAME}=${encodeURIComponent(token)}`,
    'Path=/',
    'HttpOnly',
    'SameSite=Strict',
    `Max-Age=${maxAge}`,
  ];
  if (secure) flags.push('Secure');
  return flags.join('; ');
}

function clearCookie(secure = true) {
  const flags = [`${COOKIE_NAME}=`, 'Path=/', 'HttpOnly', 'SameSite=Strict', 'Max-Age=0'];
  if (secure) flags.push('Secure');
  return flags.join('; ');
}

function isSecureRequest(req) {
  if (process.env.ANALYTICS_COOKIE_SECURE === 'false') return false;
  if (process.env.NODE_ENV === 'development' && !req.headers['x-forwarded-proto']) return false;
  return true;
}

function hasAdminCsrfHeader(req) {
  return (req.headers['x-ojimz-admin'] || '') === '1';
}

module.exports = {
  COOKIE_NAME,
  SESSION_TTL_SECONDS,
  secretConfigured,
  hashVisitorId,
  makeSessionId,
  verifySessionId,
  signAdminToken,
  verifyAdminToken,
  parseCookies,
  getCookie,
  isAuthenticated,
  sessionCookie,
  clearCookie,
  isSecureRequest,
  hasAdminCsrfHeader,
};
