/* Loads HTML partials (header, footer, ...) into <div data-include="/partials/x.html"> placeholders. */
export async function includePartials(root = document) {
  const slots = [...root.querySelectorAll('[data-include]')];
  await Promise.all(slots.map(async el => {
    try {
      const r = await fetch(el.dataset.include, { cache: 'no-cache' });
      if (!r.ok) throw new Error(r.status);
      el.outerHTML = await r.text();
    } catch { el.remove(); }
  }));
}
