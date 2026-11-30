const NS = 'http://www.w3.org/2000/svg';
const el = (tag, attrs = {}) => {
  const n = document.createElementNS(NS, tag);
  for (const k in attrs) n.setAttribute(k, attrs[k]);
  return n;
};

// seeded random so the landscape is the same on every visit
function rng(seed) {
  return () => { seed = (seed * 1664525 + 1013904223) % 4294967296; return seed / 4294967296; };
}

function ridge(w, base, amp, waves, seed, step = 24) {
  const r = rng(seed);
  const ph = [r() * 6.28, r() * 6.28, r() * 6.28];
  let d = `M0 320 L0 ${base}`;
  for (let x = 0; x <= w; x += step) {
    const y = base
      - amp * (0.55 * Math.sin(x / w * Math.PI * waves[0] + ph[0])
             + 0.3 * Math.sin(x / w * Math.PI * waves[1] + ph[1])
             + 0.15 * Math.sin(x / w * Math.PI * waves[2] + ph[2]));
    d += ` L${x} ${y.toFixed(1)}`;
  }
  return d + ` L${w} 320 Z`;
}

export function drawHorizon(svg) {
  const W = 1440;
  const defs = el('defs');
  defs.innerHTML = `
    <linearGradient id="mist" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#ffc58f" stop-opacity="0"/>
      <stop offset=".5" stop-color="#ffb38a" stop-opacity=".35"/>
      <stop offset="1" stop-color="#ff9e80" stop-opacity="0"/>
    </linearGradient>
    <linearGradient id="lake" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#ffc98f" stop-opacity=".55"/>
      <stop offset="1" stop-color="#6b3a6e" stop-opacity=".2"/>
    </linearGradient>`;
  svg.appendChild(defs);
  svg.appendChild(el('path', { d: ridge(W, 175, 38, [2.2, 5.1, 11], 7), fill: '#7a3f6f', opacity: '.75' }));
  svg.appendChild(el('rect', { x: 0, y: 150, width: W, height: 60, fill: 'url(#mist)' }));
  svg.appendChild(el('path', { d: ridge(W, 215, 30, [1.6, 4.3, 9], 21), fill: '#4a2551' }));
  // a calm lake catching the sunset
  svg.appendChild(el('path', { d: 'M380 262 C560 244 880 244 1060 262 C900 280 540 280 380 262 Z', fill: 'url(#lake)' }));
  for (let i = 0; i < 5; i++) {
    svg.appendChild(el('line', { x1: 560 + i * 37, x2: 600 + i * 37, y1: 254 + (i % 2) * 6, y2: 254 + (i % 2) * 6, stroke: '#ffe1b0', 'stroke-opacity': '.45', 'stroke-width': 1.2, 'stroke-linecap': 'round' }));
  }
  svg.appendChild(el('path', { d: 'M0 320 L0 268 C200 250 330 276 380 262 C540 290 900 290 1060 262 C1160 280 1300 248 1440 262 L1440 320 Z', fill: '#24122f' }));
}

/* ---------- plant silhouettes (Simran loves plants) ---------- */
function monstera(g, x, y, size, rot, fill) {
  const leaf = el('g', { transform: `translate(${x} ${y}) rotate(${rot}) scale(${size})` });
  // stem
  leaf.appendChild(el('path', { d: 'M0 0 C4 -40 2 -80 0 -110', stroke: fill, 'stroke-width': 5, fill: 'none', 'stroke-linecap': 'round' }));
  // heart-shaped leaf with the classic fenestration holes cut out (even-odd)
  let d = 'M0 -100 C-60 -98 -92 -150 -70 -200 C-55 -232 -20 -240 0 -224 C20 -240 55 -232 70 -200 C92 -150 60 -98 0 -100 Z';
  // long thin slits fanning out from the midrib
  const holes = [];
  for (const side of [-1, 1]) {
    [[-122, 24, -8], [-148, 30, 8], [-176, 30, 22], [-203, 22, 38]].forEach(([cy, rx, a]) => {
      holes.push([side * (rx * 0.5 + 16), cy, rx, 2.6, -side * a]);
    });
  }
  for (const [cx, cy, rx, ry, a] of holes) {
    const t = a * Math.PI / 180, c = Math.cos(t), s = Math.sin(t);
    const p = k => [cx + rx * Math.cos(k) * c - ry * Math.sin(k) * s, cy + rx * Math.cos(k) * s + ry * Math.sin(k) * c];
    d += ` M${p(0).join(' ')}`;
    for (let k = 1; k <= 12; k++) d += ` L${p(k / 12 * Math.PI * 2).map(v => v.toFixed(1)).join(' ')}`;
    d += ' Z';
  }
  leaf.appendChild(el('path', { d, fill, 'fill-rule': 'evenodd' }));
  leaf.appendChild(el('path', { d: 'M0 -100 L0 -222', stroke: 'rgba(255,170,120,.12)', 'stroke-width': 1.5 }));
  g.appendChild(leaf);
}

function fern(g, x, y, len, angle, curl, fill) {
  const pts = [];
  for (let i = 0; i <= 24; i++) {
    const t = i / 24;
    const a = (angle + curl * t * t) * Math.PI / 180;
    const prev = pts[i - 1] || { x, y };
    pts.push(i === 0 ? { x, y, a } : { x: prev.x + Math.sin(a) * len / 24, y: prev.y - Math.cos(a) * len / 24, a });
  }
  g.appendChild(el('path', { d: 'M' + pts.map(p => `${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(' L'), stroke: fill, 'stroke-width': 2.4, fill: 'none', 'stroke-linecap': 'round' }));
  for (let i = 2; i < pts.length; i++) {
    const t = i / pts.length, p = pts[i];
    const L = (1 - t) * len * 0.2 + 4;
    for (const side of [-1, 1]) {
      const deg = p.a * 180 / Math.PI + side * 62;
      g.appendChild(el('ellipse', {
        cx: (p.x + Math.sin(deg * Math.PI / 180) * L / 2).toFixed(1),
        cy: (p.y - Math.cos(deg * Math.PI / 180) * L / 2).toFixed(1),
        rx: (L / 2).toFixed(1), ry: Math.max(2, L / 7).toFixed(1),
        transform: `rotate(${(deg - 90).toFixed(1)} ${(p.x + Math.sin(deg * Math.PI / 180) * L / 2).toFixed(1)} ${(p.y - Math.cos(deg * Math.PI / 180) * L / 2).toFixed(1)})`,
        fill,
      }));
    }
  }
}

function grass(g, x0, x1, y, fill, seed) {
  const r = rng(seed);
  let d = '';
  for (let x = x0; x < x1; x += 5 + r() * 7) {
    const h = 10 + r() * 26, lean = (r() - .5) * 14;
    d += `M${x.toFixed(1)} ${y} Q${(x + lean / 2).toFixed(1)} ${(y - h / 2).toFixed(1)} ${(x + lean).toFixed(1)} ${(y - h).toFixed(1)} Q${(x + lean / 2 + 2).toFixed(1)} ${(y - h / 2).toFixed(1)} ${(x + 3).toFixed(1)} ${y} Z `;
  }
  g.appendChild(el('path', { d, fill }));
}

export function drawPlants(sky) {
  const ink = '#170b1f';
  const left = el('svg', { class: 'plants plants-left', viewBox: '0 0 420 340', preserveAspectRatio: 'xMinYMax meet', 'aria-hidden': 'true' });
  const gl = el('g');
  monstera(gl, 70, 345, 1.05, -24, '#1f1029');
  monstera(gl, 150, 345, 1.25, 8, ink);
  monstera(gl, 40, 345, 0.8, -58, ink);
  fern(gl, 250, 345, 170, 30, 50, '#1f1029');
  grass(gl, 0, 420, 342, ink, 3);
  left.appendChild(gl);

  const right = el('svg', { class: 'plants plants-right', viewBox: '0 0 420 340', preserveAspectRatio: 'xMaxYMax meet', 'aria-hidden': 'true' });
  const gr = el('g');
  fern(gr, 330, 345, 230, -22, -40, '#1f1029');
  fern(gr, 360, 345, 260, 8, 55, ink);
  fern(gr, 300, 345, 190, -50, -30, ink);
  monstera(gr, 395, 345, 0.85, 40, ink);
  // a little potted plant, because she would
  gr.appendChild(el('path', { d: 'M150 345 L156 300 L204 300 L210 345 Z', fill: ink }));
  gr.appendChild(el('rect', { x: 150, y: 292, width: 60, height: 12, rx: 3, fill: ink }));
  fern(gr, 180, 294, 70, -35, -20, ink);
  fern(gr, 180, 294, 80, 12, 30, ink);
  fern(gr, 180, 294, 60, 45, 25, ink);
  grass(gr, 0, 420, 342, ink, 11);
  right.appendChild(gr);

  sky.appendChild(left);
  sky.appendChild(right);
}

/* ---------- stars, shooting stars, drifting embers ---------- */
export function startStars(canvas, still) {
  const ctx = canvas.getContext('2d');
  let W, H, dpr, stars = [], embers = [], shooting = null, nextShoot = performance.now() + 4000;

  function resize() {
    dpr = Math.min(devicePixelRatio || 1, 2);
    W = canvas.clientWidth; H = canvas.clientHeight;
    canvas.width = W * dpr; canvas.height = H * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const r = rng(42);
    const n = Math.round(W * H / 2600);
    stars = Array.from({ length: n }, () => {
      const y = Math.pow(r(), 1.8) * H * 0.78;     // denser near the top, fading toward the sunset
      return { x: r() * W, y, s: r() * 1.3 + 0.25, tw: r() * 6.28, sp: 0.6 + r() * 1.8, a: 0.35 + r() * 0.65 * (1 - y / H) };
    });
    embers = Array.from({ length: Math.round(W / 70) }, () => newEmber(r, true));
  }
  function newEmber(r = Math.random, anywhere = false) {
    return { x: r() * W, y: anywhere ? H * (0.35 + r() * 0.6) : H * (0.8 + r() * 0.15), v: 4 + r() * 8, s: 0.6 + r() * 1.2, ph: r() * 6.28, life: 0 };
  }

  function frame(t) {
    ctx.clearRect(0, 0, W, H);
    for (const s of stars) {
      const tw = still ? 1 : 0.65 + 0.35 * Math.sin(t / 1000 * s.sp + s.tw);
      ctx.globalAlpha = s.a * tw;
      ctx.fillStyle = '#fff6e6';
      ctx.beginPath(); ctx.arc(s.x, s.y, s.s, 0, 6.283); ctx.fill();
      if (s.s > 1.35) {
        ctx.globalAlpha = s.a * tw * 0.25;
        ctx.fillRect(s.x - s.s * 3, s.y - 0.3, s.s * 6, 0.6);
        ctx.fillRect(s.x - 0.3, s.y - s.s * 3, 0.6, s.s * 6);
      }
    }
    if (!still) {
      // tiny far-away embers drifting up from the horizon
      for (const e of embers) {
        e.y -= e.v / 60; e.life += 1 / 60;
        e.x += Math.sin(t / 1400 + e.ph) * 0.12;
        const fade = Math.min(1, e.life / 2) * Math.max(0, Math.min(1, (e.y - H * 0.3) / (H * 0.2)));
        ctx.globalAlpha = 0.55 * fade;
        ctx.fillStyle = '#ffb870';
        ctx.beginPath(); ctx.arc(e.x, e.y, e.s, 0, 6.283); ctx.fill();
        if (e.y < H * 0.3) Object.assign(e, newEmber());
      }
      if (!shooting && t > nextShoot) {
        shooting = { x: W * (0.2 + Math.random() * 0.6), y: H * (0.05 + Math.random() * 0.2), vx: -(6 + Math.random() * 4), vy: 2.4 + Math.random() * 1.5, life: 0 };
      }
      if (shooting) {
        const s = shooting; s.life++;
        s.x += s.vx; s.y += s.vy;
        const a = Math.max(0, 1 - s.life / 55);
        const g = ctx.createLinearGradient(s.x, s.y, s.x - s.vx * 12, s.y - s.vy * 12);
        g.addColorStop(0, `rgba(255,248,230,${a})`); g.addColorStop(1, 'rgba(255,248,230,0)');
        ctx.globalAlpha = 1; ctx.strokeStyle = g; ctx.lineWidth = 1.6;
        ctx.beginPath(); ctx.moveTo(s.x, s.y); ctx.lineTo(s.x - s.vx * 12, s.y - s.vy * 12); ctx.stroke();
        if (a <= 0) { shooting = null; nextShoot = t + 7000 + Math.random() * 9000; }
      }
      requestAnimationFrame(frame);
    }
    ctx.globalAlpha = 1;
  }
  resize();
  addEventListener('resize', () => { resize(); if (still) frame(0); });
  requestAnimationFrame(frame);
}
