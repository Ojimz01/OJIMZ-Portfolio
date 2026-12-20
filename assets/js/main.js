/**
 * OJIMZ Portfolio — Main JavaScript
 * ----------------------------------------
 * Shared behavior across all pages.
 * - Theme toggle (light/dark, persisted)
 * - Mobile navigation toggle
 * - Close menu on link click / Escape / outside click
 * - Footer current year
 */

(() => {
  'use strict';

  // -----------------------------
  // Theme
  // -----------------------------
  const themeToggle = document.getElementById('theme-toggle');
  const root = document.documentElement;
  const storageKey = 'ojimz-theme';

  function systemTheme() {
    return window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  }

  function applyTheme(theme, persist) {
    const next = theme === 'dark' ? 'dark' : 'light';
    root.setAttribute('data-theme', next);
    if (themeToggle) {
      const isDark = next === 'dark';
      themeToggle.setAttribute('aria-pressed', String(isDark));
      themeToggle.setAttribute('aria-label', isDark ? 'Switch to light theme' : 'Switch to dark theme');
      themeToggle.textContent = isDark ? 'Light' : 'Dark';
      themeToggle.title = isDark ? 'Switch to light theme' : 'Switch to dark theme';
    }
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', next === 'dark' ? '#121018' : '#fbfbfd');
    if (persist) {
      try { localStorage.setItem(storageKey, next); } catch (_) { /* ignore */ }
    }
  }

  const savedTheme = (() => { try { return localStorage.getItem(storageKey); } catch (_) { return null; } })();
  applyTheme(savedTheme || root.getAttribute('data-theme') || systemTheme(), false);

  if (themeToggle) {
    themeToggle.addEventListener('click', () => {
      const current = root.getAttribute('data-theme') === 'dark' ? 'dark' : 'light';
      applyTheme(current === 'dark' ? 'light' : 'dark', true);
    });
  }

  // -----------------------------
  // Mobile navigation
  // -----------------------------
  const navToggle = document.getElementById('nav-toggle');
  const siteNav = document.getElementById('site-nav');

  function openNav() {
    if (!navToggle || !siteNav) return;
    navToggle.classList.add('is-open');
    siteNav.classList.add('is-open');
    navToggle.setAttribute('aria-expanded', 'true');
    navToggle.setAttribute('aria-label', 'Close menu');
  }

  function closeNav() {
    if (!navToggle || !siteNav) return;
    navToggle.classList.remove('is-open');
    siteNav.classList.remove('is-open');
    navToggle.setAttribute('aria-expanded', 'false');
    navToggle.setAttribute('aria-label', 'Open menu');
  }

  function toggleNav() {
    const isOpen = navToggle && navToggle.getAttribute('aria-expanded') === 'true';
    if (isOpen) {
      closeNav();
    } else {
      openNav();
    }
  }

  if (navToggle && siteNav) {
    navToggle.addEventListener('click', toggleNav);

    siteNav.querySelectorAll('a[href]').forEach((link) => {
      link.addEventListener('click', () => {
        closeNav();
      });
    });

    document.addEventListener('keydown', (event) => {
      if (event.key === 'Escape') {
        const wasOpen = navToggle.getAttribute('aria-expanded') === 'true';
        closeNav();
        if (wasOpen) navToggle.focus();
      }
    });

    document.addEventListener('click', (event) => {
      const isOpen = navToggle.getAttribute('aria-expanded') === 'true';
      if (!isOpen) return;
      const header = document.getElementById('site-header');
      if (header && !header.contains(event.target)) {
        closeNav();
      }
    });

    const desktopQuery = window.matchMedia('(min-width: 980px)');
    const handleDesktop = (e) => { if (e.matches) closeNav(); };
    if (desktopQuery.addEventListener) desktopQuery.addEventListener('change', handleDesktop);
    else if (desktopQuery.addListener) desktopQuery.addListener(handleDesktop);
  }

  // -----------------------------
  // Footer year
  // -----------------------------
  const yearEl = document.getElementById('current-year');
  if (yearEl) {
    yearEl.textContent = new Date().getFullYear();
  }

  // -----------------------------
  // Back to top (smooth fallback)
  // -----------------------------
  document.querySelectorAll('.back-to-top[href="#main-content"]').forEach((link) => {
    link.addEventListener('click', (event) => {
      const target = document.getElementById('main-content');
      if (!target) return;
      event.preventDefault();
      target.scrollIntoView({ behavior: 'smooth', block: 'start' });
      target.focus?.({ preventScroll: true });
    });
  });
})();
