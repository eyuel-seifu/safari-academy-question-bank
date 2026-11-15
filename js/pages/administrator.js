import { boot } from '../ui/layout.js';
import { staff } from '../core/auth.js';
import { bank, saveBank, requests, teacherLog, studentLog, setExamMinutes, setSettings, activity, backupJson, restoreBackup, exportBankJson, parseQuestionFile, importQuestions, resetBankToPublished, loadBank, sane } from '../core/store.js';
import { clearBan } from '../core/bans.js';
import { remoteOn, isRemote, token, call } from '../core/api.js';
import { syncState, watchState } from '../core/store.js';
import { esc, clean, delegate, fmtDate, $ } from '../core/util.js';
import { STANDARD_Q } from '../config.js';
import { withLoading, confirmBox } from '../ui/loader.js';
import { toast } from '../ui/toast.js';
import { icon } from '../ui/icons.js';
import { subjectsOf, qCard } from '../features/questions.js';
import { questionFormHtml, readQuestionForm } from '../features/question-form.js';

await remoteOn();
if (staff.role() !== 'owner' || (isRemote() && !token())) { location.replace('/admin.html'); await new Promise(() => {}); }
await boot({ nav: '', staffMode: 'owner' });
const app = $('#app');
if (isRemote()) await syncState().catch(() => {});
let tab = 'overview', qSubject = 'All', editing = null, adding = false, showDone = false;
const F = { text: '', year: '', stream: '', flag: '', page: 1, sel: new Set() };
const PER = 20, log_ = t => activity.add(t);

const pendingList = () => requests.pending().slice().reverse();
function download(name, text, type = 'application/json') { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type })); a.download = name; a.click(); }

function render() {
  const pend = pendingList().length;
  app.innerHTML = `<div class="app-head"><div><span class="eyebrow">Owner</span><h1>Administrator</h1><p class="sub">Verify teacher requests, watch staff sign-ins and manage the whole question bank.</p></div><span class="chip ${isRemote() ? 'brand' : 'warn'}">${isRemote() ? '● Live server: changes reach students within seconds' : '○ No server: saved in this browser only'}</span></div>
  <div class="tabs" id="tabs" role="tablist">
    <button role="tab" data-tab="overview" type="button">Overview</button>
    <button role="tab" data-tab="requests" type="button">Requests ${pend ? `<span class="count">${pend}</span>` : ''}</button>
    <button role="tab" data-tab="teachers" type="button">Teachers &amp; students</button>
    <button role="tab" data-tab="questions" type="button">All questions</button>
    <button role="tab" data-tab="rules" type="button">Exam rules &amp; site</button>
    <button role="tab" data-tab="tools" type="button">Tools</button>
    <button role="tab" data-tab="activity" type="button">Activity</button>
    <button role="tab" data-tab="settings" type="button">Publish &amp; import</button>
  </div><div class="panel" id="panel"></div>`;
  document.querySelectorAll('#tabs [data-tab]').forEach(b => b.setAttribute('aria-selected', String(b.dataset.tab === tab)));
  $('#panel').innerHTML = { overview, requests: requestsPanel, teachers, questions, rules, tools, activity: activityPanel, settings }[tab]();
  if ($('#qform')) bindForm();
}
delegate(app, 'click', '#tabs [data-tab]', (e, b) => { tab = b.dataset.tab; editing = null; adding = false; render(); if (isRemote()) syncState().then(ch => { if (ch && !editing && !adding) render(); }).catch(() => {}); });
const go = t => { tab = t; render(); };

/* ---------- overview + analytics ---------- */
const noExp = q => !String(q.explanation || '').trim(), noYear = q => !q.year;
const dupKey = q => String(q.question).toLowerCase().replace(/\W+/g, ' ').trim() + '|' + q.subject;
const dupSet = () => { const c = {}; bank.questions.forEach(q => { const k = dupKey(q); c[k] = (c[k] || 0) + 1; }); return new Set(Object.keys(c).filter(k => c[k] > 1)); };
function bars(rows) { const mx = Math.max(1, ...rows.map(r => r[1])); return rows.map(([l, n]) => `<div style="margin-bottom:10px"><div class="row between" style="font-size:14px"><span>${esc(l)}</span><b>${n}</b></div><div class="meter"><i style="width:${n / mx * 100}%"></i></div></div>`).join('') || '<p class="muted">Nothing yet.</p>'; }
function overview() {
  const log = teacherLog.all(), ips = new Set(log.map(l => l.ip).filter(x => x && x !== 'unavailable')), devs = new Set(log.map(l => l.device));
  const recent = log.slice(-5).reverse(), qs = bank.questions, ds = dupSet();
  const by = f => { const m = {}; qs.forEach(q => { const k = f(q); m[k] = (m[k] || 0) + 1; }); return Object.entries(m).sort((a, b) => b[1] - a[1]); };
  const all = subjectsOf(), missing = all.filter(s => !qs.some(q => q.subject === s));
  const health = [['No explanation', qs.filter(noExp).length], ['No year', qs.filter(noYear).length], ['Possible duplicates', qs.filter(q => ds.has(dupKey(q))).length]];
  const exams = (() => { try { return Object.values(JSON.parse(localStorage.getItem('sa_res') || '{}')).flat().length; } catch { return 0; } })();
  return `<div class="grid g4">
    <div class="card stat-card"><b>${qs.length}</b><span>live questions</span></div>
    <div class="card stat-card"><b>${pendingList().length}</b><span>waiting for verification</span></div>
    <div class="card stat-card"><b>${log.length}</b><span>teacher sign-ins</span></div>
    <div class="card stat-card"><b>${ips.size}/${devs.size}</b><span>distinct IPs / devices</span></div>
  </div>
  ${bank.settings.maintenance ? `<div class="notice" style="margin-top:16px;background:var(--danger-soft);color:var(--danger)">${icon('clock')}<span><b>Maintenance mode is ON.</b> Students cannot start exams. Turn it off in Exam rules &amp; site.</span></div>` : ''}
  <div class="grid g2" style="margin-top:16px">
    <div class="card"><h3 style="margin-bottom:10px">Questions per subject</h3>${bars(by(q => q.subject))}${missing.length ? `<p class="muted" style="font-size:13px;margin-top:6px">No questions yet: ${missing.map(esc).join(', ')}</p>` : ''}</div>
    <div class="card"><h3 style="margin-bottom:10px">Questions per year</h3>${bars(by(q => q.year || 'No year').sort((a, b) => String(b[0]).localeCompare(String(a[0]))))}</div>
    <div class="card"><h3 style="margin-bottom:10px">Questions per stream</h3>${bars(by(q => q.stream || 'Both'))}</div>
    <div class="card"><h3 style="margin-bottom:10px">Question health</h3>${health.map(([l, n]) => `<div class="list-row"><span>${l}</span><span class="chip ${n ? 'warn' : 'brand'}">${n}</span></div>`).join('')}<button class="btn btn-line btn-sm" style="margin-top:12px" data-health="" type="button">Review in All questions</button>
      <p class="muted" style="font-size:13px;margin-top:10px">${exams} exam result(s) saved on this browser.</p></div>
    <div class="card" style="grid-column:1/-1"><h3 style="margin-bottom:10px">Recent teacher sign-ins</h3>${recent.map(l => `<div class="list-row"><div><div class="t">${esc(l.name)} · ${esc(l.subject)}</div><div class="s">${esc(l.device)} · ${esc(l.ip)}</div></div><span class="s">${fmtDate(l.at)}</span></div>`).join('') || '<p class="muted">No teacher sign-ins yet.</p>'}</div>
  </div>`;
}
delegate(app, 'click', '[data-health]', () => { tab = 'questions'; render(); });

/* ---------- requests ---------- */
function reqCard(r, withActions) {
  const t = r.teacher || {}, head = `<div class="row between" style="margin-bottom:10px"><div><span class="chip ${r.type === 'delete' ? 'bad' : r.type === 'edit' ? 'warn' : 'brand'}">${r.type === 'add' ? 'New question' : r.type === 'edit' ? 'Edit' : 'Delete'}</span> <b style="margin-left:6px">${esc(t.name)}</b> <span class="muted">· ${esc(t.subject)} · ${fmtDate(r.at)}</span></div>${withActions ? '' : `<span class="chip ${r.status === 'approved' ? 'brand' : 'bad'}">${esc(r.status)}</span>`}</div>`;
  const side = q => `<p style="font-weight:600;margin-bottom:6px">${clean(q.question)}</p>${q.options.map((o, k) => `<div>${k === q.answer ? '✓' : '·'} ${'ABCD'[k]}. ${clean(o)}</div>`).join('')}<p class="muted" style="margin-top:6px;font-size:12.5px">${esc(q.topic)}${q.year ? ' · ' + q.year : ''} · ${esc(q.stream)}</p>`;
  const body = r.type === 'edit' ? `<div class="diff"><div class="old"><p class="eyebrow" style="color:var(--danger);margin-bottom:6px">Before</p>${side(r.before)}</div><div class="new"><p class="eyebrow" style="margin-bottom:6px">After</p>${side(r.question)}</div></div>`
    : `<div class="${r.type === 'delete' ? 'diff' : ''}"><div class="${r.type === 'delete' ? 'old' : ''}" ${r.type === 'delete' ? '' : 'style="padding:12px;border:1px solid var(--line);border-radius:12px"'}>${side(r.question || r.before)}</div></div>`;
  const actions = withActions ? `<div class="row" style="margin-top:14px;justify-content:flex-end"><button class="btn btn-line btn-sm" data-reject="${r.id}" type="button">Reject</button><button class="btn btn-brand btn-sm" data-approve="${r.id}" type="button">${icon('check')} Approve</button></div>` : '';
  return `<div class="card" style="margin-bottom:12px">${head}${body}${actions}</div>`;
}
function requestsPanel() {
  const pend = pendingList(), done = requests.all().filter(r => r.status === 'approved' || r.status === 'rejected').slice().reverse();
  return `<div class="row between" style="margin-bottom:14px"><p class="muted">Questions added, edited or deleted by teachers wait here. Nothing changes until you approve it.</p><div class="row"><button class="btn btn-line btn-sm" id="import-req" type="button">${icon('upload')} Import teacher file</button><input id="req-file" type="file" accept=".json" hidden></div></div>
  ${pend.length ? '<div class="notice" style="margin-bottom:14px">' + icon('clock') + '<span>Approved changes are saved in this browser. When you are done, open Settings → Export questions.json and upload it to GitHub so every student sees them.</span></div>' : ''}
  ${pend.map(r => reqCard(r, true)).join('') || '<div class="empty">No requests waiting. 🎉</div>'}
  ${done.length ? `<div style="margin-top:22px"><button class="btn btn-text btn-sm" id="toggle-done" type="button">${showDone ? 'Hide' : 'Show'} history (${done.length})</button> <button class="btn btn-text btn-sm" id="clear-hist" type="button">Delete history</button></div>${showDone ? done.map(r => reqCard(r, false)).join('') : ''}` : ''}`;
}
delegate(app, 'click', '[data-approve]', async (e, b) => {
  await withLoading(async () => (requests.approve(b.dataset.approve), log_('Approved a teacher request')), { title: 'Approving', message: 'Applying the change to the question bank…', min: 1200 });
  toast('Approved and applied.', 'success'); render();
});
delegate(app, 'click', '[data-reject]', async (e, b) => {
  if (!await confirmBox({ title: 'Reject this request?', message: 'The teacher’s change will be discarded.', ok: 'Reject', danger: true })) return;
  await withLoading(async () => (requests.reject(b.dataset.reject), log_('Rejected a teacher request')), { title: 'Rejecting', message: 'Discarding the request…', min: 900 });
  toast('Request rejected.'); render();
});
delegate(app, 'click', '#clear-hist', async () => {
  if (!await confirmBox({ title: 'Delete request history?', message: 'Approved, rejected and withdrawn requests are erased. Waiting requests stay.', ok: 'Delete', danger: true })) return;
  await withLoading(async () => { requests.save(requests.all().filter(r => r.status === 'pending')); log_('Deleted request history'); }, { title: 'Deleting', message: '', min: 800 }); render();
});
delegate(app, 'click', '#toggle-done', () => { showDone = !showDone; render(); });
delegate(app, 'click', '#import-req', () => $('#req-file').click());
delegate(app, 'change', '#req-file', async e => {
  const f = e.target.files[0]; if (!f) return;
  try {
    const res = await withLoading(async () => requests.importFile(await f.text()), { title: 'Importing teacher file', message: 'Reading requests and sign-in details…', min: 1200 });
    toast(`Imported ${res.requests} request(s) and ${res.log} sign-in record(s).`, 'success');
  } catch { toast('That is not a valid teacher requests file.', 'error'); }
  render();
});

/* ---------- teachers & devices ---------- */
let who = 'teachers';
function teachers() {
  if (who === 'students') return studentsPanel();
  const log = teacherLog.all().slice().reverse();
  const byTeacher = {}; log.forEach(l => { const k = l.name + '|' + l.subject; (byTeacher[k] ??= { name: l.name, subject: l.subject, ips: new Set(), devs: new Set(), n: 0, last: l.at }).n++; byTeacher[k].ips.add(l.ip); byTeacher[k].devs.add(l.device); });
  return `${whoSwitch()}<div class="row between" style="margin-bottom:14px"><p class="muted">Every teacher sign-in: name, subject, IP address and device. Teachers are told this is recorded.</p><div class="row"><button class="btn btn-line btn-sm" id="log-csv" type="button" ${log.length ? '' : 'disabled'}>${icon('download')} Export CSV</button><button class="btn btn-line btn-sm" id="log-clear" type="button" ${log.length ? '' : 'disabled'}>${icon('trash')} Clear log</button></div></div>
  <div class="card" style="margin-bottom:14px"><h3 style="margin-bottom:10px">By teacher</h3><div class="table-wrap"><table class="table"><thead><tr><th>Teacher</th><th>Subject</th><th>Sign-ins</th><th>IP addresses</th><th>Devices</th></tr></thead><tbody>${Object.values(byTeacher).map(t => `<tr><td><b>${esc(t.name)}</b></td><td>${esc(t.subject)}</td><td>${t.n}</td><td>${[...t.ips].map(esc).join('<br>')}</td><td>${[...t.devs].map(esc).join('<br>')}</td></tr>`).join('') || '<tr><td colspan="5" class="muted">No teacher has signed in yet.</td></tr>'}</tbody></table></div></div>
  <div class="card"><h3 style="margin-bottom:10px">Sign-in log</h3><div class="table-wrap"><table class="table"><thead><tr><th>When</th><th>Teacher</th><th>Subject</th><th>IP address</th><th>Device</th><th>Screen · time zone</th></tr></thead><tbody>${log.map(l => `<tr><td>${fmtDate(l.at)}</td><td>${esc(l.name)}</td><td>${esc(l.subject)}</td><td><code>${esc(l.ip)}</code></td><td>${esc(l.device)}</td><td class="muted">${esc(l.screen || '')} · ${esc(l.tz || '')}</td></tr>`).join('') || '<tr><td colspan="6" class="muted">Empty.</td></tr>'}</tbody></table></div></div>`;
}
const whoSwitch = () => `<div class="chip-row" style="margin-bottom:14px"><button type="button" class="chip ${who === 'teachers' ? 'on' : ''}" data-who="teachers">Teachers (${teacherLog.all().length})</button><button type="button" class="chip ${who === 'students' ? 'on' : ''}" data-who="students">Students (${studentLog.all().length})</button></div>`;
delegate(app, 'click', '[data-who]', (e, b) => { who = b.dataset.who; render(); });
function studentsPanel() {
  const log = studentLog.all().slice().reverse(), exams = log.filter(l => l.kind === 'exam');
  const by = {}; log.forEach(l => { const o = by[l.name] ??= { name: l.name, ins: 0, exams: 0, best: 0, last: l.at, ips: new Set(), devs: new Set() }; if (l.kind === 'exam') { o.exams++; o.best = Math.max(o.best, l.score || 0); } else o.ins++; o.ips.add(l.ip); o.devs.add(l.device); });
  const people = Object.values(by).sort((a, b) => b.last - a.last);
  return `${whoSwitch()}<div class="row between" style="margin-bottom:14px"><p class="muted">Every student sign-in and every finished exam: who, when, subject, score, device and IP address.${isRemote() ? '' : ' (No server: only this browser is listed.)'}</p><div class="row"><button class="btn btn-line btn-sm" id="slog-csv" type="button" ${log.length ? '' : 'disabled'}>${icon('download')} Export CSV</button><button class="btn btn-line btn-sm" id="slog-clear" type="button" ${log.length ? '' : 'disabled'}>${icon('trash')} Clear log</button></div></div>
  <div class="grid g3" style="margin-bottom:14px"><div class="card stat-card"><b>${people.length}</b><span>students seen</span></div><div class="card stat-card"><b>${log.length - exams.length}</b><span>sign-ins</span></div><div class="card stat-card"><b>${exams.length}</b><span>exams finished</span></div></div>
  <div class="card" style="margin-bottom:14px"><h3 style="margin-bottom:10px">By student</h3><div class="table-wrap"><table class="table"><thead><tr><th>Student</th><th>Sign-ins</th><th>Exams</th><th>Best score</th><th>IP addresses</th><th>Devices</th></tr></thead><tbody>${people.slice(0, 200).map(t => `<tr><td><b>${esc(t.name)}</b></td><td>${t.ins}</td><td>${t.exams}</td><td>${t.exams ? t.best + '/100' : '–'}</td><td>${[...t.ips].map(esc).join('<br>')}</td><td>${[...t.devs].map(esc).join('<br>')}</td></tr>`).join('') || '<tr><td colspan="6" class="muted">No student has signed in yet.</td></tr>'}</tbody></table></div></div>
  <div class="card"><h3 style="margin-bottom:10px">Student log</h3><div class="table-wrap"><table class="table"><thead><tr><th>When</th><th>Student</th><th>What</th><th>IP address</th><th>Device</th></tr></thead><tbody>${log.slice(0, 300).map(l => `<tr><td>${fmtDate(l.at)}</td><td>${esc(l.name)}</td><td>${l.kind === 'exam' ? `Finished <b>${esc(l.subject)}</b>${l.year ? ' ' + esc(l.year) : ''}: <b>${l.score}/100</b> (${l.correct}/${l.total})` : 'Signed in'}</td><td><code>${esc(l.ip || '–')}</code></td><td>${esc(l.device?.label || l.device || '')}</td></tr>`).join('') || '<tr><td colspan="5" class="muted">Empty.</td></tr>'}</tbody></table></div>${log.length > 300 ? '<p class="muted" style="margin-top:10px">Showing the newest 300. Export the CSV for all.</p>' : ''}</div>`;
}
delegate(app, 'click', '#slog-csv', () => {
  const q = v => '"' + String(v ?? '').replace(/"/g, '""') + '"';
  download('student-log.csv', ['When,Student,Event,Subject,Year,Score,Correct,Total,IP,Device', ...studentLog.all().map(l => [new Date(l.at).toISOString(), l.name, l.kind, l.subject, l.year, l.score, l.correct, l.total, l.ip, l.device?.label || l.device].map(q).join(','))].join('\n'), 'text/csv');
});
delegate(app, 'click', '#slog-clear', async () => {
  if (!await confirmBox({ title: 'Clear the student log?', message: 'All recorded student sign-ins and exam results will be erased' + (isRemote() ? ' from the server.' : ' on this browser.'), ok: 'Clear log', danger: true })) return;
  await withLoading(async () => { studentLog.clear(); log_('Cleared the student log'); }, { title: 'Clearing log', message: '', min: 800 }); render();
});
delegate(app, 'click', '#log-csv', () => {
  const q = v => '"' + String(v ?? '').replace(/"/g, '""') + '"';
  download('teacher-signins.csv', ['When,Teacher,Subject,IP,Device,Screen,TimeZone', ...teacherLog.all().map(l => [new Date(l.at).toISOString(), l.name, l.subject, l.ip, l.device, l.screen, l.tz].map(q).join(','))].join('\n'), 'text/csv');
});
delegate(app, 'click', '#log-clear', async () => {
  if (!await confirmBox({ title: 'Clear the sign-in log?', message: 'All recorded teacher sign-ins on this browser will be erased.', ok: 'Clear log', danger: true })) return;
  await withLoading(async () => teacherLog.clear(), { title: 'Clearing log', message: '', min: 800 }); render();
});

/* ---------- all questions (owner edits apply immediately) ---------- */
function filtered() {
  const t = F.text.toLowerCase(), ds = F.flag === 'dup' ? dupSet() : null;
  return bank.questions.filter(q => (qSubject === 'All' || q.subject === qSubject) && (!F.year || String(q.year) === F.year) && (!F.stream || q.stream === F.stream)
    && (!t || (q.question + ' ' + q.options.join(' ') + ' ' + q.topic).toLowerCase().includes(t))
    && (F.flag === '' || (F.flag === 'noexp' && noExp(q)) || (F.flag === 'noyear' && noYear(q)) || (F.flag === 'dup' && ds.has(dupKey(q)))));
}
function questions() {
  if (adding || editing) return `<div class="card"><h3 style="margin-bottom:14px">${editing ? 'Edit question' : 'Add question'}</h3>${questionFormHtml(editing, { lockSubject: false, submitLabel: editing ? 'Save changes' : 'Add question', cancel: true })}</div>`;
  const ss = subjectsOf(), list = filtered(), pages = Math.max(1, Math.ceil(list.length / PER)); F.page = Math.min(F.page, pages);
  const shown = list.slice((F.page - 1) * PER, F.page * PER), years = [...new Set(bank.questions.map(q => q.year).filter(Boolean))].sort().reverse();
  const streams = [...new Set(bank.questions.map(q => q.stream).filter(Boolean))];
  return `<div class="row between" style="margin-bottom:12px"><div class="chip-row">${['All', ...ss].map(s => `<button type="button" class="chip ${s === qSubject ? 'on' : ''}" data-qs="${esc(s)}">${esc(s)}</button>`).join('')}</div><button class="btn btn-brand btn-sm" id="q-add" type="button">${icon('plus')} Add question</button></div>
  <div class="card flat" style="margin-bottom:14px"><div class="row">
    <input id="flt-text" class="input" style="flex:1;min-width:200px" placeholder="Search question, options or topic…" value="${esc(F.text)}">
    <select id="flt-year" class="select" style="width:auto"><option value="">Any year</option>${years.map(y => `<option ${String(y) === F.year ? 'selected' : ''}>${esc(y)}</option>`).join('')}</select>
    <select id="flt-stream" class="select" style="width:auto"><option value="">Any stream</option>${streams.map(y => `<option ${y === F.stream ? 'selected' : ''}>${esc(y)}</option>`).join('')}</select>
    <select id="flt-flag" class="select" style="width:auto">${[['', 'All questions'], ['noexp', 'No explanation'], ['noyear', 'No year'], ['dup', 'Possible duplicates']].map(([v, l]) => `<option value="${v}" ${v === F.flag ? 'selected' : ''}>${l}</option>`).join('')}</select></div></div>
  <div class="row between" style="margin-bottom:10px"><label class="row" style="gap:8px"><input type="checkbox" id="sel-all"> <span class="muted">${list.length} question(s) · ${F.sel.size} selected</span></label><button class="btn btn-danger btn-sm" id="bulk-del" type="button" ${F.sel.size ? '' : 'disabled'}>${icon('trash')} Delete selected</button></div>
  ${shown.map((q, i) => `<div style="display:flex;gap:10px;align-items:flex-start"><input type="checkbox" data-sel="${q.id}" ${F.sel.has(String(q.id)) ? 'checked' : ''} style="margin-top:22px"><div style="flex:1;min-width:0">${qCard(q, (F.page - 1) * PER + i + 1, true, `<div class="row" style="margin-top:14px;justify-content:flex-end"><button class="btn btn-line btn-sm" data-qedit="${q.id}" type="button">${icon('edit')} Edit</button><button class="btn btn-danger btn-sm" data-qdel="${q.id}" type="button">${icon('trash')} Delete</button></div>`)}</div></div>`).join('') || '<div class="empty">No questions match.</div>'}
  ${pages > 1 ? `<div class="row" style="justify-content:center;margin-top:12px"><button class="btn btn-line btn-sm" data-page="-1" type="button" ${F.page <= 1 ? 'disabled' : ''}>Previous</button><span class="muted">Page ${F.page} of ${pages}</span><button class="btn btn-line btn-sm" data-page="1" type="button" ${F.page >= pages ? 'disabled' : ''}>Next</button></div>` : ''}`;
}
let ft; delegate(app, 'input', '#flt-text', e => { F.text = e.target.value; F.page = 1; clearTimeout(ft); ft = setTimeout(() => { render(); const i = $('#flt-text'); i.focus(); i.setSelectionRange(i.value.length, i.value.length); }, 250); });
delegate(app, 'change', '#flt-year', e => { F.year = e.target.value; F.page = 1; render(); });
delegate(app, 'change', '#flt-stream', e => { F.stream = e.target.value; F.page = 1; render(); });
delegate(app, 'change', '#flt-flag', e => { F.flag = e.target.value; F.page = 1; render(); });
delegate(app, 'click', '[data-page]', (e, b) => { F.page += +b.dataset.page; render(); });
delegate(app, 'change', '[data-sel]', (e, b) => { b.checked ? F.sel.add(b.dataset.sel) : F.sel.delete(b.dataset.sel); render(); });
delegate(app, 'change', '#sel-all', e => { filtered().forEach(q => e.target.checked ? F.sel.add(String(q.id)) : F.sel.delete(String(q.id))); render(); });
delegate(app, 'click', '#bulk-del', async () => {
  const n = F.sel.size;
  if (!await confirmBox({ title: `Delete ${n} question(s)?`, message: 'They are removed from the question bank right away.', ok: 'Delete', danger: true })) return;
  await withLoading(async () => { bank.questions = bank.questions.filter(q => !F.sel.has(String(q.id))); saveBank(); log_(`Bulk-deleted ${n} question(s)`); F.sel.clear(); }, { title: 'Deleting', message: `Removing ${n} question(s)…`, min: 1000 }); render();
});
function bindForm() {
  $('#f-cancel')?.addEventListener('click', () => { editing = null; adding = false; render(); });
  $('#qform').addEventListener('submit', async e => {
    e.preventDefault();
    const r = readQuestionForm($('#qform'), null); if (r.error) return void ($('#f-msg').textContent = r.error);
    const n = { ...r.question, id: editing?.id ?? Date.now() };
    await withLoading(async () => { bank.questions = editing ? bank.questions.map(x => x.id === n.id ? sane([n])[0] : x) : [...bank.questions, sane([n])[0]]; saveBank(); log_((editing ? 'Edited' : 'Added') + ' a question (' + n.subject + ')'); }, { title: 'Saving question', message: 'Updating the question bank…', min: 1100 });
    toast('Saved.', 'success'); editing = null; adding = false; render();
  });
}
delegate(app, 'click', '[data-qs]', (e, b) => { qSubject = b.dataset.qs; render(); });
delegate(app, 'click', '#q-add', () => { adding = true; render(); });
delegate(app, 'click', '[data-qedit]', (e, b) => { editing = bank.questions.find(q => String(q.id) === b.dataset.qedit); render(); });
delegate(app, 'click', '[data-qdel]', async (e, b) => {
  if (!await confirmBox({ title: 'Delete this question?', message: 'It is removed from the question bank right away.', ok: 'Delete', danger: true })) return;
  await withLoading(async () => { bank.questions = bank.questions.filter(q => String(q.id) !== b.dataset.qdel); saveBank(); log_('Deleted a question'); }, { title: 'Deleting', message: '', min: 800 }); render();
});

/* ---------- exam rules & site ---------- */
function rules() {
  const st = bank.settings, ss = subjectsOf(), an = st.announcement;
  const tg = (id, on, t, d) => `<label class="row between" style="gap:14px;padding:10px 0;border-bottom:1px solid var(--line)"><span><b>${t}</b><br><span class="muted" style="font-size:13px">${d}</span></span><input type="checkbox" id="${id}" ${on ? 'checked' : ''} style="width:20px;height:20px"></label>`;
  return `<div class="notice" style="margin-bottom:14px">${icon('clock')}<span>${isRemote() ? 'Rules go live for students right after you save.' : 'Rules are saved in this browser and travel inside <code>questions.json</code>. Export it from <b>Publish &amp; import</b> so every student gets them.'}</span></div>
  <div class="grid g2">
    <div class="card"><h3>Exam time</h3><p style="margin-bottom:14px">Default minutes for a whole exam, and optional minutes per subject (0 = use the default).</p>
      <label class="field"><span>Default minutes</span><input id="r-mins" type="number" min="5" max="600" class="input" value="${st.examMinutes}"></label>
      <div class="grid g2" style="gap:10px">${ss.map(s => `<label class="field" style="margin:0"><span>${esc(s)}</span><input data-sm="${esc(s)}" type="number" min="0" max="600" class="input" value="${st.subjectMinutes[s] || 0}"></label>`).join('')}</div></div>
    <div class="card"><h3>Exam rules</h3>
      <p class="muted" style="font-size:13.5px;margin-bottom:10px">Each exam uses a random set of questions from the bank, the size of a real ESSLCE paper, and is always scored out of 100. Leave a box empty to use the standard size.</p>
      <div class="grid g2" style="gap:10px;margin-bottom:12px">${ss.map(s => `<label class="field" style="margin:0"><span>${esc(s)} questions <small class="muted">(standard ${STANDARD_Q[s] || 'all'})</small></span><input data-sq="${esc(s)}" type="number" min="0" max="300" class="input" value="${st.subjectQuestions[s] || ''}" placeholder="${STANDARD_Q[s] || 'all'}"></label>`).join('')}</div>
      <label class="field"><span>Same number for every subject (0 = use the numbers above)</span><input id="r-max" type="number" min="0" max="300" class="input" value="${st.maxQuestions}"></label>
      <div class="grid g2" style="gap:10px"><label class="field"><span>Congratulations at or above</span><input id="r-great" type="number" min="1" max="100" class="input" value="${st.greatScore}"></label><label class="field"><span>Red “try again” below</span><input id="r-low" type="number" min="0" max="99" class="input" value="${st.lowScore}"></label></div>
      ${tg('r-exp', st.showExplanations, 'Show explanations in results', 'Students see why each answer is right.')}${tg('r-shuf', st.shuffleOptions, 'Shuffle answer choices', 'A, B, C, D order changes every exam.')}</div>
    <div class="card"><h3>Announcement banner</h3><p style="margin-bottom:12px">A bar shown at the top of every page.</p>
      ${tg('a-on', an.on, 'Show the banner', '')}
      <label class="field" style="margin-top:12px"><span>Message</span><input id="a-text" class="input" maxlength="140" value="${esc(an.text)}" placeholder="e.g. Model exam starts Saturday!"></label>
      <label class="field"><span>Link (optional)</span><input id="a-link" class="input" value="${esc(an.link)}" placeholder="/question-bank"></label></div>
    <div class="card"><h3>Maintenance mode</h3><p style="margin-bottom:12px">Pause all exams while you fix or add questions. Students can still browse and review.</p>${tg('r-maint', st.maintenance, 'Pause exams for students', 'A notice is shown and Start buttons are disabled.')}</div>
  </div><div class="row" style="margin-top:16px"><button class="btn btn-brand" id="save-rules" type="button">Save rules &amp; site settings</button></div>`;
}
delegate(app, 'click', '#save-rules', async () => {
  const sm = {}; document.querySelectorAll('[data-sm]').forEach(i => { const v = Math.max(0, Math.min(600, +i.value || 0)); if (v) sm[i.dataset.sm] = v; });
  const sq = {}; document.querySelectorAll('[data-sq]').forEach(i => { const v = Math.max(0, Math.min(300, +i.value || 0)); if (v) sq[i.dataset.sq] = v; });
  const g = +$('#r-great').value || 90, l = +$('#r-low').value || 0;
  if (l >= g) return toast('“Try again” score must be lower than the congratulations score.', 'error');
  await withLoading(async () => { setSettings({ examMinutes: Math.max(5, Math.min(600, +$('#r-mins').value || 60)), subjectMinutes: sm, subjectQuestions: sq, maxQuestions: Math.max(0, Math.min(300, +$('#r-max').value || 0)), greatScore: g, lowScore: l, showExplanations: $('#r-exp').checked, shuffleOptions: $('#r-shuf').checked, maintenance: $('#r-maint').checked, announcement: { on: $('#a-on').checked, text: $('#a-text').value.trim(), link: $('#a-link').value.trim() } }); log_('Saved exam rules & site settings'); }, { title: 'Saving settings', message: 'Updating exam rules…', min: 1000 });
  toast(isRemote() ? 'Settings saved and live.' : 'Settings saved. Export questions.json to publish them.', 'success'); render();
});

/* ---------- tools: passcode maker, backup ---------- */
function tools() {
  return `<div class="grid g2">
    <div class="card"><h3>Passcode / password maker</h3><p style="margin-bottom:12px">Makes the salted hash to paste into <code>js/config.js</code>. Nothing you type is stored or sent anywhere.</p>
      <label class="field"><span>Passcode or password</span><input id="pw-in" class="input" autocomplete="off" placeholder="e.g. 2026-12 passcode"></label>
      <button class="btn btn-dark btn-sm" id="pw-make" type="button">Make hash</button>
      <div id="pw-out" style="margin-top:14px"></div></div>
    <div class="card"><h3>Full backup &amp; restore</h3><p style="margin-bottom:12px">Saves the question bank, rules, requests, teacher log and activity in one file. Restoring replaces what is in this browser.</p>
      <div class="row"><button class="btn btn-brand btn-sm" id="bk-dl" type="button">${icon('download')} Download backup</button><button class="btn btn-line btn-sm" id="bk-up" type="button">${icon('upload')} Restore backup</button><input id="bk-file" type="file" accept=".json" hidden></div></div>
  </div>`;
}
delegate(app, 'click', '#pw-make', async () => {
  const pw = $('#pw-in').value.trim(); if (!pw) return toast('Type a passcode first.', 'error');
  const h = await withLoading(async () => {
    const salt = crypto.getRandomValues(new Uint8Array(16)), key = await crypto.subtle.importKey('raw', new TextEncoder().encode(pw), 'PBKDF2', false, ['deriveBits']);
    const bits = new Uint8Array(await crypto.subtle.deriveBits({ name: 'PBKDF2', salt, iterations: 150000, hash: 'SHA-256' }, key, 256)), hex = a => [...a].map(x => x.toString(16).padStart(2, '0')).join('');
    return hex(salt) + ':' + hex(bits);
  }, { title: 'Making hash', message: 'Running 150,000 rounds…', min: 900 });
  $('#pw-out').innerHTML = `<p class="muted" style="font-size:13px;margin-bottom:6px">Copy this into config.js (teacher/owner hash, or a MONTH_CODES value):</p><textarea class="textarea" id="pw-hash" readonly rows="3" style="font-family:ui-monospace,monospace;font-size:12px">${h}</textarea><button class="btn btn-line btn-sm" id="pw-copy" type="button" style="margin-top:8px">${icon('copy')} Copy</button>`;
  log_('Made a passcode hash');
});
delegate(app, 'click', '#pw-copy', async () => { try { await navigator.clipboard.writeText($('#pw-hash').value); toast('Copied.', 'success'); } catch { $('#pw-hash').select(); toast('Press Ctrl+C to copy.'); } });
delegate(app, 'click', '#bk-dl', async () => { await withLoading(async () => { download('safari-backup-' + new Date().toISOString().slice(0, 10) + '.json', backupJson()); log_('Downloaded a full backup'); }, { title: 'Preparing backup', message: 'Packing everything…', min: 900 }); });
delegate(app, 'click', '#bk-up', () => { $('#bk-file').value = ''; $('#bk-file').click(); });
delegate(app, 'change', '#bk-file', async e => {
  const f = e.target.files[0]; if (!f) return;
  if (!await confirmBox({ title: 'Restore this backup?', message: 'Everything in this browser (questions, rules, requests, logs) will be replaced by the file.', ok: 'Restore', danger: true })) return;
  try { await withLoading(async () => { restoreBackup(await f.text()); log_('Restored a backup'); }, { title: 'Restoring', message: 'Putting everything back…', min: 1200 }); toast('Backup restored.', 'success'); }
  catch { toast('That is not a valid backup file.', 'error'); }
  render();
});

/* ---------- activity log ---------- */
function activityPanel() {
  const a = activity.all().slice().reverse();
  return `<div class="row between" style="margin-bottom:14px"><p class="muted">What the administrator did on this browser.</p><button class="btn btn-line btn-sm" id="act-clear" type="button" ${a.length ? '' : 'disabled'}>${icon('trash')} Clear</button></div>
  <div class="card">${a.map(x => `<div class="list-row"><span>${esc(x.text)}</span><span class="s">${fmtDate(x.at)}</span></div>`).join('') || '<p class="muted">Nothing yet.</p>'}</div>`;
}
delegate(app, 'click', '#act-clear', async () => { if (!await confirmBox({ title: 'Clear activity?', message: 'The log will be erased.', ok: 'Clear', danger: true })) return; activity.clear(); render(); });

/* ---------- settings ---------- */
function settings() {
  return `<div class="grid g2">
    <div class="card"><h3>${isRemote() ? 'Live on the server' : 'Publish to students'}</h3><p style="margin-bottom:14px">${isRemote() ? 'Every change you make is saved on the server and students see it within seconds. Nothing to upload. Export <code>questions.json</code> only if you want a copy.' : 'Everything here is saved in this browser. Export <code>questions.json</code>, replace it in GitHub, and Vercel redeploys for everyone.'}</p>
      <div class="row"><button class="btn btn-brand btn-sm" id="exp" type="button">${icon('download')} Export questions.json</button></div>
      <p class="s muted" style="font-size:13px;margin-top:12px">Exam rules, banner and maintenance mode are saved inside questions.json too.</p></div>
    <div class="card" style="grid-column:1/-1"><h3>Import questions (JSON)</h3><p style="margin-bottom:14px">Add verified ESSLCE questions in bulk. Download the template, fill it in, then import it. Every question is checked, and any problem is listed by number.</p>
      <div class="row"><button class="btn btn-line btn-sm" id="tpl" type="button">${icon('download')} Download template</button><button class="btn btn-brand btn-sm" data-imp="add" type="button">${icon('upload')} Import and add to the bank</button><button class="btn btn-line btn-sm" data-imp="replace" type="button">${icon('refresh')} Import and replace the bank</button><input id="imp-file" type="file" accept=".json,application/json" hidden></div>
      <div id="imp-report"></div></div>
    <div class="card"><h3>Start from the published file</h3><p style="margin-bottom:14px">Drop the changes saved in this browser and reload <code>questions.json</code> from the site.</p><button class="btn btn-line btn-sm" id="reload" type="button">${icon('refresh')} Reload published bank</button></div>
    <div class="card"><h3>Lockouts</h3><p style="margin-bottom:14px">After too many wrong passwords a browser is blocked. ${isRemote() ? 'This clears every blocked device on the server.' : 'This clears the blocks on <b>this</b> browser.'}</p><button class="btn btn-line btn-sm" id="unban" type="button">Clear lockouts</button></div>
  </div>`;
}
delegate(app, 'click', '#exp', async () => { await withLoading(async () => (download('questions.json', exportBankJson()), log_('Exported questions.json')), { title: 'Preparing questions.json', message: 'Packing the question bank…', min: 900 }); });
let impMode = 'add';
delegate(app, 'click', '[data-imp]', (e, b) => { impMode = b.dataset.imp; $('#imp-file').value = ''; $('#imp-file').click(); });
delegate(app, 'click', '#tpl', async () => {
  try { const t = await (await fetch('/questions.template.json', { cache: 'no-cache' })).text(); download('questions.template.json', t); } catch { toast('Could not load the template.', 'error'); }
});
delegate(app, 'change', '#imp-file', async e => {
  const f = e.target.files[0]; if (!f) return;
  const parsed = parseQuestionFile(await f.text());
  const report = $('#imp-report');
  if (!parsed.questions.length) { report.innerHTML = reportHtml('Nothing was imported', parsed.errors, true); return toast('No valid questions found in that file.', 'error'); }
  if (impMode === 'replace' && !await confirmBox({ title: 'Replace the whole bank?', message: `The ${bank.questions.length} question(s) now in this browser will be replaced by the ${parsed.questions.length} from this file.`, ok: 'Replace', danger: true })) return;
  const res = await withLoading(async () => importQuestions(parsed, impMode), { title: 'Importing questions', message: `Checking ${parsed.questions.length} question(s)…`, min: 1300 });
  log_(`Imported ${res.added} question(s) (${impMode})`); toast(`Imported ${res.added} question(s).`, 'success');
  render(); $('#imp-report').innerHTML = reportHtml(`Imported ${res.added} question(s)${res.dupes ? `, ${res.dupes} already in the bank` : ''}. The bank now has ${res.total}.`, parsed.errors, false);
});
const reportHtml = (title, errors, bad) => `<div class="notice" style="margin-top:14px;${bad ? 'background:var(--danger-soft);color:var(--danger)' : ''}"><span><b>${esc(title)}</b>${errors.length ? `<br>${errors.length} problem(s):<br>` + errors.slice(0, 12).map(esc).join('<br>') + (errors.length > 12 ? `<br>…and ${errors.length - 12} more` : '') : ''}</span></div>`;
delegate(app, 'click', '#reload', async () => {
  if (!await confirmBox({ title: 'Reload the published bank?', message: 'Changes saved only in this browser (including approved requests not yet exported) will be lost.', ok: 'Reload', danger: true })) return;
  await withLoading(async () => { resetBankToPublished(); await loadBank(); }, { title: 'Reloading', message: 'Fetching questions.json…', min: 1200 }); render();
});
delegate(app, 'click', '#unban', async () => { await withLoading(async () => { clearBan('stu'); clearBan('adm'); if (isRemote()) await call('owner/clear', { what: 'lockouts' }); }, { title: 'Clearing lockouts', message: '', min: 700 }); toast('Lockouts cleared on this browser.', 'success'); });

render();
watchState(() => { const a = document.activeElement; if (editing || adding || (a && /INPUT|TEXTAREA|SELECT/.test(a.tagName)) || document.querySelector('.modal-backdrop.show')) return; render(); });
