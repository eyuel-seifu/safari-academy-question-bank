import { boot } from '../ui/layout.js';
import { redirectIfStudent } from '../core/auth.js';
import { bank, watchBank } from '../core/store.js';
import { PREVIEW_PER_SUBJECT } from '../config.js';
import { subjectsOf, qCard } from '../features/questions.js';
import { esc, delegate } from '../core/util.js';

redirectIfStudent();
await boot({ nav: 'bank' });

let all = bank.questions, subjects = subjectsOf(all);
let cur = new URLSearchParams(location.search).get('subject');
if (!subjects.includes(cur)) cur = 'All';

function render() {
  const shown = (cur === 'All' ? subjects : [cur]).map(s => ({ s, qs: all.filter(q => q.subject === s).slice(0, PREVIEW_PER_SUBJECT), total: all.filter(q => q.subject === s).length }));
  document.getElementById('bank-chips').innerHTML = ['All', ...subjects].map(s => `<button class="chip ${s === cur ? 'on' : ''}" data-s="${esc(s)}" type="button">${esc(s)}</button>`).join('');
  const count = shown.reduce((a, x) => a + x.qs.length, 0);
  document.querySelector('.bank-lock').classList.toggle('hidden', !all.length);
  document.getElementById('bank-sub').textContent = `A free preview: the first ${PREVIEW_PER_SUBJECT} questions of each subject (${count} of ${all.length} shown).`;
  document.getElementById('bank-list').innerHTML = shown.map(({ s, qs, total }) => `
    <section class="subject-block"><h2>${esc(s)} <span>${qs.length} of ${total}</span></h2>${qs.map((q, i) => qCard(q, i + 1, false)).join('')}</section>`).join('') || '<div class="nodata"><h3>No questions right now</h3><p>Verified ESSLCE questions will appear here as soon as your teachers publish them. Please check back soon.</p></div>';
  document.getElementById('lock-title').textContent = `Unlock all ${all.length} questions`;
}
delegate(document, 'click', '#bank-chips [data-s]', (e, b) => { cur = b.dataset.s; history.replaceState(null, '', cur === 'All' ? location.pathname : `?subject=${encodeURIComponent(cur)}`); render(); });
render();
watchBank(() => { all = bank.questions; subjects = subjectsOf(all); if (!subjects.includes(cur)) cur = 'All'; render(); });
