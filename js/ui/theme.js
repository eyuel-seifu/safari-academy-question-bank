import { icon } from './icons.js';

/* Liquid-glass [Light] [Dark] toggle in the footer. */
export function setTheme(t) {
  document.documentElement.setAttribute('data-theme', t);
  try { localStorage.setItem('sa_theme', t); } catch { /* ignore */ }
  document.querySelectorAll('.glass-toggle').forEach(g => {
    g.dataset.mode = t;
    g.querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.theme === t)));
  });
}
export function initThemeToggle() {
  document.querySelectorAll('.glass-toggle').forEach(g => {
    g.innerHTML = `<span class="thumb"></span>
      <button type="button" data-theme="light">${icon('sun')}<span>Light</span></button>
      <button type="button" data-theme="dark">${icon('moon')}<span>Dark</span></button>`;
    g.querySelectorAll('button').forEach(b => b.addEventListener('click', () => setTheme(b.dataset.theme)));
  });
  setTheme(document.documentElement.getAttribute('data-theme') || 'light');
}
