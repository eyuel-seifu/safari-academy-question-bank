/* Talks to the server (/api). If the server is not set up, isRemote() is false and the site keeps working from this browser only. */
import { sget, sput, sdel } from './storage.js';
import { toast } from '../ui/toast.js';

let mode = null;
export async function remoteOn() {
  if (mode !== null) return mode;
  try { const r = await fetch('/api/ping', { cache: 'no-store' }); const j = await r.json(); mode = !!(r.ok && j.configured); } catch { mode = false; }
  return mode;
}
export const isRemote = () => mode === true;
export const token = () => sget('sa_token');
export const setToken = t => sput('sa_token', t);
export const clearToken = () => sdel('sa_token');

export async function call(route, body, method) {
  const r = await fetch('/api/' + route, { method: method || (body ? 'POST' : 'GET'), cache: 'no-store', headers: { 'Content-Type': 'application/json', ...(token() ? { Authorization: 'Bearer ' + token() } : {}) }, body: body ? JSON.stringify(body) : undefined });
  let j = {}; try { j = await r.json(); } catch { /* empty */ }
  if (!r.ok) {
    if (r.status === 401 && token()) { sdel('sa_token'); sdel('sa_role'); sdel('sa_teacher'); toast('Your session ended. Please sign in again.', 'error'); setTimeout(() => location.replace('/admin.html'), 900); }
    throw Object.assign(new Error(j.error || 'Server error (' + r.status + ')'), { status: r.status, data: j });
  }
  return j;
}

/* Background saves: loaders wait for these so "Saving…" really means saved. */
const pending = new Set();
export function track(p) {
  pending.add(p);
  p.catch(e => toast('Not saved: ' + (e.message || 'server unreachable'), 'error')).finally(() => pending.delete(p));
  return p;
}
export async function settled() { while (pending.size) await Promise.allSettled([...pending]); }

/* Live polling that pauses while the tab is hidden. */
export function every(ms, fn) {
  const tick = async () => { if (!document.hidden) { try { await fn(); } catch { /* try again next time */ } } };
  setInterval(tick, ms); document.addEventListener('visibilitychange', () => { if (!document.hidden) tick(); });
}
