/**
 * Node-runtime admin authentication helpers (re-exports Edge-safe token utils).
 */
'use strict';

const crypto = require('crypto');
const tokenUtils = require('./admin-token');

/** Constant-time verification against scrypt hash (or server-side plain fallback). */
async function verifyPassword(password) {
  if (typeof password !== 'string' || !password) return false;
  const storedHash = process.env.ANALYTICS_ADMIN_PASSWORD_HASH || '';
  if (storedHash) {
    const parts = storedHash.split('$');
    if (parts.length !== 6 || parts[0] !== 'scrypt') return false;
    const [, N, r, p, salt, expected] = parts;
    try {
      const expectedBuf = Buffer.from(expected, 'hex');
      const actual = await new Promise((resolve, reject) => {
        crypto.scrypt(
          password,
          Buffer.from(salt, 'hex'),
          expectedBuf.length,
          { N: Number(N), r: Number(r), p: Number(p) },
          (err, derived) => err ? reject(err) : resolve(derived)
        );
      });
      return actual.length === expectedBuf.length && crypto.timingSafeEqual(actual, expectedBuf);
    } catch (_) {
      return false;
    }
  }
  const plain = process.env.ANALYTICS_ADMIN_PASSWORD || '';
  if (!plain) return false;
  const a = Buffer.from(password);
  const b = Buffer.from(plain);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

module.exports = { ...tokenUtils, verifyPassword };
