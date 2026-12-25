/**
 * OJIMZ Portfolio — Private analytics dashboard client.
 * Reads only server-aggregated, non-identifying data from /api/analytics/overview.
 * Authenticated mutations carry a server-issued, session-bound CSRF token.
 */
(() => {
  'use strict';

  const ENDPOINT = '/api/analytics/overview';
  const SVG_NS = 'http://www.w3.org/2000/svg';
  const $ = (id) => document.getElementById(id);

  const els = {
    status: $('status-indicator'),
    alert: $('status-alert'),
    from: $('from-date'),
    to: $('to-date'),
    apply: $('apply-range'),
    refresh: $('refresh-btn'),
    logout: $('logout-btn'),
    passwordBtn: $('password-btn'),
    accountIdentity: $('account-identity'),
    accountHandle: $('account-handle'),
    summary: $('range-summary'),
    kpis: $('kpi-grid'),
    trendChart: $('trend-chart'),
    trendSubtitle: $('trend-subtitle'),
    engagementChart: $('engagement-chart'),
    countries: $('countries'),
    cities: $('cities'),
    devices: $('devices'),
    browsers: $('browsers'),
    sources: $('sources'),
    referrers: $('referrers'),
    pages: $('pages'),
    sections: $('sections'),
    interactions: $('interactions'),
    projects: $('projects'),
    sessions: $('recent-sessions'),
    generated: $('generated-at'),
    sidebar: $('admin-sidebar'),
    scrim: $('sidebar-scrim'),
    menuToggle: $('menu-toggle'),
    sidebarClose: $('sidebar-close'),
    passwordDialog: $('password-dialog'),
    passwordForm: $('password-form'),
    passwordMessage: $('password-message'),
    passwordSubmit: $('password-submit'),
    currentPassword: $('current-password'),
    newPassword: $('new-password'),
    confirmPassword: $('confirm-password'),
  };

  let granularity = 'daily';
  let currentData = null;
  let loading = false;
  let csrfToken = '';

  function headers(extra = {}) {
    return { 'X-Ojimz-Admin': '1', ...(csrfToken ? { 'X-Ojimz-CSRF': csrfToken } : {}), ...extra };
  }

  function utcDay(offsetDays = 0) {
    return new Date(Date.now() - offsetDays * 86400000).toISOString().slice(0, 10);
  }

  function setPreset(days) {
    els.from.value = utcDay(days - 1);
    els.to.value = utcDay(0);
    document.querySelectorAll('.preset').forEach((btn) => {
      btn.setAttribute('aria-pressed', String(Number(btn.dataset.days) === days));
    });
    load();
  }

  function setStatus(text, state = '') {
    els.status.textContent = text;
    els.status.className = 'status-dot' + (state ? ' is-' + state : '');
  }

  function showAlert(text, kind = 'error') {
    if (!text) {
      els.alert.hidden = true;
      els.alert.textContent = '';
      return;
    }
    els.alert.hidden = false;
    els.alert.className = 'alert is-' + kind;
    els.alert.textContent = text;
  }

  function fmtInt(n) { return Number(n || 0).toLocaleString('en-US'); }

  function fmtDuration(ms) {
    const s = Math.round(Number(ms || 0) / 1000);
    if (s < 60) return `${s}s`;
    const m = Math.floor(s / 60);
    const rem = s % 60;
    if (m < 60) return rem ? `${m}m ${rem}s` : `${m}m`;
    return `${Math.floor(m / 60)}h ${m % 60}m`;
  }

  function fmtUtc(value) {
    if (!value) return '—';
    const d = new Date(value);
    if (Number.isNaN(d.getTime())) return '—';
    return d.toISOString().replace('T', ' ').slice(0, 16);
  }

  function svgEl(tag, attrs = {}, text = '') {
    const el = document.createElementNS(SVG_NS, tag);
    for (const [key, value] of Object.entries(attrs)) el.setAttribute(key, String(value));
    if (text) el.textContent = text;
    return el;
  }

  function clear(el) {
    while (el.firstChild) el.removeChild(el.firstChild);
  }

  function emptyState(el, title, detail) {
    clear(el);
    const wrap = document.createElement('div');
    wrap.className = 'empty-state';
    const rule = document.createElement('span');
    rule.className = 'empty-rule';
    const h = document.createElement('strong');
    h.textContent = title;
    const p = document.createElement('span');
    p.textContent = detail;
    wrap.append(rule, h, p);
    el.appendChild(wrap);
  }

  /** Grouped vertical bar chart with two series and sparse date labels. */
  function renderBarChart(container, points, options = {}) {
    clear(container);
    if (!points.length || points.every((p) => (p.a || 0) + (p.b || 0) === 0)) {
      emptyState(container, options.emptyTitle || 'No data in this range', options.empty || 'Measurements appear here once visitors arrive.');
      return;
    }
    const width = 700;
    const height = 220;
    const pad = { top: 14, right: 10, bottom: 30, left: 36 };
    const plotW = width - pad.left - pad.right;
    const plotH = height - pad.top - pad.bottom;
    const maxVal = Math.max(1, ...points.map((p) => Math.max(p.a || 0, p.b || 0)));
    const niceMax = Math.ceil(maxVal / (maxVal > 10 ? 5 : 1)) * (maxVal > 10 ? 5 : 1);

    const svg = svgEl('svg', {
      class: 'chart',
      viewBox: `0 0 ${width} ${height}`,
      preserveAspectRatio: 'xMidYMid meet',
      role: 'img',
      'aria-label': options.ariaLabel || 'Traffic chart',
    });

    for (let i = 0; i <= 4; i++) {
      const value = Math.round(niceMax * i / 4);
      const y = pad.top + plotH - (plotH * i / 4);
      svg.appendChild(svgEl('line', {
        x1: pad.left, y1: y, x2: width - pad.right, y2: y,
        stroke: 'rgba(34, 28, 53, 0.09)', 'stroke-width': 1,
      }));
      svg.appendChild(svgEl('text', {
        x: pad.left - 8, y: y + 3, 'text-anchor': 'end',
        fill: '#6f6980', 'font-size': 10, 'font-family': 'DM Sans, sans-serif',
      }, String(value)));
    }

    const slot = plotW / points.length;
    const showBars = options.twoSeries !== false;
    const barW = Math.min(showBars ? 14 : 24, Math.max(3, slot * (showBars ? 0.34 : 0.6)));
    const gap = showBars ? 2 : 0;

    points.forEach((p, idx) => {
      const centerX = pad.left + slot * idx + slot / 2;
      const a = Number(p.a || 0);
      const b = Number(p.b || 0);
      const ha = (a / niceMax) * plotH;
      const hb = (b / niceMax) * plotH;
      const xA = showBars ? centerX - barW - gap / 2 : centerX - barW / 2;
      const xB = showBars ? centerX + gap / 2 : 0;
      if (a > 0 || !showBars) {
        const rectA = svgEl('rect', {
          x: xA.toFixed(1), y: (pad.top + plotH - ha).toFixed(1),
          width: barW.toFixed(1), height: Math.max(1, ha).toFixed(1),
          rx: 2, class: 'chart-bar',
        });
        rectA.appendChild(svgEl('title', {}, `${p.label}: ${fmtInt(a)} ${options.aLabel || 'visits'}`));
        svg.appendChild(rectA);
      }
      if (showBars && b > 0) {
        const rectB = svgEl('rect', {
          x: xB.toFixed(1), y: (pad.top + plotH - hb).toFixed(1),
          width: barW.toFixed(1), height: Math.max(1, hb).toFixed(1),
          rx: 2, class: 'chart-bar secondary',
        });
        rectB.appendChild(svgEl('title', {}, `${p.label}: ${fmtInt(b)} ${options.bLabel || 'unique visitors'}`));
        svg.appendChild(rectB);
      }
      const step = Math.max(1, Math.ceil(points.length / 7));
      if (idx % step === 0 || idx === points.length - 1) {
        svg.appendChild(svgEl('text', {
          x: centerX.toFixed(1), y: height - 9, 'text-anchor': 'middle',
          fill: '#6f6980', 'font-size': 10, 'font-family': 'DM Sans, sans-serif',
        }, p.label));
      }
    });

    container.appendChild(svg);
  }

  function renderRows(container, items, valueFn, formatValue, emptyTitle = 'Nothing yet', emptyText = 'No entries recorded in this range.') {
    clear(container);
    if (!Array.isArray(items) || !items.length) {
      emptyState(container, emptyTitle, emptyText);
      return;
    }
    const max = Math.max(1, ...items.map(valueFn));
    items.forEach((item, index) => {
      const value = valueFn(item);
      const row = document.createElement('div');
      row.className = 'row';

      const top = document.createElement('div');
      top.className = 'row-top';
      const label = document.createElement('span');
      label.className = 'row-label';
      label.textContent = item.label;
      label.title = item.label;
      const val = document.createElement('span');
      val.className = 'row-value';
      const strong = document.createElement('strong');
      strong.textContent = formatValue(item, value);
      val.appendChild(strong);
      top.append(label, val);

      const track = document.createElement('div');
      track.className = 'bar-track';
      const fill = document.createElement('div');
      fill.className = 'bar-fill' + (index % 2 === 1 ? ' secondary' : '');
      fill.style.width = `${Math.max(2, Math.round((value / max) * 100))}%`;
      track.appendChild(fill);

      row.append(top, track);
      container.appendChild(row);
    });
  }

  function renderKpis(k) {
    clear(els.kpis);
    const cards = [
      ['Total visits', fmtInt(k.totalVisitors), `All-time: ${fmtInt(k.allTimeTotalVisitors)}`, false],
      ['Unique visitors', fmtInt(k.uniqueVisitors), `All-time: ${fmtInt(k.allTimeUniqueVisitors)}`, true],
      ['Returning visitors', fmtInt(k.returningVisitors), 'Anonymous repeat visitors', false],
      ['Active now', fmtInt(k.activeVisitors), 'Seen in the last 2 minutes', true],
      ['Avg active engagement', fmtDuration(k.avgEngagementMs), 'Excludes hidden / idle time', false],
      ['Avg total duration', fmtDuration(k.avgDurationMs), 'Wall-clock session span', false],
      ['Page views', fmtInt(k.pageViews), 'Across selected range', false],
      ['CV downloads', fmtInt(k.cvDownloads), `Contact clicks: ${fmtInt(k.contactClicks)}`, true],
    ];
    cards.forEach(([label, value, sub, accent], idx) => {
      const card = document.createElement('div');
      card.className = 'kpi' + (accent ? ' kpi-accent' : '');
      card.style.setProperty('--kpi-delay', `${Math.min(idx, 7) * 35}ms`);
      const l = document.createElement('div');
      l.className = 'kpi-label';
      l.textContent = label;
      const v = document.createElement('div');
      v.className = 'kpi-value';
      v.textContent = value;
      const s = document.createElement('div');
      s.className = 'kpi-sub';
      s.textContent = sub;
      card.append(l, v, s);
      els.kpis.appendChild(card);
    });
  }

  function renderTrends(data) {
    const points = (data.trends[granularity] || []).map((r) => ({
      label: granularity === 'daily' ? r.date.slice(5) : r.period.slice(2),
      a: r.sessions,
      b: r.uniqueVisitors,
      engagementSec: r.engagementSec || Math.round((r.engagement_ms || 0) / 1000),
    }));
    els.trendSubtitle.textContent = `${granularity === 'daily' ? 'Daily' : granularity === 'weekly' ? 'Weekly' : 'Monthly'} visits, unique visitors and active engagement`;
    renderBarChart(els.trendChart, points, { ariaLabel: 'Visits and unique visitors over time' });
    renderBarChart(
      els.engagementChart,
      points.map((p) => ({ label: p.label, a: Math.round((p.engagementSec || 0) / 60) })),
      {
        twoSeries: false, aLabel: 'active minutes',
        ariaLabel: 'Active engagement minutes over time',
        emptyTitle: 'No engagement time yet',
        empty: 'Active time is measured only while tabs are visible and active.',
      }
    );
  }

  function renderSessions(rows) {
    clear(els.sessions);
    if (!rows.length) {
      const tr = document.createElement('tr');
      const td = document.createElement('td');
      td.colSpan = 9;
      const empty = document.createElement('div');
      empty.className = 'table-empty';
      empty.textContent = 'No visitor sessions recorded in this range yet.';
      td.appendChild(empty);
      tr.appendChild(td);
      els.sessions.appendChild(tr);
      return;
    }
    rows.forEach((s) => {
      const tr = document.createElement('tr');
      const cells = [
        fmtUtc(s.startedAt),
        s.visitorTag,
        [s.country, s.city].filter(Boolean).join(' / '),
        [s.deviceType || 'desktop', s.browser || 'Other'].join(' / '),
        s.sourceType || 'direct',
        s.landingPage || '/',
        `${fmtDuration(s.engagementMs)} / ${fmtDuration(s.durationMs)}`,
        s.isReturning ? 'Returning' : 'New',
        s.endReason || 'active',
      ];
      cells.forEach((text, idx) => {
        const td = document.createElement('td');
        td.textContent = text;
        if (idx === 1) td.className = 'mono muted';
        if (idx === 6) td.title = `Active: ${fmtDuration(s.engagementMs)}, Total: ${fmtDuration(s.durationMs)}`;
        tr.appendChild(td);
      });
      els.sessions.appendChild(tr);
    });
  }

  function render(data) {
    currentData = data;
    els.summary.textContent = `Showing ${data.range.from} to ${data.range.to} (UTC) — visits, unique visitors and engagement`;
    renderKpis(data.kpis);
    renderTrends(data);
    renderRows(els.countries, data.geo.countries, (r) => r.visitors, (r, v) => `${fmtInt(v)} visitors`, 'No locations yet', 'Coarse geography appears once visitors arrive.');
    renderRows(els.cities, data.geo.cities, (r) => r.visitors, (r, v) => `${fmtInt(v)} visitors`, 'No cities yet', 'Only broad city labels are shown.');
    renderRows(els.devices, data.devices, (r) => r.sessions, (r, v) => `${fmtInt(v)} sessions`);
    renderRows(els.browsers, data.browsers, (r) => r.sessions, (r, v) => `${fmtInt(v)} sessions`);
    renderRows(els.sources, data.sources, (r) => r.sessions, (r, v) => `${fmtInt(v)} sessions`);
    renderRows(els.referrers, data.referrers, (r) => r.sessions, (r, v) => `${fmtInt(v)} sessions`, 'No referring sites', 'Direct visits and search do not list a referrer host.');
    renderRows(els.pages, data.pages, (r) => r.views, (r, v) => `${fmtInt(v)} views`);
    renderRows(els.sections, data.sections, (r) => r.views, (r, v) => `${fmtInt(v)} views`);
    renderRows(els.interactions, data.interactions, (r) => r.total, (r, v) => `${fmtInt(v)} clicks`, 'No interactions yet', 'CV downloads, contact clicks and social links appear here.');
    renderRows(
      els.projects,
      data.projects,
      (r) => r.interactions,
      (r) => `${fmtInt(r.views)} views / ${fmtInt(r.clicks)} clicks`,
      'No project activity yet',
      'Project card views and clicks appear here.'
    );
    renderSessions(data.recentSessions);
    els.generated.textContent = `Updated ${fmtUtc(data.generatedAt)} UTC`;
    setStatus('Live session', 'live');
  }

  async function load() {
    if (loading) return;
    loading = true;
    els.refresh.disabled = true;
    showAlert('');
    setStatus('Loading');
    const params = new URLSearchParams({ from: els.from.value, to: els.to.value });
    try {
      const res = await fetch(`${ENDPOINT}?${params}`, { headers: headers(), credentials: 'same-origin' });
      if (res.status === 401 || res.status === 403) {
        location.replace('/admin/login.html?next=/admin/analytics');
        return;
      }
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        if (res.status === 503) {
          showAlert('Analytics database or authentication is not configured on this deployment yet.', 'info');
          setStatus('Not configured', 'error');
        } else {
          showAlert(data.error || `Unable to load analytics (${res.status}).`);
          setStatus('Error', 'error');
        }
        return;
      }
      render(data);
    } catch (_) {
      showAlert('Network error while loading analytics.');
      setStatus('Offline', 'error');
    } finally {
      loading = false;
      els.refresh.disabled = false;
      els.kpis.setAttribute('aria-busy', 'false');
    }
  }

  // ---------- responsive sidebar & section navigation ----------
  function openSidebar() {
    els.sidebar.classList.add('is-open');
    els.scrim.hidden = false;
    els.menuToggle.setAttribute('aria-expanded', 'true');
    els.sidebarClose.focus();
  }
  function closeSidebar(returnFocus = true) {
    els.sidebar.classList.remove('is-open');
    els.scrim.hidden = true;
    els.menuToggle.setAttribute('aria-expanded', 'false');
    if (returnFocus) els.menuToggle.focus();
  }
  els.menuToggle.addEventListener('click', openSidebar);
  els.sidebarClose.addEventListener('click', () => closeSidebar());
  els.scrim.addEventListener('click', () => closeSidebar());
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && els.sidebar.classList.contains('is-open')) closeSidebar();
  });

  document.querySelectorAll('.sidebar-nav a').forEach((link) => {
    link.addEventListener('click', () => {
      document.querySelectorAll('.sidebar-nav a').forEach((a) => {
        a.classList.remove('is-active');
        a.removeAttribute('aria-current');
      });
      link.classList.add('is-active');
      link.setAttribute('aria-current', 'true');
      if (els.sidebar.classList.contains('is-open')) closeSidebar(false);
    });
  });

  if ('IntersectionObserver' in window) {
    const observer = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (!entry.isIntersecting) return;
        const id = entry.target.id;
        document.querySelectorAll('.sidebar-nav a').forEach((a) => {
          const active = a.dataset.nav === id;
          a.classList.toggle('is-active', active);
          if (active) a.setAttribute('aria-current', 'true');
          else a.removeAttribute('aria-current');
        });
      });
    }, { rootMargin: '-15% 0px -70% 0px', threshold: 0 });
    document.querySelectorAll('.anchor-section').forEach((section) => observer.observe(section));
  }

  // ---------- password change ----------
  function setPasswordMessage(text, info = false) {
    els.passwordMessage.textContent = text;
    els.passwordMessage.classList.toggle('is-info', info);
  }

  function updatePasswordStrength() {
    const val = els.newPassword.value;
    const rules = {
      length: val.length >= 12 && val.length <= 128,
      case: /[a-z]/.test(val) && /[A-Z]/.test(val),
      number: /[0-9]/.test(val),
      symbol: /[^A-Za-z0-9]/.test(val),
      common: !['password', 'qwerty', '123456', 'letmein', 'welcome', 'admin123'].some((w) => val.toLowerCase().includes(w)),
    };
    els.passwordDialog.querySelectorAll('#password-strength li').forEach((li) => {
      li.classList.toggle('met', Boolean(rules[li.dataset.rule]));
    });
  }
  els.newPassword.addEventListener('input', updatePasswordStrength);

  document.querySelectorAll('[data-toggle-password]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const input = $(btn.dataset.togglePassword);
      const showing = input.type === 'password';
      input.type = showing ? 'text' : 'password';
      btn.textContent = showing ? 'Hide' : 'Show';
      btn.setAttribute('aria-label', `${showing ? 'Hide' : 'Show'} ${input.labels?.[0]?.textContent || 'password'}`);
      btn.setAttribute('aria-pressed', String(showing));
    });
  });

  function closePasswordDialog() {
    els.passwordDialog.close();
    els.passwordForm.reset();
    updatePasswordStrength();
    setPasswordMessage('');
  }
  els.passwordBtn.addEventListener('click', () => {
    if (typeof els.passwordDialog.showModal === 'function') els.passwordDialog.showModal();
    else els.passwordDialog.setAttribute('open', '');
    els.currentPassword.focus();
  });
  $('password-cancel').addEventListener('click', closePasswordDialog);
  $('password-dismiss').addEventListener('click', closePasswordDialog);
  els.passwordDialog.addEventListener('click', (e) => {
    if (e.target === els.passwordDialog) closePasswordDialog();
  });

  els.passwordForm.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (els.newPassword.value !== els.confirmPassword.value) {
      setPasswordMessage('New passwords do not match.');
      els.confirmPassword.focus();
      return;
    }
    els.passwordSubmit.disabled = true;
    setPasswordMessage('Updating password…', true);
    try {
      const res = await fetch('/api/admin/password', {
        method: 'POST',
        headers: headers({ 'Content-Type': 'application/json' }),
        credentials: 'same-origin',
        body: JSON.stringify({
          currentPassword: els.currentPassword.value,
          newPassword: els.newPassword.value,
          confirmPassword: els.confirmPassword.value,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.ok) {
        setPasswordMessage(data.error || 'Unable to update password.');
        return;
      }
      if (data.csrfToken) csrfToken = data.csrfToken;
      showAlert('Password updated. Other signed-in sessions have been revoked.', 'info');
      closePasswordDialog();
    } catch (_) {
      setPasswordMessage('Network error. Please try again.');
    } finally {
      els.passwordSubmit.disabled = false;
    }
  });

  // ---------- filters & auth ----------
  document.querySelectorAll('.preset').forEach((btn) => {
    btn.addEventListener('click', () => setPreset(Number(btn.dataset.days)));
  });
  els.apply.addEventListener('click', () => {
    if (els.from.value && els.to.value) {
      document.querySelectorAll('.preset').forEach((b) => b.setAttribute('aria-pressed', 'false'));
      load();
    }
  });
  els.refresh.addEventListener('click', load);
  document.querySelectorAll('[data-granularity]').forEach((btn) => {
    btn.addEventListener('click', () => {
      granularity = btn.dataset.granularity;
      document.querySelectorAll('[data-granularity]').forEach((b) => {
        b.setAttribute('aria-pressed', String(b === btn));
      });
      if (currentData) renderTrends(currentData);
    });
  });
  els.logout.addEventListener('click', async () => {
    try {
      const res = await fetch('/api/admin/logout', {
        method: 'POST', headers: headers(), credentials: 'same-origin',
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.ok) {
        showAlert(data.error || 'Unable to sign out. Please try again.');
        return;
      }
      location.replace('/admin/login.html');
    } catch (_) {
      showAlert('Network error while signing out. Please try again.');
    }
  });

  // Verify session and obtain CSRF token, then fetch dashboard data.
  fetch('/api/admin/session', { headers: { 'X-Ojimz-Admin': '1' }, credentials: 'same-origin' })
    .then((r) => r.ok ? r.json() : { authenticated: false })
    .then((data) => {
      if (!data.authenticated) {
        location.replace('/admin/login.html?next=/admin/analytics');
        return;
      }
      csrfToken = data.csrfToken || '';
      if (data.identity) {
        els.accountIdentity.textContent = data.identity.email;
        els.accountHandle.textContent = '@' + data.identity.username;
      }
      setPreset(30);
    })
    .catch(() => {
      showAlert('Unable to verify admin session.');
      setStatus('Error', 'error');
    });
})();
