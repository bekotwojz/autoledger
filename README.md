# AutoLedger

**Araç alım-satımı yapanlar için mobil öncelikli işletme defteri.**
A mobile-first ledger for small used-car dealers: vehicles, per-car costs, sales profit, general expenses and monthly reports — in one installable web app.

> 🇹🇷 Arayüz Türkçedir (₺, Türk plakası, Türkiye pazarındaki marka/modeller). · UI is in Turkish.

---

## Özellikler / Features

- **Araçlar:** plaka, marka/model/yıl, motor ve paket açılır menüleri (markaya göre modeller, modele göre motor/paket), fotoğraf, alış fiyatı ve tarihi. Sekmeler: Tümü · Garaj · Satılan.
- **Araca özel işlemler:** ekspertiz, boya, lastik… başlık, açıklama ve bedel ile. Kısayol butonları Seçenekler'den düzenlenir.
- **Satış:** satış fiyatı girilince kâr/zarar otomatik hesaplanır ("+59.200 ₺ kâr ile satıldı"). Garajda kalınan gün sayısı tutulur.
- **Genel giderler:** kira, ilan, yakıt gibi işletme giderleri.
- **Anasayfa:** garajdaki ve satılan araç sayısı, bu ayın net kârı ve toplam gideri, kısayollar, son hareketler.
- **Raporlar:** aylık/yıllık gelir-gider. Gelir = satış − alış; gider = araç işlemleri + genel giderler; net = gerçek kâr.
- **PDF paylaşımı:** dönem raporu, araç raporu ve fiyatsız **müşteri raporu** A4 PDF olarak oluşturulur ve telefonun paylaşım menüsüyle (WhatsApp vb.) gönderilir.
- **PIN kilidi**, arka planda kalınca otomatik kilitlenme.
- **Çevrimdışı çalışır** (Firestore yerel önbellek), ana ekrana eklenebilir (PWA).

## Teknoloji / Stack

- Vanilla JavaScript (ES modules), **derleme adımı yok** — no build step, no framework
- Firebase **Firestore** (persistent local cache) + Firebase **Hosting**
- PDF: html2canvas + jsPDF (ilk kullanımda CDN'den yüklenir)
- Fotoğraflar tarayıcıda sıkıştırılır (canvas → JPEG), Firestore'da saklanır — Storage gerekmez

```
public/
  index.html          giriş sayfası
  app.js              uygulama: durum, görünümler, olaylar
  style.css           tema (koyu, keskin hatlar; Chakra Petch + Barlow Semi Condensed)
  config.js           uygulama adı, PIN, imza
  brands.js           marka → model listesi
  specs.js            marka/model → motor ve paket listesi
  pdf.js              rapor → PDF → paylaş
  firebase-config.example.js
firestore.rules       veri doğrulama kuralları
tools/
  sample-data.js      demo verisi ekle / sil
  make-icons.js       PNG uygulama ikonlarını üret (bağımlılıksız)
```

## Kurulum / Setup

1. Firebase Console'da bir proje oluştur, **Firestore**'u aç ve bir **Web uygulaması** ekle.
2. Yapılandırmayı kopyala:
   ```bash
   cp public/firebase-config.example.js public/firebase-config.js   # değerleri doldur
   ```
3. `.firebaserc` içindeki `YOUR_PROJECT_ID` değerini kendi proje kimliğinle değiştir.
4. `public/config.js` içinden uygulama adını ve **PIN**'i ayarla.
5. Yayınla:
   ```bash
   npm install -g firebase-tools
   firebase login
   firebase deploy
   ```
6. (İsteğe bağlı) Demo verisi: `node tools/sample-data.js add` — silmek için `remove`.

Yerelde denemek için `public/` klasörünü herhangi bir statik sunucuyla açman yeterli (ör. `npx serve public`).

## Güvenlik notu / Security note

Bu proje **tek kullanıcılı, kişisel bir defter** olarak tasarlandı: giriş sistemi yoktur ve PIN yalnızca ekran kilididir.
Firestore kuralları veri biçimini doğrular ama okumayı herkese açık bırakır. Uygulama adresini paylaşacaksan ya da birden fazla kişi kullanacaksa **Firebase Authentication** ekleyip kuralları `request.auth != null` (veya kullanıcıya özel) olacak şekilde sıkılaştır.

---

Developed by **Berkay**
