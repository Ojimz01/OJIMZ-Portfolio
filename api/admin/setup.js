/**
 * POST /api/admin/setup
 * One-time, server-authorized creation of the single administrator account.
 * Requires ANALYTICS_SETUP_TOKEN in the environment and no existing account.
 */
'use strict';

const { json, readJson, sameOriginStrict, clientHash } = require('../_lib/http');
const {
  secretConfigured, setupTokenConfigured, verifySetupToken,
  hashPassword, validatePasswordStrength, validateEmail, validateUsername,
  signAdminToken, sessionCookie, isSecureRequest, hasAdminCsrfHeader,
  csrfToken, SESSION_TTL_SECONDS,
} = require('../_lib/auth');
const {
  databaseConfigured, hasAdminAccount, createAdminAccount, createAdminSession,
} = require('../_lib/admin-session');
const { checkRateLimit } = require('../_lib/db');

module.exports = async function handler(req, res) {
  if (req.method !== 'POST') return json(res, 405, { error: 'Method not allowed' });
  if (!sameOriginStrict(req) || !hasAdminCsrfHeader(req)) return json(res, 403, { error: 'Forbidden' });
  if (!secretConfigured() || !databaseConfigured() || !setupTokenConfigured()) {
    return json(res, 503, { error: 'Administrator setup is not available on this deployment.' });
  }

  let allowed;
  try {
    allowed = await checkRateLimit(`admin-setup:${clientHash(req)}`, 5, 900);
  } catch (_) {
    return json(res, 503, { error: 'Unable to check setup rate limits.' });
  }
  if (!allowed) return json(res, 429, { error: 'Too many setup attempts. Try again later.' });

  let body;
  try { body = await readJson(req); } catch (_) {
    return json(res, 400, { error: 'Invalid request' });
  }

  if (!verifySetupToken(body.setupToken)) {
    return json(res, 403, { error: 'Invalid setup authorization token.' });
  }
  let accountExists;
  try {
    accountExists = await hasAdminAccount();
  } catch (_) {
    return json(res, 503, { error: 'Unable to verify administrator setup status.' });
  }
  if (accountExists) {
    return json(res, 409, { error: 'An administrator account already exists. Setup is disabled.' });
  }

  const email = validateEmail(body.email);
  const username = validateUsername(body.username);
  if (!email) return json(res, 400, { error: 'Enter a valid email address.' });
  if (!username) return json(res, 400, {
    error: 'Username must be 3-32 characters: lowercase letters, numbers, dot, dash or underscore.',
  });
  const strengthError = validatePasswordStrength(body.password, `${email} ${username}`);
  if (strengthError) return json(res, 400, { error: strengthError });
  if (body.confirmPassword !== undefined && body.confirmPassword !== body.password) {
    return json(res, 400, { error: 'Passwords do not match.' });
  }

  let account;
  try {
    const passwordHash = await hashPassword(body.password);
    account = await createAdminAccount({ email, username, passwordHash });
  } catch (_) {
    return json(res, 502, { error: 'Unable to create administrator account.' });
  }
  if (!account) {
    return json(res, 409, { error: 'An administrator account already exists. Setup is disabled.' });
  }

  const sid = await createAdminSession(account.id, account.credential_version, SESSION_TTL_SECONDS);
  const token = await signAdminToken(Date.now(), SESSION_TTL_SECONDS, {
    sid, ver: account.credential_version,
  });
  res.setHeader('set-cookie', sessionCookie(token, undefined, isSecureRequest(req)));
  return json(res, 200, {
    ok: true,
    identity: { email: account.email, username: account.username },
    csrfToken: await csrfToken(sid),
  });
};
