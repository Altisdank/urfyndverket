// Urfyndverket, butiken.
// Läser lagret från lager.json, visar varorna, filtrerar dem och tar emot verkstadslappen.
(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  const list = $('varor'), empty = $('tomt'), emptyText = $('tomtext');
  const filters = [...document.querySelectorAll('.filter button')];
  let items = [], filter = 'alla', failed = false;

  const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const price = n => Number(n).toLocaleString('sv-SE');
  // Bara bilder i mappen bilder/ visas, så att lagerfilen inte kan peka ut något annat.
  const safeImage = v => /^bilder\/[\w.-]+$/.test(String(v || ''));

  function render() {
    const shown = items.filter(i => filter === 'alla' || i.kategori === filter);
    list.innerHTML = shown.map(i => `<li class="vara">${safeImage(i.bild) ? `<img src="${esc(i.bild)}" alt="" loading="lazy">` : ''}<div class="vkropp"><h3>${esc(i.namn)}</h3><p>${esc(i.beskrivning)}</p><div class="vmeta"><span>${esc(i.typ)}</span><span>Skick ${+i.skick || 0}/5</span></div><div class="vpris">${esc(price(i.pris))} kr</div></div></li>`).join('');
    // En bild som saknas i mappen tas bort, så att kortet inte visar en trasig ruta.
    list.querySelectorAll('img').forEach(img => img.addEventListener('error', () => img.remove(), { once: true }));
    empty.hidden = shown.length > 0;
    emptyText.textContent = failed ? 'Lagret kunde inte läsas in. Ladda om sidan.' : items.length ? 'Inget i den här kategorin just nu.' : 'Lagret fylls på snart.';
  }

  function setFilter(value) {
    filter = value;
    filters.forEach(b => b.setAttribute('aria-pressed', String(b.dataset.f === value)));
    render();
  }

  filters.forEach(b => b.addEventListener('click', () => setFilter(b.dataset.f)));
  // Menyns Klockor och Teknik hoppar till lagret med rätt filter valt.
  document.querySelectorAll('a[data-f]').forEach(a => a.addEventListener('click', () => setFilter(a.dataset.f)));

  fetch('lager.json', { cache: 'no-store' })
    .then(r => { if (!r.ok) throw new Error('lager'); return r.json(); })
    .then(d => { items = Array.isArray(d) ? d : []; render(); })
    .catch(() => { failed = true; render(); });

  const form = $('sell');
  form.addEventListener('submit', e => {
    e.preventDefault();
    if (!form.checkValidity()) { form.reportValidity(); return; }
    form.classList.add('skickad');
  });
})();
