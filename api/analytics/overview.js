/**
 * GET /api/analytics/overview
 * Private, server-authorized analytics data endpoint.
 */
'use strict';

const { json } = require('../_lib/http');
const { hasAdminCsrfHeader, secretConfigured } = require('../_lib/auth');
const { databaseConfigured, getActiveAdminSession, verifyAdminCsrfToken } = require('../_lib/admin-session');
const { getOverview } = require('../_lib/aggregate');

module.exports = async function handler(req, res) {
  if (req.method !== 'GET') return json(res, 405, { error: 'Method not allowed' });
  if (!secretConfigured() || !databaseConfigured()) {
    return json(res, 503, { error: 'Analytics authentication is not configured' });
  }
  if (!hasAdminCsrfHeader(req)) return json(res, 403, { error: 'Forbidden' });
  let session;
  try {
    session = await getActiveAdminSession(req);
  } catch (_) {
    return json(res, 503, { error: 'Unable to verify administrator session.' });
  }
  if (!session || !verifyAdminCsrfToken(req, session.csrfToken)) {
    return json(res, 401, { error: 'Unauthorized' });
  }

  try {
    const data = await getOverview(req.query || {});
    return json(res, 200, data);
  } catch (err) {
    return json(res, err.status || 502, { error: 'Unable to load analytics' });
  }
};
