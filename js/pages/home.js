import { boot } from '../ui/layout.js';
import { redirectIfStudent } from '../core/auth.js';
import { bank } from '../core/store.js';
import { STREAMS, STREAM_LABEL, MAX_TRIES } from '../config.js';
import { icon } from '../ui/icons.js';
import { esc, clean } from '../core/util.js';

redirectIfStudent();
await boot({ nav: 'home' });

const subjects = [...new Set(bank.questions.map(q => q.subject))];
document.querySelector('[data-stat="questions"]').textContent = bank.questions.length;
document.querySelector('[data-stat="subjects"]').textContent = subjects.length;
document.querySelector('[data-max-tries]').textContent = MAX_TRIES;

const chips = ['Mathematics', 'Physics', 'Chemistry', 'Biology', 'English', 'Aptitude', 'Geography', 'History', 'Economics']
  .map(s => `<span class="chip">${esc(s)} · Grade 12</span>`).join('');
document.getElementById('strip').innerHTML = chips + chips;

document.getElementById('stream-cards').innerHTML = ['Natural', 'Social'].map((k, i) => `
  <a class="stream-card ${i ? 'dark' : ''}" href="/signin.html">
    <div class="icon-box" style="${i ? 'background:rgba(255,255,255,.1);color:#f5b83a' : ''}">${icon(k === 'Natural' ? 'flask' : 'landmark')}</div>
    <h3>${STREAM_LABEL[k]}</h3>
    <div class="chip-row">${STREAMS[k].map(s => `<span class="chip">${esc(s)}</span>`).join('')}</div>
    <span class="go">Start practicing ${icon('arrow')}</span>
  </a>`).join('');

/* The practice card shows a real question from the bank (a different one each visit), or says there are none yet. */
const mock = document.getElementById('mock');
if (bank.questions.length) {
  const q = bank.questions[Math.random() * bank.questions.length | 0];
  mock.innerHTML = `<div class="mock-top"><span>${esc(q.subject)}${q.year ? ' · ' + q.year : ''}</span><span class="count">Sample</span><span class="timer">59:50</span></div>
    <div class="meter"><i style="width:18%"></i></div>
    <p class="topic">${esc(q.topic).toUpperCase()}</p>
    <p class="q">${clean(q.question)}</p>
    ${q.options.map((o, k) => `<div class="o"><b>${'ABCD'[k]}</b> ${clean(o)}</div>`).join('')}
    <p class="why">Sign in to answer, get the right answer and an explanation.</p>`;
} else {
  mock.innerHTML = `<div class="nodata" style="border:0;background:none"><h3>No questions right now</h3><p>Verified ESSLCE questions will appear here as soon as your teachers publish them.</p></div>`;
}
