/**
 * Neon Lakebase Postgres HTTP SQL client.
 * Uses the official Neon HTTP SQL endpoint over fetch — no npm dependencies,
 * no TCP connections, ideal for Vercel serverless functions.
 *
 * Required server-only env var: ANALYTICS_DATABASE_URL
 * Never expose this URL to the browser.
 */
'use strict';

const SCHEMA_SQL = `
CREATE TABLE IF NOT EXISTS analytics_visitors (
  visitor_id TEXT PRIMARY KEY,
  first_seen_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  last_seen_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  session_count INTEGER NOT NULL DEFAULT 0,
  country TEXT,
  city TEXT,
  device_type TEXT,
  browser TEXT,
  source_type TEXT,
  referrer_host TEXT,
  landing_page TEXT
);
CREATE TABLE IF NOT EXISTS analytics_sessions (
  session_id TEXT PRIMARY KEY,
  visitor_id TEXT NOT NULL REFERENCES analytics_visitors(visitor_id) ON DELETE CASCADE,
  started_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  last_seen_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  ended_at TIMESTAMPTZ,
  duration_ms INTEGER NOT NULL DEFAULT 0 CHECK (duration_ms >= 0),
  engagement_ms INTEGER NOT NULL DEFAULT 0 CHECK (engagement_ms >= 0),
  end_reason TEXT NOT NULL DEFAULT 'active',
  is_returning BOOLEAN NOT NULL DEFAULT false,
  country TEXT,
  city TEXT,
  device_type TEXT,
  browser TEXT,
  source_type TEXT,
  referrer_host TEXT,
  landing_page TEXT,
  page_count INTEGER NOT NULL DEFAULT 0,
  event_count INTEGER NOT NULL DEFAULT 0,
  last_seq INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS analytics_events (
  event_id BIGSERIAL PRIMARY KEY,
  visitor_id TEXT NOT NULL,
  session_id TEXT NOT NULL,
  type TEXT NOT NULL,
  target TEXT,
  occurred_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  dedupe_key TEXT,
  UNIQUE (session_id, dedupe_key)
);
CREATE TABLE IF NOT EXISTS analytics_rate_limits (
  rate_key TEXT PRIMARY KEY,
  window_start TIMESTAMPTZ NOT NULL DEFAULT now(),
  hits INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS admin_accounts (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  email TEXT NOT NULL,
  username TEXT NOT NULL,
  password_hash TEXT NOT NULL,
  credential_version INTEGER NOT NULL DEFAULT 1,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS admin_sessions (
  sid TEXT PRIMARY KEY,
  account_id INTEGER NOT NULL REFERENCES admin_accounts(id) ON DELETE CASCADE,
  credential_version INTEGER NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  expires_at TIMESTAMPTZ NOT NULL,
  revoked_at TIMESTAMPTZ,
  last_seen_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS admin_sessions_account_idx ON admin_sessions (account_id);
CREATE INDEX IF NOT EXISTS analytics_sessions_started_idx ON analytics_sessions (started_at DESC);
CREATE INDEX IF NOT EXISTS analytics_sessions_visitor_idx ON analytics_sessions (visitor_id);
CREATE INDEX IF NOT EXISTS analytics_sessions_last_seen_idx ON analytics_sessions (last_seen_at DESC);
CREATE INDEX IF NOT EXISTS analytics_events_occurred_idx ON analytics_events (occurred_at DESC);
CREATE INDEX IF NOT EXISTS analytics_events_type_idx ON analytics_events (type);
CREATE INDEX IF NOT EXISTS analytics_events_session_idx ON analytics_events (session_id);
CREATE INDEX IF NOT EXISTS analytics_visitors_last_seen_idx ON analytics_visitors (last_seen_at DESC);
`;

const RATE_LIMIT_DIAGNOSTICS_SQL = `
WITH rate_limit_relation AS (
  SELECT to_regclass('analytics_rate_limits')::oid AS relation_oid
)
SELECT
  relation_oid IS NOT NULL AS table_exists,
  COALESCE((
    SELECT COUNT(DISTINCT a.attname) = 3
    FROM pg_attribute a
    WHERE a.attrelid = rate_limit_relation.relation_oid
      AND a.attnum > 0
      AND NOT a.attisdropped
      AND a.attname IN ('rate_key', 'window_start', 'hits')
  ), false) AS required_columns_exist,
  COALESCE((
    SELECT bool_or(
      i.indisunique
      AND i.indisvalid
      AND i.indnkeyatts = 1
      AND a.attnum = i.indkey[0]
    )
    FROM pg_index i
    JOIN pg_attribute a
      ON a.attrelid = i.indrelid
      AND a.attname = 'rate_key'
      AND a.attnum > 0
      AND NOT a.attisdropped
    WHERE i.indrelid = rate_limit_relation.relation_oid
  ), false) AS rate_key_unique,
  CASE WHEN relation_oid IS NULL THEN false
    ELSE has_table_privilege(current_user, relation_oid, 'INSERT') END AS can_insert,
  CASE WHEN relation_oid IS NULL THEN false
    ELSE has_table_privilege(current_user, relation_oid, 'UPDATE') END AS can_update,
  CASE WHEN relation_oid IS NULL THEN false
    ELSE has_table_privilege(current_user, relation_oid, 'SELECT') END AS can_select,
  COALESCE(has_schema_privilege(current_user, current_schema(), 'CREATE'), false)
    AS can_create_in_current_schema
FROM rate_limit_relation
`;

let schemaPromise = null;

function safeDatabaseErrorCode(error) {
  const code = typeof error?.code === 'string'
    ? error.code
    : typeof error?.cause?.code === 'string'
      ? error.cause.code
      : '';
  return /^[A-Z0-9]{5}$/.test(code) ||
    ['EAI_AGAIN', 'ECONNREFUSED', 'ECONNRESET', 'ENOTFOUND', 'ETIMEDOUT'].includes(code)
    ? code
    : 'UNKNOWN';
}

async function inspectRateLimitStorage() {
  const rows = await module.exports.sql(RATE_LIMIT_DIAGNOSTICS_SQL);
  const row = rows[0] || {};
  return {
    tableExists: row.table_exists === true,
    requiredColumnsExist: row.required_columns_exist === true,
    rateKeyUnique: row.rate_key_unique === true,
    canInsert: row.can_insert === true,
    canUpdate: row.can_update === true,
    canSelect: row.can_select === true,
    canCreateInCurrentSchema: row.can_create_in_current_schema === true,
  };
}

function endpointFromUrl(connectionString) {
  const url = new URL(connectionString);
  // Neon HTTP SQL endpoint is on the endpoint host (pooler host works too).
  return `https://${url.host}/sql`;
}

async function sql(query, params = []) {
  const connectionString = process.env.ANALYTICS_DATABASE_URL;
  if (!connectionString) {
    const err = new Error('Analytics database is not configured');
    err.status = 503;
    throw err;
  }
  const res = await fetch(endpointFromUrl(connectionString), {
    method: 'POST',
    headers: {
      'neon-connection-string': connectionString,
      'content-type': 'application/json',
    },
    body: JSON.stringify({ query, params }),
  });
  const raw = await res.text();
  let payload;
  try { payload = JSON.parse(raw); } catch (_) {
    throw new Error(`Database returned non-JSON response (${res.status})`);
  }
  if (!res.ok || payload.message) {
    const err = new Error(`Database error: ${payload.message || res.status}`);
    err.status = 502;
    err.code = payload.code;
    throw err;
  }
  return payload.rows || [];
}

async function queryOne(query, params = []) {
  const rows = await sql(query, params);
  return rows[0] || null;
}

/**
 * Lazily ensures tables exist on first use. Safe to call repeatedly.
 * Neon HTTP SQL uses prepared statements, so DDL statements run one at a time.
 */
async function ensureSchema() {
  if (!schemaPromise) {
    schemaPromise = (async () => {
      const statements = SCHEMA_SQL.split(';')
        .map((s) => s.trim())
        .filter(Boolean);
      for (const statement of statements) {
        await sql(statement);
      }
    })().catch((err) => {
      schemaPromise = null;
      throw err;
    });
  }
  return schemaPromise;
}

async function checkRateLimit(rateKey, maxHits, windowSeconds) {
  await ensureSchema();
  const rows = await sql(
    `INSERT INTO analytics_rate_limits (rate_key, window_start, hits)
     VALUES ($1, now(), 1)
     ON CONFLICT (rate_key) DO UPDATE
       SET hits = CASE
         WHEN analytics_rate_limits.window_start > now() - ($2::int * interval '1 second')
           THEN analytics_rate_limits.hits + 1
         ELSE 1 END,
         window_start = CASE
         WHEN analytics_rate_limits.window_start > now() - ($2::int * interval '1 second')
           THEN analytics_rate_limits.window_start
         ELSE now() END
     RETURNING hits`,
    [rateKey, windowSeconds]
  );
  return Number(rows[0]?.hits || 1) <= maxHits;
}

module.exports = {
  sql,
  queryOne,
  ensureSchema,
  checkRateLimit,
  inspectRateLimitStorage,
  safeDatabaseErrorCode,
  SCHEMA_SQL,
  RATE_LIMIT_DIAGNOSTICS_SQL,
  endpointFromUrl,
};
