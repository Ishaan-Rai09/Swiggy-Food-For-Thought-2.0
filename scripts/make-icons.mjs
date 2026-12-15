import { deflateSync } from "node:zlib";
import { mkdirSync, writeFileSync } from "node:fs";

const CRC_TABLE = (() => {
  const table = new Int32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[n] = c;
  }
  return table;
})();

function crc32(buf) {
  let c = 0xffffffff;
  for (const byte of buf) c = CRC_TABLE[(c ^ byte) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const body = Buffer.concat([Buffer.from(type, "ascii"), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body));
  return Buffer.concat([len, body, crc]);
}

function png(size, draw) {
  const bytesPerPixel = 3;
  const raw = Buffer.alloc(size * (1 + size * bytesPerPixel));
  for (let y = 0; y < size; y++) {
    raw[y * (1 + size * bytesPerPixel)] = 0;
    for (let x = 0; x < size; x++) {
      const [r, g, b] = draw(x, y);
      const offset = y * (1 + size * bytesPerPixel) + 1 + x * bytesPerPixel;
      raw[offset] = r;
      raw[offset + 1] = g;
      raw[offset + 2] = b;
    }
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8;
  ihdr[9] = 2;
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk("IHDR", ihdr),
    chunk("IDAT", deflateSync(raw, { level: 9 })),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

const INK = [23, 43, 58];
const ORANGE = [243, 107, 53];
const IVORY = [247, 245, 240];

function insideRoundedRect(x, y, left, top, right, bottom, radius) {
  if (x < left || x >= right || y < top || y >= bottom) return false;
  const cx = Math.min(Math.max(x, left + radius), right - radius);
  const cy = Math.min(Math.max(y, top + radius), bottom - radius);
  return (x - cx) ** 2 + (y - cy) ** 2 <= radius ** 2;
}

function drawIcon(size, padded) {
  const pad = padded ? size * 0.09 : 0;
  const radius = size * (padded ? 0.12 : 0.18);
  // Mark geometry: bold "F" built from blocks, scaled to the tile.
  const tile = { left: pad, top: pad, right: size - pad, bottom: size - pad };
  const w = tile.right - tile.left;
  const h = tile.bottom - tile.top;
  const stemX = tile.left + w * 0.3;
  const stemTop = tile.top + h * 0.24;
  const stemBottom = tile.top + h * 0.76;
  const stemW = w * 0.12;
  const armTopH = h * 0.11;
  const armMidH = h * 0.1;
  const armLongEnd = tile.left + w * 0.72;
  const armShortEnd = tile.left + w * 0.6;

  return (x, y) => {
    if (!insideRoundedRect(x, y, tile.left, tile.top, tile.right, tile.bottom, radius)) {
      return padded ? [247, 245, 240] : INK;
    }
    // Background: orange tile on ivory page, or full orange for maskable.
    let color = ORANGE;

    const inStem = x >= stemX && x <= stemX + stemW && y >= stemTop && y <= stemBottom;
    const inTopArm =
      y >= stemTop && y <= stemTop + armTopH && x >= stemX && x <= armLongEnd;
    const inMidArm =
      y >= stemTop + h * 0.2 && y <= stemTop + h * 0.2 + armMidH && x >= stemX && x <= armShortEnd;

    if (inStem || inTopArm || inMidArm) color = [255, 255, 255];

    // Small ink notch at the corner keeps the mark from reading as a plain block.
    if (x > tile.right - w * 0.16 && y > tile.bottom - h * 0.16) {
      const inDot =
        (x - (tile.right - w * 0.1)) ** 2 + (y - (tile.bottom - h * 0.1)) ** 2 <= (w * 0.035) ** 2;
      if (inDot) color = ORANGE;
    }
    return color;
  };
}

mkdirSync("public/icons", { recursive: true });
writeFileSync("public/icons/icon-512.png", png(512, drawIcon(512, false)));
writeFileSync("public/icons/icon-192.png", png(192, drawIcon(192, false)));
writeFileSync("public/icons/apple-touch-icon.png", png(180, drawIcon(180, false)));
writeFileSync("public/icons/icon-maskable-512.png", png(512, drawIcon(512, true)));
console.log("icons written");
