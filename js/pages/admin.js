import { boot } from '../ui/layout.js';
import { TEACHER_HASH, OWNER_HASH } from '../config.js';
import { check } from '../core/crypto.js';
import { banLeft, banMsg, fail, reset } from '../core/bans.js';
import { staff } from '../core/auth.js';
import { withLoading } from '../ui/loader.js';
import { remoteOn, call, setToken } from '../core/api.js';

await boot({ nav: '', bank: false });
const msg = document.getElementById('msg');
const remote = await remoteOn();
function showBan() {
  const blocked = banLeft('adm') > 0, b = document.getElementById('ban-msg');
  b.classList.toggle('hidden', !blocked); if (blocked) b.textContent = banMsg('adm');
  document.getElementById('fields').classList.toggle('hidden', blocked);
}
if (!remote) showBan();

document.getElementById('staff-form').addEventListener('submit', async e => {
  e.preventDefault(); msg.textContent = '';
  const pw = document.getElementById('pw').value;
  if (!pw.trim()) { msg.textContent = 'Enter the staff password.'; return; }
  let role = null, blocked = null, left = null;
  if (remote) {
    /* The server checks the password and keeps the 5-tries / 100-hour lock. */
    role = await withLoading(async () => { try { const r = await call('login', { password: pw }); setToken(r.token); return r.role; } catch (err) { if (err.status === 429) blocked = err.message; else if (err.status === 401) left = err.data?.left; else blocked = err.message; return null; } }, { title: 'Checking your password', message: 'Verifying staff access…' });
    if (!role) { msg.textContent = blocked || `Wrong password. ${left ?? 0} attempt(s) left.`; return; }
  } else {
    role = await withLoading(async () => (await check(pw, OWNER_HASH)) ? 'owner' : (await check(pw, TEACHER_HASH)) ? 'teacher' : null, { title: 'Checking your password', message: 'Verifying staff access…' });
  }
  if (!role) {
    const left = fail('adm');
    if (left) msg.textContent = `Wrong password. ${left} attempt(s) left.`; else showBan();
    return;
  }
  const tk = remote ? sessionStorage.getItem('sa_token') : null;
  reset('adm'); staff.signOut(); staff.setRole(role); if (tk) sessionStorage.setItem('sa_token', tk);
  await withLoading(async () => {}, { title: role === 'owner' ? 'Opening the Administrator page' : 'Opening the teacher page', message: 'Almost there…', min: 900 });
  location.replace(role === 'owner' ? '/administrator.html' : '/teacher.html');
});
