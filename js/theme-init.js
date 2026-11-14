/* Runs before first paint (loaded synchronously in <head>) so the saved theme never flashes. */
(function () {
  try {
    var t = localStorage.getItem('sa_theme');
    if (t !== 'dark' && t !== 'light') t = matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
    document.documentElement.setAttribute('data-theme', t);
  } catch (e) { document.documentElement.setAttribute('data-theme', 'light'); }
})();
