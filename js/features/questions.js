import { esc, clean } from '../core/util.js';
import { bank } from '../core/store.js';
import { STREAMS } from '../config.js';

export const subjectsOf = (list = bank.questions, stream = null) => {
  const order = STREAMS[stream] || [];
  return [...new Set(list.map(q => q.subject))].sort((a, b) => (order.indexOf(a) + 1 || 99) - (order.indexOf(b) + 1 || 99) || a.localeCompare(b));
};

/** One question card. open=true shows the right answer + explanation. */
export function qCard(q, n, open = false, extra = '') {
  return `<article class="qcard">
    <div class="meta"><span>${esc(q.subject)} · ${esc(q.topic)}${q.year ? ' · ' + q.year : ''}</span><span class="n">#${n}</span></div>
    <p class="q">${clean(q.question)}</p>
    <div class="opts">${q.options.map((o, k) => `<div class="opt ${open && k === q.answer ? 'right' : ''}"><b>${'ABCD'[k]}.</b> ${clean(o)}</div>`).join('')}</div>
    ${open && q.explanation ? `<p class="why"><b>Explanation:</b> ${clean(q.explanation)}</p>` : ''}
    ${extra}
  </article>`;
}
