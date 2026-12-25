/**
 * POST /api/admin/logout
 * Revokes the database session and clears the HttpOnly cookie.
 */
'use strict';

const { json, sameOriginStrict } = require('../_lib/http');
const {
  clearCookie, isSecureRequest, hasAdminCsrfHeader,
} = require('../_lib/auth');
const { getActiveAdminSession, revokeAdminSession, hasValidAdminCsrf } = require('../_lib/admin-session');

module.exports = async function handler(req, res) {
  if (req.method !== 'POST') return json(res, 405, { error: 'Method not allowed' });
  if (!sameOriginStrict(req) || !hasAdminCsrfHeader(req)) return json(res, 403, { error: 'Forbidden' });
  let session;
  try {
    session = await getActiveAdminSession(req);
  } catch (_) {
    return json(res, 503, { error: 'Unable to sign out. Please try again.' });
  }
  if (!session || !hasValidAdminCsrf(req, session.csrfToken)) {
    return json(res, 403, { error: 'Forbidden' });
  }
  try {
    await revokeAdminSession(session.sid);
  } catch (_) {
    return json(res, 503, { error: 'Unable to sign out. Please try again.' });
  }
  res.setHeader('set-cookie', clearCookie(isSecureRequest(req)));
  return json(res, 200, { ok: true });
};
