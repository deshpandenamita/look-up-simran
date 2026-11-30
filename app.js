import { createStore, LIMITS, COLOURS } from './store.js';
import { drawHorizon, drawPlants, startStars } from './scenery.js';

const $ = s => document.querySelector(s);
const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;

const els = {
  sky: $('#sky'), layer: $('#lanterns'), count: $('#count'), empty: $('#empty'), hint: $('#hint'),
  intro: $('#intro'), enter: $('#enter'), previewNote: $('#previewNote'),
  wishCard: $('#wishCard'), wishFrom: $('#wishFrom'), wishText: $('#wishText'), wishDate: $('#wishDate'),
  wishPos: $('#wishPos'), cardUse: $('#cardUse'), prev: $('#prevWish'), next: $('#nextWish'),
  formCard: $('#formCard'), form: $('#wishForm'), fName: $('#fName'), fMsg: $('#fMsg'), counter: $('#counter'),
  eName: $('#eName'), eMsg: $('#eMsg'), swatches: $('#swatches'), formUse: $('#formUse'), sendBtn: $('#sendBtn'),
  drawer: $('#drawer'), list: $('#wishList'), scrim: $('#scrim'), toast: $('#toast'),
};

let wishes = [];            // oldest first
let byId = new Map();       // id -> button
let revealed = false;       // intro dismissed
let firstBatch = true;      // first data load (no rise animation)
let mineId = null;          // id of the lantern this visitor just lit
let current = -1;           // index of wish open in the card
let colour = 'amber';

/* ---------------- scenery ---------------- */
drawHorizon($('#horizon'));
drawPlants(els.sky);
startStars($('#stars'), reduceMotion);

if (!reduceMotion) {
  let raf = 0, tx = 0, ty = 0;
  addEventListener('pointermove', e => {
    tx = (e.clientX / innerWidth - .5) * 2; ty = (e.clientY / innerHeight - .5) * 2;
    if (!raf) raf = requestAnimationFrame(() => {
      raf = 0;
      document.documentElement.style.setProperty('--px', tx.toFixed(3));
      document.documentElement.style.setProperty('--py', ty.toFixed(3));
    });
  });
}

/* ---------------- lantern placement ---------------- */
// R2 low-discrepancy sequence: spreads lanterns evenly and keeps each one's spot fixed as new ones arrive.
const G = 1.32471795724474602596;
function spot(i) {
  const x = (0.5 + i / G) % 1;
  const y = (0.5 + i / (G * G)) % 1;
  return { x: 5 + x * 90, y: 14 + y * 52 };
}
function hash(str) {
  let h = 2166136261;
  for (const c of str) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); }
  return (h >>> 0) / 4294967295;
}

function lanternSvg(c) {
  return `<svg viewBox="0 0 60 80" aria-hidden="true"><use href="#lantern" class="lt-${c}"/></svg>`;
}
const HALO = {
  amber: 'rgba(255,170,90,.55)', rose: 'rgba(255,140,160,.5)', peach: 'rgba(255,180,130,.5)',
  gold: 'rgba(255,215,110,.55)', lilac: 'rgba(205,160,255,.45)', mint: 'rgba(150,235,195,.42)',
};

function makeLantern(w, i) {
  const b = document.createElement('button');
  b.type = 'button';
  b.className = 'lantern';
  b.setAttribute('role', 'listitem');
  b.setAttribute('aria-label', `Wish from ${w.name}`);
  b.dataset.id = w.id;
  const r = hash(w.id), r2 = hash(w.id + 'x');
  const depth = 0.15 + r * 0.85;
  b.style.setProperty('--d', depth.toFixed(2));
  b.style.setProperty('--o', (0.62 + depth * 0.38).toFixed(2));
  b.style.setProperty('--dur', (5.5 + r2 * 4).toFixed(2) + 's');
  b.style.setProperty('--delay', (-r * 8).toFixed(2) + 's');
  b.style.setProperty('--tilt', (1 + r2 * 3).toFixed(1) + 'deg');
  b.style.setProperty('--sway', ((r2 - .5) * 16).toFixed(1) + 'px');
  b.style.setProperty('--halo', HALO[w.color] || HALO.amber);
  b.style.zIndex = Math.round(depth * 10);
  b.innerHTML = `<span class="bob"><span class="glow"></span>${lanternSvg(w.color)}</span><span class="tag">${esc(w.name)}</span>`;
  b._depth = depth;
  b.addEventListener('click', () => openWish(wishes.findIndex(x => x.id === w.id)));
  place(b, i);
  return b;
}

function place(b, i) {
  const { x, y } = spot(i);
  // shrink lanterns as the sky fills up
  const crowd = Math.max(0.55, Math.min(1, 1.15 - wishes.length / 160));
  const s = (0.55 + b._depth * 0.75) * crowd * (innerWidth < 640 ? 0.82 : 1);
  b.style.left = x + '%';
  b.style.top = y + '%';
  b.style.setProperty('--s', s.toFixed(2));
}

function render(list) {
  const prevIds = new Set(byId.keys());
  wishes = list.slice().sort((a, b) => a.createdAt - b.createdAt);
  const seen = new Set();

  wishes.forEach((w, i) => {
    seen.add(w.id);
    let b = byId.get(w.id);
    if (!b) {
      b = makeLantern(w, i);
      byId.set(w.id, b);
      const isNew = !firstBatch && !prevIds.has(w.id);
      if (isNew && !reduceMotion) {
        b.classList.add('is-new');
        b.style.setProperty('--rise', `${Math.round(innerHeight * (1 - spot(i).y / 100) + 80)}px`);
        setTimeout(() => b.classList.remove('is-new'), 6000);
      }
      if (!revealed) b.style.opacity = 0;
      els.layer.appendChild(b);
    } else {
      place(b, i);
    }
  });
  for (const [id, b] of byId) if (!seen.has(id)) { b.remove(); byId.delete(id); }
  firstBatch = false;

  const n = wishes.length;
  els.count.textContent = n === 1 ? '1 lantern in the sky' : `${n} lanterns in the sky`;
  els.empty.hidden = !(revealed && n === 0);
  renderList();
  if (els.wishCard.open && current >= 0) fillCard();
  openFromHash();
}

function revealLanterns() {
  const items = [...byId.values()];
  items.forEach((b, i) => {
    const delay = reduceMotion ? 0 : Math.min(2600, 250 + i * (2400 / Math.max(items.length, 1)));
    setTimeout(() => { b.style.opacity = ''; }, delay);
  });
}

/* ---------------- intro ---------------- */
function enter() {
  if (revealed) return;
  revealed = true;
  els.intro.classList.add('gone');
  revealLanterns();
  els.empty.hidden = wishes.length !== 0;
  if (wishes.length) els.hint.hidden = false;
  try { sessionStorage.setItem('lookup-seen', '1'); } catch {}
}
els.enter.addEventListener('click', enter);
let skipIntro = false;
try { skipIntro = sessionStorage.getItem('lookup-seen') === '1'; } catch {}
if (location.hash.startsWith('#wish-')) skipIntro = true;

/* ---------------- read a wish ---------------- */
function fillCard() {
  const w = wishes[current];
  if (!w) return;
  els.wishFrom.textContent = `A wish from ${w.name}`;
  els.wishText.textContent = w.message;
  els.wishText.classList.toggle('long', w.message.length > 300);
  els.wishDate.textContent = 'Lit on ' + new Date(w.createdAt).toLocaleDateString(undefined, { day: 'numeric', month: 'long', year: 'numeric' });
  els.wishPos.textContent = `${current + 1} of ${wishes.length}`;
  els.cardUse.setAttribute('class', 'lt-' + w.color);
  els.prev.disabled = wishes.length < 2;
  els.next.disabled = wishes.length < 2;
}
function openWish(i) {
  if (i < 0 || !wishes[i]) return;
  current = i;
  fillCard();
  const b = byId.get(wishes[i].id);
  if (b) { b.classList.remove('spot'); void b.offsetWidth; b.classList.add('spot'); }
  if (!els.wishCard.open) els.wishCard.showModal();
  history.replaceState(null, '', '#wish-' + wishes[i].id);
}
function step(d) { if (wishes.length) openWish((current + d + wishes.length) % wishes.length); }
els.prev.addEventListener('click', () => step(-1));
els.next.addEventListener('click', () => step(1));
els.wishCard.addEventListener('keydown', e => {
  if (e.key === 'ArrowLeft') step(-1);
  if (e.key === 'ArrowRight') step(1);
});
els.wishCard.addEventListener('close', () => {
  current = -1;
  if (location.hash) history.replaceState(null, '', location.pathname + location.search);
});
let hashDone = false;
function openFromHash() {
  if (hashDone || !location.hash.startsWith('#wish-')) return;
  const i = wishes.findIndex(w => '#wish-' + w.id === location.hash);
  if (i >= 0) { hashDone = true; enter(); openWish(i); }
}

/* ---------------- dialogs: shared close behaviour ---------------- */
for (const d of [els.wishCard, els.formCard]) {
  d.addEventListener('click', e => {
    if (e.target.closest('[data-close]')) return d.close();
    const r = d.getBoundingClientRect();
    const inside = e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom;
    if (!inside && e.target === d) d.close();
  });
}

/* ---------------- light a lantern ---------------- */
COLOURS.forEach(c => {
  const s = document.createElement('button');
  s.type = 'button';
  s.className = 'swatch';
  s.setAttribute('role', 'radio');
  s.setAttribute('aria-label', c);
  s.dataset.c = c;
  s.innerHTML = lanternSvg(c);
  s.addEventListener('click', () => pick(c));
  els.swatches.appendChild(s);
});
els.swatches.setAttribute('role', 'radiogroup');
els.swatches.setAttribute('aria-label', 'Lantern colour');
els.swatches.addEventListener('keydown', e => {
  const k = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
  if (!k) return;
  e.preventDefault();
  const i = (COLOURS.indexOf(colour) + k + COLOURS.length) % COLOURS.length;
  pick(COLOURS[i]);
  els.swatches.children[i].focus();
});
function pick(c) {
  colour = c;
  [...els.swatches.children].forEach(s => {
    const on = s.dataset.c === c;
    s.setAttribute('aria-checked', on);
    s.tabIndex = on ? 0 : -1;
  });
  els.formUse.setAttribute('class', 'lt-' + c);
}
pick(COLOURS[Math.floor(Math.random() * COLOURS.length)]);

function openForm() {
  enter();
  if (els.wishCard.open) els.wishCard.close();
  closeDrawer();
  els.formCard.showModal();
  setTimeout(() => (els.fName.value ? els.fMsg : els.fName).focus(), 60);
}
$('#openForm').addEventListener('click', openForm);
document.addEventListener('click', e => { if (e.target.closest('[data-open-form]')) openForm(); });

els.fMsg.addEventListener('input', () => {
  els.counter.textContent = `${els.fMsg.value.length} / ${LIMITS.message}`;
  clearErr(els.fMsg, els.eMsg);
});
els.fName.addEventListener('input', () => clearErr(els.fName, els.eName));
function clearErr(input, err) { err.textContent = ''; input.closest('.field').classList.remove('bad'); }
function showErr(input, err, msg) { err.textContent = msg; input.closest('.field').classList.add('bad'); }

let sending = false;
els.form.addEventListener('submit', async e => {
  e.preventDefault();
  if (sending) return;
  const name = els.fName.value.trim().replace(/\s+/g, ' ').slice(0, LIMITS.name);
  const message = els.fMsg.value.trim().slice(0, LIMITS.message);
  let ok = true;
  if (!name) { showErr(els.fName, els.eName, 'Add your name so Simran knows who it’s from.'); ok = false; }
  if (message.length < 2) { showErr(els.fMsg, els.eMsg, 'Write a wish first.'); ok = false; }
  if (!ok) return (name ? els.fMsg : els.fName).focus();
  if (els.form.website.value) return; // bots fill the hidden field

  let last = 0;
  try { last = +localStorage.getItem('lookup-last') || 0; } catch {}
  if (Date.now() - last < 15000) return toast('Give your last lantern a moment to rise first.');

  sending = true;
  els.sendBtn.disabled = true;
  els.sendBtn.textContent = 'Sending it up…';
  try {
    mineId = await store.add({ name, message, color: colour });
    try { localStorage.setItem('lookup-last', String(Date.now())); localStorage.setItem('lookup-name', name); } catch {}
    els.formCard.close();
    els.fMsg.value = '';
    els.counter.textContent = `0 / ${LIMITS.message}`;
    toast('Your lantern is rising. Look up.');
    setTimeout(() => { const b = byId.get(mineId); if (b) b.focus({ preventScroll: true }); }, 5800);
  } catch (err) {
    console.error(err);
    toast('That lantern didn’t catch. Check your connection and try again.');
  } finally {
    sending = false;
    els.sendBtn.disabled = false;
    els.sendBtn.textContent = 'Release the lantern';
  }
});
try { const n = localStorage.getItem('lookup-name'); if (n) els.fName.value = n; } catch {}

/* ---------------- list drawer ---------------- */
function renderList() {
  const items = wishes.slice().reverse();
  if (!items.length) { els.list.innerHTML = '<li class="none">No lanterns yet. Be the first.</li>'; return; }
  els.list.innerHTML = items.map(w => `
    <li><button type="button" data-id="${esc(w.id)}">
      <span class="mini">${lanternSvg(w.color)}</span>
      <span><span class="who">${esc(w.name)}</span><span class="what">${esc(w.message)}</span>
      <span class="when">${new Date(w.createdAt).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' })}</span></span>
    </button></li>`).join('');
}
els.list.addEventListener('click', e => {
  const btn = e.target.closest('button[data-id]');
  if (!btn) return;
  closeDrawer();
  openWish(wishes.findIndex(w => w.id === btn.dataset.id));
});
function openDrawer() {
  enter();
  els.drawer.classList.add('open');
  els.drawer.removeAttribute('inert');
  els.drawer.setAttribute('aria-hidden', 'false');
  els.scrim.hidden = false;
  setTimeout(() => $('#closeList').focus(), 50);
}
function closeDrawer() {
  if (!els.drawer.classList.contains('open')) return;
  els.drawer.classList.remove('open');
  els.drawer.setAttribute('inert', '');
  els.drawer.setAttribute('aria-hidden', 'true');
  els.scrim.hidden = true;
}
$('#openList').addEventListener('click', openDrawer);
$('#closeList').addEventListener('click', closeDrawer);
els.scrim.addEventListener('click', closeDrawer);
addEventListener('keydown', e => { if (e.key === 'Escape') closeDrawer(); });

/* ---------------- share ---------------- */
$('#shareBtn').addEventListener('click', async () => {
  const url = location.origin + location.pathname;
  if (navigator.share && matchMedia('(pointer: coarse)').matches) {
    try { await navigator.share({ title: 'Look up, Simran', text: 'Light a lantern for Simran', url }); return; } catch {}
  }
  try { await navigator.clipboard.writeText(url); toast('Link copied. Send it to anyone who loves her.'); }
  catch { prompt('Copy this link', url); }
});
$('#brandLink').addEventListener('click', e => { e.preventDefault(); closeDrawer(); });

/* ---------------- toast ---------------- */
let toastTimer;
function toast(msg) {
  els.toast.textContent = msg;
  els.toast.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => els.toast.classList.remove('show'), 3800);
}

function esc(s) {
  return String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

/* ---------------- resize ---------------- */
let rz;
addEventListener('resize', () => { clearTimeout(rz); rz = setTimeout(() => wishes.forEach((w, i) => { const b = byId.get(w.id); if (b) place(b, i); }), 150); });

/* ---------------- start ---------------- */
const store = await createStore();
if (store.mode === 'preview') els.previewNote.hidden = false;
store.subscribe(render, err => { console.error(err); toast('Couldn’t reach the sky right now. Try refreshing.'); });
if (skipIntro) { els.intro.style.transition = 'none'; enter(); }
