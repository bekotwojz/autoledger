// Örnek veriler: uygulamayı deneyenler boş ekran görmesin diye ilk açılışta yüklenir.
// Tarihler bugüne göre hesaplanır; tüm kimlikler "demo_" ile başlar. Seçenekler'den silinebilir.

const day = (ago) => { const d = new Date(); d.setDate(d.getDate() - ago); d.setMinutes(d.getMinutes() - d.getTimezoneOffset()); return d.toISOString().slice(0, 10); };

function carImg(brand, model, c1, c2, w, h) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 640 400">
<defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${c1}"/><stop offset="1" stop-color="${c2}"/></linearGradient></defs>
<rect width="640" height="400" fill="url(#g)"/>
<path d="M90 270 L130 200 Q150 170 190 165 L300 150 Q340 148 380 170 L450 205 Q520 212 550 240 L555 270 Z" fill="rgba(0,0,0,.35)"/>
<path d="M200 172 L300 158 Q335 157 365 175 L410 202 L180 205 Z" fill="rgba(255,255,255,.25)"/>
<circle cx="180" cy="275" r="38" fill="#111"/><circle cx="180" cy="275" r="16" fill="#777"/>
<circle cx="470" cy="275" r="38" fill="#111"/><circle cx="470" cy="275" r="16" fill="#777"/>
<text x="320" y="78" text-anchor="middle" font-family="Arial, sans-serif" font-weight="700" font-size="44" fill="#fff" letter-spacing="3">${brand.toUpperCase()}</text>
<text x="320" y="116" text-anchor="middle" font-family="Arial, sans-serif" font-size="28" fill="rgba(255,255,255,.85)">${model}</text>
</svg>`;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

let n = 0;
const op = (title, desc, amount, ago) => ({ id: `demo_op${++n}`, title, desc, amount, date: day(ago) });

const VEHICLES = [
  { id: 'demo_v1', plate: '34 KLM 482', brand: 'Volkswagen', model: 'Passat', engine: '1.6 TDI', pack: 'Comfortline', year: '2019', buyPrice: 1250000, buyAgo: 70,
    sellPrice: 1365000, sellAgo: 33, notes: 'Sağ arka çamurluk boyalı, tramer 18.000 ₺.', colors: ['#1d3557', '#457b9d'],
    ops: [op('Ekspertiz', 'Tam ekspertiz raporu', 3500, 70), op('Boya / kaporta', 'Sağ arka çamurluk boya', 14000, 63), op('Yıkama / detay', 'Pasta cila + iç temizlik', 2500, 52), op('İlan', 'İlan sitesi vitrin 2 hafta', 1800, 51)] },
  { id: 'demo_v2', plate: '06 BRS 117', brand: 'Renault', model: 'Clio', engine: '1.0 TCe', pack: 'Joy', year: '2021', buyPrice: 735000, buyAgo: 57,
    sellPrice: 812000, sellAgo: 8, colors: ['#c1121f', '#780000'],
    ops: [op('Bakım', 'Yağ + filtre değişimi', 4200, 54), op('Lastik', '4 adet kış lastiği', 11500, 29), op('Noter', 'Satış devri noter ücreti', 2100, 8)] },
  { id: 'demo_v3', plate: '35 FDR 903', brand: 'Fiat', model: 'Egea', engine: '1.3 Multijet', pack: 'Urban', year: '2018', buyPrice: 545000, buyAgo: 82,
    sellPrice: 538000, sellAgo: 16, notes: 'Uzun süre satılmadı, zararına çıkarıldı.', colors: ['#495057', '#212529'],
    ops: [op('Parça', 'Ön fren balata + disk', 6800, 67), op('İlan', 'İlan sitesi doping', 1500, 40)] },
  { id: 'demo_v4', plate: '16 TYT 216', brand: 'Toyota', model: 'Corolla', engine: '1.5 VVT-i', pack: 'Vision', year: '2020', buyPrice: 905000, buyAgo: 19,
    colors: ['#e9ecef', '#6c757d'], ops: [op('Ekspertiz', 'Tam ekspertiz', 3500, 19), op('Bakım', 'Periyodik bakım', 5600, 9)] },
  { id: 'demo_v5', plate: '34 HND 750', brand: 'Hyundai', model: 'i20', engine: '1.4 MPI', pack: 'Style', year: '2022', buyPrice: 820000, buyAgo: 10,
    colors: ['#0077b6', '#023e8a'], ops: [op('Yıkama / detay', 'Detaylı iç-dış temizlik', 2000, 7)] },
  { id: 'demo_v6', plate: '41 BMW 320', brand: 'BMW', model: '3 Serisi', engine: '320i', pack: 'M Sport', year: '2017', buyPrice: 1680000, buyAgo: 3,
    notes: 'Kaput boyalı, değişen yok.', colors: ['#14213d', '#000000'], ops: [] },
];

const EXPENSES = [
  { id: 'demo_g1', title: 'Kira', desc: 'Otopark / galeri kirası', amount: 8000, ago: 71 },
  { id: 'demo_g2', title: 'İlan', desc: 'Aylık galeri mağaza paketi', amount: 3500, ago: 69 },
  { id: 'demo_g3', title: 'Kira', desc: 'Otopark / galeri kirası', amount: 8000, ago: 40 },
  { id: 'demo_g4', title: 'İlan', desc: 'Aylık galeri mağaza paketi', amount: 3500, ago: 38 },
  { id: 'demo_g5', title: 'Yakıt', desc: 'Araç teslimleri için yakıt', amount: 2400, ago: 24 },
  { id: 'demo_g6', title: 'Kira', desc: 'Otopark / galeri kirası', amount: 8000, ago: 10 },
  { id: 'demo_g7', title: 'İlan', desc: 'Aylık galeri mağaza paketi', amount: 3500, ago: 8 },
  { id: 'demo_g8', title: 'Fatura', desc: 'Elektrik + internet', amount: 1350, ago: 5 },
];

/** Örnek verileri yazar. api: { doc, setDoc, db } */
export async function loadDemo({ db, doc, setDoc }) {
  const now = { seconds: Date.now() / 1000 };
  for (const v of VEHICLES) {
    const { id, colors, buyAgo, sellAgo, ...d } = v;
    const sold = sellAgo !== undefined;
    await setDoc(doc(db, 'vehicles', id), {
      ...d, trim: `${d.engine} ${d.pack}`, buyDate: day(buyAgo), status: sold ? 'sold' : 'stock',
      sellPrice: sold ? d.sellPrice : null, sellDate: sold ? day(sellAgo) : null, notes: d.notes || '',
      thumb: carImg(d.brand, d.model, colors[0], colors[1], 360, 225), demo: true, createdAt: now, updatedAt: now,
    });
    await setDoc(doc(db, 'photos', id), { data: carImg(d.brand, d.model, colors[0], colors[1], 1280, 800) });
  }
  for (const e of EXPENSES) {
    const { id, ago, ...d } = e;
    await setDoc(doc(db, 'expenses', id), { ...d, date: day(ago), demo: true, createdAt: now });
  }
}

/** "demo_" ile başlayan tüm kayıtları siler; kullanıcının kendi kayıtlarına dokunmaz. */
export async function clearDemo({ db, doc, deleteDoc, ids }) {
  for (const c of ['vehicles', 'photos', 'expenses']) {
    for (const id of ids(c).filter((x) => x.startsWith('demo_'))) await deleteDoc(doc(db, c, id));
  }
}
