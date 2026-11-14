import { boot } from '../ui/layout.js';
import { requireStudent, studentSession, getStream, setStream } from '../core/auth.js';
import { bank } from '../core/store.js';
import { STREAMS, STREAM_LABEL } from '../config.js';
import { get, put } from '../core/storage.js';
import { esc, delegate, fmtDate, fmtTime, $ } from '../core/util.js';
import { icon, paintIcons } from '../ui/icons.js';
import { withLoading, confirmBox, choiceBox } from '../ui/loader.js';
import { toast } from '../ui/toast.js';
import { fireworks } from '../ui/fireworks.js';
import { subjectsOf, qCard } from '../features/questions.js';
import { buildExam, beginExam, secondsLeft, score, tierOf, examHtml, resultHtml } from '../features/exam.js';

requireStudent();
await boot({ nav: 'me' });
const me = studentSession();
if (!me) await new Promise(() => {});

const VIEWS = ['home', 'exams', 'bank', 'results'];
let tab = 'home', year = null, bankSubject = 'All', bankShown = 20, ex = null, lastEx = null, tick = null;

const stream = () => getStream();
const visible = () => { const st = stream(); return bank.questions.filter(q => STREAMS[st].includes(q.subject) && (q.stream === 'Both' || q.stream === st)); };
const years = () => [...new Set(visible().map(q => q.year).filter(Boolean))].sort((a, b) => b - a);
const results = () => get('sa_res', []);
const mins = () => bank.settings.examMinutes;
const els = { stream: $('#v-stream'), shell: $('#v-home'), result: $('#v-result'), exam: $('#v-exam') };
const show = v => { els.stream.classList.toggle('hidden', v !== 'stream'); els.shell.classList.toggle('hidden', v !== 'shell'); els.result.classList.toggle('hidden', v !== 'result'); };
const setAccent = on => { if (on) document.documentElement.dataset.accent = 'red'; else delete document.documentElement.dataset.accent; };
const ini = s => s.slice(0, 2);
const qn = n => `${n} question${n === 1 ? '' : 's'}`;
const bestOf = sub => results().filter(r => r.sub === sub).reduce((m, r) => Math.max(m, r.score), -1);

/* ---------- stream ---------- */
function renderStreamPicker() {
  $('#stream-options').innerHTML = ['Natural', 'Social'].map((k, i) => `
    <button type="button" class="stream-card ${i ? 'dark' : ''}" data-stream="${k}">
      <div class="icon-box" style="${i ? 'background:rgba(255,255,255,.1);color:#f5b83a' : ''}">${icon(k === 'Natural' ? 'flask' : 'landmark')}</div>
      <h3>${STREAM_LABEL[k]}</h3>
      <div class="chip-row">${STREAMS[k].map(s => `<span class="chip">${esc(s)}</span>`).join('')}</div>
    </button>`).join('');
  setAccent(false); show('stream');
}
delegate(els.stream, 'click', '[data-stream]', async (e, b) => {
  await withLoading(async () => setStream(b.dataset.stream), { title: 'Setting up your area', message: `Loading ${STREAM_LABEL[b.dataset.stream]} subjects…` });
  year = null; toast('Stream set: ' + STREAM_LABEL[b.dataset.stream], 'success'); openShell();
});
$('#change-stream').addEventListener('click', renderStreamPicker);

/* ---------- shell + navigation ---------- */
const TITLES = {
  home: () => [`Hi, ${esc(me.name.split(' ')[0])}`, 'Your exam year at a glance.'],
  exams: () => ['Exam prep', 'Timed exams, one subject at a time, in full-screen exam mode.'],
  bank: () => ['Question bank', 'Every question in your stream with the right answer and an explanation.'],
  results: () => ['My results', 'Every exam you have sat on this device.']
};
function openShell() {
  if (!stream()) return renderStreamPicker();
  $('#avatar').textContent = me.name.split(' ').map(w => w[0]).slice(0, 2).join('').toUpperCase();
  document.querySelectorAll('[data-student-fullname]').forEach(e => { e.textContent = me.name; });
  $('#stream-chip').textContent = 'Grade 12 · ' + STREAM_LABEL[stream()];
  const h = location.hash.slice(1).replace('scores', 'results'); if (VIEWS.includes(h)) tab = h;
  setTab(tab);
}
function setTab(t) {
  tab = t; setAccent(false); history.replaceState(null, '', '#' + t);
  document.querySelectorAll('#tabs [data-tab]').forEach(b => b.setAttribute('aria-selected', String(b.dataset.tab === t)));
  const [h, p] = TITLES[t](); $('#page-h').innerHTML = h; $('#page-p').textContent = p;
  $('#panel').innerHTML = ({ home: homeView, exams: examsView, bank: bankView, results: resultsView })[t]();
  show('shell');
}
delegate($('#tabs'), 'click', '[data-tab]', (e, b) => setTab(b.dataset.tab));
delegate(els.shell, 'click', '[data-go]', (e, b) => setTab(b.dataset.go));

/* ---------- home ---------- */
function weakest() {
  const subs = subjectsOf(visible(), stream()).map(s => ({ s, b: bestOf(s), n: visible().filter(q => q.subject === s).length }));
  const tried = subs.filter(x => x.b >= 0).sort((a, b) => a.b - b.b)[0];
  return { subs, tried, untried: subs.find(x => x.b < 0) };
}
const NOQ = (msg = 'Your teachers are still adding verified ESSLCE questions. Check back soon.') => `<div class="nodata"><h3>No questions right now</h3><p>${msg}</p></div>`;
function featured() {
  if (!visible().length) return '';
  const { tried, untried, subs } = weakest(), pick = untried || tried || subs[0];
  if (!pick) return '';
  const n = visible().filter(q => q.subject === pick.s).length;
  return `<div class="card exam-feature" style="margin-bottom:22px"><div class="row between"><span class="eyebrow">${untried ? 'Recommended exam' : 'Worth another go'}</span><span class="pill-meta">${qn(n)} · ${mins()} min</span></div>
    <div class="row" style="margin:16px 0 12px;gap:16px"><span class="badge">${esc(ini(pick.s))}</span><h2 style="font-family:var(--font);font-size:1.8rem;font-weight:700;letter-spacing:-.03em">${esc(pick.s)}</h2></div>
    <p class="row" style="gap:8px;font-weight:600">${icon('timer')} ${mins()} minutes on one clock</p>
    <p class="muted" style="margin:6px 0 18px">Choose a year, then press Start my exam. The clock starts then, and you get no answers until you submit.</p>
    <button class="btn btn-brand" data-start="${esc(pick.s)}" type="button">Start the exam ${icon('arrow')}</button></div>`;
}
function homeView() {
  const r = results(), { tried, subs } = weakest(), last = r.at(-1), done = subs.filter(x => x.b >= 0).length;
  return `${visible().length ? featured() : NOQ()}
  <div class="grid g3" style="margin:${visible().length ? '0' : '22px'} 0 16px">
    <div class="card stat-card"><b>${visible().length}</b><span>questions in your stream</span></div>
    <div class="card stat-card"><b>${r.length}</b><span>exams sat on this device</span></div>
    <div class="card stat-card"><b>${done}/${subs.length}</b><span>subjects attempted</span></div>
  </div>
  <div class="grid g2">
    <div class="card my-exam"><span class="eyebrow">My exam</span><h2 style="font-family:var(--font);font-size:1.7rem;font-weight:700;margin:8px 0 6px">Grade 12 · ${stream()}</h2><p style="max-width:28ch">University entrance (ESSLCE), ${STREAM_LABEL[stream()].toLowerCase()} stream.</p><span class="wm" aria-hidden="true">12</span></div>
    <div class="card"><span class="eyebrow">Where to focus</span>${tried ? `<div class="row" style="margin-top:14px;gap:16px"><div class="focus-ring" style="--p:${tried.b}"><span>${tried.b}</span></div><div><b style="font-size:1.2rem">${esc(tried.s)}</b><p class="muted">Your lowest best score so far</p></div></div>` : '<p style="margin-top:14px">Sit your first exam and we will show the subject that needs you most.</p>'}</div>
  </div>
  <div class="card" style="margin-top:16px"><h3 style="margin-bottom:10px">Last result</h3>${last ? `<div class="list-row" style="border:0;padding:0"><div><div class="t">${esc(last.sub)}${last.year ? ' · ' + esc(last.year) : ''}</div><div class="s">${fmtDate(last.id)}</div></div><b style="font-size:1.5rem;color:${tierOf(last.score) === 'low' ? 'var(--danger)' : 'var(--ok)'}">${last.score}/100</b></div>${last.weak?.length ? `<p class="muted" style="margin-top:10px;font-size:13px"><b>Revise:</b> ${last.weak.map(esc).join(', ')}</p>` : ''}` : '<p class="muted">No exams yet. Your first one is a click away.</p>'}</div>`;
}

/* ---------- exams ---------- */
function examsView() {
  if (!visible().length) return NOQ();
  const ss = subjectsOf(visible(), stream());
  return `${featured()}
  <div class="card" style="margin-bottom:22px;display:flex;flex-wrap:wrap;gap:16px;align-items:center;justify-content:space-between"><div><h3>Shuffled exam</h3><p>A random mix of questions from every year, for the subject you choose.</p></div><button class="btn btn-dark" data-shuffle type="button">${icon('refresh')} Shuffled exam</button></div>
  <h2 style="font-family:var(--font);font-size:1.1rem;font-weight:700;margin-bottom:12px">All subjects <span class="muted" style="font-weight:500;font-size:13px">· ${STREAM_LABEL[stream()]}</span></h2>
  <div class="grid g2">${ss.map(s => { const n = visible().filter(q => q.subject === s).length, b = bestOf(s); return `<div class="subj-card"><span class="badge">${esc(ini(s))}</span><div class="info"><b>${esc(s)}</b><span>${qn(n)} · ${mins()} min${b >= 0 ? ` · best ${b}/100` : ''}</span></div><button class="btn btn-line btn-sm" data-start="${esc(s)}" type="button">Start</button></div>`; }).join('')}
  ${STREAMS[stream()].filter(s => !ss.includes(s)).map(s => `<div class="subj-card" style="opacity:.7"><span class="badge">${esc(ini(s))}</span><div class="info"><b>${esc(s)}</b><span>No questions right now</span></div><button class="btn btn-line btn-sm" disabled type="button">Start</button></div>`).join('')}</div>`;
}
delegate(document, 'click', '[data-start]', (e, b) => { if (!ex) pickAndStart(b.dataset.start); });
delegate(document, 'click', '[data-shuffle]', async () => {
  if (ex) return;
  const subs = subjectsOf(visible(), stream());
  const v = await choiceBox({ title: 'Shuffled exam', message: 'Which subject? You get a random mix from every year.', choices: subs.map(s => ({ label: s, sub: qn(visible().filter(q => q.subject === s).length), value: s })) });
  if (v) startExam(v, 'all');
});
/** Ask which entrance-exam year to sit (or a shuffled mix), then start. */
async function pickAndStart(sub) {
  const pool = visible().filter(q => q.subject === sub);
  if (!pool.length) return toast('No questions right now.', 'error');
  const ys = [...new Set(pool.map(q => q.year).filter(Boolean))].sort((a, b) => b - a), none = pool.filter(q => !q.year).length;
  if (!ys.length) return startExam(sub, 'all');
  const v = await choiceBox({ title: `${sub}: choose a year`, message: 'Pick the entrance exam year to practice, or take a shuffled mix of every year.', choices: [
    { label: 'Shuffled · every year', sub: qn(pool.length), value: 'all', accent: true },
    ...ys.map(y => ({ label: `${y} entrance exam`, sub: qn(pool.filter(q => q.year === y).length), value: y })),
    ...(none ? [{ label: 'Other questions (no year)', sub: qn(none), value: 'none' }] : [])] });
  if (v != null) startExam(sub, v);
}

/* ---------- the exam ---------- */
async function startExam(sub, pick = 'all') {
  setAccent(false);
  const pool = visible().filter(q => q.subject === sub && (typeof pick === 'number' ? q.year === pick : pick === 'none' ? !q.year : true));
  const e = await withLoading(async () => buildExam(pool, { sub, year: typeof pick === 'number' ? pick : null, examMinutes: mins(), stream: stream() }), { title: 'Preparing your exam', message: `Shuffling ${sub} questions and setting the clock…`, min: 1500 });
  if (!e) return toast('No questions right now.', 'error');
  e.pick = pick; ex = e; document.body.classList.add('in-exam'); paint();
}
function paint() { els.exam.innerHTML = examHtml(ex, me.name); }
function leaveExam() { clearInterval(tick); document.body.classList.remove('in-exam'); els.exam.innerHTML = ''; try { if (document.fullscreenElement) document.exitFullscreen(); } catch { /* ignore */ } }
function startTick() {
  clearInterval(tick);
  tick = setInterval(() => {
    if (!ex?.live || ex.phase !== 'exam') return;
    const s = secondsLeft(ex), t = $('#tm');
    if (t) { t.textContent = fmtTime(s); $('.xm-timer')?.classList.toggle('low', s < 300); }
    if (!s) { toast('Time is up. Submitting your exam.', 'error'); finish(); }
  }, 500);
}
async function finish() {
  if (!ex?.live) return; ex.live = false; clearInterval(tick);
  const r = await withLoading(async () => score(ex, me.name), { title: 'Marking your answers', message: 'Counting your score…', min: 1800 });
  put('sa_res', [...results(), r]); ex.done = r; lastEx = ex; ex = null; leaveExam(); showResult(r, lastEx);
}
function showResult(r, e) {
  const tier = tierOf(r.score);
  setAccent(tier === 'low'); show('result'); els.result.innerHTML = `<div class="container" style="padding:0">${resultHtml(r, e)}</div>`; scrollTo({ top: 0 });
  if (tier === 'great') setTimeout(fireworks, 500);
}

async function onAct(e, b) {
  const a = b.dataset.act, q = ex?.qs?.[ex.i];
  if (a === 'fireworks') return fireworks();
  if (a === 'retake') { const le = lastEx || ex; setAccent(false); return startExam(le.sub, le.pick); }
  if (a === 'back') { setTab('exams'); return; }
  if (a === 'scores') { setTab('results'); return; }
  if (!ex) return;
  if (a === 'begin') { beginExam(ex); try { document.documentElement.requestFullscreen?.().catch(() => {}); } catch { /* ignore */ } paint(); startTick(); return; }
  if (a === 'exit') {
    if (ex.phase === 'exam' && !await confirmBox({ title: 'Exit the exam?', message: 'Your answers will be lost and this attempt will not be saved.', ok: 'Exit exam', danger: true })) return;
    ex.live = false; ex = null; leaveExam(); setTab('exams'); return;
  }
  if (ex.phase !== 'exam') return;
  if (a === 'pick') {
    const k = +b.dataset.k, key = q.id + ':' + k;
    if (ex.cross) { ex.struck[key] = !ex.struck[key]; if (ex.struck[key] && ex.ans[q.id] === k) delete ex.ans[q.id]; }
    else { ex.ans[q.id] = k; delete ex.struck[key]; }
  }
  else if (a === 'mark') ex.marks[q.id] = !ex.marks[q.id];
  else if (a === 'hide') ex.hideTimer = !ex.hideTimer;
  else if (a === 'cross') ex.cross = !ex.cross;
  else if (a === 'hl') ex.hlOn = !ex.hlOn;
  else if (a === 'nav') ex.navOpen = !ex.navOpen;
  else if (a === 'jump') { ex.i = +b.dataset.i; ex.navOpen = false; }
  else if (a === 'prev') { ex.i = Math.max(0, ex.i - 1); ex.navOpen = false; }
  else if (a === 'next') { ex.i = Math.min(ex.qs.length - 1, ex.i + 1); ex.navOpen = false; }
  else if (a === 'submit') {
    const u = ex.qs.filter(x => ex.ans[x.id] == null).length, m = ex.qs.filter(x => ex.marks[x.id]).length;
    ex.navOpen = false; paint();
    if (await confirmBox({ title: 'Submit your exam?', message: `${u ? u + ' question(s) unanswered. ' : ''}${m ? m + ' marked for review. ' : ''}You cannot change your answers after submitting.`.trim(), ok: 'Submit' })) finish();
    return;
  }
  paint();
}
delegate(els.exam, 'click', '[data-act]', onAct);
delegate(els.result, 'click', '[data-act]', onAct);
/* highlighter: select text in the question while Highlights is on; click a highlight to remove it */
function highlightSelection() {
  if (!ex?.live || ex.phase !== 'exam' || !ex.hlOn) return;
  const box = $('#qtext'), sel = getSelection(); if (!box || !sel.rangeCount || sel.isCollapsed) return;
  const r = sel.getRangeAt(0); if (!box.contains(r.commonAncestorContainer)) return;
  const m = document.createElement('mark'); m.appendChild(r.extractContents()); r.insertNode(m); sel.removeAllRanges();
  ex.hl[ex.qs[ex.i].id] = box.innerHTML;
}
els.exam.addEventListener('mouseup', e => { const mk = e.target.closest?.('#qtext mark'); if (mk && ex?.hlOn) { mk.replaceWith(...mk.childNodes); const b = $('#qtext'); b.normalize(); ex.hl[ex.qs[ex.i].id] = b.innerHTML; } else setTimeout(highlightSelection, 0); });
els.exam.addEventListener('touchend', () => setTimeout(highlightSelection, 50));

document.addEventListener('keydown', e => {
  if (!ex?.live || ex.phase !== 'exam' || e.target.closest?.('input,textarea,select') || e.ctrlKey || e.metaKey || e.altKey) return;
  const q = ex.qs[ex.i], opt = e.target.closest?.('[data-act=pick]');
  if (opt && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); opt.click(); }
  else if (/^[a-d1-4]$/i.test(e.key)) { const k = isNaN(e.key) ? 'abcd'.indexOf(e.key.toLowerCase()) : +e.key - 1; if (q.options[k] != null) { ex.ans[q.id] = k; paint(); } }
  else if (e.key === 'ArrowRight' && ex.i < ex.qs.length - 1) { ex.i++; paint(); }
  else if (e.key === 'ArrowLeft' && ex.i > 0) { ex.i--; paint(); }
});
addEventListener('beforeunload', e => { if (ex?.live && ex.phase === 'exam') { e.preventDefault(); e.returnValue = ''; } });

/* ---------- question bank ---------- */
function bankView() {
  const ss = subjectsOf(visible(), stream()), qs = visible().filter(q => bankSubject === 'All' || q.subject === bankSubject);
  if (!visible().length) return NOQ('The question bank is empty until the administrator publishes verified questions.');
  return `<div class="row between" style="margin-bottom:14px"><div class="chip-row">${['All', ...ss].map(s => `<button type="button" class="chip ${s === bankSubject ? 'on' : ''}" data-bsub="${esc(s)}">${esc(s)}</button>`).join('')}</div><span class="muted" style="font-size:13px">${qs.length} questions</span></div>
  ${qs.slice(0, bankShown).map((q, i) => qCard(q, i + 1, true)).join('') || '<div class="empty">No questions yet.</div>'}
  ${qs.length > bankShown ? `<div style="text-align:center;margin-top:10px"><button class="btn btn-line" data-more type="button">Show more (${qs.length - bankShown} left)</button></div>` : ''}`;
}
delegate(els.shell, 'click', '[data-bsub]', (e, b) => { bankSubject = b.dataset.bsub; bankShown = 20; setTab('bank'); });
delegate(els.shell, 'click', '[data-more]', async () => { await withLoading(async () => { bankShown += 20; }, { title: 'Loading more questions', message: '', min: 500 }); setTab('bank'); });

/* ---------- my results ---------- */
function resultsView() {
  const a = results().slice().reverse();
  return `<div class="card"><div class="table-wrap"><table class="table"><thead><tr><th>Subject</th><th>Score</th><th>Correct</th><th>Date</th></tr></thead><tbody>${a.map(r => `<tr><td><b>${esc(r.sub)}</b>${r.year ? ' · ' + esc(r.year) : ''}</td><td><b style="color:${tierOf(r.score) === 'low' ? 'var(--danger)' : tierOf(r.score) === 'great' ? 'var(--ok)' : 'inherit'}">${r.score}/${r.out}</b></td><td>${r.c}/${r.t}</td><td>${fmtDate(r.id)}</td></tr>`).join('') || '<tr><td colspan="4" class="muted">No exams yet.</td></tr>'}</tbody></table></div></div>`;
}

paintIcons();
stream() ? openShell() : renderStreamPicker();
