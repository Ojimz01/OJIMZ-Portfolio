/**
 * Shared HTTP helpers for OJIMZ Analytics serverless functions.
 * Runs on Node.js with zero external dependencies.
 */
'use strict';

const crypto = require('crypto');

const MAX_BODY_BYTES = 16 * 1024;

function baseHeaders(extra = {}) {
  return {
    'x-content-type-options': 'nosniff',
    'x-frame-options': 'DENY',
    'referrer-policy': 'strict-origin-when-cross-origin',
    'permissions-policy': 'camera=(), microphone=(), geolocation=()',
    ...extra,
  };
}

function json(res, status, body, extra = {}) {
  const headers = baseHeaders({
    'content-type': 'application/json; charset=utf-8',
    'cache-control': 'no-store, max-age=0',
    ...extra,
  });
  res.statusCode = status;
  res.setHeader('content-type', headers['content-type']);
  res.setHeader('cache-control', headers['cache-control']);
  for (const [key, value] of Object.entries(headers)) {
    if (key !== 'content-type' && key !== 'cache-control') res.setHeader(key, value);
  }
  res.end(JSON.stringify(body));
}

function readJson(req) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on('data', (chunk) => {
      size += chunk.length;
      if (size > MAX_BODY_BYTES) {
        reject(Object.assign(new Error('Payload too large'), { status: 413 }));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      try {
        const raw = Buffer.concat(chunks).toString('utf8');
        if (!raw) return resolve({});
        const value = JSON.parse(raw);
        if (!value || typeof value !== 'object' || Array.isArray(value)) {
          return reject(Object.assign(new Error('Invalid JSON object'), { status: 400 }));
        }
        resolve(value);
      } catch (_) {
        reject(Object.assign(new Error('Invalid JSON'), { status: 400 }));
      }
    });
    req.on('error', reject);
  });
}

function headerString(req, name) {
  const value = req.headers[name.toLowerCase()];
  return typeof value === 'string' ? value.trim() : '';
}

function clientHash(req) {
  const secret = process.env.ANALYTICS_SESSION_SECRET || '';
  const forwarded = headerString(req, 'x-forwarded-for').split(',')[0].trim();
  const ip = forwarded || headerString(req, 'x-real-ip') || 'unknown';
  // Rotating daily salt: raw IP is never persisted anywhere.
  const day = new Date().toISOString().slice(0, 10);
  return crypto.createHmac('sha256', secret || 'no-secret')
    .update(`${ip}|${day}`)
    .digest('hex')
    .slice(0, 32);
}

function sameOrigin(req) {
  const origin = headerString(req, 'origin');
  if (!origin) return true; // e.g. sendBeacon / server-side test requests
  try {
    const originHost = new URL(origin).host;
    const host = headerString(req, 'x-forwarded-host').split(',')[0].trim() || headerString(req, 'host');
    if (originHost === host) return true;
    if (originHost === 'ojimz-portfolio.vercel.app') return true;
    return false;
  } catch (_) {
    return false;
  }
}

/** Stricter admin-mutation origin check: requires a browser Origin header. */
function sameOriginStrict(req) {
  const origin = headerString(req, 'origin');
  if (!origin) return false;
  return sameOrigin(req);
}

function safeEqual(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string') return false;
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  return bufA.length === bufB.length && crypto.timingSafeEqual(bufA, bufB);
}

module.exports = { json, readJson, headerString, clientHash, sameOrigin, sameOriginStrict, safeEqual, baseHeaders };
