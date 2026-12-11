// Sarı "A" (koyu zemin) uygulama ikonlarını PNG olarak üretir: node tools/make-icons.js
const fs = require('fs'); const zlib = require('zlib'); const path = require('path');
const POLY = [[207,108],[305,108],[416,403],[324,403],[256,219],[188,403],[96,403]]; // "A" (Λ) işareti, 512 birimlik
const BG = [11, 11, 12]; const FG = [255, 196, 0];
const inside = (x, y, poly) => { let c = false; for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) { const [xi, yi] = poly[i], [xj, yj] = poly[j]; if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) c = !c; } return c; };
const crcT = Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
const crc = (b) => { let c = 0xffffffff; for (const x of b) c = crcT[(c ^ x) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
const chunk = (t, d) => { const l = Buffer.alloc(4); l.writeUInt32BE(d.length); const td = Buffer.concat([Buffer.from(t), d]); const c = Buffer.alloc(4); c.writeUInt32BE(crc(td)); return Buffer.concat([l, td, c]); };
function png(size, scale) { // scale: V'nin ikon içindeki oranı (maskable için küçültülür)
  const ss = 4; const raw = Buffer.alloc((size * 3 + 1) * size);
  const off = 256 * (1 - scale);
  const poly = POLY.map(([x, y]) => [off + x * scale, off + y * scale]);
  for (let y = 0; y < size; y++) {
    raw[y * (size * 3 + 1)] = 0;
    for (let x = 0; x < size; x++) {
      let hit = 0;
      for (let sy = 0; sy < ss; sy++) for (let sx = 0; sx < ss; sx++) if (inside(((x + (sx + .5) / ss) / size) * 512, ((y + (sy + .5) / ss) / size) * 512, poly)) hit++;
      const a = hit / (ss * ss); const o = y * (size * 3 + 1) + 1 + x * 3;
      for (let k = 0; k < 3; k++) raw[o + k] = Math.round(BG[k] + (FG[k] - BG[k]) * a);
    }
  }
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(size, 0); ihdr.writeUInt32BE(size, 4); ihdr[8] = 8; ihdr[9] = 2;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', zlib.deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]);
}
const out = path.join(__dirname, '..', 'public');
[['favicon-32.png', 32, 1], ['apple-touch-icon.png', 180, 0.9], ['icon-192.png', 192, 1], ['icon-512.png', 512, 1], ['icon-maskable-512.png', 512, 0.72]]
  .forEach(([f, s, sc]) => { fs.writeFileSync(path.join(out, f), png(s, sc)); console.log(f); });
