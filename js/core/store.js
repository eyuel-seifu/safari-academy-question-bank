/* Data layer. Everything is saved in this browser (localStorage); students read the published questions.json.
   To move to a real server later, only this file needs to change. */
import { get, put, del } from './storage.js';
import { DEFAULT_EXAM_MINUTES, STREAMS, STANDARD_Q } from '../config.js';
import { sget } from './storage.js';
import { remoteOn, isRemote, call, track, every, token } from './api.js';
const role = () => sget('sa_role');

export const normStream = v => /natural/i.test(v) ? 'Natural' : /social/i.test(v) ? 'Social' : 'Both';

export const sane = a => (Array.isArray(a) ? a : []).filter(q => q && typeof q.question === 'string' && typeof q.subject === 'string' && typeof q.topic === 'string' && Array.isArray(q.options) && q.options.length === 4 && q.options.every(o => typeof o === 'string') && Number.isInteger(q.answer) && q.answer >= 0 && q.answer < 4)
  .map(q => ({ id: q.id ?? Date.now() + Math.random(), subject: q.subject.slice(0, 60), year: Number.isInteger(+q.year) && +q.year >= 1990 && +q.year <= 2100 ? +q.year : '', stream: normStream(q.stream), grade: 'Grade 12', topic: q.topic.slice(0, 80), question: q.question.slice(0, 1000), options: q.options.map(o => o.slice(0, 300)), answer: q.answer, explanation: String(q.explanation || '').slice(0, 1500) }));

const minutes = v => Math.min(600, Math.max(5, Math.round(+v) || DEFAULT_EXAM_MINUTES));
const clampN = (v, lo, hi, d) => { v = Math.round(+v); return Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : d; };

/* Rules the owner sets. They are published inside questions.json, so every student gets them. */
export const DEFAULT_SETTINGS = { examMinutes: DEFAULT_EXAM_MINUTES, subjectMinutes: {}, subjectQuestions: {}, maxQuestions: 0, greatScore: 90, lowScore: 50, showExplanations: true, shuffleOptions: false, maintenance: false, announcement: { on: false, text: '', link: '' } };
export function normSettings(s = {}) {
  s = s && typeof s === 'object' ? s : {};
  const sm = {}; Object.entries(s.subjectMinutes || {}).forEach(([k, v]) => { const n = Math.round(+v); if (k && n >= 5 && n <= 600) sm[String(k).slice(0, 60)] = n; });
  const sq = {}; Object.entries(s.subjectQuestions || {}).forEach(([k, v]) => { const n = Math.round(+v); if (k && n >= 1 && n <= 300) sq[String(k).slice(0, 60)] = n; });
  const great = clampN(s.greatScore, 51, 100, 90), low = clampN(s.lowScore, 1, great - 1, 50);
  const a = s.announcement || {};
  return { examMinutes: minutes(s.examMinutes), subjectMinutes: sm, subjectQuestions: sq, maxQuestions: clampN(s.maxQuestions, 0, 500, 0), greatScore: great, lowScore: low,
    showExplanations: s.showExplanations !== false, shuffleOptions: !!s.shuffleOptions, maintenance: !!s.maintenance,
    announcement: { on: !!a.on && !!String(a.text || '').trim(), text: String(a.text || '').slice(0, 200), link: /^(\/|https:\/\/)/.test(String(a.link || '')) ? String(a.link).slice(0, 300) : '' } };
}
/** How many questions one exam of this subject has: the owner's global cap, else the subject's number, else the real paper size. 0 = all. */
export const questionsFor = sub => bank.settings.maxQuestions || bank.settings.subjectQuestions?.[sub] || STANDARD_Q[sub] || 0;
export const minutesFor = sub => bank.settings.subjectMinutes?.[sub] || bank.settings.examMinutes;

export const bank = { questions: [], settings: normSettings({}), rev: 0 };

/* ---- question bank ---- */
async function publishedFile() {
  try { const d = await (await fetch('/questions.json', { cache: 'no-cache' })).json(); bank.settings = normSettings(d.settings); bank.questions = sane(d.questions); } catch { /* offline: empty bank */ }
}
function applyRemote(d) { bank.rev = d.rev; if (d.rev > 0) { bank.settings = normSettings(d.settings || {}); bank.questions = sane(d.questions); return true; } return false; }
export async function loadBank() {
  if (await remoteOn()) {
    try { const d = await call('bank'); if (!applyRemote(d)) await publishedFile(); return bank; } catch { /* fall through to the published file */ }
    await publishedFile(); return bank;
  }
  const local = get('sa_db');
  if (local) { bank.settings = normSettings(local.settings); bank.questions = sane(local.questions); return bank; }
  await publishedFile(); return bank;
}
/** Students and teachers: pick up the owner's changes while the page is open. cb() runs when something changed. */
export function watchBank(cb, ms = 12000) {
  if (!isRemote()) return;
  every(ms, async () => { const d = await call('bank/' + bank.rev); if (!d.same && applyRemote(d)) cb(); });
}
/** Staff: pull requests / logs from the server into the local copy. Returns true if anything changed. */
export async function syncState() {
  if (!isRemote() || !token()) return false;
  const d = await call(role() === 'owner' ? 'owner/state' : 'teacher/state');
  const before = JSON.stringify([get(RK, []), get(LK, []), get('sa_activity', [])]), slogBefore = JSON.stringify(get(SK, []));
  put(RK, d.requests || []); if (d.tlog) put(LK, d.tlog); if (d.activity) put('sa_activity', d.activity); if (d.slog) put(SK, d.slog);
  return before !== JSON.stringify([get(RK, []), get(LK, []), get('sa_activity', [])]) || slogBefore !== JSON.stringify(get(SK, []));
}
export function watchState(cb, ms = 8000) { if (isRemote()) every(ms, async () => { if (await syncState()) cb(); }); }
export const saveBank = () => {
  if (isRemote()) { if (role() === 'owner') track(call('owner/bank', { settings: bank.settings, questions: bank.questions }).then(r => { bank.rev = r.rev; })); return; }
  put('sa_db', { settings: bank.settings, questions: bank.questions });
};
export const resetBankToPublished = () => del('sa_db');
/* With a server, "reload" simply re-reads what the server holds. */
export const setExamMinutes = m => { bank.settings.examMinutes = minutes(m); saveBank(); return bank.settings.examMinutes; };
export const setSettings = patch => { bank.settings = normSettings({ ...bank.settings, ...patch }); saveBank(); return bank.settings; };
export const allSubjects = () => [...new Set([...STREAMS.Natural, ...STREAMS.Social, ...bank.questions.map(q => q.subject)])];
/* ---- reading a questions file (owner import, teacher import). Never throws: returns what worked and what did not. ---- */
const LETTERS = { a: 0, b: 1, c: 2, d: 3 };
export function parseQuestionFile(text) {
  const out = { questions: [], errors: [], settings: null };
  let d; try { d = JSON.parse(text); } catch (e) { out.errors.push('This is not valid JSON: ' + e.message); return out; }
  const list = Array.isArray(d) ? d : d?.questions;
  if (!Array.isArray(list)) { out.errors.push('Expected a "questions" list (see questions.template.json).'); return out; }
  if (!Array.isArray(d) && d.settings && typeof d.settings === 'object') out.settings = normSettings({ ...bank.settings, ...d.settings });
  const seen = new Set();
  list.forEach((raw, i) => {
    const n = '#' + (i + 1), q = raw || {};
    const str = v => typeof v === 'string' ? v.trim() : '';
    const subject = str(q.subject), question = str(q.question), topic = str(q.topic) || 'General';
    const options = Array.isArray(q.options) ? q.options.map(o => String(o ?? '').trim()) : [];
    let ans = q.answer; if (typeof ans === 'string') ans = /^[a-d]$/i.test(ans.trim()) ? LETTERS[ans.trim().toLowerCase()] : /^\d$/.test(ans.trim()) ? +ans.trim() : NaN;
    if (!subject) return out.errors.push(`${n}: missing "subject".`);
    if (!question) return out.errors.push(`${n}: missing "question".`);
    if (options.length !== 4 || options.some(o => !o)) return out.errors.push(`${n}: "options" must be exactly 4 non-empty answers.`);
    if (new Set(options.map(o => o.toLowerCase())).size < 4) return out.errors.push(`${n}: the 4 options must be different.`);
    if (!Number.isInteger(ans) || ans < 0 || ans > 3) return out.errors.push(`${n}: "answer" must be 0-3 or "A"-"D".`);
    const year = q.year === '' || q.year == null ? '' : +q.year;
    if (year !== '' && !(Number.isInteger(year) && year >= 1990 && year <= 2100)) return out.errors.push(`${n}: "year" must be a number like 2016.`);
    const key = subject.toLowerCase() + '|' + question.toLowerCase();
    if (seen.has(key)) return out.errors.push(`${n}: duplicate of an earlier question in this file.`);
    seen.add(key);
    out.questions.push({ id: Number.isFinite(+q.id) && q.id !== '' && q.id != null ? +q.id : null, subject, year, stream: q.stream, topic, question, options, answer: ans, explanation: str(q.explanation) });
  });
  return out;
}
const freshId = (() => { let n = 0; return () => Date.now() * 1000 + (n++ % 1000); })();
/** Put parsed questions into the bank. mode 'add' keeps existing ones, 'replace' starts over. Returns counts. */
export function importQuestions(parsed, mode = 'add') {
  const base = mode === 'replace' ? [] : bank.questions, ids = new Set(base.map(q => q.id));
  const have = new Set(base.map(q => q.subject.toLowerCase() + '|' + q.question.toLowerCase()));
  let added = 0, dupes = 0; const next = base.slice();
  parsed.questions.forEach(q => {
    if (have.has(q.subject.toLowerCase() + '|' + q.question.toLowerCase())) return void dupes++;
    let id = q.id; if (id == null || ids.has(id)) id = freshId(); ids.add(id);
    const c = sane([{ ...q, id }])[0]; if (c) { next.push(c); added++; }
  });
  bank.questions = next; if (parsed.settings) bank.settings = parsed.settings; saveBank();
  return { added, dupes, total: bank.questions.length };
}
export const exportBankJson = () => JSON.stringify({ settings: bank.settings, questions: bank.questions }, null, 1);

/* ---- teacher requests (add / edit / delete wait for the owner to verify) ---- */
const RK = 'sa_requests', LK = 'sa_teacher_log', SK = 'sa_student_log';
export const requests = {
  all: () => get(RK, []),
  save(a) {
    if (isRemote()) { const keep = new Set(a.map(r => r.id)), gone = this.all().filter(r => !keep.has(r.id)).map(r => r.id);
      if (gone.length) track(call(role() === 'owner' ? 'owner/requests-remove' : 'teacher/clear-done', { ids: gone })); }
    put(RK, a);
  },
  add(r) {
    const a = this.all(); const full = { id: 'r' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), at: Date.now(), status: 'pending', ...r }; a.push(full); put(RK, a);
    if (isRemote()) track(call('teacher/request', { request: full }).catch(async e => { put(RK, this.all().filter(x => x.id !== full.id)); throw e; }));
    return full;
  },
  patch(id, p) {
    put(RK, this.all().map(r => r.id === id ? { ...r, ...p } : r));
    if (isRemote()) track(call(role() === 'owner' ? 'owner/request-patch' : 'teacher/withdraw', { id, patch: p }));
  },
  pending: () => requests.all().filter(r => r.status === 'pending'),
  pendingFor: qid => requests.all().find(r => r.status === 'pending' && r.qid === qid),
  /* Owner approves: applies the change to the live bank. */
  approve(id) {
    const r = this.all().find(x => x.id === id); if (!r || r.status !== 'pending') return false;
    if (r.type === 'add') { if (!bank.questions.some(q => q.id === r.qid)) bank.questions.push(sane([{ ...r.question, id: r.qid }])[0]); }
    else if (r.type === 'edit') bank.questions = bank.questions.map(q => q.id === r.qid ? sane([{ ...r.question, id: r.qid }])[0] : q);
    else if (r.type === 'delete') bank.questions = bank.questions.filter(q => q.id !== r.qid);
    saveBank(); this.patch(id, { status: 'approved', decidedAt: Date.now() }); return true;
  },
  reject(id) { this.patch(id, { status: 'rejected', decidedAt: Date.now() }); },
  /* File that a teacher sends to the owner (works without a server). */
  exportFile: () => JSON.stringify({ kind: 'safari-requests', version: 1, requests: requests.all(), log: teacherLog.all() }, null, 1),
  importFile(text) {
    const d = JSON.parse(text); if (d.kind !== 'safari-requests' || !Array.isArray(d.requests)) throw new Error('bad file');
    const have = new Set(this.all().map(r => r.id)), fresh = d.requests.filter(r => r && r.id && !have.has(r.id) && ['add', 'edit', 'delete'].includes(r.type));
    this.save([...this.all(), ...fresh]);
    const lhave = new Set(teacherLog.all().map(l => l.id)), lf = (d.log || []).filter(l => l && l.id && !lhave.has(l.id));
    teacherLog.save([...teacherLog.all(), ...lf]);
    return { requests: fresh.length, log: lf.length };
  }
};

/* ---- teacher sign-in log: name, subject, device, IP ---- */
export const teacherLog = {
  all: () => get(LK, []),
  save: a => put(LK, a.slice(-500)),
  add(e) {
    if (isRemote()) return { id: 'server' };   /* the server records the sign-in itself, with the real IP */
    const a = this.all(); const full = { id: 'l' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5), at: Date.now(), ...e }; a.push(full); this.save(a); return full; },
  clear() { del(LK); if (isRemote()) track(call('owner/clear', { what: 'tlog' })); }
};

/* ---- student log: sign-ins and exam results (the server keeps it for the administrator; without a server it stays in this browser) ---- */
export const studentLog = {
  all: () => get(SK, []),
  add(e) {
    const full = { id: 's' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5), at: Date.now(), ...e };
    if (isRemote()) { call('student/log', e).catch(() => {}); return; }
    const a = this.all(); a.push(full); put(SK, a.slice(-1500));
  },
  clear() { del(SK); if (isRemote()) track(call('owner/clear', { what: 'slog' })); }
};

/* ---- owner activity log (what the administrator did, and when) ---- */
export const activity = {
  all: () => get('sa_activity', []),
  add(text) { if (isRemote()) track(call('owner/activity', { text })); const a = this.all(); a.push({ id: 'a' + Date.now().toString(36) + Math.random().toString(36).slice(2, 4), at: Date.now(), text }); put('sa_activity', a.slice(-300)); },
  clear: () => { del('sa_activity'); if (isRemote()) track(call('owner/clear', { what: 'activity' })); }
};

/* ---- full backup / restore (bank, rules, requests, teacher log, activity) ---- */
export const backupJson = () => JSON.stringify({ kind: 'safari-backup', version: 1, at: new Date().toISOString(), settings: bank.settings, questions: bank.questions, requests: requests.all(), teacherLog: teacherLog.all(), activity: activity.all() }, null, 1);
export function restoreBackup(text) {
  const d = JSON.parse(text); if (d.kind !== 'safari-backup' || !Array.isArray(d.questions)) throw new Error('bad backup');
  bank.settings = normSettings(d.settings); bank.questions = sane(d.questions); saveBank();
  put(RK, Array.isArray(d.requests) ? d.requests : []); put(LK, Array.isArray(d.teacherLog) ? d.teacherLog.slice(-500) : []); put('sa_activity', Array.isArray(d.activity) ? d.activity : []);
  if (isRemote()) track(call('owner/restore', { settings: bank.settings, questions: bank.questions, requests: requests.all(), tlog: teacherLog.all(), activity: activity.all() }));
  return { questions: bank.questions.length, requests: requests.all().length };
}
