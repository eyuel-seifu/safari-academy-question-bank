import { boot } from '../ui/layout.js';
import { staff } from '../core/auth.js';
import { bank, saveBank, requests, teacherLog, setExamMinutes, exportBankJson, parseQuestionFile, importQuestions, resetBankToPublished, loadBank, sane } from '../core/store.js';
import { clearBan } from '../core/bans.js';
import { esc, clean, delegate, fmtDate, $ } from '../core/util.js';
import { withLoading, confirmBox } from '../ui/loader.js';
import { toast } from '../ui/toast.js';
import { icon } from '../ui/icons.js';
import { subjectsOf, qCard } from '../features/questions.js';
import { questionFormHtml, readQuestionForm } from '../features/question-form.js';

if (staff.role() !== 'owner') { location.replace('/admin.html'); await new Promise(() => {}); }
await boot({ nav: '', staffMode: 'owner' });
const app = $('#app');
let tab = 'overview', qSubject = 'All', editing = null, adding = false, showDone = false;

const pendingList = () => requests.pending().slice().reverse();
function download(name, text, type = 'application/json') { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type })); a.download = name; a.click(); }

function render() {
  const pend = pendingList().length;
  app.innerHTML = `<div class="app-head"><div><span class="eyebrow">Owner</span><h1>Administrator</h1><p class="sub">Verify teacher requests, watch staff sign-ins and manage the whole question bank.</p></div></div>
  <div class="tabs" id="tabs" role="tablist">
    <button role="tab" data-tab="overview" type="button">Overview</button>
    <button role="tab" data-tab="requests" type="button">Requests ${pend ? `<span class="count">${pend}</span>` : ''}</button>
    <button role="tab" data-tab="teachers" type="button">Teachers &amp; devices</button>
    <button role="tab" data-tab="questions" type="button">All questions</button>
    <button role="tab" data-tab="settings" type="button">Settings</button>
  </div><div class="panel" id="panel"></div>`;
  document.querySelectorAll('#tabs [data-tab]').forEach(b => b.setAttribute('aria-selected', String(b.dataset.tab === tab)));
  $('#panel').innerHTML = { overview, requests: requestsPanel, teachers, questions, settings }[tab]();
  if ($('#qform')) bindForm();
}
delegate(app, 'click', '#tabs [data-tab]', (e, b) => { tab = b.dataset.tab; editing = null; adding = false; render(); });
const go = t => { tab = t; render(); };

/* ---------- overview ---------- */
function overview() {
  const log = teacherLog.all(), ips = new Set(log.map(l => l.ip).filter(x => x && x !== 'unavailable')), devs = new Set(log.map(l => l.device));
  const recent = log.slice(-5).reverse();
  return `<div class="grid g4">
    <div class="card stat-card"><b>${bank.questions.length}</b><span>live questions</span></div>
    <div class="card stat-card"><b>${pendingList().length}</b><span>waiting for verification</span></div>
    <div class="card stat-card"><b>${log.length}</b><span>teacher sign-ins</span></div>
    <div class="card stat-card"><b>${ips.size}/${devs.size}</b><span>distinct IPs / devices</span></div>
  </div>
  <div class="grid g2" style="margin-top:16px">
    <div class="card"><h3 style="margin-bottom:10px">Recent teacher sign-ins</h3>${recent.map(l => `<div class="list-row"><div><div class="t">${esc(l.name)} · ${esc(l.subject)}</div><div class="s">${esc(l.device)} · ${esc(l.ip)}</div></div><span class="s">${fmtDate(l.at)}</span></div>`).join('') || '<p class="muted">No teacher sign-ins yet.</p>'}</div>
    <div class="card"><h3 style="margin-bottom:10px">Questions per subject</h3>${subjectsOf().map(s => { const n = bank.questions.filter(q => q.subject === s).length; return `<div style="margin-bottom:10px"><div class="row between" style="font-size:14px"><span>${esc(s)}</span><b>${n}</b></div><div class="meter"><i style="width:${n / bank.questions.length * 100}%"></i></div></div>`; }).join('')}</div>
  </div>`;
}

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
  ${done.length ? `<div style="margin-top:22px"><button class="btn btn-text btn-sm" id="toggle-done" type="button">${showDone ? 'Hide' : 'Show'} history (${done.length})</button></div>${showDone ? done.map(r => reqCard(r, false)).join('') : ''}` : ''}`;
}
delegate(app, 'click', '[data-approve]', async (e, b) => {
  await withLoading(async () => requests.approve(b.dataset.approve), { title: 'Approving', message: 'Applying the change to the question bank…', min: 1200 });
  toast('Approved and applied.', 'success'); render();
});
delegate(app, 'click', '[data-reject]', async (e, b) => {
  if (!await confirmBox({ title: 'Reject this request?', message: 'The teacher’s change will be discarded.', ok: 'Reject', danger: true })) return;
  await withLoading(async () => requests.reject(b.dataset.reject), { title: 'Rejecting', message: 'Discarding the request…', min: 900 });
  toast('Request rejected.'); render();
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
function teachers() {
  const log = teacherLog.all().slice().reverse();
  const byTeacher = {}; log.forEach(l => { const k = l.name + '|' + l.subject; (byTeacher[k] ??= { name: l.name, subject: l.subject, ips: new Set(), devs: new Set(), n: 0, last: l.at }).n++; byTeacher[k].ips.add(l.ip); byTeacher[k].devs.add(l.device); });
  return `<div class="row between" style="margin-bottom:14px"><p class="muted">Every teacher sign-in: name, subject, IP address and device. Teachers are told this is recorded.</p><div class="row"><button class="btn btn-line btn-sm" id="log-csv" type="button" ${log.length ? '' : 'disabled'}>${icon('download')} Export CSV</button><button class="btn btn-line btn-sm" id="log-clear" type="button" ${log.length ? '' : 'disabled'}>${icon('trash')} Clear log</button></div></div>
  <div class="card" style="margin-bottom:14px"><h3 style="margin-bottom:10px">By teacher</h3><div class="table-wrap"><table class="table"><thead><tr><th>Teacher</th><th>Subject</th><th>Sign-ins</th><th>IP addresses</th><th>Devices</th></tr></thead><tbody>${Object.values(byTeacher).map(t => `<tr><td><b>${esc(t.name)}</b></td><td>${esc(t.subject)}</td><td>${t.n}</td><td>${[...t.ips].map(esc).join('<br>')}</td><td>${[...t.devs].map(esc).join('<br>')}</td></tr>`).join('') || '<tr><td colspan="5" class="muted">No teacher has signed in yet.</td></tr>'}</tbody></table></div></div>
  <div class="card"><h3 style="margin-bottom:10px">Sign-in log</h3><div class="table-wrap"><table class="table"><thead><tr><th>When</th><th>Teacher</th><th>Subject</th><th>IP address</th><th>Device</th><th>Screen · time zone</th></tr></thead><tbody>${log.map(l => `<tr><td>${fmtDate(l.at)}</td><td>${esc(l.name)}</td><td>${esc(l.subject)}</td><td><code>${esc(l.ip)}</code></td><td>${esc(l.device)}</td><td class="muted">${esc(l.screen || '')} · ${esc(l.tz || '')}</td></tr>`).join('') || '<tr><td colspan="6" class="muted">Empty.</td></tr>'}</tbody></table></div></div>`;
}
delegate(app, 'click', '#log-csv', () => {
  const q = v => '"' + String(v ?? '').replace(/"/g, '""') + '"';
  download('teacher-signins.csv', ['When,Teacher,Subject,IP,Device,Screen,TimeZone', ...teacherLog.all().map(l => [new Date(l.at).toISOString(), l.name, l.subject, l.ip, l.device, l.screen, l.tz].map(q).join(','))].join('\n'), 'text/csv');
});
delegate(app, 'click', '#log-clear', async () => {
  if (!await confirmBox({ title: 'Clear the sign-in log?', message: 'All recorded teacher sign-ins on this browser will be erased.', ok: 'Clear log', danger: true })) return;
  await withLoading(async () => teacherLog.clear(), { title: 'Clearing log', message: '', min: 800 }); render();
});

/* ---------- all questions (owner edits apply immediately) ---------- */
function questions() {
  const ss = subjectsOf(), qs = bank.questions.filter(q => qSubject === 'All' || q.subject === qSubject);
  if (adding || editing) return `<div class="card"><h3 style="margin-bottom:14px">${editing ? 'Edit question' : 'Add question'}</h3>${questionFormHtml(editing, { lockSubject: false, submitLabel: editing ? 'Save changes' : 'Add question', cancel: true })}</div>`;
  return `<div class="row between" style="margin-bottom:14px"><div class="chip-row">${['All', ...ss].map(s => `<button type="button" class="chip ${s === qSubject ? 'on' : ''}" data-qs="${esc(s)}">${esc(s)}</button>`).join('')}</div><button class="btn btn-brand btn-sm" id="q-add" type="button">${icon('plus')} Add question</button></div>
  ${qs.map((q, i) => qCard(q, i + 1, true, `<div class="row" style="margin-top:14px;justify-content:flex-end"><button class="btn btn-line btn-sm" data-qedit="${q.id}" type="button">${icon('edit')} Edit</button><button class="btn btn-danger btn-sm" data-qdel="${q.id}" type="button">${icon('trash')} Delete</button></div>`)).join('') || '<div class="empty">No questions.</div>'}`;
}
function bindForm() {
  $('#f-cancel')?.addEventListener('click', () => { editing = null; adding = false; render(); });
  $('#qform').addEventListener('submit', async e => {
    e.preventDefault();
    const r = readQuestionForm($('#qform'), null); if (r.error) return void ($('#f-msg').textContent = r.error);
    const n = { ...r.question, id: editing?.id ?? Date.now() };
    await withLoading(async () => { bank.questions = editing ? bank.questions.map(x => x.id === n.id ? sane([n])[0] : x) : [...bank.questions, sane([n])[0]]; saveBank(); }, { title: 'Saving question', message: 'Updating the question bank…', min: 1100 });
    toast('Saved.', 'success'); editing = null; adding = false; render();
  });
}
delegate(app, 'click', '[data-qs]', (e, b) => { qSubject = b.dataset.qs; render(); });
delegate(app, 'click', '#q-add', () => { adding = true; render(); });
delegate(app, 'click', '[data-qedit]', (e, b) => { editing = bank.questions.find(q => String(q.id) === b.dataset.qedit); render(); });
delegate(app, 'click', '[data-qdel]', async (e, b) => {
  if (!await confirmBox({ title: 'Delete this question?', message: 'It is removed from the question bank right away.', ok: 'Delete', danger: true })) return;
  await withLoading(async () => { bank.questions = bank.questions.filter(q => String(q.id) !== b.dataset.qdel); saveBank(); }, { title: 'Deleting', message: '', min: 800 }); render();
});

/* ---------- settings ---------- */
function settings() {
  return `<div class="grid g2">
    <div class="card"><h3>Exam time</h3><p style="margin-bottom:14px">Every exam is one subject. This is the time students get for the whole exam.</p>
      <label class="field"><span>Minutes for the exam</span><input id="mins" type="number" min="5" max="600" class="input" value="${bank.settings.examMinutes}"></label>
      <button class="btn btn-dark btn-sm" id="save-mins" type="button">Save exam time</button></div>
    <div class="card"><h3>Publish to students</h3><p style="margin-bottom:14px">Everything here is saved in this browser. Export <code>questions.json</code>, replace it in GitHub, and Vercel redeploys for everyone.</p>
      <div class="row"><button class="btn btn-brand btn-sm" id="exp" type="button">${icon('download')} Export questions.json</button></div>
      <p class="s muted" style="font-size:13px;margin-top:12px">Exam time is saved inside questions.json too.</p></div>
    <div class="card" style="grid-column:1/-1"><h3>Import questions (JSON)</h3><p style="margin-bottom:14px">Add verified ESSLCE questions in bulk. Download the template, fill it in, then import it. Every question is checked, and any problem is listed by number.</p>
      <div class="row"><button class="btn btn-line btn-sm" id="tpl" type="button">${icon('download')} Download template</button><button class="btn btn-brand btn-sm" data-imp="add" type="button">${icon('upload')} Import and add to the bank</button><button class="btn btn-line btn-sm" data-imp="replace" type="button">${icon('refresh')} Import and replace the bank</button><input id="imp-file" type="file" accept=".json,application/json" hidden></div>
      <div id="imp-report"></div></div>
    <div class="card"><h3>Start from the published file</h3><p style="margin-bottom:14px">Drop the changes saved in this browser and reload <code>questions.json</code> from the site.</p><button class="btn btn-line btn-sm" id="reload" type="button">${icon('refresh')} Reload published bank</button></div>
    <div class="card"><h3>Lockouts</h3><p style="margin-bottom:14px">After too many wrong passwords a browser is blocked. This clears the blocks on <b>this</b> browser.</p><button class="btn btn-line btn-sm" id="unban" type="button">Clear lockouts</button></div>
  </div>`;
}
delegate(app, 'click', '#save-mins', async () => { const m = await withLoading(async () => setExamMinutes($('#mins').value), { title: 'Saving exam time', message: '', min: 700 }); toast(`Exam time is now ${m} minutes.`, 'success'); render(); });
delegate(app, 'click', '#exp', async () => { await withLoading(async () => download('questions.json', exportBankJson()), { title: 'Preparing questions.json', message: 'Packing the question bank…', min: 900 }); });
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
  toast(`Imported ${res.added} question(s).`, 'success');
  render(); $('#imp-report').innerHTML = reportHtml(`Imported ${res.added} question(s)${res.dupes ? `, ${res.dupes} already in the bank` : ''}. The bank now has ${res.total}.`, parsed.errors, false);
});
const reportHtml = (title, errors, bad) => `<div class="notice" style="margin-top:14px;${bad ? 'background:var(--danger-soft);color:var(--danger)' : ''}"><span><b>${esc(title)}</b>${errors.length ? `<br>${errors.length} problem(s):<br>` + errors.slice(0, 12).map(esc).join('<br>') + (errors.length > 12 ? `<br>…and ${errors.length - 12} more` : '') : ''}</span></div>`;
delegate(app, 'click', '#reload', async () => {
  if (!await confirmBox({ title: 'Reload the published bank?', message: 'Changes saved only in this browser (including approved requests not yet exported) will be lost.', ok: 'Reload', danger: true })) return;
  await withLoading(async () => { resetBankToPublished(); await loadBank(); }, { title: 'Reloading', message: 'Fetching questions.json…', min: 1200 }); render();
});
delegate(app, 'click', '#unban', async () => { await withLoading(async () => { clearBan('stu'); clearBan('adm'); }, { title: 'Clearing lockouts', message: '', min: 700 }); toast('Lockouts cleared on this browser.', 'success'); });

render();
