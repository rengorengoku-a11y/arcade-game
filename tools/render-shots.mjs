// Renders the game's screenshots with the game's own draw code, in Node, without a
// browser: the game modules are loaded with a small window/canvas shim, the scenes are
// staged by game/src/shots.js, and a software rasterizer paints the canvas calls into
// a pixel buffer that is written out as PNG. The frames are the game itself — same
// world, same renderer, same seeded simulation as the browser plays — only the pixels
// are painted by this file instead of a browser's canvas. Run from the entry root:
//   node tools/render-shots.mjs
//
// No browser is available in this environment (the bundled Chromium refuses to start
// headless here), so these are Node renders of the game's own code, not desktop Chrome
// captures; the README says so plainly.

import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { deflateSync } from 'node:zlib';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = join(HERE, '..');
const SHOTS = [
  { name: '1-start.png', scene: 'start' },
  { name: '2-play.png', scene: 'play' },
  { name: '3-wave.png', scene: 'wave' },
  { name: '4-end.png', scene: 'end' },
];
const SEED = 7;
const WIDTH = 1280;
const HEIGHT = 720;

// ---- a 5x7 bitmap font, for the rasterizer's fillText (the browser uses a system font) ----
const GLYPHS = {
  A: ['01110', '10001', '10001', '11111', '10001', '10001', '10001'],
  B: ['11110', '10001', '10001', '11110', '10001', '10001', '11110'],
  C: ['01110', '10001', '10000', '10000', '10000', '10001', '01110'],
  D: ['11110', '10001', '10001', '10001', '10001', '10001', '11110'],
  E: ['11111', '10000', '10000', '11110', '10000', '10000', '11111'],
  F: ['11111', '10000', '10000', '11110', '10000', '10000', '10000'],
  G: ['01110', '10001', '10000', '10111', '10001', '10001', '01111'],
  H: ['10001', '10001', '10001', '11111', '10001', '10001', '10001'],
  I: ['01110', '00100', '00100', '00100', '00100', '00100', '01110'],
  J: ['00111', '00010', '00010', '00010', '00010', '10010', '01100'],
  K: ['10001', '10010', '10100', '11000', '10100', '10010', '10001'],
  L: ['10000', '10000', '10000', '10000', '10000', '10000', '11111'],
  M: ['10001', '11011', '10101', '10101', '10001', '10001', '10001'],
  N: ['10001', '11001', '10101', '10011', '10001', '10001', '10001'],
  O: ['01110', '10001', '10001', '10001', '10001', '10001', '01110'],
  P: ['11110', '10001', '10001', '11110', '10000', '10000', '10000'],
  Q: ['01110', '10001', '10001', '10001', '10101', '10010', '01101'],
  R: ['11110', '10001', '10001', '11110', '10100', '10010', '10001'],
  S: ['01111', '10000', '10000', '01110', '00001', '00001', '11110'],
  T: ['11111', '00100', '00100', '00100', '00100', '00100', '00100'],
  U: ['10001', '10001', '10001', '10001', '10001', '10001', '01110'],
  V: ['10001', '10001', '10001', '10001', '10001', '01010', '00100'],
  W: ['10001', '10001', '10001', '10101', '10101', '11011', '10001'],
  X: ['10001', '10001', '01010', '00100', '01010', '10001', '10001'],
  Y: ['10001', '10001', '01010', '00100', '00100', '00100', '00100'],
  Z: ['11111', '00001', '00010', '00100', '01000', '10000', '11111'],
  0: ['01110', '10001', '10011', '10101', '11001', '10001', '01110'],
  1: ['00100', '01100', '00100', '00100', '00100', '00100', '01110'],
  2: ['01110', '10001', '00001', '00110', '01000', '10000', '11111'],
  3: ['11111', '00010', '00100', '00010', '00001', '10001', '01110'],
  4: ['00010', '00110', '01010', '10010', '11111', '00010', '00010'],
  5: ['11111', '10000', '11110', '00001', '00001', '10001', '01110'],
  6: ['01110', '10000', '10000', '11110', '10001', '10001', '01110'],
  7: ['11111', '00001', '00010', '00100', '01000', '01000', '01000'],
  8: ['01110', '10001', '10001', '01110', '10001', '10001', '01110'],
  9: ['01110', '10001', '10001', '01111', '00001', '00001', '01110'],
  ' ': ['00000', '00000', '00000', '00000', '00000', '00000', '00000'],
  '.': ['00000', '00000', '00000', '00000', '00000', '01100', '01100'],
  ',': ['00000', '00000', '00000', '00000', '01100', '00100', '01000'],
  ':': ['00000', '01100', '01100', '00000', '01100', '01100', '00000'],
  ';': ['00000', '01100', '01100', '00000', '01100', '00100', '01000'],
  '!': ['00100', '00100', '00100', '00100', '00100', '00000', '00100'],
  '?': ['01110', '10001', '00001', '00110', '00100', '00000', '00100'],
  "'": ['00100', '00100', '01000', '00000', '00000', '00000', '00000'],
  '-': ['00000', '00000', '00000', '01110', '00000', '00000', '00000'],
  '+': ['00000', '00000', '00100', '01110', '00100', '00000', '00000'],
  '/': ['00001', '00010', '00010', '00100', '01000', '01000', '10000'],
  '%': ['11001', '11010', '00010', '00100', '01000', '01011', '10011'],
  '(': ['00010', '00100', '01000', '01000', '01000', '00100', '00010'],
  ')': ['01000', '00100', '00010', '00010', '00010', '00100', '01000'],
  '|': ['00100', '00100', '00100', '00100', '00100', '00100', '00100'],
  _: ['00000', '00000', '00000', '00000', '00000', '00000', '11111'],
  X2: ['00000', '00000', '00000', '00000', '00000', '00000', '00000'],
};

// ---- colour parsing: #rgb, #rrggbb and rgb()/rgba() ----
function parseColor(value) {
  if (typeof value !== 'string') return [0, 0, 0, 1];
  const s = value.trim();
  if (s.startsWith('#')) {
    const h = s.slice(1);
    if (h.length === 3) return [parseInt(h[0] + h[0], 16), parseInt(h[1] + h[1], 16), parseInt(h[2] + h[2], 16), 1];
    return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16), 1];
  }
  const m = /^rgba?\(([^)]+)\)$/.exec(s);
  if (m) {
    const parts = m[1].split(',').map((p) => Number(p.trim()));
    return [parts[0] || 0, parts[1] || 0, parts[2] || 0, parts.length > 3 ? parts[3] : 1];
  }
  return [0, 0, 0, 1];
}

// ---- matrix helpers: [a, b, c, d, e, f] as in canvas setTransform ----
function multiply(m, n) {
  return [
    m[0] * n[0] + m[2] * n[1],
    m[1] * n[0] + m[3] * n[1],
    m[0] * n[2] + m[2] * n[3],
    m[1] * n[2] + m[3] * n[3],
    m[0] * n[4] + m[2] * n[5] + m[4],
    m[1] * n[4] + m[3] * n[5] + m[5],
  ];
}

// ---- the rasterizer: a canvas 2d context over a pixel buffer ----
class Ctx {
  constructor(canvas) {
    this.canvas = canvas;
    this.fillStyle = '#000000';
    this.globalAlpha = 1;
    this.font = '10px sans-serif';
    this.textAlign = 'left';
    this.textBaseline = 'alphabetic';
    this.transform = [1, 0, 0, 1, 0, 0];
    this.stack = [];
    this.subpaths = [];
    this.current = null;
  }

  save() {
    this.stack.push({
      transform: [...this.transform], fillStyle: this.fillStyle, globalAlpha: this.globalAlpha,
      font: this.font, textAlign: this.textAlign, textBaseline: this.textBaseline,
    });
  }

  restore() {
    const s = this.stack.pop();
    if (!s) return;
    this.transform = s.transform;
    this.fillStyle = s.fillStyle;
    this.globalAlpha = s.globalAlpha;
    this.font = s.font;
    this.textAlign = s.textAlign;
    this.textBaseline = s.textBaseline;
  }

  setTransform(a, b, c, d, e, f) {
    this.transform = [a, b, c, d, e, f];
  }

  translate(x, y) {
    this.transform = multiply(this.transform, [1, 0, 0, 1, x, y]);
  }

  rotate(angle) {
    const cos = Math.cos(angle);
    const sin = Math.sin(angle);
    this.transform = multiply(this.transform, [cos, sin, -sin, cos, 0, 0]);
  }

  scale(x, y) {
    this.transform = multiply(this.transform, [x, 0, 0, y, 0, 0]);
  }

  map(x, y) {
    const t = this.transform;
    return [x * t[0] + y * t[2] + t[4], x * t[1] + y * t[3] + t[5]];
  }

  color() {
    const [r, g, b, a] = parseColor(this.fillStyle);
    return [r, g, b, a * this.globalAlpha];
  }

  blend(x, y, r, g, b, a) {
    if (a <= 0) return;
    if (x < 0 || y < 0 || x >= this.canvas.width || y >= this.canvas.height) return;
    const i = (y * this.canvas.width + x) * 4;
    const data = this.canvas.data;
    const da = 1 - a;
    data[i] = Math.round(r * a + data[i] * da);
    data[i + 1] = Math.round(g * a + data[i + 1] * da);
    data[i + 2] = Math.round(b * a + data[i + 2] * da);
    data[i + 3] = 255;
  }

  fillRect(x, y, w, h) {
    const [r, g, b, a] = this.color();
    const corners = [this.map(x, y), this.map(x + w, y), this.map(x, y + h), this.map(x + w, y + h)];
    const xs = corners.map((p) => p[0]);
    const ys = corners.map((p) => p[1]);
    const xa = Math.max(0, Math.floor(Math.min(...xs)));
    const xb = Math.min(this.canvas.width, Math.ceil(Math.max(...xs)));
    const ya = Math.max(0, Math.floor(Math.min(...ys)));
    const yb = Math.min(this.canvas.height, Math.ceil(Math.max(...ys)));
    for (let yy = ya; yy < yb; yy += 1) {
      for (let xx = xa; xx < xb; xx += 1) this.blend(xx, yy, r, g, b, a);
    }
  }

  beginPath() {
    this.subpaths = [];
    this.current = null;
  }

  moveTo(x, y) {
    const [mx, my] = this.map(x, y);
    this.current = [[mx, my]];
    this.subpaths.push(this.current);
  }

  lineTo(x, y) {
    const [mx, my] = this.map(x, y);
    if (this.current === null) {
      this.moveTo(x, y);
      return;
    }
    this.current.push([mx, my]);
  }

  arc(x, y, radius, start, end) {
    const steps = Math.max(12, Math.min(64, Math.floor(Math.abs(radius) * 2)));
    for (let i = 0; i <= steps; i += 1) {
      const a = start + ((end - start) * i) / steps;
      const px = x + Math.cos(a) * radius;
      const py = y + Math.sin(a) * radius;
      if (i === 0 && this.current === null) this.moveTo(px, py);
      else this.lineTo(px, py);
    }
  }

  closePath() {
    if (this.current !== null && this.current.length > 1) this.current.push(this.current[0]);
  }

  fill() {
    const [r, g, b, a] = this.color();
    for (const poly of this.subpaths) {
      if (poly.length < 3) continue;
      let minY = Infinity;
      let maxY = -Infinity;
      for (const [, py] of poly) {
        if (py < minY) minY = py;
        if (py > maxY) maxY = py;
      }
      const y0 = Math.max(0, Math.floor(minY));
      const y1 = Math.min(this.canvas.height - 1, Math.ceil(maxY));
      for (let y = y0; y <= y1; y += 1) {
        const yc = y + 0.5;
        const xs = [];
        for (let i = 0; i < poly.length - 1; i += 1) {
          const [x1, y1p] = poly[i];
          const [x2, y2p] = poly[i + 1];
          if ((y1p <= yc && y2p > yc) || (y2p <= yc && y1p > yc)) {
            xs.push(x1 + ((yc - y1p) * (x2 - x1)) / (y2p - y1p));
          }
        }
        xs.sort((p, q) => p - q);
        for (let i = 0; i + 1 < xs.length; i += 2) {
          const xa = Math.max(0, Math.ceil(xs[i]));
          const xb = Math.min(this.canvas.width - 1, Math.floor(xs[i + 1]));
          for (let x = xa; x <= xb; x += 1) this.blend(x, y, r, g, b, a);
        }
      }
    }
  }

  fontSize() {
    const m = /(\d+(?:\.\d+)?)px/.exec(this.font);
    return m ? Number(m[1]) : 10;
  }

  fillText(value, x, y) {
    const [r, g, b, a] = this.color();
    const size = this.fontSize();
    const s = size / 7;
    const text = String(value).toUpperCase();
    const width = text.length * 6 * s;
    let [ox, oy] = this.map(x, y);
    if (this.textAlign === 'center') ox -= width / 2;
    else if (this.textAlign === 'right') ox -= width;
    let top = oy;
    if (this.textBaseline === 'alphabetic') top = oy - 7 * s;
    else if (this.textBaseline === 'middle') top = oy - 3.5 * s;
    const px = Math.max(1, Math.round(s));
    for (let i = 0; i < text.length; i += 1) {
      const glyph = GLYPHS[text[i]] ?? GLYPHS[' '];
      const gx = Math.round(ox + i * 6 * s);
      for (let row = 0; row < 7; row += 1) {
        for (let col = 0; col < 5; col += 1) {
          if (glyph[row][col] !== '1') continue;
          const x0 = gx + col * px;
          const y0 = Math.round(top + row * px);
          for (let yy = y0; yy < y0 + px; yy += 1) {
            for (let xx = x0; xx < x0 + px; xx += 1) this.blend(xx, yy, r, g, b, a);
          }
        }
      }
    }
  }
}

class FakeCanvas {
  constructor() {
    this._width = WIDTH;
    this._height = HEIGHT;
    this.data = new Uint8ClampedArray(WIDTH * HEIGHT * 4);
    this.ctx = new Ctx(this);
  }

  get width() { return this._width; }
  set width(v) {
    this._width = v;
    this.data = new Uint8ClampedArray(v * this._height * 4);
  }
  get height() { return this._height; }
  set height(v) {
    this._height = v;
    this.data = new Uint8ClampedArray(this._width * v * 4);
  }
  getContext() { return this.ctx; }
  getBoundingClientRect() { return { left: 0, top: 0, width: this._width, height: this._height }; }
  addEventListener() {}
}

// ---- PNG encoding (8-bit RGBA, no filtering) ----
const CRC_TABLE = (() => {
  const table = new Int32Array(256);
  for (let n = 0; n < 256; n += 1) {
    let c = n;
    for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[n] = c;
  }
  return table;
})();

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i += 1) c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function chunk(type, data) {
  const out = Buffer.alloc(12 + data.length);
  out.writeUInt32BE(data.length, 0);
  out.write(type, 4, 'ascii');
  data.copy(out, 8);
  out.writeUInt32BE(crc32(Buffer.concat([Buffer.from(type, 'ascii'), data])), 8 + data.length);
  return out;
}

function encodePng(canvas) {
  const { width, height, data } = canvas;
  const raw = Buffer.alloc(height * (1 + width * 4));
  for (let y = 0; y < height; y += 1) {
    raw[y * (1 + width * 4)] = 0;
    Buffer.from(data.buffer, data.byteOffset + y * width * 4, width * 4).copy(raw, y * (1 + width * 4) + 1);
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8;
  ihdr[9] = 6;
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;
  const sig = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  return Buffer.concat([sig, chunk('IHDR', ihdr), chunk('IDAT', deflateSync(raw, { level: 9 })), chunk('IEND', Buffer.alloc(0))]);
}

// ---- run: the window shim must exist before the game modules load ----
globalThis.window = {
  innerWidth: WIDTH,
  innerHeight: HEIGHT,
  devicePixelRatio: 1,
  addEventListener() {},
};

const { createWorld } = await import('../game/src/world.js');
const { createRandom } = await import('../game/src/random.js');
const { createRenderer } = await import('../game/src/render.js');
const { stageShot } = await import('../game/src/shots.js');

mkdirSync(join(ROOT, 'screenshots'), { recursive: true });
for (const shot of SHOTS) {
  const world = createWorld(createRandom(SEED));
  const canvas = new FakeCanvas();
  const renderer = createRenderer(canvas);
  const scene = stageShot(shot.scene, world);
  renderer.draw(world.state, scene.screen, scene.best);
  renderer.draw(world.state, scene.screen, scene.best);
  const png = encodePng(canvas);
  writeFileSync(join(ROOT, 'screenshots', shot.name), png);
  const s = world.state;
  const enemies = s.enemies.filter((e) => e.active).length;
  const shards = s.shards.filter((x) => x.active).length;
  console.log(`${shot.name}: ${png.length} bytes, screen=${scene.screen}, wave=${s.wave}, score=${s.score}, lives=${s.lives}, combo=${s.combo}, kills=${s.kills}, enemies=${enemies}, shards=${shards}`);
}
console.log('done');
