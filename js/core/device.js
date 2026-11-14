/* Device + IP details, recorded when a teacher signs in (the sign-in page tells them). */
export function deviceName() {
  const ua = navigator.userAgent || '';
  const br = /Edg\//.test(ua) ? 'Edge' : /OPR\//.test(ua) ? 'Opera' : /Firefox\//.test(ua) ? 'Firefox' : /Chrome\//.test(ua) ? 'Chrome' : /Safari\//.test(ua) ? 'Safari' : 'Browser';
  const os = /Windows/.test(ua) ? 'Windows' : /Android/.test(ua) ? 'Android' : /iPhone|iPad|iPod/.test(ua) ? 'iOS' : /Mac OS X/.test(ua) ? 'macOS' : /CrOS/.test(ua) ? 'ChromeOS' : /Linux/.test(ua) ? 'Linux' : 'Unknown OS';
  const kind = /Mobi|Android|iPhone/.test(ua) ? 'Phone' : /iPad|Tablet/.test(ua) ? 'Tablet' : 'Computer';
  return { label: `${kind} · ${os} · ${br}`, screen: `${screen.width}×${screen.height}`, lang: navigator.language || '', tz: Intl.DateTimeFormat().resolvedOptions().timeZone || '', ua: ua.slice(0, 220) };
}

export async function publicIp() {
  const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), 4000);
  try {
    const r = await fetch('https://api.ipify.org?format=json', { signal: ctl.signal, cache: 'no-store' });
    const j = await r.json();
    return /^[0-9a-fA-F:.]{3,45}$/.test(j.ip || '') ? j.ip : 'unavailable';
  } catch { return 'unavailable'; } finally { clearTimeout(t); }
}
