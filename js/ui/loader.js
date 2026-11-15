/* Loading modal + confirm modal. Actions never happen instantly: they show a short loading step first. */
import { MIN_LOAD_MS } from '../config.js';
import { sleep, esc } from '../core/util.js';
import { settled } from '../core/api.js';

let backdrop;
function make(html, extra = '') {
  if (!backdrop) { backdrop = document.createElement('div'); backdrop.className = 'modal-backdrop'; document.body.appendChild(backdrop); }
  backdrop.innerHTML = `<div class="modal ${extra}" role="dialog" aria-modal="true" aria-live="polite">${html}</div>`;
  requestAnimationFrame(() => backdrop.classList.add('show'));
  return backdrop;
}
const hide = () => backdrop && backdrop.classList.remove('show');

/** Run fn behind a loading modal that stays up for at least `min` ms. Errors are re-thrown after the modal closes. */
export async function withLoading(fn, { title = 'Please wait', message = 'Working on it…', min = MIN_LOAD_MS } = {}) {
  const b = make(`<div class="spinner"></div><h3>${esc(title)}</h3><p>${esc(message)}</p><div class="progress"><i></i></div>`);
  const bar = b.querySelector('.progress i');
  bar.style.transition = `width ${min}ms ease-out`; requestAnimationFrame(() => requestAnimationFrame(() => { bar.style.width = '92%'; }));
  const t0 = Date.now(); let res, err;
  try { res = await fn(); await settled(); } catch (e) { err = e; }
  const wait = min - (Date.now() - t0); if (wait > 0) await sleep(wait);
  bar.style.transition = 'width .15s'; bar.style.width = '100%'; await sleep(160);
  hide(); await sleep(220);
  if (err) throw err; return res;
}

/** Styled replacement for confirm(). Resolves true / false. */
export function confirmBox({ title = 'Are you sure?', message = '', ok = 'Yes', cancel = 'Cancel', danger = false } = {}) {
  return new Promise(resolve => {
    const b = make(`<h3>${esc(title)}</h3><p>${esc(message)}</p><div class="row"><button class="btn btn-line btn-sm" data-r="0">${esc(cancel)}</button><button class="btn ${danger ? 'btn-danger' : 'btn-brand'} btn-sm" data-r="1">${esc(ok)}</button></div>`, 'confirm');
    b.querySelectorAll('[data-r]').forEach(btn => btn.addEventListener('click', () => { hide(); resolve(btn.dataset.r === '1'); }, { once: true }));
    b.querySelector('[data-r="1"]').focus();
  });
}

/** Popup list of choices (e.g. pick an exam year). Resolves with the chosen value, or null if cancelled. */
export function choiceBox({ title, message = '', choices, cancel = 'Cancel' }) {
  return new Promise(resolve => {
    const b = make(`<h3>${esc(title)}</h3><p>${esc(message)}</p><div class="choice-list">${choices.map((c, i) => `<button type="button" class="choice-item ${c.accent ? 'accent' : ''}" data-i="${i}" ${c.disabled ? 'disabled' : ''}><b>${esc(c.label)}</b><span>${esc(c.sub || '')}</span></button>`).join('')}</div><div class="row"><button class="btn btn-line btn-sm" data-cancel type="button">${esc(cancel)}</button></div>`, 'confirm choose');
    const done = v => { hide(); resolve(v); };
    b.querySelectorAll('[data-i]').forEach(btn => btn.addEventListener('click', () => done(choices[+btn.dataset.i].value), { once: true }));
    b.querySelector('[data-cancel]').addEventListener('click', () => done(null), { once: true });
  });
}

/** Popup with a text box (for notes, etc.). Resolves with the text, or null if cancelled. */
export function inputBox({ title, message = '', value = '', placeholder = '', ok = 'Save', multiline = true, maxLength = 500 }) {
  return new Promise(resolve => {
    const field = multiline ? `<textarea class="textarea" rows="4" maxlength="${maxLength}" placeholder="${esc(placeholder)}">${esc(value)}</textarea>` : `<input class="input" maxlength="${maxLength}" value="${esc(value)}" placeholder="${esc(placeholder)}">`;
    const b = make(`<h3>${esc(title)}</h3><p>${esc(message)}</p><div style="margin-top:14px">${field}</div><div class="row"><button class="btn btn-line btn-sm" data-r="0" type="button">Cancel</button><button class="btn btn-brand btn-sm" data-r="1" type="button">${esc(ok)}</button></div>`, 'confirm');
    const el = b.querySelector('textarea,input'); el.focus();
    b.querySelectorAll('[data-r]').forEach(btn => btn.addEventListener('click', () => { hide(); resolve(btn.dataset.r === '1' ? el.value.trim() : null); }, { once: true }));
  });
}
