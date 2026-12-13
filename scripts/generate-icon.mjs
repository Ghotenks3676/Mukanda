import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

const size = 512;
const raw = Buffer.alloc(size * (1 + size * 4));

function setPixel(x, y, r, g, b, a = 255) {
  if (x < 0 || x >= size || y < 0 || y >= size) return;
  const rowOffset = y * (1 + size * 4);
  const idx = rowOffset + 1 + x * 4;
  raw[idx] = r;
  raw[idx + 1] = g;
  raw[idx + 2] = b;
  raw[idx + 3] = a;
}

function distToSegment(px, py, x1, y1, x2, y2) {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const lenSq = dx * dx + dy * dy;
  if (lenSq === 0) return Math.hypot(px - x1, py - y1);
  let t = ((px - x1) * dx + (py - y1) * dy) / lenSq;
  t = Math.max(0, Math.min(1, t));
  return Math.hypot(px - (x1 + t * dx), py - (y1 + t * dy));
}

for (let y = 0; y < size; y++) {
  raw[y * (1 + size * 4)] = 0; // filter type 0
  for (let x = 0; x < size; x++) {
    // Rounded square mask (radius 96)
    const pad = 20;
    const rad = 96;
    const cx = Math.max(pad + rad, Math.min(size - pad - rad, x));
    const cy = Math.max(pad + rad, Math.min(size - pad - rad, y));
    const inRect =
      x >= pad &&
      x < size - pad &&
      y >= pad &&
      y < size - pad &&
      ((x >= pad + rad && x < size - pad - rad) ||
        (y >= pad + rad && y < size - pad - rad) ||
        Math.hypot(x - cx, y - cy) <= rad);

    if (!inRect) {
      setPixel(x, y, 0, 0, 0, 0);
      continue;
    }

    // Background #0B1016
    let r = 11;
    let g = 16;
    let b = 22;

    // Subtle inner border #223040
    const innerPad = 32;
    const innerRad = 84;
    const icx = Math.max(innerPad + innerRad, Math.min(size - innerPad - innerRad, x));
    const icy = Math.max(innerPad + innerRad, Math.min(size - innerPad - innerRad, y));
    const inInner =
      x >= innerPad &&
      x < size - innerPad &&
      y >= innerPad &&
      y < size - innerPad &&
      ((x >= innerPad + innerRad && x < size - innerPad - innerRad) ||
        (y >= innerPad + innerRad && y < size - innerPad - innerRad) ||
        Math.hypot(x - icx, y - icy) <= innerRad);
    if (!inInner) {
      r = 34;
      g = 48;
      b = 64;
    }

    // Cyan vertical stem (K spine)
    if (distToSegment(x, y, 160, 136, 160, 376) <= 18) {
      r = 44;
      g = 177;
      b = 216;
    }

    // White angled K arms
    if (
      distToSegment(x, y, 344, 144, 200, 256) <= 18 ||
      distToSegment(x, y, 200, 256, 344, 368) <= 18
    ) {
      r = 230;
      g = 237;
      b = 245;
    }

    // Blue accent node
    if (Math.hypot(x - 360, y - 144) <= 22) {
      r = 59;
      g = 130;
      b = 246;
    }

    setPixel(x, y, r, g, b, 255);
  }
}

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c ^= buf[i];
    for (let k = 0; k < 8; k++) {
      c = (c >>> 1) ^ (c & 1 ? 0xedb88320 : 0);
    }
  }
  return (c ^ 0xffffffff) >>> 0;
}

function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const t = Buffer.from(type, 'ascii');
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(Buffer.concat([t, data])), 0);
  return Buffer.concat([len, t, data, crc]);
}

const ihdr = Buffer.alloc(13);
ihdr.writeUInt32BE(size, 0);
ihdr.writeUInt32BE(size, 4);
ihdr[8] = 8; // bit depth
ihdr[9] = 6; // RGBA
ihdr[10] = 0;
ihdr[11] = 0;
ihdr[12] = 0;

const png = Buffer.concat([
  Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
  chunk('IHDR', ihdr),
  chunk('IDAT', zlib.deflateSync(raw)),
  chunk('IEND', Buffer.alloc(0)),
]);

const outPath = path.resolve('apps/ide/src-tauri/app-icon.png');
fs.mkdirSync(path.dirname(outPath), { recursive: true });
fs.writeFileSync(outPath, png);
console.log('Generated', outPath, png.length, 'bytes');
