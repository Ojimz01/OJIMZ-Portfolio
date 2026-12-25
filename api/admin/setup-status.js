/**
 * GET /api/admin/setup-status
 * Public, non-sensitive readiness check for first-time administrator setup.
 */
'use strict';

const { json } = require('../_lib/http');
const { secretConfigured, setupTokenConfigured } = require('../_lib/auth');
const {
  databaseConfigured, hasAdminAccount, getActiveAdminSession,
} = require('../_lib/admin-session');

module.exports = async function handler(req, res) {
  if (req.method !== 'GET') return json(res, 405, { error: 'Method not allowed' });
  const configured = secretConfigured() && databaseConfigured();
  let needsSetup = false;
  let session = null;
  if (configured) {
    try {
      needsSetup = !(await hasAdminAccount());
      session = await getActiveAdminSession(req);
    } catch (_) {
      return json(res, 503, { error: 'Unable to check administrator setup status.' });
    }
  }
  return json(res, 200, {
    configured,
    databaseConfigured: databaseConfigured(),
    secretConfigured: secretConfigured(),
    needsSetup,
    setupAllowed: needsSetup && setupTokenConfigured(),
    authenticated: Boolean(session),
    identity: session ? { email: session.email, username: session.username } : null,
    csrfToken: session ? session.csrfToken : null,
  });
};
