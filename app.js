// ?v= makes browsers fetch fresh copies after an update instead of reusing old cached ones
import { createStore, LIMITS, COLOURS } from './store.js?v=6';
import { drawHorizon, drawPlants, startStars } from './scenery.js?v=6';
import { renderGarden, makeConstellation, startShootingStar } from './features.js?v=6';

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
  garden: $('#garden'), heartBtn: $('#heartBtn'), heartLabel: $('#heartLabel'),
  star: $('#shootingStar'), starCard: $('#starCard'), starForm: $('#starForm'), starMsg: $('#starMsg'),
  capsules: $('#capsules'), capCard: $('#capsuleCard'), capForm: $('#capForm'), capMsg: $('#capMsg'),
  capCounter: $('#capCounter'), capDate: $('#capDate'), capSend: $('#capSend'), eCap: $('#eCap'), capView: $('#capView'),
};

// small per-device memories
const mem = {
  get(k, d) { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} },
};
// Simran's own link (?for=simran) is remembered on her device, so the page knows it's her next time too
if (new URLSearchParams(location.search).get('for') === 'simran') mem.set('lookup-is-simran', true);
const isSimran = mem.get('lookup-is-simran', false);
let simMeta = null;   // { firstSeen, lastSeen, read, loved } once she has looked up
// The opening letter is only for Simran (her QR link); everyone else is welcomed as her friend.
if (isSimran) {
  $('#intro .eyebrow').textContent = 'hi Simran';
  $('#introTitle').textContent = 'Look up.';
  $('#intro .lede').textContent = 'Every light in this sky is a wish someone left for you.';
  $('#intro .sub').hidden = true;
  $('#formTitle').textContent = 'Light a lantern';
} else {
  $('#intro .eyebrow').textContent = 'welcome, Simran’s friend';
  $('#introTitle').textContent = 'Look up.';
  $('#intro .lede').textContent = 'This is Simran’s sky. Every lantern is a wish someone left for her. Read them, then light one of your own.';
  $('#enter').textContent = 'See her sky';
  $('#intro .sub').textContent = 'Shh, it’s a surprise. Please don’t tell her.';
}
document.getElementById('intro').classList.add('ready');
// readIds: wishes read during this visit (the constellation starts empty every time the page opens)
// everRead: every wish read on this device, kept so Simran's status shows her full progress
const readIds = new Set();
const everRead = new Set(mem.get('lookup-read', []));
const hearted = new Set(mem.get('lookup-hearted', []));
const updateConstellation = makeConstellation($('#constellation'), $('#constellationLabel'));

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

// hearts make a lantern glow brighter
function setLove(b, w) {
  const n = w.hearts || 0;
  b.classList.toggle('loved', n > 0);
  b.style.setProperty('--love', Math.min(1, n / 4).toFixed(2));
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
  const fresh = new Set();

  wishes.forEach((w, i) => {
    seen.add(w.id);
    let b = byId.get(w.id);
    if (!b) {
      b = makeLantern(w, i);
      byId.set(w.id, b);
      const isNew = !firstBatch && !prevIds.has(w.id);
      if (isNew) fresh.add(w.id);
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
    setLove(b, w);
  });
  for (const [id, b] of byId) if (!seen.has(id)) { b.remove(); byId.delete(id); }
  // the garden waits for the reveal on first load, so it can grow with the festival
  // if the wishes arrive after the sky is already showing (e.g. reopening the page), the festival starts now
  const lateFirst = firstBatch && revealed;
  if (revealed && !firstBatch) drawGarden(fresh, false);
  firstBatch = false;
  if (lateFirst) revealLanterns();

  updateCounts();
  els.empty.hidden = !(revealed && wishes.length === 0);
  renderList();
  updateSimStatus();
  if (els.wishCard.open && current >= 0) fillCard();
  openFromHash();
}

function drawGarden(fresh, festival) {
  renderGarden(els.garden, wishes, { hash, fresh, festival: festival && !reduceMotion, onOpen: id => openWish(wishes.findIndex(w => w.id === id)) });
}

function updateCounts() {
  const n = wishes.length;
  const read = wishes.filter(w => readIds.has(w.id)).length;
  let t = n === 1 ? '1 lantern in the sky' : `${n} lanterns in the sky`;
  if (n && read === n) t += ' · all read';
  else if (read) t += ` · ${read} read`;
  if (!isSimran && simMeta) t += ' · Simran looked up';
  els.count.textContent = t;
  updateConstellation(read, n);
  return { read, n };
}

// The first time someone visits on a device, every lantern rises up from the lake, one after another.
function revealLanterns() {
  const items = wishes.map(w => byId.get(w.id)).filter(Boolean);
  // the lanterns rise up from the lake every time the page opens
  const festival = !reduceMotion && items.length > 0;
  if (festival) {
    const span = Math.min(7, 2 + items.length * 0.35);
    items.forEach((b, i) => {
      b.style.setProperty('--rise', `${Math.round(innerHeight * (1 - parseFloat(b.style.top) / 100) + 60)}px`);
      b.style.setProperty('--rdelay', (0.4 + i * span / items.length).toFixed(2) + 's');
      b.classList.add('is-new');
      b.style.opacity = '';
      setTimeout(() => b.classList.remove('is-new'), (6 + span) * 1000);
    });
    const who = isSimran ? 'you' : 'Simran';
    setTimeout(() => toast(items.length === 1 ? `Someone lit a lantern for ${who}.` : `${items.length} people lit a lantern for ${who}.`), 1600);
  } else {
    items.forEach((b, i) => {
      const delay = reduceMotion ? 0 : Math.min(2600, 250 + i * (2400 / Math.max(items.length, 1)));
      setTimeout(() => { b.style.opacity = ''; }, delay);
    });
  }
  drawGarden(new Set(), festival);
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
  shooting.begin();
  reportSimran();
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
  fillHeart(w);
}

/* ---------------- hearts ---------------- */
function fillHeart(w) {
  const mine = hearted.has(w.id), n = w.hearts || 0;
  els.heartBtn.classList.toggle('on', mine);
  els.heartBtn.setAttribute('aria-pressed', mine);
  els.heartBtn.title = mine ? 'Tap again to take it back' : '';
  const others = n === 1 ? '1 heart' : `${n} hearts`;
  if (isSimran) els.heartLabel.textContent = mine ? 'You loved this' : 'Love this';
  else els.heartLabel.textContent = mine ? `Hearted · ${others}` : n ? `Send a heart · ${others}` : 'Send a heart';
  $('#simLoved').hidden = isSimran || !(simMeta && simMeta.loved.includes(w.id));
}

/* ---------------- letting everyone else know Simran looked up ---------------- */
let simTimer;
function reportSimran() {
  if (!isSimran || !revealed) return;
  clearTimeout(simTimer);
  simTimer = setTimeout(() => {
    const ids = new Set(wishes.map(w => w.id));
    const read = [...everRead].filter(id => ids.has(id)).length;
    store.saveSimran({ read, loved: [...hearted].filter(id => ids.has(id)) }).catch(err => console.error(err));
  }, 800);
}
function updateSimStatus() {
  const box = $('#simStatus');
  if (isSimran) { box.hidden = true; return; }
  box.hidden = false;
  if (!simMeta) { box.textContent = 'Simran hasn’t looked up yet. Her sky is waiting.'; return; }
  const when = t => new Date(t).toLocaleString(undefined, { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });
  const n = wishes.length, r = Math.min(simMeta.read, n), l = simMeta.loved.length;
  box.innerHTML = `<strong>Simran looked up</strong> on ${esc(when(simMeta.firstSeen))}.<br>`
    + `She has read ${r === n && n ? 'every wish' : `${r} of ${n} wishes`}${l ? ` and loved ${l === 1 ? 'one' : l}` : ''}.`
    + (simMeta.lastSeen - simMeta.firstSeen > 6e4 ? ` Last visit: ${esc(when(simMeta.lastSeen))}.` : '');
}
// tap to send a heart, tap again to take it back
let hearting = false;
els.heartBtn.addEventListener('click', async () => {
  const w = wishes[current];
  if (!w || hearting) return;
  const undo = hearted.has(w.id);
  const flip = on => {
    if (on) hearted.add(w.id); else hearted.delete(w.id);
    mem.set('lookup-hearted', [...hearted]);
    w.hearts = Math.max(0, (w.hearts || 0) + (on ? 1 : -1));
    fillHeart(w);
    const b = byId.get(w.id); if (b) setLove(b, w);
  };
  hearting = true;
  flip(!undo);
  if (!undo) {
    els.heartBtn.classList.remove('burst'); void els.heartBtn.offsetWidth; els.heartBtn.classList.add('burst');
    if (!mem.get('lookup-heart-hint', false)) { mem.set('lookup-heart-hint', true); toast('Heart sent. Tap it again if you want to take it back.'); }
  }
  reportSimran();
  try { await (undo ? store.unheart(w.id) : store.heart(w.id)); }
  catch (err) {
    console.error(err);
    flip(undo);
    reportSimran();
    toast(undo ? 'Couldn’t take that heart back. Try again in a moment.' : 'That heart didn’t send. Try again in a moment.');
  } finally { hearting = false; }
});
function openWish(i) {
  if (i < 0 || !wishes[i]) return;
  current = i;
  fillCard();
  const b = byId.get(wishes[i].id);
  if (b) { b.classList.remove('spot'); void b.offsetWidth; b.classList.add('spot'); }
  if (!els.wishCard.open) els.wishCard.showModal();
  history.replaceState(null, '', '#wish-' + wishes[i].id);
  if (!readIds.has(wishes[i].id)) {
    readIds.add(wishes[i].id);
    everRead.add(wishes[i].id); mem.set('lookup-read', [...everRead]);
    reportSimran();
    const { read, n } = updateCounts();
    if (read === n) {
      setTimeout(() => toast('You read every wish. Look up: there’s a monstera in the stars.'), 400);
    }
  }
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
for (const d of [els.wishCard, els.formCard, els.starCard, els.capCard]) {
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

/* ---------------- shooting star: a private wish ---------------- */
const shooting = startShootingStar(els.star, {
  still: reduceMotion,
  onFirst() {
    if (mem.get('lookup-star-hint', false)) return;
    mem.set('lookup-star-hint', true);
    toast('A shooting star! Catch it to make a wish.');
  },
  onCatch() {
    closeDrawer();
    els.starMsg.value = '';
    els.starCard.showModal();
    setTimeout(() => els.starMsg.focus(), 60);
  },
});
els.starForm.addEventListener('submit', e => {
  e.preventDefault();
  const had = els.starMsg.value.trim().length > 0;
  els.starMsg.value = '';           // never kept anywhere
  els.starCard.close();
  if (!had) return;
  const s = document.createElement('div');
  s.className = 'wish-spark';
  document.body.appendChild(s);
  setTimeout(() => s.remove(), 3200);
  toast('Your wish is with the stars now.');
});

/* ---------------- a lantern sealed for next year ---------------- */
const fmtDate = t => new Date(t).toLocaleDateString(undefined, { day: 'numeric', month: 'long', year: 'numeric' });
function nextYear() { const d = new Date(); return new Date(d.getFullYear() + 1, d.getMonth(), d.getDate()).getTime(); }
let myCaps = mem.get('lookup-capsules', []);   // [{id, openAt}]
let viewing = null;

function renderCapsules() {
  els.capsules.innerHTML = '';
  myCaps.forEach((c, i) => {
    const ready = Date.now() >= c.openAt;
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'capsule' + (ready ? ' ready' : '');
    b.style.left = `calc(${30 - i * 4}% )`;
    b.setAttribute('aria-label', ready ? 'Your lantern from last year is ready to open' : `A sealed lantern. It opens on ${fmtDate(c.openAt)}`);
    b.innerHTML = `<span class="rope"></span><span class="bob"><span class="glow"></span>${lanternSvg('lilac')}<span class="seal" aria-hidden="true"></span></span>`;
    b.addEventListener('click', () => viewCapsule(c));
    els.capsules.appendChild(b);
  });
}
function capLink(c) { return `${location.origin}${location.pathname}#capsule-${c.id}-${c.openAt}`; }

function openCapsuleForm() {
  enter(); closeDrawer();
  if (els.wishCard.open) els.wishCard.close();
  els.capForm.hidden = false; els.capView.hidden = true;
  els.capDate.textContent = fmtDate(nextYear());
  els.capCard.showModal();
  setTimeout(() => els.capMsg.focus(), 60);
}
$('#openCapsule').addEventListener('click', openCapsuleForm);
els.capMsg.addEventListener('input', () => { els.capCounter.textContent = `${els.capMsg.value.length} / ${LIMITS.message}`; els.eCap.textContent = ''; });

els.capForm.addEventListener('submit', async e => {
  e.preventDefault();
  const message = els.capMsg.value.trim().slice(0, LIMITS.message);
  if (message.length < 2) { els.eCap.textContent = 'Write a few words to your future self first.'; return els.capMsg.focus(); }
  els.capSend.disabled = true; els.capSend.textContent = 'Sealing…';
  try {
    const openAt = nextYear();
    const id = await store.addCapsule({ message, openAt });
    const c = { id, openAt };
    myCaps = [...myCaps, c]; mem.set('lookup-capsules', myCaps);
    els.capMsg.value = ''; els.capCounter.textContent = `0 / ${LIMITS.message}`;
    renderCapsules();
    viewCapsule(c, true);
  } catch (err) {
    console.error(err);
    els.eCap.textContent = 'It didn’t seal. Check your connection and try again.';
  } finally {
    els.capSend.disabled = false; els.capSend.textContent = 'Seal it for a year';
  }
});

async function viewCapsule(c, justSealed = false) {
  enter();
  viewing = c;
  els.capForm.hidden = true; els.capView.hidden = false;
  const head = $('#capViewHead'), text = $('#capViewText'), sub = $('#capViewSub');
  const days = Math.ceil((c.openAt - Date.now()) / 864e5);
  $('#capKeep').hidden = false;
  $('#capView .card-lantern').classList.toggle('sealed', days > 0);
  if (days > 0) {
    head.textContent = justSealed ? 'sealed' : 'still sealed';
    text.hidden = true;
    sub.textContent = `It opens on ${fmtDate(c.openAt)}. ${days === 1 ? 'One more day' : days + ' days to go'}.` + (justSealed ? ' It’s waiting by the lake.' : '');
  } else {
    head.textContent = 'from you, a year ago';
    text.hidden = false; text.textContent = 'Opening…'; sub.textContent = '';
    try {
      const x = await store.getCapsule(c.id);
      text.textContent = x.message;
      sub.textContent = x.createdAt ? `Written on ${fmtDate(x.createdAt)}` : '';
      $('#capKeep').hidden = true;
    } catch (err) {
      console.error(err);
      text.textContent = 'This lantern couldn’t be opened right now. Try again in a little while.';
    }
  }
  if (!els.capCard.open) els.capCard.showModal();
}
$('#capCopy').addEventListener('click', async () => {
  if (!viewing) return;
  try { await navigator.clipboard.writeText(capLink(viewing)); toast('Capsule link copied. Keep it somewhere safe.'); }
  catch { prompt('Keep this link', capLink(viewing)); }
});
function capsuleFromHash() {
  const m = location.hash.match(/^#capsule-([A-Za-z0-9-]+)-(\d{12,14})$/);
  if (!m) return false;
  const c = { id: m[1], openAt: +m[2] };
  if (!myCaps.some(x => x.id === c.id)) { myCaps = [...myCaps, c]; mem.set('lookup-capsules', myCaps); }
  renderCapsules();
  history.replaceState(null, '', location.pathname + location.search);
  viewCapsule(c);
  return true;
}
renderCapsules();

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
addEventListener('resize', () => { clearTimeout(rz); rz = setTimeout(() => { wishes.forEach((w, i) => { const b = byId.get(w.id); if (b) place(b, i); }); if (revealed) drawGarden(new Set(), false); }, 150); });

/* ---------------- start ---------------- */
const store = await createStore();
if (store.mode === 'preview') els.previewNote.hidden = false;
store.watchSimran(m => {
  simMeta = m;
  updateSimStatus();
  if (wishes.length) updateCounts();
  if (els.wishCard.open && current >= 0) fillCard();
});
store.subscribe(render, err => { console.error(err); toast('Couldn’t reach the sky right now. Try refreshing.'); });
if (location.hash.startsWith('#capsule-')) skipIntro = true;
if (skipIntro) { els.intro.style.transition = 'none'; enter(); }
capsuleFromHash();
