/**
 * OJIMZ Portfolio — Main JavaScript
 * ----------------------------------------
 * Shared behavior across all pages.
 * - Mobile navigation toggle
 * - Close menu on link click / Escape / outside click
 * - Footer current year
 */

(() => {
  'use strict';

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

    // Close menu when a nav link is clicked
    siteNav.querySelectorAll('a[href]').forEach((link) => {
      link.addEventListener('click', () => {
        closeNav();
      });
    });

    // Close menu on Escape
    document.addEventListener('keydown', (event) => {
      if (event.key === 'Escape') {
        const wasOpen = navToggle.getAttribute('aria-expanded') === 'true';
        closeNav();
        if (wasOpen) navToggle.focus();
      }
    });

    // Close menu when clicking outside header/nav area
    document.addEventListener('click', (event) => {
      const isOpen = navToggle.getAttribute('aria-expanded') === 'true';
      if (!isOpen) return;

      const header = document.getElementById('site-header');
      if (header && !header.contains(event.target)) {
        closeNav();
      }
    });

    // Reset nav state when resizing to desktop
    const desktopQuery = window.matchMedia('(min-width: 980px)');
    desktopQuery.addEventListener('change', (e) => {
      if (e.matches) {
        closeNav();
      }
    });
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
