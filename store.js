import { firebaseConfig } from './firebase-config.js';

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
  return {
    mode: 'live',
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
  const all = () => [...SAMPLES, ...read()];
  const emit = () => listeners.forEach(fn => fn(all()));
  return {
    mode: 'preview',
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
