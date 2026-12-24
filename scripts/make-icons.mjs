// Vẽ biểu tượng cài đặt bằng mã (không dùng hình có sẵn): tàu đổ bộ trắng cam trên nền trời đêm.
import { deflateSync } from 'node:zlib';
import { writeFileSync, mkdirSync } from 'node:fs';

const crcTable = Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
const crc = b => { let c = 0xffffffff; for (const x of b) c = crcTable[(c ^ x) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
function png(size, px) {
  const raw = Buffer.alloc((size * 4 + 1) * size);
  for (let y = 0; y < size; y++) { raw[y * (size * 4 + 1)] = 0; px.copy(raw, y * (size * 4 + 1) + 1, y * size * 4, (y + 1) * size * 4); }
  const chunk = (t, d) => { const l = Buffer.alloc(4); l.writeUInt32BE(d.length); const td = Buffer.concat([Buffer.from(t), d]); const c = Buffer.alloc(4); c.writeUInt32BE(crc(td)); return Buffer.concat([l, td, c]); };
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(size, 0); ihdr.writeUInt32BE(size, 4); ihdr[8] = 8; ihdr[9] = 6;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]);
}
const hex = h => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
const INK = hex('#1b2430'), TEAL = hex('#2fa7a0'), SAND = hex('#e9c083'), WHITE = hex('#f3f6f4'), ORANGE = hex('#f0562b');

function render(size, pad) {
  const px = Buffer.alloc(size * size * 4);
  const S = 4; // khử răng cưa bằng lấy mẫu 4×4
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    let acc = [0, 0, 0];
    for (let sy = 0; sy < S; sy++) for (let sx = 0; sx < S; sx++) {
      // toạ độ chuẩn hoá trong vùng an toàn
      const u = ((x + (sx + 0.5) / S) / size - 0.5) / (1 - pad * 2) + 0.5;
      const v = ((y + (sy + 0.5) / S) / size - 0.5) / (1 - pad * 2) + 0.5;
      acc = acc.map((a, i) => a + shade(u, v)[i]);
    }
    const o = (y * size + x) * 4;
    px[o] = acc[0] / (S * S); px[o + 1] = acc[1] / (S * S); px[o + 2] = acc[2] / (S * S); px[o + 3] = 255;
  }
  return png(size, px);
}
function shade(u, v) {
  // Trái Đất phía dưới
  const dE = Math.hypot(u - 0.5, v - 1.45);
  if (dE < 0.72) return dE > 0.69 ? INK : (Math.hypot(u - 0.36, v - 0.86) < 0.16 ? SAND : TEAL);
  // tàu: thân bo tròn
  const bx = 0.5, top = 0.16, bot = 0.62, hw = 0.15;
  const inBody = (uu, vv, w) => { if (vv < top - w || vv > bot + w) return false; const r = hw + w; const cy = Math.min(Math.max(vv, top + hw), bot - hw); return Math.hypot(uu - bx, vv - cy) <= r || (Math.abs(uu - bx) <= r && vv >= top + hw && vv <= bot - hw); };
  if (inBody(u, v, 0)) {
    if (Math.abs(u - bx) < 0.085 && v > 0.27 && v < 0.35) return TEAL;
    if (v > 0.43 && v < 0.48) return ORANGE;
    return WHITE;
  }
  if (inBody(u, v, 0.03)) return INK;
  // lửa
  const fv = (v - bot) / 0.22;
  if (fv > 0 && fv < 1 && Math.abs(u - bx) < 0.08 * (1 - fv)) return ORANGE;
  return INK;
}

mkdirSync('public/icons', { recursive: true });
writeFileSync('public/icons/icon-192.png', render(192, 0.04));
writeFileSync('public/icons/icon-512.png', render(512, 0.04));
writeFileSync('public/icons/maskable-512.png', render(512, 0.14));
writeFileSync('public/icons/apple-touch-icon.png', render(180, 0.08));
console.log('Đã vẽ 4 biểu tượng');
