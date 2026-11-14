import { MAX_TRIES, BAN_HOURS } from '../config.js';
import { get, put } from './storage.js';

/* Wrong-password lockouts, per area ('stu' students, 'adm' staff). Stored in this browser. */
export const banLeft = r => Math.max(0, get('sa_ban_' + r, 0) - Date.now());
export function fail(r) {
  const n = get('sa_f_' + r, 0) + 1;
  put('sa_f_' + r, n);
  if (n >= MAX_TRIES) { put('sa_ban_' + r, Date.now() + BAN_HOURS * 36e5); put('sa_f_' + r, 0); return 0; }
  return MAX_TRIES - n;
}
export const reset = r => put('sa_f_' + r, 0);
export const clearBan = r => { put('sa_ban_' + r, 0); put('sa_f_' + r, 0); };
export const banMsg = r => `Too many wrong attempts. Access is blocked for about ${Math.ceil(banLeft(r) / 36e5)} more hour(s). Ask the school office for help.`;
