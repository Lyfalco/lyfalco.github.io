// Firebase web uygulaması yapılandırması (okeymasa-8a27c, "Yuzbirlik Web").
// Bu değerler gizli değildir: tarayıcıda zaten görünür; güvenliği veritabanı kuralları sağlar.
// Web uygulaması 22.12 kaydedildi; yetkili alan adları: localhost, lyfalco.github.io.
export const firebaseConfig = {
  apiKey: 'AIzaSyDWC1hWvNNMVKLTtK99XlerE_il9sKZeCk',
  authDomain: 'okeymasa-8a27c.firebaseapp.com',
  databaseURL: 'https://okeymasa-8a27c-default-rtdb.europe-west1.firebasedatabase.app',
  projectId: 'okeymasa-8a27c',
  storageBucket: 'okeymasa-8a27c.firebasestorage.app',
  messagingSenderId: '804762606138',
  appId: '1:804762606138:web:b54a4a4c00ccf3d1403303',
};
export const configured = () => !!(firebaseConfig.apiKey && firebaseConfig.appId);
