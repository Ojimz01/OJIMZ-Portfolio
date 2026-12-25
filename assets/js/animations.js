/**
 * OJIMZ Portfolio — Animation System
 * ----------------------------------------
 * Dependency-free enhancements:
 * - scroll progress
 * - one-time scroll reveals and staggered groups
 * - About journey timeline reveal
 * - hero typing effect
 * - desktop-only cursor glow, subtle 3D card tilt and magnetic buttons
 * - scroll-aware header state
 * Fully disabled/simplified for reduced motion and touch/mobile.
 */

(() => {
  'use strict';

  const html = document.documentElement;
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const fineDesktop = window.matchMedia('(hover: hover) and (pointer: fine) and (min-width: 980px)').matches;
  const finePointer = window.matchMedia('(hover: hover) and (pointer: fine)').matches;

  if (!reducedMotion) html.classList.add('js-animations');

  // ---------- scroll progress ----------
  const progress = document.createElement('div');
  progress.className = 'scroll-progress';
  progress.setAttribute('aria-hidden', 'true');
  document.body.appendChild(progress);

  const header = document.getElementById('site-header');
  let ticking = false;
  function updateProgress() {
    const max = Math.max(document.documentElement.scrollHeight - window.innerHeight, 1);
    const ratio = Math.min(Math.max(window.scrollY / max, 0), 1);
    progress.style.transform = `scaleX(${ratio})`;
    if (header) header.classList.toggle('is-scrolled', window.scrollY > 24);
    ticking = false;
  }
  window.addEventListener('scroll', () => {
    if (ticking) return;
    ticking = true;
    requestAnimationFrame(updateProgress);
  }, { passive: true });
  updateProgress();

  // ---------- one-time scroll reveals ----------
  const revealTargets = Array.from(document.querySelectorAll(
    '[data-reveal], [data-reveal-group], [data-timeline], .site-footer'
  ));

  revealTargets.forEach((el) => {
    if (el.hasAttribute('data-reveal-group') || el.hasAttribute('data-timeline')) {
      Array.from(el.querySelectorAll('[data-reveal-item], [data-timeline-item]')).forEach((item, index) => {
        item.style.setProperty('--item-delay', `${Math.min(index, 5) * 90}ms`);
      });
    }
    if (el.classList.contains('site-footer')) {
      Array.from(html.querySelectorAll('.footer-inner > *, .footer-bottom > *')).forEach((item, index) => {
        item.style.setProperty('--footer-delay', `${Math.min(index, 5) * 70}ms`);
      });
    }
  });

  let observer = null;

  function markTiltReady(scope) {
    if (!finePointer) return;
    const cards = [];
    if (scope.matches && scope.matches('.project-card, [data-tilt]')) cards.push(scope);
    if (scope.querySelectorAll) {
      Array.from(scope.querySelectorAll('.project-card, [data-tilt]')).forEach((card) => cards.push(card));
    }
    Array.from(new Set(cards)).forEach((card) => card.classList.add('tilt-ready'));
  }

  function reveal(el) {
    if (el.classList.contains('is-visible')) return;
    el.classList.add('is-visible');
    markTiltReady(el);
    if (observer) observer.unobserve(el);
  }

  function inView(el) {
    const rect = el.getBoundingClientRect();
    return rect.top < window.innerHeight * 0.94 && rect.bottom > 0;
  }

  let revealTicking = false;
  function checkReveals() {
    revealTargets.forEach((el) => { if (inView(el)) reveal(el); });
    revealTicking = false;
  }
  function queueRevealCheck() {
    if (revealTicking) return;
    revealTicking = true;
    requestAnimationFrame(checkReveals);
  }

  if (reducedMotion) {
    revealTargets.forEach(reveal);
  } else {
    if ('IntersectionObserver' in window) {
      observer = new IntersectionObserver((entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) reveal(entry.target);
        });
      }, { rootMargin: '0px 0px -8% 0px', threshold: 0.08 });
      revealTargets.forEach((el) => observer.observe(el));
    }
    window.addEventListener('scroll', queueRevealCheck, { passive: true });
    window.addEventListener('resize', queueRevealCheck, { passive: true });
    checkReveals();
  }

  // ---------- hero typing ----------
  const typing = document.querySelector('[data-typing]');
  if (typing && !reducedMotion) {
    const phrases = (typing.dataset.typing || '')
      .split('|')
      .map((s) => s.trim())
      .filter(Boolean);
    if (phrases.length) {
      let phraseIndex = 0;
      let charIndex = 0;
      let deleting = false;
      typing.textContent = phrases[0];

      const tick = () => {
        const phrase = phrases[phraseIndex];
        charIndex += deleting ? -1 : 1;
        typing.textContent = phrase.slice(0, charIndex);

        let delay = deleting ? 40 : 75;
        if (!deleting && charIndex === phrase.length) {
          deleting = true;
          delay = 1800;
        } else if (deleting && charIndex === 0) {
          deleting = false;
          phraseIndex = (phraseIndex + 1) % phrases.length;
          delay = 350;
        }
        window.setTimeout(tick, delay);
      };
      window.setTimeout(tick, 900);
    }
  }

  // ---------- desktop cursor glow ----------
  if (fineDesktop && !reducedMotion) {
    const glow = document.createElement('div');
    glow.className = 'cursor-glow';
    glow.setAttribute('aria-hidden', 'true');
    document.body.appendChild(glow);

    let glowX = -400;
    let glowY = -400;
    let glowRaf = 0;
    function renderGlow() {
      glow.style.transform = `translate3d(${glowX}px, ${glowY}px, 0) translate(-50%, -50%)`;
      glowRaf = 0;
    }
    window.addEventListener('mousemove', (event) => {
      glowX = event.clientX;
      glowY = event.clientY;
      glow.classList.add('is-active');
      if (!glowRaf) glowRaf = requestAnimationFrame(renderGlow);
    }, { passive: true });
    document.addEventListener('mouseleave', () => glow.classList.remove('is-active'));
  }

  // ---------- pointer-following tilt for every project card ----------
  if (finePointer && !reducedMotion) {
    const tiltResets = [];
    document.querySelectorAll('.project-card, [data-tilt]').forEach((card) => {
      if (card.__ojimzTiltBound) return;
      card.__ojimzTiltBound = true;
      if (card.classList.contains('is-visible')) card.classList.add('tilt-ready');

      function resetTilt() {
        card.style.setProperty('--tilt-x', '0deg');
        card.style.setProperty('--tilt-y', '0deg');
      }
      tiltResets.push(resetTilt);
      card.addEventListener('mousemove', (event) => {
        const rect = card.getBoundingClientRect();
        if (!rect.width || !rect.height) return;
        const x = (event.clientX - rect.left) / rect.width - 0.5;
        const y = (event.clientY - rect.top) / rect.height - 0.5;
        card.style.setProperty('--tilt-y', `${(x * 5).toFixed(2)}deg`);
        card.style.setProperty('--tilt-x', `${(-y * 5).toFixed(2)}deg`);
      }, { passive: true });
      card.addEventListener('mouseleave', resetTilt);
      card.addEventListener('focusout', (event) => {
        if (!card.contains(event.relatedTarget)) resetTilt();
      });
    });
    window.addEventListener('blur', () => tiltResets.forEach((reset) => reset()));
  }

  // ---------- magnetic primary buttons (fine pointer only) ----------
  if (finePointer && !reducedMotion) {
    const strength = 5;
    document.querySelectorAll('.btn-primary, [data-magnetic]').forEach((button) => {
      if (button.__ojimzMagneticBound) return;
      button.__ojimzMagneticBound = true;
      button.classList.add('magnetic-btn');

      let raf = 0;
      let x = 0;
      let y = 0;

      function reset() {
        button.classList.remove('is-magnetic');
        button.style.setProperty('--mag-x', '0px');
        button.style.setProperty('--mag-y', '0px');
        if (raf) {
          cancelAnimationFrame(raf);
          raf = 0;
        }
      }

      button.addEventListener('pointermove', (event) => {
        if (event.pointerType !== 'mouse') return;
        const rect = button.getBoundingClientRect();
        if (!rect.width || !rect.height) return;
        x = (((event.clientX - rect.left) / rect.width) - 0.5) * strength * 2;
        y = (((event.clientY - rect.top) / rect.height) - 0.5) * strength * 2;
        button.classList.add('is-magnetic');
        if (!raf) {
          raf = requestAnimationFrame(() => {
            button.style.setProperty('--mag-x', `${x.toFixed(2)}px`);
            button.style.setProperty('--mag-y', `${y.toFixed(2)}px`);
            raf = 0;
          });
        }
      }, { passive: true });
      button.addEventListener('pointerleave', reset);
      button.addEventListener('pointercancel', reset);
      button.addEventListener('blur', reset);
    });
  }
})();
