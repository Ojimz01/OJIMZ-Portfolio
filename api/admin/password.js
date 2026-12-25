/**
 * POST /api/admin/password
 * Changes the admin password, invalidates other sessions and reissues the current cookie.
 */
'use strict';

const { json, readJson, sameOriginStrict, clientHash } = require('../_lib/http');
const {
  hasAdminCsrfHeader, hashPassword, verifyPasswordHash,
  dummyPasswordVerify, validatePasswordStrength, signAdminToken,
  sessionCookie, isSecureRequest, csrfToken, SESSION_TTL_SECONDS,
} = require('../_lib/auth');
const {
  getActiveAdminSession, getAdminAccount, updateAdminPassword, hasValidAdminCsrf,
} = require('../_lib/admin-session');
const { checkRateLimit } = require('../_lib/db');

module.exports = async function handler(req, res) {
  if (req.method !== 'POST') return json(res, 405, { error: 'Method not allowed' });
  if (!sameOriginStrict(req) || !hasAdminCsrfHeader(req)) return json(res, 403, { error: 'Forbidden' });
  let session;
  try {
    session = await getActiveAdminSession(req);
  } catch (_) {
    return json(res, 503, { error: 'Unable to verify administrator session.' });
  }
  if (!session || !hasValidAdminCsrf(req, session.csrfToken)) {
    return json(res, 403, { error: 'Forbidden' });
  }

  let allowed;
  try {
    allowed = await checkRateLimit(`admin-password:${clientHash(req)}`, 5, 900);
  } catch (_) {
    return json(res, 503, { error: 'Unable to check password change rate limits.' });
  }
  if (!allowed) return json(res, 429, { error: 'Too many password change attempts. Try again later.' });

  let body;
  try { body = await readJson(req); } catch (_) {
    return json(res, 400, { error: 'Invalid request' });
  }
  const currentPassword = typeof body.currentPassword === 'string' ? body.currentPassword : '';
  const newPassword = typeof body.newPassword === 'string' ? body.newPassword : '';

  let account;
  try { account = await getAdminAccount(); } catch (_) {
    return json(res, 502, { error: 'Unable to update password.' });
  }
  if (!account || !(await verifyPasswordHash(currentPassword, account.password_hash))) {
    await dummyPasswordVerify(currentPassword);
    return json(res, 401, { error: 'Current password is incorrect.' });
  }
  const strengthError = validatePasswordStrength(newPassword, `${account.email} ${account.username}`);
  if (strengthError) return json(res, 400, { error: strengthError });
  if (await verifyPasswordHash(newPassword, account.password_hash)) {
    return json(res, 400, { error: 'Choose a different password from your current one.' });
  }
  if (body.confirmPassword !== undefined && body.confirmPassword !== newPassword) {
    return json(res, 400, { error: 'Passwords do not match.' });
  }

  let version;
  try {
    const newHash = await hashPassword(newPassword);
    version = await updateAdminPassword(account.id, session.sid, newHash);
  } catch (_) {
    return json(res, 502, { error: 'Unable to update password.' });
  }
  const token = await signAdminToken(Date.now(), SESSION_TTL_SECONDS, { sid: session.sid, ver: version });
  res.setHeader('set-cookie', sessionCookie(token, undefined, isSecureRequest(req)));
  return json(res, 200, { ok: true, csrfToken: await csrfToken(session.sid) });
};
