// Uygulama ayarları — kendi kurulumuna göre değiştir.
export const APP = {
  name: 'AutoLedger',
  // Kilit ekranı parolası (4 hane). NOT: Bu bir gizlilik kilidi, güvenlik önlemi değildir;
  // gerçek koruma için Firebase Authentication + Firestore kuralları kullanılmalı (README'ye bak).
  pin: '1234',
  autoLockMin: 5, // uygulama arka planda bu kadar dakika kalırsa tekrar kilitlenir
  author: { name: 'Berkay', url: 'https://instagram.com/berkayzngn11' },
};
