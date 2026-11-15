import { boot } from '../ui/layout.js';
import { requireStudent, studentSession, getStream, setStream } from '../core/auth.js';
import { bank, minutesFor, watchBank, questionsFor, studentLog } from '../core/store.js';
import { deviceName } from '../core/device.js';
import { prefs, setPrefs, resetPrefs, COLORS, HL_COLORS, AVATARS } from '../core/prefs.js';
import { setThemeMode } from '../ui/theme.js';
import { STREAMS, STREAM_LABEL } from '../config.js';
import { get, put } from '../core/storage.js';
import { esc, delegate, fmtDate, fmtTime, $ } from '../core/util.js';
import { icon, paintIcons } from '../ui/icons.js';
import { withLoading, confirmBox, choiceBox, inputBox } from '../ui/loader.js';
import { toast } from '../ui/toast.js';
import { fireworks } from '../ui/fireworks.js';
import { subjectsOf, qCard } from '../features/questions.js';
import { buildExam, beginExam, secondsLeft, score, tierOf, examHtml, resultHtml } from '../features/exam.js';

requireStudent();
await boot({ nav: 'me' });
const me = studentSession();
if (!me) await new Promise(() => {});

const VIEWS = ['home', 'exams', 'bank', 'saved', 'results', 'customize'];
let tab = 'home', year = null, bankSubject = 'All', bankShown = 20, ex = null, lastEx = null, tick = null;

const stream = () => getStream();
const visible = () => { const st = stream(); return bank.questions.filter(q => STREAMS[st].includes(q.subject) && (q.stream === 'Both' || q.stream === st)); };
const years = () => [...new Set(visible().map(q => q.year).filter(Boolean))].sort((a, b) => b - a);
const results = () => get('sa_res', []);
const mf = sub => minutesFor(sub);
const paused = () => bank.settings.maintenance;
const PAUSED = () => `<div class="notice" style="margin-bottom:16px">${icon('clock')}<span><b>Exams are paused right now.</b> The school has switched them off for a while. You can still read the question bank.</span></div>`;
const nick = () => prefs().nickname || me.name.split(' ')[0];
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
  home: () => [`Hi, ${esc(nick())}`, 'Your exam year at a glance.'],
  exams: () => ['Exam prep', 'Timed exams, one subject at a time, in full-screen exam mode.'],
  bank: () => ['Question bank', 'Every question in your stream with the right answer and an explanation.'],
  saved: () => ['Saved', 'Questions you starred, with your own notes.'],
  results: () => ['My results', 'Every exam you have sat on this device.'],
  customize: () => ['Customize', 'Make the site yours. Everything here is saved on this device.']
};
function openShell() {
  if (!stream()) return renderStreamPicker();
  $('#avatar').textContent = prefs().avatar;
  document.querySelectorAll('[data-student-fullname]').forEach(e => { e.textContent = me.name; });
  $('#stream-chip').textContent = 'Grade 12 · ' + STREAM_LABEL[stream()];
  const h = location.hash.slice(1).replace('scores', 'results'); if (VIEWS.includes(h)) tab = h;
  setTab(tab);
}
function setTab(t) {
  tab = t; setAccent(false); history.replaceState(null, '', '#' + t);
  document.querySelectorAll('#tabs [data-tab]').forEach(b => b.setAttribute('aria-selected', String(b.dataset.tab === t)));
  const [h, p] = TITLES[t](); $('#page-h').innerHTML = h; $('#page-p').textContent = p;
  $('#panel').innerHTML = ({ home: homeView, exams: examsView, bank: bankView, saved: savedView, results: resultsView, customize: customizeView })[t]();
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
function NOQ(msg = 'Your teachers are still adding verified ESSLCE questions. Check back soon.') { return `<div class="nodata"><h3>No questions right now</h3><p>${msg}</p></div>`; }
function featured() {
  if (!visible().length) return '';
  const { tried, untried, subs } = weakest(), pick = untried || tried || subs[0];
  if (!pick) return '';
  const n = visible().filter(q => q.subject === pick.s).length;
  return `<div class="card exam-feature" style="margin-bottom:22px"><div class="row between"><span class="eyebrow">${untried ? 'Recommended exam' : 'Worth another go'}</span><span class="pill-meta">${qn(cap(n, pick.s))} · ${mf(pick.s)} min</span></div>
    <div class="row" style="margin:16px 0 12px;gap:16px"><span class="badge">${esc(ini(pick.s))}</span><h2 style="font-family:var(--font);font-size:1.8rem;font-weight:700;letter-spacing:-.03em">${esc(pick.s)}</h2></div>
    <p class="row" style="gap:8px;font-weight:600">${icon('timer')} ${mf(pick.s)} minutes on one clock</p>
    <p class="muted" style="margin:6px 0 18px">Choose a year, then press Start my exam. The clock starts then, and you get no answers until you submit.</p>
    <button class="btn btn-brand" data-start="${esc(pick.s)}" type="button" ${paused() ? 'disabled' : ''}>Start the exam ${icon('arrow')}</button></div>`;
}
function homeView() {
  const r = results(), { tried, subs } = weakest(), last = r.at(-1), done = subs.filter(x => x.b >= 0).length;
  return `${paused() ? PAUSED() : ''}${visible().length ? featured() : NOQ()}
  ${progressCard()}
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
  const pins = prefs().pinned, ss = subjectsOf(visible(), stream()).sort((a, b) => pins.includes(b) - pins.includes(a));
  return `${paused() ? PAUSED() : ''}${featured()}
  <div class="card" style="margin-bottom:22px;display:flex;flex-wrap:wrap;gap:16px;align-items:center;justify-content:space-between"><div><h3>Shuffled exam</h3><p>A random mix of questions from every year, for the subject you choose.</p></div><button class="btn btn-dark" data-shuffle type="button" ${paused() ? 'disabled' : ''}>${icon('refresh')} Shuffled exam</button></div>
  <h2 style="font-family:var(--font);font-size:1.1rem;font-weight:700;margin-bottom:12px">All subjects <span class="muted" style="font-weight:500;font-size:13px">· ${STREAM_LABEL[stream()]}</span></h2>
  <div class="grid g2">${ss.map(s => { const n = visible().filter(q => q.subject === s).length, b = bestOf(s); return `<div class="subj-card"><span class="badge">${esc(ini(s))}</span><div class="info"><b>${esc(s)}</b><span>${qn(cap(n, s))} · ${mf(s)} min${b >= 0 ? ` · best ${b}/100` : ''}</span></div><button class="btn btn-text btn-sm pin ${pins.includes(s) ? 'on' : ''}" data-pin="${esc(s)}" type="button" title="Pin this subject to the top" aria-pressed="${pins.includes(s)}">${icon('pin')}</button><button class="btn btn-line btn-sm" data-start="${esc(s)}" type="button" ${paused() ? 'disabled' : ''}>Start</button></div>`; }).join('')}
  ${STREAMS[stream()].filter(s => !ss.includes(s)).map(s => `<div class="subj-card" style="opacity:.7"><span class="badge">${esc(ini(s))}</span><div class="info"><b>${esc(s)}</b><span>No questions right now</span></div><button class="btn btn-line btn-sm" disabled type="button">Start</button></div>`).join('')}</div>`;
}
delegate(document, 'click', '[data-start]', (e, b) => { if (!ex) pickAndStart(b.dataset.start); });
delegate(document, 'click', '[data-shuffle]', async () => {
  if (ex) return;
  const subs = subjectsOf(visible(), stream());
  const v = await choiceBox({ title: 'Shuffled exam', message: 'Which subject? You get a random mix from every year.', choices: subs.map(s => ({ label: s, sub: qn(cap(visible().filter(q => q.subject === s).length, s)), value: s })) });
  if (v) startExam(v, 'all');
});
function cap(n, sub) { const m = questionsFor(sub); return m ? Math.min(n, m) : n; }
/** Ask which entrance-exam year to sit (or a shuffled mix), then start. */
async function pickAndStart(sub) {
  const pool = visible().filter(q => q.subject === sub);
  if (!pool.length) return toast('No questions right now.', 'error');
  const ys = [...new Set(pool.map(q => q.year).filter(Boolean))].sort((a, b) => b - a), none = pool.filter(q => !q.year).length;
  if (!ys.length) return startExam(sub, 'all');
  const v = await choiceBox({ title: `${sub}: choose a year`, message: 'Pick the entrance exam year to practice, or take a shuffled mix of every year.', choices: [
    { label: 'Shuffled · every year', sub: qn(cap(pool.length, sub)), value: 'all', accent: true },
    ...ys.map(y => ({ label: `${y} entrance exam`, sub: qn(cap(pool.filter(q => q.year === y).length, sub)), value: y })),
    ...(none ? [{ label: 'Other questions (no year)', sub: qn(cap(none, sub)), value: 'none' }] : [])] });
  if (v != null) startExam(sub, v);
}

/* ---------- the exam ---------- */
async function startExam(sub, pick = 'all') {
  setAccent(false);
  if (paused()) return toast('Exams are paused right now.', 'error');
  const pool = visible().filter(q => q.subject === sub && (typeof pick === 'number' ? q.year === pick : pick === 'none' ? !q.year : true));
  const e = await withLoading(async () => buildExam(pool, { sub, year: typeof pick === 'number' ? pick : null, examMinutes: mf(sub), stream: stream(), maxQuestions: questionsFor(sub), shuffleOptions: bank.settings.shuffleOptions, hideTimer: prefs().hideTimer }), { title: 'Preparing your exam', message: `Shuffling ${sub} questions and setting the clock…`, min: 1500 });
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
  put('sa_res', [...results(), r]); studentLog.add({ kind: 'exam', name: me.name, subject: r.sub, year: r.year, score: r.score, correct: r.c, total: r.t, device: deviceName() }); ex.done = r; lastEx = ex; ex = null; leaveExam(); showResult(r, lastEx);
}
function showResult(r, e) {
  const tier = tierOf(r.score);
  const tg = prefs().targetScore, gap = tg - r.score, extra = `<div class="notice" style="margin-bottom:14px">${icon('target')}<span>${gap <= 0 ? `You reached your target of <b>${tg}</b>. 🎯` : `You are <b>${gap}</b> point${gap === 1 ? '' : 's'} away from your target of <b>${tg}</b>.`}</span></div>`;
  setAccent(tier === 'low'); show('result'); els.result.innerHTML = `<div class="container" style="padding:0">${resultHtml(r, e, extra)}</div>`; scrollTo({ top: 0 });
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
    else { ex.ans[q.id] = k; delete ex.struck[key]; if (prefs().autoNext && ex.i < ex.qs.length - 1) ex.i++; }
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
  if (!ex?.live || ex.phase !== 'exam' || !prefs().shortcuts || e.target.closest?.('input,textarea,select') || e.ctrlKey || e.metaKey || e.altKey) return;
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
  ${qs.slice(0, bankShown).map((q, i) => qCard(q, i + 1, true, saveBar(q))).join('') || '<div class="empty">No questions yet.</div>'}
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


/* ---------- progress: daily goal + streak ---------- */
function dayKey(t) { return new Date(t).toLocaleDateString('en-CA'); }
function progress() {
  const r = results(), today = dayKey(Date.now()), days = new Set(r.map(x => dayKey(x.id)));
  const doneToday = r.filter(x => dayKey(x.id) === today).reduce((a, x) => a + x.t, 0);
  let streak = 0; const d = new Date(); if (!days.has(dayKey(d))) d.setDate(d.getDate() - 1);
  while (days.has(dayKey(d))) { streak++; d.setDate(d.getDate() - 1); }
  return { doneToday, goal: prefs().dailyGoal, streak };
}
function progressCard() {
  const { doneToday, goal, streak } = progress(), pct = goal ? Math.min(100, Math.round(doneToday / goal * 100)) : 0;
  return `<div class="grid g2" style="margin-bottom:16px">
    <div class="card"><span class="eyebrow">Daily goal</span><div class="row" style="margin-top:14px;gap:16px"><div class="focus-ring" style="--p:${pct}"><span>${pct}%</span></div><div><b style="font-size:1.1rem">${doneToday} / ${goal} questions</b><p class="muted">${pct >= 100 ? 'Goal reached today. 🎉' : 'answered in exams today'}</p></div></div></div>
    <div class="card"><span class="eyebrow">Study streak</span><div style="margin-top:12px"><b style="font-family:var(--font-display);font-size:2.4rem">${streak} 🔥</b><p class="muted">${streak ? `${streak} day${streak === 1 ? '' : 's'} in a row. Sit an exam today to keep it.` : 'Sit an exam today to start a streak.'}</p></div></div></div>`;
}

/* ---------- pins, bookmarks, notes ---------- */
delegate(els.shell, 'click', '[data-pin]', (e, b) => { const p = prefs().pinned, s = b.dataset.pin; setPrefs({ pinned: p.includes(s) ? p.filter(x => x !== s) : [...p, s] }); setTab(tab); });
function isSaved(id) { return prefs().bookmarks.map(String).includes(String(id)); }
function noteOf(id) { return prefs().notes[String(id)] || ''; }
function saveBar(q) {
  const n = noteOf(q.id);
  return `<div class="row" style="margin-top:14px;gap:8px"><button class="btn btn-line btn-sm" data-bm="${q.id}" type="button" aria-pressed="${isSaved(q.id)}">${icon('star')} ${isSaved(q.id) ? 'Saved' : 'Save'}</button><button class="btn btn-line btn-sm" data-note="${q.id}" type="button">${icon('note')} ${n ? 'Edit note' : 'Add note'}</button><a class="btn btn-text btn-sm" href="mailto:lileyu24@gmail.com?subject=${encodeURIComponent('Question problem #' + q.id)}&body=${encodeURIComponent('I think this question has a problem:\n\n' + q.question)}">Report</a></div>${n ? `<p class="why" style="background:var(--accent-soft);padding:10px 12px;border-radius:12px;color:inherit"><b>My note:</b> ${esc(n)}</p>` : ''}`;
}
delegate(els.shell, 'click', '[data-bm]', (e, b) => { const id = b.dataset.bm, l = prefs().bookmarks.map(String); setPrefs({ bookmarks: l.includes(id) ? l.filter(x => x !== id).map(Number) : [...l, id].map(Number) }); toast(l.includes(id) ? 'Removed from Saved.' : 'Saved.', 'success'); setTab(tab); });
delegate(els.shell, 'click', '[data-note]', async (e, b) => {
  const id = b.dataset.note, v = await inputBox({ title: 'My note', message: 'Only you can see this note. It stays on this device.', value: noteOf(id), placeholder: 'e.g. Remember the product rule', ok: 'Save note' });
  if (v == null) return; const notes = { ...prefs().notes }; v ? notes[id] = v : delete notes[id]; setPrefs({ notes }); setTab(tab);
});
function savedView() {
  const ids = prefs().bookmarks.map(String), notes = prefs().notes, qs = bank.questions.filter(q => ids.includes(String(q.id)) || notes[String(q.id)]);
  if (!qs.length) return `<div class="nodata"><h3>Nothing saved yet</h3><p>Open the Question bank and tap Save on a question, or add a note, and it will appear here.</p><button class="btn btn-dark btn-sm" style="margin-top:16px" data-go="bank" type="button">Open the question bank</button></div>`;
  return qs.map((q, i) => qCard(q, i + 1, true, saveBar(q))).join('');
}

/* ---------- customize ---------- */
function seg(key, opts, cur) { return `<div class="seg" role="group">${opts.map(([v, t]) => `<button type="button" data-pref="${key}" data-val="${v}" aria-pressed="${cur === v}">${t}</button>`).join('')}</div>`; }
function sw(key, map, cur) { return `<div class="swatches">${Object.entries(map).map(([v, c]) => `<button type="button" class="swatch" data-pref="${key}" data-val="${v}" aria-pressed="${cur === v}" aria-label="${v}" title="${v}" style="--c:${c}"></button>`).join('')}</div>`; }
function tog(key, label, hint, on) { return `<label class="toggle"><span><b>${label}</b><small>${hint}</small></span><input type="checkbox" data-toggle="${key}" ${on ? 'checked' : ''}></label>`; }
function customizeView() {
  const p = prefs(), mode = localStorage.getItem('sa_theme') || 'system', subs = subjectsOf(visible(), stream());
  return `<div class="grid g2" style="align-items:start">
  <div class="card"><h3>Profile</h3><p>How the site greets you.</p>
    <label class="field" style="margin-top:14px"><span>Nickname</span><input class="input" data-input="nickname" maxlength="20" value="${esc(p.nickname)}" placeholder="${esc(me.name.split(' ')[0])}"></label>
    <div class="field"><span>Avatar</span><div class="avatars">${AVATARS.map(a => `<button type="button" data-pref="avatar" data-val="${a}" aria-pressed="${p.avatar === a}">${a}</button>`).join('')}</div></div>
    <div class="grid g2" style="gap:0 12px"><label class="field"><span>Daily goal (questions)</span><input class="input" type="number" min="5" max="500" data-input="dailyGoal" value="${p.dailyGoal}"></label><label class="field"><span>Target score (of 100)</span><input class="input" type="number" min="1" max="100" data-input="targetScore" value="${p.targetScore}"></label></div></div>
  <div class="card"><h3>Appearance</h3><p>Colors, text and layout.</p>
    <div class="field" style="margin-top:14px"><span>Theme</span>${seg('theme', [['light', 'Light'], ['dark', 'Dark'], ['system', 'System']], mode === 'light' || mode === 'dark' ? mode : 'system')}</div>
    <div class="field"><span>Accent color</span>${sw('color', COLORS, p.color)}</div>
    <div class="field"><span>Text size</span>${seg('fontScale', [['s', 'Small'], ['m', 'Normal'], ['l', 'Large'], ['xl', 'Extra large']], p.fontScale)}</div>
    <div class="field"><span>Font</span>${seg('font', [['default', 'Default'], ['readable', 'Easy to read'], ['serif', 'Serif'], ['mono', 'Mono']], p.font)}</div>
    <div class="field"><span>Spacing</span>${seg('density', [['comfortable', 'Comfortable'], ['compact', 'Compact']], p.density)}</div>
    ${tog('reduceMotion', 'Reduce motion', 'Turns off animations', p.reduceMotion)}</div>
  <div class="card"><h3>Exam mode</h3><p>How exams look and behave for you.</p>
    <div class="field" style="margin-top:14px"><span>Question text size</span>${seg('examText', [['normal', 'Normal'], ['large', 'Large'], ['xlarge', 'Extra large']], p.examText)}</div>
    <div class="field"><span>Highlighter color</span>${sw('highlight', HL_COLORS, p.highlight)}</div>
    ${tog('hideTimer', 'Hide the timer at the start', 'You can still show it during the exam', p.hideTimer)}
    ${tog('autoNext', 'Go to the next question after I answer', 'Saves a click', p.autoNext)}
    ${tog('shortcuts', 'Keyboard shortcuts', 'A–D or 1–4 to answer, arrow keys to move', p.shortcuts)}</div>
  <div class="card"><h3>Subjects &amp; data</h3><p>Pin favorite subjects to the top of Exams.</p>
    <div class="chip-row" style="margin:14px 0">${subs.map(s => `<button type="button" class="chip ${p.pinned.includes(s) ? 'on' : ''}" data-pinchip="${esc(s)}">${p.pinned.includes(s) ? '★ ' : ''}${esc(s)}</button>`).join('') || '<span class="muted">No subjects yet.</span>'}</div>
    <div class="row"><button class="btn btn-line btn-sm" data-mydata="export" type="button">${icon('download')} Export my data</button><button class="btn btn-line btn-sm" data-mydata="results" type="button">Clear my results</button><button class="btn btn-line btn-sm" data-mydata="reset" type="button">Reset customization</button></div></div>
  </div>`;
}
delegate(els.shell, 'click', '[data-pref]', (e, b) => {
  const k = b.dataset.pref, v = b.dataset.val;
  if (k === 'theme') setThemeMode(v); else setPrefs({ [k]: v });
  if (k === 'avatar') $('#avatar').textContent = v;
  setTab('customize');
});
delegate(els.shell, 'change', '[data-toggle]', (e, b) => { setPrefs({ [b.dataset.toggle]: b.checked }); });
delegate(els.shell, 'change', '[data-input]', (e, b) => {
  const k = b.dataset.input; let v = b.value.trim();
  if (k === 'dailyGoal') v = Math.min(500, Math.max(5, +v || 20)); if (k === 'targetScore') v = Math.min(100, Math.max(1, +v || 70));
  setPrefs({ [k]: v }); toast('Saved.', 'success'); setTab('customize');
});
delegate(els.shell, 'click', '[data-pinchip]', (e, b) => { const p = prefs().pinned, s = b.dataset.pinchip; setPrefs({ pinned: p.includes(s) ? p.filter(x => x !== s) : [...p, s] }); setTab('customize'); });
delegate(els.shell, 'click', '[data-mydata]', async (e, b) => {
  const a = b.dataset.mydata;
  if (a === 'export') { const f = document.createElement('a'); f.href = URL.createObjectURL(new Blob([JSON.stringify({ name: me.name, prefs: prefs(), results: results() }, null, 1)], { type: 'application/json' })); f.download = 'my-safari-data.json'; f.click(); }
  else if (a === 'results') { if (await confirmBox({ title: 'Clear all your results?', message: 'Your scoreboard, streak and daily goal progress on this device will be erased.', ok: 'Clear results', danger: true })) { put('sa_res', []); toast('Results cleared.', 'success'); setTab('customize'); } }
  else if (a === 'reset') { if (await confirmBox({ title: 'Reset customization?', message: 'Colors, text size and exam settings go back to normal. Your saved questions and notes are kept.', ok: 'Reset', danger: true })) { const keep = { bookmarks: prefs().bookmarks, notes: prefs().notes }; resetPrefs(); setPrefs(keep); toast('Customization reset.', 'success'); setTab('customize'); } }
});

/* Live: when the administrator changes questions or rules, refresh what the student is looking at (never during an exam). */
watchBank(() => {
  if (ex || els.shell.classList.contains('hidden') || !['home', 'exams', 'bank', 'saved'].includes(tab)) return;
  setTab(tab); toast('The question bank was just updated.');
});
