import { boot } from '../ui/layout.js';
import { redirectIfStudent } from '../core/auth.js';
import { ANNIV } from '../config.js';
import { get, put } from '../core/storage.js';
import { esc } from '../core/util.js';
import { withLoading } from '../ui/loader.js';
import { toast } from '../ui/toast.js';

redirectIfStudent();
await boot({ nav: 'anniversary', bank: false });

const yrs = ANNIV.now - ANNIV.founded;
document.getElementById('an-range').textContent = `Safari Academy · ${ANNIV.founded} – ${ANNIV.now}`;
document.getElementById('an-years').textContent = yrs;
document.getElementById('an-stats').innerHTML = [[yrs, 'years of learning'], [ANNIV.founded, 'where it began'], ['1', 'school family']]
  .map(([a, b]) => `<div class="card" style="text-align:center"><div class="big-score" style="font-size:clamp(2.4rem,6vw,3.6rem);color:var(--brand)">${a}</div><p>${b}</p></div>`).join('');
document.getElementById('an-timeline').innerHTML = ANNIV.milestones.map(m => `<div class="tl-node"><div class="y">${m.y}</div><b>${esc(m.t)}</b><p class="muted">${esc(m.d)}</p></div>`).join('');

function paintWall() {
  const w = get('sa_wall', []).slice().reverse();
  document.getElementById('wall-list').innerHTML = w.map(m => `<div class="card wall-msg"><p>${esc(m.m)}</p><b>${esc(m.n)} · ${new Date(m.d).toLocaleDateString()}</b></div>`).join('') || '<p class="muted" style="text-align:center">Be the first to post.</p>';
}
paintWall();
document.getElementById('wall-form').addEventListener('submit', async e => {
  e.preventDefault();
  const n = wn.value.trim(), m = wm.value.trim(), msg = document.getElementById('wmsg');
  if (n.length < 2 || m.length < 3) { msg.textContent = 'Add your name and a message.'; return; }
  msg.textContent = '';
  await withLoading(async () => put('sa_wall', [...get('sa_wall', []), { n, m, d: Date.now() }]), { title: 'Posting your message', message: 'Adding it to the wall…', min: 800 });
  wn.value = wm.value = ''; paintWall(); toast('Message posted. Thank you!', 'success');
});
