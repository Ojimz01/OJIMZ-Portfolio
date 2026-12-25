/**
 * Database-backed admin account and session store.
 * Single-row admin account (id = 1) prevents public registration after setup.
 * Sessions are signed in the cookie (Edge-verifiable) AND revocable in Postgres.
 */
'use strict';

const crypto = require('crypto');
const db = require('./db');
const { parseAdminToken, csrfToken, getCookie } = require('./admin-token');
const { safeEqual, sameOriginStrict } = require('./http');

function databaseConfigured() {
  return Boolean(process.env.ANALYTICS_DATABASE_URL);
}

async function hasAdminAccount() {
  await db.ensureSchema();
  const rows = await db.sql('SELECT id FROM admin_accounts WHERE id = 1');
  return rows.length > 0;
}

async function getAdminAccount() {
  await db.ensureSchema();
  const rows = await db.sql(
    'SELECT id, email, username, password_hash, credential_version FROM admin_accounts WHERE id = 1'
  );
  return rows[0] || null;
}

async function createAdminAccount({ email, username, passwordHash }) {
  await db.ensureSchema();
  const rows = await db.sql(
    `INSERT INTO admin_accounts (id, email, username, password_hash, credential_version)
     VALUES (1, $1, $2, $3, 1)
     ON CONFLICT (id) DO NOTHING
     RETURNING id, email, username, credential_version`,
    [email, username, passwordHash]
  );
  return rows[0] || null;
}

async function createAdminSession(accountId, credentialVersion, ttlSeconds) {
  await db.ensureSchema();
  const sid = crypto.randomBytes(24).toString('base64url');
  await db.sql(
    `INSERT INTO admin_sessions (sid, account_id, credential_version, expires_at)
     VALUES ($1, $2, $3, now() + ($4::int * interval '1 second'))`,
    [sid, accountId, credentialVersion, ttlSeconds]
  );
  return sid;
}

/** Full server-side session check: signature + expiry + DB row + version. */
async function getActiveAdminSession(req) {
  const payload = await parseAdminToken(getCookie(req));
  if (!payload || typeof payload.sid !== 'string' || !Number.isInteger(payload.ver)) return null;
  await db.ensureSchema();
  const rows = await db.sql(
    `SELECT s.sid, s.account_id, s.credential_version,
            a.email, a.username, a.credential_version AS current_version
     FROM admin_sessions s
     JOIN admin_accounts a ON a.id = s.account_id
     WHERE s.sid = $1
       AND s.account_id = 1
       AND s.revoked_at IS NULL
       AND s.expires_at > now()`,
    [payload.sid]
  );
  const row = rows[0];
  if (!row) return null;
  if (Number(row.credential_version) !== payload.ver) return null;
  if (Number(row.current_version) !== payload.ver) return null;
  const csrf = await csrfToken(row.sid);
  return {
    sid: row.sid,
    accountId: Number(row.account_id),
    email: row.email,
    username: row.username,
    ver: Number(row.current_version),
    csrfToken: csrf,
  };
}

async function revokeAdminSession(sid) {
  if (typeof sid !== 'string' || !sid) return;
  await db.sql('UPDATE admin_sessions SET revoked_at = now() WHERE sid = $1 AND revoked_at IS NULL', [sid]);
}

async function revokeOtherAdminSessions(accountId, currentSid) {
  await db.sql(
    `UPDATE admin_sessions SET revoked_at = now()
     WHERE account_id = $1 AND sid <> $2 AND revoked_at IS NULL`,
    [accountId, currentSid]
  );
}

async function updateAdminPassword(accountId, currentSid, newPasswordHash) {
  await db.ensureSchema();
  const rows = await db.sql(
    `UPDATE admin_accounts
     SET password_hash = $2, credential_version = credential_version + 1, updated_at = now()
     WHERE id = $1
     RETURNING credential_version`,
    [accountId, newPasswordHash]
  );
  const version = Number(rows[0]?.credential_version);
  if (!Number.isInteger(version)) throw new Error('Admin account not found');
  await revokeOtherAdminSessions(accountId, currentSid);
  await db.sql(
    `UPDATE admin_sessions SET credential_version = $2
     WHERE sid = $1 AND account_id = $3 AND revoked_at IS NULL AND expires_at > now()`,
    [currentSid, version, accountId]
  );
  return version;
}

function verifyAdminCsrfToken(req, expectedToken) {
  const header = req.headers?.['x-ojimz-csrf'];
  return typeof expectedToken === 'string' &&
    typeof header === 'string' &&
    safeEqual(header.trim(), expectedToken);
}

/** For state-changing admin requests: strict Origin plus session-bound CSRF token. */
function hasValidAdminCsrf(req, expectedToken) {
  return sameOriginStrict(req) && verifyAdminCsrfToken(req, expectedToken);
}

module.exports = {
  databaseConfigured,
  hasAdminAccount,
  getAdminAccount,
  createAdminAccount,
  createAdminSession,
  getActiveAdminSession,
  revokeAdminSession,
  revokeOtherAdminSessions,
  updateAdminPassword,
  verifyAdminCsrfToken,
  hasValidAdminCsrf,
};
