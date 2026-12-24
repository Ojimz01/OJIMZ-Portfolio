/**
 * OJIMZ Portfolio — Privacy-conscious visitor analytics client
 * ----------------------------------------
 * - Anonymous random identifier in localStorage (never linked to identity)
 * - Session continuity across refreshes via sessionStorage
 * - Active engagement time excludes hidden tabs and >30s inactivity
 * - Separate wall-clock duration vs. estimated active engagement
 * - Fire-and-forget delivery (sendBeacon / keepalive fetch), zero navigation impact
 * - Respects Do Not Track / Global Privacy Control
 */
(() => {
  'use strict';

  if (navigator.doNotTrack === '1' || window.doNotTrack === '1' || navigator.globalPrivacyControl === true) return;

  const ENDPOINT = document.querySelector('meta[name="analytics-endpoint"]')?.content || '/api/analytics/collect';
  const ANON_KEY = 'ojimz-anon-id';
  const SESSION_KEY = 'ojimz-analytics-session';
  const IDLE_MS = 30000;
  const HEARTBEAT_MS = 20000;
  const GRACE_MS = 15000;
  const ID_RE = /^[a-zA-Z0-9_-]{16,64}$/;

  const store = {
    get(key, scope = 'local') {
      try { return (scope === 'session' ? sessionStorage : localStorage).getItem(key); } catch (_) { return null; }
    },
    set(key, value, scope = 'local') {
      try { (scope === 'session' ? sessionStorage : localStorage).setItem(key, value); } catch (_) { /* ignore */ }
    },
    remove(key, scope = 'local') {
      try { (scope === 'session' ? sessionStorage : localStorage).removeItem(key); } catch (_) { /* ignore */ }
    },
  };

  function newAnonId() {
    if (crypto && typeof crypto.randomUUID === 'function') return crypto.randomUUID();
    const bytes = new Uint8Array(16);
    crypto.getRandomValues(bytes);
    return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
  }

  let anonId = store.get(ANON_KEY);
  if (!anonId || !ID_RE.test(anonId)) {
    anonId = newAnonId();
    store.set(ANON_KEY, anonId);
  }

  let session = null;
  let seq = 0;
  let activeAccum = 0;
  let wallAccum = 0;
  let lastTick = Date.now();
  let lastActivity = Date.now();
  let paused = document.hidden;
  let ready = false;
  let restarting = false;
  const pending = [];

  function currentPath() {
    const raw = location.pathname || '/';
    return raw === '/index.html' ? '/' : raw;
  }

  function persistSession(extra = {}) {
    if (!session) return;
    store.set(SESSION_KEY, JSON.stringify({ ...session, ...extra }), 'session');
  }

  function send(payload, beacon = false) {
    if (!session) return;
    const body = JSON.stringify({
      ...payload,
      sessionId: session.id,
      path: currentPath(),
      seq: ++seq,
    });
    persistSession({ seq });

    if (beacon && navigator.sendBeacon) {
      try {
        const blob = new Blob([body], { type: 'application/json' });
        if (navigator.sendBeacon(ENDPOINT, blob)) return;
      } catch (_) { /* fall through */ }
    }
    try {
      fetch(ENDPOINT, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body,
        keepalive: true,
        credentials: 'same-origin',
      })
        .then((r) => (r.ok ? r.json() : null))
        .then((data) => { if (data && data.ended && !restarting) { restarting = true; nextSession(); } })
        .catch(() => {});
    } catch (_) { /* ignore */ }
  }

  function flushActive(now = Date.now()) {
    const elapsed = Math.max(0, now - lastTick);
    let active = 0;
    if (!paused && !document.hidden) {
      const sinceActivity = Math.max(0, now - lastActivity);
      const effectiveEnd = sinceActivity <= IDLE_MS ? now : lastActivity + IDLE_MS;
      active = Math.max(0, Math.min(elapsed, effectiveEnd - lastTick));
    }
    activeAccum += Math.round(active);
    wallAccum += Math.round(elapsed);
    lastTick = now;
    return { activeDeltaMs: activeAccum, totalDeltaMs: wallAccum };
  }

  function takeDeltas(now = Date.now()) {
    const deltas = flushActive(now);
    activeAccum = 0;
    wallAccum = 0;
    return deltas;
  }

  function markActivity() {
    const now = Date.now();
    if (document.hidden) return;
    if (paused || now - lastActivity > IDLE_MS) {
      flushActive(now);
      paused = false;
    }
    lastActivity = now;
  }

  function emitEvent(type, target, dedupe = false) {
    if (!ready || !session) {
      pending.push({ type: 'event', event: { type, target } });
      return;
    }
    if (dedupe) {
      const key = `ojimz-seen-${type}-${target}`;
      if (store.get(key, 'session')) return;
      store.set(key, '1', 'session');
    }
    send({ type: 'event', event: { type, target } });
  }

  function nextSession() {
    seq = 0;
    activeAccum = 0;
    wallAccum = 0;
    lastTick = Date.now();
    lastActivity = Date.now();
    paused = document.hidden;
    ready = false;

    fetch(ENDPOINT, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        type: 'session_start',
        anonId,
        path: currentPath(),
        referrer: document.referrer || undefined,
        viewportWidth: window.innerWidth,
      }),
      credentials: 'same-origin',
    })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (!data || !data.ok || !data.sessionId) return;
        session = { id: data.sessionId, endedAt: null };
        ready = true;
        persistSession();
        send({ type: 'event', event: { type: 'page_view', target: currentPath() } });
        while (pending.length) send(pending.shift());
      })
      .catch(() => { /* analytics never interrupts the visit */ });
  }

  function resumeOrStart() {
    let saved = null;
    try { saved = JSON.parse(store.get(SESSION_KEY, 'session') || 'null'); } catch (_) { saved = null; }
    if (saved && saved.id && Number.isInteger(saved.seq) && (!saved.endedAt || Date.now() - saved.endedAt < GRACE_MS)) {
      session = { id: saved.id, endedAt: null };
      seq = saved.seq;
      ready = true;
      lastTick = Date.now();
      lastActivity = Date.now();
      paused = document.hidden;
      send({ type: 'session_resume', activeDeltaMs: 0, totalDeltaMs: 0 });
      send({ type: 'event', event: { type: 'page_view', target: currentPath() } });
      return;
    }
    nextSession();
  }

  // ---------- activity & visibility ----------
  ['mousemove', 'keydown', 'scroll', 'click', 'touchstart'].forEach((evt) => {
    window.addEventListener(evt, markActivity, { passive: true });
  });

  window.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      const deltas = takeDeltas();
      paused = true;
      send({ type: 'heartbeat', ...deltas }, true);
    } else {
      markActivity();
      const deltas = takeDeltas();
      send({ type: 'session_resume', ...deltas });
    }
  });

  window.addEventListener('pagehide', () => {
    if (!session) return;
    const deltas = takeDeltas();
    send({ type: 'session_end', ...deltas, endReason: 'pagehide' }, true);
    persistSession({ endedAt: Date.now() });
  }, { capture: true });

  window.setInterval(() => {
    if (!ready || document.hidden) return;
    const now = Date.now();
    if (now - lastActivity > IDLE_MS * 5) return; // stop heartbeats on idle tabs
    const deltas = takeDeltas(now);
    if (deltas.activeDeltaMs > 0 || deltas.totalDeltaMs > 0) {
      send({ type: 'heartbeat', ...deltas });
    }
  }, HEARTBEAT_MS);

  // ---------- section views ----------
  if ('IntersectionObserver' in window) {
    const sections = document.querySelectorAll('main section[id], [data-analytics-section]');
    if (sections.length) {
      const io = new IntersectionObserver((entries) => {
        entries.forEach((entry) => {
          if (!entry.isIntersecting) return;
          const label = entry.target.getAttribute('data-analytics-section') || entry.target.id;
          if (label && /^[a-zA-Z0-9_-]{1,60}$/.test(label)) emitEvent('section_view', label, true);
          io.unobserve(entry.target);
        });
      }, { threshold: 0.25 });
      sections.forEach((el) => io.observe(el));
    }
  }

  // ---------- project card views ----------
  if ('IntersectionObserver' in window) {
    const cards = document.querySelectorAll('.project-card[data-analytics-project]');
    if (cards.length) {
      const io = new IntersectionObserver((entries) => {
        entries.forEach((entry) => {
          if (!entry.isIntersecting) return;
          const label = entry.target.getAttribute('data-analytics-project');
          if (label) emitEvent('project_view', label, true);
          io.unobserve(entry.target);
        });
      }, { threshold: 0.4 });
      cards.forEach((el) => io.observe(el));
    }
  }

  // ---------- interaction clicks ----------
  const SOCIAL_DOMAINS = {
    'github.com': 'GitHub', 'www.github.com': 'GitHub',
    'tiktok.com': 'TikTok', 'www.tiktok.com': 'TikTok',
    'instagram.com': 'Instagram', 'www.instagram.com': 'Instagram',
    'snapchat.com': 'Snapchat', 'www.snapchat.com': 'Snapchat',
    'linkedin.com': 'LinkedIn', 'www.linkedin.com': 'LinkedIn',
    'x.com': 'X', 'twitter.com': 'Twitter',
  };

  document.addEventListener('click', (event) => {
    const el = event.target.closest?.('[data-analytics], a[href], button');
    if (!el) return;

    const explicit = el.getAttribute('data-analytics');
    if (explicit) {
      const label = el.getAttribute('data-analytics-label') || el.textContent?.trim().slice(0, 80) || '';
      emitEvent(explicit, label);
      return;
    }

    const href = el.getAttribute('href') || '';
    if (/\.pdf(\?|$)/i.test(href) || el.hasAttribute('download')) {
      emitEvent('cv_download', el.textContent?.trim().slice(0, 80) || 'CV');
      return;
    }
    if (href.toLowerCase().startsWith('mailto:')) {
      emitEvent('contact_click', 'Email');
      return;
    }
    if (el.classList?.contains('nav-link')) {
      emitEvent('nav_click', el.textContent?.trim().slice(0, 60) || 'Navigation');
      return;
    }
    if (el.id === 'theme-toggle') {
      emitEvent('theme_toggle', el.getAttribute('aria-pressed') === 'true' ? 'Dark' : 'Light');
      return;
    }
    if (/^https?:/i.test(href)) {
      try {
        const host = new URL(href, location.href).hostname.toLowerCase();
        if (SOCIAL_DOMAINS[host]) {
          emitEvent('social_click', SOCIAL_DOMAINS[host]);
          return;
        }
      } catch (_) { /* ignore */ }
    }
    const card = el.closest?.('.project-card[data-analytics-project]');
    if (card) emitEvent('project_click', card.getAttribute('data-analytics-project'));
  }, { passive: true });

  resumeOrStart();
})();
