/**
 * POST /api/admin/logout
 */
'use strict';

const { json, sameOrigin } = require('../_lib/http');
const { clearCookie, isSecureRequest, hasAdminCsrfHeader } = require('../_lib/auth');

module.exports = async function handler(req, res) {
  if (req.method !== 'POST') return json(res, 405, { error: 'Method not allowed' });
  if (!sameOrigin(req) || !hasAdminCsrfHeader(req)) return json(res, 403, { error: 'Forbidden' });
  res.setHeader('set-cookie', clearCookie(isSecureRequest(req)));
  return json(res, 200, { ok: true });
};
