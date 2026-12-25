// Minimalist analog cassette waveform icon generator (180, 192, 512 PNG).
// Zero external dependencies; pure Node zlib CRC32 PNG encoder.
import { deflateSync, crc32 } from 'node:zlib';
import { mkdirSync, writeFileSync } from 'node:fs';

function u32(n) {
  const b = Buffer.alloc(4);
  b.writeUInt32BE(n >>> 0);
  return b;
}

function chunk(type, data) {
  const input = Buffer.concat([Buffer.from(type), data]);
  return Buffer.concat([u32(data.length), input, u32(crc32(input))]);
}

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

function blend(bg, fg, alpha) {
  const a = clamp(alpha, 0, 1);
  return [
    Math.round(bg[0] * (1 - a) + fg[0] * a),
    Math.round(bg[1] * (1 - a) + fg[1] * a),
    Math.round(bg[2] * (1 - a) + fg[2] * a)
  ];
}

function roundedBoxDist(px, py, cx, cy, hw, hh, r) {
  const qx = Math.abs(px - cx) - hw + r;
  const qy = Math.abs(py - cy) - hh + r;
  const out = Math.hypot(Math.max(qx, 0), Math.max(qy, 0));
  const inside = Math.min(Math.max(qx, qy), 0);
  return out + inside - r;
}

function drawIcon(size) {
  const buf = Buffer.alloc((size * 3 + 1) * size);
  const bg = [0x22, 0x26, 0x22];       // deep olive charcoal
  const shell = [0xee, 0xe9, 0xde];    // warm matte alabaster deck body
  const shellShade = [0xd8, 0xd0, 0xc1];
  const well = [0x1c, 0x20, 0x1d];     // recessed cassette glass window
  const hubRing = [0xee, 0xe9, 0xde];
  const waveIdle = [0x6e, 0xad, 0x95]; // sage echo green
  const wavePeak = [0xd6, 0x62, 0x45]; // studio terracotta REC accent
  const barHeights = [0.14, 0.28, 0.56, 0.86, 0.62, 0.34, 0.18];
  const aa = 1.5 / size;

  for (let y = 0; y < size; y++) {
    const py = (y + 0.5) / size;
    const rowStart = y * (size * 3 + 1);
    buf[rowStart] = 0;
    for (let x = 0; x < size; x++) {
      const px = (x + 0.5) / size;
      let col = bg;

      // Subtle cassette shell card centered inside icon safe zone
      const cardD = roundedBoxDist(px, py, 0.5, 0.5, 0.34, 0.25, 0.055);
      if (cardD < aa) {
        const cardA = clamp(0.5 - cardD / aa, 0, 1);
        const shade = py > 0.68 ? shellShade : shell;
        col = blend(col, shade, cardA);
      }

      // Inner dark tape window
      const winD = roundedBoxDist(px, py, 0.5, 0.455, 0.265, 0.125, 0.028);
      if (winD < aa) {
        col = blend(col, well, clamp(0.5 - winD / aa, 0, 1));
      }

      // Left and right geometric reel hubs
      for (const rx of [0.33, 0.67]) {
        const d = Math.hypot(px - rx, py - 0.455);
        const outerA = clamp((0.068 - d) / aa + 0.5, 0, 1);
        if (outerA > 0) col = blend(col, hubRing, outerA * 0.92);
        const innerA = clamp((0.032 - d) / aa + 0.5, 0, 1);
        if (innerA > 0) col = blend(col, well, innerA);
      }

      // Center waveform echo bars inside tape window
      for (let i = 0; i < barHeights.length; i++) {
        const bx = 0.5 + (i - 3) * 0.028;
        const bh = barHeights[i] * 0.088;
        const bd = roundedBoxDist(px, py, bx, 0.455, 0.009, bh, 0.009);
        if (bd < aa) {
          const barCol = i === 3 || i === 2 || i === 4 ? wavePeak : waveIdle;
          col = blend(col, barCol, clamp(0.5 - bd / aa, 0, 1));
        }
      }

      // Subtle bottom cassette trapezoid lip slot dots
      for (const dx of [0.39, 0.5, 0.61]) {
        const d = Math.hypot(px - dx, py - 0.685);
        const dotA = clamp((0.017 - d) / aa + 0.5, 0, 1);
        if (dotA > 0) col = blend(col, bg, dotA * 0.72);
      }

      const off = rowStart + 1 + x * 3;
      buf[off] = col[0];
      buf[off + 1] = col[1];
      buf[off + 2] = col[2];
    }
  }

  return Buffer.concat([
    Buffer.from('89504e470d0a1a0a', 'hex'),
    chunk('IHDR', Buffer.concat([u32(size), u32(size), Buffer.from([8, 2, 0, 0, 0])])),
    chunk('IDAT', deflateSync(buf, { level: 9 })),
    chunk('IEND', Buffer.alloc(0))
  ]);
}

mkdirSync('icons', { recursive: true });
for (const size of [180, 192, 512]) {
  writeFileSync(`icons/app-${size}.png`, drawIcon(size));
}
console.log('Generated auto-echo icons: 180, 192, 512');
