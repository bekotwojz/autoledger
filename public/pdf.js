// Rapor belgesini (.paper) A4 PDF'e çevirir; telefonda paylaşım menüsünü (WhatsApp vb.) açar.
// Kütüphaneler ilk kullanımda CDN'den yüklenir.
const LIBS = [
  'https://cdn.jsdelivr.net/npm/html2canvas@1.4.1/dist/html2canvas.min.js',
  'https://cdn.jsdelivr.net/npm/jspdf@2.5.1/dist/jspdf.umd.min.js',
];
let libsP;
function loadLibs() {
  if (!libsP) {
    libsP = Promise.all(LIBS.map((src) => new Promise((res, rej) => {
      const s = document.createElement('script');
      s.src = src; s.async = true; s.onload = res; s.onerror = () => rej(new Error(`yüklenemedi: ${src}`));
      document.head.appendChild(s);
    }))).catch((e) => { libsP = null; throw e; });
  }
  return libsP;
}

const W = 794;            // A4 genişliği (96 dpi)
const H = Math.round(W * 297 / 210);
const M = 34;             // sayfa kenar boşluğu (px)

/** .paper öğesinden PDF Blob üretir. */
export async function buildPdf(paper) {
  await loadLibs();
  await document.fonts?.ready;
  const host = document.createElement('div');
  host.style.cssText = `position:fixed;left:-20000px;top:0;width:${W}px;background:#fff;z-index:-1`;
  const clone = paper.cloneNode(true);
  clone.classList.add('pdf');
  host.appendChild(clone);
  document.body.appendChild(host);
  try {
    await Promise.all([...clone.querySelectorAll('img')].map((im) => (im.complete ? 0 : new Promise((r) => { im.onload = im.onerror = r; }))));
    const top0 = clone.getBoundingClientRect().top;
    // sayfa kesme noktaları: satır, bölüm ve başlık altları
    const cuts = [...clone.querySelectorAll('tr, section, .d-h3, .d-sum, .d-note, .d-head, .d-title, .d-veh-h, .d-notes, .d-empty, table')]
      .map((el) => Math.round(el.getBoundingClientRect().bottom - top0)).sort((a, b) => a - b);
    const scale = 2;
    const canvas = await window.html2canvas(clone, { scale, backgroundColor: '#ffffff', useCORS: true, logging: false, windowWidth: W });
    const total = canvas.height / scale;
    const sliceH = H - 2 * M;

    const { jsPDF } = window.jspdf;
    const pdf = new jsPDF({ unit: 'px', format: [W, H], hotfixes: ['px_scaling'], compress: true });
    let y = 0; let page = 0;
    while (y < total - 2) {
      let end = Math.min(total, y + sliceH);
      if (end < total) {
        const c = cuts.filter((v) => v > y + sliceH * 0.5 && v <= y + sliceH).pop();
        if (c) end = c;
      }
      const h = end - y;
      const pc = document.createElement('canvas');
      pc.width = canvas.width; pc.height = Math.ceil(h * scale);
      const ctx = pc.getContext('2d');
      ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, pc.width, pc.height);
      ctx.drawImage(canvas, 0, Math.floor(y * scale), canvas.width, pc.height, 0, 0, pc.width, pc.height);
      if (page) pdf.addPage([W, H]);
      pdf.addImage(pc.toDataURL('image/jpeg', 0.9), 'JPEG', 0, page ? M : 0, W, h);
      y = end; page++;
    }
    return pdf.output('blob');
  } finally {
    host.remove();
  }
}

/** PDF'i paylaş (telefon) ya da indir (bilgisayar). Kullanıcı dokunuşu içinde çağrılmalı. */
export async function sharePdf(blob, filename, title) {
  const file = new File([blob], filename, { type: 'application/pdf' });
  if (navigator.canShare && navigator.canShare({ files: [file] })) {
    await navigator.share({ files: [file], title });
    return 'shared';
  }
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = filename;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
  return 'downloaded';
}
