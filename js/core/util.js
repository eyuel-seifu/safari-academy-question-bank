export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

// Question text may contain light LaTeX ($...$). Show it as readable plain text.
export const clean = s => esc(String(s || '').replace(/\$/g, '')
  .replace(/\\+(text|cos|sin|times|circ|theta)/g, (m, w) => ({ times: '×', circ: '°', theta: 'θ' }[w] ?? (w === 'text' ? '' : w)))
  .replace(/\^°/g, '°').replace(/[{}]/g, ''));

export const fmtTime = s => { const h = s / 3600 | 0, m = (s % 3600) / 60 | 0, c = s % 60, p = n => String(n).padStart(2, '0'); return h ? `${p(h)}:${p(m)}:${p(c)}` : `${p(m)}:${p(c)}`; };
export const shuffle = a => a.map(q => [Math.random(), q]).sort((x, y) => x[0] - y[0]).map(x => x[1]);
export const month = () => new Date().toISOString().slice(0, 7);
export const sleep = ms => new Promise(r => setTimeout(r, ms));
export const $ = (s, r = document) => r.querySelector(s);
export const $$ = (s, r = document) => [...r.querySelectorAll(s)];
export const fmtDate = t => new Date(t).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' });
// Event delegation, so no inline onclick="" is needed (the site's CSP blocks inline scripts).
export const delegate = (root, ev, sel, fn) => root.addEventListener(ev, e => { const t = e.target.closest(sel); if (t && root.contains(t)) fn(e, t); });
