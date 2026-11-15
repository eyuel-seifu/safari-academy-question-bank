/* Shared server helpers (the underscore keeps Vercel from exposing this file as a route). */
const crypto = require('crypto');
const fs = require('fs');

const DB_URL = process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL;
const DB_TOKEN = process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN;
const DEV = process.env.DEV_MEMORY === '1' && !DB_URL;           // local testing only (dev-server.js)
const SECRET = process.env.SESSION_SECRET || '';
const OWNER_HASH = process.env.OWNER_HASH || '37c5f58762b35c02175fd3ebbde390c6:679800a0730a6b85bc17b46c93f47d175525e2b426faf9bcd41f4abe3551efa4';
const TEACHER_HASH = process.env.TEACHER_HASH || 'aa65f8668f21188b4d032caf50cd6999:3c20cf1da0f96db3de9f14ec3dfb4cf27f9794cee47d07c3858a0ed1e80fec30';
const MAX_TRIES = 5, BAN_SECONDS = 100 * 3600, TOKEN_HOURS = 12;

const configured = () => !!(SECRET && SECRET.length >= 16 && ((DB_URL && DB_TOKEN) || DEV));

/* ---------- database: Upstash Redis over HTTPS (Vercel "Upstash Redis" / KV), or a local file in dev ---------- */
let mem = null;
const memLoad = () => { if (mem) return mem; try { mem = JSON.parse(fs.readFileSync(process.env.DEV_FILE, 'utf8')); } catch { mem = {}; } return mem; };
const memSave = () => { if (process.env.DEV_FILE) try { fs.writeFileSync(process.env.DEV_FILE, JSON.stringify(mem)); } catch { /* ignore */ } };
async function cmd(args) {
  const r = await fetch(DB_URL, { method: 'POST', headers: { Authorization: 'Bearer ' + DB_TOKEN, 'Content-Type': 'application/json' }, body: JSON.stringify(args) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok || j.error) throw new Error(j.error || 'database error');
  return j.result;
}
async function getJ(key, d) {
  if (DEV) { const v = memLoad()[key]; return v === undefined ? d : JSON.parse(v); }
  const v = await cmd(['GET', key]); if (v == null) return d;
  try { return JSON.parse(v); } catch { return d; }
}
async function setJ(key, val) {
  const s = JSON.stringify(val);
  if (s.length > 900000) throw Object.assign(new Error('Too much data to save (limit about 900 KB).'), { status: 413 });
  if (DEV) { memLoad()[key] = s; memSave(); return; }
  await cmd(['SET', key, s]);
}
async function bump(key, ttl) {           // counter with expiry (failed-login lock)
  if (DEV) { const m = memLoad(), o = m['c:' + key] ? JSON.parse(m['c:' + key]) : { n: 0, exp: 0 }; if (Date.now() > o.exp) { o.n = 0; o.exp = Date.now() + ttl * 1000; } o.n++; m['c:' + key] = JSON.stringify(o); memSave(); return o.n; }
  const n = await cmd(['INCR', key]); if (n === 1) await cmd(['EXPIRE', key, ttl]); return n;
}
async function count(key) {
  if (DEV) { const o = memLoad()['c:' + key]; if (!o) return 0; const x = JSON.parse(o); return Date.now() > x.exp ? 0 : x.n; }
  return +(await cmd(['GET', key])) || 0;
}
async function drop(key) { if (DEV) { delete memLoad()['c:' + key]; memSave(); return; } await cmd(['DEL', key]); }

/* ---------- passwords + signed tokens ---------- */
function check(pw, stored) {
  return new Promise(resolve => {
    try {
      const [sh, hh] = String(stored).split(':'); if (!sh || !hh) return resolve(false);
      crypto.pbkdf2(String(pw).trim(), Buffer.from(sh, 'hex'), 150000, 32, 'sha256', (err, buf) => {
        if (err) return resolve(false);
        const a = buf, b = Buffer.from(hh, 'hex'); resolve(a.length === b.length && crypto.timingSafeEqual(a, b));
      });
    } catch { resolve(false); }
  });
}
const b64 = s => Buffer.from(s).toString('base64url');
function sign(payload) {
  const body = b64(JSON.stringify({ ...payload, exp: Date.now() + TOKEN_HOURS * 3600 * 1000 }));
  return body + '.' + crypto.createHmac('sha256', SECRET).update(body).digest('base64url');
}
function verify(req) {
  const h = String(req.headers.authorization || ''); if (!h.startsWith('Bearer ')) return null;
  const [body, sig] = h.slice(7).split('.'); if (!body || !sig) return null;
  const good = crypto.createHmac('sha256', SECRET).update(body).digest('base64url');
  if (sig.length !== good.length || !crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(good))) return null;
  try { const p = JSON.parse(Buffer.from(body, 'base64url').toString()); return p.exp > Date.now() ? p : null; } catch { return null; }
}
const ipOf = req => String(req.headers['x-forwarded-for'] || '').split(',')[0].trim() || (req.socket && req.socket.remoteAddress) || 'unknown';

/* ---------- validation ---------- */
const str = (v, n) => (typeof v === 'string' ? v.trim().slice(0, n) : '');
function cleanQuestion(q, forceSubject) {
  if (!q || typeof q !== 'object') return null;
  const options = Array.isArray(q.options) ? q.options.map(o => str(o, 300)) : [];
  const subject = forceSubject || str(q.subject, 60), question = str(q.question, 1000);
  if (!subject || !question || options.length !== 4 || options.some(o => !o) || !Number.isInteger(q.answer) || q.answer < 0 || q.answer > 3) return null;
  const year = Number.isInteger(+q.year) && +q.year >= 1990 && +q.year <= 2100 ? +q.year : '';
  const stream = /natural/i.test(q.stream) ? 'Natural' : /social/i.test(q.stream) ? 'Social' : 'Both';
  return { id: q.id, subject, year, stream, grade: 'Grade 12', topic: str(q.topic, 80) || 'General', question, options, answer: q.answer, explanation: str(q.explanation, 1000) };
}

const send = (res, code, obj) => { res.statusCode = code; res.setHeader('Content-Type', 'application/json'); res.setHeader('Cache-Control', 'no-store'); res.end(JSON.stringify(obj)); };
const fail = (status, error, extra) => Object.assign(new Error(error), { status, extra });

module.exports = { configured, getJ, setJ, bump, count, drop, check, sign, verify, ipOf, str, cleanQuestion, send, fail, OWNER_HASH, TEACHER_HASH, MAX_TRIES, BAN_SECONDS };
