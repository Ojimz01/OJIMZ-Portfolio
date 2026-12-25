/**
 * Vercel Routing Middleware — guards the private analytics dashboard route.
 * Framework-agnostic (no Next.js import) using Web Crypto + standard Response.
 * Verifies the HMAC-SHA256 signed cookie issued by /api/admin/setup or /login.
 * API endpoints additionally enforce DB-backed session revocation and CSRF
 * validation (defense in depth), so logout and password changes take effect
 * across all sessions.
 */
const COOKIE_NAME = 'ojimz_admin';
const ADMIN_SUBJECT = 'ojimz-portfolio-admin';

function b64urlDecode(str) {
  const padded = str.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (str.length % 4)) % 4);
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

async function verifyAdminToken(token, secret) {
  if (!token || typeof token !== 'string' || !secret || secret.length < 32) return false;
  const parts = token.split('.');
  if (parts.length !== 2) return false;
  const [payload, sig] = parts;
  try {
    const key = await crypto.subtle.importKey(
      'raw',
      new TextEncoder().encode(`ojimz-analytics-v1|admin-cookie|${secret}`),
      { name: 'HMAC', hash: 'SHA-256' },
      false,
      ['verify']
    );
    const ok = await crypto.subtle.verify('HMAC', key, b64urlDecode(sig), new TextEncoder().encode(payload));
    if (!ok) return false;
    const data = JSON.parse(new TextDecoder().decode(b64urlDecode(payload)));
    return data.sub === ADMIN_SUBJECT &&
      typeof data.sid === 'string' && data.sid.length >= 16 &&
      Number.isInteger(data.ver) &&
      Number(data.exp) > Date.now() / 1000;
  } catch (_) {
    return false;
  }
}

function getCookie(request, name) {
  const header = request.headers.get('cookie') || '';
  for (const part of header.split(';')) {
    const idx = part.indexOf('=');
    if (idx < 0) continue;
    if (part.slice(0, idx).trim() === name) {
      try { return decodeURIComponent(part.slice(idx + 1).trim()); } catch (_) { return null; }
    }
  }
  return null;
}

export const config = {
  matcher: ['/admin/analytics', '/admin/analytics/', '/admin/analytics.html'],
};

export default async function middleware(request) {
  const valid = await verifyAdminToken(
    getCookie(request, COOKIE_NAME),
    process.env.ANALYTICS_SESSION_SECRET
  );
  if (!valid) {
    const loginUrl = new URL('/admin/login.html', request.url);
    loginUrl.searchParams.set('next', '/admin/analytics');
    return new Response(null, {
      status: 307,
      headers: {
        location: loginUrl.pathname + loginUrl.search,
        'cache-control': 'no-store',
        'x-content-type-options': 'nosniff',
        'x-frame-options': 'DENY',
        'referrer-policy': 'no-referrer',
      },
    });
  }
  // Returning undefined continues the routing chain to the static dashboard.
  return undefined;
}
