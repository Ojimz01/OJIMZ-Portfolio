/**
 * POST /api/admin/login
 * Verifies email/username + scrypt password against the single admin account
 * and issues a DB-backed, HttpOnly signed session cookie.
 */
'use strict';

const { json, readJson, sameOriginStrict, clientHash } = require('../_lib/http');
const {
  secretConfigured, signAdminToken, sessionCookie, isSecureRequest,
  hasAdminCsrfHeader, csrfToken, SESSION_TTL_SECONDS,
  normalizeIdentifier, verifyPasswordHash, dummyPasswordVerify, identifierHash,
} = require('../_lib/auth');
const {
  databaseConfigured, getAdminAccount, createAdminSession,
} = require('../_lib/admin-session');
const db = require('../_lib/db');

module.exports = async function handler(req, res) {
  if (req.method !== 'POST') return json(res, 405, { error: 'Method not allowed' });
  if (!sameOriginStrict(req) || !hasAdminCsrfHeader(req)) return json(res, 403, { error: 'Forbidden' });
  if (!secretConfigured() || !databaseConfigured()) {
    return json(res, 503, { error: 'Analytics authentication is not configured.' });
  }

  let body;
  try { body = await readJson(req); } catch (_) {
    return json(res, 400, { error: 'Invalid request' });
  }
  const identifier = normalizeIdentifier(body.identifier ?? body.email ?? body.username);
  const password = typeof body.password === 'string' ? body.password : '';
  if (!identifier || !password) {
    return json(res, 401, { error: 'Invalid credentials' });
  }

  let byClient;
  let byAccount;
  let rateLimitStage = 'client';
  try {
    byClient = await db.checkRateLimit(`admin-login:${clientHash(req)}`, 8, 900);
    rateLimitStage = 'account';
    byAccount = await db.checkRateLimit(`admin-login-id:${identifierHash(identifier.value)}`, 5, 900);
  } catch (error) {
    let storage;
    let diagnosticCode = null;
    try {
      storage = await db.inspectRateLimitStorage();
    } catch (diagnosticError) {
      diagnosticCode = db.safeDatabaseErrorCode(diagnosticError);
    }
    console.error(JSON.stringify({
      event: 'admin_login_rate_limit_failure',
      stage: rateLimitStage,
      sqlState: db.safeDatabaseErrorCode(error),
      storage: storage || null,
      diagnosticSqlState: diagnosticCode,
    }));
    return json(res, 503, { error: 'Unable to check sign-in rate limits.' });
  }
  if (!byClient || !byAccount) {
    return json(res, 429, { error: 'Too many sign-in attempts. Try again later.' });
  }

  let account;
  try { account = await getAdminAccount(); } catch (_) {
    return json(res, 502, { error: 'Unable to verify credentials.' });
  }
  if (!account || (identifier.kind === 'email' ? account.email !== identifier.value : account.username !== identifier.value)) {
    await dummyPasswordVerify(password);
    return json(res, 401, { error: 'Invalid credentials' });
  }
  if (!(await verifyPasswordHash(password, account.password_hash))) {
    return json(res, 401, { error: 'Invalid credentials' });
  }

  const ver = Number(account.credential_version);
  const sid = await createAdminSession(account.id, ver, SESSION_TTL_SECONDS);
  const token = await signAdminToken(Date.now(), SESSION_TTL_SECONDS, { sid, ver });
  res.setHeader('set-cookie', sessionCookie(token, undefined, isSecureRequest(req)));
  return json(res, 200, {
    ok: true,
    identity: { email: account.email, username: account.username },
    csrfToken: await csrfToken(sid),
  });
};
