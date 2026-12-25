/**
 * Server-side aggregation for the private analytics dashboard.
 * All queries are scoped to validated UTC date bounds; only coarse,
 * non-identifying fields are selected (no IPs, no UA strings, no PII).
 */
'use strict';

const { ensureSchema, sql } = require('./db');
const { finalizeAbandonedSessions } = require('../analytics/collect');

function parseDateRange(from, to) {
  const today = new Date().toISOString().slice(0, 10);
  const shift = (days) => new Date(Date.now() - days * 86400000).toISOString().slice(0, 10);
  const validDate = (value, fallback) => {
    if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return fallback;
    const parsed = new Date(`${value}T00:00:00.000Z`);
    return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value
      ? value
      : fallback;
  };
  let start = validDate(from, shift(29));
  let end = validDate(to, today);
  if (start > end) [start, end] = [end, start];
  const spanDays = (Date.parse(end + 'T00:00:00Z') - Date.parse(start + 'T00:00:00Z')) / 86400000 + 1;
  if (spanDays > 366) start = new Date(Date.parse(end + 'T00:00:00Z') - 365 * 86400000).toISOString().slice(0, 10);
  return { from: start, to: end, fromTs: `${start}T00:00:00Z`, toTs: `${end}T23:59:59.999Z` };
}

function num(v) { return Number(v || 0); }

async function getOverview(rangeInput = {}) {
  await ensureSchema();
  await finalizeAbandonedSessions().catch(() => {});
  const range = parseDateRange(rangeInput.from, rangeInput.to);
  const [fromTs, toTs] = [range.fromTs, range.toTs];

  const [
    summaryRows, allTimeRows, activeRows, dailyRows, weeklyRows, monthlyRows,
    countriesRows, citiesRows, devicesRows, browsersRows, sourcesRows,
    referrersRows, pagesRows, sectionsRows, projectsRows, interactionsRows, sessionsRows,
  ] = await Promise.all([
    sql(
      `SELECT
         COUNT(*)::int AS total_visitors,
         COUNT(DISTINCT visitor_id)::int AS unique_visitors,
         COUNT(DISTINCT visitor_id) FILTER (WHERE is_returning)::int AS returning_visitors,
         COALESCE(ROUND(AVG(engagement_ms))::int, 0) AS avg_engagement_ms,
         COALESCE(ROUND(AVG(duration_ms))::int, 0) AS avg_duration_ms,
         COALESCE(SUM(page_count)::int, 0) AS page_views,
         COALESCE(MAX(duration_ms)::int, 0) AS max_duration_ms
       FROM analytics_sessions
       WHERE started_at >= $1::timestamptz AND started_at <= $2::timestamptz`,
      [fromTs, toTs]
    ),
    sql(
      `SELECT COUNT(*)::int AS total_visitors, COUNT(DISTINCT visitor_id)::int AS unique_visitors
       FROM analytics_sessions`
    ),
    sql(
      `SELECT COUNT(DISTINCT visitor_id)::int AS active_visitors
       FROM analytics_sessions
       WHERE ended_at IS NULL AND last_seen_at > now() - interval '2 minutes'`
    ),
    sql(
      `SELECT to_char(started_at AT TIME ZONE 'UTC', 'YYYY-MM-DD') AS day,
              COUNT(*)::int AS sessions,
              COUNT(DISTINCT visitor_id)::int AS unique_visitors,
              COALESCE(SUM(engagement_ms)::int, 0) AS engagement_ms,
              COALESCE(SUM(duration_ms)::int, 0) AS duration_ms
       FROM analytics_sessions
       WHERE started_at >= $1::timestamptz AND started_at <= $2::timestamptz
       GROUP BY 1 ORDER BY 1`,
      [fromTs, toTs]
    ),
    sql(
      `SELECT to_char(date_trunc('week', started_at AT TIME ZONE 'UTC'), 'YYYY-MM-DD') AS week,
              COUNT(*)::int AS sessions,
              COUNT(DISTINCT visitor_id)::int AS unique_visitors,
              COALESCE(SUM(engagement_ms)::int, 0) AS engagement_ms
       FROM analytics_sessions
       WHERE started_at >= $1::timestamptz AND started_at <= $2::timestamptz
       GROUP BY 1 ORDER BY 1`,
      [fromTs, toTs]
    ),
    sql(
      `SELECT to_char(started_at AT TIME ZONE 'UTC', 'YYYY-MM') AS month,
              COUNT(*)::int AS sessions,
              COUNT(DISTINCT visitor_id)::int AS unique_visitors,
              COALESCE(SUM(engagement_ms)::int, 0) AS engagement_ms
       FROM analytics_sessions
       WHERE started_at >= $1::timestamptz AND started_at <= $2::timestamptz
       GROUP BY 1 ORDER BY 1`,
      [fromTs, toTs]
    ),
    sql(
      `SELECT COALESCE(country, 'Unknown') AS label, COUNT(DISTINCT visitor_id)::int AS visitors
       FROM analytics_sessions
       WHERE started_at >= $1::timestamptz AND started_at <= $2::timestamptz
       GROUP BY 1 ORDER BY visitors DESC, label ASC LIMIT 12`,
      [fromTs, toTs]
    ),
    sql(
      `SELECT COALESCE(city, 'Unknown') AS label, COUNT(DISTINCT visitor_id)::int AS visitors
       FROM analytics_sessions
       WHERE started_at >= $1::timestamptz AND started_at <= $2::timestamptz AND city IS NOT NULL
       GROUP BY 1 ORDER BY visitors DESC, label ASC LIMIT 12`,
      [fromTs, toTs]
    ),
    sql(
      `SELECT COALESCE(device_type, 'desktop') AS label, COUNT(*)::int AS sessions
       FROM analytics_sessions
       WHERE started_at >= $1::timestamptz AND started_at <= $2::timestamptz
       GROUP BY 1 ORDER BY sessions DESC`,
      [fromTs, toTs]
    ),
    sql(
      `SELECT COALESCE(browser, 'Other') AS label, COUNT(*)::int AS sessions
       FROM analytics_sessions
       WHERE started_at >= $1::timestamptz AND started_at <= $2::timestamptz
       GROUP BY 1 ORDER BY sessions DESC`,
      [fromTs, toTs]
    ),
    sql(
      `SELECT COALESCE(source_type, 'direct') AS label, COUNT(*)::int AS sessions
       FROM analytics_sessions
       WHERE started_at >= $1::timestamptz AND started_at <= $2::timestamptz
       GROUP BY 1 ORDER BY sessions DESC`,
      [fromTs, toTs]
    ),
    sql(
      `SELECT referrer_host AS label, COUNT(*)::int AS sessions
       FROM analytics_sessions
       WHERE started_at >= $1::timestamptz AND started_at <= $2::timestamptz AND referrer_host IS NOT NULL
       GROUP BY 1 ORDER BY sessions DESC LIMIT 12`,
      [fromTs, toTs]
    ),
    sql(
      `SELECT target AS label, COUNT(*)::int AS views
       FROM analytics_events
       WHERE occurred_at >= $1::timestamptz AND occurred_at <= $2::timestamptz
         AND type = 'page_view' AND target IS NOT NULL
       GROUP BY 1 ORDER BY views DESC LIMIT 12`,
      [fromTs, toTs]
    ),
    sql(
      `SELECT target AS label, COUNT(*)::int AS views
       FROM analytics_events
       WHERE occurred_at >= $1::timestamptz AND occurred_at <= $2::timestamptz
         AND type = 'section_view' AND target IS NOT NULL
       GROUP BY 1 ORDER BY views DESC LIMIT 12`,
      [fromTs, toTs]
    ),
    sql(
      `SELECT target AS label,
              COUNT(*) FILTER (WHERE type = 'project_view')::int AS views,
              COUNT(*) FILTER (WHERE type = 'project_click')::int AS clicks,
              COUNT(*)::int AS interactions
       FROM analytics_events
       WHERE occurred_at >= $1::timestamptz AND occurred_at <= $2::timestamptz
         AND type IN ('project_view', 'project_click') AND target IS NOT NULL
       GROUP BY 1 ORDER BY interactions DESC, views DESC LIMIT 12`,
      [fromTs, toTs]
    ),
    sql(
      `SELECT type AS label, COUNT(*)::int AS total
       FROM analytics_events
       WHERE occurred_at >= $1::timestamptz AND occurred_at <= $2::timestamptz
         AND type IN ('cv_download', 'contact_click', 'social_click', 'nav_click', 'theme_toggle')
       GROUP BY 1 ORDER BY total DESC`,
      [fromTs, toTs]
    ),
    sql(
      `SELECT session_id, LEFT(visitor_id, 10) AS visitor_tag, started_at, ended_at,
              duration_ms, engagement_ms, end_reason, is_returning,
              country, city, device_type, browser, source_type, referrer_host, landing_page
       FROM analytics_sessions
       WHERE started_at >= $1::timestamptz AND started_at <= $2::timestamptz
       ORDER BY started_at DESC LIMIT 25`,
      [fromTs, toTs]
    ),
  ]);

  // Fill all days in range so charts have no gaps.
  const byDay = new Map(dailyRows.map((r) => [r.day, r]));
  const daily = [];
  const startMs = Date.parse(range.from + 'T00:00:00Z');
  const endMs = Date.parse(range.to + 'T00:00:00Z');
  for (let ms = startMs; ms <= endMs; ms += 86400000) {
    const day = new Date(ms).toISOString().slice(0, 10);
    const r = byDay.get(day);
    daily.push({
      date: day,
      sessions: num(r?.sessions),
      uniqueVisitors: num(r?.unique_visitors),
      engagementSec: Math.round(num(r?.engagement_ms) / 1000),
      durationSec: Math.round(num(r?.duration_ms) / 1000),
    });
  }

  const summary = summaryRows[0] || {};
  const interactionsMap = Object.fromEntries(interactionsRows.map((r) => [r.label, num(r.total)]));

  return {
    range: { from: range.from, to: range.to },
    kpis: {
      totalVisitors: num(summary.total_visitors),
      uniqueVisitors: num(summary.unique_visitors),
      returningVisitors: num(summary.returning_visitors),
      activeVisitors: num(activeRows[0]?.active_visitors),
      avgEngagementMs: num(summary.avg_engagement_ms),
      avgDurationMs: num(summary.avg_duration_ms),
      pageViews: num(summary.page_views),
      maxDurationMs: num(summary.max_duration_ms),
      allTimeTotalVisitors: num(allTimeRows[0]?.total_visitors),
      allTimeUniqueVisitors: num(allTimeRows[0]?.unique_visitors),
      cvDownloads: interactionsMap.cv_download || 0,
      contactClicks: interactionsMap.contact_click || 0,
      socialClicks: interactionsMap.social_click || 0,
      navClicks: interactionsMap.nav_click || 0,
      themeToggles: interactionsMap.theme_toggle || 0,
    },
    trends: {
      daily,
      weekly: weeklyRows.map((r) => ({
        period: r.week,
        sessions: num(r.sessions),
        uniqueVisitors: num(r.unique_visitors),
        engagementSec: Math.round(num(r.engagement_ms) / 1000),
      })),
      monthly: monthlyRows.map((r) => ({
        period: r.month,
        sessions: num(r.sessions),
        uniqueVisitors: num(r.unique_visitors),
        engagementSec: Math.round(num(r.engagement_ms) / 1000),
      })),
    },
    geo: {
      countries: countriesRows.map((r) => ({ label: r.label, visitors: num(r.visitors) })),
      cities: citiesRows.map((r) => ({ label: r.label, visitors: num(r.visitors) })),
    },
    devices: devicesRows.map((r) => ({ label: r.label, sessions: num(r.sessions) })),
    browsers: browsersRows.map((r) => ({ label: r.label, sessions: num(r.sessions) })),
    sources: sourcesRows.map((r) => ({ label: r.label, sessions: num(r.sessions) })),
    referrers: referrersRows.map((r) => ({ label: r.label, sessions: num(r.sessions) })),
    pages: pagesRows.map((r) => ({ label: r.label, views: num(r.views) })),
    sections: sectionsRows.map((r) => ({ label: r.label, views: num(r.views) })),
    projects: projectsRows.map((r) => ({
      label: r.label,
      views: num(r.views),
      clicks: num(r.clicks),
      interactions: num(r.interactions),
    })),
    interactions: interactionsRows.map((r) => ({ label: r.label, total: num(r.total) })),
    recentSessions: sessionsRows.map((r) => ({
      sessionTag: String(r.session_id).slice(0, 12),
      visitorTag: r.visitor_tag,
      startedAt: r.started_at,
      endedAt: r.ended_at,
      durationMs: num(r.duration_ms),
      engagementMs: num(r.engagement_ms),
      endReason: r.end_reason,
      isReturning: Boolean(r.is_returning),
      country: r.country || 'Unknown',
      city: r.city,
      deviceType: r.device_type,
      browser: r.browser,
      sourceType: r.source_type,
      referrerHost: r.referrer_host,
      landingPage: r.landing_page,
    })),
    generatedAt: new Date().toISOString(),
  };
}

module.exports = { getOverview, parseDateRange };
