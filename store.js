import { firebaseConfig } from './firebase-config.js?v=6';

export const LIMITS = { name: 40, message: 1000 };
export const COLOURS = ['amber', 'rose', 'peach', 'gold', 'lilac', 'mint'];

export async function createStore() {
  // ?preview keeps everything in this browser, for trying things without touching the real sky
  const preview = new URLSearchParams(location.search).has('preview');
  if (!preview && firebaseConfig && firebaseConfig.projectId) {
    try { return await firebaseStore(firebaseConfig); }
    catch (err) { console.error('Firebase failed to load, using preview mode', err); }
  }
  return localStore();
}

async function firebaseStore(cfg) {
  const V = '10.12.2';
  const { initializeApp } = await import(`https://www.gstatic.com/firebasejs/${V}/firebase-app.js`);
  const fs = await import(`https://www.gstatic.com/firebasejs/${V}/firebase-firestore.js`);
  const db = fs.getFirestore(initializeApp(cfg));
  const col = fs.collection(db, 'wishes');
  const caps = fs.collection(db, 'capsules');
  const simDoc = fs.doc(db, 'meta', 'simran');
  return {
    mode: 'live',
    // when Simran opened her sky, how much she has read, which wishes she loved
    watchSimran(cb) {
      return fs.onSnapshot(simDoc, s => {
        if (!s.exists()) return cb(null);
        const x = s.data({ serverTimestamps: 'estimate' });
        cb({
          firstSeen: x.firstSeen ? x.firstSeen.toMillis() : Date.now(),
          lastSeen: x.lastSeen ? x.lastSeen.toMillis() : Date.now(),
          read: Number(x.read) || 0,
          loved: Array.isArray(x.loved) ? x.loved.map(String) : [],
        });
      }, () => cb(null));
    },
    async saveSimran({ read, loved }) {
      const body = { lastSeen: fs.serverTimestamp(), read, loved };
      try { await fs.updateDoc(simDoc, body); }
      catch (err) {
        if (err.code !== 'not-found') throw err;
        await fs.setDoc(simDoc, { ...body, firstSeen: fs.serverTimestamp() });
      }
    },
    async heart(id) {
      await fs.updateDoc(fs.doc(db, 'wishes', id), { hearts: fs.increment(1) });
    },
    async unheart(id) {
      await fs.updateDoc(fs.doc(db, 'wishes', id), { hearts: fs.increment(-1) });
    },
    async addCapsule({ message, openAt }) {
      const ref = await fs.addDoc(caps, { message, openAt: fs.Timestamp.fromMillis(openAt), createdAt: fs.serverTimestamp() });
      return ref.id;
    },
    // the rules refuse to hand the note over until its date, so a locked one throws
    async getCapsule(id) {
      const snap = await fs.getDoc(fs.doc(db, 'capsules', id));
      if (!snap.exists()) throw new Error('missing');
      const x = snap.data();
      return { message: String(x.message || ''), openAt: x.openAt.toMillis(), createdAt: x.createdAt ? x.createdAt.toMillis() : 0 };
    },
    subscribe(onWishes, onError) {
      const q = fs.query(col, fs.orderBy('createdAt', 'asc'), fs.limit(2000));
      return fs.onSnapshot(q, snap => {
        onWishes(snap.docs.map(d => {
          const x = d.data({ serverTimestamps: 'estimate' });
          return {
            id: d.id,
            name: String(x.name || ''),
            message: String(x.message || ''),
            color: COLOURS.includes(x.color) ? x.color : 'amber',
            hearts: Math.max(0, Number(x.hearts) || 0),
            createdAt: x.createdAt && x.createdAt.toMillis ? x.createdAt.toMillis() : Date.now(),
          };
        }));
      }, onError);
    },
    async add(w) {
      const ref = await fs.addDoc(col, {
        name: w.name, message: w.message, color: w.color, createdAt: fs.serverTimestamp(),
      });
      return ref.id;
    },
  };
}

function localStore() {
  const KEY = 'lookup-simran-wishes';
  const listeners = new Set();
  const read = () => { try { return JSON.parse(localStorage.getItem(KEY)) || []; } catch { return []; } };
  const write = list => { try { localStorage.setItem(KEY, JSON.stringify(list)); } catch {} };
  const load = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) || d; } catch { return d; } };
  const save = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} };
  const all = () => { const h = load('lookup-preview-hearts', {}); return [...SAMPLES, ...read()].map(w => ({ ...w, hearts: h[w.id] || 0 })); };
  const emit = () => listeners.forEach(fn => fn(all()));
  const simListeners = new Set();
  return {
    mode: 'preview',
    watchSimran(cb) { simListeners.add(cb); cb(load('lookup-preview-simran', null)); return () => simListeners.delete(cb); },
    async saveSimran({ read, loved }) {
      const old = load('lookup-preview-simran', null);
      const m = { firstSeen: old ? old.firstSeen : Date.now(), lastSeen: Date.now(), read, loved };
      save('lookup-preview-simran', m);
      simListeners.forEach(fn => fn(m));
    },
    async heart(id) { const h = load('lookup-preview-hearts', {}); h[id] = (h[id] || 0) + 1; save('lookup-preview-hearts', h); emit(); },
    async unheart(id) { const h = load('lookup-preview-hearts', {}); h[id] = Math.max(0, (h[id] || 0) - 1); save('lookup-preview-hearts', h); emit(); },
    async addCapsule({ message, openAt }) {
      const id = 'cap-' + Date.now().toString(36);
      const all = load('lookup-preview-capsules', {}); all[id] = { message, openAt, createdAt: Date.now() }; save('lookup-preview-capsules', all);
      return id;
    },
    async getCapsule(id) {
      const c = load('lookup-preview-capsules', {})[id];
      if (!c) throw new Error('missing');
      if (Date.now() < c.openAt) throw new Error('locked');
      return c;
    },
    subscribe(onWishes) { listeners.add(onWishes); onWishes(all()); return () => listeners.delete(onWishes); },
    async add(w) {
      const item = { ...w, id: 'local-' + Date.now().toString(36), createdAt: Date.now() };
      write([...read(), item]);
      emit();
      return item.id;
    },
  };
}

// Only shown in preview mode, so the sky isn't empty while you look around.
const day = 864e5, t0 = Date.now() - 9 * day;
const SAMPLES = [
  ['Aanya', 'May every plant you touch grow wild and green, and may you never overwater a cactus again.', 'mint'],
  ['Rohan', 'Wishing you a year so good it makes the sky jealous.', 'gold'],
  ['Meera', 'To late-night chai and endless laughs. Never change.', 'rose'],
  ['Kabir', 'Hope all your dreams come true, especially the slightly ridiculous ones.', 'amber'],
  ['Isha', 'May your room always smell like rain and fresh soil.', 'lilac'],
  ['Dev', 'Here is to new cities, new adventures, and the same old you.', 'peach'],
  ['Tara', 'You make every space feel like home. I wish you that same warmth back, always.', 'amber'],
  ['Neel', 'More sunny windowsills and fewer Monday mornings.', 'gold'],
  ['Zoya', 'May your monstera finally split its leaves this year.', 'mint'],
  ['Arjun', 'Wishing you calm mornings, brave days, and cozy nights.', 'rose'],
  ['Pia', 'I hope you know how loved you are.', 'peach'],
].map(([name, message, color], i) => ({ id: 'sample-' + i, name, message, color, createdAt: t0 + i * 0.8 * day }));
