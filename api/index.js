/* One serverless function for the whole API. vercel.json rewrites /api/* to /api/index?r=<path>. */
const L = require('./_lib');

const K = { bank: 'sa:bank', req: 'sa:req', log: 'sa:tlog', act: 'sa:act', slog: 'sa:slog' };
const rid = () => 'r' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const own = (r, t) => r.teacher && r.teacher.name === t.name && r.teacher.subject === t.subject;

async function readBody(req) {
  if (req.body !== undefined && req.body !== null && req.body !== '') return typeof req.body === 'string' ? JSON.parse(req.body) : req.body;
  const chunks = []; for await (const c of req) chunks.push(c);
  const s = Buffer.concat(chunks).toString(); return s ? JSON.parse(s) : {};
}
function need(req, role) {
  const t = L.verify(req); if (!t || t.role !== role) throw L.fail(401, 'Please sign in again.');
  return t;
}
const trimLog = (a, n) => a.slice(-n);

module.exports = async function handler(req, res) {
  try {
    const url = new URL(req.url, 'http://x');
    const route = String(req.query?.r ?? url.searchParams.get('r') ?? url.pathname.replace(/^\/api\/?/, '')).replace(/^\/+|\/+$/g, '');
    const [a, b, c] = route.split('/');
    const method = req.method;

    if (a === 'ping') return L.send(res, 200, { ok: true, configured: L.configured() });
    if (!L.configured()) return L.send(res, 503, { error: 'The server database is not set up yet.', configured: false });

    /* ---- public: the live question bank (students poll this) ---- */
    if (a === 'bank' && method === 'GET') {
      const d = await L.getJ(K.bank, { rev: 0, settings: null, questions: [] });
      if (b !== undefined && +b === d.rev) return L.send(res, 200, { same: true, rev: d.rev });
      return L.send(res, 200, d);
    }

    const body = method === 'POST' ? await readBody(req) : {};

    /* ---- students: sign-ins and exam results are recorded for the administrator (no password needed to write; rate-limited) ---- */
    if (a === 'student' && b === 'log' && method === 'POST') {
      const ip = L.ipOf(req);
      if ((await L.bump('sa:sl:' + ip, 60)) > 40) throw L.fail(429, 'Slow down.');
      const d = body.device || {}, kind = body.kind === 'exam' ? 'exam' : 'signin', name = L.str(body.name, 60);
      if (name.length < 3) throw L.fail(400, 'Missing name.');
      const e = { id: 's' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5), at: Date.now(), kind, name, ip, device: L.str(d.label, 80), screen: L.str(d.screen, 20), tz: L.str(d.tz, 60) };
      if (kind === 'exam') { const n = (v, lo, hi) => Math.max(lo, Math.min(hi, Math.round(+v) || 0)); Object.assign(e, { subject: L.str(body.subject, 60), year: n(body.year, 0, 2100) || '', score: n(body.score, 0, 100), correct: n(body.correct, 0, 500), total: n(body.total, 0, 500) }); }
      const all = await L.getJ(K.slog, []); all.push(e); await L.setJ(K.slog, all.slice(-1500));
      return L.send(res, 200, { ok: true });
    }

    /* ---- sign in (checked on the server; wrong passwords lock the IP for 100 hours) ---- */
    if (a === 'login' && method === 'POST') {
      const ip = L.ipOf(req), key = 'sa:fail:' + ip;
      if ((await L.count(key)) >= L.MAX_TRIES) throw L.fail(429, 'Too many wrong passwords. This device is blocked for 100 hours.', { blocked: true });
      const pw = String(body.password || '');
      const role = (await L.check(pw, L.OWNER_HASH)) ? 'owner' : (await L.check(pw, L.TEACHER_HASH)) ? 'teacher' : null;
      if (!role) { const n = await L.bump(key, L.BAN_SECONDS); const ips = await L.getJ('sa:failips', []); if (!ips.includes(ip)) { ips.push(ip); await L.setJ('sa:failips', ips.slice(-200)); } throw L.fail(401, 'Wrong password.', { left: Math.max(0, L.MAX_TRIES - n) }); }
      await L.drop(key);
      return L.send(res, 200, { role, token: L.sign({ role }) });
    }

    /* ================= owner ================= */
    if (a === 'owner') {
      need(req, 'owner');
      if (b === 'state') return L.send(res, 200, { requests: await L.getJ(K.req, []), tlog: await L.getJ(K.log, []), activity: await L.getJ(K.act, []), slog: await L.getJ(K.slog, []) });
      if (b === 'bank' && method === 'POST') {
        const qs = (Array.isArray(body.questions) ? body.questions : []).map(q => { const x = L.cleanQuestion(q); return x && { ...x, id: q.id }; }).filter(Boolean);
        const old = await L.getJ(K.bank, { rev: 0 });
        const d = { rev: (old.rev || 0) + 1, settings: body.settings && typeof body.settings === 'object' ? body.settings : {}, questions: qs, at: Date.now() };
        await L.setJ(K.bank, d); return L.send(res, 200, { rev: d.rev, saved: qs.length });
      }
      if (b === 'request-patch' && method === 'POST') {
        const st = ['approved', 'rejected', 'withdrawn', 'pending'], p = body.patch || {};
        if (!st.includes(p.status)) throw L.fail(400, 'Bad status.');
        const all = (await L.getJ(K.req, [])).map(r => r.id === body.id ? { ...r, status: p.status, decidedAt: Date.now() } : r);
        await L.setJ(K.req, all); return L.send(res, 200, { ok: true });
      }
      if (b === 'requests-remove' && method === 'POST') {
        const ids = new Set(Array.isArray(body.ids) ? body.ids : []); await L.setJ(K.req, (await L.getJ(K.req, [])).filter(r => !ids.has(r.id))); return L.send(res, 200, { ok: true });
      }
      if (b === 'clear' && method === 'POST') {
        if (body.what === 'tlog') await L.setJ(K.log, []); else if (body.what === 'activity') await L.setJ(K.act, []); else if (body.what === 'slog') await L.setJ(K.slog, []); else if (body.what === 'lockouts') { for (const ip of await L.getJ('sa:failips', [])) await L.drop('sa:fail:' + ip); await L.setJ('sa:failips', []); } else throw L.fail(400, 'Unknown list.');
        return L.send(res, 200, { ok: true });
      }
      if (b === 'activity' && method === 'POST') {
        const act = await L.getJ(K.act, []); act.push({ id: 'a' + Date.now().toString(36) + Math.random().toString(36).slice(2, 4), at: Date.now(), text: L.str(body.text, 300) }); await L.setJ(K.act, trimLog(act, 300)); return L.send(res, 200, { ok: true });
      }
      if (b === 'restore' && method === 'POST') {
        const qs = (Array.isArray(body.questions) ? body.questions : []).map(q => { const x = L.cleanQuestion(q); return x && { ...x, id: q.id }; }).filter(Boolean);
        const old = await L.getJ(K.bank, { rev: 0 });
        await L.setJ(K.bank, { rev: (old.rev || 0) + 1, settings: body.settings || {}, questions: qs, at: Date.now() });
        await L.setJ(K.req, Array.isArray(body.requests) ? body.requests.slice(-1000) : []);
        await L.setJ(K.log, trimLog(Array.isArray(body.tlog) ? body.tlog : [], 500)); await L.setJ(K.act, trimLog(Array.isArray(body.activity) ? body.activity : [], 300));
        return L.send(res, 200, { ok: true });
      }
      throw L.fail(404, 'Not found.');
    }

    /* ================= teacher ================= */
    if (a === 'teacher') {
      const t = need(req, 'teacher');
      if (b === 'profile' && method === 'POST') {
        const name = L.str(body.name, 60), subject = L.str(body.subject, 60);
        if (name.length < 3 || !subject) throw L.fail(400, 'Enter your full name and subject.');
        const d = body.device || {}, log = await L.getJ(K.log, []);
        const entry = { id: 'l' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5), at: Date.now(), name, subject, ip: L.ipOf(req), device: L.str(d.label, 80), screen: L.str(d.screen, 20), tz: L.str(d.tz, 60), ua: L.str(d.ua || req.headers['user-agent'], 220) };
        log.push(entry); await L.setJ(K.log, trimLog(log, 500));
        return L.send(res, 200, { token: L.sign({ role: 'teacher', name, subject, logId: entry.id }), name, subject, logId: entry.id });
      }
      if (!t.name) throw L.fail(401, 'Tell us who you are first.');
      if (b === 'state') return L.send(res, 200, { requests: (await L.getJ(K.req, [])).filter(r => own(r, t)) });
      if (b === 'request' && method === 'POST') {
        const q = body.request || {}, type = q.type;
        if (!['add', 'edit', 'delete'].includes(type)) throw L.fail(400, 'Bad request type.');
        const all = await L.getJ(K.req, []);
        if (all.filter(r => own(r, t) && r.status === 'pending').length >= 300) throw L.fail(429, 'Too many waiting requests.');
        const full = { id: /^r[a-z0-9]{6,24}$/.test(q.id || '') && !all.some(r => r.id === q.id) ? q.id : rid(), at: Date.now(), status: 'pending', type, qid: q.qid, teacher: { name: t.name, subject: t.subject } };
        if (type !== 'delete') { const cq = L.cleanQuestion(q.question, t.subject); if (!cq) throw L.fail(400, 'That question is not complete.'); full.question = { ...cq, id: q.qid }; }
        if (type !== 'add') {
          const bank = await L.getJ(K.bank, { questions: [] }), cur = bank.questions.find(x => String(x.id) === String(q.qid));
          if (cur && cur.subject !== t.subject) throw L.fail(403, 'That question belongs to another subject.');
          full.before = cur || (q.before && q.before.subject === t.subject ? L.cleanQuestion(q.before, t.subject) : null);
        }
        all.push(full); await L.setJ(K.req, all.slice(-1000)); return L.send(res, 200, { request: full });
      }
      if (b === 'withdraw' && method === 'POST') {
        const all = (await L.getJ(K.req, [])).map(r => r.id === body.id && own(r, t) && r.status === 'pending' ? { ...r, status: 'withdrawn', decidedAt: Date.now() } : r);
        await L.setJ(K.req, all); return L.send(res, 200, { ok: true });
      }
      if (b === 'clear-done' && method === 'POST') {
        const ids = new Set(Array.isArray(body.ids) ? body.ids : []);
        await L.setJ(K.req, (await L.getJ(K.req, [])).filter(r => !(ids.has(r.id) && own(r, t) && r.status !== 'pending'))); return L.send(res, 200, { ok: true });
      }
      throw L.fail(404, 'Not found.');
    }
    throw L.fail(404, 'Not found.');
  } catch (e) {
    const status = e.status || 500;
    if (status === 500) console.error(e);
    L.send(res, status, { error: status === 500 ? 'Server error. Please try again.' : e.message, ...(e.extra || {}) });
  }
};
