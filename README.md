<div align="center">

<img src="public/icon.svg" width="88" alt="AutoLedger logo">

# AutoLedger

### 🚗 Araç alım-satımı için mobil işletme defteri

*A mobile-first ledger for small used-car dealers — vehicles, costs, profit and PDF reports in one installable web app.*

![Vanilla JS](https://img.shields.io/badge/Vanilla_JS-ES_Modules-F7DF1E?style=for-the-badge&logo=javascript&logoColor=black)
![PWA](https://img.shields.io/badge/PWA-Installable-5A0FC8?style=for-the-badge&logo=pwa&logoColor=white)
![IndexedDB](https://img.shields.io/badge/IndexedDB-Offline_first-0A84FF?style=for-the-badge&logo=databricks&logoColor=white)
![PDF](https://img.shields.io/badge/PDF-Share_to_WhatsApp-25D366?style=for-the-badge&logo=whatsapp&logoColor=white)
![No build](https://img.shields.io/badge/Build_step-None-FFC400?style=for-the-badge)

<img src="docs/linkedin-cover.png" alt="AutoLedger" width="100%">

</div>

> [!TIP]
> **Örnek PIN: `1234`** — Uygulama ilk açılışta örnek araç ve giderlerle gelir, böylece hemen deneyebilirsin.
> Örnek verileri **Seçenekler** ekranından tek dokunuşla silebilir ya da yeniden yükleyebilirsin.

---

## 📱 Ekran görüntüleri

<table>
  <tr>
    <th>🏠 Anasayfa</th><th>🚙 Araçlar</th><th>🔎 Araç detayı</th>
  </tr>
  <tr>
    <td><img src="docs/screenshots/02-home.png" width="240" alt="Anasayfa"></td>
    <td><img src="docs/screenshots/03-vehicles.png" width="240" alt="Araç listesi"></td>
    <td><img src="docs/screenshots/04-vehicle-detail.png" width="240" alt="Araç detayı"></td>
  </tr>
  <tr>
    <th>➕ Araç ekle</th><th>🔧 Masraf (işlem) ekle</th><th>🏷️ Satıldı</th>
  </tr>
  <tr>
    <td><img src="docs/screenshots/05-add-vehicle.png" width="240" alt="Araç ekleme"></td>
    <td><img src="docs/screenshots/06-add-cost.png" width="240" alt="İşlem ekleme"></td>
    <td><img src="docs/screenshots/07-mark-sold.png" width="240" alt="Satış ve kâr"></td>
  </tr>
  <tr>
    <th>📊 Raporlar</th><th>📄 Rapor (PDF)</th><th>🧾 Müşteri raporu</th>
  </tr>
  <tr>
    <td><img src="docs/screenshots/10-reports.png" width="240" alt="Raporlar"></td>
    <td><img src="docs/screenshots/11-report-pdf.png" width="240" alt="Rapor önizleme"></td>
    <td><img src="docs/screenshots/12-customer-report.png" width="240" alt="Müşteri raporu"></td>
  </tr>
  <tr>
    <th>🔐 Kilit ekranı</th><th>💸 Giderler</th><th>⚙️ Seçenekler</th>
  </tr>
  <tr>
    <td><img src="docs/screenshots/01-lock.png" width="240" alt="Kilit ekranı"></td>
    <td><img src="docs/screenshots/09-expenses.png" width="240" alt="Giderler"></td>
    <td><img src="docs/screenshots/13-settings.png" width="240" alt="Seçenekler"></td>
  </tr>
</table>

## ✨ Özellikler

| | Özellik | Ne yapar? |
|:-:|---|---|
| 🚙 | **Araç kaydı** | Plaka (yazarken `34 EPC 939` biçimine girer), marka → model → **motor** → **paket** açılır menüleri, yıl, fotoğraf, alış fiyatı |
| 🔧 | **Araca özel masraflar** | Ekspertiz, boya, lastik… başlık, açıklama, bedel. Kısayol butonları düzenlenebilir |
| 🏷️ | **Satış ve kâr** | Satış fiyatı girilince kâr/zarar anında hesaplanır: *“+59.200 ₺ kâr ile satıldı”* |
| 🗂️ | **Garaj / Satılan** | Sekmeler, arama, *“10 gündür garajda”* sayacı |
| 💸 | **Genel giderler** | Kira, ilan, yakıt, fatura gibi işletme giderleri |
| 🏠 | **Anasayfa** | Garaj ve satılan sayısı, bu ayın net kârı ve gideri, kısayollar, son hareketler |
| 📊 | **Raporlar** | Aylık / yıllık gelir-gider. Gelir = satış − alış, gider = masraflar + genel giderler |
| 📄 | **PDF paylaşımı** | Dönem raporu, araç raporu ve **fiyatsız müşteri raporu** A4 PDF olur, telefonun paylaşım menüsüyle WhatsApp'a gider |
| 🔐 | **PIN kilidi** | Arka planda bekleyince kendiliğinden kilitlenir |
| 📴 | **Çevrimdışı** | Tüm veriler cihazda (IndexedDB) tutulur; internet ve hesap gerekmez, ana ekrana eklenebilir |

## 🛠️ Teknoloji

<table>
  <tr><td>🟨 <b>Vanilla JavaScript</b></td><td>ES modules, framework yok, <b>derleme adımı yok</b></td></tr>
  <tr><td>🟦 <b>IndexedDB</b></td><td>Cihazda kalıcı veri, uygulama tamamen çevrimdışı çalışır</td></tr>
  <tr><td>🟪 <b>PWA</b></td><td>Manifest + ikonlar, telefonda uygulama gibi açılır</td></tr>
  <tr><td>🟩 <b>html2canvas + jsPDF</b></td><td>Raporu A4 PDF'e çevirir, Web Share API ile paylaşır</td></tr>
  <tr><td>🟧 <b>Canvas</b></td><td>Fotoğraflar tarayıcıda küçültülüp sıkıştırılır</td></tr>
  <tr><td>⬛ <b>CSS</b></td><td>Koyu tema, keskin hatlar — Chakra Petch + Barlow Semi Condensed</td></tr>
</table>

```
public/
├── index.html      giriş sayfası
├── app.js          uygulama: durum, ekranlar, olaylar
├── db.js           yerel veritabanı (IndexedDB)
├── demo.js         örnek araçlar ve giderler
├── config.js       uygulama adı, PIN, imza
├── brands.js       marka → model listesi
├── specs.js        marka/model → motor ve paket listesi
├── pdf.js          rapor → PDF → paylaş
└── style.css       tema
tools/
└── make-icons.js   PNG uygulama ikonlarını üretir (bağımlılıksız)
docs/
├── screenshots/    ekran görüntüleri
└── linkedin-cover.png
```

## 🚀 Çalıştırma

ES modules kullandığı için dosyayı çift tıklayarak değil, basit bir yerel sunucuyla açman gerekir:

```bash
npx serve public
```

Ardından tarayıcıda gösterilen adresi aç ve **`1234`** ile giriş yap. Telefondan denemek için aynı Wi-Fi'daki bilgisayarın adresini aç, sonra *“Ana ekrana ekle”*.

> [!NOTE]
> PIN'i ve uygulama adını `public/config.js` içinden değiştirebilirsin. Kendi PIN'ini koyduğunda kilit ekranındaki ipucunu kapatmak için `pinHint: false` yap.

> [!IMPORTANT]
> Veriler yalnızca kullanılan cihazın tarayıcısında saklanır. Tarayıcı verileri temizlenirse kayıtlar da silinir.

---

<div align="center">

Developed by **Berkay** · 🟡 AutoLedger

</div>
