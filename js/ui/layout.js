/* Shared page shell: loads header/footer partials, wires nav, mobile menu, theme toggle, secret staff shortcut. */
import { includePartials } from '../core/include.js';
import { paintIcons } from './icons.js';
import { initThemeToggle } from './theme.js';
import { studentSession, signOutStudent, staff } from '../core/auth.js';
import { withLoading, confirmBox } from './loader.js';
import { loadBank, bank as theBank } from '../core/store.js';
import { applyPrefs } from '../core/prefs.js';

export async function boot({ nav = '', bank = true, staffMode = null } = {}) {
  document.body.classList.add('booting');
  await Promise.all([includePartials(), bank ? loadBank() : null]);
  const me = staffMode ? null : studentSession();
  document.querySelectorAll('[data-show="public"]').forEach(e => e.classList.toggle('hidden', !!me || !!staffMode));
  document.querySelectorAll('[data-show="staff"]').forEach(e => e.classList.toggle('hidden', !staffMode));
  document.querySelectorAll('[data-staff-label]').forEach(e => { e.textContent = staffMode === 'owner' ? 'Administrator' : 'Teacher'; });
  document.querySelectorAll('[data-show="student"]').forEach(e => e.classList.toggle('hidden', !me));
  document.querySelectorAll('[data-student-name]').forEach(e => { e.textContent = me ? me.name.split(' ')[0] : ''; });
  document.querySelectorAll('[data-home]').forEach(a => { a.href = staffMode ? location.pathname : me ? '/me.html' : '/index.html'; });
  document.querySelectorAll('[data-nav]').forEach(a => { if (a.dataset.nav === nav) a.setAttribute('aria-current', 'page'); });

  const menu = document.getElementById('mobile-menu'), btn = document.getElementById('menu-btn');
  btn?.addEventListener('click', () => { const o = menu.classList.toggle('open'); btn.setAttribute('aria-expanded', String(o)); });

  document.querySelectorAll('[data-signout]').forEach(b => b.addEventListener('click', async () => {
    if (!await confirmBox({ title: 'Sign out?', message: 'You will leave your Me area and go back to the home page.', ok: 'Sign out' })) return;
    await withLoading(async () => signOutStudent(), { title: 'Signing you out', message: 'Clearing this device…' });
    location.replace('/index.html');
  }));

  document.querySelectorAll('[data-staff-signout]').forEach(b => b.addEventListener('click', async () => {
    if (!await confirmBox({ title: 'Sign out?', message: 'You will leave the staff area.', ok: 'Sign out' })) return;
    await withLoading(async () => staff.signOut(), { title: 'Signing you out', message: 'Closing your staff session…' });
    location.replace('/index.html');
  }));

  /* owner announcement: shown to everyone (students too) above the header */
  const an = document.getElementById('announce'), a = theBank.settings.announcement;
  if (an && a?.on && a.text) {
    an.classList.remove('hidden'); an.classList.add('custom'); an.dataset.show = '';
    an.querySelector('[data-an-text]').textContent = a.text;
    const l = an.querySelector('[data-an-link]'); if (a.link) { l.href = a.link; l.textContent = 'Read more →'; } else l.remove();
  }
  applyPrefs();
  paintIcons(); initThemeToggle();
  document.body.classList.remove('booting');

  /* secret staff entrance: Ctrl/Cmd + Shift + A, three times */
  let taps = [];
  addEventListener('keydown', e => {
    if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key.toLowerCase() === 'a') {
      e.preventDefault(); const t = Date.now(); taps = taps.filter(x => t - x < 1500); taps.push(t);
      if (taps.length >= 3) { taps = []; location.href = '/admin.html'; }
    }
  });
}
