// Demo verisi: Firestore'a REST ile 6 araç + 8 gider yazar ya da siler.
// Tüm belgelerin kimliği "ornek_" ile başlar ve sample: true alanı taşır; gerçek kayıtlara dokunmaz.
// Kullanım: node tools/sample-data.js add|remove   (proje: .firebaserc "default" ya da PROJECT_ID ortam değişkeni)
const fsx = require('fs'); const pathx = require('path');
const PROJECT = process.env.PROJECT_ID || JSON.parse(fsx.readFileSync(pathx.join(__dirname, '..', '.firebaserc'), 'utf8')).projects.default;
if (!PROJECT || PROJECT === 'YOUR_PROJECT_ID') { console.error('Önce .firebaserc içine proje kimliğini yaz ya da PROJECT_ID ver.'); process.exit(1); }
const BASE = `https://firestore.googleapis.com/v1/projects/${PROJECT}/databases/(default)/documents`;

const val = (v) => {
  if (v === null || v === undefined) return { nullValue: null };
  if (typeof v === 'boolean') return { booleanValue: v };
  if (typeof v === 'number') return Number.isInteger(v) ? { integerValue: String(v) } : { doubleValue: v };
  if (v instanceof Date) return { timestampValue: v.toISOString() };
  if (Array.isArray(v)) return { arrayValue: { values: v.map(val) } };
  if (typeof v === 'object') return { mapValue: { fields: fields(v) } };
  return { stringValue: String(v) };
};
const fields = (o) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, val(v)]));

function carSvg(brand, model, c1, c2, w, h) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 640 400">
<defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${c1}"/><stop offset="1" stop-color="${c2}"/></linearGradient></defs>
<rect width="640" height="400" fill="url(#g)"/>
<path d="M90 270 L130 200 Q150 170 190 165 L300 150 Q340 148 380 170 L450 205 Q520 212 550 240 L555 270 Z" fill="rgba(0,0,0,.35)"/>
<path d="M200 172 L300 158 Q335 157 365 175 L410 202 L180 205 Z" fill="rgba(255,255,255,.25)"/>
<circle cx="180" cy="275" r="38" fill="#111"/><circle cx="180" cy="275" r="16" fill="#777"/>
<circle cx="470" cy="275" r="38" fill="#111"/><circle cx="470" cy="275" r="16" fill="#777"/>
<text x="320" y="78" text-anchor="middle" font-family="Arial, sans-serif" font-weight="700" font-size="44" fill="#fff" letter-spacing="3">${brand.toUpperCase()}</text>
<text x="320" y="116" text-anchor="middle" font-family="Arial, sans-serif" font-size="28" fill="rgba(255,255,255,.85)">${model}</text>
<text x="600" y="380" text-anchor="end" font-family="Arial, sans-serif" font-size="16" fill="rgba(255,255,255,.6)">ÖRNEK GÖRSEL</text>
</svg>`;
  return `data:image/svg+xml;base64,${Buffer.from(svg).toString('base64')}`;
}

let opN = 0;
const op = (title, desc, amount, date) => ({ id: `ornek_op${++opN}`, title, desc, amount, date });

const vehicles = [
  { id: 'ornek_v1', plate: '34 KLM 482', brand: 'Volkswagen', model: 'Passat', engine: '1.6 TDI', pack: 'Comfortline', trim: '1.6 TDI Comfortline', year: '2019', buyPrice: 1250000, buyDate: '2026-10-02',
    status: 'sold', sellPrice: 1365000, sellDate: '2026-11-08', notes: 'Sağ arka çamurluk boyalı, tramer 18.000 ₺.', colors: ['#1d3557', '#457b9d'],
    ops: [op('Ekspertiz', 'Tam ekspertiz raporu', 3500, '2026-10-02'), op('Boya / kaporta', 'Sağ arka çamurluk boya', 14000, '2026-10-09'), op('Yıkama / detay', 'Pasta cila + iç temizlik', 2500, '2026-10-20'), op('İlan', 'Sahibinden vitrin 2 hafta', 1800, '2026-10-21')] },
  { id: 'ornek_v2', plate: '06 BRS 117', brand: 'Renault', model: 'Clio', engine: '1.0 TCe', pack: 'Joy', trim: '1.0 TCe Joy', year: '2021', buyPrice: 735000, buyDate: '2026-10-15',
    status: 'sold', sellPrice: 812000, sellDate: '2026-12-03', colors: ['#c1121f', '#780000'],
    ops: [op('Bakım', 'Yağ + filtre değişimi', 4200, '2026-10-18'), op('Lastik', '4 adet kış lastiği', 11500, '2026-11-12'), op('Noter', 'Satış devri noter ücreti', 2100, '2026-12-03')] },
  { id: 'ornek_v3', plate: '35 FDR 903', brand: 'Fiat', model: 'Egea', engine: '1.3 Multijet', pack: 'Urban', trim: '1.3 Multijet Urban', year: '2018', buyPrice: 545000, buyDate: '2026-09-20',
    status: 'sold', sellPrice: 538000, sellDate: '2026-11-25', notes: 'Uzun süre satılmadı, zararına çıkarıldı.', colors: ['#495057', '#212529'],
    ops: [op('Parça', 'Ön fren balata + disk', 6800, '2026-10-05'), op('İlan', 'Sahibinden doping', 1500, '2026-11-01')] },
  { id: 'ornek_v4', plate: '16 TYT 216', brand: 'Toyota', model: 'Corolla', engine: '1.5 VVT-i', pack: 'Vision', trim: '1.5 VVT-i Vision', year: '2020', buyPrice: 905000, buyDate: '2026-11-22',
    status: 'stock', colors: ['#e9ecef', '#6c757d'],
    ops: [op('Ekspertiz', 'Tam ekspertiz', 3500, '2026-11-22'), op('Bakım', 'Periyodik bakım', 5600, '2026-12-02')] },
  { id: 'ornek_v5', plate: '34 HND 750', brand: 'Hyundai', model: 'i20', engine: '1.4 MPI', pack: 'Style', trim: '1.4 MPI Style', year: '2022', buyPrice: 820000, buyDate: '2026-12-01',
    status: 'stock', colors: ['#0077b6', '#023e8a'],
    ops: [op('Yıkama / detay', 'Detaylı iç-dış temizlik', 2000, '2026-12-04')] },
  { id: 'ornek_v6', plate: '41 BMW 320', brand: 'BMW', model: '3 Serisi', engine: '320i', pack: 'M Sport', trim: '320i M Sport', year: '2017', buyPrice: 1680000, buyDate: '2026-12-08',
    status: 'stock', notes: 'Kaput boyalı, değişen yok.', colors: ['#14213d', '#000000'], ops: [] },
];

const expenses = [
  { id: 'ornek_g1', title: 'Kira', desc: 'Ekim otopark / galeri kirası', amount: 8000, date: '2026-10-01' },
  { id: 'ornek_g2', title: 'İlan', desc: 'Aylık galeri mağaza paketi', amount: 3500, date: '2026-10-03' },
  { id: 'ornek_g3', title: 'Kira', desc: 'Kasım otopark / galeri kirası', amount: 8000, date: '2026-11-01' },
  { id: 'ornek_g4', title: 'İlan', desc: 'Aylık galeri mağaza paketi', amount: 3500, date: '2026-11-03' },
  { id: 'ornek_g5', title: 'Yakıt', desc: 'Araç teslimleri için yakıt', amount: 2400, date: '2026-11-17' },
  { id: 'ornek_g6', title: 'Kira', desc: 'Aralık otopark / galeri kirası', amount: 8000, date: '2026-12-01' },
  { id: 'ornek_g7', title: 'İlan', desc: 'Aylık galeri mağaza paketi', amount: 3500, date: '2026-12-03' },
  { id: 'ornek_g8', title: 'Fatura', desc: 'Elektrik + internet', amount: 1350, date: '2026-12-06' },
];

async function req(method, path, body) {
  const r = await fetch(`${BASE}/${path}`, { method, headers: { 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined });
  if (!r.ok) throw new Error(`${method} ${path} -> ${r.status} ${await r.text()}`);
}

async function add() {
  const now = new Date();
  for (const v of vehicles) {
    const { id, colors, ...data } = v;
    const thumb = carSvg(v.brand, v.model, colors[0], colors[1], 360, 225);
    const full = carSvg(v.brand, v.model, colors[0], colors[1], 1280, 800);
    await req('PATCH', `vehicles/${id}`, { fields: fields({ ...data, thumb, sample: true, createdAt: now, updatedAt: now }) });
    await req('PATCH', `photos/${id}`, { fields: fields({ data: full, sample: true }) });
    console.log('araç', v.plate);
  }
  for (const e of expenses) {
    const { id, ...data } = e;
    await req('PATCH', `expenses/${id}`, { fields: fields({ ...data, sample: true, createdAt: now }) });
    console.log('gider', e.title, e.date);
  }
}
async function remove() {
  for (const v of vehicles) { await req('DELETE', `vehicles/${v.id}`); await req('DELETE', `photos/${v.id}`); }
  for (const e of expenses) await req('DELETE', `expenses/${e.id}`);
  console.log('örnek kayıtlar silindi');
}
(process.argv[2] === 'remove' ? remove : add)().catch((e) => { console.error(e.message); process.exit(1); });
