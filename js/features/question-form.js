/* The add / edit question form, shared by the teacher page (and usable by the owner). */
import { esc } from '../core/util.js';
import { allSubjects } from '../core/store.js';
import { STREAM_LABEL } from '../config.js';

export function questionFormHtml(q, { subject, lockSubject = true, submitLabel = 'Submit for review', cancel = false } = {}) {
  const subj = q?.subject || subject || '';
  return `<form id="qform" novalidate>
    <div class="grid g3" style="gap:0 12px">
      <label class="field"><span>Subject</span>${lockSubject ? `<input class="input" value="${esc(subj)}" disabled>` : `<input id="f-subject" class="input" list="subj-list" value="${esc(subj)}"><datalist id="subj-list">${allSubjects().map(s => `<option value="${esc(s)}">`).join('')}</datalist>`}</label>
      <label class="field"><span>Topic</span><input id="f-topic" class="input" value="${esc(q?.topic || '')}" placeholder="e.g. Kinematics" maxlength="80"></label>
      <label class="field"><span>Exam year (optional)</span><input id="f-year" type="number" min="1990" max="2100" class="input" value="${esc(q?.year || '')}" placeholder="e.g. 2019"></label>
    </div>
    <label class="field"><span>Question</span><textarea id="f-q" class="textarea" rows="3" maxlength="1000">${esc(q?.question || '')}</textarea></label>
    <div class="grid g2" style="gap:0 12px">${[0, 1, 2, 3].map(k => `<label class="field"><span>Option ${'ABCD'[k]}</span><input class="input f-opt" value="${esc(q?.options?.[k] || '')}" maxlength="300"></label>`).join('')}</div>
    <div class="grid g2" style="gap:0 12px">
      <label class="field"><span>Used in</span><select id="f-stream" class="select">${['Both', 'Natural', 'Social'].map(k => `<option value="${k}" ${(q?.stream || 'Both') === k ? 'selected' : ''}>${k === 'Both' ? 'Both streams' : STREAM_LABEL[k] + ' only'}</option>`).join('')}</select></label>
      <label class="field"><span>Correct answer</span><select id="f-ans" class="select">${[0, 1, 2, 3].map(k => `<option value="${k}" ${(q?.answer ?? 0) === k ? 'selected' : ''}>${'ABCD'[k]}</option>`).join('')}</select></label>
    </div>
    <label class="field"><span>Explanation (optional)</span><textarea id="f-exp" class="textarea" rows="2" maxlength="1500">${esc(q?.explanation || '')}</textarea></label>
    <p id="f-msg" class="form-msg" role="alert"></p>
    <div class="row"><button class="btn btn-brand" type="submit">${esc(submitLabel)}</button>${cancel ? '<button class="btn btn-line" type="button" id="f-cancel">Cancel</button>' : ''}</div>
  </form>`;
}

/** Read + validate the form. Returns { question } or { error }. */
export function readQuestionForm(root, subject) {
  const g = s => root.querySelector(s), opts = [...root.querySelectorAll('.f-opt')].map(i => i.value.trim());
  const q = { subject: (subject || g('#f-subject')?.value || '').trim(), year: +g('#f-year').value || '', stream: g('#f-stream').value, grade: 'Grade 12', topic: g('#f-topic').value.trim(), question: g('#f-q').value.trim(), options: opts, answer: +g('#f-ans').value, explanation: g('#f-exp').value.trim() };
  if (!q.subject || !q.topic || !q.question || opts.some(x => !x)) return { error: 'Fill in the topic, the question and all four options.' };
  if (new Set(opts.map(o => o.toLowerCase())).size < 4) return { error: 'The four options must be different.' };
  if (q.year && (q.year < 1990 || q.year > 2100)) return { error: 'The year must be between 1990 and 2100.' };
  return { question: q };
}
