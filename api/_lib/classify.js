/**
 * Privacy-friendly coarse classification helpers.
 * Only broad categories are stored — no fingerprinting, no raw IPs,
 * no referrer query strings, no user-agent strings.
 */
'use strict';

const KNOWN_PATHS = new Set([
  '/', '/index.html', '/about.html', '/skills.html', '/projects.html',
  '/resume.html', '/contact.html', '/projects/smart-community-platform.html',
  '/admin/analytics', '/admin/login',
]);

const SOCIAL_HOSTS = [
  'github.com', 'www.github.com', 'tiktok.com', 'www.tiktok.com',
  'instagram.com', 'www.instagram.com', 'snapchat.com', 'www.snapchat.com',
  'twitter.com', 'x.com', 'linkedin.com', 'www.linkedin.com',
  'facebook.com', 'www.facebook.com', 'youtube.com', 'www.youtube.com',
];

const SEARCH_HOSTS = [
  'google.', 'bing.', 'duckduckgo.', 'yahoo.', 'ecosia.', 'brave.',
  'search.', 'yandex.', 'baidu.',
];

function clampText(value, max = 80) {
  if (typeof value !== 'string') return null;
  const cleaned = value.replace(/[\u0000-\u001f\u007f]/g, '').trim();
  if (!cleaned) return null;
  return cleaned.slice(0, max);
}

/** Normalized page path without query or fragment. */
function cleanPath(raw, fallback = '/') {
  if (typeof raw !== 'string' || !raw.startsWith('/')) return fallback;
  let pathname;
  try {
    pathname = new URL(raw, 'https://ojimz-portfolio.vercel.app').pathname;
  } catch (_) {
    return fallback;
  }
  if (!/^\/[A-Za-z0-9/_\-.%]*$/.test(pathname)) return fallback;
  if (pathname.length > 120) return fallback;
  if (!KNOWN_PATHS.has(pathname) && !pathname.startsWith('/admin/')) return fallback;
  return pathname === '/index.html' ? '/' : pathname;
}

/** Extract hostname only, stripping path, credentials and query parameters. */
function cleanReferrer(raw) {
  if (typeof raw !== 'string' || !raw.trim()) return null;
  try {
    const url = new URL(raw);
    if (!/^https?:$/.test(url.protocol)) return null;
    const host = url.hostname.toLowerCase().replace(/^www\./, '');
    if (!host || host.length > 100) return null;
    return host;
  } catch (_) {
    return null;
  }
}

function classifyDevice(ua, viewportWidth) {
  const width = Number(viewportWidth);
  if (/ipad|tablet|playbook|silk/i.test(ua) || (/android/i.test(ua) && !/mobile/i.test(ua))) return 'tablet';
  if (/mobile|iphone|ipod|android.*mobile|windows phone|blackberry/i.test(ua)) return 'mobile';
  if (Number.isFinite(width) && width > 0 && width < 600) return 'mobile';
  if (Number.isFinite(width) && width >= 600 && width < 980) return 'tablet';
  return 'desktop';
}

function classifyBrowser(ua) {
  if (/edg\/|edgios\/|edge\//i.test(ua)) return 'Edge';
  if (/opera\/|opr\//i.test(ua)) return 'Opera';
  if (/firefox\/|fxios\//i.test(ua)) return 'Firefox';
  if (/chrome\/|crios\//i.test(ua) && !/chromium/i.test(ua)) return 'Chrome';
  if (/safari\//i.test(ua) && !/chrome|crios|android/i.test(ua)) return 'Safari';
  return 'Other';
}

function classifySource(referrerHost, referrerRaw) {
  if (!referrerHost) return 'direct';
  if (SOCIAL_HOSTS.includes(referrerHost)) return 'social';
  if (SEARCH_HOSTS.some((prefix) => referrerHost.startsWith(prefix))) return 'search';
  // Internal navigations (same portfolio host) are not external traffic sources.
  const lower = String(referrerRaw || '').toLowerCase();
  if (lower.includes('ojimz-portfolio.vercel.app') || lower.includes('localhost')) return 'direct';
  return 'referral';
}

function coarseGeo(req) {
  // Vercel provides coarse country/city derived from edge IP — never store raw IP.
  const country = clampText(req.headers['x-vercel-ip-country'], 8);
  let city = clampText(req.headers['x-vercel-ip-city'], 60);
  if (city) {
    try { city = decodeURIComponent(city); } catch (_) { /* keep as-is */ }
  }
  return {
    country: country ? country.toUpperCase() : 'Unknown',
    city: city || null,
  };
}

module.exports = {
  clampText, cleanPath, cleanReferrer, classifyDevice,
  classifyBrowser, classifySource, coarseGeo, SOCIAL_HOSTS,
};
