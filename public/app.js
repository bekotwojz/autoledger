import {
  db, collection, doc, setDoc, updateDoc, deleteDoc, getDoc, onSnapshot, serverTimestamp, ids,
} from './db.js';
import { APP } from './config.js';
import { loadDemo, clearDemo } from './demo.js';
import { MODELS, BRANDS } from './brands.js';
import { specFor } from './specs.js';
import { buildPdf, sharePdf } from './pdf.js';

/* ================= config ================= */
const PIN = String(APP.pin);
const AUTO_LOCK_MIN = APP.autoLockMin; // arka planda bu kadar dakika kalırsa tekrar kilitlenir
const MONTHS = ['Ocak', 'Şubat', 'Mart', 'Nisan', 'Mayıs', 'Haziran', 'Temmuz', 'Ağustos', 'Eylül', 'Ekim', 'Kasım', 'Aralık'];
const OP_PRESETS = ['Ekspertiz', 'Bakım', 'Boya / kaporta', 'Lastik', 'Parça', 'Noter', 'İlan', 'Yıkama / detay'];
const EXP_PRESETS = ['İlan', 'Kira', 'Yakıt', 'Personel', 'Fatura', 'Vergi', 'Yemek', 'Diğer'];

/* ================= state ================= */
const now0 = new Date();
const S = {
  vehicles: [],
  expenses: [],
  loadedV: false,
  loadedE: false,
  tab: 'garage',     // all | garage | sold
  search: '',
  view: 'lock',      // lock | list | detail | form | expenses | reports | doc
  id: null,          // current vehicle id
  sheet: null,       // null | menu | op | sell | gider
  edit: null,        // id of op / expense being edited in a sheet
  pin: '',
  rep: { mode: 'month', y: now0.getFullYear(), m: now0.getMonth() },
  unsubs: [],
  presets: { exp: EXP_PRESETS, op: OP_PRESETS },
};
const photoCache = new Map(); // vehicleId -> full dataURL | null
let pendingPhoto;             // form: undefined = unchanged, null = removed, {thumb, full} = new

/* ================= helpers ================= */
const $ = (s, r = document) => r.querySelector(s);
const appEl = $('#app');
const sheetEl = $('#sheet');
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const nf = new Intl.NumberFormat('tr-TR');
const fmt = (n) => nf.format(Math.round(n || 0));
const money = (n) => `${fmt(n)} ₺`;
const signed = (n) => (n > 0 ? '+' : n < 0 ? '−' : '') + money(Math.abs(n));
const soldText = (p) => (p < 0 ? `${money(-p)} zarar ile satıldı` : `+${money(p)} kâr ile satıldı`);
const pcls = (n) => (n > 0 ? 'pos' : n < 0 ? 'neg' : '');
const parseNum = (s) => { const d = String(s ?? '').replace(/[^\d]/g, ''); return d ? parseInt(d, 10) : 0; };
const today = () => { const d = new Date(); d.setMinutes(d.getMinutes() - d.getTimezoneOffset()); return d.toISOString().slice(0, 10); };
const fmtDate = (s) => (s ? new Date(`${s}T00:00:00`).toLocaleDateString('tr-TR', { day: '2-digit', month: 'short', year: 'numeric' }) : '—');
const fmtDateNum = (s) => (s ? s.split('-').reverse().join('.') : '—');
const daysBetween = (a, b) => Math.max(0, Math.round((new Date(`${b}T00:00:00`) - new Date(`${a}T00:00:00`)) / 86400000));
const uid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36);
// İlk harfi büyük (Türkçe), fazla boşluklar temiz
const cap = (t) => { const x = String(t || '').trim().replace(/\s+/g, ' '); return x ? x.charAt(0).toLocaleUpperCase('tr-TR') + x.slice(1) : ''; };
const vname = (v) => [v.brand, v.model, v.trim].filter(Boolean).join(' ') || 'İsimsiz araç';

/* ---------- brand / model / year dropdowns ---------- */
const OTHER = '__o';
function selOpts(list, val, ph = 'Seç') {
  const custom = val && !list.includes(val);
  return `<option value="">${ph}</option>${list.map((o) => `<option${o === val ? ' selected' : ''}>${esc(o)}</option>`).join('')}<option value="${OTHER}"${custom ? ' selected' : ''}>Diğer…</option>`;
}
function modelOpts(brand, val) {
  if (!brand) return '<option value="">Önce marka seç</option>';
  return selOpts(MODELS[brand] || [], val, 'Model seç');
}
function yearOpts(val) {
  const y = new Date().getFullYear() + 1;
  let h = '<option value="">Yıl seç</option>';
  for (let i = y; i >= 1980; i--) h += `<option${String(i) === String(val) ? ' selected' : ''}>${i}</option>`;
  return h;
}
// motor / paket: liste + "Diğer…" ile serbest yazı
function specField(label, name, list, val, enabled) {
  const custom = val && !list.includes(val);
  return `<div class="field"><label>${label}</label>
    <select name="${name}" id="f${name[0].toUpperCase()}${name.slice(1)}"${enabled ? '' : ' disabled'}>${enabled ? selOpts(list, val, `${label} seç`) : '<option value="">Önce model seç</option>'}</select>
    <input name="${name}Other" class="other${custom ? '' : ' hide'}" value="${esc(custom ? val : '')}" placeholder="${label} yaz" autocomplete="off">
  </div>`;
}
function refreshSpecs(f) {
  const brand = f.brand.value === OTHER ? '' : f.brand.value;
  const model = f.model.value === OTHER ? '' : f.model.value;
  const on = !!(f.brand.value && f.model.value);
  const sp = specFor(brand, model);
  [['engine', sp.engines, 'Motor'], ['pack', sp.packs, 'Paket']].forEach(([n, list, label]) => {
    const sel = f[n];
    sel.disabled = !on;
    sel.innerHTML = on ? selOpts(list, '', `${label} seç`) : '<option value="">Önce model seç</option>';
    f[`${n}Other`].classList.add('hide'); f[`${n}Other`].value = '';
  });
}
const monthKey = (d) => (d || '').slice(0, 7);
const monthLabel = (k) => { const [y, m] = k.split('-'); return `${MONTHS[+m - 1]} ${y}`; };

// Yazarken plakayı biçimlendir: il kodu (2 rakam) · harfler (1-3) · numara (en fazla 4 rakam)
function fmtPlateLive(p) {
  const raw = String(p || '').replace(/[iıİ]/g, 'I').toUpperCase().replace(/[^A-Z0-9]/g, '');
  const m = raw.match(/^(\d{0,2})([A-Z]{0,3})(\d{0,4})(.*)$/);
  if (!m || (m[4] && !/^\d+$/.test(m[4]))) return raw.slice(0, 12);
  const [, a, b, c] = m;
  let out = a;
  if (b || (a.length === 2 && raw.length > 2)) out += ` ${b}`;
  if (c) out += ` ${c}`;
  return out;
}
function normPlate(p) {
  const raw = String(p || '').replace(/[iıİ]/g, 'I').toUpperCase().replace(/[^A-Z0-9]/g, '');
  const m = raw.match(/^(\d{2})([A-Z]{1,3})(\d{1,4})$/);
  return m ? `${m[1]} ${m[2]} ${m[3]}` : raw;
}

const opsTotal = (v) => (v.ops || []).reduce((a, e) => a + (e.amount || 0), 0);
const cost = (v) => (v.buyPrice || 0) + opsTotal(v);
const profit = (v) => (v.status === 'sold' ? (v.sellPrice || 0) - cost(v) : null);
const daysIn = (v) => daysBetween(v.buyDate || today(), v.status === 'sold' ? (v.sellDate || today()) : today());
const cur = () => S.vehicles.find((v) => v.id === S.id);
const vcol = () => collection(db, 'vehicles');
const vdoc = (id) => doc(db, 'vehicles', id);
const pdoc = (id) => doc(db, 'photos', id);
const ecol = () => collection(db, 'expenses');
const edoc = (id) => doc(db, 'expenses', id);

let toastT;
function toast(msg, err = false) {
  const t = $('#toast');
  t.textContent = msg;
  t.className = `show${err ? ' err' : ''}`;
  clearTimeout(toastT);
  toastT = setTimeout(() => (t.className = ''), 2400);
}

const I = {
  plus: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="square"><path d="M12 4v16M4 12h16"/></svg>',
  back: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="square"><path d="M15 4l-8 8 8 8"/></svg>',
  next: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="square"><path d="M9 4l8 8-8 8"/></svg>',
  close: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="square"><path d="M5 5l14 14M19 5L5 19"/></svg>',
  menu: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="square"><path d="M3 6h18M3 12h12M3 18h18"/></svg>',
  search: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><circle cx="10.5" cy="10.5" r="6.5"/><path d="M15.5 15.5L21 21" stroke-linecap="square"/></svg>',
  edit: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="square"><path d="M4 20h4L19 9l-4-4L4 16v4zM13 7l4 4"/></svg>',
  trash: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="square"><path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/></svg>',
  lock: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="square"><rect x="4" y="10" width="16" height="11"/><path d="M8 10V7a4 4 0 018 0v3"/></svg>',
  home: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="square"><path d="M3 11l9-7 9 7v10H3z"/><path d="M9 21v-6h6v6"/></svg>',
  car: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="square"><path d="M3 16v-4l2-5h14l2 5v4H3zM3 12h18"/><circle cx="7" cy="16" r="2"/><circle cx="17" cy="16" r="2"/></svg>',
  wallet: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="square"><path d="M3 6h16v14H3zM3 6l13-3v3M15 12h6v4h-6z"/></svg>',
  report: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="square"><path d="M5 3h10l4 4v14H5V3z"/><path d="M9 17v-4M12 17v-7M15 17v-2"/></svg>',
  share: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="square"><circle cx="18" cy="5" r="2.5"/><circle cx="6" cy="12" r="2.5"/><circle cx="18" cy="19" r="2.5"/><path d="M8.2 10.8l7.6-4.4M8.2 13.2l7.6 4.4"/></svg>',
  print: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="square"><path d="M7 9V3h10v6M7 17H3V9h18v8h-4"/><path d="M7 14h10v7H7z"/></svg>',
  tag: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="square"><path d="M3 3h8l10 10-8 8L3 11V3z"/><circle cx="7.5" cy="7.5" r="1.5" fill="currentColor"/></svg>',
  wrench: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="square"><path d="M14 6a4 4 0 005 5l2-2a6 6 0 01-8.5 5.5L6 21l-3-3 6.5-6.5A6 6 0 0115 3l-2 2 1 1z"/></svg>',
  undo: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="square"><path d="M9 14L4 9l5-5M4 9h11a5 5 0 010 10h-4"/></svg>',
  custDoc: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="square"><path d="M14 3H5v18h6"/><path d="M14 3l5 5v3M14 3v5h5"/><circle cx="17" cy="15" r="2.5"/><path d="M12.5 22a4.5 4.5 0 019 0"/></svg>',
  upS: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="square"><path d="M5 15l7-7 7 7"/></svg>',
  gear: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="square"><circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M4.9 19.1L7 17M17 7l2.1-2.1"/></svg>',
  del: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="square"><path d="M9 5h12v14H9l-6-7 6-7zM12 9l6 6M18 9l-6 6"/></svg>',
  cam: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="square"><path d="M3 7h4l2-3h6l2 3h4v13H3z"/><circle cx="12" cy="13" r="4"/></svg>',
  up: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="square"><path d="M12 20V5M5 11l7-7 7 7"/></svg>',
  down: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="square"><path d="M12 4v15M5 13l7 7 7-7"/></svg>',
};

const plateHtml = (p, lg = false) => `<span class="plate${lg ? ' lg' : ''}"><span class="tr">TR</span><span class="no">${esc(p || '—')}</span></span>`;
const MARK_POINTS = '9,0 17,0 26,24 18.5,24 13,9 7.5,24 0,24'; // "A" (Λ) işareti
const brandHtml = '<div class="brand"><div class="brand-mark"></div><div class="brand-name">AUTO<span>LEDGER</span></div></div>';

/* ================= photos ================= */
function loadImg(file) {
  return new Promise((res, rej) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => { URL.revokeObjectURL(url); res(img); };
    img.onerror = () => { URL.revokeObjectURL(url); rej(new Error('img')); };
    img.src = url;
  });
}
function toJpeg(img, max, q) {
  const r = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
  const c = document.createElement('canvas');
  c.width = Math.round(img.naturalWidth * r); c.height = Math.round(img.naturalHeight * r);
  c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
  return c.toDataURL('image/jpeg', q);
}
async function processPhoto(file) {
  const img = await loadImg(file);
  let full = toJpeg(img, 1280, 0.75);
  if (full.length > 800000) full = toJpeg(img, 960, 0.62);
  return { full, thumb: toJpeg(img, 360, 0.66) };
}
async function loadPhoto(id) {
  if (photoCache.has(id)) return;
  photoCache.set(id, null);
  try {
    const snap = await getDoc(pdoc(id));
    if (snap.exists()) {
      photoCache.set(id, snap.data().data);
      if (S.id === id && ['detail', 'doc', 'cdoc'].includes(S.view)) render();
    }
  } catch (e) { photoCache.delete(id); }
}
async function savePhoto(id, ph) {
  photoCache.set(id, ph.full);
  await Promise.all([setDoc(pdoc(id), { data: ph.full }), updateDoc(vdoc(id), { thumb: ph.thumb })]);
}

/* ================= lock ================= */
function isUnlocked() { return sessionStorage.getItem('al_unlocked') === '1'; }
function unlock() {
  sessionStorage.setItem('al_unlocked', '1');
  S.pin = ''; S.view = 'home';
  history.replaceState({ view: 'home' }, '');
  startData(); render();
}
function lock() {
  sessionStorage.removeItem('al_unlocked');
  S.view = 'lock'; S.pin = ''; S.sheet = null; S.id = null;
  history.replaceState({ view: 'lock' }, '');
  render();
}
function pressPin(k) {
  if (k === 'del') S.pin = S.pin.slice(0, -1);
  else if (S.pin.length < 4) S.pin += k;
  renderPinDots();
  if (S.pin.length === 4) {
    if (S.pin === PIN) setTimeout(unlock, 120);
    else {
      const box = $('.lock-dots');
      box.classList.add('bad');
      navigator.vibrate?.(120);
      setTimeout(() => { S.pin = ''; box.classList.remove('bad'); renderPinDots(); }, 450);
    }
  }
}
function renderPinDots() {
  document.querySelectorAll('.lock-dots i').forEach((d, i) => d.classList.toggle('on', i < S.pin.length));
}
let hiddenAt = 0;
document.addEventListener('visibilitychange', () => {
  if (document.hidden) hiddenAt = Date.now();
  else if (hiddenAt && S.view !== 'lock' && Date.now() - hiddenAt > AUTO_LOCK_MIN * 60000) lock();
});

/* ================= data ================= */
function startData() {
  if (S.unsubs.length) return;
  // İlk açılışta örnek verileri yükle (deneyenler boş ekran görmesin)
  if (APP.demoOnFirstRun && !localStorage.getItem('al_seeded') && !ids('vehicles').length && !ids('expenses').length) {
    localStorage.setItem('al_seeded', '1');
    loadDemo({ db, doc, setDoc });
  }
  const rerender = () => { if (['home', 'list', 'detail', 'expenses', 'reports', 'doc', 'cdoc'].includes(S.view)) render(); };
  S.unsubs.push(onSnapshot(vcol(), (snap) => {
    S.vehicles = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
    S.loadedV = true; rerender();
  }, (err) => { console.error(err); toast('Araçlar yüklenemedi', true); }));
  S.unsubs.push(onSnapshot(doc(db, 'settings', 'presets'), (snap) => {
    const d = snap.exists() ? snap.data() : {};
    S.presets = { exp: Array.isArray(d.exp) ? d.exp : EXP_PRESETS, op: Array.isArray(d.op) ? d.op : OP_PRESETS };
    if (S.view === 'settings') render();
  }, (err) => console.error(err)));
  S.unsubs.push(onSnapshot(ecol(), (snap) => {
    S.expenses = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
    S.loadedE = true; rerender();
  }, (err) => { console.error(err); toast('Giderler yüklenemedi', true); }));
}

/* ================= ledger (report logic) =================
   Gelir: satılan araç → satış fiyatı − alış fiyatı (satış tarihinde)
   Gider: araç işlemleri (işlem tarihinde) + genel giderler
   Net  : gelir − gider  (= gerçek kâr; alış/satış anaparası raporda yer almaz) */
function ledger(from, to) {
  const inR = (d) => !!d && d >= from && d <= to;
  const rows = [];
  S.vehicles.forEach((v) => {
    if (v.status === 'sold' && inR(v.sellDate)) {
      rows.push({ kind: 'in', src: 'sale', date: v.sellDate, title: 'Araç satışı', v, amount: (v.sellPrice || 0) - (v.buyPrice || 0), desc: `Satış ${money(v.sellPrice)} − Alış ${money(v.buyPrice)}` });
    }
    (v.ops || []).forEach((o) => {
      if (inR(o.date)) rows.push({ kind: 'out', src: 'vehicle', date: o.date, title: o.title, desc: o.desc, v, amount: o.amount || 0, oid: o.id });
    });
  });
  S.expenses.forEach((e) => {
    if (inR(e.date)) rows.push({ kind: 'out', src: 'general', date: e.date, title: e.title, desc: e.desc, amount: e.amount || 0, eid: e.id });
  });
  rows.sort((a, b) => b.date.localeCompare(a.date));
  const sum = (f) => rows.filter(f).reduce((a, r) => a + r.amount, 0);
  const income = sum((r) => r.kind === 'in');
  const vexp = sum((r) => r.src === 'vehicle');
  const gexp = sum((r) => r.src === 'general');
  const cats = {};
  rows.filter((r) => r.kind === 'out').forEach((r) => { const k = (r.title || 'Diğer').trim(); cats[k] = (cats[k] || 0) + r.amount; });
  return {
    rows, income, vexp, gexp, expense: vexp + gexp, net: income - vexp - gexp,
    soldN: rows.filter((r) => r.src === 'sale').length,
    soldList: rows.filter((r) => r.src === 'sale').map((r) => r.v),
    boughtN: S.vehicles.filter((v) => inR(v.buyDate)).length,
    cats: Object.entries(cats).sort((a, b) => b[1] - a[1]),
  };
}
function periodRange() {
  const { mode, y, m } = S.rep;
  if (mode === 'year') return { from: `${y}-01-01`, to: `${y}-12-31`, label: `${y}`, title: `${y} yıllık rapor` };
  const mm = String(m + 1).padStart(2, '0');
  return { from: `${y}-${mm}-01`, to: `${y}-${mm}-31`, label: `${MONTHS[m]} ${y}`, title: `${MONTHS[m]} ${y} aylık rapor` };
}
function thisMonth() {
  const k = today().slice(0, 7);
  return ledger(`${k}-01`, `${k}-31`);
}

/* ================= navigation (back button friendly) ================= */
function go(view, id = null) {
  S.view = view; S.id = id; S.sheet = null;
  if (view === 'form') pendingPhoto = undefined;
  history.pushState({ view, id }, '');
  render(); window.scrollTo(0, 0);
}
function root(view) {
  S.view = view; S.id = null; S.sheet = null;
  history.replaceState({ view }, '');
  render(); window.scrollTo(0, 0);
}
function back() { history.back(); }
window.addEventListener('popstate', (e) => {
  if (S.view === 'lock') { history.replaceState({ view: 'lock' }, ''); return; }
  const st = e.state || { view: 'home' };
  S.view = st.view && st.view !== 'lock' ? st.view : 'home';
  S.id = st.id || null;
  S.sheet = st.sheet || null;
  S.edit = st.edit || null;
  if (['detail', 'form'].includes(S.view) && S.id && !cur()) { S.view = 'list'; S.id = null; }
  render();
});
function openSheet(name, edit = null) {
  S.sheet = name; S.edit = edit;
  history.pushState({ view: S.view, id: S.id, sheet: name, edit }, '');
  renderSheet();
}

/* ================= views ================= */
function render() {
  document.body.classList.toggle('doc-mode', S.view === 'doc' || S.view === 'cdoc');
  const V = {
    lock: vLock, home: vHome, list: vList, form: () => vForm(S.id ? cur() : null),
    detail: () => (cur() ? vDetail(cur()) : vList()),
    expenses: vExpenses, reports: vReports, doc: vDoc, cdoc: () => vDoc(true), settings: vSettings,
  };
  appEl.innerHTML = (V[S.view] || vHome)();
  renderSheet();
  if (S.view === 'doc' || S.view === 'cdoc') schedulePdf();
}

const loadingHtml = '<div class="empty"><div class="boot-mark" style="margin:0 auto"></div></div>';

function vLock() {
  const keys = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '', '0', 'del'];
  return `
  <div class="lock">
    <div class="lock-top">
      <div class="auth-logo">${brandHtml}</div>
      <div class="lock-ico">${I.lock}</div>
      <div class="lock-t">Parolayı gir</div>
      ${APP.pinHint ? `<div class="lock-hint">Örnek PIN: <b>${esc(APP.pin)}</b></div>` : ''}
      <div class="lock-dots"><i></i><i></i><i></i><i></i></div>
    </div>
    <div class="pad">
      ${keys.map((k) => (k === '' ? '<span></span>'
        : `<button class="key${k === 'del' ? ' fn' : ''}" data-a="pin" data-k="${k}" aria-label="${k === 'del' ? 'Sil' : k}">${k === 'del' ? I.del : k}</button>`)).join('')}
    </div>
  </div>`;
}

function topBar(title) {
  return `
  <div class="bar">
    <button class="ibtn" data-a="menu" aria-label="Menü">${I.menu}</button>
    ${title ? `<h1>${title}</h1>` : brandHtml}
  </div>`;
}

/* ---------- home ---------- */
function vHome() {
  const garage = S.vehicles.filter((v) => v.status !== 'sold');
  const sold = S.vehicles.filter((v) => v.status === 'sold');
  const tm = thisMonth();
  const recent = ledger('0000-01-01', '9999-12-31').rows.slice(0, 6);
  const d = new Date();
  const dateStr = d.toLocaleDateString('tr-TR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
  const ready = S.loadedV && S.loadedE;
  return `
  ${topBar()}
  <div class="home-hero">
    <div class="hh-k">Anasayfa</div>
    <div class="hh-d">${dateStr}</div>
  </div>
  <div class="stats home-stats">
    <button class="stat hl" data-a="goTab" data-v="garage"><div class="k">Garaj toplam</div><div class="v">${garage.length}<small>araç</small></div></button>
    <button class="stat" data-a="goTab" data-v="sold"><div class="k">Satılan toplam</div><div class="v">${sold.length}<small>araç</small></div></button>
    <button class="stat" data-a="nav" data-v="reports"><div class="k">Bu ay net kâr</div><div class="v ${pcls(tm.net)}">${signed(tm.net)}</div><div class="sub">${MONTHS[d.getMonth()]} ${d.getFullYear()}</div></button>
    <button class="stat" data-a="nav" data-v="expenses"><div class="k">Bu ay toplam gider</div><div class="v ${tm.expense ? 'neg' : ''}">${tm.expense ? '−' : ''}${money(tm.expense)}</div><div class="sub">Araç ${money(tm.vexp)} · Genel ${money(tm.gexp)}</div></button>
  </div>

  <div class="shortcuts">
    <button class="sc sc-car" data-a="new">${I.car}<b>Araç ekle</b><span>Yeni alınan araç</span></button>
    <button class="sc sc-exp" data-a="homeGider">${I.wallet}<b>Gider ekle</b><span>İlan, kira, yakıt…</span></button>
  </div>

  <div class="sec">
    <div class="sec-h"><h3>Son hareketler</h3><button class="link" data-a="nav" data-v="reports">Raporlar</button></div>
    ${!ready ? loadingHtml : recent.length ? `<div class="ledger">${recent.map(ledgerRow).join('')}</div>`
      : '<div class="exp-empty">Henüz hareket yok. Araç sattığında, araca işlem eklediğinde ya da gider girdiğinde burada görünür.</div>'}
  </div>
  <div style="height:32px"></div>`;
}

/* ---------- vehicles list ---------- */
function vList() {
  const garage = S.vehicles.filter((v) => v.status !== 'sold');
  const sold = S.vehicles.filter((v) => v.status === 'sold');
  const q = S.search.trim().toUpperCase().replace(/\s/g, '');
  let list = S.tab === 'garage' ? garage : S.tab === 'sold' ? sold : S.vehicles;
  if (q) list = list.filter((v) => `${v.plate}${v.brand}${v.model}${v.year}`.toUpperCase().replace(/\s/g, '').includes(q));
  list = [...list].sort((a, b) => {
    const da = a.status === 'sold' ? a.sellDate : a.buyDate;
    const dbb = b.status === 'sold' ? b.sellDate : b.buyDate;
    return (dbb || '').localeCompare(da || '') || (b.createdAt?.seconds || 0) - (a.createdAt?.seconds || 0);
  });

  const cards = list.map((v) => {
    const isSold = v.status === 'sold';
    const p = profit(v);
    return `
    <button class="vcard ${isSold ? 'sold' : ''}${isSold && p < 0 ? ' loss' : ''}" data-a="open" data-id="${v.id}">
      <div class="thumb">${v.thumb ? `<img src="${v.thumb}" alt="" loading="lazy">` : I.car}</div>
      <div class="vc-body">
        <div class="vc-top">${plateHtml(v.plate)}${isSold ? '<span class="tag sold">Satıldı</span>' : '<span class="tag stock">Garaj</span>'}</div>
        <div class="vc-name">${esc(vname(v))}${v.year ? ` <span>${esc(v.year)}</span>` : ''}</div>
        <div class="vc-fin">
          <span class="lbl">Alış</span><b>${money(v.buyPrice)}</b>
        </div>
        ${isSold
          ? `<div class="vc-res ${pcls(p)}">${soldText(p)}</div>`
          : `<div class="vc-res mut">${daysIn(v) ? `${daysIn(v)} gündür garajda` : 'Bugün garaja girdi'}${(v.ops || []).length ? ` · ${(v.ops || []).length} işlem` : ''}</div>`}
      </div>
    </button>`;
  }).join('');

  const tabs = [['all', 'Tümü', S.vehicles.length], ['garage', 'Garaj', garage.length], ['sold', 'Satılan', sold.length]];
  return `
  ${topBar('Araçlar')}
  <div class="controls">
    <div class="seg">
      ${tabs.map(([k, l, n]) => `<button class="${S.tab === k ? 'on' : ''}" data-a="tab" data-v="${k}">${l}<span class="c">${n}</span></button>`).join('')}
    </div>
    <div class="search">${I.search}<input id="q" type="search" placeholder="Plaka, marka, model ara" value="${esc(S.search)}" autocomplete="off"></div>
  </div>
  <div class="list">
    ${!S.loadedV ? loadingHtml
      : cards || `<div class="empty"><div class="disp">${q ? 'SONUÇ YOK' : S.tab === 'sold' ? 'HENÜZ SATIŞ YOK' : 'GARAJ BOŞ'}</div>${q ? 'Aramanı değiştirip tekrar dene.' : 'Yeni bir araç aldığında “Araç ekle” ile kaydet.'}</div>`}
  </div>
  <button class="fab" data-a="new">${I.plus}ARAÇ EKLE</button>`;
}

/* ---------- vehicle detail ---------- */
function vDetail(v) {
  const isSold = v.status === 'sold';
  const p = profit(v);
  const ops = [...(v.ops || [])].sort((a, b) => (b.date || '').localeCompare(a.date || ''));
  if (!photoCache.has(v.id) && v.thumb) loadPhoto(v.id);
  const src = photoCache.get(v.id) || v.thumb;

  return `
  <div class="bar">
    <button class="ibtn" data-a="back" aria-label="Geri">${I.back}</button>
    <h1></h1>
    <button class="ibtn cust" data-a="docCust" aria-label="Müşteri raporu" title="Müşteri raporu">${I.custDoc}</button>
    <button class="ibtn" data-a="docOne" aria-label="Araç raporu" title="Araç raporu">${I.report}</button>
    <button class="ibtn" data-a="edit" aria-label="Düzenle">${I.edit}</button>
    <button class="ibtn danger" data-a="del" aria-label="Sil">${I.trash}</button>
  </div>
  <label class="photo ${src ? '' : 'empty-ph'}">
    ${src ? `<img src="${src}" alt="">` : `<span>${I.cam}Fotoğraf ekle</span>`}
    ${src ? `<span class="ph-btn">${I.cam}</span>` : ''}
    <input type="file" accept="image/*" id="photoIn" hidden>
  </label>
  <div class="hero">
    ${plateHtml(v.plate, true)}
    <h2>${esc(vname(v))}${v.year ? ` <span>${esc(v.year)}</span>` : ''}</h2>
  </div>

  ${isSold ? `
  <div class="sold-banner ${pcls(p)}">
    <div><div class="k">Satıldı · ${fmtDate(v.sellDate)}</div><div class="v">${soldText(p)}</div></div>
    <div class="r"><div class="k">${daysIn(v)} günde</div><div class="k">${money(v.sellPrice)}</div></div>
  </div>` : ''}

  <div class="sec">
    <div class="sec-h"><h3>Hesap</h3></div>
    <div class="fin">
      <div class="fin-row"><span class="l">Alış fiyatı <em>${fmtDate(v.buyDate)}</em></span><span class="r">${money(v.buyPrice)}</span></div>
      <div class="fin-row"><span class="l">İşlemler (${ops.length})</span><span class="r">${money(opsTotal(v))}</span></div>
      <div class="fin-row total"><span class="l">Toplam maliyet</span><span class="r">${money(cost(v))}</span></div>
      ${isSold ? `
      <div class="fin-row"><span class="l">Satış fiyatı</span><span class="r">${money(v.sellPrice)}</span></div>
      <div class="fin-row net"><span class="l">Net kâr</span><span class="r ${pcls(p)}">${signed(p)}</span></div>` : ''}
    </div>
  </div>

  <div class="sec">
    <div class="sec-h"><h3>İşlemler</h3><button class="link" data-a="addOp">+ İşlem ekle</button></div>
    ${ops.length ? `<div class="items">${ops.map((o) => `
      <button class="item" data-a="editOp" data-oid="${o.id}">
        <div class="t"><b>${esc(o.title)}</b>${o.desc ? `<p>${esc(o.desc)}</p>` : ''}<span>${fmtDate(o.date)}</span></div>
        <div class="a">${money(o.amount)}</div>
      </button>`).join('')}</div>` : '<div class="exp-empty">Bu araca henüz işlem eklenmedi. Masraf yapıldığında “İşlem ekle” ile kaydet.</div>'}
  </div>

  ${v.notes ? `<div class="sec"><div class="sec-h"><h3>Not</h3></div><div class="notes">${esc(v.notes)}</div></div>` : ''}

  <div class="pad-actions"></div>
  <div class="actions">
    <button class="btn" data-a="addOp">${I.wrench}İşlem ekle</button>
    ${isSold
      ? `<button class="btn ghost" data-a="unsell">${I.undo}Satışı geri al</button>`
      : `<button class="btn ok" data-a="sell">${I.tag}Satıldı</button>`}
  </div>`;
}

/* ---------- vehicle form ---------- */
function vForm(v) {
  const e = v || {};
  const isNew = !v;
  const isSold = e.status === 'sold';
  const m = (n) => (n ? fmt(n) : '');
  const prevSrc = pendingPhoto === null ? '' : pendingPhoto ? pendingPhoto.thumb : (e.thumb || '');
  return `
  <div class="bar">
    <button class="ibtn" data-a="back" aria-label="Kapat">${I.close}</button>
    <h1>${isNew ? 'Araç ekle' : 'Aracı düzenle'}</h1>
  </div>
  <form class="form" id="vForm" novalidate>
    <div class="fs">
      <div class="fs-h">Görsel</div>
      <label class="photo-pick ${prevSrc ? 'has' : ''}" id="pick">
        ${prevSrc ? `<img src="${prevSrc}" alt="">` : ''}
        <span class="pp-empty">${I.cam}<b>Fotoğraf çek / seç</b></span>
        <input type="file" accept="image/*" id="formPhoto" hidden>
      </label>
      ${prevSrc ? '<button type="button" class="link" data-a="rmPhoto" style="color:var(--mut)">Fotoğrafı kaldır</button>' : ''}
    </div>
    <div class="fs">
      <div class="fs-h">Araç</div>
      <div class="field"><label>Plaka <em>*</em></label><input name="plate" class="plate-in" value="${esc(e.plate)}" placeholder="34 ABC 123" autocapitalize="characters" autocomplete="off"></div>
      <div class="grid2">
        <div class="field"><label>Marka <em>*</em></label>
          <select name="brand" id="fBrand">${selOpts(BRANDS, e.brand, 'Marka seç')}</select>
          <input name="brandOther" class="other${e.brand && !MODELS[e.brand] ? '' : ' hide'}" value="${esc(e.brand && !MODELS[e.brand] ? e.brand : '')}" placeholder="Marka yaz" autocomplete="off">
        </div>
        <div class="field"><label>Model</label>
          <select name="model" id="fModel"${e.brand ? '' : ' disabled'}>${modelOpts(e.brand, e.model)}</select>
          <input name="modelOther" class="other${e.model && !(MODELS[e.brand] || []).includes(e.model) ? '' : ' hide'}" value="${esc(e.model && !(MODELS[e.brand] || []).includes(e.model) ? e.model : '')}" placeholder="Model yaz" autocomplete="off">
        </div>
        <div class="field"><label>Yıl</label><select name="year">${yearOpts(e.year)}</select></div>
      </div>
      <div class="grid2">
        ${(() => {
          const sp = specFor(e.brand, e.model);
          const legacy = e.trim && e.engine === undefined && e.pack === undefined;
          const on = !!(e.brand && e.model);
          return specField('Motor', 'engine', sp.engines, e.engine || '', on || !!e.engine)
            + specField('Paket', 'pack', sp.packs, legacy ? e.trim : (e.pack || ''), on || legacy || !!e.pack);
        })()}
      </div>
    </div>
    <div class="fs">
      <div class="fs-h">Alış</div>
      <div class="grid2">
        <div class="field"><label>Alış fiyatı <em>*</em></label><div class="money"><input name="buyPrice" inputmode="numeric" data-money value="${m(e.buyPrice)}" placeholder="0"></div></div>
        <div class="field"><label>Alış tarihi</label><input name="buyDate" type="date" value="${esc(e.buyDate || today())}"></div>
      </div>
    </div>
    ${isSold ? `
    <div class="fs">
      <div class="fs-h">Satış</div>
      <div class="grid2">
        <div class="field"><label>Satış fiyatı</label><div class="money"><input name="sellPrice" inputmode="numeric" data-money value="${m(e.sellPrice)}"></div></div>
        <div class="field"><label>Satış tarihi</label><input name="sellDate" type="date" value="${esc(e.sellDate || today())}"></div>
      </div>
    </div>` : ''}
    <div class="fs">
      <div class="fs-h">Not</div>
      <div class="field"><textarea name="notes" placeholder="İsteğe bağlı: hasar kaydı, kimden alındı…">${esc(e.notes)}</textarea></div>
    </div>
  </form>
  <div class="actions one">
    <button class="btn pri" type="submit" form="vForm">${isNew ? 'Aracı kaydet' : 'Değişiklikleri kaydet'}</button>
  </div>`;
}

/* ---------- general expenses ---------- */
function vExpenses() {
  const list = [...S.expenses].sort((a, b) => (b.date || '').localeCompare(a.date || '') || (b.createdAt?.seconds || 0) - (a.createdAt?.seconds || 0));
  const groups = {};
  list.forEach((e) => { (groups[monthKey(e.date)] ||= []).push(e); });
  const k = today().slice(0, 7);
  const y = k.slice(0, 4);
  const monthSum = (groups[k] || []).reduce((a, e) => a + (e.amount || 0), 0);
  const yearSum = list.filter((e) => (e.date || '').startsWith(y)).reduce((a, e) => a + (e.amount || 0), 0);

  return `
  ${topBar('Giderler')}
  <div class="stats">
    <div class="stat hl"><div class="k">${MONTHS[+k.slice(5) - 1]} gideri</div><div class="v">${money(monthSum)}</div></div>
    <div class="stat"><div class="k">${y} toplam</div><div class="v">${money(yearSum)}</div></div>
  </div>
  <div class="hint">Araca özel masraflar aracın içinden “İşlem ekle” ile girilir. Buraya ilan, kira, yakıt gibi genel işletme giderlerini yaz.</div>
  <div class="list">
    ${!S.loadedE ? loadingHtml : list.length ? Object.entries(groups).map(([mk, arr]) => `
      <div class="grp-h"><span>${monthLabel(mk)}</span><b>${money(arr.reduce((a, e) => a + (e.amount || 0), 0))}</b></div>
      <div class="items">${arr.map((e) => `
        <button class="item" data-a="editGider" data-eid="${e.id}">
          <div class="t"><b>${esc(e.title)}</b>${e.desc ? `<p>${esc(e.desc)}</p>` : ''}<span>${fmtDate(e.date)}</span></div>
          <div class="a neg">−${money(e.amount)}</div>
        </button>`).join('')}</div>`).join('')
      : '<div class="empty"><div class="disp">GİDER YOK</div>“Gider ekle” ile ilk kaydını oluştur.</div>'}
  </div>
  <button class="fab" data-a="addGider">${I.plus}GİDER EKLE</button>`;
}

/* ---------- reports ---------- */
function ledgerRow(r) {
  const isIn = r.kind === 'in';
  const sub = r.v ? `${esc(r.v.plate)} · ${esc(vname(r.v))}` : 'Genel gider';
  const attrs = r.v ? `data-a="open" data-id="${r.v.id}"` : `data-a="editGider" data-eid="${r.eid}"`;
  return `
  <button class="lrow" ${attrs}>
    <span class="li ${isIn ? 'in' : 'out'}">${isIn ? I.up : I.down}</span>
    <div class="t"><b>${esc(r.title)}</b><span>${sub} · ${fmtDateNum(r.date)}</span>${r.desc ? `<p>${esc(r.desc)}</p>` : ''}</div>
    <div class="a ${isIn ? pcls(r.amount) : 'neg'}">${isIn ? signed(r.amount) : `−${money(r.amount)}`}</div>
  </button>`;
}

function vReports() {
  const pr = periodRange();
  const L = ledger(pr.from, pr.to);
  const maxCat = L.cats.length ? L.cats[0][1] : 1;
  const ready = S.loadedV && S.loadedE;
  return `
  ${topBar('Raporlar')}
  <div class="controls">
    <div class="seg seg2">
      <button class="${S.rep.mode === 'month' ? 'on' : ''}" data-a="repMode" data-v="month">Aylık</button>
      <button class="${S.rep.mode === 'year' ? 'on' : ''}" data-a="repMode" data-v="year">Yıllık</button>
    </div>
    <div class="pnav">
      <button class="ibtn" data-a="repPrev" aria-label="Önceki">${I.back}</button>
      <div class="pl">${pr.label}</div>
      <button class="ibtn" data-a="repNext" aria-label="Sonraki">${I.next}</button>
    </div>
  </div>
  ${!ready ? loadingHtml : `
  <div class="stats rep-stats">
    <div class="stat hl wide"><div class="k">Net · ${pr.label}</div><div class="v big ${pcls(L.net)}">${signed(L.net)}</div></div>
    <div class="stat"><div class="k">Gelir</div><div class="v ${pcls(L.income)}">${signed(L.income)}</div><div class="sub">${L.soldN} araç satışı</div></div>
    <div class="stat"><div class="k">Gider</div><div class="v ${L.expense ? 'neg' : ''}">${L.expense ? '−' : ''}${money(L.expense)}</div><div class="sub">${L.rows.filter((r) => r.kind === 'out').length} kayıt</div></div>
    <div class="stat"><div class="k">Araç işlemleri</div><div class="v sm">${money(L.vexp)}</div></div>
    <div class="stat"><div class="k">Genel giderler</div><div class="v sm">${money(L.gexp)}</div></div>
  </div>

  ${L.cats.length ? `
  <div class="sec">
    <div class="sec-h"><h3>Gider dağılımı</h3></div>
    <div class="bars">
      ${L.cats.slice(0, 8).map(([k, n]) => `
      <div class="barrow"><div class="bl"><span>${esc(k)}</span><b>${money(n)}</b></div><div class="bt"><i style="width:${Math.max(2, (n / maxCat) * 100)}%"></i></div></div>`).join('')}
    </div>
  </div>` : ''}

  <div class="sec">
    <div class="sec-h"><h3>Kayıtlar</h3><span class="cnt">${L.rows.length}</span></div>
    ${L.rows.length ? `<div class="ledger">${L.rows.map(ledgerRow).join('')}</div>` : '<div class="exp-empty">Bu dönemde gelir veya gider kaydı yok.</div>'}
  </div>`}
  <div class="pad-actions"></div>
  <div class="actions one">
    <button class="btn pri" data-a="docAll" ${ready && L.rows.length ? '' : 'disabled'}>${I.report}Raporu önizle</button>
  </div>`;
}

/* ---------- document (print / PDF) ---------- */
function docVehicle(v) {
  const isSold = v.status === 'sold';
  const p = profit(v);
  const ops = [...(v.ops || [])].sort((a, b) => (a.date || '').localeCompare(b.date || ''));
  const src = photoCache.get(v.id) || v.thumb;
  const row = (k, val, cls = '') => `<tr><th>${k}</th><td class="${cls}">${val}</td></tr>`;
  return `
  <section class="d-veh">
    <div class="d-veh-h">
      ${src ? `<img class="d-ph" src="${src}" alt="">` : ''}
      <div>
        ${plateHtml(v.plate)}
        <div class="d-veh-name">${esc(vname(v))}${v.year ? ` · ${esc(v.year)}` : ''}</div>
        <span class="d-status ${isSold ? 'sold' : ''}">${isSold ? 'SATILDI' : 'GARAJDA'}</span>
      </div>
    </div>
    <div class="d-cols">
      <table class="d-kv">
        ${row('Alış tarihi', fmtDateNum(v.buyDate))}
        ${row('Satış tarihi', isSold ? fmtDateNum(v.sellDate) : '—')}
        ${row(isSold ? 'Satış süresi' : 'Garajda', `${daysIn(v)} gün`)}
      </table>
      <table class="d-kv d-money">
        ${row('Alış fiyatı', money(v.buyPrice))}
        ${row(`İşlemler (${ops.length})`, money(opsTotal(v)))}
        ${row('Toplam maliyet', `<b>${money(cost(v))}</b>`)}
        ${row('Satış fiyatı', isSold ? money(v.sellPrice) : '—')}
        ${row('Net kâr', isSold ? `<b>${signed(p)}</b>` : '—', isSold ? pcls(p) : '')}
      </table>
    </div>
    ${ops.length ? `
    <table class="d-tbl">
      <thead><tr><th>Tarih</th><th>İşlem</th><th>Açıklama</th><th class="r">Bedel</th></tr></thead>
      <tbody>${ops.map((o) => `<tr><td class="nw">${fmtDateNum(o.date)}</td><td>${esc(o.title)}</td><td>${esc(o.desc || '')}</td><td class="r">${money(o.amount)}</td></tr>`).join('')}</tbody>
      <tfoot><tr><td></td><td>Toplam</td><td></td><td class="r">${money(opsTotal(v))}</td></tr></tfoot>
    </table>` : ''}
    ${v.notes ? `<div class="d-notes"><b>Not:</b> ${esc(v.notes)}</div>` : ''}
  </section>`;
}

// Müşteriye gönderilecek rapor: alış/satış fiyatı, kâr, gün ve iç notlar yok
function docCustomer(v) {
  const ops = [...(v.ops || [])].sort((a, b) => (a.date || '').localeCompare(b.date || ''));
  const src = photoCache.get(v.id) || v.thumb;
  const row = (k, val) => `<tr><th>${k}</th><td>${val}</td></tr>`;
  const engine = v.engine ?? '';
  const pack = v.engine === undefined && v.pack === undefined ? (v.trim || '') : (v.pack || '');
  return `
  <section class="d-veh">
    <div class="d-veh-h">
      ${src ? `<img class="d-ph" src="${src}" alt="">` : ''}
      <div>
        ${plateHtml(v.plate)}
        <div class="d-veh-name">${esc(vname(v))}${v.year ? ` · ${esc(v.year)}` : ''}</div>
      </div>
    </div>
    <table class="d-kv">
      ${row('Marka', esc(v.brand || '—'))}
      ${row('Model', esc(v.model || '—'))}
      ${row('Model yılı', esc(v.year || '—'))}
      ${row('Motor', esc(engine || '—'))}
      ${row('Paket', esc(pack || '—'))}
      ${row('Plaka', esc(v.plate || '—'))}
    </table>
    <h3 class="d-h3">Yapılan işlemler</h3>
    ${ops.length ? `
    <table class="d-tbl">
      <thead><tr><th>Tarih</th><th>İşlem</th><th>Açıklama</th><th class="r">Bedel</th></tr></thead>
      <tbody>${ops.map((o) => `<tr><td class="nw">${fmtDateNum(o.date)}</td><td>${esc(o.title)}</td><td>${esc(o.desc || '')}</td><td class="r">${money(o.amount)}</td></tr>`).join('')}</tbody>
      <tfoot><tr><td></td><td>Toplam</td><td></td><td class="r">${money(opsTotal(v))}</td></tr></tfoot>
    </table>` : '<p class="d-empty">Bu araca kayıtlı işlem yok.</p>'}
  </section>`;
}

function vDoc(customer = false) {
  const single = S.id ? cur() : null;
  const stamp = new Date().toLocaleString('tr-TR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });
  let title; let body;

  if (single) {
    if (!photoCache.has(single.id) && single.thumb) loadPhoto(single.id);
    title = customer ? `Araç bilgi raporu · ${single.plate}` : `Araç raporu · ${single.plate}`;
    body = customer ? docCustomer(single) : docVehicle(single);
  } else {
    const pr = periodRange();
    const L = ledger(pr.from, pr.to);
    const inc = L.rows.filter((r) => r.kind === 'in');
    const out = L.rows.filter((r) => r.kind === 'out');
    title = pr.title.charAt(0).toUpperCase() + pr.title.slice(1);
    body = `
    <div class="d-sum">
      <div><span>Gelir</span><b class="${pcls(L.income)}">${signed(L.income)}</b><em>${L.soldN} araç satışı</em></div>
      <div><span>Gider</span><b class="${L.expense ? 'neg' : ''}">${L.expense ? '−' : ''}${money(L.expense)}</b><em>Araç ${money(L.vexp)} · Genel ${money(L.gexp)}</em></div>
      <div class="hl"><span>Net</span><b class="${pcls(L.net)}">${signed(L.net)}</b><em>Gelir − gider</em></div>
    </div>
    <p class="d-note">Gelir: satılan araçların satış − alış farkı. Gider: araç işlemleri ve genel giderler. Alış/satış anaparası rapora dahil değildir.</p>

    <h3 class="d-h3">Gelir kayıtları</h3>
    ${inc.length ? `<div class="d-scroll"><table class="d-tbl">
      <thead><tr><th>Tarih</th><th>Plaka</th><th>Araç</th><th class="r">Satış</th><th class="r">Alış</th><th class="r">Gelir</th></tr></thead>
      <tbody>${inc.map((r) => `<tr><td class="nw">${fmtDateNum(r.date)}</td><td class="nw"><b>${esc(r.v.plate)}</b></td><td>${esc(vname(r.v))}</td>
        <td class="r">${fmt(r.v.sellPrice)}</td><td class="r">${fmt(r.v.buyPrice)}</td><td class="r ${pcls(r.amount)}">${signed(r.amount)}</td></tr>`).join('')}</tbody>
      <tfoot><tr><td>Toplam</td><td></td><td></td><td></td><td></td><td class="r">${signed(L.income)}</td></tr></tfoot>
    </table></div>` : '<p class="d-empty">Bu dönemde satış yok.</p>'}

    <h3 class="d-h3">Gider kayıtları</h3>
    ${out.length ? `<div class="d-scroll"><table class="d-tbl">
      <thead><tr><th>Tarih</th><th>Başlık</th><th>Açıklama</th><th>Kaynak</th><th class="r">Tutar</th></tr></thead>
      <tbody>${out.map((r) => `<tr><td class="nw">${fmtDateNum(r.date)}</td><td>${esc(r.title)}</td><td>${esc(r.desc || '')}</td>
        <td class="nw">${r.v ? esc(r.v.plate) : 'Genel'}</td><td class="r">${money(r.amount)}</td></tr>`).join('')}</tbody>
      <tfoot><tr><td>Toplam</td><td></td><td></td><td></td><td class="r">${money(L.expense)}</td></tr></tfoot>
    </table></div>` : '<p class="d-empty">Bu dönemde gider yok.</p>'}

    ${L.cats.length ? `
    <h3 class="d-h3">Gider dağılımı</h3>
    <table class="d-tbl"><tbody>${L.cats.map(([k, n]) => `<tr><td>${esc(k)}</td><td class="r">${money(n)}</td></tr>`).join('')}</tbody></table>` : ''}

    ${L.soldList.length ? `
    <h3 class="d-h3">Satılan araçların özeti</h3>
    <div class="d-scroll"><table class="d-tbl d-sold">
      <thead><tr><th>Plaka</th><th>Araç</th><th class="r">Alış</th><th class="r">İşlemler</th><th class="r">Satış</th><th class="r">Net kâr</th><th class="r">Gün</th></tr></thead>
      <tbody>${L.soldList.map((v) => `<tr><td class="nw"><b>${esc(v.plate)}</b></td><td>${esc(vname(v))}${v.year ? ` (${esc(v.year)})` : ''}</td>
        <td class="r">${fmt(v.buyPrice)}</td><td class="r">${fmt(opsTotal(v))}</td><td class="r">${fmt(v.sellPrice)}</td>
        <td class="r ${pcls(profit(v))}">${signed(profit(v))}</td><td class="r">${daysIn(v)}</td></tr>`).join('')}</tbody>
    </table></div>
    <p class="d-note">Net kâr, aracın tüm işlemleri düşülerek hesaplanır (işlemler farklı aylarda yapılmış olabilir).</p>` : ''}`;
  }

  return `
  <div class="doc-bar">
    <button class="ibtn" data-a="back" aria-label="Geri">${I.back}</button>
    <h1>Önizleme</h1>
    <button class="btn pri sm" data-a="sharePdf" id="pdfBtn">${I.share}Paylaş</button>
  </div>
  <div class="doc-wrap">
    <article class="paper" data-file="${esc(pdfName(title))}" data-title="${esc(title)}">
      <header class="d-head">
        <div class="d-brand"><svg class="d-mark" viewBox="0 0 26 24" aria-hidden="true"><polygon points="${MARK_POINTS}" fill="#ffc400"/></svg><div>AUTO<span>LEDGER</span></div></div>
        <div class="d-date">${stamp}</div>
      </header>
      <h2 class="d-title">${esc(title)}</h2>
      ${body}
      <footer class="d-foot"><b>${esc(APP.name)}</b><i></i><a href="${esc(APP.author.url)}" target="_blank" rel="noopener">Developed by ${esc(APP.author.name)}</a></footer>
    </article>
  </div>`;
}

/* ---------- PDF paylaşımı ---------- */
const pdfName = (title) => `${APP.name} - ${title.replace(/·/g, '-').replace(/[\\/:*?"<>|]/g, '').replace(/\s+/g, ' ').trim()}.pdf`;
const pdfState = { key: 0, blob: null, p: null };
let pdfTimer;
function setPdfBtn(text, busy) {
  const b = $('#pdfBtn'); if (!b) return;
  b.innerHTML = `${I.share}${text}`; b.classList.toggle('busy', !!busy);
}
// Paylaşım menüsü yalnızca dokunuş anında açılabildiği için PDF önceden hazırlanır.
function schedulePdf() {
  const key = ++pdfState.key;
  pdfState.blob = null; pdfState.p = null;
  clearTimeout(pdfTimer);
  pdfTimer = setTimeout(() => {
    const paper = $('.paper'); if (!paper || key !== pdfState.key) return;
    pdfState.p = buildPdf(paper).then((b) => { if (key === pdfState.key) pdfState.blob = b; return b; });
    pdfState.p.catch((e) => console.error(e));
  }, 450);
}
async function sharePdfNow() {
  const paper = $('.paper'); if (!paper) return;
  const { file, title } = paper.dataset;
  if (pdfState.blob) {
    try { if (await sharePdf(pdfState.blob, file, title) === 'downloaded') toast('PDF indirildi'); }
    catch (e) { if (e.name !== 'AbortError') { console.error(e); toast('Paylaşılamadı', true); } }
    return;
  }
  setPdfBtn('Hazırlanıyor…', true);
  try {
    if (!pdfState.p) { clearTimeout(pdfTimer); pdfState.p = buildPdf(paper); }
    pdfState.blob = await pdfState.p;
    try {
      if (await sharePdf(pdfState.blob, file, title) === 'downloaded') toast('PDF indirildi');
      setPdfBtn('Paylaş');
    } catch (e) {
      // Hazırlık uzun sürünce telefon paylaşımı engelleyebilir: ikinci dokunuşta açılır.
      if (e.name === 'NotAllowedError') { setPdfBtn('Paylaş'); toast('PDF hazır, paylaşmak için tekrar dokun'); }
      else if (e.name !== 'AbortError') { console.error(e); toast('Paylaşılamadı', true); setPdfBtn('Paylaş'); }
      else setPdfBtn('Paylaş');
    }
  } catch (e) {
    console.error(e); pdfState.p = null; setPdfBtn('Paylaş');
    toast('PDF oluşturulamadı. İnternet bağlantısını kontrol et.', true);
  }
}

/* ---------- settings (seçenekler) ---------- */
function vSettings() {
  const block = (kind, title, hint) => `
  <div class="sec">
    <div class="sec-h"><h3>${title}</h3><span class="cnt">${S.presets[kind].length}</span></div>
    <p class="set-hint">${hint}</p>
    <div class="set-list">${S.presets[kind].map((p, i) => `
      <div class="set-item"><span>${esc(p)}</span>
        <button class="ibtn sm" data-a="movePreset" data-k="${kind}" data-i="${i}" aria-label="Yukarı" ${i ? '' : 'disabled'}>${I.upS}</button>
        <button class="ibtn sm danger" data-a="delPreset" data-k="${kind}" data-i="${i}" aria-label="Sil">${I.close}</button>
      </div>`).join('') || '<div class="exp-empty">Kısayol yok.</div>'}</div>
    <form class="set-add" data-k="${kind}" novalidate>
      <input name="p" placeholder="Yeni kısayol" autocomplete="off" maxlength="40">
      <button class="btn pri sm" type="submit">${I.plus}Ekle</button>
    </form>
  </div>`;
  return `
  ${topBar('Seçenekler')}
  ${block('exp', 'Gider kısayolları', 'Gider eklerken başlık için hızlı seçim butonları.')}
  ${block('op', 'Araç işlem kısayolları', 'Araca işlem eklerken başlık için hızlı seçim butonları.')}
  <div class="sec">
    <div class="sec-h"><h3>Örnek veriler</h3></div>
    <p class="set-hint">Uygulamayı denemek için 6 örnek araç ve 8 örnek gider. Silmek kendi kayıtlarına dokunmaz.</p>
    <div class="grid2">
      <button class="btn" data-a="demoLoad">Örnekleri yükle</button>
      <button class="btn ghost danger-t" data-a="demoClear">Örnekleri sil</button>
    </div>
  </div>
  <div style="height:32px"></div>`;
}
const savePresets = (kind, list) => save(() => setDoc(doc(db, 'settings', 'presets'), { ...S.presets, [kind]: list }));

/* ================= sheets ================= */
function vMenu() {
  const item = (view, icon, label) => {
    const on = S.view === view || (view === 'list' && ['detail', 'form'].includes(S.view)) || (view === 'reports' && S.view === 'doc');
    return `<button class="mi${on ? ' on' : ''}" data-a="nav" data-v="${view}">${icon}<span><b>${label}</b></span></button>`;
  };
  return `
  <div class="sheet-bg" data-a="closeSheet"></div>
  <nav class="drawer">
    <div class="drawer-h">${brandHtml}<button class="ibtn" data-a="closeSheet" aria-label="Kapat">${I.close}</button></div>
    <div class="drawer-nav">
      ${item('home', I.home, 'Anasayfa')}
      ${item('list', I.car, 'Araçlar')}
      ${item('expenses', I.wallet, 'Giderler')}
      ${item('reports', I.report, 'Raporlar')}
      ${item('settings', I.gear, 'Seçenekler')}
    </div>
    <a class="dev-sign" href="${esc(APP.author.url)}" target="_blank" rel="noopener"><span>Developed</span><span>by</span><span>${esc(APP.author.name)}</span></a>
    <div class="drawer-foot">
      <button class="mi" data-a="lock">${I.lock}<span><b>Kilitle</b></span></button>
    </div>
  </nav>`;
}

function entrySheet({ title, formId, presets, data, delAction, submit, ctx = '' }) {
  const d = data || {};
  return `
    <div class="sheet-h"><h3>${title}</h3><button class="ibtn" data-a="closeSheet">${I.close}</button></div>${ctx}
    <form id="${formId}" novalidate>
      <div class="chips">${presets.map((p) => `<button type="button" class="chip${d.title === p ? ' on' : ''}" data-a="chip" data-v="${esc(p)}">${esc(p)}</button>`).join('')}</div>
      <div class="field"><label>Başlık <em>*</em></label><input name="title" autocomplete="off" value="${esc(d.title)}" placeholder="Ör. İlan masrafı"></div>
      <div class="field"><label>Açıklama</label><textarea name="desc" rows="2" placeholder="İsteğe bağlı detay">${esc(d.desc)}</textarea></div>
      <div class="grid2">
        <div class="field"><label>Bedel <em>*</em></label><div class="money"><input name="amount" inputmode="numeric" data-money value="${d.amount ? fmt(d.amount) : ''}" placeholder="0"></div></div>
        <div class="field"><label>Tarih</label><input name="date" type="date" value="${esc(d.date || today())}"></div>
      </div>
      <button class="btn pri block" type="submit" style="margin-top:6px">${submit}</button>
      ${delAction ? `<button class="btn ghost block danger-t" type="button" data-a="${delAction}" style="margin-top:8px">${I.trash}Sil</button>` : ''}
    </form>`;
}

function renderSheet() {
  if (!S.sheet || S.view === 'lock') { sheetEl.innerHTML = ''; return; }
  if (S.sheet === 'menu') { sheetEl.innerHTML = vMenu(); return; }
  let body = '';
  let focus = '[name=title]';
  if (S.sheet === 'gider') {
    const e = S.edit ? S.expenses.find((x) => x.id === S.edit) : null;
    body = entrySheet({ title: e ? 'Gideri düzenle' : 'Gider ekle', formId: 'giderForm', presets: S.presets.exp, data: e, delAction: e ? 'delGider' : null, submit: e ? 'Kaydet' : 'Gideri ekle' });
  } else {
    const v = cur();
    if (!v) { sheetEl.innerHTML = ''; return; }
    if (S.sheet === 'op') {
      const o = S.edit ? (v.ops || []).find((x) => x.id === S.edit) : null;
      body = entrySheet({ title: o ? 'İşlemi düzenle' : 'İşlem ekle', formId: 'opForm', presets: S.presets.op, data: o, delAction: o ? 'delOp' : null, submit: o ? 'Kaydet' : 'İşlemi ekle', ctx: `<div class="sheet-ctx">${plateHtml(v.plate)}<span>${esc(vname(v))}</span></div>` });
    } else if (S.sheet === 'sell') {
      focus = '[name=sellPrice]';
      body = `
      <div class="sheet-h"><h3>Satıldı</h3><button class="ibtn" data-a="closeSheet">${I.close}</button></div>
      <div class="sheet-ctx">${plateHtml(v.plate)}<span>${esc(vname(v))}</span></div>
      <form id="sellForm" novalidate>
        <div class="grid2">
          <div class="field"><label>Satılan fiyat <em>*</em></label><div class="money"><input name="sellPrice" inputmode="numeric" data-money placeholder="0"></div></div>
          <div class="field"><label>Satış tarihi</label><input name="sellDate" type="date" value="${today()}"></div>
        </div>
        <div class="calc">
          <div><span>Alış</span><b>${money(v.buyPrice)}</b></div>
          <div><span>İşlemler</span><b>${money(opsTotal(v))}</b></div>
          <div class="res"><span>Kâr</span><b id="sellPrev">—</b></div>
        </div>
        <button class="btn ok block" type="submit">Satıldı olarak kaydet</button>
      </form>`;
    }
  }
  sheetEl.innerHTML = `<div class="sheet-bg" data-a="closeSheet"></div><div class="sheet">${body}</div>`;
  if (!S.edit) setTimeout(() => sheetEl.querySelector(focus)?.focus(), 250);
}

/* ================= events ================= */
document.addEventListener('click', async (ev) => {
  const el = ev.target.closest('[data-a]');
  if (!el) return;
  const a = el.dataset.a;
  const v = cur();

  switch (a) {
    case 'pin': pressPin(el.dataset.k); break;
    case 'menu': openSheet('menu'); break;
    case 'nav': root(el.dataset.v); break;
    case 'goTab': S.tab = el.dataset.v; root('list'); break;
    case 'homeGider': openSheet('gider'); break;
    case 'lock': lock(); break;
    case 'tab': S.tab = el.dataset.v; render(); break;
    case 'open': go('detail', el.dataset.id); break;
    case 'new': go('form', null); break;
    case 'edit': go('form', S.id); break;
    case 'docOne': go('doc', S.id); break;
    case 'docCust': go('cdoc', S.id); break;
    case 'docAll': go('doc', null); break;
    case 'sharePdf': sharePdfNow(); break;
    case 'back': back(); break;
    case 'closeSheet': back(); break;
    case 'addOp': openSheet('op'); break;
    case 'editOp': openSheet('op', el.dataset.oid); break;
    case 'sell': openSheet('sell'); break;
    case 'addGider': openSheet('gider'); break;
    case 'editGider': openSheet('gider', el.dataset.eid); break;
    case 'repMode': S.rep.mode = el.dataset.v; render(); break;
    case 'repPrev':
    case 'repNext': {
      const d = a === 'repNext' ? 1 : -1;
      if (S.rep.mode === 'year') S.rep.y += d;
      else { S.rep.m += d; if (S.rep.m < 0) { S.rep.m = 11; S.rep.y--; } if (S.rep.m > 11) { S.rep.m = 0; S.rep.y++; } }
      render(); break;
    }
    case 'rmPhoto': {
      pendingPhoto = null;
      const pick = $('#pick');
      pick.classList.remove('has'); pick.querySelector('img')?.remove(); el.remove();
      break;
    }
    case 'chip': {
      const f = el.closest('form');
      f.querySelector('[name=title]').value = el.dataset.v;
      f.querySelectorAll('.chip').forEach((c) => c.classList.toggle('on', c === el));
      f.querySelector('[name=amount]').focus();
      break;
    }
    case 'delOp': {
      const o = (v.ops || []).find((x) => x.id === S.edit);
      if (!o || !confirm(`"${o.title}" işlemi silinsin mi?`)) return;
      if (await save(() => updateDoc(vdoc(v.id), { ops: v.ops.filter((x) => x.id !== o.id), updatedAt: serverTimestamp() }), 'İşlem silindi')) back();
      break;
    }
    case 'delGider': {
      const e = S.expenses.find((x) => x.id === S.edit);
      if (!e || !confirm(`"${e.title}" gideri silinsin mi?`)) return;
      if (await save(() => deleteDoc(edoc(e.id)), 'Gider silindi')) back();
      break;
    }
    case 'demoLoad': await loadDemo({ db, doc, setDoc }); toast('Örnek veriler yüklendi'); break;
    case 'demoClear':
      if (!confirm('Örnek araçlar ve giderler silinsin mi? Kendi kayıtların silinmez.')) return;
      await clearDemo({ db, doc, deleteDoc, ids }); toast('Örnek veriler silindi'); break;
    case 'delPreset': {
      const k = el.dataset.k; const i = +el.dataset.i;
      const list = S.presets[k].filter((_, j) => j !== i);
      S.presets = { ...S.presets, [k]: list }; render();
      await savePresets(k, list);
      break;
    }
    case 'movePreset': {
      const k = el.dataset.k; const i = +el.dataset.i; if (!i) break;
      const list = [...S.presets[k]]; [list[i - 1], list[i]] = [list[i], list[i - 1]];
      S.presets = { ...S.presets, [k]: list }; render();
      await savePresets(k, list);
      break;
    }
    case 'unsell':
      if (!confirm('Satış kaydı geri alınsın mı? Araç tekrar garaja döner.')) return;
      await save(() => updateDoc(vdoc(v.id), { status: 'stock', sellPrice: null, sellDate: null, updatedAt: serverTimestamp() }), 'Araç garaja döndü');
      break;
    case 'del':
      if (!confirm(`${v.plate} plakalı araç ve tüm işlemleri silinsin mi? Bu işlem geri alınamaz.`)) return;
      deleteDoc(vdoc(v.id)).catch(() => toast('Silinemedi', true));
      deleteDoc(pdoc(v.id)).catch(() => {});
      photoCache.delete(v.id);
      history.replaceState({ view: 'list' }, '');
      S.view = 'list'; S.id = null; render();
      toast('Araç silindi');
      break;
  }
});

// Yerel veritabanına yazma: arayüzü bekletmeden kaydet, hata olursa bildir.
async function save(fn, okMsg) {
  try {
    const p = fn();
    await Promise.race([p, new Promise((r) => setTimeout(r, 1500))]);
    p.catch((e) => { console.error(e); toast('Kaydedilemedi', true); });
    if (okMsg) toast(okMsg);
    return true;
  } catch (e) { console.error(e); toast('Kaydedilemedi', true); return false; }
}

document.addEventListener('change', async (ev) => {
  const t = ev.target;
  if (t.id === 'fBrand') {
    const f = t.form;
    const isOther = t.value === OTHER;
    const bo = f.brandOther; bo.classList.toggle('hide', !isOther);
    const ms = f.querySelector('#fModel');
    ms.disabled = !t.value;
    ms.innerHTML = isOther ? selOpts([], OTHER, 'Model seç') : modelOpts(t.value, '');
    f.modelOther.classList.toggle('hide', !isOther);
    if (!isOther) f.modelOther.value = '';
    if (isOther) bo.focus();
    refreshSpecs(f);
    return;
  }
  if (t.id === 'fModel') {
    const mo = t.form.modelOther;
    mo.classList.toggle('hide', t.value !== OTHER);
    if (t.value === OTHER) mo.focus();
    refreshSpecs(t.form);
    return;
  }
  if (t.id === 'fEngine' || t.id === 'fPack') {
    const o = t.form[`${t.name}Other`];
    o.classList.toggle('hide', t.value !== OTHER);
    if (t.value === OTHER) o.focus();
    return;
  }
  if (t.id === 'photoIn' && t.files[0]) {
    const v = cur();
    toast('Fotoğraf işleniyor…');
    try { const ph = await processPhoto(t.files[0]); await save(() => savePhoto(v.id, ph), 'Fotoğraf kaydedildi'); render(); }
    catch (e) { toast('Fotoğraf okunamadı', true); }
  }
  if (t.id === 'formPhoto' && t.files[0]) {
    try {
      pendingPhoto = await processPhoto(t.files[0]);
      const pick = $('#pick');
      pick.classList.add('has');
      pick.querySelector('img')?.remove();
      pick.insertAdjacentHTML('afterbegin', `<img src="${pendingPhoto.thumb}" alt="">`);
      if (!$('[data-a=rmPhoto]')) pick.insertAdjacentHTML('afterend', '<button type="button" class="link" data-a="rmPhoto" style="color:var(--mut)">Fotoğrafı kaldır</button>');
      t.value = '';
    } catch (e) { toast('Fotoğraf okunamadı', true); }
  }
});

document.addEventListener('input', (ev) => {
  const t = ev.target;
  if (t.id === 'q') {
    S.search = t.value;
    const pos = t.selectionStart;
    render();
    const q = $('#q'); q.focus(); q.setSelectionRange(pos, pos);
    return;
  }
  if (t.hasAttribute('data-money')) {
    const n = parseNum(t.value);
    t.value = n ? fmt(n) : '';
  }
  if (t.name === 'title' && t.form && t.form.querySelector('.chips')) {
    t.form.querySelectorAll('.chip').forEach((c) => c.classList.toggle('on', c.dataset.v.toLocaleLowerCase('tr-TR') === t.value.trim().toLocaleLowerCase('tr-TR')));
  }
  if (t.name === 'plate') {
    const atEnd = t.selectionStart === t.value.length;
    const v = fmtPlateLive(t.value);
    if (v !== t.value) { t.value = v; if (atEnd) t.setSelectionRange(v.length, v.length); }
  }
  if (t.name === 'year') t.value = t.value.replace(/\D/g, '').slice(0, 4);
  if (t.closest('#sellForm') && t.name === 'sellPrice') {
    const v = cur(); const n = parseNum(t.value); const out = $('#sellPrev');
    if (!n) { out.textContent = '—'; out.className = ''; return; }
    const p = n - cost(v);
    out.textContent = signed(p);
    out.className = pcls(p);
  }
});

document.addEventListener('focusout', (ev) => {
  if (ev.target.name === 'plate') ev.target.value = normPlate(ev.target.value);
});

document.addEventListener('keydown', (ev) => {
  if (S.view === 'lock') {
    if (/^\d$/.test(ev.key)) pressPin(ev.key);
    else if (ev.key === 'Backspace') pressPin('del');
    return;
  }
  if (ev.key === 'Escape' && S.sheet) back();
});

function entryFromForm(d) {
  const amount = parseNum(d.amount);
  if (!d.title.trim()) { toast('Başlık gerekli', true); return null; }
  if (!amount) { toast('Bedel gerekli', true); return null; }
  return { title: cap(d.title), desc: d.desc.trim(), amount, date: d.date || today() };
}

document.addEventListener('submit', async (ev) => {
  ev.preventDefault();
  const f = ev.target;
  const d = Object.fromEntries(new FormData(f).entries());

  if (f.id === 'vForm') {
    const plate = normPlate(d.plate);
    if (!plate) return toast('Plaka gerekli', true);
    const brand = (d.brand === OTHER ? d.brandOther || '' : d.brand || '').trim();
    const model = (d.model === OTHER ? d.modelOther || '' : d.model || '').trim();
    if (!brand) return toast('Marka gerekli', true);
    const engine = (d.engine === OTHER ? d.engineOther || '' : d.engine || '').trim();
    const pack = (d.pack === OTHER ? d.packOther || '' : d.pack || '').trim();
    if (!parseNum(d.buyPrice)) return toast('Alış fiyatı gerekli', true);
    const data = {
      plate, brand, model, year: d.year || '', engine, pack, trim: [engine, pack].filter(Boolean).join(' '),
      buyPrice: parseNum(d.buyPrice), buyDate: d.buyDate || today(),
      notes: d.notes.trim(), updatedAt: serverTimestamp(),
    };
    if ('sellPrice' in d) Object.assign(data, { sellPrice: parseNum(d.sellPrice), sellDate: d.sellDate || today() });
    if (pendingPhoto) data.thumb = pendingPhoto.thumb;
    if (pendingPhoto === null) data.thumb = null;
    const dup = S.vehicles.find((x) => x.plate === plate && x.status !== 'sold' && x.id !== S.id);
    if (dup && !confirm(`${plate} plakalı araç zaten garajda. Yine de kaydedilsin mi?`)) return;

    const id = S.id || doc(vcol()).id;
    const photoOp = () => {
      if (pendingPhoto) { photoCache.set(id, pendingPhoto.full); return setDoc(pdoc(id), { data: pendingPhoto.full }); }
      if (pendingPhoto === null) { photoCache.delete(id); return deleteDoc(pdoc(id)); }
      return Promise.resolve();
    };
    if (S.id) {
      if (await save(() => Promise.all([updateDoc(vdoc(id), data), photoOp()]), 'Kaydedildi')) back();
    } else {
      const full = { ...data, status: 'stock', ops: [], createdAt: serverTimestamp() };
      if (await save(() => Promise.all([setDoc(vdoc(id), full), photoOp()]), 'Araç eklendi')) {
        if (!S.vehicles.some((x) => x.id === id)) S.vehicles = [...S.vehicles, { id, ...full }];
        history.replaceState({ view: 'detail', id }, '');
        S.view = 'detail'; S.id = id; render(); window.scrollTo(0, 0);
      }
    }
    return;
  }

  if (f.classList.contains('set-add')) {
    const k = f.dataset.k; const p = cap(d.p);
    if (!p) return;
    if (S.presets[k].some((x) => x.toLocaleLowerCase('tr-TR') === p.toLocaleLowerCase('tr-TR'))) return toast('Bu kısayol zaten var', true);
    const list = [...S.presets[k], p];
    S.presets = { ...S.presets, [k]: list }; render();
    await savePresets(k, list);
    toast(`"${p}" eklendi`);
    $(`.set-add[data-k=${k}] input`)?.focus();
    return;
  }

  if (f.id === 'giderForm') {
    const e = entryFromForm(d); if (!e) return;
    const ok = S.edit
      ? await save(() => updateDoc(edoc(S.edit), { ...e, updatedAt: serverTimestamp() }), 'Gider güncellendi')
      : await save(() => setDoc(doc(ecol()), { ...e, createdAt: serverTimestamp() }), 'Gider eklendi');
    if (ok) back();
    return;
  }

  const v = cur();
  if (f.id === 'opForm') {
    const e = entryFromForm(d); if (!e) return;
    const ops = S.edit
      ? (v.ops || []).map((o) => (o.id === S.edit ? { ...o, ...e } : o))
      : [...(v.ops || []), { id: uid(), ...e }];
    if (await save(() => updateDoc(vdoc(v.id), { ops, updatedAt: serverTimestamp() }), S.edit ? 'İşlem güncellendi' : 'İşlem eklendi')) back();
    return;
  }

  if (f.id === 'sellForm') {
    const sellPrice = parseNum(d.sellPrice);
    if (!sellPrice) return toast('Satılan fiyat gerekli', true);
    const p = sellPrice - cost(v);
    if (await save(() => updateDoc(vdoc(v.id), { status: 'sold', sellPrice, sellDate: d.sellDate || today(), updatedAt: serverTimestamp() }), `${soldText(p)}`)) back();
  }
});

/* ================= boot ================= */
if (isUnlocked()) unlock();
else lock();
