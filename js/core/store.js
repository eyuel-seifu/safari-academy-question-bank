/* Data layer. Everything is saved in this browser (localStorage); students read the published questions.json.
   To move to a real server later, only this file needs to change. */
import { get, put, del } from './storage.js';
import { DEFAULT_EXAM_MINUTES, STREAMS } from '../config.js';

export const normStream = v => /natural/i.test(v) ? 'Natural' : /social/i.test(v) ? 'Social' : 'Both';

export const sane = a => (Array.isArray(a) ? a : []).filter(q => q && typeof q.question === 'string' && typeof q.subject === 'string' && typeof q.topic === 'string' && Array.isArray(q.options) && q.options.length === 4 && q.options.every(o => typeof o === 'string') && Number.isInteger(q.answer) && q.answer >= 0 && q.answer < 4)
  .map(q => ({ id: q.id ?? Date.now() + Math.random(), subject: q.subject.slice(0, 60), year: Number.isInteger(+q.year) && +q.year >= 1990 && +q.year <= 2100 ? +q.year : '', stream: normStream(q.stream), grade: 'Grade 12', topic: q.topic.slice(0, 80), question: q.question.slice(0, 1000), options: q.options.map(o => o.slice(0, 300)), answer: q.answer, explanation: String(q.explanation || '').slice(0, 1500) }));

const minutes = v => Math.min(600, Math.max(5, Math.round(+v) || DEFAULT_EXAM_MINUTES));

export const bank = { questions: [], settings: { examMinutes: DEFAULT_EXAM_MINUTES } };

/* ---- question bank ---- */
export async function loadBank() {
  const local = get('sa_db');
  if (local) { bank.settings = { examMinutes: minutes(local.settings?.examMinutes) }; bank.questions = sane(local.questions); return bank; }
  try {
    const d = await (await fetch('/questions.json', { cache: 'no-cache' })).json();
    bank.settings = { examMinutes: minutes(d.settings?.examMinutes) }; bank.questions = sane(d.questions);
  } catch { /* offline: empty bank */ }
  return bank;
}
export const saveBank = () => put('sa_db', { settings: bank.settings, questions: bank.questions });
export const resetBankToPublished = () => del('sa_db');
export const setExamMinutes = m => { bank.settings.examMinutes = minutes(m); saveBank(); return bank.settings.examMinutes; };
export const allSubjects = () => [...new Set([...STREAMS.Natural, ...STREAMS.Social, ...bank.questions.map(q => q.subject)])];
/* ---- reading a questions file (owner import, teacher import). Never throws: returns what worked and what did not. ---- */
const LETTERS = { a: 0, b: 1, c: 2, d: 3 };
export function parseQuestionFile(text) {
  const out = { questions: [], errors: [], settings: null };
  let d; try { d = JSON.parse(text); } catch (e) { out.errors.push('This is not valid JSON: ' + e.message); return out; }
  const list = Array.isArray(d) ? d : d?.questions;
  if (!Array.isArray(list)) { out.errors.push('Expected a "questions" list (see questions.template.json).'); return out; }
  if (!Array.isArray(d) && d.settings && d.settings.examMinutes != null) out.settings = { examMinutes: minutes(d.settings.examMinutes) };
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
const RK = 'sa_requests', LK = 'sa_teacher_log';
export const requests = {
  all: () => get(RK, []),
  save: a => put(RK, a),
  add(r) { const a = this.all(); const full = { id: 'r' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), at: Date.now(), status: 'pending', ...r }; a.push(full); this.save(a); return full; },
  patch(id, p) { this.save(this.all().map(r => r.id === id ? { ...r, ...p } : r)); },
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
  add(e) { const a = this.all(); const full = { id: 'l' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5), at: Date.now(), ...e }; a.push(full); this.save(a); return full; },
  clear() { del(LK); }
};
