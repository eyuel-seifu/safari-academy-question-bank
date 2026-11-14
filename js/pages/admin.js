import { boot } from '../ui/layout.js';
import { TEACHER_HASH, OWNER_HASH } from '../config.js';
import { check } from '../core/crypto.js';
import { banLeft, banMsg, fail, reset } from '../core/bans.js';
import { staff } from '../core/auth.js';
import { withLoading } from '../ui/loader.js';

await boot({ nav: '', bank: false });
const msg = document.getElementById('msg');
function showBan() {
  const blocked = banLeft('adm') > 0, b = document.getElementById('ban-msg');
  b.classList.toggle('hidden', !blocked); if (blocked) b.textContent = banMsg('adm');
  document.getElementById('fields').classList.toggle('hidden', blocked);
}
showBan();

document.getElementById('staff-form').addEventListener('submit', async e => {
  e.preventDefault(); msg.textContent = '';
  const pw = document.getElementById('pw').value;
  if (!pw.trim()) { msg.textContent = 'Enter the staff password.'; return; }
  const role = await withLoading(async () => (await check(pw, OWNER_HASH)) ? 'owner' : (await check(pw, TEACHER_HASH)) ? 'teacher' : null, { title: 'Checking your password', message: 'Verifying staff access…' });
  if (!role) {
    const left = fail('adm');
    if (left) msg.textContent = `Wrong password. ${left} attempt(s) left.`; else showBan();
    return;
  }
  reset('adm'); staff.signOut(); staff.setRole(role);
  await withLoading(async () => {}, { title: role === 'owner' ? 'Opening the Administrator page' : 'Opening the teacher page', message: 'Almost there…', min: 900 });
  location.replace(role === 'owner' ? '/administrator.html' : '/teacher.html');
});
