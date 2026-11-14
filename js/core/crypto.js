/* Salted PBKDF2 hash check (same format make-hash.js writes: "salt:hash"). */
export async function check(pw, stored) {
  try {
    const [sh, hh] = String(stored || '').split(':');
    if (!sh || !hh || !crypto.subtle) return false;
    const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(String(pw).trim()), 'PBKDF2', false, ['deriveBits']);
    const bits = new Uint8Array(await crypto.subtle.deriveBits({ name: 'PBKDF2', salt: Uint8Array.from(sh.match(/../g).map(x => parseInt(x, 16))), iterations: 150000, hash: 'SHA-256' }, key, 256));
    const got = [...bits].map(x => x.toString(16).padStart(2, '0')).join('');
    let d = got.length ^ hh.length;
    for (let i = 0; i < got.length; i++) d |= got.charCodeAt(i) ^ hh.charCodeAt(i);
    return d === 0;
  } catch { return false; }
}
