/* Extra things to do in the sky: a garden that grows with the wishes, a constellation that
   fills in as wishes are read, and a shooting star you can wish on. */

const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

/* ---------------- garden: one little plant for every wish ---------------- */
const STEM = '#4e7d5d', LEAF = '#5f936c', LEAF2 = '#3f6a4e';

// each plant is drawn in a 40 x 60 box with its roots at the bottom centre
const PLANTS = {
  tulip: c => `
    <path d="M20 60 C20 48 21 38 20 26" stroke="${STEM}" stroke-width="2" fill="none" stroke-linecap="round"/>
    <path d="M20 58 C10 52 8 42 11 36 C16 42 19 50 20 58Z" fill="${LEAF}"/>
    <path d="M20 56 C28 50 31 44 29 38 C24 43 21 49 20 56Z" fill="${LEAF2}"/>
    <path class="bloom" d="M13 16 L16 21 L20 13 L24 21 L27 16 C28 24 26 29 20 29 C14 29 12 24 13 16Z" fill="url(#lg-${c})"/>`,
  daisy: c => `
    <path d="M20 60 C19 50 21 40 20 30" stroke="${STEM}" stroke-width="1.8" fill="none" stroke-linecap="round"/>
    <path d="M20 50 C13 48 11 43 12 40 C16 42 19 45 20 50Z" fill="${LEAF}"/>
    <g class="bloom">${Array.from({ length: 8 }, (_, i) => `<ellipse cx="20" cy="17" rx="2.6" ry="6.5" transform="rotate(${i * 45} 20 23.5) translate(0 0)" fill="url(#lg-${c})"/>`).join('')}
    <circle cx="20" cy="23.5" r="3.2" fill="#ffe7a3"/></g>`,
  sprout: c => `
    <path d="M20 60 C20 52 20 46 20 40" stroke="${STEM}" stroke-width="2" fill="none" stroke-linecap="round"/>
    <path d="M20 42 C12 44 5 38 6 30 C14 29 19 34 20 42Z" fill="${LEAF}"/>
    <path d="M20 40 C27 42 34 36 33 28 C25 27 21 32 20 40Z" fill="${LEAF2}"/>
    <circle class="bloom" cx="20" cy="35" r="3.4" fill="url(#lg-${c})"/>`,
  bells: c => `
    <path d="M14 60 C14 40 18 24 30 20" stroke="${STEM}" stroke-width="1.8" fill="none" stroke-linecap="round"/>
    <path d="M14 58 C6 50 6 38 10 32 C14 40 15 50 14 58Z" fill="${LEAF}"/>
    <g class="bloom">
      <path d="M17 30 C14 30 14 36 13 37 L21 37 C20 36 20 30 17 30Z" fill="url(#lg-${c})"/>
      <path d="M23 23 C20 23 20 29 19 30 L27 30 C26 29 26 23 23 23Z" fill="url(#lg-${c})"/>
      <path d="M30 21 C27 21 27 27 26 28 L34 28 C33 27 33 21 30 21Z" fill="url(#lg-${c})"/>
    </g>`,
  pot: c => `
    <path d="M12 46 L14 60 L26 60 L28 46Z" fill="url(#lg-${c})" class="bloom"/>
    <rect x="10.5" y="43" width="19" height="4.5" rx="1.5" fill="url(#lg-${c})"/>
    <path d="M20 44 C19 36 14 30 8 30 C8 38 13 43 20 44Z" fill="${LEAF}"/>
    <path d="M20 44 C21 34 26 26 33 25 C34 34 28 42 20 44Z" fill="${LEAF2}"/>
    <path d="M20 44 C20 36 20 30 21 24" stroke="${STEM}" stroke-width="1.6" fill="none" stroke-linecap="round"/>
    <path d="M21 25 C17 20 17 14 21 11 C25 14 25 20 21 25Z" fill="${LEAF}"/>`,
  cactus: c => `
    <path d="M15 60 L15 30 C15 22 25 22 25 30 L25 60Z" fill="${LEAF2}"/>
    <path d="M15 44 L10 44 C7 44 7 40 7 36 L7 32 C7 29 11 29 11 32 L11 40 L15 40Z" fill="${LEAF}"/>
    <path d="M25 38 L30 38 C33 38 33 34 33 31 L33 28 C33 25 29 25 29 28 L29 34 L25 34Z" fill="${LEAF}"/>
    <path d="M20 28 L20 58" stroke="rgba(0,0,0,.18)" stroke-width="1"/>
    <g class="bloom"><circle cx="17" cy="23" r="3.3" fill="url(#lg-${c})"/><circle cx="23" cy="23" r="3.3" fill="url(#lg-${c})"/><circle cx="20" cy="20" r="3.3" fill="url(#lg-${c})"/><circle cx="20" cy="23" r="1.8" fill="#ffe7a3"/></g>`,
};
const KINDS = Object.keys(PLANTS);
const PHI = 0.6180339887;

export function renderGarden(box, wishes, { hash, onOpen, fresh = new Set(), festival = false }) {
  const have = new Map([...box.children].map(b => [b.dataset.id, b]));
  const crowd = Math.max(0.6, Math.min(1, 1.1 - wishes.length / 120));
  const small = innerWidth < 640 ? 0.78 : 1;
  wishes.forEach((w, i) => {
    let b = have.get(w.id);
    if (!b) {
      b = document.createElement('button');
      b.type = 'button';
      b.className = 'plant';
      b.dataset.id = w.id;
      b.setAttribute('role', 'listitem');
      b.setAttribute('aria-label', `A plant grown from ${w.name}'s wish`);
      const kind = KINDS[Math.floor(hash(w.id + 'plant') * KINDS.length)];
      b.innerHTML = `<svg viewBox="0 0 40 60" aria-hidden="true">${PLANTS[kind](w.color)}</svg><span class="tag">${esc(w.name)}</span>`;
      b.addEventListener('click', () => onOpen(w.id));
      if (fresh.has(w.id) || festival) {
        b.classList.add('grow');
        b.style.setProperty('--gdelay', festival ? (Math.min(6, i * (6 / Math.max(wishes.length, 1))) + 0.6).toFixed(2) + 's' : '1.2s');
        setTimeout(() => b.classList.remove('grow'), 9000);
      }
      box.appendChild(b);
    }
    have.delete(w.id);
    const x = 4 + ((0.37 + i * PHI) % 1) * 92;
    const depth = hash(w.id + 'depth');
    b.style.left = x.toFixed(2) + '%';
    b.style.bottom = (depth * 1.4).toFixed(2) + 'vh';
    b.style.setProperty('--ps', ((0.8 + depth * 0.45) * crowd * small).toFixed(2));
    b.style.zIndex = 20 - Math.round(depth * 10);
  });
  for (const b of have.values()) b.remove();
}

/* ---------------- constellation: a monstera leaf, one star per share of wishes read ---------------- */
// heart-shaped leaf: notch at the top where the stem joins, tip at the bottom, veins reaching for the edge
const STARS = [
  [50, 22], [62, 11], [78, 9], [91, 19], [96, 37], [91, 56], [78, 72], [63, 85], [50, 97],   // 0-8 right edge to tip
  [37, 85], [22, 72], [9, 56], [4, 37], [9, 19], [22, 9], [38, 11],                       // 9-15 left edge back up
  [50, 46], [50, 71], [55, 3],                                                            // 16-18 midrib and stem
  [79, 35], [21, 35], [75, 60], [25, 60],                                                 // 19-22 vein ends (the splits)
];
const EDGES = [
  [0, 1], [1, 2], [2, 3], [3, 4], [4, 5], [5, 6], [6, 7], [7, 8], [8, 9], [9, 10], [10, 11], [11, 12],
  [12, 13], [13, 14], [14, 15], [15, 0],
  [0, 16], [16, 17], [17, 8], [0, 18],
  [16, 19], [16, 20], [17, 21], [17, 22],
];

export function makeConstellation(svg, label) {
  const NS = 'http://www.w3.org/2000/svg';
  const lines = EDGES.map(([a, b]) => {
    const l = document.createElementNS(NS, 'line');
    l.setAttribute('x1', STARS[a][0]); l.setAttribute('y1', STARS[a][1]);
    l.setAttribute('x2', STARS[b][0]); l.setAttribute('y2', STARS[b][1]);
    svg.appendChild(l);
    return { l, a, b };
  });
  const dots = STARS.map(([x, y]) => {
    const c = document.createElementNS(NS, 'circle');
    c.setAttribute('cx', x); c.setAttribute('cy', y); c.setAttribute('r', 1.6);
    svg.appendChild(c);
    return c;
  });
  let shown = -1;
  return function update(read, total) {
    const lit = total ? Math.min(STARS.length, Math.round(STARS.length * read / total)) : 0;
    const done = total > 0 && read >= total;
    if (lit === shown && svg.classList.contains('done') === done) return;
    dots.forEach((d, i) => {
      const on = i < lit;
      if (on && !d.classList.contains('on') && shown >= 0) d.classList.add('pop');
      d.classList.toggle('on', on);
    });
    lines.forEach(({ l, a, b }) => l.classList.toggle('on', a < lit && b < lit));
    svg.classList.toggle('done', done);
    svg.classList.toggle('started', lit > 0);
    label.textContent = done ? 'every wish, read' : '';
    shown = lit;
  };
}

/* ---------------- a shooting star you can catch ---------------- */
export function startShootingStar(btn, { still, onCatch, onFirst }) {
  let timer, first = true;
  function launch() {
    if (document.hidden || document.querySelector('dialog[open]')) return schedule(8000);
    const fromRight = Math.random() < 0.7;
    btn.style.top = (9 + Math.random() * 22).toFixed(1) + '%';
    btn.style.left = (fromRight ? 55 + Math.random() * 30 : 15 + Math.random() * 20).toFixed(1) + '%';
    const dx = (fromRight ? -1 : 1) * (24 + Math.random() * 14), dy = 10 + Math.random() * 10;
    btn.style.setProperty('--dx', dx + 'vw');
    btn.style.setProperty('--dy', dy + 'vh');
    // the tail points back the way the star came
    const tail = Math.atan2(-dy * innerHeight, -dx * innerWidth) * 180 / Math.PI;
    btn.style.setProperty('--tail', tail.toFixed(1) + 'deg');
    btn.hidden = false;
    btn.classList.remove('fly', 'still'); void btn.offsetWidth;
    btn.classList.add(still ? 'still' : 'fly');
    if (first) { first = false; onFirst && onFirst(); }
    schedule(still ? 9000 : 6000, true);
  }
  function schedule(ms, hideAfter) {
    clearTimeout(timer);
    timer = setTimeout(() => {
      if (hideAfter) { btn.hidden = true; btn.classList.remove('fly', 'still'); schedule(16000 + Math.random() * 18000); }
      else launch();
    }, ms);
  }
  btn.addEventListener('click', () => {
    btn.hidden = true; btn.classList.remove('fly', 'still');
    onCatch();
    schedule(25000 + Math.random() * 15000);
  });
  return { begin: () => schedule(7000) };
}
