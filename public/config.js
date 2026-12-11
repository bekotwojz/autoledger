// Uygulama ayarları — kendi kullanımına göre değiştir.
export const APP = {
  name: 'AutoLedger',
  // Kilit ekranı parolası (4 hane). Örnek PIN: 1234.
  // Not: Bu bir ekran kilidi; veriler yalnızca bu cihazın tarayıcısında saklanır.
  pin: '1234',
  pinHint: true,        // kilit ekranında "Örnek PIN: 1234" yazsın (kendi PIN'ini koyunca false yap)
  demoOnFirstRun: true, // ilk açılışta örnek araç ve giderleri yükle
  autoLockMin: 5,       // uygulama arka planda bu kadar dakika kalırsa tekrar kilitlenir
  author: { name: 'Berkay', url: 'https://instagram.com/berkayzngn11' },
};
