/**
 * POST /api/analytics/collect
 * Privacy-conscious, server-validated analytics ingestion for OJIMZ Portfolio.
 * No raw IP addresses, no PII, no browser fingerprinting.
 */
'use strict';

const { json, readJson, headerString, clientHash, sameOrigin } = require('../_lib/http');
const { ensureSchema, sql, checkRateLimit } = require('../_lib/db');
const {
  hashVisitorId, makeSessionId, verifySessionId,
} = require('../_lib/admin-token');
const {
  cleanPath, cleanReferrer, classifyDevice, classifyBrowser,
  classifySource, coarseGeo, clampText,
} = require('../_lib/classify');

const TYPES = new Set(['session_start', 'session_resume', 'heartbeat', 'session_end', 'event']);
const EVENT_TYPES = new Set([
  'page_view', 'section_view', 'project_view', 'project_click',
  'cv_download', 'contact_click', 'social_click', 'nav_click',
  'theme_toggle', 'session_start',
]);
const END_REASONS = new Set(['pagehide', 'unload', 'visibility', 'navigation']);
const ANON_ID_RE = /^[a-zA-Z0-9_-]{16,64}$/;
const MAX_ACTIVE_DELTA_MS = 60 * 1000;
const MAX_TOTAL_DELTA_MS = 2 * 60 * 1000;
const CLOCK_TOLERANCE_MS = 2000;
const MAX_EVENTS_PER_SESSION = 500;

function clampDelta(value, elapsedMs, max) {
  const n = Number(value);
  if (!Number.isFinite(n) || n <= 0) return 0;
  return Math.min(Math.round(n), Math.max(0, elapsedMs + CLOCK_TOLERANCE_MS), max);
}

async function finalizeAbandonedSessions() {
  await sql(
    `UPDATE analytics_sessions
     SET ended_at = last_seen_at,
         end_reason = 'estimated',
         duration_ms = GREATEST(duration_ms, LEAST(
           EXTRACT(EPOCH FROM (last_seen_at - started_at)) * 1000, 1800000
         )::int)
     WHERE ended_at IS NULL
       AND last_seen_at < now() - interval '2 minutes'`
  );
}

function contextFromRequest(req, body) {
  const ua = headerString(req, 'user-agent').slice(0, 240);
  const referrerRaw = clampText(body.referrer, 300);
  const referrerHost = cleanReferrer(referrerRaw);
  const geo = coarseGeo(req);
  return {
    ...geo,
    deviceType: classifyDevice(ua, body.viewportWidth),
    browser: classifyBrowser(ua),
    sourceType: classifySource(referrerHost, referrerRaw),
    referrerHost,
    landingPage: cleanPath(body.path),
  };
}

async function handleCollect(req, res) {
  if (req.method !== 'POST') return json(res, 405, { ok: false, error: 'Method not allowed' });
  if (!sameOrigin(req)) return json(res, 403, { ok: false, error: 'Forbidden origin' });

  let body;
  try {
    body = await readJson(req);
  } catch (err) {
    return json(res, err.status || 400, { ok: false, error: 'Invalid request body' });
  }

  try {
    await ensureSchema();
  } catch (_) {
    return json(res, 503, { ok: false, error: 'Analytics unavailable' });
  }

  // Server-side rate limiting keyed by daily-salted HMAC of IP (raw IP never stored).
  let allowed;
  try {
    allowed = await checkRateLimit(`collect:${clientHash(req)}`, 120, 600);
  } catch (_) {
    return json(res, 503, { ok: false, error: 'Analytics unavailable' });
  }
  if (!allowed) return json(res, 429, { ok: false, error: 'Rate limit exceeded' });

  const type = body.type;
  if (!TYPES.has(type)) return json(res, 400, { ok: false, error: 'Invalid event type' });

  try {
    if (type === 'session_start') {
      return await startSession(req, res, body);
    }
    return await updateSession(req, res, body, type);
  } catch (err) {
    if (err.status) return json(res, err.status, { ok: false, error: err.message });
    return json(res, 502, { ok: false, error: 'Analytics unavailable' });
  }
}

async function startSession(req, res, body) {
  const anonId = typeof body.anonId === 'string' ? body.anonId.trim() : '';
  if (!ANON_ID_RE.test(anonId)) {
    return json(res, 400, { ok: false, error: 'Invalid anonymous identifier' });
  }
  const visitorId = await hashVisitorId(anonId);

  let visitorAllowed;
  try {
    visitorAllowed = await checkRateLimit(`visitor:${visitorId.slice(0, 24)}`, 60, 600);
  } catch (_) {
    return json(res, 503, { ok: false, error: 'Analytics unavailable' });
  }
  if (!visitorAllowed) return json(res, 429, { ok: false, error: 'Rate limit exceeded' });

  const ctx = contextFromRequest(req, body);
  const existing = await sql('SELECT session_count, source_type FROM analytics_visitors WHERE visitor_id = $1', [visitorId]);
  const isReturning = Boolean(existing.length && Number(existing[0].session_count) >= 1);
  const now = Date.now();
  const sessionId = await makeSessionId(visitorId, now);

  await sql(
    `INSERT INTO analytics_visitors
       (visitor_id, session_count, country, city, device_type, browser, source_type, referrer_host, landing_page)
     VALUES ($1, 1, $2, $3, $4, $5, $6, $7, $8)
     ON CONFLICT (visitor_id) DO UPDATE SET
       session_count = analytics_visitors.session_count + 1,
       last_seen_at = now(),
       country = COALESCE(EXCLUDED.country, analytics_visitors.country),
       city = COALESCE(EXCLUDED.city, analytics_visitors.city),
       device_type = COALESCE(EXCLUDED.device_type, analytics_visitors.device_type),
       browser = COALESCE(EXCLUDED.browser, analytics_visitors.browser),
       source_type = CASE WHEN analytics_visitors.source_type = 'direct' AND EXCLUDED.source_type <> 'direct'
         THEN EXCLUDED.source_type ELSE analytics_visitors.source_type END,
       referrer_host = COALESCE(EXCLUDED.referrer_host, analytics_visitors.referrer_host)`,
    [visitorId, ctx.country, ctx.city, ctx.deviceType, ctx.browser, ctx.sourceType, ctx.referrerHost, ctx.landingPage]
  );

  await sql(
    `INSERT INTO analytics_sessions
       (session_id, visitor_id, is_returning, country, city, device_type, browser, source_type, referrer_host, landing_page, page_count)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, 1)`,
    [sessionId, visitorId, isReturning, ctx.country, ctx.city, ctx.deviceType,
     ctx.browser, ctx.sourceType, ctx.referrerHost, ctx.landingPage]
  );

  await sql(
    `INSERT INTO analytics_events (visitor_id, session_id, type, target, dedupe_key)
     VALUES ($1, $2, 'session_start', $3, 'session_start')`,
    [visitorId, sessionId, ctx.landingPage]
  );

  if (Math.random() < 0.15) finalizeAbandonedSessions().catch(() => {});

  return json(res, 200, { ok: true, sessionId, returning: isReturning });
}

async function updateSession(req, res, body, type) {
  const sessionId = typeof body.sessionId === 'string' ? body.sessionId.slice(0, 140) : '';
  const seq = Number(body.seq);
  if (!Number.isInteger(seq) || seq < 1 || seq > 1000000) {
    return json(res, 400, { ok: false, error: 'Invalid sequence number' });
  }

  const rows = await sql(
    `SELECT session_id, visitor_id, started_at, last_seen_at, duration_ms, engagement_ms,
            end_reason, ended_at, last_seq, event_count, page_count
     FROM analytics_sessions WHERE session_id = $1`,
    [sessionId]
  );
  const session = rows[0];
  if (!session || !verifySessionId(sessionId, session.visitor_id)) {
    return json(res, 401, { ok: false, error: 'Unknown session' });
  }
  // A refresh or quick internal navigation may reopen a session ended moments ago
  // instead of creating a duplicate session.
  const recentlyEnded = session.ended_at &&
    (Date.now() - new Date(session.ended_at).getTime()) < 15000;
  if (session.ended_at && !(type === 'session_resume' && recentlyEnded)) {
    return json(res, 200, { ok: true, ended: true });
  }
  if (seq <= Number(session.last_seq) && !(type === 'session_resume' && recentlyEnded && seq === Number(session.last_seq) + 1)) {
    return json(res, 200, { ok: true, duplicate: true });
  }
  if (Number(session.event_count) >= MAX_EVENTS_PER_SESSION) {
    return json(res, 429, { ok: false, error: 'Session event limit reached' });
  }

  const lastSeen = new Date(session.last_seen_at).getTime();
  const elapsedMs = Math.max(0, Date.now() - lastSeen);
  const activeDelta = clampDelta(body.activeDeltaMs, elapsedMs, MAX_ACTIVE_DELTA_MS);
  const totalDelta = clampDelta(body.totalDeltaMs, elapsedMs, MAX_TOTAL_DELTA_MS);
  const isEnd = type === 'session_end';
  const endReason = isEnd && END_REASONS.has(body.endReason) ? body.endReason : (isEnd ? 'pagehide' : 'active');

  // Wall-clock span and active engagement are stored separately and explicitly.
  const reopen = Boolean(session.ended_at && recentlyEnded && type === 'session_resume');
  await sql(
    `UPDATE analytics_sessions
     SET last_seen_at = now(),
         duration_ms = duration_ms + $2,
         engagement_ms = engagement_ms + $3,
         ended_at = CASE WHEN $4::boolean THEN now() WHEN $7::boolean THEN NULL ELSE ended_at END,
         end_reason = CASE WHEN $4::boolean THEN $5 WHEN $7::boolean THEN 'active' ELSE end_reason END,
         last_seq = $6,
         event_count = event_count + 1
     WHERE session_id = $1`,
    [sessionId, totalDelta, activeDelta, isEnd, endReason, seq, reopen]
  );

  await sql('UPDATE analytics_visitors SET last_seen_at = now() WHERE visitor_id = $1', [session.visitor_id]);

  const target = clampText(body.target, 120);
  let eventType = null;
  let dedupeKey = null;
  let pageIncrement = 0;

  if (type === 'event' && body.event && typeof body.event === 'object') {
    const ev = body.event;
    const candidate = typeof ev.type === 'string' ? ev.type : '';
    if (EVENT_TYPES.has(candidate)) {
      eventType = candidate;
      if (eventType === 'page_view') pageIncrement = 1;
      if (eventType === 'section_view' && typeof ev.target === 'string' && /^[a-zA-Z0-9_-]{1,60}$/.test(ev.target)) {
        dedupeKey = `section:${ev.target}`;
      }
    }
  } else if (type === 'session_resume' || type === 'heartbeat' || type === 'session_end') {
    // Heartbeats/ends are recorded in sessions; no extra event row needed.
  }

  if (eventType) {
    await sql(
      `INSERT INTO analytics_events (visitor_id, session_id, type, target, dedupe_key)
       VALUES ($1, $2, $3, $4, $5)
       ON CONFLICT (session_id, dedupe_key) DO NOTHING`,
      [session.visitor_id, sessionId, eventType, clampText(ev_target(body, target), 120), dedupeKey]
    );
  }
  if (pageIncrement) {
    await sql('UPDATE analytics_sessions SET page_count = page_count + 1 WHERE session_id = $1', [sessionId]);
  }

  return json(res, 200, { ok: true });
}

function ev_target(body, fallback) {
  return body.event && typeof body.event.target === 'string' ? body.event.target : fallback;
}

// Vercel requires the module itself to be the callable handler.
// Attach helpers as properties so tests and aggregate.js can still import them.
module.exports = handleCollect;
module.exports.handleCollect = handleCollect;
module.exports.clampDelta = clampDelta;
module.exports.contextFromRequest = contextFromRequest;
module.exports.finalizeAbandonedSessions = finalizeAbandonedSessions;
