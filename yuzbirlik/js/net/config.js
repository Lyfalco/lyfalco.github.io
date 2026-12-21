// Firebase web uygulaması yapılandırması (okeymasa-8a27c, "Yuzbirlik Web").
// Bu değerler gizli değildir: tarayıcıda zaten görünür; güvenliği veritabanı kuralları sağlar.
// Web uygulaması Firebase konsolunda kaydedilince appId ve apiKey buraya yazılır.
export const firebaseConfig = {
  apiKey: '',
  authDomain: 'okeymasa-8a27c.firebaseapp.com',
  databaseURL: 'https://okeymasa-8a27c-default-rtdb.europe-west1.firebasedatabase.app',
  projectId: 'okeymasa-8a27c',
  storageBucket: 'okeymasa-8a27c.firebasestorage.app',
  messagingSenderId: '804762606138',
  appId: '',
};
export const configured = () => !!(firebaseConfig.apiKey && firebaseConfig.appId);
