/**
 * GET /api/admin/session
 * Reports server-authoritative admin session state and the session CSRF token.
 */
'use strict';

const { json } = require('../_lib/http');
const { secretConfigured, setupTokenConfigured, hasAdminCsrfHeader } = require('../_lib/auth');
const {
  databaseConfigured, hasAdminAccount, getActiveAdminSession,
} = require('../_lib/admin-session');

module.exports = async function handler(req, res) {
  if (req.method !== 'GET') return json(res, 405, { error: 'Method not allowed' });
  if (!hasAdminCsrfHeader(req)) return json(res, 403, { error: 'Forbidden' });
  const configured = secretConfigured() && databaseConfigured();
  let needsSetup = false;
  let session = null;
  if (configured) {
    try {
      needsSetup = !(await hasAdminAccount());
      session = await getActiveAdminSession(req);
    } catch (_) {
      return json(res, 503, { error: 'Unable to verify administrator session.' });
    }
  }
  return json(res, 200, {
    authenticated: Boolean(session),
    configured,
    needsSetup,
    setupAllowed: needsSetup && setupTokenConfigured(),
    identity: session ? { email: session.email, username: session.username } : null,
    csrfToken: session ? session.csrfToken : null,
  });
};
