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
      return { app: a, A: auth, D: db, F: fs, auth: auth.getAuth(a), db: db.getDatabase(a), fs: fs.getFirestore(a) };
    })();
  }
  return ready;
}
