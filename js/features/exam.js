/* Exam engine: ONE subject per exam, one timer (minutes set by the owner). Temari-style full-screen exam UI. */
import { esc, clean, fmtTime, shuffle } from '../core/util.js';
import { STREAM_LABEL } from '../config.js';
import { bank } from '../core/store.js';

export function buildExam(pool, { sub, year = null, examMinutes, stream, maxQuestions = 0, shuffleOptions = false, hideTimer = false }) {
  let qs = shuffle(pool.filter(q => q.subject === sub && (!year || q.year === year)));
  if (!qs.length) return null;
  if (maxQuestions > 0) qs = qs.slice(0, maxQuestions);
  if (shuffleOptions) qs = qs.map(q => { const order = shuffle([0, 1, 2, 3]); return { ...q, options: order.map(k => q.options[k]), answer: order.indexOf(q.answer) }; });
  return { sub, year: year || null, qs, ans: {}, marks: {}, struck: {}, i: 0, totalSec: examMinutes * 60, end: null, phase: 'intro', live: true, cross: false, hideTimer, navOpen: false, hlOn: false, hl: {}, stream, done: null };
}
export const beginExam = ex => { ex.phase = 'exam'; ex.end = Date.now() + ex.totalSec * 1000; };
export const secondsLeft = ex => ex.end ? Math.max(0, Math.round((ex.end - Date.now()) / 1000)) : ex.totalSec;
export const tierOf = s => s >= bank.settings.greatScore ? 'great' : s < bank.settings.lowScore ? 'low' : 'ok';

export function score(ex, name) {
  const tp = {}; let c = 0;
  ex.qs.forEach(q => { const t = tp[q.topic] ??= { c: 0, t: 0 }; t.t++; if (ex.ans[q.id] === q.answer) { t.c++; c++; } });
  const t = ex.qs.length;
  return { id: Date.now(), name, sub: ex.sub, year: ex.year, stream: ex.stream, c, t, score: Math.round(c / t * 100), out: 100, by: { [ex.sub]: c + '/' + t }, topics: Object.fromEntries(Object.entries(tp).map(([k, v]) => [k, v.c + '/' + v.t])), weak: Object.entries(tp).filter(([, v]) => v.c / v.t < .5).map(([k]) => ex.sub + ': ' + k) };
}

const title = ex => `${esc(ex.sub)} exam: Grade 12 ${esc(ex.sub)}, ${esc((STREAM_LABEL[ex.stream] || '').toLowerCase())} stream`;

export function introHtml(ex) {
  return `<div class="xm xm-intro"><div class="xm-intro-card">
    <div class="xm-icon">${'<svg viewBox="0 0 24 24" width="30" height="30" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="13" r="8"/><path d="M12 9v4l2.5 2M9 2h6"/></svg>'}</div>
    <h2>Exam conditions</h2><p class="muted">${title(ex)}</p>
    <ul class="xm-rules">
      <li>You have ${Math.round(ex.totalSec / 60)} minutes for ${ex.qs.length} questions. The timer starts now and keeps running.</li>
      <li>No answers or feedback until you submit. Just like the real exam.</li>
      <li>Find a quiet place and put your phone on silent.</li>
    </ul>
    <p class="xm-hint">You can cross out answers you have ruled out, and mark a question to come back to.</p>
    <button class="btn btn-brand btn-block" data-act="begin" type="button">Start my exam</button>
    <button class="btn btn-text btn-block" data-act="exit" type="button" style="margin-top:6px">Not now</button>
  </div></div>`;
}

export function examHtml(ex, name) {
  if (ex.phase === 'intro') return introHtml(ex);
  const q = ex.qs[ex.i], n = ex.qs.length, left = secondsLeft(ex), answered = Object.keys(ex.ans).length;
  const last = ex.i === n - 1;
  const nav = ex.navOpen ? `<div class="xm-pop" role="dialog" aria-label="Questions"><div class="xm-grid">${ex.qs.map((x, k) => `<button type="button" data-act="jump" data-i="${k}" class="${ex.ans[x.id] != null ? 'a' : ''} ${ex.marks[x.id] ? 'm' : ''} ${k === ex.i ? 'c' : ''}">${k + 1}</button>`).join('')}</div>
      <div class="xm-legend"><span><i class="a"></i> Answered</span><span><i class="m"></i> Marked</span><span><i></i> Not answered</span></div>
      <p class="muted" style="font-size:13px;margin:10px 0">${answered} of ${n} answered</p>
      <button class="btn btn-danger btn-block btn-sm" data-act="submit" type="button">Submit exam</button></div>` : '';
  return `<div class="xm">
    <header class="xm-top">
      <div class="xm-title"><b>${title(ex)}</b><span>${esc(ex.sub)}</span></div>
      <div class="xm-timer ${left < 300 ? 'low' : ''}"><span id="tm" ${ex.hideTimer ? 'style="visibility:hidden"' : ''}>${fmtTime(left)}</span><button type="button" data-act="hide">${ex.hideTimer ? 'Show' : 'Hide'}</button></div>
      <div class="xm-tools"><span class="chip brand xm-chip">Exam mode</span><button type="button" class="xm-tool ${ex.hlOn ? 'on' : ''}" data-act="hl" title="Turn on, then select text in the question to highlight it. Click a highlight to remove it.">Highlights</button><button type="button" class="xm-tool ${ex.cross ? 'on' : ''}" data-act="cross" title="Cross out answers you have ruled out">Cross out</button><button type="button" class="xm-tool" data-act="exit">Exit</button></div>
    </header>
    <div class="xm-seg" aria-hidden="true">${ex.qs.map((x, k) => `<i class="${ex.ans[x.id] != null ? 'a' : ''} ${ex.marks[x.id] ? 'm' : ''} ${k === ex.i ? 'c' : ''}"></i>`).join('')}</div>
    <div class="xm-body">
      <section class="xm-q"><p class="xm-topic">${esc(q.topic)}${q.year ? ' · ' + q.year : ''}</p><p class="xm-qtext ${ex.hlOn ? 'hl' : ''}" id="qtext">${ex.hl[q.id] ?? clean(q.question)}</p>${ex.hlOn ? '<p class="xm-hint2">Highlighter on: select text to highlight, click a highlight to remove it.</p>' : ''}</section>
      <section class="xm-a">
        <div class="xm-bar"><span class="xm-num">${ex.i + 1}</span><button type="button" class="xm-mark ${ex.marks[q.id] ? 'on' : ''}" data-act="mark">${ex.marks[q.id] ? '★' : '☆'} Mark for review</button><span class="muted">1 pt</span><span class="xm-abc ${ex.cross ? 'on' : ''}">ABC</span></div>
        ${q.options.map((o, k) => `<div role="button" tabindex="0" class="xo ${ex.ans[q.id] === k ? 'sel' : ''} ${ex.struck[q.id + ':' + k] ? 'struck' : ''}" data-act="pick" data-k="${k}"><span class="xl">${'ABCD'[k]}</span><span class="xt">${clean(o)}</span></div>`).join('')}
      </section>
    </div>
    <footer class="xm-foot">
      <span class="xm-name">${esc(name)}</span>
      <div class="xm-navwrap"><button type="button" class="xm-qbtn" data-act="nav">Question ${ex.i + 1} of ${n} <span aria-hidden="true">${ex.navOpen ? '⌄' : '⌃'}</span></button>${nav}</div>
      <div class="xm-step"><button class="btn btn-line" type="button" data-act="prev" ${ex.i ? '' : 'disabled'}>‹ Previous</button>${last ? '<button class="btn btn-danger" type="button" data-act="submit">Submit</button>' : '<button class="btn btn-brand" type="button" data-act="next">Next ›</button>'}</div>
    </footer>
  </div>`;
}

export function resultHtml(r, ex, extra = '') {
  const tier = tierOf(r.score);
  const banner = tier === 'great'
    ? `<div class="res-banner great"><p class="eyebrow">Congratulations!</p><h2>You scored ${r.score}. Outstanding!</h2><p>That is ${bank.settings.greatScore} or above in ${esc(r.sub)}. Safari Academy is proud of you.</p><button class="btn btn-accent" data-act="fireworks" type="button">Celebrate again</button></div>`
    : tier === 'low'
    ? `<div class="res-banner low"><p class="eyebrow">Don't give up</p><h2>This one was tough.</h2><p>You scored ${r.score}. Look at the topics below, read the right answers in the review, then try again. You will do better.</p><button class="btn btn-brand" data-act="retake" type="button">Try again</button></div>`
    : '';
  return `<div class="exam res res-${tier}">
    ${banner}
    ${extra}
    <div class="card" style="margin-bottom:14px">
      <p class="muted" style="font-weight:600">${esc(r.sub)}${r.year ? ' · ' + esc(r.year) + ' entrance exam' : ''}</p>
      <div class="big-score" style="color:var(--brand);margin:8px 0">${r.score}<small> / ${r.out}</small></div>
      <p style="margin-bottom:18px">${r.c} of ${r.t} correct</p>
      ${Object.entries(r.topics || {}).map(([k, v]) => { const [a, b] = v.split('/'); return `<div style="margin-bottom:12px"><div class="row between" style="font-size:14px;font-weight:600"><span>${esc(k)}</span><span>${v}</span></div><div class="meter"><i style="width:${a / b * 100}%"></i></div></div>`; }).join('')}
      ${r.weak.length ? `<p style="margin-top:16px;font-size:14px"><b>Topics to revise:</b> ${r.weak.map(esc).join(', ')}</p>` : ''}
    </div>
    <div class="card" style="margin-bottom:14px"><h3 style="margin-bottom:14px">Review</h3>${ex.qs.map(q => { const a = ex.ans[q.id], ok = a === q.answer; return `<div style="margin-bottom:14px;font-size:14.5px"><b style="color:${ok ? 'var(--ok)' : 'var(--danger)'}">${ok ? 'Correct' : a == null ? 'Skipped' : 'Wrong'}</b> ${clean(q.question)}<br><span class="muted" style="font-size:13px">Your answer: ${a == null ? 'none' : clean(q.options[a])}${ok ? '' : ' · Correct: ' + clean(q.options[q.answer])}</span>${q.explanation && bank.settings.showExplanations ? `<br><span class="muted" style="font-size:13px">${clean(q.explanation)}</span>` : ''}</div>`; }).join('')}</div>
    <div class="row">${tier === 'low' ? '' : '<button class="btn btn-brand" type="button" data-act="retake">Try again</button>'}<button class="btn btn-line" type="button" data-act="back">Other exams</button><button class="btn btn-line" type="button" data-act="scores">My results</button></div>
  </div>`;
}
