'use strict';
/**
 * 生成应用图标：assets/icon.png (256x256) 与 assets/icon.ico (多尺寸)
 * 纯 Node 内置模块实现（zlib），无第三方依赖。
 * 图形：马卡龙粉渐变圆角瓷砖 + 白色便签纸 + 折角 + 文字线条
 */
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');

/* ---------- PNG 编码 ---------- */
const CRC_TABLE = (() => {
  const t = new Int32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c;
  }
  return t;
})();

function crc32(buf) {
  let c = -1;
  for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ -1) >>> 0;
}

function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, 'ascii');
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([len, typeBuf, data, crcBuf]);
}

function encodePNG(w, h, rgba) {
  const sig = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0);
  ihdr.writeUInt32BE(h, 4);
  ihdr[8] = 8;   // bit depth
  ihdr[9] = 6;   // color type: RGBA
  ihdr[10] = 0;  // compression
  ihdr[11] = 0;  // filter
  ihdr[12] = 0;  // interlace
  // 每行前加 filter 字节 0
  const raw = Buffer.alloc((w * 4 + 1) * h);
  for (let y = 0; y < h; y++) {
    raw[y * (w * 4 + 1)] = 0;
    rgba.copy(raw, y * (w * 4 + 1) + 1, y * w * 4, (y + 1) * w * 4);
  }
  return Buffer.concat([
    sig,
    chunk('IHDR', ihdr),
    chunk('IDAT', zlib.deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0))
  ]);
}

/* ---------- 绘图工具 ---------- */
function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
function smoothstep(e0, e1, x) {
  const t = clamp((x - e0) / (e1 - e0), 0, 1);
  return t * t * (3 - 2 * t);
}
// 圆角矩形有向距离场：<0 在内部
function sdRoundRect(px, py, cx, cy, hw, hh, r) {
  const qx = Math.abs(px - cx) - (hw - r);
  const qy = Math.abs(py - cy) - (hh - r);
  return Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - r;
}
// 源色叠加到目标色（alpha over）
function over(dst, r, g, b, a) {
  if (a <= 0) return;
  const na = a + dst[3] * (1 - a);
  if (na <= 0) { dst[0] = dst[1] = dst[2] = dst[3] = 0; return; }
  dst[0] = (r * a + dst[0] * dst[3] * (1 - a)) / na;
  dst[1] = (g * a + dst[1] * dst[3] * (1 - a)) / na;
  dst[2] = (b * a + dst[2] * dst[3] * (1 - a)) / na;
  dst[3] = na;
}

/**
 * 在归一化 256 坐标系中采样一个像素的颜色
 * 返回 [r,g,b,a]，各分量 0..255 / 0..1
 */
function sample(x, y) {
  const px = [0, 0, 0, 0]; // 透明底

  // 1) 外层圆角瓷砖（粉色渐变）
  const dTile = sdRoundRect(x, y, 128, 128, 122, 122, 54);
  const aTile = 1 - smoothstep(-0.8, 0.8, dTile);
  if (aTile > 0) {
    const t = clamp((x + y) / 512, 0, 1);
    // #F9BDD2 -> #E87FA4
    const r = 249 + (232 - 249) * t;
    const g = 189 + (127 - 189) * t;
    const b = 210 + (164 - 210) * t;
    over(px, r, g, b, aTile);
  }

  // 2) 便签纸投影（柔和）
  const dShadow = sdRoundRect(x, y - 5, 128, 136, 76, 80, 14);
  const aShadow = (1 - smoothstep(-9, 11, dShadow)) * 0.20;
  over(px, 150, 60, 95, aShadow * aTile);

  // 3) 便签纸主体（右下折角切掉）
  const dSheet = sdRoundRect(x, y, 128, 132, 74, 78, 13);
  let aSheet = 1 - smoothstep(-0.8, 0.8, dSheet);
  // 折角对角线：x + y > FOLD 的部分从纸面切除
  const FOLD = 344;
  const foldCut = smoothstep(-1.2, 1.2, x + y - FOLD); // 1 表示在折角区
  const aPaper = aSheet * (1 - foldCut);
  over(px, 255, 253, 249, aPaper);

  // 4) 折角三角（更深的粉，模拟纸背面）
  const aFold = aSheet * foldCut;
  over(px, 246, 205, 221, aFold);
  // 折角边缘细线
  const edge = (1 - smoothstep(0, 2.2, Math.abs(x + y - FOLD))) * aSheet * 0.55;
  over(px, 226, 160, 189, edge);

  // 5) 文字线条（三条，最后一条短，避开折角）
  const lines = [
    { y: 96, x0: 80, x1: 176 },
    { y: 126, x0: 80, x1: 176 },
    { y: 156, x0: 80, x1: 144 }
  ];
  for (const ln of lines) {
    const cx = (ln.x0 + ln.x1) / 2;
    const hw = (ln.x1 - ln.x0) / 2;
    const d = sdRoundRect(x, y, cx, ln.y, hw, 5.5, 5.5);
    const a = (1 - smoothstep(-0.7, 0.7, d)) * aPaper;
    over(px, 244, 160, 191, a);
  }

  return px;
}

/** 以 3x3 超采样渲染指定尺寸，得到抗锯齿结果 */
function render(size) {
  const buf = Buffer.alloc(size * size * 4);
  const scale = 256 / size;
  const SS = 3;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      let r = 0, g = 0, b = 0, a = 0;
      for (let sy = 0; sy < SS; sy++) {
        for (let sx = 0; sx < SS; sx++) {
          const fx = (x + (sx + 0.5) / SS) * scale;
          const fy = (y + (sy + 0.5) / SS) * scale;
          const p = sample(fx, fy);
          // 预乘后累加，避免透明边缘出现暗边
          r += p[0] * p[3]; g += p[1] * p[3]; b += p[2] * p[3]; a += p[3];
        }
      }
      const n = SS * SS;
      const outA = a / n;
      const i = (y * size + x) * 4;
      if (outA > 0.0001) {
        buf[i] = clamp(Math.round(r / a), 0, 255);
        buf[i + 1] = clamp(Math.round(g / a), 0, 255);
        buf[i + 2] = clamp(Math.round(b / a), 0, 255);
      }
      buf[i + 3] = clamp(Math.round(outA * 255), 0, 255);
    }
  }
  return buf;
}

/* ---------- ICO 封装（Vista+ 支持内嵌 PNG） ---------- */
function buildICO(entries) {
  const header = Buffer.alloc(6);
  header.writeUInt16LE(0, 0);              // reserved
  header.writeUInt16LE(1, 2);              // type: icon
  header.writeUInt16LE(entries.length, 4); // count

  const dirSize = 16 * entries.length;
  let offset = 6 + dirSize;
  const dirs = [];
  for (const e of entries) {
    const d = Buffer.alloc(16);
    d[0] = e.size >= 256 ? 0 : e.size;  // 256 记为 0
    d[1] = e.size >= 256 ? 0 : e.size;
    d[2] = 0;                            // 调色板数
    d[3] = 0;                            // reserved
    d.writeUInt16LE(1, 4);               // color planes
    d.writeUInt16LE(32, 6);              // bits per pixel
    d.writeUInt32LE(e.data.length, 8);   // 数据大小
    d.writeUInt32LE(offset, 12);         // 数据偏移
    dirs.push(d);
    offset += e.data.length;
  }
  return Buffer.concat([header, ...dirs, ...entries.map(e => e.data)]);
}

/* ---------- 主流程 ---------- */
const outDir = path.join(__dirname, '..', 'assets');
fs.mkdirSync(outDir, { recursive: true });

const SIZES = [16, 24, 32, 48, 64, 128, 256];
const pngs = {};
for (const s of SIZES) {
  pngs[s] = encodePNG(s, s, render(s));
}

fs.writeFileSync(path.join(outDir, 'icon.png'), pngs[256]);
fs.writeFileSync(path.join(outDir, 'tray.png'), pngs[32]);
fs.writeFileSync(
  path.join(outDir, 'icon.ico'),
  buildICO(SIZES.map(s => ({ size: s, data: pngs[s] })))
);

console.log('图标已生成：');
console.log('  assets/icon.png  256x256  ' + pngs[256].length + ' bytes');
console.log('  assets/tray.png  32x32    ' + pngs[32].length + ' bytes');
console.log('  assets/icon.ico  多尺寸   ' + fs.statSync(path.join(outDir, 'icon.ico')).size + ' bytes');
