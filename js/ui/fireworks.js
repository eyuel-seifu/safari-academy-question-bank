export function fireworks() {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const c = document.createElement('canvas'); c.setAttribute('aria-hidden', 'true');
  c.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;pointer-events:none;z-index:90';
  document.body.appendChild(c);
  const d = devicePixelRatio || 1, W = c.width = innerWidth * d, H = c.height = innerHeight * d, x = c.getContext('2d');
  const cols = ['#fcd34d', '#f59e0b', '#34d399', '#10b981', '#fb7185', '#60a5fa'];
  let P = [], t0 = 0, last = 0, next = 0;
  const burst = () => { const cx = (.15 + Math.random() * .7) * W, cy = (.12 + Math.random() * .38) * H, col = cols[Math.random() * cols.length | 0]; for (let i = 0; i < 70; i++) { const a = Math.PI * 2 * i / 70, v = (2 + Math.random() * 4.5) * d; P.push({ x: cx, y: cy, vx: Math.cos(a) * v, vy: Math.sin(a) * v, l: 1, c: Math.random() < .25 ? '#ffffff' : col }); } };
  const f = now => {
    t0 = t0 || now; const dt = Math.min(2, (now - (last || now)) / 16.7 || 1); last = now;
    x.globalCompositeOperation = 'destination-out'; x.fillStyle = 'rgba(0,0,0,.18)'; x.fillRect(0, 0, W, H); x.globalCompositeOperation = 'lighter';
    if (now - t0 < 7000 && now > next) { burst(); if (Math.random() < .5) burst(); next = now + 350 + Math.random() * 300; }
    P = P.filter(p => p.l > 0);
    for (const p of P) { p.vx *= .985; p.vy = p.vy * .985 + .05 * d * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.l -= .012 * dt; x.globalAlpha = Math.max(p.l, 0); x.fillStyle = p.c; x.beginPath(); x.arc(p.x, p.y, 2 * d, 0, 7); x.fill(); }
    x.globalAlpha = 1;
    if (now - t0 < 7000 || P.length) requestAnimationFrame(f); else c.remove();
  };
  requestAnimationFrame(f);
}
