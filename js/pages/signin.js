import { boot } from '../ui/layout.js';
import { redirectIfStudent, startStudent } from '../core/auth.js';
import { MONTH_CODES } from '../config.js';
import { check } from '../core/crypto.js';
import { banLeft, banMsg, fail, reset } from '../core/bans.js';
import { month } from '../core/util.js';
import { withLoading } from '../ui/loader.js';
import { toast } from '../ui/toast.js';
import { studentLog } from '../core/store.js';
import { deviceName } from '../core/device.js';

redirectIfStudent();
await boot({ nav: '' });

const form = document.getElementById('signin-form'), msg = document.getElementById('msg');
function showBan() {
  const b = document.getElementById('ban-msg'), blocked = banLeft('stu') > 0;
  b.classList.toggle('hidden', !blocked); if (blocked) b.textContent = banMsg('stu');
  document.getElementById('fields').classList.toggle('hidden', blocked);
}
showBan();

form.addEventListener('submit', async e => {
  e.preventDefault();
  const name = document.getElementById('name').value.trim(), code = document.getElementById('code').value.trim();
  msg.textContent = '';
  if (name.length < 3) { msg.textContent = 'Enter your full name.'; return; }
  if (!code) { msg.textContent = 'Enter the monthly passcode.'; return; }
  const stored = MONTH_CODES[month()];
  const ok = await withLoading(() => stored ? check(code, stored) : false, { title: 'Checking your passcode', message: 'This takes a moment…' });
  if (ok) {
    reset('stu'); startStudent(name); studentLog.add({ kind: 'signin', name, device: deviceName() });
    toast('Signed in. Good luck!', 'success');
    await withLoading(async () => {}, { title: 'Opening your area', message: `Welcome, ${name.split(' ')[0]}.`, min: 900 });
    location.replace('/me.html');
  } else {
    const left = fail('stu');
    if (left) msg.textContent = stored ? `Wrong passcode. ${left} attempt(s) left.` : 'There is no passcode for this month yet. Ask the school office.';
    else showBan();
  }
});
