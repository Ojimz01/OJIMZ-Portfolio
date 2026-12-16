/**
 * OJIMZ Portfolio — Contact Page Script
 * ----------------------------------------
 * Page-specific interactions for contact.html.
 * (Foundational setup — expand in later phases.)
 */

(() => {
  'use strict';

  const form = document.getElementById('contact-form');
  const statusEl = document.getElementById('form-status');
  const emailLink = document.getElementById('contact-email');
  const copyButton = document.getElementById('copy-email');
  const copyStatus = document.getElementById('copy-status');
  const emailAddress = emailLink?.textContent.trim() || 'ojimadaniel2013@gmail.com';

  let copyResetTimer;

  async function copyText(text) {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text);
      return;
    }

    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.setAttribute('readonly', '');
    textarea.style.position = 'fixed';
    textarea.style.top = '-1000px';
    textarea.style.opacity = '0';
    document.body.appendChild(textarea);
    textarea.select();
    const copied = document.execCommand('copy');
    textarea.remove();
    if (!copied) throw new Error('Copy failed');
  }

  copyButton?.addEventListener('click', async () => {
    try {
      await copyText(emailAddress);
      copyStatus.textContent = 'Email copied to clipboard.';
      copyStatus.classList.remove('is-error');
      copyButton.textContent = 'Copied';

      window.clearTimeout(copyResetTimer);
      copyResetTimer = window.setTimeout(() => {
        copyButton.textContent = 'Copy email';
        copyStatus.textContent = '';
      }, 2400);
    } catch (error) {
      copyStatus.textContent = 'Copy failed. Select the email address to copy it manually.';
      copyStatus.classList.add('is-error');
    }
  });

  if (!form) return;

  function showStatus(message, type) {
    if (!statusEl) return;
    statusEl.textContent = message;
    statusEl.classList.remove('is-success', 'is-error');
    if (type) statusEl.classList.add(type);
  }

  form.addEventListener('submit', (event) => {
    event.preventDefault();

    // Basic front-end validation foundation.
    if (!form.checkValidity()) {
      showStatus('Please fill in all required fields correctly.', 'is-error');
      form.reportValidity();
      return;
    }

    const name = form.elements.namedItem('name')?.value.trim() || '';
    const email = form.elements.namedItem('email')?.value.trim() || '';
    const subject = form.elements.namedItem('subject')?.value.trim() || 'Portfolio inquiry';
    const message = form.elements.namedItem('message')?.value.trim() || '';

    // Open the user's mail client with prefilled content.
    const mailto = emailLink?.getAttribute('href') || 'mailto:ojimadaniel2013@gmail.com';
    const body = `Name: ${name}\nEmail: ${email}\n\n${message}`;
    const mailtoUrl = `${mailto}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;

    showStatus('Opening your email app with the message draft...', 'is-success');
    window.location.href = mailtoUrl;
  });
})();
