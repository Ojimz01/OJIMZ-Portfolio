/**
 * Node-runtime admin authentication helpers.
 * Re-exports Edge-safe token utilities and adds scrypt password hashing,
 * strong-password validation and server-authorized setup token checks.
 */
'use strict';

const crypto = require('crypto');
const { safeEqual } = require('./http');
const tokenUtils = require('./admin-token');

const SCRYPT_N = 16384;
const SCRYPT_R = 8;
const SCRYPT_P = 1;
const KEY_LENGTH = 32;

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const USERNAME_RE = /^[a-z0-9][a-z0-9_.-]{2,31}$/;
const WEAK_PATTERNS = [
  'password', 'qwerty', '123456', 'letmein', 'welcome',
  'admin123', 'iloveyou', 'monkey', 'football', 'dragon',
];

function scryptAsync(password, salt, keylen = KEY_LENGTH) {
  return new Promise((resolve, reject) => {
    crypto.scrypt(password, salt, keylen, { N: SCRYPT_N, r: SCRYPT_R, p: SCRYPT_P },
      (err, derived) => err ? reject(err) : resolve(derived));
  });
}

async function hashPassword(password) {
  if (typeof password !== 'string' || password.length < 12) {
    throw new Error('Password is too weak');
  }
  const salt = crypto.randomBytes(16);
  const derived = await scryptAsync(password, salt);
  return `scrypt$${SCRYPT_N}$${SCRYPT_R}$${SCRYPT_P}$${salt.toString('hex')}$${derived.toString('hex')}`;
}

/** Constant-time verification against a stored scrypt hash. */
async function verifyPasswordHash(password, storedHash) {
  if (typeof password !== 'string' || typeof storedHash !== 'string' || !password) return false;
  const parts = storedHash.split('$');
  if (parts.length !== 6 || parts[0] !== 'scrypt') return false;
  const [, N, r, p, salt, expected] = parts;
  try {
    const expectedBuf = Buffer.from(expected, 'hex');
    if (expectedBuf.length < 16 || expectedBuf.length > 128) return false;
    const n = Number(N), rr = Number(r), pp = Number(p);
    if (!Number.isInteger(n) || !Number.isInteger(rr) || !Number.isInteger(pp)) return false;
    if (n < 16384 || n > 65536 || rr < 1 || rr > 32 || pp < 1 || pp > 8) return false;
    const saltBuf = Buffer.from(salt, 'hex');
    if (saltBuf.length < 8 || saltBuf.length > 64) return false;
    const actual = await scryptAsync(password, saltBuf, expectedBuf.length);
    return actual.length === expectedBuf.length && crypto.timingSafeEqual(actual, expectedBuf);
  } catch (_) {
    return false;
  }
}

/** Equalizes login timing when the identifier does not match an account. */
async function dummyPasswordVerify(password) {
  const fixedSalt = Buffer.from('0f1e2d3c4b5a69788796a5b4c3d2e1f0', 'hex');
  try { await scryptAsync(String(password || ''), fixedSalt); } catch (_) { /* ignore */ }
  return false;
}

function validatePasswordStrength(password, identity = '') {
  if (typeof password !== 'string') return 'Enter a password.';
  if (password.length < 12) return 'Password must be at least 12 characters.';
  if (password.length > 128) return 'Password must be at most 128 characters.';
  if (/[\u0000-\u001f\u007f]/.test(password)) return 'Password contains invalid characters.';
  if (!/[a-z]/.test(password)) return 'Include at least one lowercase letter.';
  if (!/[A-Z]/.test(password)) return 'Include at least one uppercase letter.';
  if (!/[0-9]/.test(password)) return 'Include at least one number.';
  if (!/[^A-Za-z0-9]/.test(password)) return 'Include at least one symbol.';
  const lower = password.toLowerCase();
  if (WEAK_PATTERNS.some((word) => lower.includes(word))) return 'Avoid common words and sequences.';
  const localPart = String(identity || '').toLowerCase().split('@')[0];
  if (localPart.length >= 3 && lower.includes(localPart)) return 'Do not include your email or username in the password.';
  return null;
}

function validateEmail(email) {
  if (typeof email !== 'string') return null;
  const clean = email.trim().toLowerCase();
  if (clean.length > 254 || !EMAIL_RE.test(clean)) return null;
  return clean;
}

function validateUsername(username) {
  if (typeof username !== 'string') return null;
  const clean = username.trim().toLowerCase();
  if (!USERNAME_RE.test(clean)) return null;
  return clean;
}

/** Accepts either an email address or a username. Returns { kind, value } or null. */
function normalizeIdentifier(identifier) {
  if (typeof identifier !== 'string') return null;
  const clean = identifier.trim().toLowerCase();
  if (!clean || clean.length > 254) return null;
  if (clean.includes('@')) {
    const email = validateEmail(clean);
    return email ? { kind: 'email', value: email } : null;
  }
  const username = validateUsername(clean);
  return username ? { kind: 'username', value: username } : null;
}

function setupTokenConfigured() {
  const token = process.env.ANALYTICS_SETUP_TOKEN || '';
  return token.length >= 32;
}

function verifySetupToken(candidate) {
  const expected = process.env.ANALYTICS_SETUP_TOKEN || '';
  if (expected.length < 32 || typeof candidate !== 'string' || !candidate) return false;
  return safeEqual(candidate.trim(), expected);
}

function identifierHash(identifier) {
  const secret = process.env.ANALYTICS_SESSION_SECRET || '';
  return crypto.createHmac('sha256', secret || 'no-secret')
    .update(String(identifier || '').toLowerCase())
    .digest('hex')
    .slice(0, 32);
}

module.exports = {
  ...tokenUtils,
  hashPassword,
  verifyPasswordHash,
  dummyPasswordVerify,
  validatePasswordStrength,
  validateEmail,
  validateUsername,
  normalizeIdentifier,
  setupTokenConfigured,
  verifySetupToken,
  identifierHash,
};
