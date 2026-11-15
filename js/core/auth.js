import { MONTH_CODES } from '../config.js';
import { get, put, del, sget, sput, sdel } from './storage.js';
import { month } from './util.js';
import { STREAMS } from '../config.js';

/* ---- students ---- */
export const studentSession = () => { const s = get('sa_sess'); return s && s.code && s.code === MONTH_CODES[month()] ? s : null; };
export const startStudent = name => put('sa_sess', { name: name.slice(0, 60), code: MONTH_CODES[month()] });
export const signOutStudent = () => { del('sa_sess'); del('sa_stream'); };
export const getStream = () => { const x = get('sa_stream'); return STREAMS[x] ? x : null; };
export const setStream = k => put('sa_stream', k);

/** Public pages: a signed-in student goes straight to Me and cannot come back until they sign out. */
export function redirectIfStudent() {
  const go = () => { if (studentSession()) location.replace('/me.html'); };
  go(); addEventListener('pageshow', go);
}
/** The Me page: no session means back to sign-in. */
export function requireStudent() {
  const go = () => { if (!studentSession()) location.replace('/signin.html'); };
  go(); addEventListener('pageshow', go);
}

/* ---- staff: 'owner' (Administrator page) or 'teacher' ---- */
export const staff = {
  role: () => sget('sa_role'),
  setRole: r => sput('sa_role', r),
  teacher: () => sget('sa_teacher'),
  setTeacher: t => sput('sa_teacher', t),
  signOut() { sdel('sa_role'); sdel('sa_teacher'); sdel('sa_token'); }
};
