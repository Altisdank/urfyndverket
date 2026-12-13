// Urfyndverket, scenen bakom sidan.
// En stor mässingspendel svingar framför ett verk av kugghjul i ingrepp, upplyst av värmeljus.
// Scrollen driver pendeln och kugghjulen. Kugghjulen har dessutom en långsam egen gång.
(() => {
  'use strict';
  const canvas = document.getElementById('scen');
  if (!canvas || !canvas.getContext) return;
  const ctx = canvas.getContext('2d');
  const lightCanvas = document.createElement('canvas');
  const lctx = lightCanvas.getContext('2d');
  const TAU = Math.PI * 2;
  const RAD = Math.PI / 180;
  const LIGHT_SCALE = 6;          // ljuskartan ritas i en sjättedels upplösning
  const STREAKS = 48;             // antal strimmor i en borstad metallyta
  const hasConic = typeof ctx.createConicGradient === 'function';
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');

  let running = !reduced.matches;
  let W = 0, H = 0, dpr = 1, phone = false;
  let P = null;                   // pendelns mått på skärmen
  let ledgeY = 0, columnEdge = 0;
  let gears = [];
  let candles = [];
  let plate = null, grainFill = null, bobFace = null;
  let target = 0, cur = 0, vel = 0, idle = 0, lit = running ? 0 : 1, litFrom = 0, clock = 0, lastT = 0, raf = 0;
  let lite = false, pace = 16, counted = 0;   // på en långsam enhet ritas en enklare bild

  // Rörelsens tempo. Scrollen bestämmer åt vilket håll verket går och hur långt, men aldrig hur fort.
  // PACE är högsta farten, i grader per sekund för ett hjul med 24 kuggar, även vid ett snabbt svep.
  // PER_PIXEL är hur långt verket ska gå per scrollad pixel, BACKLOG hur mycket som får stå i kö
  // (resten av ett långt svep släpps), och SWING hur många grader av pendelns sving varje grad ger.
  const PACE = 38, PER_PIXEL = 0.15, BACKLOG = 100, SWING = 2.4;

  // ---------- hjälpmedel ----------
  const seeded = seed => () => {
    seed = seed + 0x6D2B79F5 | 0;
    let t = Math.imul(seed ^ seed >>> 15, 1 | seed);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
  const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
  const rgb = (c, a) => `rgba(${Math.round(c[0])},${Math.round(c[1])},${Math.round(c[2])},${a === undefined ? 1 : a})`;

  // Varje metall har en skuggton, en mellanton och en glansdager.
  const BRASS = { d: [66, 42, 12], m: [164, 122, 48], l: [248, 216, 140] };
  const GOLD = { d: [86, 58, 14], m: [198, 152, 56], l: [255, 234, 164] };
  const BRONZE = { d: [54, 33, 15], m: [134, 88, 44], l: [224, 170, 106] };
  const COPPER = { d: [70, 32, 17], m: [158, 86, 50], l: [242, 180, 134] };
  const STEEL = { d: [40, 43, 47], m: [118, 123, 128], l: [228, 231, 233] };
  const WHEELS = [BRASS, GOLD, BRASS, BRONZE, GOLD, BRASS, COPPER];
  const tone = (M, v) => v < 0.5 ? mix(M.d, M.m, Math.max(0, v) * 2) : mix(M.m, M.l, Math.min(1, (v - 0.5) * 2));
  const streaks = rnd => Float32Array.from({ length: STREAKS }, () => rnd() - 0.5);

  // En svarvad, borstad yta: två ljusa strimmor, en mot ljuset och en svagare rakt bort från det.
  // Strimmorna står still mot ljuset medan hjulet vrider sig, precis som på riktig metall.
  function brushed(x, y, phi, M, noise, gain) {
    if (!hasConic) {
      const r = 80, g = ctx.createLinearGradient(x - Math.cos(phi) * r, y - Math.sin(phi) * r, x + Math.cos(phi) * r, y + Math.sin(phi) * r);
      g.addColorStop(0, rgb(tone(M, 0.5 * gain)));
      g.addColorStop(0.5, rgb(tone(M, 0.34 * gain)));
      g.addColorStop(1, rgb(tone(M, 0.86 * gain)));
      return g;
    }
    const g = ctx.createConicGradient(phi, x, y);
    for (let i = 0; i <= STREAKS; i++) {
      const t = i / STREAKS;
      let v = Math.pow(0.5 + 0.5 * Math.cos(t * TAU * 2), 2.4);
      if (t > 0.25 && t < 0.75) v *= 0.7;
      v = (0.28 + v * 0.68) * gain + noise[i % STREAKS] * 0.11;
      g.addColorStop(t, rgb(tone(M, v)));
    }
    return g;
  }

  // Riktningen mot ljuset från en punkt, viktad efter hur nära varje värmeljus står.
  function lightAt(x, y) {
    let vx = 0, vy = 0;
    for (const c of candles) {
      const dx = c.x - x, dy = c.fy - y, d = Math.hypot(dx, dy) || 1, q = d / c.reach;
      const w = c.power / (1 + q * q * 5);
      vx += dx / d * w;
      vy += dy / d * w;
    }
    const len = Math.hypot(vx, vy) || 1;
    return { a: Math.atan2(vy, vx), nx: vx / len, ny: vy / len };
  }

  // ---------- kugghjul ----------
  // Kuggar med modul m: delningsradien är m * n / 2, så alla hjul med samma modul passar i varandra.
  function makeGear(n, m) {
    const r = m * n / 2, ro = r + m, ri = r - 1.25 * m, s = Math.PI / n;
    const pts = new Float32Array(n * 8);
    for (let i = 0; i < n; i++) {
      const a = i * TAU / n;
      const q = [ri, a - s * 0.5, ro, a - s * 0.28, ro, a + s * 0.28, ri, a + s * 0.5];
      for (let j = 0; j < 4; j++) {
        pts[i * 8 + j * 2] = q[j * 2] * Math.cos(q[j * 2 + 1]);
        pts[i * 8 + j * 2 + 1] = q[j * 2] * Math.sin(q[j * 2 + 1]);
      }
    }
    const g = { n, m, r, ro, ri, pts, x: 0, y: 0, d: 1, ph: 0 };
    g.hole = Math.max(m * 0.9, r * 0.1);
    g.hub = Math.max(m * 2.3, r * 0.2);
    g.rim = ri - m * 1.7;
    g.cut = n >= 22 && g.rim - g.hub > m * 3;
    g.k = n >= 44 ? 6 : n >= 30 ? 5 : 4;
    if (!g.cut) g.hole = Math.max(m * 0.9, r * 0.24);
    return g;
  }

  // Bygger ett sammanhängande verk: varje nytt hjul griper i ett hjul som redan finns.
  function buildGears() {
    const rnd = seeded(20261212);
    const m = Math.max(4.6, Math.min(8.5, Math.min(W, H) / 100));
    const teeth = [10, 12, 14, 16, 18, 22, 26, 32, 40, 48, 60];
    const list = [];
    const root = makeGear(phone ? 32 : 40, m);
    root.x = W * (phone ? 0.4 : 0.58);
    root.y = H * 0.44;
    list.push(root);
    const wanted = phone ? 16 : 34;
    for (let tries = 0; tries < 2600 && list.length < wanted; tries++) {
      const p = list[Math.floor(rnd() * list.length)];
      const n = teeth[Math.floor(Math.pow(rnd(), 1.25) * teeth.length)];
      if (p.n < 16 && n < 16) continue;
      const a = rnd() * TAU;
      const g = makeGear(n, m);
      g.x = p.x + (p.r + g.r) * Math.cos(a);
      g.y = p.y + (p.r + g.r) * Math.sin(a);
      if (g.x < -g.r * 0.4 || g.x > W + g.r * 0.4 || g.y < -g.r * 0.4 || g.y + g.ro > ledgeY - 4) continue;
      let free = true;
      for (const o of list) {
        if (o === p) continue;
        const dx = o.x - g.x, dy = o.y - g.y, min = o.ro + g.ro + m * 0.9;
        if (dx * dx + dy * dy < min * min) { free = false; break; }
      }
      if (!free) continue;
      g.d = -p.d;
      // Fasen väljs så att en kugge på det ena hjulet möter en lucka på det andra.
      g.ph = ((a - p.ph) * p.n + (a + Math.PI) * g.n - Math.PI) / g.n;
      list.push(g);
    }
    list.forEach((g, i) => {
      g.metal = g.n <= 14 ? STEEL : WHEELS[i % WHEELS.length];   // små drev är av stål, som i ett riktigt urverk
      g.noise = streaks(rnd);
      g.L = lightAt(g.x, g.y);
      g.fill = brushed(g.x, g.y, g.L.a, g.metal, g.noise, 1);
      g.boss = g.cut ? g.hub * 0.8 : Math.min(g.hole * 1.75, g.ri * 0.7);
      g.bossFill = brushed(g.x, g.y, g.L.a, g.metal, g.noise, 1.22);
      g.pr = g.hole * 0.86;
      const pin = ctx.createRadialGradient(g.x + g.L.nx * g.pr * 0.35, g.y + g.L.ny * g.pr * 0.35, g.pr * 0.05, g.x, g.y, g.pr);
      pin.addColorStop(0, rgb(STEEL.l));
      pin.addColorStop(0.45, rgb(STEEL.m));
      pin.addColorStop(1, rgb(STEEL.d));
      g.pin = pin;
    });
    gears = list;
  }

  function traceGear(g, th, ox, oy) {
    const c = Math.cos(th), s = Math.sin(th), p = g.pts, x = g.x + ox, y = g.y + oy;
    ctx.moveTo(x + p[0] * c - p[1] * s, y + p[0] * s + p[1] * c);
    for (let i = 2; i < p.length; i += 2) ctx.lineTo(x + p[i] * c - p[i + 1] * s, y + p[i] * s + p[i + 1] * c);
    ctx.closePath();
    if (g.cut) {
      const sw = g.m * 0.62, wr = Math.asin(Math.min(1, sw / g.rim)), wh = Math.asin(Math.min(1, sw / g.hub));
      for (let i = 0; i < g.k; i++) {
        const a0 = th + i * TAU / g.k, a1 = th + (i + 1) * TAU / g.k;
        ctx.moveTo(x + g.rim * Math.cos(a0 + wr), y + g.rim * Math.sin(a0 + wr));
        ctx.arc(x, y, g.rim, a0 + wr, a1 - wr);
        ctx.arc(x, y, g.hub, a1 - wh, a0 + wh, true);
        ctx.closePath();
      }
    }
    ctx.moveTo(x + g.hole, y);
    ctx.arc(x, y, g.hole, 0, TAU);
  }

  function drawGears(base) {
    const turn = base * RAD * 24;   // ett hjul med 24 kuggar vrider sig lika många grader som takten
    for (const g of gears) {
      const th = g.d * turn / g.n + g.ph, L = g.L, x = g.x, y = g.y;
      // skuggan på plattan faller bort från ljuset
      const off = g.m * 0.8;
      ctx.fillStyle = 'rgba(0,0,0,.3)';
      ctx.beginPath();
      traceGear(g, th, -L.nx * off * 0.6, -L.ny * off * 0.6);
      ctx.fill('evenodd');
      if (!lite) {
        ctx.beginPath();
        traceGear(g, th, -L.nx * off * 1.5, -L.ny * off * 1.5);
        ctx.fill('evenodd');
      }
      // kroppen i borstad metall
      ctx.beginPath();
      traceGear(g, th, 0, 0);
      ctx.fillStyle = g.fill;
      ctx.fill('evenodd');
      // fasade kanter: ljusa där kanten vetter mot ljuset, mörka på andra sidan
      if (!lite) {
        ctx.save();
        ctx.clip('evenodd');
        const b = Math.max(0.9, g.m * 0.24);
        ctx.lineWidth = b * 1.7;
        ctx.beginPath();
        traceGear(g, th, L.nx * b, L.ny * b);
        ctx.strokeStyle = rgb(g.metal.d, 0.8);
        ctx.stroke();
        ctx.beginPath();
        traceGear(g, th, -L.nx * b, -L.ny * b);
        ctx.strokeStyle = rgb(g.metal.l, 0.85);
        ctx.stroke();
        ctx.restore();
      } else {
        ctx.lineWidth = 1;
        ctx.strokeStyle = rgb(g.metal.l, 0.5);
        ctx.stroke();
      }
      // ett svarvat spår i kransen
      if (g.cut) {
        const rr = (g.rim + g.ri) * 0.5;
        ctx.lineWidth = 1;
        ctx.strokeStyle = rgb(g.metal.d, 0.6);
        ctx.beginPath();
        ctx.arc(x, y, rr, 0, TAU);
        ctx.stroke();
        ctx.strokeStyle = rgb(g.metal.l, 0.3);
        ctx.beginPath();
        ctx.arc(x + L.nx * 0.9, y + L.ny * 0.9, rr, 0, TAU);
        ctx.stroke();
      }
      // navet står upp en aning och har en egen kant
      ctx.beginPath();
      ctx.arc(x - L.nx * g.m * 0.3, y - L.ny * g.m * 0.3, g.boss * 1.04, 0, TAU);
      ctx.fillStyle = 'rgba(0,0,0,.35)';
      ctx.fill();
      ctx.beginPath();
      ctx.arc(x, y, g.boss, 0, TAU);
      ctx.fillStyle = g.bossFill;
      ctx.fill();
      ctx.lineWidth = Math.max(1, g.m * 0.2);
      ctx.strokeStyle = rgb(g.metal.d, 0.7);
      ctx.beginPath();
      ctx.arc(x, y, g.boss, L.a + Math.PI - 1.4, L.a + Math.PI + 1.4);
      ctx.stroke();
      ctx.strokeStyle = rgb(g.metal.l, 0.8);
      ctx.beginPath();
      ctx.arc(x, y, g.boss, L.a - 1.2, L.a + 1.2);
      ctx.stroke();
      // axeltappen av stål
      ctx.beginPath();
      ctx.arc(x, y, g.pr, 0, TAU);
      ctx.fillStyle = g.pin;
      ctx.fill();
      ctx.lineWidth = 1;
      ctx.strokeStyle = 'rgba(0,0,0,.6)';
      ctx.stroke();
    }
  }

  // ---------- plattan bakom verket ----------
  function buildPlate() {
    plate = document.createElement('canvas');
    plate.width = Math.max(2, Math.round(W));
    plate.height = Math.max(2, Math.round(H));
    const p = plate.getContext('2d'), rnd = seeded(4711);
    const base = p.createLinearGradient(0, 0, W, H);
    base.addColorStop(0, '#5c4b3b');
    base.addColorStop(0.5, '#695645');
    base.addColorStop(1, '#4c3d30');
    p.fillStyle = base;
    p.fillRect(0, 0, W, H);
    // borstning: många tunna, nästan vågräta streck
    const lines = Math.round(W * H / 380);
    for (let i = 0; i < lines; i++) {
      const x = rnd() * W - 60, y = rnd() * H, len = 40 + rnd() * 280;
      p.strokeStyle = rnd() < 0.5 ? `rgba(255,238,206,${0.02 + rnd() * 0.05})` : `rgba(20,12,6,${0.03 + rnd() * 0.08})`;
      p.lineWidth = 0.5 + rnd() * 0.8;
      p.beginPath();
      p.moveTo(x, y);
      p.lineTo(x + len, y + (rnd() - 0.5) * 1.4);
      p.stroke();
    }
    // spårskruvar som håller plattan
    for (let i = 0; i < (phone ? 4 : 8); i++) {
      const x = rnd() * W, y = rnd() * H * 0.9, r = 5 + rnd() * 4, a = rnd() * Math.PI;
      p.beginPath();
      p.arc(x, y, r * 1.4, 0, TAU);
      p.fillStyle = 'rgba(0,0,0,.4)';
      p.fill();
      const s = p.createRadialGradient(x - r * 0.25, y + r * 0.35, r * 0.1, x, y, r);
      s.addColorStop(0, '#dfe2e4');
      s.addColorStop(0.55, '#80858a');
      s.addColorStop(1, '#303337');
      p.beginPath();
      p.arc(x, y, r, 0, TAU);
      p.fillStyle = s;
      p.fill();
      p.strokeStyle = 'rgba(8,8,10,.85)';
      p.lineWidth = Math.max(1, r * 0.24);
      p.beginPath();
      p.moveTo(x - Math.cos(a) * r * 0.82, y - Math.sin(a) * r * 0.82);
      p.lineTo(x + Math.cos(a) * r * 0.82, y + Math.sin(a) * r * 0.82);
      p.stroke();
    }
  }

  // Ett fint korn över hela bilden tar bort det ritade, plana intrycket.
  function buildGrain() {
    const size = 192, c = document.createElement('canvas');
    c.width = c.height = size;
    const g = c.getContext('2d'), img = g.createImageData(size, size), rnd = seeded(99);
    for (let i = 0; i < img.data.length; i += 4) {
      const v = rnd();
      img.data[i] = img.data[i + 1] = img.data[i + 2] = v > 0.5 ? 255 : 0;
      img.data[i + 3] = Math.abs(v - 0.5) * 44;
    }
    g.putImageData(img, 0, 0);
    grainFill = ctx.createPattern(c, 'repeat');
  }

  // ---------- pendeln ----------
  // Svarvspåren och de graverade ringarna ritas en gång och läggs sedan ovanpå linsen i varje bildruta.
  function buildBob() {
    const R = P.R, half = R + 4, size = Math.ceil(half * 2 * dpr);
    bobFace = document.createElement('canvas');
    bobFace.width = bobFace.height = size;
    const b = bobFace.getContext('2d'), rnd = seeded(77);
    b.setTransform(dpr, 0, 0, dpr, size / 2, size / 2);
    for (let r = R * 0.2; r < R * 0.91; r += 0.7 + rnd() * 1.7) {
      b.beginPath();
      b.arc(0, 0, r, 0, TAU);
      b.lineWidth = 0.5 + rnd() * 0.9;
      b.strokeStyle = rnd() < 0.5 ? `rgba(255,238,186,${0.03 + rnd() * 0.1})` : `rgba(40,22,4,${0.04 + rnd() * 0.13})`;
      b.stroke();
    }
    for (const f of [0.3, 0.64, 0.68]) {
      b.lineWidth = Math.max(1, R * 0.008);
      b.strokeStyle = 'rgba(34,18,2,.55)';
      b.beginPath();
      b.arc(0, 0, R * f, 0, TAU);
      b.stroke();
      b.strokeStyle = 'rgba(255,240,196,.32)';
      b.beginPath();
      b.arc(0, 0, R * f + Math.max(1, R * 0.008), 0, TAU);
      b.stroke();
    }
    P.half = half;
    P.noise = streaks(rnd);
    const lens = ctx.createRadialGradient(0, 0, R * 0.05, 0, 0, R);
    lens.addColorStop(0, 'rgba(255,240,200,.2)');
    lens.addColorStop(0.45, 'rgba(255,240,200,0)');
    lens.addColorStop(0.8, 'rgba(30,14,0,.14)');
    lens.addColorStop(1, 'rgba(30,14,0,.52)');
    P.lens = lens;
    const w = P.w, rod = ctx.createLinearGradient(-w / 2, 0, w / 2, 0);
    rod.addColorStop(0, rgb(BRONZE.d));
    rod.addColorStop(0.2, rgb(BRASS.m));
    rod.addColorStop(0.4, rgb(BRASS.l));
    rod.addColorStop(0.56, rgb(BRASS.m));
    rod.addColorStop(0.86, rgb(BRASS.d));
    rod.addColorStop(1, rgb([30, 18, 6]));
    P.rodFill = rod;
    const nw = R * 0.15, nut = ctx.createLinearGradient(-nw, 0, nw, 0);
    nut.addColorStop(0, rgb(BRASS.d));
    nut.addColorStop(0.3, rgb(GOLD.l));
    nut.addColorStop(0.52, rgb(GOLD.m));
    nut.addColorStop(1, rgb([34, 20, 6]));
    P.nutFill = nut;
    P.nw = nw;
    const tw = w * 0.34, thread = ctx.createLinearGradient(-tw, 0, tw, 0);
    thread.addColorStop(0, rgb(STEEL.d));
    thread.addColorStop(0.35, rgb(STEEL.l));
    thread.addColorStop(0.6, rgb(STEEL.m));
    thread.addColorStop(1, rgb([22, 24, 26]));
    P.threadFill = thread;
    P.tw = tw;
  }

  // Den polerade kantringen blänker på sidan mot ljuset.
  function rimFill(phi) {
    if (!hasConic) return rgb(GOLD.m);
    const g = ctx.createConicGradient(phi, 0, 0);
    for (const [t, v] of [[0, 1], [0.07, 0.72], [0.2, 0.34], [0.38, 0.12], [0.5, 0.42], [0.62, 0.12], [0.8, 0.34], [0.93, 0.72], [1, 1]]) g.addColorStop(t, rgb(tone(GOLD, v)));
    return g;
  }

  function drawPendulum(theta) {
    const { px, py, L, R, w } = P;
    const bx = px + L * Math.sin(theta), by = py + L * Math.cos(theta);
    const li = lightAt(bx, by);
    P.theta = theta;
    P.li = li;
    // skuggan som pendeln kastar på verket bakom
    const sx = -li.nx * R * 0.2, sy = -li.ny * R * 0.2;
    ctx.strokeStyle = 'rgba(0,0,0,.36)';
    ctx.lineWidth = w * 1.3;
    ctx.beginPath();
    ctx.moveTo(px + sx, py + sy);
    ctx.lineTo(bx + sx, by + sy);
    ctx.stroke();
    const shade = ctx.createRadialGradient(bx + sx, by + sy, R * 0.6, bx + sx, by + sy, R * 1.2);
    shade.addColorStop(0, 'rgba(0,0,0,.62)');
    shade.addColorStop(0.72, 'rgba(0,0,0,.5)');
    shade.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = shade;
    ctx.beginPath();
    ctx.arc(bx + sx, by + sy, R * 1.2, 0, TAU);
    ctx.fill();

    ctx.save();
    ctx.translate(px, py);
    ctx.rotate(-theta);
    const phi = li.a + theta;       // ljusets riktning i pendelns eget koordinatsystem
    // stången
    ctx.fillStyle = P.rodFill;
    ctx.fillRect(-w / 2, 0, w, L);
    ctx.fillStyle = 'rgba(0,0,0,.5)';
    ctx.fillRect(-w / 2 - 0.5, 0, 1, L);
    ctx.fillRect(w / 2 - 0.5, 0, 1, L);
    // gängad tapp och räfflad ställmutter under linsen
    ctx.translate(0, L);
    ctx.fillStyle = P.threadFill;
    ctx.fillRect(-P.tw, R * 0.9, P.tw * 2, R * 0.44);
    ctx.fillStyle = 'rgba(0,0,0,.4)';
    for (let y = R * 1.0; y < R * 1.34; y += Math.max(2, R * 0.016)) ctx.fillRect(-P.tw, y, P.tw * 2, 1);
    const ny = R * 1.1, nh = R * 0.14, nw = P.nw;
    ctx.fillStyle = P.nutFill;
    ctx.fillRect(-nw, ny, nw * 2, nh);
    ctx.fillStyle = 'rgba(30,16,4,.45)';
    for (let x = -nw + 2; x < nw; x += Math.max(2.5, R * 0.022)) ctx.fillRect(x, ny + 1, 1, nh - 2);
    ctx.fillStyle = 'rgba(255,240,200,.5)';
    ctx.fillRect(-nw, ny, nw * 2, 1);
    ctx.fillStyle = 'rgba(0,0,0,.55)';
    ctx.fillRect(-nw, ny + nh - 1, nw * 2, 1);
    // linsen
    ctx.beginPath();
    ctx.arc(0, 0, R, 0, TAU);
    ctx.fillStyle = brushed(0, 0, phi, GOLD, P.noise, 1);
    ctx.fill();
    ctx.fillStyle = P.lens;
    ctx.fill();
    ctx.drawImage(bobFace, -P.half, -P.half, P.half * 2, P.half * 2);
    ctx.lineWidth = R * 0.075;
    ctx.strokeStyle = rimFill(phi);
    ctx.beginPath();
    ctx.arc(0, 0, R * 0.9625, 0, TAU);
    ctx.stroke();
    ctx.lineWidth = 1;
    ctx.strokeStyle = 'rgba(30,16,4,.75)';
    ctx.beginPath();
    ctx.arc(0, 0, R * 0.925, 0, TAU);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, 0, R, 0, TAU);
    ctx.stroke();
    // mittbrickan, kupad och polerad
    const br = R * 0.17, hx = Math.cos(phi) * br * 0.42, hy = Math.sin(phi) * br * 0.42;
    ctx.beginPath();
    ctx.arc(-hx * 0.3, -hy * 0.3, br * 1.09, 0, TAU);
    ctx.fillStyle = 'rgba(0,0,0,.42)';
    ctx.fill();
    const dome = ctx.createRadialGradient(hx, hy, br * 0.05, 0, 0, br);
    dome.addColorStop(0, rgb(GOLD.l));
    dome.addColorStop(0.5, rgb(GOLD.m));
    dome.addColorStop(1, rgb(BRASS.d));
    ctx.beginPath();
    ctx.arc(0, 0, br, 0, TAU);
    ctx.fillStyle = dome;
    ctx.fill();
    ctx.strokeStyle = 'rgba(30,16,4,.7)';
    ctx.stroke();
    // skruven i mitten
    const sr = R * 0.052;
    const screw = ctx.createRadialGradient(hx * 0.25, hy * 0.25, sr * 0.1, 0, 0, sr);
    screw.addColorStop(0, rgb(STEEL.l));
    screw.addColorStop(0.6, rgb(STEEL.m));
    screw.addColorStop(1, rgb(STEEL.d));
    ctx.beginPath();
    ctx.arc(0, 0, sr, 0, TAU);
    ctx.fillStyle = screw;
    ctx.fill();
    ctx.fillStyle = 'rgba(8,8,10,.85)';
    ctx.fillRect(-sr * 0.85, -sr * 0.14, sr * 1.7, sr * 0.28);
    ctx.restore();
  }

  // Blänk som läggs på efter ljuset, så att metallen glittrar när lågorna fladdrar.
  function drawGlints() {
    const { px, py, L, R, w, li, theta } = P;
    const f = running ? flicker(clock, 0.4) : 0.7;
    const a = lit * (0.72 + 0.28 * f);
    const phi = li.a + theta;
    ctx.save();
    ctx.translate(px, py);
    ctx.rotate(-theta);
    ctx.fillStyle = `rgba(255,226,170,${0.14 * a})`;
    ctx.fillRect(-w * 0.14, 0, w * 0.22, L - R);
    ctx.translate(0, L);
    if (hasConic) {
      const g = ctx.createConicGradient(phi, 0, 0);
      for (const [t, v] of [[0, 0.4], [0.035, 0.2], [0.09, 0], [0.41, 0], [0.465, 0.09], [0.5, 0.18], [0.535, 0.09], [0.59, 0], [0.91, 0], [0.965, 0.2], [1, 0.4]]) g.addColorStop(t, `rgba(255,224,160,${v * a})`);
      ctx.beginPath();
      ctx.arc(0, 0, R * 0.92, 0, TAU);
      ctx.fillStyle = g;
      ctx.fill();
    }
    ctx.lineCap = 'round';
    ctx.lineWidth = R * 0.026;
    ctx.strokeStyle = `rgba(255,236,196,${0.5 * a})`;
    ctx.beginPath();
    ctx.arc(0, 0, R * 0.965, phi - 0.42, phi + 0.42);
    ctx.stroke();
    ctx.lineCap = 'butt';
    const br = R * 0.17, hx = Math.cos(phi) * br * 0.42, hy = Math.sin(phi) * br * 0.42;
    const spot = ctx.createRadialGradient(hx, hy, 0, hx, hy, br * 0.6);
    spot.addColorStop(0, `rgba(255,246,220,${0.6 * a})`);
    spot.addColorStop(1, 'rgba(255,230,180,0)');
    ctx.fillStyle = spot;
    ctx.beginPath();
    ctx.arc(0, 0, br, 0, TAU);
    ctx.fill();
    ctx.restore();
  }

  // ---------- värmeljus ----------
  const flicker = (t, p) => 0.5 + 0.5 * (Math.sin(t * 7.1 + p) + 0.6 * Math.sin(t * 13.7 + p * 1.3) + 0.3 * Math.sin(t * 23.3 + p * 2.1)) / 1.9;

  function drawLedge() {
    const g = ctx.createLinearGradient(0, ledgeY, 0, H);
    g.addColorStop(0, '#5a4735');
    g.addColorStop(0.2, '#33271d');
    g.addColorStop(1, '#17110c');
    ctx.fillStyle = g;
    ctx.fillRect(0, ledgeY, W, H - ledgeY);
    ctx.fillStyle = 'rgba(255,226,170,.3)';
    ctx.fillRect(0, ledgeY, W, 1);
    if (window.season) window.season.ledge(ctx, { W, H, ledgeY, candles });
    for (const c of candles) {
      const w = c.size, h = w * 0.36, x = c.x - w / 2, y = ledgeY - h;
      const tin = ctx.createLinearGradient(x, 0, x + w, 0);
      tin.addColorStop(0, '#5f5b55');
      tin.addColorStop(0.3, '#e4dfd3');
      tin.addColorStop(0.55, '#a39e94');
      tin.addColorStop(1, '#4f4b46');
      ctx.fillStyle = tin;
      ctx.fillRect(x, y, w, h);
      ctx.fillStyle = 'rgba(0,0,0,.35)';
      ctx.fillRect(x, ledgeY - 1.5, w, 1.5);
      ctx.beginPath();
      ctx.ellipse(c.x, y, w / 2, w * 0.13, 0, 0, TAU);
      ctx.fillStyle = '#f2e5c6';
      ctx.fill();
      ctx.lineWidth = 1;
      ctx.strokeStyle = '#8d877c';
      ctx.stroke();
    }
  }

  function drawLight() {
    lctx.globalCompositeOperation = 'source-over';
    lctx.fillStyle = '#0c0907';
    lctx.fillRect(0, 0, lightCanvas.width, lightCanvas.height);
    lctx.globalCompositeOperation = 'lighter';
    const s = 1 / LIGHT_SCALE;
    for (const c of candles) {
      const f = running ? flicker(clock, c.p) : 0.7;
      const power = lit * c.power * (0.82 + 0.18 * f);
      const shade = (r, g, b) => `rgb(${Math.round(r * power)},${Math.round(g * power)},${Math.round(b * power)})`;
      const x = (c.x + (f - 0.5) * 3) * s, y = (c.fy - c.size * 0.3) * s;
      const grad = lctx.createRadialGradient(x, y, 0, x, y, c.reach * s);
      grad.addColorStop(0, shade(255, 232, 194));
      grad.addColorStop(0.12, shade(240, 190, 132));
      grad.addColorStop(0.34, shade(176, 124, 78));
      grad.addColorStop(0.64, shade(90, 58, 34));
      grad.addColorStop(1, 'rgb(0,0,0)');
      lctx.fillStyle = grad;
      lctx.fillRect(0, 0, lightCanvas.width, lightCanvas.height);
    }
  }

  function drawFlames() {
    for (const c of candles) {
      const f = running ? flicker(clock, c.p) : 0.7;
      const f2 = running ? flicker(clock * 0.8, c.p + 4) : 0.5;
      const w = c.size * 0.2, h = c.size * (0.62 + 0.2 * f), y0 = c.fy, sway = (f2 - 0.5) * w * 1.3;
      const halo = ctx.createRadialGradient(c.x, y0 - h * 0.5, 0, c.x, y0 - h * 0.5, c.size * 2.3);
      halo.addColorStop(0, `rgba(255,190,110,${0.5 * lit * c.power})`);
      halo.addColorStop(1, 'rgba(255,150,60,0)');
      ctx.fillStyle = halo;
      ctx.fillRect(c.x - c.size * 2.4, y0 - c.size * 2.7, c.size * 4.8, c.size * 4.8);
      const body = ctx.createLinearGradient(0, y0, 0, y0 - h);
      body.addColorStop(0, `rgba(255,128,36,${0.85 * lit})`);
      body.addColorStop(0.35, `rgba(255,206,116,${lit})`);
      body.addColorStop(1, `rgba(255,248,222,${0.9 * lit})`);
      ctx.beginPath();
      ctx.moveTo(c.x - w, y0 - w * 0.5);
      ctx.bezierCurveTo(c.x - w * 1.25, y0 - h * 0.55, c.x - w * 0.2 + sway, y0 - h * 0.8, c.x + sway, y0 - h);
      ctx.bezierCurveTo(c.x + w * 0.2 + sway, y0 - h * 0.8, c.x + w * 1.25, y0 - h * 0.55, c.x + w, y0 - w * 0.5);
      ctx.quadraticCurveTo(c.x, y0 + w * 0.6, c.x - w, y0 - w * 0.5);
      ctx.fillStyle = body;
      ctx.fill();
    }
  }

  // ---------- en bildruta ----------
  function draw() {
    if (!P) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;
    ctx.drawImage(plate, 0, 0, W, H);
    drawGears(cur + idle);
    // verket ligger en bit bakom pendeln
    ctx.fillStyle = 'rgba(8,6,5,.2)';
    ctx.fillRect(0, 0, W, H);
    drawPendulum(P.swing * Math.sin(cur * RAD * SWING));
    drawLedge();
    if (!lite) {
      ctx.fillStyle = grainFill;
      ctx.fillRect(0, 0, W, H);
    }

    drawLight();
    ctx.globalCompositeOperation = 'multiply';
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(lightCanvas, 0, 0, W, H);
    ctx.globalCompositeOperation = 'source-over';
    if (window.season) window.season.peeker(ctx, { gears, P, W, H, columnEdge, clock, running });
    ctx.globalCompositeOperation = 'lighter';
    drawGlints();
    drawFlames();
    ctx.globalCompositeOperation = 'source-over';

    // Bakom texten och sidhuvudet hålls bilden mörk, så att orden alltid går att läsa.
    if (!phone) {
      // Fullt mörker ända fram till spaltens kant: linsen tonar bort när den svingar in bakom texten.
      const end = columnEdge + W * 0.13;
      const calm = ctx.createLinearGradient(0, 0, end, 0);
      calm.addColorStop(0, 'rgba(8,6,5,.86)');
      calm.addColorStop((columnEdge - W * 0.03) / end, 'rgba(8,6,5,.8)');
      calm.addColorStop((columnEdge + W * 0.02) / end, 'rgba(8,6,5,.62)');
      calm.addColorStop((columnEdge + W * 0.07) / end, 'rgba(8,6,5,.28)');
      calm.addColorStop(1, 'rgba(8,6,5,0)');
      ctx.fillStyle = calm;
      ctx.fillRect(0, 0, end, H);
    }
    const fade = Math.max(150, H * 0.17);
    const top = ctx.createLinearGradient(0, 0, 0, fade);
    top.addColorStop(0, 'rgba(8,6,5,.95)');
    top.addColorStop(0.45, 'rgba(8,6,5,.72)');
    top.addColorStop(1, 'rgba(8,6,5,0)');
    ctx.fillStyle = top;
    ctx.fillRect(0, 0, W, fade);

    const logo = document.getElementById('logohjul');
    if (logo) logo.setAttribute('transform', `rotate(${((cur + idle) * 2).toFixed(2)})`);
  }

  function frame(t) {
    raf = 0;
    const gap = t - lastT;
    const dt = Math.min(0.05, gap / 1000 || 0);
    lastT = t;
    // Mät takten, men räkna inte pauser när fliken ligger i bakgrunden.
    if (running && !lite && gap > 0 && gap < 100) {
      pace = pace * 0.95 + gap * 0.05;
      if (++counted > 90 && pace > 27) lite = true;
    }
    if (running) {
      clock += dt;
      idle += dt * 7.5;
      if (!litFrom) litFrom = t;
      lit = Math.min(1, (t - litFrom) / 1800);
      // Verket går mot scrollens läge i sitt eget tempo. Farten mättas mjukt vid PACE, och den byggs
      // upp och bromsas in gradvis (kritiskt dämpat), så att inget rycker och inget svänger över.
      const want = PACE * Math.tanh((target - cur) * 1.5 / PACE);
      vel += (want - vel) * (1 - Math.exp(-dt * 6));
      cur += vel * dt;
    }
    draw();
    if (running) raf = requestAnimationFrame(frame);
  }
  const kick = () => { if (!raf) { lastT = performance.now(); raf = requestAnimationFrame(frame); } };

  // ---------- mått ----------
  function layout() {
    phone = W < 700;
    const margin = phone ? 16 : Math.max(W * 0.05, 18);
    columnEdge = phone ? 0 : margin + Math.min(700, W * 0.58 - margin - 20);
    const size = Math.max(26, Math.min(44, H * 0.045));
    ledgeY = H - Math.max(16, H * 0.032);
    // Pendeln hänger från en punkt ovanför bilden, så att bara stången och linsen syns.
    const R = phone ? Math.max(70, Math.min(150, W * 0.3)) : Math.min(H * 0.27, W * 0.17);
    const px = W * (phone ? 0.5 : 0.76);
    const py = -H * 0.3;
    const L = H * (phone ? 0.72 : 0.5) - py;
    const sweep = phone ? W * 0.2 : Math.min(H * 0.2, W * 0.11);
    P = { px, py, L, R, w: Math.max(7, R * 0.07), swing: Math.asin(Math.min(0.32, sweep / L)), theta: 0, li: null };
    const reach = H * (phone ? 0.95 : 1.2);
    candles = phone
      ? [{ x: W * 0.15, power: 1, reach, p: 0.4 }, { x: W * 0.86, power: 0.94, reach, p: 2.7 }]
      : [
        { x: Math.max(columnEdge + W * 0.07, px - R * 1.15), power: 1, reach, p: 0.4 },
        { x: Math.min(W - size, px + R * 1.1), power: 0.94, reach, p: 2.7 },
      ];
    for (const c of candles) { c.size = size; c.fy = ledgeY - size * 0.36 - size * 0.1; }
    buildPlate();
    buildBob();
    buildGears();
  }

  function resize() {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    if (!w || !h) return;
    const next = Math.min(2, window.devicePixelRatio || 1);
    if (w === W && Math.abs(h - H) < 120 && next === dpr) return;
    W = w; H = h; dpr = next;
    canvas.width = Math.round(W * dpr);
    canvas.height = Math.round(H * dpr);
    lightCanvas.width = Math.ceil(W / LIGHT_SCALE);
    lightCanvas.height = Math.ceil(H / LIGHT_SCALE);
    layout();
    if (running) kick(); else draw();
  }

  // ---------- start ----------
  const logoPath = document.getElementById('logohjul');
  if (logoPath) {
    const g = makeGear(10, 2.2);
    let d = '';
    for (let i = 0; i < g.pts.length; i += 2) d += (i ? 'L' : 'M') + g.pts[i].toFixed(1) + ' ' + g.pts[i + 1].toFixed(1);
    logoPath.querySelector('path').setAttribute('d', d + 'Z');
  }

  const button = document.getElementById('paus');
  function setRunning(on) {
    running = on;
    if (button) {
      button.setAttribute('aria-pressed', String(!on));
      button.setAttribute('aria-label', on ? 'Pausa rörelsen i bakgrunden' : 'Starta rörelsen i bakgrunden');
      button.title = on ? 'Pausa rörelsen' : 'Starta rörelsen';
    }
    if (on) kick(); else { lit = 1; litFrom = -1e6; target = cur; vel = 0; draw(); }
  }
  if (button) button.addEventListener('click', () => setRunning(!running));
  reduced.addEventListener('change', e => setRunning(!e.matches));

  buildGrain();
  // Scrollen lägger till sträcka att gå. Kön är begränsad, så efter ett långt svep går verket lugnt
  // vidare ett par sekunder och stannar sedan mjukt. När rörelsen är pausad samlas ingenting.
  let lastY = scrollY;
  addEventListener('scroll', () => {
    const y = scrollY;
    if (running) target = Math.max(cur - BACKLOG, Math.min(cur + BACKLOG, target + (y - lastY) * PER_PIXEL));
    lastY = y;
  }, { passive: true });
  new ResizeObserver(resize).observe(canvas);
  resize();
  setRunning(running);
})();
