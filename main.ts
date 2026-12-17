// Brewed to Perfection: A Sleepy Owl Barista's First Latte Art
// make.fun bounty u-anhtan7d123-brewed-to-perfection-a-sleepy-owl-ce6116db
// Pure Node.js stdlib only. Procedural storybook illustration, 1024x1024.
// Renders at 2x supersampling, downsamples, encodes PNG via zlib.
//
// Usage: node main.ts   -> writes /output/entry.png (and ./entry.png as preview)

import * as fs from "node:fs";
import * as path from "node:path";
import * as zlib from "node:zlib";

const W = 1024;
const H = 1024;
const SS = 2; // supersampling factor
const SW = W * SS;
const SH = H * SS;

type RGB = [number, number, number];

function hex(h: string): RGB {
  const n = parseInt(h.slice(1), 16);
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
}

function mix(a: RGB, b: RGB, t: number): RGB {
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
}

// ---------------------------------------------------------------------------
// Canvas: float RGB buffer at supersampled resolution, source-over blending.
// ---------------------------------------------------------------------------
class Canvas {
  buf: Float32Array;
  constructor() {
    this.buf = new Float32Array(SW * SH * 3);
  }

  // logical coords (1024 space) -> supersampled pixel indices
  set(px: number, py: number, c: RGB, alpha: number): void {
    if (px < 0 || py < 0 || px >= SW || py >= SH) return;
    const i = (py * SW + px) * 3;
    const b = this.buf;
    b[i] = b[i] * (1 - alpha) + c[0] * alpha;
    b[i + 1] = b[i + 1] * (1 - alpha) + c[1] * alpha;
    b[i + 2] = b[i + 2] * (1 - alpha) + c[2] * alpha;
  }

  // filled ellipse, optionally rotated (rot in radians), logical coords
  ellipse(cx: number, cy: number, rx: number, ry: number, c: RGB, alpha = 1, rot = 0): void {
    const cos = Math.cos(-rot);
    const sin = Math.sin(-rot);
    const x0 = Math.max(0, Math.floor((cx - rx - ry) * SS));
    const x1 = Math.min(SW - 1, Math.ceil((cx + rx + ry) * SS));
    const y0 = Math.max(0, Math.floor((cy - rx - ry) * SS));
    const y1 = Math.min(SH - 1, Math.ceil((cy + rx + ry) * SS));
    for (let py = y0; py <= y1; py++) {
      for (let px = x0; px <= x1; px++) {
        const lx = (px + 0.5) / SS - cx;
        const ly = (py + 0.5) / SS - cy;
        const rxp = lx * cos - ly * sin;
        const ryp = lx * sin + ly * cos;
        const d = (rxp * rxp) / (rx * rx) + (ryp * ryp) / (ry * ry);
        if (d <= 1) this.set(px, py, c, alpha);
      }
    }
  }

  circle(cx: number, cy: number, r: number, c: RGB, alpha = 1): void {
    this.ellipse(cx, cy, r, r, c, alpha);
  }

  // axis-aligned rectangle (logical coords)
  rect(x: number, y: number, w: number, h: number, c: RGB, alpha = 1): void {
    const x0 = Math.max(0, Math.floor(x * SS));
    const x1 = Math.min(SW - 1, Math.ceil((x + w) * SS));
    const y0 = Math.max(0, Math.floor(y * SS));
    const y1 = Math.min(SH - 1, Math.ceil((y + h) * SS));
    for (let py = y0; py <= y1; py++) {
      for (let px = x0; px <= x1; px++) this.set(px, py, c, alpha);
    }
  }

  // rounded rectangle, corner radius r (logical coords)
  roundRect(x: number, y: number, w: number, h: number, r: number, c: RGB, alpha = 1): void {
    const x0 = Math.max(0, Math.floor(x * SS));
    const x1 = Math.min(SW - 1, Math.ceil((x + w) * SS));
    const y0 = Math.max(0, Math.floor(y * SS));
    const y1 = Math.min(SH - 1, Math.ceil((y + h) * SS));
    for (let py = y0; py <= y1; py++) {
      for (let px = x0; px <= x1; px++) {
        const lx = (px + 0.5) / SS;
        const ly = (py + 0.5) / SS;
        const nx = Math.max(x + r, Math.min(lx, x + w - r));
        const ny = Math.max(y + r, Math.min(ly, y + h - r));
        const dx = lx - nx;
        const dy = ly - ny;
        if (dx * dx + dy * dy <= r * r) this.set(px, py, c, alpha);
      }
    }
  }

  // filled polygon (logical coords), even-odd via scanline point-in-polygon
  poly(pts: [number, number][], c: RGB, alpha = 1): void {
    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;
    for (const [x, y] of pts) {
      minX = Math.min(minX, x);
      maxX = Math.max(maxX, x);
      minY = Math.min(minY, y);
      maxY = Math.max(maxY, y);
    }
    const x0 = Math.max(0, Math.floor(minX * SS));
    const x1 = Math.min(SW - 1, Math.ceil(maxX * SS));
    const y0 = Math.max(0, Math.floor(minY * SS));
    const y1 = Math.min(SH - 1, Math.ceil(maxY * SS));
    for (let py = y0; py <= y1; py++) {
      const ly = (py + 0.5) / SS;
      for (let px = x0; px <= x1; px++) {
        const lx = (px + 0.5) / SS;
        let inside = false;
        for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
          const [xi, yi] = pts[i];
          const [xj, yj] = pts[j];
          if (yi > ly !== yj > ly && lx < ((xj - xi) * (ly - yi)) / (yj - yi) + xi) {
            inside = !inside;
          }
        }
        if (inside) this.set(px, py, c, alpha);
      }
    }
  }

  // thick line (capsule) between two logical points, width in logical px
  line(x1: number, y1: number, x2: number, y2: number, w: number, c: RGB, alpha = 1): void {
    const r = w / 2;
    const x0 = Math.max(0, Math.floor((Math.min(x1, x2) - r) * SS));
    const x1p = Math.min(SW - 1, Math.ceil((Math.max(x1, x2) + r) * SS));
    const y0 = Math.max(0, Math.floor((Math.min(y1, y2) - r) * SS));
    const y1p = Math.min(SH - 1, Math.ceil((Math.max(y1, y2) + r) * SS));
    const dx = x2 - x1;
    const dy = y2 - y1;
    const len2 = dx * dx + dy * dy || 1;
    for (let py = y0; py <= y1p; py++) {
      for (let px = x0; px <= x1p; px++) {
        const lx = (px + 0.5) / SS;
        const ly = (py + 0.5) / SS;
        let t = ((lx - x1) * dx + (ly - y1) * dy) / len2;
        t = Math.max(0, Math.min(1, t));
        const qx = x1 + t * dx - lx;
        const qy = y1 + t * dy - ly;
        if (qx * qx + qy * qy <= r * r) this.set(px, py, c, alpha);
      }
    }
  }

  // polyline through points, thick, rounded joins
  path(pts: [number, number][], w: number, c: RGB, alpha = 1): void {
    for (let i = 0; i < pts.length - 1; i++) {
      this.line(pts[i][0], pts[i][1], pts[i + 1][0], pts[i + 1][1], w, c, alpha);
    }
    for (const [x, y] of pts) this.circle(x, y, w / 2, c, alpha);
  }

  // downsample 2x2 -> 1024x1024 RGB Uint8Array
  toRGB(): Uint8Array {
    const out = new Uint8Array(W * H * 3);
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        let r = 0;
        let g = 0;
        let b = 0;
        for (let dy = 0; dy < SS; dy++) {
          for (let dx = 0; dx < SS; dx++) {
            const i = (((y * SS + dy) * SW + x * SS + dx) * 3);
            r += this.buf[i];
            g += this.buf[i + 1];
            b += this.buf[i + 2];
          }
        }
        const o = (y * W + x) * 3;
        const n = SS * SS;
        out[o] = Math.max(0, Math.min(255, Math.round((r / n) * 255)));
        out[o + 1] = Math.max(0, Math.min(255, Math.round((g / n) * 255)));
        out[o + 2] = Math.max(0, Math.min(255, Math.round((b / n) * 255)));
      }
    }
    return out;
  }
}

// ---------------------------------------------------------------------------
// PNG encoder (color type 2, filter 0, zlib deflate level 9)
// ---------------------------------------------------------------------------
const CRC_TABLE: Uint32Array = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();

function crc32(buf: Buffer): number {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function chunk(type: string, data: Buffer): Buffer {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const td = Buffer.concat([Buffer.from(type, "ascii"), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(td), 0);
  return Buffer.concat([len, td, crc]);
}

function encodePNG(rgb: Uint8Array): Buffer {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(W, 0);
  ihdr.writeUInt32BE(H, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 2; // color type RGB
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;
  // raw scanlines with filter byte 0
  const raw = Buffer.alloc(H * (1 + W * 3));
  for (let y = 0; y < H; y++) {
    raw[y * (1 + W * 3)] = 0;
    raw.set(rgb.subarray(y * W * 3, (y + 1) * W * 3), y * (1 + W * 3) + 1);
  }
  const idat = zlib.deflateSync(raw, { level: 9 });
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk("IHDR", ihdr),
    chunk("IDAT", idat),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

// ---------------------------------------------------------------------------
// Palette (warm morning storybook)
// ---------------------------------------------------------------------------
const C = {
  wallTop: hex("#FBEFCB"),
  wallBot: hex("#F3D9A4"),
  sky: hex("#BFE3F0"),
  skyDeep: hex("#8FCBE0"),
  sun: hex("#FFD66B"),
  wood: hex("#8A5A2E"),
  woodDark: hex("#6E4525"),
  table: hex("#B07A45"),
  tableDark: hex("#96683A"),
  owl: hex("#8B5E34"),
  owlDark: hex("#6E4525"),
  owlLight: hex("#A9743F"),
  cream: hex("#F7EAD0"),
  belly: hex("#F3E2C0"),
  beak: hex("#E8913A"),
  blush: hex("#E8A0A0"),
  sage: hex("#8FA98F"),
  sageDark: hex("#6F8A6E"),
  terra: hex("#C96F3F"),
  terraDark: hex("#A8542C"),
  latte: hex("#E3BE82"),
  foam: hex("#FFFDF4"),
  milk: hex("#FFFDF6"),
  steel: hex("#C9CED6"),
  steelDark: hex("#9AA1AD"),
  board: hex("#3E5C48"),
  chalk: hex("#FFFDF5"),
  ink: hex("#3A2A1A"),
  steam: hex("#FFFFFF"),
  leaf: hex("#5E8F5A"),
  pot: hex("#B4653A"),
};

// Tiny 5x7 bitmap font (chars used on the chalkboard + floating z's)
const FONT: Record<string, string[]> = {
  M: ["10001", "11011", "10101", "10101", "10001", "10001", "10001"],
  Y: ["10001", "10001", "01010", "00100", "00100", "00100", "00100"],
  F: ["11111", "10000", "11110", "10000", "10000", "10000", "10000"],
  I: ["11111", "00100", "00100", "00100", "00100", "00100", "11111"],
  R: ["11110", "10001", "10001", "11110", "10100", "10010", "10001"],
  S: ["01111", "10000", "10000", "01110", "00001", "00001", "11110"],
  T: ["11111", "00100", "00100", "00100", "00100", "00100", "00100"],
  L: ["10000", "10000", "10000", "10000", "10000", "10000", "11111"],
  A: ["01110", "10001", "10001", "11111", "10001", "10001", "10001"],
  E: ["11111", "10000", "10000", "11110", "10000", "10000", "11111"],
  "!": ["00100", "00100", "00100", "00100", "00100", "00000", "00100"],
  Z: ["11111", "00001", "00010", "00100", "01000", "10000", "11111"],
  " ": ["00000", "00000", "00000", "00000", "00000", "00000", "00000"],
};

function drawText(cv: Canvas, x: number, y: number, s: string, sc: number, col: RGB): void {
  let cx = x;
  for (const ch of s) {
    const g = FONT[ch] ?? FONT[" "];
    for (let r = 0; r < 7; r++) {
      for (let c = 0; c < 5; c++) {
        if (g[r][c] === "1") cv.rect(cx + c * sc, y + r * sc, sc, sc, col);
      }
    }
    cx += 6 * sc;
  }
}

// lid covering the top of an eye down to a flat chord (sleepy half-mast eye)
function lid(cv: Canvas, cx: number, cy: number, rx: number, ry: number, coverY: number, col: RGB): void {
  const dy = (coverY - cy) / ry;
  const hx = rx * Math.sqrt(Math.max(0, 1 - dy * dy));
  const pts: [number, number][] = [[cx - hx, coverY], [cx + hx, coverY]];
  // arc over the top of the eye, right chord point -> left chord point
  const a0 = Math.asin(Math.max(-1, Math.min(1, dy)));
  for (let i = 0; i <= 16; i++) {
    const a = a0 + ((Math.PI - 2 * a0) * i) / 16;
    pts.push([cx + rx * Math.cos(a), cy - ry * Math.sin(a)]);
  }
  cv.poly(pts, col, 1);
}

function textWidth(s: string, sc: number): number {
  return s.length * 6 * sc - sc;
}

// rotated rectangle via polygon
function rotRect(cv: Canvas, cx: number, cy: number, w: number, h: number, rot: number, col: RGB, alpha = 1): void {
  const cos = Math.cos(rot);
  const sin = Math.sin(rot);
  const hw = w / 2;
  const hh = h / 2;
  const corners: [number, number][] = [
    [-hw, -hh],
    [hw, -hh],
    [hw, hh],
    [-hw, hh],
  ].map(([x, y]) => [cx + x * cos - y * sin, cy + x * sin + y * cos] as [number, number]);
  cv.poly(corners, col, alpha);
}

// ---------------------------------------------------------------------------
// The scene
// ---------------------------------------------------------------------------
function drawScene(cv: Canvas): void {
  // --- wall: warm vertical gradient (banded) ---
  const bands = 24;
  for (let i = 0; i < bands; i++) {
    cv.rect(0, (i * H) / bands, W, H / bands + 1, mix(C.wallTop, C.wallBot, i / (bands - 1)));
  }
  // soft morning glow top-left
  cv.ellipse(180, 120, 420, 300, hex("#FFF6DC"), 0.35);

  // --- window, top-left ---
  cv.roundRect(56, 56, 252, 252, 14, C.wood, 1);
  cv.roundRect(70, 70, 224, 224, 8, C.sky, 1);
  cv.circle(238, 138, 44, C.sun, 1);
  cv.circle(238, 138, 30, hex("#FFE9A8"), 1);
  cv.ellipse(150, 130, 46, 16, hex("#FFFFFF"), 0.9);
  cv.ellipse(200, 118, 34, 12, hex("#FFFFFF"), 0.9);
  cv.rect(176, 70, 12, 224, C.wood, 1); // cross bars
  cv.rect(70, 176, 224, 12, C.wood, 1);
  // light patch on wall from window
  cv.poly([[330, 340], [560, 420], [520, 640], [330, 560]], hex("#FFF3CF"), 0.28);

  // --- shelf with cups, top-right ---
  cv.roundRect(792, 236, 180, 16, 6, C.wood, 1);
  // cup 1 (sage)
  cv.roundRect(806, 196, 40, 40, 6, C.sage, 1);
  cv.ellipse(826, 196, 20, 7, C.cream, 1);
  // cup 2 (terracotta)
  cv.roundRect(862, 190, 44, 46, 6, C.terra, 1);
  cv.ellipse(884, 190, 22, 7, C.cream, 1);
  // cup 3 (cream)
  cv.roundRect(922, 200, 36, 36, 6, C.cream, 1);
  cv.ellipse(940, 200, 18, 6, C.latte, 1);

  // --- chalkboard, right wall ---
  cv.roundRect(756, 330, 216, 150, 10, C.woodDark, 1);
  cv.roundRect(768, 342, 192, 126, 6, C.board, 1);
  const t1 = "MY FIRST";
  const t2 = "LATTE ART!";
  drawText(cv, 864 - textWidth(t1, 2) / 2, 372, t1, 2, C.chalk);
  drawText(cv, 864 - textWidth(t2, 2) / 2, 404, t2, 2, C.chalk);
  cv.line(800, 440, 928, 440, 3, C.chalk, 0.7); // chalk underline

  // --- table ---
  cv.rect(0, 800, W, 224, C.table, 1);
  cv.rect(0, 800, W, 10, C.tableDark, 1);
  cv.line(0, 890, W, 890, 4, C.tableDark, 0.6);
  cv.line(0, 960, W, 960, 4, C.tableDark, 0.6);
  // a few coffee beans on the table
  cv.ellipse(150, 880, 12, 8, C.owlDark, 1, 0.5);
  cv.ellipse(880, 920, 12, 8, C.owlDark, 1, -0.4);

  // --- small plant on the table, right ---
  cv.poly([[884, 800], [916, 800], [908, 836], [892, 836]], C.pot, 1);
  cv.ellipse(900, 742, 10, 42, C.leaf, 1, -0.5);
  cv.ellipse(884, 758, 8, 34, C.leaf, 1, -0.9);
  cv.ellipse(916, 758, 8, 34, C.leaf, 1, 0.9);

  // ================= OWL (big, centre) =================
  const OX = 500;
  // ruffled head tufts (sticking up, slightly askew)
  cv.poly([[430, 268], [452, 196], [470, 262]], C.owlDark, 1);
  cv.poly([[520, 252], [556, 178], [576, 256]], C.owl, 1);
  cv.poly([[560, 250], [600, 200], [592, 262]], C.owlLight, 1);
  // stray ruffle feathers on the sides
  cv.poly([[300, 470], [262, 500], [302, 512]], C.owlDark, 1);
  cv.poly([[700, 470], [742, 496], [700, 516]], C.owl, 1);
  cv.poly([[312, 580], [272, 620], [318, 626]], C.owlLight, 1);

  // body
  cv.ellipse(OX, 520, 208, 268, C.owl, 1);
  cv.ellipse(OX, 560, 168, 220, C.owlLight, 0.55);
  // belly
  cv.ellipse(OX, 620, 132, 150, C.belly, 1);
  // face disc
  cv.ellipse(OX, 400, 168, 138, C.cream, 1);
  // face rim shading
  cv.ellipse(OX, 400, 168, 138, C.owl, 0.12);

  // --- apron (sage, over belly) ---
  cv.poly([[OX - 118, 560], [OX + 118, 560], [OX + 96, 800], [OX - 96, 800]], C.sage, 1);
  // apron straps
  cv.line(OX - 92, 560, OX - 128, 470, 16, C.sageDark, 1);
  cv.line(OX + 92, 560, OX + 128, 470, 16, C.sageDark, 1);
  // apron pocket
  cv.roundRect(OX - 44, 660, 88, 62, 8, C.sageDark, 1);
  cv.line(OX - 44, 660, OX + 44, 660, 4, hex("#5E7A5D"), 1);
  // tiny stitched heart on the pocket (neat, small — the owl's aspiration)
  cv.circle(OX - 12, 690, 9, C.cream, 1);
  cv.circle(OX + 12, 690, 9, C.cream, 1);
  cv.poly([[OX - 20, 692], [OX + 20, 692], [OX, 716]], C.cream, 1);

  // --- beak + cheeks ---
  cv.poly([[OX - 18, 452], [OX + 18, 452], [OX, 482]], C.beak, 1);
  cv.circle(392, 478, 22, C.blush, 0.45);
  cv.circle(608, 478, 22, C.blush, 0.45);

  // --- eyes: left half-shut, right sleepy-open, both looking down at the mug ---
  // left eye (viewer's left)
  cv.ellipse(432, 392, 36, 42, hex("#FFFFFF"), 1);
  cv.circle(434, 408, 13, C.ink, 1); // pupil low = drowsy gaze down
  cv.circle(430, 403, 4, hex("#FFFFFF"), 1);
  // heavy drooping lid covering the top ~55% (flat chord = sleepy half-mast)
  lid(cv, 432, 392, 36, 42, 398, hex("#EFDDBB"));
  // right eye (viewer's right): open but sleepy, lid covering top ~25%
  cv.ellipse(570, 392, 36, 42, hex("#FFFFFF"), 1);
  cv.circle(568, 402, 13, C.ink, 1);
  cv.circle(564, 397, 4, hex("#FFFFFF"), 1);
  lid(cv, 570, 392, 36, 42, 384, hex("#EFDDBB")); // right eye: lid covering top ~30%

  // floating sleepy z's near the head
  drawText(cv, 668, 210, "Z", 3, C.owlDark);
  drawText(cv, 700, 168, "Z", 4, C.owlDark);
  drawText(cv, 736, 118, "Z", 5, C.owlDark);

  // --- left wing resting on the table ---
  cv.ellipse(322, 748, 84, 52, C.owlDark, 1, 0.5);
  cv.ellipse(322, 748, 66, 38, C.owl, 1, 0.5);

  // ================= MUG (front-centre, big) =================
  const MX = 560;
  // handle (an open loop: the wall/table shows through the hole)
  cv.path([[688, 780], [742, 770], [762, 812], [742, 858], [690, 852]], 26, C.terraDark, 1);
  // body
  cv.roundRect(MX - 150, 700, 300, 232, 26, C.terra, 1);
  cv.roundRect(MX - 150, 700, 300, 232, 26, C.terraDark, 0.18);
  cv.rect(MX - 150, 700, 300, 26, hex("#D97E4E"), 0.7); // rim light
  // latte surface
  cv.ellipse(MX, 716, 132, 36, C.latte, 1);
  cv.ellipse(MX, 716, 118, 30, hex("#EBCB96"), 1);

  // ================= PITCHER + POUR =================
  // right wing reaching out to hold the pitcher
  cv.ellipse(688, 560, 96, 44, C.owl, 1, 0.55);
  cv.ellipse(688, 560, 76, 32, C.owlLight, 1, 0.55);
  // steel pitcher, tilted as if mid-pour
  rotRect(cv, 776, 500, 92, 118, 0.38, C.steel, 1);
  rotRect(cv, 776, 500, 92, 118, 0.38, C.steelDark, 0.25);
  // pitcher spout (pointing down-left toward the mug)
  cv.poly([[724, 520], [700, 566], [738, 556]], C.steelDark, 1);
  // pitcher handle
  cv.path([[816, 470], [852, 480], [856, 516], [826, 528]], 12, C.steelDark, 1);
  // milk inside the pitcher mouth
  rotRect(cv, 758, 448, 62, 14, 0.38, C.milk, 1);

  // --- milk stream: thin, clearly visible, from spout to the latte ---
  cv.path([[712, 556], [690, 600], [668, 648], [640, 682], [612, 700]], 15, C.milk, 1);
  cv.path([[712, 556], [690, 600], [668, 648], [640, 682], [612, 700]], 6, hex("#FFFFFF"), 1);
  // splash where the stream lands on the latte
  cv.ellipse(612, 700, 16, 6, C.foam, 1);

  // --- THE CROOKED HEART (the gag): big, ~25 deg tilted, lopsided ---
  // parametric heart silhouette, so the notch and lobes read clearly;
  // drawn AFTER the stream, so it sits on top of the pour
  const HX = MX - 10;
  const HY = 716;
  const ROT = -0.44; // ~ -25 degrees
  const hcos = Math.cos(ROT);
  const hsin = Math.sin(ROT);
  const rawHeart: [number, number][] = [];
  const HN = 72;
  for (let i = 0; i < HN; i++) {
    const t = (i / HN) * Math.PI * 2;
    let x = 16 * Math.pow(Math.sin(t), 3);
    let y = 13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t);
    y = -y; // lobes up
    // asymmetry: left lobe big and round, right lobe small and droopy
    if (x < 0) x *= 1.3;
    else {
      x *= 0.78;
      y += 4;
    }
    rawHeart.push([x, y]);
  }
  // rotate into the surface plane and squash y (perspective, gentler so the notch survives)
  let hpts = rawHeart.map(([x, y]) => {
    const rx = x * hcos - y * hsin;
    const ry = (x * hsin + y * hcos) * 0.62;
    return [rx, ry] as [number, number];
  });
  // normalise into a 150 x 88 box centred on the latte
  let hMinX = Infinity;
  let hMaxX = -Infinity;
  let hMinY = Infinity;
  let hMaxY = -Infinity;
  for (const [x, y] of hpts) {
    hMinX = Math.min(hMinX, x);
    hMaxX = Math.max(hMaxX, x);
    hMinY = Math.min(hMinY, y);
    hMaxY = Math.max(hMaxY, y);
  }
  const hSx = 150 / (hMaxX - hMinX);
  const hSy = 88 / (hMaxY - hMinY);
  hpts = hpts.map(([x, y]) => {
    const nx = (x - (hMinX + hMaxX) / 2) * hSx;
    const ny = (y - (hMinY + hMaxY) / 2) * hSy;
    // shear the tail sideways: the bottom tip veers off instead of pointing down
    return [HX + nx + (ny + 44) * 0.42, HY + ny] as [number, number];
  });
  // latte-dark outline first, so the silhouette separates from the stream
  const outPts = hpts.map(([x, y]) => [HX + (x - HX) * 1.07, HY + (y - HY) * 1.09] as [number, number]);
  cv.poly(outPts, hex("#D9A85F"), 1);
  cv.poly(hpts, C.foam, 1);
  // latte-coloured notch wedge cut into the top, so the two lobes read apart
  const notch = hpts.reduce((best, p) => (p[1] < best[1] ? p : best), hpts[0]);
  cv.poly(
    [
      [notch[0] - 12, notch[1] - 2],
      [notch[0] + 12, notch[1] - 2],
      [notch[0] + 1, notch[1] + 16],
    ],
    C.latte,
    1
  );
  // little foam drips that missed
  cv.circle(HX + 88, HY + 10, 7, C.foam, 1);
  cv.circle(HX + 104, HY + 16, 5, C.foam, 1);

  // --- steam wisps above the mug (smooth sine curves) ---
  const steamPts = (x0: number, y0: number, y1: number, ph: number): [number, number][] => {
    const pts: [number, number][] = [];
    const steps = 24;
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      pts.push([x0 + Math.sin(t * Math.PI * 2 + ph) * 10, y0 + (y1 - y0) * t]);
    }
    return pts;
  };
  cv.path(steamPts(500, 692, 600, 0), 7, C.steam, 0.4);
  cv.path(steamPts(620, 690, 598, 1.6), 7, C.steam, 0.4);

  // --- soft shadow under the mug ---
  cv.ellipse(MX, 946, 190, 18, hex("#7A4A22"), 0.25);
}

function main(): void {
  const cv = new Canvas();
  drawScene(cv);
  const png = encodePNG(cv.toRGB());
  const outDir = "/output";
  try {
    fs.mkdirSync(outDir, { recursive: true });
    fs.writeFileSync(path.join(outDir, "entry.png"), png);
    console.log("wrote /output/entry.png", png.length, "bytes");
  } catch (e) {
    console.log("cannot write /output, writing ./entry.png:", (e as Error).message);
  }
  fs.writeFileSync(path.join(process.cwd(), "entry.png"), png);
  console.log("wrote ./entry.png", png.length, "bytes");
}

main();
