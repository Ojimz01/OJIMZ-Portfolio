/**
 * OJIMZ Portfolio — Animation System
 * ----------------------------------------
 * Dependency-free enhancements:
 * - scroll progress
 * - one-time scroll reveals
 * - staggered groups / cards
 * - hero typing effect
 * - desktop-only cursor glow + card tilt
 * Fully disabled/simplified for reduced motion and touch/mobile.
 */

(() => {
  'use strict';

  const html = document.documentElement;
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const fineDesktop = window.matchMedia('(hover: hover) and (pointer: fine) and (min-width: 980px)').matches;

  if (!reducedMotion) html.classList.add('js-animations');

  // ---------- scroll progress ----------
  const progress = document.createElement('div');
  progress.className = 'scroll-progress';
  progress.setAttribute('aria-hidden', 'true');
  document.body.appendChild(progress);

  let ticking = false;
  function updateProgress() {
    const max = Math.max(document.documentElement.scrollHeight - window.innerHeight, 1);
    const ratio = Math.min(Math.max(window.scrollY / max, 0), 1);
    progress.style.transform = `scaleX(${ratio})`;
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
    '[data-reveal], [data-reveal-group], .site-footer'
  ));

  revealTargets.forEach((el) => {
    if (el.hasAttribute('data-reveal-group')) {
      Array.from(el.querySelectorAll('[data-reveal-item]')).forEach((item, index) => {
        item.style.setProperty('--item-delay', `${Math.min(index, 5) * 90}ms`);
      });
    }
    if (el.classList.contains('site-footer')) {
      html.querySelectorAll('.footer-inner > *, .footer-bottom > *').forEach((item, index) => {
        item.style.setProperty('--footer-delay', `${Math.min(index, 5) * 70}ms`);
      });
    }
  });

  function reveal(el) {
    if (el.classList.contains('is-visible')) return;
    el.classList.add('is-visible');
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

  let observer = null;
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

})();
