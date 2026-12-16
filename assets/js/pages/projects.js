/**
 * OJIMZ Portfolio — Projects Page Script
 * ----------------------------------------
 * Page-specific interactions for projects.html.
 * (Foundational setup — expand in later phases.)
 */

(() => {
  'use strict';

  const filterButtons = document.querySelectorAll('.filter-btn[data-filter]');
  const projectCards = document.querySelectorAll('.project-card');

  if (!filterButtons.length || !projectCards.length) return;

  // Basic filter foundation (currently only "all" is active).
  // Extend this when real categories are added to project cards.
  filterButtons.forEach((button) => {
    button.addEventListener('click', () => {
      const filter = button.dataset.filter;

      filterButtons.forEach((btn) => {
        btn.classList.toggle('is-active', btn === button);
        btn.setAttribute('aria-pressed', String(btn === button));
      });

      projectCards.forEach((card) => {
        const categories = (card.dataset.category || 'all').split(/\s+/);
        const shouldShow = filter === 'all' || categories.includes(filter);
        card.style.display = shouldShow ? '' : 'none';
      });
    });
  });
})();
