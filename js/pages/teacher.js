import { boot } from '../ui/layout.js';
import { staff } from '../core/auth.js';
import { bank, allSubjects, requests, teacherLog, parseQuestionFile, syncState, watchState, watchBank } from '../core/store.js';
import { isRemote, remoteOn, call, setToken, token } from '../core/api.js';
await remoteOn();
import { deviceName, publicIp } from '../core/device.js';
import { esc, clean, delegate, fmtDate, $ } from '../core/util.js';
import { withLoading, confirmBox } from '../ui/loader.js';
import { toast } from '../ui/toast.js';
import { icon } from '../ui/icons.js';
import { qCard } from '../features/questions.js';
import { questionFormHtml, readQuestionForm } from '../features/question-form.js';

if (staff.role() !== 'teacher' || (isRemote() && !token())) { location.replace('/admin.html'); await new Promise(() => {}); }
await boot({ nav: '', staffMode: 'teacher' });
const app = $('#app');
let tab = 'add', editing = null;

/* ---------- step 1: name + subject ---------- */
function askProfile() {
  app.innerHTML = `<div class="auth-card" style="margin:48px auto">
    <span class="eyebrow">Teacher</span><h1 style="margin:8px 0">Who is signing in?</h1>
    <p class="sub">You will only see and add questions for the subject you choose.</p>
    <form id="profile" novalidate>
      <label class="field"><span>Your name</span><input id="t-name" class="input" autocomplete="name" maxlength="60" placeholder="e.g. Ato Dawit Alemu"></label>
      <label class="field"><span>Your subject</span><select id="t-subj" class="select"><option value="">Choose a subject…</option>${allSubjects().map(s => `<option>${esc(s)}</option>`).join('')}</select></label>
      <div class="notice" style="margin-bottom:16px">${icon('shield')}<span>For security, the school records your name, subject, device and IP address when you sign in.</span></div>
      <p id="t-msg" class="form-msg" role="alert"></p>
      <button class="btn btn-dark btn-block" type="submit">Continue</button>
    </form></div>`;
  $('#profile').addEventListener('submit', async e => {
    e.preventDefault();
    const name = $('#t-name').value.trim(), subject = $('#t-subj').value;
    if (name.length < 3) return void ($('#t-msg').textContent = 'Enter your full name.');
    if (!subject) return void ($('#t-msg').textContent = 'Choose your subject.');
    const t = await withLoading(async () => {
      const device = deviceName();
      if (isRemote()) { const r = await call('teacher/profile', { name, subject, device }); setToken(r.token); await syncState(); return { name, subject, logId: r.logId }; }
      const ip = await publicIp();
      const log = teacherLog.add({ name, subject, ip, device: device.label, screen: device.screen, tz: device.tz, ua: device.ua });
      return { name, subject, logId: log.id };
    }, { title: 'Signing you in', message: 'Recording your sign-in and opening your subject…', min: 1500 });
    staff.setTeacher(t); toast(`Welcome, ${name.split(' ')[0]}.`, 'success'); dashboard();
  });
}

/* ---------- dashboard ---------- */
const me = () => staff.teacher();
const mine = () => bank.questions.filter(q => q.subject === me().subject);
const myRequests = () => requests.all().filter(r => r.teacher?.subject === me().subject && r.teacher?.name === me().name);

function dashboard() {
  const t = me(); if (!t) return askProfile();
  const pend = myRequests().filter(r => r.status === 'pending').length;
  app.innerHTML = `<div class="app-head"><div><span class="eyebrow">Teacher</span><h1>${esc(t.subject)}</h1><p class="sub">Signed in as <b>${esc(t.name)}</b>. Changes you make are <b>requested</b> and go live after the administrator verifies them.</p></div></div>
    <div class="tabs" id="tabs" role="tablist">
      <button role="tab" data-tab="add" type="button">${editing ? 'Edit question' : 'Add question'}</button>
      <button role="tab" data-tab="questions" type="button">Questions</button>
      <button role="tab" data-tab="requests" type="button">My requests ${pend ? `<span class="count">${pend}</span>` : ''}</button>
    </div><div class="panel" id="panel"></div>`;
  setTab(tab);
}
function setTab(t) {
  tab = t;
  document.querySelectorAll('#tabs [data-tab]').forEach(b => b.setAttribute('aria-selected', String(b.dataset.tab === t)));
  const panel = $('#panel');
  if (t === 'add') { panel.innerHTML = `<div class="card"><div class="row between" style="margin-bottom:14px"><h3>${editing ? 'Request an edit' : 'Add a question'}</h3>${editing ? '' : `<div class="row"><button class="btn btn-line btn-sm" id="t-tpl" type="button">${icon('download')} Template</button><button class="btn btn-line btn-sm" id="t-imp" type="button">${icon('upload')} Import JSON</button><input id="t-file" type="file" accept=".json,application/json" hidden></div>`}</div>${questionFormHtml(editing, { subject: me().subject, submitLabel: editing ? 'Request this edit' : 'Request to add', cancel: !!editing })}</div>`; bindForm(); }
  else if (t === 'questions') panel.innerHTML = questionsHtml();
  else panel.innerHTML = requestsHtml();
}
delegate(app, 'click', '#tabs [data-tab]', (e, b) => { if (b.dataset.tab !== 'add') editing = null; dashboard2(b.dataset.tab); });
const dashboard2 = t => { tab = t; dashboard(); };

function bindForm() {
  $('#f-cancel')?.addEventListener('click', () => { editing = null; dashboard2('questions'); });
  $('#qform').addEventListener('submit', async e => {
    e.preventDefault();
    const r = readQuestionForm($('#qform'), me().subject);
    if (r.error) return void ($('#f-msg').textContent = r.error);
    const isEdit = !!editing, t = me();
    await withLoading(async () => {
      requests.add(isEdit
        ? { type: 'edit', qid: editing.id, question: r.question, before: editing, teacher: { name: t.name, subject: t.subject } }
        : { type: 'add', qid: Date.now() + Math.floor(Math.random() * 1000), question: r.question, teacher: { name: t.name, subject: t.subject } });
    }, { title: 'Sending your request', message: 'The administrator will verify it before it goes live…', min: 1400 });
    toast(isEdit ? 'Edit requested. Waiting for verification.' : 'Question requested. Waiting for verification.', 'success');
    editing = null; dashboard2('questions');
  });
}

/* Questions tab: live questions + new ones still waiting. Edit / Delete only ever create a request. */
function questionsHtml() {
  const live = mine(), pendingAdds = myRequests().filter(r => r.status === 'pending' && r.type === 'add');
  const rows = live.map((q, i) => {
    const req = requests.pendingFor(q.id);
    const tag = req ? `<span class="badge-req">${req.type === 'delete' ? 'Delete' : 'Edit'} requested</span>` : '';
    return qCard(q, i + 1, true, `<div class="row between" style="margin-top:14px">${tag || '<span></span>'}<div class="actions"><button class="btn btn-line btn-sm" data-edit="${q.id}" type="button" ${req ? 'disabled' : ''}>${icon('edit')} Edit</button><button class="btn btn-danger btn-sm" data-del="${q.id}" type="button" ${req ? 'disabled' : ''}>${icon('trash')} Delete</button></div></div>`);
  }).join('');
  const adds = pendingAdds.map(r => qCard(r.question, '•', true, `<div style="margin-top:14px"><span class="badge-req">Add requested</span></div>`)).join('');
  return `<p class="muted" style="margin-bottom:14px">${live.length} live question(s) in ${esc(me().subject)}${pendingAdds.length ? ` · ${pendingAdds.length} new waiting` : ''}</p>${adds}${rows || (adds ? '' : '<div class="empty">No questions in your subject yet. Use “Add question”.</div>')}`;
}
delegate(app, 'click', '[data-edit]', (e, b) => { editing = bank.questions.find(q => String(q.id) === b.dataset.edit); dashboard2('add'); });
delegate(app, 'click', '[data-del]', async (e, b) => {
  const q = bank.questions.find(x => String(x.id) === b.dataset.del); if (!q) return;
  if (!await confirmBox({ title: 'Request deletion?', message: 'The question stays live until the administrator approves the deletion.', ok: 'Request delete', danger: true })) return;
  await withLoading(async () => requests.add({ type: 'delete', qid: q.id, before: q, teacher: { name: me().name, subject: me().subject } }), { title: 'Sending your request', message: 'Asking the administrator to delete this question…', min: 1200 });
  toast('Delete requested. Waiting for verification.', 'success'); dashboard2('questions');
});

/* My requests tab */
const STATUS = { pending: ['warn', 'Requested'], approved: ['brand', 'Approved'], rejected: ['bad', 'Rejected'], withdrawn: ['', 'Withdrawn'] };
function requestsHtml() {
  const rs = myRequests().slice().reverse();
  return `<div class="row between" style="margin-bottom:14px"><p class="muted">Requests wait here until the administrator verifies them.</p><div class="row">${isRemote() ? '' : `<button class="btn btn-brand btn-sm" id="send-file" type="button">${icon('download')} Download for administrator</button>`}<button class="btn btn-line btn-sm" id="clear-done" type="button">Clear finished</button></div></div>
  <div class="card">${rs.map(r => `<div class="list-row"><div style="min-width:0"><div class="t">${r.type === 'add' ? 'Add' : r.type === 'edit' ? 'Edit' : 'Delete'} · ${clean((r.question || r.before).question).slice(0, 90)}</div><div class="s">${fmtDate(r.at)}</div></div><div class="row"><span class="chip ${STATUS[r.status][0]}">${STATUS[r.status][1]}</span>${r.status === 'pending' ? `<button class="btn btn-line btn-sm" data-withdraw="${r.id}" type="button">Withdraw</button>` : ''}</div></div>`).join('') || '<p class="muted">No requests yet.</p>'}</div>
  <p class="muted" style="font-size:13px;margin-top:12px">${isRemote() ? 'Requests are sent to the administrator instantly and this list updates by itself when they decide.' : 'This site has no server, so requests live in this browser. Download the file and send it to the administrator, who imports it on their Administrator page.'}</p>`;
}
delegate(app, 'click', '[data-withdraw]', (e, b) => { requests.patch(b.dataset.withdraw, { status: 'withdrawn' }); dashboard2('requests'); });
delegate(app, 'click', '#clear-done', async () => { await withLoading(async () => requests.save(requests.all().filter(r => r.status === 'pending' || r.teacher?.name !== me().name)), { title: 'Clearing', message: '', min: 600 }); dashboard2('requests'); });
delegate(app, 'click', '#send-file', async () => {
  await withLoading(async () => {
    const mineOnly = JSON.stringify({ kind: 'safari-requests', version: 1, requests: myRequests(), log: teacherLog.all().filter(l => l.id === me().logId) }, null, 1);
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([mineOnly], { type: 'application/json' }));
    a.download = `requests-${me().subject.toLowerCase()}-${new Date().toISOString().slice(0, 10)}.json`; a.click();
  }, { title: 'Preparing your file', message: 'Packing your requests…', min: 900 });
  toast('File downloaded. Send it to the administrator.', 'success');
});

if (me()) await syncState().catch(() => {});
me() ? dashboard() : askProfile();
watchState(() => { if (me() && tab !== 'add') dashboard2(tab); });
watchBank(() => { if (me() && tab !== 'add') dashboard2(tab); });

/* Bulk add from a JSON file: every question becomes a request, only for this teacher's subject. */
delegate(app, 'click', '#t-tpl', async () => {
  try { const t = await (await fetch('/questions.template.json', { cache: 'no-cache' })).text(); const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([t], { type: 'application/json' })); a.download = 'questions.template.json'; a.click(); } catch { toast('Could not load the template.', 'error'); }
});
delegate(app, 'click', '#t-imp', () => { $('#t-file').value = ''; $('#t-file').click(); });
delegate(app, 'change', '#t-file', async e => {
  const f = e.target.files[0]; if (!f) return;
  const parsed = parseQuestionFile(await f.text()), t = me();
  const mineQs = parsed.questions.filter(q => q.subject.toLowerCase() === t.subject.toLowerCase()), other = parsed.questions.length - mineQs.length;
  if (!mineQs.length) return toast(parsed.errors[0] || `No ${t.subject} questions in that file. You can only add questions for ${t.subject}.`, 'error');
  const have = new Set(bank.questions.map(q => q.subject.toLowerCase() + '|' + q.question.toLowerCase()));
  const fresh = mineQs.filter(q => !have.has(q.subject.toLowerCase() + '|' + q.question.toLowerCase()));
  await withLoading(async () => fresh.forEach((q, i) => requests.add({ type: 'add', qid: Date.now() * 1000 + i, question: { ...q, subject: t.subject, id: undefined, stream: q.stream || 'Both' }, teacher: { name: t.name, subject: t.subject } })), { title: 'Sending your questions', message: `Requesting ${fresh.length} question(s) for verification…`, min: 1500 });
  toast(`${fresh.length} question(s) requested${other ? `, ${other} skipped (not ${t.subject})` : ''}${parsed.errors.length ? `, ${parsed.errors.length} invalid` : ''}.`, 'success'); dashboard2('questions');
});
