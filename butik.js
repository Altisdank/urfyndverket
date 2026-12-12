// Urfyndverket, butiken.
// Läser lagret från lager.json, visar varorna, filtrerar dem och skickar verkstadslappen.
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

  // Verkstadslappen skickas med Web3Forms, direkt från webbläsaren. Nyckeln står i det dolda fältet
  // access_key i index.html. Besökaren får bara veta att lappen är skickad när tjänsten har svarat ja.
  const form = $('sell'), note = $('besked'), send = form.querySelector('button[type=submit]');
  const key = form.elements.access_key.value.trim();
  let sending = false;
  const say = (text, failed) => { note.textContent = text; note.classList.toggle('fel', !!failed); };

  // Utan nyckel går lappen inte att skicka. Då visas den som stängd i stället för att låtsas ta emot något.
  if (!key) { form.classList.add('stangd'); say('Verkstadslappen öppnar snart.'); }

  form.addEventListener('submit', e => {
    e.preventDefault();
    if (!key || sending) return;
    if (!form.checkValidity()) { form.reportValidity(); return; }
    const data = Object.fromEntries(new FormData(form));
    data.subject = 'Ny verkstadslapp: ' + String(data.Sak).trim().slice(0, 60);
    sending = true;
    send.setAttribute('aria-disabled', 'true');
    send.textContent = 'Skickar…';
    say('');
    const stop = new AbortController();
    const timer = setTimeout(() => stop.abort(), 20000);
    fetch(form.action, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify(data),
      signal: stop.signal
    })
      .then(r => r.json().then(j => r.ok && !!j && j.success === true))
      .catch(() => false)
      .then(sent => {
        clearTimeout(timer);
        sending = false;
        send.removeAttribute('aria-disabled');
        send.textContent = 'Skicka lappen';
        if (sent) {
          form.reset();
          say('Lappen är skickad. Vi svarar på mejlen, och då kan du skicka bilder.');
        } else {
          say('Lappen kunde inte skickas. Försök igen om en stund.', true);
        }
      });
  });
})();
