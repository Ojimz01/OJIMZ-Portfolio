/**
 * POST /api/admin/login
 * Verifies the admin password server-side and issues a signed HttpOnly cookie.
 */
'use strict';

const { json, readJson, sameOrigin } = require('../_lib/http');
const {
  verifyPassword, signAdminToken, sessionCookie, isSecureRequest,
  secretConfigured, hasAdminCsrfHeader,
} = require('../_lib/auth');
const { checkRateLimit } = require('../_lib/db');
const { clientHash } = require('../_lib/http');

module.exports = async function handler(req, res) {
  if (req.method !== 'POST') return json(res, 405, { error: 'Method not allowed' });
  if (!sameOrigin(req) || !hasAdminCsrfHeader(req)) return json(res, 403, { error: 'Forbidden' });
  if (!secretConfigured()) return json(res, 503, { error: 'Analytics authentication is not configured' });

  const allowed = await checkRateLimit(`admin-login:${clientHash(req)}`, 8, 900).catch(() => false);
  if (!allowed) return json(res, 429, { error: 'Too many sign-in attempts. Try again later.' });

  let body;
  try {
    body = await readJson(req);
  } catch (_) {
    return json(res, 400, { error: 'Invalid request' });
  }
  const password = typeof body.password === 'string' ? body.password : '';
  if (!(await verifyPassword(password))) {
    return json(res, 401, { error: 'Invalid credentials' });
  }

  const token = await signAdminToken();
  res.setHeader('set-cookie', sessionCookie(token, undefined, isSecureRequest(req)));
  return json(res, 200, { ok: true });
};
