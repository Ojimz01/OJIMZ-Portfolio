/**
 * GET /api/admin/session
 * Reports whether the current request carries a valid admin session cookie.
 */
'use strict';

const { json } = require('../_lib/http');
const { isAuthenticated, secretConfigured, hasAdminCsrfHeader } = require('../_lib/auth');

module.exports = async function handler(req, res) {
  if (req.method !== 'GET') return json(res, 405, { error: 'Method not allowed' });
  if (!hasAdminCsrfHeader(req)) return json(res, 403, { error: 'Forbidden' });
  const configured = secretConfigured();
  const authenticated = configured && (await isAuthenticated(req));
  return json(res, 200, { authenticated, configured });
};
