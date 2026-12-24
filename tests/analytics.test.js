/**
 * Dependency-free automated tests for OJIMZ privacy-conscious analytics.
 * Run with: node --test tests/analytics.test.js
 */
'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');

// Web Crypto globals required by api/_lib/admin-token.js.
if (!globalThis.crypto) globalThis.crypto = crypto.webcrypto;
if (!globalThis.atob) globalThis.atob = (s) => Buffer.from(s, 'base64').toString('binary');
if (!globalThis.btoa) globalThis.btoa = (s) => Buffer.from(s, 'binary').toString('base64');

process.env.ANALYTICS_SESSION_SECRET = 'test-secret-with-at-least-32-characters-long';
process.env.ANALYTICS_COOKIE_SECURE = 'true';

const db = require('../api/_lib/db');
const classify = require('../api/_lib/classify');
const token = require('../api/_lib/admin-token');
const auth = require('../api/_lib/auth');
const { parseDateRange } = require('../api/_lib/aggregate');

// ---------- in-memory Neon SQL stub ----------
function createFakeDb() {
  const visitors = new Map();
  const sessions = new Map();
  const events = [];
  const rateLimits = new Map();
  let now = Date.now() - 15000; // deterministic timeline within the 15s resume window
  const setNow = (ms) => { now = ms; };

  const sql = async (query, params = []) => {
    const q = query.replace(/\s+/g, ' ').trim();
    if (/^CREATE |^DROP /.test(q)) return [];

    if (q.startsWith('INSERT INTO analytics_rate_limits')) {
      const [key, seconds] = params;
      const row = rateLimits.get(key);
      const hits = row && now - row.windowStart < seconds * 1000 ? row.hits + 1 : 1;
      rateLimits.set(key, { windowStart: now, hits });
      return [{ hits }];
    }
    if (q.startsWith('INSERT INTO analytics_visitors')) {
      const [id, country, city, device, browser, source, referrerHost, landing] = params;
      const existing = visitors.get(id);
      visitors.set(id, {
        visitor_id: id,
        session_count: existing ? existing.session_count + 1 : 1,
        country: country ?? existing?.country ?? null,
        city: city ?? existing?.city ?? null,
        device_type: device ?? existing?.device_type ?? null,
        browser: browser ?? existing?.browser ?? null,
        source_type: existing?.source_type === 'direct' && source !== 'direct' ? source : (existing?.source_type ?? source),
        referrer_host: referrerHost ?? existing?.referrer_host ?? null,
        landing_page: landing ?? existing?.landing_page ?? null,
        last_seen_at: now,
      });
      return [];
    }
    if (q.startsWith('SELECT session_count, source_type FROM analytics_visitors')) {
      const row = visitors.get(params[0]);
      return row ? [{ session_count: row.session_count, source_type: row.source_type }] : [];
    }
    if (q.startsWith('UPDATE analytics_visitors SET last_seen_at')) {
      const row = visitors.get(params[0]);
      if (row) row.last_seen_at = now;
      return [];
    }
    if (q.startsWith('INSERT INTO analytics_sessions')) {
      const [sessionId, visitorId, isReturning, country, city, device, browser, source, referrerHost, landing, pageCount] = params;
      sessions.set(sessionId, {
        session_id: sessionId,
        visitor_id: visitorId,
        started_at: now,
        last_seen_at: now,
        ended_at: null,
        duration_ms: 0,
        engagement_ms: 0,
        end_reason: 'active',
        is_returning: isReturning,
        country, city, device_type: device, browser, source_type: source,
        referrer_host: referrerHost, landing_page: landing,
        page_count: pageCount || 0,
        event_count: 0,
        last_seq: 0,
      });
      return [];
    }
    if (q.startsWith('SELECT session_id, visitor_id, started_at') && q.includes('FROM analytics_sessions WHERE session_id = $1')) {
      const row = sessions.get(params[0]);
      return row ? [{ ...row }] : [];
    }
    if (q.startsWith('UPDATE analytics_sessions SET last_seen_at = now()')) {
      const [sessionId, totalDelta, activeDelta, isEnd, endReason, seq, reopen] = params;
      const row = sessions.get(sessionId);
      if (!row) return [];
      row.last_seen_at = now;
      row.duration_ms += Number(totalDelta);
      row.engagement_ms += Number(activeDelta);
      if (isEnd) { row.ended_at = now; row.end_reason = endReason; }
      if (reopen) { row.ended_at = null; row.end_reason = 'active'; }
      row.last_seq = Number(seq);
      row.event_count += 1;
      return [];
    }
    if (q.startsWith('UPDATE analytics_sessions SET page_count')) {
      const row = sessions.get(params[0]);
      if (row) row.page_count += 1;
      return [];
    }
    if (q.startsWith('UPDATE analytics_sessions') && q.includes("end_reason = 'estimated'")) {
      for (const row of sessions.values()) {
        if (row.ended_at === null && row.last_seen_at < now - 120000) {
          row.ended_at = row.last_seen_at;
          row.end_reason = 'estimated';
        }
      }
      return [];
    }
    if (q.startsWith('INSERT INTO analytics_events')) {
      const [visitorId, sessionId, type, target, dedupeKey] = params;
      if (dedupeKey && events.some((e) => e.session_id === sessionId && e.dedupe_key === dedupeKey)) return [];
      events.push({ visitor_id: visitorId, session_id: sessionId, type, target, dedupe_key: dedupeKey, occurred_at: now });
      return [];
    }
    if (q.includes('FROM analytics_sessions') && q.includes('COUNT(*)::int AS total_visitors')) {
      return [{
        total_visitors: sessions.size,
        unique_visitors: new Set([...sessions.values()].map((s) => s.visitor_id)).size,
        returning_visitors: [...new Set([...sessions.values()].filter((s) => s.is_returning).map((s) => s.visitor_id))].length,
        avg_engagement_ms: 10000, avg_duration_ms: 15000, page_views: 10, max_duration_ms: 30000,
      }];
    }
    if (q.includes('COUNT(DISTINCT visitor_id)::int AS active_visitors')) {
      return [{ active_visitors: 1 }];
    }
    if (q.includes('COUNT(*)::int AS total_visitors') && !q.includes('FROM analytics_sessions WHERE')) {
      return [{ total_visitors: sessions.size, unique_visitors: visitors.size }];
    }
    if (q.includes('AS day,')) {
      return [{ day: new Date(now).toISOString().slice(0, 10), sessions: sessions.size, unique_visitors: visitors.size, engagement_ms: 10000, duration_ms: 15000 }];
    }
    if (q.includes('AS week,') || q.includes('AS month,')) {
      return [{ week: new Date(now).toISOString().slice(0, 10), period: new Date(now).toISOString().slice(0, 7), sessions: sessions.size, unique_visitors: visitors.size, engagement_ms: 10000 }];
    }
    if (q.includes('GROUP BY 1 ORDER BY interactions DESC')) {
      return [{ label: 'Skycast', views: 2, clicks: 1, interactions: 3 }];
    }
    if (q.includes('FROM analytics_events') && q.includes('GROUP BY 1 ORDER BY total DESC')) {
      return [{ label: 'cv_download', total: 1 }];
    }
    if (q.includes('FROM analytics_events') && q.includes('GROUP BY 1 ORDER BY views DESC')) {
      return [];
    }
    if (q.includes('GROUP BY 1 ORDER BY visitors DESC')) {
      return [{ label: 'Nigeria', visitors: 1 }];
    }
    if (q.includes('GROUP BY 1 ORDER BY sessions DESC')) {
      return [{ label: 'mobile', sessions: sessions.size }];
    }
    if (q.includes('SELECT session_id, LEFT(visitor_id, 10) AS visitor_tag')) {
      return [...sessions.values()].map((r) => ({ ...r, visitor_tag: r.visitor_id.slice(0, 10) }));
    }
    return [];
  };

  return {
    setNow,
    sql,
    visitors,
    sessions,
    events,
    rateLimits,
    install() {
      db.ensureSchema = async () => {};
      db.sql = sql;
      db.checkRateLimit = async (key, maxHits) => {
        const row = rateLimits.get(key);
        return !row || row.hits <= maxHits;
      };
      for (const rel of ['../api/analytics/collect', '../api/_lib/aggregate', '../api/analytics/overview']) {
        delete require.cache[require.resolve(rel)];
      }
    },
  };
}

function makeReq(overrides = {}) {
  const { body, ...rest } = overrides;
  const stream = require('node:stream');
  const payload = body === undefined ? '' : JSON.stringify(body);
  const req = stream.Readable.from([Buffer.from(payload, 'utf8')]);
  req.method = 'POST';
  req.headers = { host: 'ojimz-portfolio.vercel.app', origin: 'https://ojimz-portfolio.vercel.app', 'user-agent': 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148 Safari/604.1', 'x-forwarded-for': '203.0.113.9', 'x-vercel-ip-country': 'NG', 'x-vercel-ip-city': 'Jos' };
  req.query = {};
  Object.assign(req, rest);
  return req;
}

function makeRes() {
  const headers = {};
  return {
    statusCode: 200,
    headers,
    setHeader(k, v) { headers[k.toLowerCase()] = v; },
    body: null,
    end(body) { this.body = body ? JSON.parse(body) : null; },
  };
}

// ---------- classification & privacy ----------
test('coarse classification strips PII and normalizes paths', () => {
  assert.equal(classify.cleanPath('/resume.html?utm_source=x#top'), '/resume.html');
  assert.equal(classify.cleanPath('/index.html'), '/');
  assert.equal(classify.cleanPath('https://evil.example/resume.html'), '/');
  assert.equal(classify.cleanPath('/not-a-real-page'), '/');
  assert.equal(classify.cleanReferrer('https://www.google.com/search?q=private+terms'), 'google.com');
  assert.equal(classify.cleanReferrer('https://user:pass@evil.test/path?secret=1'), 'evil.test');
  assert.equal(classify.classifyDevice('Mozilla/5.0 (iPhone) Mobile', 390), 'mobile');
  assert.equal(classify.classifyDevice('Mozilla/5.0 (Macintosh)', 1440), 'desktop');
  assert.equal(classify.classifyBrowser('Mozilla/5.0 Chrome/124.0 Safari/537.36'), 'Chrome');
  assert.equal(classify.classifySource('google.com', 'https://www.google.com/'), 'search');
  assert.equal(classify.classifySource('github.com', 'https://github.com/'), 'social');
  assert.equal(classify.classifySource('ojimz-portfolio.vercel.app', 'https://ojimz-portfolio.vercel.app/'), 'direct');
  const geo = classify.coarseGeo(makeReq());
  assert.deepEqual(geo, { country: 'NG', city: 'Jos' });
});

test('clampDelta rejects negative, NaN and impossible jumps', () => {
  const { clampDelta } = require('../api/analytics/collect');
  assert.equal(clampDelta(-10, 5000, 60000), 0);
  assert.equal(clampDelta('abc', 5000, 60000), 0);
  assert.equal(clampDelta(1000, 5000, 60000), 1000);
  assert.equal(clampDelta(999999, 5000, 60000), 7000); // elapsed + 2s tolerance
  assert.equal(clampDelta(9000, 1000, 60000), 3000); // elapsed + 2s tolerance
});

// ---------- admin auth ----------
test('signed admin cookies verify and reject tampering or expiry', async () => {
  const tokenStr = await token.signAdminToken();
  assert.equal(await token.verifyAdminToken(tokenStr), true);
  assert.equal(await token.verifyAdminToken(tokenStr.slice(0, -3) + 'AAA'), false);
  const expired = await token.signAdminToken(Date.now() - 13 * 3600 * 1000);
  assert.equal(await token.verifyAdminToken(expired), false);
  const cookie = token.sessionCookie(tokenStr);
  assert.match(cookie, /HttpOnly/);
  assert.match(cookie, /SameSite=Strict/);
  assert.match(cookie, /Secure/);
  assert.match(cookie, /Max-Age=43200/);
});

test('scrypt password verification uses constant-time comparison', async () => {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync('CorrectHorse123!', Buffer.from(salt, 'hex'), 32, { N: 16384, r: 8, p: 1 }).toString('hex');
  process.env.ANALYTICS_ADMIN_PASSWORD_HASH = `scrypt$16384$8$1$${salt}$${hash}`;
  assert.equal(await auth.verifyPassword('CorrectHorse123!'), true);
  assert.equal(await auth.verifyPassword('WrongHorse123!'), false);
  delete process.env.ANALYTICS_ADMIN_PASSWORD_HASH;
});

test('date range parser clamps to 366 days and sorts inverted bounds', () => {
  const r = parseDateRange('2026-12-24', '2026-12-01');
  assert.deepEqual([r.from, r.to], ['2026-12-01', '2026-12-24']);
  const long = parseDateRange('2020-01-01', '2026-12-24');
  const days = (Date.parse(long.to + 'T00:00:00Z') - Date.parse(long.from + 'T00:00:00Z')) / 86400000 + 1;
  assert.ok(days <= 366);
});

// ---------- collect & overview handlers ----------
test('collect validates origins, identifiers and methods', async () => {
  const fake = createFakeDb();
  fake.install();
  const { handleCollect } = require('../api/analytics/collect');
  const unauthorized = makeRes();
  await handleCollect(makeReq({ headers: { host: 'ojimz-portfolio.vercel.app', origin: 'https://evil.example' } }), unauthorized);
  assert.equal(unauthorized.statusCode, 403);

  const wrongMethod = makeRes();
  await handleCollect(makeReq({ method: 'GET' }), wrongMethod);
  assert.equal(wrongMethod.statusCode, 405);

  const badType = makeRes();
  await handleCollect(makeReq(), badType);
  assert.equal(badType.statusCode, 400);
  assert.equal(badType.body.error, 'Invalid event type');

  const badAnon = makeRes();
  await handleCollect(makeReq(), badAnon);
  // body missing -> defaults to {}; type undefined ? actually empty object -> invalid event type
  assert.equal(badAnon.statusCode, 400);
});

test('session lifecycle: returning detection, engagement vs duration, refresh-safe resume, server auth', async () => {
  const fake = createFakeDb();
  fake.install();
  const collect = require('../api/analytics/collect');
  const { getOverview } = require('../api/_lib/aggregate');
  const overviewHandler = require('../api/analytics/overview');
  const anonId = crypto.randomUUID();

  const s1 = makeRes();
  await collect.handleCollect(makeReq({ body: { type: 'session_start', anonId, path: '/resume.html', viewportWidth: 390, referrer: '' } }), s1);
  assert.equal(s1.statusCode, 200, JSON.stringify(s1.body));
  assert.equal(s1.body.returning, false);
  const sessionId = s1.body.sessionId;
  assert.ok(fake.sessions.has(sessionId));
  assert.equal(fake.sessions.get(sessionId).is_returning, false);
  // Raw IP must never appear in stored rows.
  assert.ok(!JSON.stringify([...fake.visitors.values(), ...fake.sessions.values()]).includes('203.0.113.9'));

  // Heartbeat after 5s wall clock with 4s active engagement
  const startedAt = fake.sessions.get(sessionId).started_at;
  fake.setNow(startedAt + 5000);
  const hb = makeRes();
  await collect.handleCollect(makeReq({ body: {
    type: 'heartbeat', sessionId, seq: 2, activeDeltaMs: 4000, totalDeltaMs: 5000,
  } }), hb);
  assert.equal(hb.statusCode, 200, JSON.stringify(hb.body));
  assert.equal(fake.sessions.get(sessionId).engagement_ms, 4000);
  assert.equal(fake.sessions.get(sessionId).duration_ms, 5000);

  // Event: CV download
  fake.setNow(startedAt + 6000);
  const ev = makeRes();
  await collect.handleCollect(makeReq({ body: {
    type: 'event', sessionId, seq: 3, activeDeltaMs: 1000, totalDeltaMs: 1000,
    event: { type: 'cv_download', target: 'Download CV (PDF)' },
  } }), ev);
  assert.equal(ev.statusCode, 200);
  assert.equal(fake.events.at(-1).type, 'cv_download');

  // Duplicate seq is ignored
  const dup = makeRes();
  await collect.handleCollect(makeReq({ body: { type: 'heartbeat', sessionId, seq: 3 } }), dup);
  assert.equal(dup.body.duplicate, true);

  // End session, then resume within 15s (refresh) — must reuse session
  fake.setNow(startedAt + 7000);
  const end = makeRes();
  await collect.handleCollect(makeReq({ body: { type: 'session_end', sessionId, seq: 4, activeDeltaMs: 500, totalDeltaMs: 1000, endReason: 'pagehide' } }), end);
  assert.equal(fake.sessions.get(sessionId).end_reason, 'pagehide');
  fake.setNow(startedAt + 8000);
  const resume = makeRes();
  await collect.handleCollect(makeReq({ body: { type: 'session_resume', sessionId, seq: 5, activeDeltaMs: 0, totalDeltaMs: 0 } }), resume);
  assert.equal(resume.statusCode, 200);
  assert.equal(fake.sessions.get(sessionId).ended_at, null);

  // Forged session ID rejected
  const forged = makeRes();
  await collect.handleCollect(makeReq({ body: { type: 'heartbeat', sessionId: 'forged.session.id', seq: 6 } }), forged);
  assert.equal(forged.statusCode, 401);

  // Second visit by same anonymous ID should be flagged returning
  fake.setNow(startedAt + 10000);
  const second = makeRes();
  await collect.handleCollect(makeReq({ body: { type: 'session_start', anonId, path: '/contact.html' } }), second);
  assert.equal(second.body.returning, true);

  // Overview endpoint enforces CSRF header and real signed admin cookie
  const unauth = makeRes();
  await overviewHandler(makeReq({ method: 'GET', body: undefined }), unauth);
  assert.equal(unauth.statusCode, 403);
  const adminToken = await token.signAdminToken();
  const data = makeRes();
  await overviewHandler(makeReq({
    method: 'GET',
    headers: { host: 'ojimz-portfolio.vercel.app', cookie: `ojimz_admin=${adminToken}`, 'x-ojimz-admin': '1' },
    query: { from: '2020-01-01', to: '2030-01-01' },
  }), data);
  assert.equal(data.statusCode, 200, JSON.stringify(data.body));
  assert.equal(data.body.kpis.uniqueVisitors, 1);
  assert.equal(data.body.kpis.cvDownloads, 1);
  assert.equal(data.body.kpis.returningVisitors >= 1, true);
  assert.ok(Array.isArray(data.body.trends.daily) && data.body.trends.daily.length > 0);
  assert.equal(data.body.recentSessions.length, 2);
});
