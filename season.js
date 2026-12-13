// Urfyndverket, seasonal touches. The season is picked from the visitor's date, nothing to switch by hand.
// scen.js calls ledge() and peeker() while it draws; the falling snow and fireworks have their own canvas.
// Preview any season with ?season=christmas, newyear, easter, midsummer, halloween or none.
(() => {
  'use strict';
  const TAU = Math.PI * 2;
  const DAY = 864e5;

  function easterSunday(y) {
    const a = y % 19, b = Math.floor(y / 100), c = y % 100;
    const h = (19 * a + b - Math.floor(b / 4) - Math.floor((b - Math.floor((b + 8) / 25) + 1) / 3) + 15) % 30;
    const l = (32 + 2 * (b % 4) + 2 * Math.floor(c / 4) - h - c % 4) % 7;
    const m = Math.floor((a + 11 * h + 22 * l) / 451);
    const n = h + l - 7 * m + 114;
    return new Date(y, Math.floor(n / 31) - 1, n % 31 + 1);
  }

  function seasonFor(date) {
    const y = date.getFullYear(), m = date.getMonth() + 1, d = date.getDate();
    const today = new Date(y, m - 1, d);
    const daysFrom = other => Math.round((today - other) / DAY);
    if (m === 12) return d <= 25 ? 'christmas' : 'newyear';
    if (m === 1 && d === 1) return 'newyear';
    const easter = daysFrom(easterSunday(y));
    if (easter >= -9 && easter <= 1) return 'easter';
    // Midsummer Eve is the Friday that falls on 19–25 June.
    const eve = new Date(y, 5, 19 + (5 - new Date(y, 5, 19).getDay() + 7) % 7);
    if (daysFrom(eve) >= -7 && daysFrom(eve) <= 2) return 'midsummer';
    if ((m === 10 && d >= 24) || (m === 11 && d === 1)) return 'halloween';
    return 'none';
  }

  const NAMES = ['christmas', 'newyear', 'easter', 'midsummer', 'halloween', 'none'];
  const asked = new URLSearchParams(location.search).get('season');
  const name = NAMES.includes(asked) ? asked : seasonFor(new Date());
  if (name === 'none') return;
  document.documentElement.dataset.season = name;

  const rand = seed => () => {
    seed = seed + 0x6D2B79F5 | 0;
    let t = Math.imul(seed ^ seed >>> 15, 1 | seed);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };

  function oval(g, x, y, rx, ry, fill, turn) {
    g.beginPath();
    g.ellipse(x, y, rx, ry, turn || 0, 0, TAU);
    g.fillStyle = fill;
    g.fill();
  }

  // ---------- things lying on the ledge ----------
  function spruce(g, rnd, x, y, angle, len) {
    const dx = Math.cos(angle), dy = Math.sin(angle);
    g.lineCap = 'round';
    g.strokeStyle = '#5b3a20';
    g.lineWidth = 3;
    g.beginPath();
    g.moveTo(x, y);
    g.lineTo(x + dx * len, y + dy * len);
    g.stroke();
    g.lineWidth = 1.8;
    for (let t = 0; t < len; t += 2.2) {
      const px = x + dx * t, py = y + dy * t, n = len * 0.28 * (1 - t / len * 0.6);
      for (const side of [-1, 1]) {
        const a = angle + side * (0.75 + rnd() * 0.35), k = n * (0.75 + rnd() * 0.5);
        g.strokeStyle = ['#3d7444', '#57995a', '#76b873'][Math.floor(rnd() * 3)];
        g.beginPath();
        g.moveTo(px, py);
        g.lineTo(px + Math.cos(a) * k, py + Math.sin(a) * k * 0.75);
        g.stroke();
      }
    }
  }

  function berries(g, x, y, r) {
    for (const [dx, dy] of [[0, 0], [1.7, 0.3], [0.8, -1.4]]) {
      oval(g, x + dx * r, y + dy * r, r, r, '#b3261e');
      oval(g, x + dx * r - r * 0.3, y + dy * r - r * 0.35, r * 0.28, r * 0.28, '#ffd9cf');
    }
  }

  function flower(g, x, y, r, petal, heart) {
    for (let i = 0; i < 7; i++) {
      const a = i * TAU / 7;
      oval(g, x + Math.cos(a) * r * 0.65, y + Math.sin(a) * r * 0.45, r * 0.55, r * 0.26, petal, a);
    }
    oval(g, x, y, r * 0.32, r * 0.26, heart);
  }

  function egg(g, x, y, r, colour, stripe) {
    oval(g, x, y - r * 1.2, r, r * 1.3, colour);
    g.strokeStyle = stripe;
    g.lineWidth = r * 0.22;
    g.beginPath();
    g.moveTo(x - r * 0.95, y - r * 1.25);
    for (let i = 1; i <= 6; i++) g.lineTo(x - r * 0.95 + i * r * 0.317, y - r * (i % 2 ? 1.55 : 1.1));
    g.stroke();
  }

  function pumpkin(g, x, y, r) {
    for (const [dx, rx] of [[-0.55, 0.55], [0.55, 0.55], [0, 0.65]]) {
      oval(g, x + dx * r, y - r * 0.72, rx * r, r * 0.72, dx ? '#b8590f' : '#d9731c');
    }
    g.strokeStyle = '#4c6b2a';
    g.lineWidth = r * 0.2;
    g.beginPath();
    g.moveTo(x, y - r * 1.4);
    g.quadraticCurveTo(x, y - r * 1.75, x + r * 0.3, y - r * 1.8);
    g.stroke();
  }

  function cluster(g, rnd, x, y, size, side) {
    if (name === 'christmas') {
      spruce(g, rnd, x, y - 5, side > 0 ? -0.14 : Math.PI + 0.14, size * 4.2);
      spruce(g, rnd, x, y - 6, side > 0 ? -0.62 : Math.PI + 0.62, size * 3);
      spruce(g, rnd, x, y - 4, -Math.PI / 2 + side * 0.25, size * 2);
      spruce(g, rnd, x, y - 4, side > 0 ? Math.PI - 0.12 : 0.12, size * 2);
      berries(g, x - size * 0.2, y - 12, Math.max(4, size * 0.15));
    } else if (name === 'midsummer') {
      for (let i = 0; i < 34; i++) {
        oval(g, x + (rnd() - 0.5) * size * 4.6, y - rnd() * size * 0.55, size * 0.24, size * 0.1,
          ['#3f7a36', '#5d9a44', '#2f5f2e'][i % 3], (rnd() - 0.5) * 2.4);
      }
      for (let i = 0; i < 9; i++) {
        const [petal, heart] = [['#f4efe2', '#e6b325'], ['#5b7fd6', '#2c3f7a'], ['#d9587a', '#8f2f4c'], ['#f0c93a', '#b98512']][i % 4];
        flower(g, x + (rnd() - 0.5) * size * 4.2, y - size * 0.2 - rnd() * size * 0.5, size * (0.2 + rnd() * 0.09), petal, heart);
      }
    } else if (name === 'easter') {
      // birch twigs with a few dyed feathers, and painted eggs in front
      size *= 1.35;
      for (let i = 0; i < 5; i++) {
        const a = -Math.PI / 2 + side * (0.15 + i * 0.22), len = size * (2.2 + rnd() * 1.2);
        const ex = x + Math.cos(a) * len, ey = y + Math.sin(a) * len;
        g.strokeStyle = '#8a6a4a';
        g.lineWidth = 1.6;
        g.beginPath();
        g.moveTo(x, y);
        g.quadraticCurveTo(x + side * size * 0.3, y - len * 0.6, ex, ey);
        g.stroke();
        oval(g, ex, ey, size * 0.3, size * 0.09, ['#e8c93d', '#c0468a', '#6fa83c', '#7a5fc0', '#e07a2e'][i], a);
      }
      egg(g, x - side * size * 0.5, y, size * 0.22, '#e9dcbc', '#b3261e');
      egg(g, x + side * size * 0.2, y, size * 0.26, '#6f93c9', '#f4efe2');
      egg(g, x + side * size * 0.95, y, size * 0.2, '#d9a431', '#5a2d6e');
    } else if (name === 'halloween') {
      pumpkin(g, x, y, size * 0.6);
      pumpkin(g, x + side * size * 0.95, y, size * 0.36);
    }
  }

  let layer = null, key = '';
  function ledge(ctx, s) {
    if (name === 'newyear') return;
    const size = s.candles[0].size, rise = Math.ceil(size * 4), dpr = ctx.getTransform().a || 1;
    const next = [s.W, s.H, dpr].join();
    if (next !== key) {
      key = next;
      layer = document.createElement('canvas');
      layer.width = Math.round(s.W * dpr);
      layer.height = Math.round((rise + 12) * dpr);
      const g = layer.getContext('2d'), rnd = rand(1224);
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
      s.candles.forEach((c, i) => {
        const side = i ? 1 : -1;
        cluster(g, rnd, c.x + side * size * 1.6, rise, size, side);
      });
    }
    ctx.drawImage(layer, 0, s.ledgeY - rise, s.W, rise + 12);
  }

  // ---------- someone peeking out from behind a gear ----------
  function tomte(g, u) {
    g.fillStyle = '#ece6da';                       // beard
    g.beginPath();
    g.moveTo(-u * 0.95, -u * 0.95);
    g.quadraticCurveTo(-u * 1.15, u * 0.3, 0, u * 1.2);
    g.quadraticCurveTo(u * 1.15, u * 0.3, u * 0.95, -u * 0.95);
    g.closePath();
    g.fill();
    g.fillStyle = '#c42f26';                       // hat, pulled down over the eyes
    g.beginPath();
    g.moveTo(-u, -u * 0.95);
    g.quadraticCurveTo(-u * 0.5, -u * 2.7, u * 0.55, -u * 2.8);
    g.quadraticCurveTo(u * 1.35, -u * 2.75, u * 1.45, -u * 1.9);
    g.quadraticCurveTo(u * 0.95, -u * 2.35, u * 0.55, -u * 2.05);
    g.lineTo(u, -u * 0.95);
    g.quadraticCurveTo(0, -u * 1.35, -u, -u * 0.95);
    g.fill();
    oval(g, u * 1.45, -u * 1.8, u * 0.22, u * 0.22, '#f4efe4');
    oval(g, -u * 0.36, -u * 0.86, u * 0.09, u * 0.11, '#1b120c');
    oval(g, u * 0.36, -u * 0.86, u * 0.09, u * 0.11, '#1b120c');
    oval(g, 0, -u * 0.62, u * 0.3, u * 0.27, '#e0957a');
    oval(g, -u * 0.28, -u * 0.34, u * 0.42, u * 0.17, '#fbf7ee', 0.3);
    oval(g, u * 0.28, -u * 0.34, u * 0.42, u * 0.17, '#fbf7ee', -0.3);
  }

  function chick(g, u) {
    oval(g, 0, u * 0.1, u * 0.95, u, '#e9bf36');
    oval(g, 0, -u * 0.95, u * 0.72, u * 0.68, '#f4d04a');
    oval(g, -u * 0.26, -u * 1.05, u * 0.1, u * 0.12, '#1b120c');
    oval(g, u * 0.26, -u * 1.05, u * 0.1, u * 0.12, '#1b120c');
    g.fillStyle = '#d97a1e';
    g.beginPath();
    g.moveTo(-u * 0.2, -u * 0.85);
    g.lineTo(u * 0.2, -u * 0.85);
    g.lineTo(0, -u * 0.55);
    g.fill();
  }

  // The hiding place: a fairly large gear in the lit part, clear of the text column and the pendulum.
  let hide = null, hideFor = null;
  function findHide(s) {
    const bobX = s.P.px, bobY = s.P.py + s.P.L, u = peekSize(s.H), left = Math.max(s.columnEdge + s.W * 0.03, 40);
    const fits = s.gears.map(g => ({ g, y: g.y - g.ro - u * 1.2 }))       // y is where the face ends up
      .filter(({ g, y }) => g.n >= 12 && g.x > left && g.x < s.W - 45 && y > s.H * 0.3 && y < s.H * 0.9)
      .map(f => ({ ...f, clear: Math.hypot(f.g.x - bobX, f.y - bobY) - s.P.R - u * 1.6 }));
    // Clear of the pendulum first, then as low as possible: that is where the candle light is.
    const free = fits.filter(f => f.clear > 0).sort((a, b) => b.y - a.y);
    const best = free[0] || fits.sort((a, b) => b.clear - a.clear)[0];
    return best ? best.g : null;
  }
  const peekSize = H => Math.max(15, Math.min(28, H * 0.03));

  function peeker(ctx, s) {
    if (name !== 'christmas' && name !== 'easter') return;
    if (hideFor !== s.gears) { hideFor = s.gears; hide = findHide(s); }
    if (!hide) return;
    const u = peekSize(s.H);
    const top = hide.y - hide.ro;
    // Peeks up, stays a while, ducks for a moment, comes back.
    const phase = s.running ? (s.clock % 14) / 14 : 0;
    const duck = phase > 0.72 ? Math.sin((phase - 0.72) / 0.28 * Math.PI) : 0;
    const x = hide.x, y = top + u * 0.15 + Math.min(1, duck * 1.6) * u * 3;
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, s.W, s.H);
    ctx.arc(hide.x, hide.y, hide.ro - hide.m * 0.6, 0, TAU);
    ctx.clip('evenodd');
    ctx.translate(x, y);
    ctx.rotate(-0.08);
    ctx.globalAlpha = 0.92;
    (name === 'christmas' ? tomte : chick)(ctx, u);
    ctx.restore();
    if (duck < 0.15) {                              // two mittens, or feet, holding on to the rim
      const colour = name === 'christmas' ? '#a3271f' : '#d97a1e';
      oval(ctx, x - u * 1.15, top + hide.m * 0.7, u * 0.3, u * 0.22, colour, -0.3);
      oval(ctx, x + u * 1.15, top + hide.m * 0.7, u * 0.3, u * 0.22, colour, 0.3);
    }
  }

  window.season = { name, ledge, peeker };

  // ---------- what falls through the air ----------
  if (name === 'easter') return;
  const sky = document.createElement('canvas');
  sky.setAttribute('aria-hidden', 'true');
  sky.style.cssText = 'position:fixed;left:0;top:0;width:100%;height:100%;z-index:2;pointer-events:none';
  document.body.appendChild(sky);
  const g = sky.getContext('2d');
  const still = matchMedia('(prefers-reduced-motion: reduce)');
  const button = document.getElementById('paus');
  let W = 0, H = 0, bits = [], sparks = [], wait = 1, last = 0, raf = 0;

  const COUNT = { christmas: 1, newyear: 0, midsummer: 0.28, halloween: 0.16 }[name];
  const fresh = anywhere => ({
    x: Math.random() * W,
    y: anywhere ? Math.random() * H : -12,
    r: name === 'christmas' ? 0.8 + Math.random() * 1.9 : 2.6 + Math.random() * 2.4,
    v: 14 + Math.random() * 26,
    p: Math.random() * TAU,
    c: name === 'midsummer' ? ['#f4efe2', '#e99bb0', '#f0c93a'][Math.floor(Math.random() * 3)]
      : name === 'halloween' ? ['#b8590f', '#8f4a12', '#a8771c'][Math.floor(Math.random() * 3)]
        : '#f5f1ea',
  });

  function size() {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    W = innerWidth; H = innerHeight;
    sky.width = Math.round(W * dpr);
    sky.height = Math.round(H * dpr);
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    bits = Array.from({ length: Math.round(Math.min(110, W * H / 13000) * COUNT) }, () => fresh(true));
  }

  function burst() {
    const x = W * (0.52 + Math.random() * 0.42), y = H * (0.14 + Math.random() * 0.26);
    const colour = ['255,214,130', '255,170,120', '220,230,255'][Math.floor(Math.random() * 3)];
    const power = 55 + Math.random() * 40;
    for (let i = 0; i < 34; i++) {
      const a = i / 34 * TAU, k = power * (0.75 + Math.random() * 0.35);
      sparks.push({ x, y, vx: Math.cos(a) * k, vy: Math.sin(a) * k, life: 1, colour });
    }
  }

  function step(t) {
    const dt = Math.min(0.05, (t - last) / 1000 || 0);
    last = t;
    g.clearRect(0, 0, W, H);
    for (const b of bits) {
      b.p += dt;
      b.y += b.v * dt;
      b.x += Math.sin(b.p * 0.9) * 12 * dt;
      if (b.y > H + 12) Object.assign(b, fresh(false));
      g.globalAlpha = name === 'christmas' ? 0.25 + b.r * 0.22 : 0.6;
      if (name === 'christmas') oval(g, b.x, b.y, b.r, b.r, b.c);
      else oval(g, b.x, b.y, b.r, b.r * 0.5, b.c, b.p * 1.3);
    }
    g.globalAlpha = 1;
    if (name === 'newyear') {
      wait -= dt;
      if (wait <= 0) { burst(); wait = 2.2 + Math.random() * 3; }
      sparks = sparks.filter(s => (s.life -= dt * 0.6) > 0);
      g.lineWidth = 1.6;
      for (const s of sparks) {
        s.vx *= 1 - dt * 1.4;
        s.vy = s.vy * (1 - dt * 1.4) + 22 * dt;
        s.x += s.vx * dt;
        s.y += s.vy * dt;
        g.strokeStyle = `rgba(${s.colour},${s.life * 0.8})`;
        g.beginPath();
        g.moveTo(s.x, s.y);
        g.lineTo(s.x - s.vx * 0.09, s.y - s.vy * 0.09);
        g.stroke();
      }
    }
    raf = requestAnimationFrame(step);
  }

  // The pause button and the reduced-motion setting stop this too.
  function update() {
    const move = !still.matches && !(button && button.getAttribute('aria-pressed') === 'true');
    if (move && !raf) { last = performance.now(); raf = requestAnimationFrame(step); }
    if (!move) {
      cancelAnimationFrame(raf);
      raf = 0;
      g.clearRect(0, 0, W, H);
    }
  }

  size();
  addEventListener('resize', size);
  still.addEventListener('change', update);
  if (button) new MutationObserver(update).observe(button, { attributes: true, attributeFilter: ['aria-pressed'] });
  update();
})();
