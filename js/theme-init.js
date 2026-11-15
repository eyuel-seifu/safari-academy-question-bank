/* Runs before first paint (loaded synchronously in <head>) so saved theme + customization never flash. */
(function () {
  var d = document.documentElement;
  try {
    var t = localStorage.getItem('sa_theme');
    if (t !== 'dark' && t !== 'light') t = matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
    d.setAttribute('data-theme', t);
  } catch (e) { d.setAttribute('data-theme', 'light'); }
  try {
    var p = JSON.parse(localStorage.getItem('sa_prefs') || '{}');
    if (p.color && p.color !== 'green') d.setAttribute('data-color', p.color);
    if (p.fontScale && p.fontScale !== 'm') d.setAttribute('data-fs', p.fontScale);
    if (p.font && p.font !== 'default') d.setAttribute('data-font', p.font);
    if (p.density === 'compact') d.setAttribute('data-density', 'compact');
    if (p.reduceMotion) d.setAttribute('data-motion', 'reduce');
    if (p.examText && p.examText !== 'normal') d.setAttribute('data-examtext', p.examText);
    var hl = { yellow: '#fde68a', green: '#bbf7d0', pink: '#fbcfe8', blue: '#bfdbfe' }[p.highlight];
    if (hl) d.style.setProperty('--hl', hl);
  } catch (e) { /* ignore */ }
})();
