// Firebase JS SDK (resmî modüller, gstatic). Yalnız yapılandırma doluysa yüklenir.
import { firebaseConfig, configured } from './config.js';

const V = '10.14.1';
const base = `https://www.gstatic.com/firebasejs/${V}`;
let ready = null;

export function fb() {
  if (!configured()) return Promise.reject(new Error('Firebase web yapılandırması yok'));
  if (!ready) {
    ready = (async () => {
      const [app, auth, db, fs] = await Promise.all([
        import(`${base}/firebase-app.js`), import(`${base}/firebase-auth.js`),
        import(`${base}/firebase-database.js`), import(`${base}/firebase-firestore.js`),
      ]);
      const a = app.initializeApp(firebaseConfig);
      const F = fs.getFirestore(a), T = db.getDatabase(a), U = auth.getAuth(a);
      // yalnız yerel deneme: ?emu=1 → bu Mac'teki Firebase kopyası (firebase emulators:start)
      if (location.hostname === 'localhost' && new URLSearchParams(location.search).get('emu')) {
        auth.connectAuthEmulator(U, 'http://localhost:9099', { disableWarnings: true }); fs.connectFirestoreEmulator(F, 'localhost', 8181); db.connectDatabaseEmulator(T, 'localhost', 9100);
      }
      return { app: a, A: auth, D: db, F: fs, auth: U, db: T, fs: F };
    })();
  }
  return ready;
}
