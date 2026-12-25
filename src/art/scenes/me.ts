// 3章 目。霧の夜の竹林。月がひとつ目になって、こちらを見ている。竹のあいだに目玉の提灯、ふらつく狐火、闇の奥の小さな目。
import { clamp, dice, halo, kiri, lerp, loopX, poly, smooth, stamp, strata, suyari, TAU, wrap } from './kit.ts';
import type { Pt } from './kit.ts';
import type { Scene } from './types.ts';

type C2D = CanvasRenderingContext2D;
const SKY = ['#141a37', '#18233f', '#1d2f4b', '#254058', '#315568', '#427079'];
const SHADOW = 'rgba(6,10,28,0.2)';
/** 霧。奥の竹ほど、明るい霧に根もとが沈む */
const MIST = ['#4b757c', '#426a74', '#385b68'] as const;
const MOON: Pt = [596, 164];
const MR = 92;

function sky(c: C2D, w: number, h: number): void {
  strata(c, w, h, SKY, [70, 138, 206, 268, 326], 80, 14, 'rgba(6,10,30,0.13)');
  // 星。月のまわりには置かない
  const r = dice(2);
  c.fillStyle = '#b9c9d6';
  for (let i = 0; i < 70; i++) {
    const x = r.in(0, w);
    const y = r.in(4, 250) * r.in(0.5, 1);
    if (Math.hypot(x - MOON[0], y - MOON[1]) < 180) continue;
    c.globalAlpha = r.in(0.12, 0.42);
    c.beginPath();
    c.arc(x, y, r.in(0.6, 1.5), 0, TAU);
    c.fill();
  }
  c.globalAlpha = 1;
  // 月の光の輪
  for (const [r, a] of [[214, 0.05], [168, 0.06], [128, 0.08]] as const) {
    c.fillStyle = `rgba(160,205,186,${a})`;
    c.beginPath();
    c.arc(MOON[0], MOON[1], r, 0, TAU);
    c.fill();
  }
  // 月の影の側。光っている所(まぶたの間)は毎フレーム描く
  const p = new Path2D();
  p.arc(MOON[0], MOON[1], MR, 0, TAU);
  kiri(c, p, { base: '#8fa795', shade: '#7c988e', light: '#a9bca2', k: 16, kl: 5 });
  c.save();
  c.clip(p);
  c.fillStyle = 'rgba(86,120,118,0.4)';
  for (const [x, y, q] of [[-44, -62, 13], [-20, -76, 7], [38, 66, 15], [8, 74, 7], [56, -50, 9], [-56, 48, 8]] as const) {
    c.beginPath();
    c.arc(MOON[0] + x, MOON[1] + y, q, 0, TAU);
    c.fill();
  }
  c.restore();
}

/** 月の目。ゆっくりあたりを見回し、ときどきまばたきする */
function moon(c: C2D, t: number): void {
  const [x, y] = MOON;
  const shut = smooth(Math.max(0, 1 - Math.abs(wrap(t, 9.5) - 9.1) / 0.3));
  const open = lerp(104, 5, shut);
  const lookX = Math.sin(t * 0.31) * 17 + Math.sin(t * 0.83) * 6;
  const lookY = Math.sin(t * 0.23 + 1) * 6 + 2;
  c.save();
  c.beginPath();
  c.moveTo(x - MR + 5, y + 8);
  c.quadraticCurveTo(x - 8, y - open, x + MR - 5, y - 8);
  c.quadraticCurveTo(x + 8, y + open * 0.92, x - MR + 5, y + 8);
  c.fillStyle = '#e4e2b6';
  c.fill();
  c.clip();
  for (const [r, col] of [[44, '#b7c295'], [40, '#cdd0a2'], [36, '#a3b48c'], [19, '#56766f']] as const) {
    c.fillStyle = col;
    c.beginPath();
    c.arc(x + lookX, y + lookY, r, 0, TAU);
    c.fill();
  }
  // 虹彩の切り込み
  c.fillStyle = '#8fa67f';
  c.beginPath();
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * TAU + 0.1;
    c.moveTo(x + lookX + Math.cos(a - 0.07) * 33, y + lookY + Math.sin(a - 0.07) * 33);
    c.lineTo(x + lookX + Math.cos(a) * 22, y + lookY + Math.sin(a) * 22);
    c.lineTo(x + lookX + Math.cos(a + 0.07) * 33, y + lookY + Math.sin(a + 0.07) * 33);
  }
  c.fill();
  c.fillStyle = '#f3f1cf';
  c.beginPath();
  c.arc(x + lookX - 12, y + lookY - 13, 7, 0, TAU);
  c.fill();
  // 上まぶたの影
  c.fillStyle = 'rgba(120,146,124,0.45)';
  c.beginPath();
  c.moveTo(x - MR, y + 8);
  c.quadraticCurveTo(x - 8, y - open, x + MR, y - 8);
  c.quadraticCurveTo(x - 4, y - open + 24, x - MR, y + 8);
  c.fill();
  c.restore();
}
/** 月の前を流れる細い霞 */
function moonMist(c: C2D, w: number): void {
  c.fillStyle = '#2a4a61';
  c.fill(suyari([[w * 0.53, w * 0.62], [w * 0.5, w * 0.7]], 50, 9));
  c.fill(suyari([[w * 0.02, w * 0.16], [w * 0.06, w * 0.24]], 30, 9));
  c.fillStyle = '#30546a';
  c.fill(suyari([[w * 0.34, w * 0.42], [w * 0.3, w * 0.47]], 156, 10));
  c.fill(suyari([[w * 0.78, w * 0.94], [w * 0.72, w * 0.9]], 104, 10));
}

interface Stalk {
  x: number;
  w: number;
  lean: number;
  seed: number;
}
interface Tone {
  base: string;
  shade: string;
  light: string;
  node: string;
  leaf: string;
  leafD: string;
}
/** 笹の葉のひと枝。先のとがった細い葉が扇に開く */
function spray(c: C2D, x: number, y: number, s: number, dir: 1 | -1, seed: number, o: Tone): void {
  const r = dice(seed);
  c.strokeStyle = o.node;
  c.lineWidth = Math.max(1, s * 0.05);
  const ex = x + dir * s * 1.15;
  const ey = y - s * 0.36;
  c.beginPath();
  c.moveTo(x, y);
  c.quadraticCurveTo(x + dir * s * 0.6, y - s * 0.5, ex, ey);
  c.stroke();
  const n = 6;
  for (let i = 0; i < n; i++) {
    const t = 0.35 + (i / (n - 1)) * 0.65;
    const px = lerp(x, ex, t);
    const py = lerp(y, ey, t) - s * 0.36 * t * (1 - t) * 1.6;
    const a = (dir > 0 ? 0 : Math.PI) + dir * (0.25 + (i % 2 ? 0.62 : -0.1) + r.in(-0.2, 0.3) + (1 - t) * 0.5);
    const l = s * r.in(0.62, 0.95);
    c.save();
    c.translate(px, py);
    c.rotate(a);
    c.fillStyle = i % 2 ? o.leafD : o.leaf;
    c.beginPath();
    c.moveTo(0, 0);
    c.quadraticCurveTo(l * 0.34, -l * 0.13, l, l * 0.03);
    c.quadraticCurveTo(l * 0.4, l * 0.15, 0, 0);
    c.fill();
    c.restore();
  }
}
/** 竹1本。上へ行くほど細く、少ししなる */
function bamboo(c: C2D, k: Stalk, top: number, floor: number, o: Tone, leaves: number): void {
  const r = dice(k.seed);
  const H = floor - top;
  const at = (y: number): number => k.x + k.lean * ((floor - y) / H) ** 2 * H;
  const wide = (y: number): number => k.w * lerp(0.42, 1, Math.min(1, ((y - top) / H) * 1.5));
  const step = k.w * 4.4 + 26;
  const joints: number[] = [];
  for (let y = floor - r.in(10, step); y > top; y -= step * r.in(0.88, 1.1)) joints.push(y);
  const L: Pt[] = [];
  const R: Pt[] = [];
  for (let y = floor; y >= top - 20; y -= 24) {
    L.push([at(y) - wide(y) / 2, y]);
    R.push([at(y) + wide(y) / 2, y]);
  }
  const p = poly([...L, ...R.reverse()]);
  kiri(c, p, { base: o.base, shade: o.shade, light: o.light, k: k.w * 0.72, kl: k.w * 0.22, drop: k.w * 0.4, dropCol: SHADOW });
  for (const y of joints) {
    const q = wide(y) * 0.5 + Math.max(0.8, k.w * 0.05);
    c.fillStyle = o.node;
    c.fillRect(at(y) - q, y, q * 2, Math.max(1.4, k.w * 0.1));
    c.fillStyle = o.light;
    c.fillRect(at(y) - q, y + Math.max(1.4, k.w * 0.1), q * 1.3, Math.max(1, k.w * 0.07));
  }
  joints.forEach((y, i) => {
    const t = (y - top) / H; // 0=こずえ
    if (r() > (t < 0.42 ? 0.95 : leaves)) return;
    const s = (k.w * 1.1 + 16) * r.in(0.8, 1.2);
    const d = i % 2 ? 1 : -1;
    spray(c, at(y) + d * wide(y) * 0.4, y, s, d, k.seed * 31 + i, o);
    if (t < 0.42 && r() < 0.7) spray(c, at(y) - d * wide(y) * 0.4, y - 4, s * 0.86, -d as 1 | -1, k.seed * 37 + i, o);
  });
}
/** 株の並び [中心x, 本数, 広がり] から竹を並べる。株と株の間は大きく空けて、奥を見せる */
function clumps(list: readonly (readonly [number, number, number])[], lo: number, hi: number, seed: number): Stalk[] {
  const r = dice(seed);
  const a: Stalk[] = [];
  list.forEach(([x, n, wide], i) => {
    for (let j = 0; j < n; j++) {
      const u = n < 2 ? 0 : j / (n - 1) - 0.5;
      a.push({ x: x + u * wide + r.in(-0.16, 0.16) * (wide / Math.max(1, n - 1) || 0), w: r.in(lo, hi) * (j % 2 ? 0.74 : 1), lean: u * 0.07 + r.in(-0.025, 0.025), seed: seed * 100 + i * 10 + j });
    }
  });
  return a.sort((p, q) => p.w - q.w);
}
function grove(c: C2D, w: number, floor: number, stalks: Stalk[], o: Tone, leaves: number): void {
  for (const k of stalks) loopX(c, w, k.x, 150, () => bamboo(c, { ...k, x: 0 }, 6, floor, o, leaves));
}

const T1: Tone = { base: '#345a6d', shade: '#2d4f64', light: '#3f6a7a', node: '#2a4a60', leaf: '#386173', leafD: '#2f5467' };
const T2: Tone = { base: '#284b5d', shade: '#214052', light: '#356072', node: '#1c384b', leaf: '#2d5364', leafD: '#244658' };
const T3: Tone = { base: '#1f3c4d', shade: '#193142', light: '#2c5062', node: '#14283a', leaf: '#234656', leafD: '#1b3747' };

/** 目玉の提灯の位置 [x, y, 大きさ, 吊る高さ] */
const EYES: [number, number, number, number][] = [[212, 512, 1, 70], [470, 470, 0.8, 54], [838, 536, 1.08, 88], [1120, 462, 0.84, 60], [1404, 520, 0.96, 72]];
const eyeBody = (): HTMLCanvasElement =>
  stamp('me-eye', 60, 74, (c) => {
    c.translate(30, 37);
    const p = new Path2D();
    p.ellipse(0, 0, 25, 27, 0, 0, TAU);
    kiri(c, p, { base: '#bda066', shade: '#97805a', light: '#d6bd83', k: 9, kl: 4 });
    c.save();
    c.clip(p);
    c.strokeStyle = 'rgba(92,70,58,0.42)';
    c.lineWidth = 1.2;
    for (let i = -3; i <= 3; i++) {
      c.beginPath();
      c.ellipse(0, i * 7.6 - 3, 26, 4.4, 0, 0, Math.PI);
      c.stroke();
    }
    c.restore();
    for (const s of [-1, 1]) kiri(c, poly([[-12, s * 25 - 4], [12, s * 25 - 4], [11, s * 25 + 4], [-11, s * 25 + 4]], 2), { base: '#3a4250', shade: '#2b3341', k: 4 });
    c.strokeStyle = '#8a5f52';
    c.lineWidth = 2;
    c.beginPath();
    c.moveTo(0, 29);
    c.lineTo(0, 36);
    c.stroke();
    // 白目
    c.fillStyle = '#8f7650';
    c.beginPath();
    c.ellipse(0, 0, 18.6, 15, 0, 0, TAU);
    c.fill();
    c.fillStyle = '#ece3c2';
    c.beginPath();
    c.ellipse(0, 0, 17, 13.5, 0, 0, TAU);
    c.fill();
  });
function eyes(c: C2D, t: number, n: number): void {
  const cv = eyeBody();
  EYES.forEach(([x, y, s, len], i) => {
    const p = t + i * 2.13 + n * 1.3;
    c.save();
    c.translate(x, y - len);
    c.rotate(Math.sin(p * 0.9) * 0.05);
    c.strokeStyle = '#1c2f40';
    c.lineWidth = 1.4;
    c.beginPath();
    c.moveTo(0, 0);
    c.lineTo(0, len - 28 * s);
    c.stroke();
    c.translate(0, len);
    c.scale(s, s);
    halo(c, 0, 0, 72, '#e8c47c', 0.06, 3);
    c.drawImage(cv, -30, -37, 60, 74);
    // 目玉は、ときどき急に向きを変える
    const q = Math.floor(p / 2.6);
    const f = smooth(clamp((p / 2.6 - q) * 9, 0, 1));
    const g = (a: number): Pt => [Math.sin(a * 2.4 + i) * 7.4, Math.cos(a * 1.7 + i * 2) * 3.4];
    const [ax, ay] = g(q - 1);
    const [bx, by] = g(q);
    const ex = lerp(ax, bx, f);
    const ey = lerp(ay, by, f);
    c.fillStyle = '#a06a3a';
    c.beginPath();
    c.arc(ex, ey, 8.4, 0, TAU);
    c.fill();
    c.fillStyle = '#26303f';
    c.beginPath();
    c.arc(ex, ey, 4.6, 0, TAU);
    c.fill();
    c.fillStyle = '#efe8cb';
    c.beginPath();
    c.arc(ex - 2.6, ey - 2.8, 1.9, 0, TAU);
    c.fill();
    // まばたき
    const b = Math.max(0, 1 - Math.abs(wrap(p, 5.3) - 5) / 0.14);
    if (b > 0) {
      c.fillStyle = '#ab8f5c';
      c.beginPath();
      c.ellipse(0, 0, 17.8, 14.4, 0, Math.PI, TAU);
      c.quadraticCurveTo(0, lerp(-26, 27, b), -17.8, 0);
      c.fill();
    }
    c.restore();
  });
}

/** 根もとの霧。薄い帯から濃い帯へ重ねて、竹の足を消す */
function mist(c: C2D, w: number, y: number, rows: readonly Pt[], col: string, h = 13): void {
  c.fillStyle = col;
  rows.forEach(([a, b], i) => {
    c.globalAlpha = i % 2 ? 0.85 : 0.5;
    const l = w * a;
    const r = w * b;
    c.fill(suyari([[l + (r - l) * 0.24, r - (r - l) * 0.3], [l, r - (r - l) * 0.08], [l + (r - l) * 0.12, r]], y - 26 - (i % 3) * 17, h));
  });
  c.globalAlpha = 1;
  // 帯の下端の段。左右がつながるよう、半端な帯は両端で切らない
  const p = new Path2D();
  for (const [a, b] of rows) p.addPath(suyari([[w * a + 30, w * b - 60], [w * a - 40, w * b + 40]], y - 14, h));
  c.fill(p);
  c.fillRect(-40, y + 6, w + 80, 900);
}

function far(c: C2D, w: number, h: number): void {
  grove(c, w, h, clumps([[70, 5, 110], [306, 4, 84], [470, 2, 30], [790, 5, 116], [1010, 3, 70]], 7, 12, 3), T1, 0.2);
  mist(c, w, h - 204, [[0.02, 0.3], [0.34, 0.52], [0.6, 0.94]], MIST[0]);
}
/** 闇の奥からのぞく小さな目 [x, y, 大きさ] */
const PEEK: [number, number, number][] = [[148, 640, 1], [396, 596, 0.8], [690, 662, 0.9], [962, 618, 1], [1300, 650, 0.84], [1496, 580, 0.9]];
function mid(c: C2D, w: number, h: number): void {
  grove(c, w, h, clumps([[118, 3, 92], [388, 2, 44], [930, 4, 130], [1236, 2, 50], [1470, 3, 90]], 15, 22, 5), T2, 0.26);
  // 竹から竹へ渡した、提灯を吊る縄
  c.strokeStyle = '#1b3346';
  c.lineWidth = 2.6;
  c.beginPath();
  EYES.forEach(([x, y, , len], i) => {
    const [nx, ny, , nl] = EYES[(i + 1) % EYES.length];
    const X = i === EYES.length - 1 ? nx + w : nx;
    for (const d of [0, -w]) {
      c.moveTo(x + d, y - len);
      c.quadraticCurveTo((x + X) / 2 + d, Math.max(y - len, ny - nl) + 34, X + d, ny - nl);
    }
  });
  c.stroke();
  mist(c, w, h - 178, [[0.1, 0.32], [0.44, 0.66], [0.74, 0.96]], MIST[1], 14);
}
function near(c: C2D, w: number, h: number): void {
  const tall = clumps([[34, 1, 0], [330, 2, 74], [886, 2, 88], [1216, 1, 0]], 32, 42, 9);
  grove(c, w, h, tall, T3, 0.2);
  // 画面の上に張り出す枝。手前に1枚、暗い額縁ができる
  for (const [x, y, s, d] of [[52, 470, 82, 1], [18, 540, 60, -1], [296, 486, 74, -1], [366, 456, 92, 1], [384, 566, 56, 1], [846, 498, 84, -1], [930, 470, 78, 1], [1236, 452, 90, 1], [1198, 520, 70, -1]] as const) loopX(c, w, x, 200, () => spray(c, 0, y, s, d, Math.round(x + y), T3));
  // 足もとの笹
  const r = dice(14);
  for (let i = 0; i < 22; i++) {
    const x = (i / 22) * w + r.in(-30, 30);
    const y = h - 120 + r.in(-4, 8);
    const s = r.in(0.8, 1.3);
    loopX(c, w, x, 70, () => {
      for (let j = 0; j < 7; j++) {
        const a = -Math.PI * (0.12 + (0.76 * j) / 6) + r.in(-0.1, 0.1);
        const l = r.in(20, 40) * s;
        c.save();
        c.translate(0, y);
        c.rotate(a);
        c.fillStyle = j % 2 ? '#24485a' : '#2b5262';
        c.beginPath();
        c.moveTo(0, -2);
        c.quadraticCurveTo(l * 0.5, -5.5, l, 0);
        c.quadraticCurveTo(l * 0.5, 4.5, 0, 2);
        c.fill();
        c.restore();
      }
    });
  }
  mist(c, w, h - 110, [[0.06, 0.3], [0.5, 0.78]], MIST[2], 14);
}

/** 狐火 */
const flame = (): HTMLCanvasElement =>
  stamp('me-fire', 34, 48, (c) => {
    c.fillStyle = '#8aa6dc';
    c.fill(new Path2D('M17 46 C6 46 3 36 5 28 C7 20 13 17 13 6 C20 10 20 17 23 21 C24 17 24 14 23 11 C30 18 32 27 30 34 C28 42 24 46 17 46 Z'));
    c.fillStyle = '#c3d6f0';
    c.fill(new Path2D('M17 44 C10 44 8 37 10 31 C12 26 16 24 16 18 C22 23 25 29 24.6 35 C24 41 22 44 17 44 Z'));
    c.fillStyle = '#f0f6fb';
    c.beginPath();
    c.ellipse(17, 38, 4, 4.6, 0, 0, TAU);
    c.fill();
  });

/** のぞく目。開いて、横を見て、消える */
function peek(c: C2D, t: number, n: number): void {
  PEEK.forEach(([x, y, s], i) => {
    const p = wrap(t * 0.9 + i * 3.7 + n * 1.9, 11);
    const o = smooth(Math.min(p / 0.4, (6.4 - p) / 0.3)) * (Math.abs(p - 3.1) < 0.09 ? 0.1 : 1);
    if (o <= 0.02) return;
    const d = Math.sin(Math.floor(p / 1.7) * 2.1 + i) * 1.6 * s;
    c.fillStyle = '#c9cf94';
    c.globalAlpha = 0.72;
    c.beginPath();
    for (const e of [-1, 1]) {
      const X = x + e * 7.4 * s;
      c.moveTo(X - 4.6 * s, y + e * 0.8);
      c.quadraticCurveTo(X, y - 6.4 * s * o, X + 4.6 * s, y - e * 0.8);
      c.quadraticCurveTo(X, y + 6.4 * s * o, X - 4.6 * s, y + e * 0.8);
    }
    c.fill();
    c.globalAlpha = 1;
    c.fillStyle = '#1b3042';
    c.beginPath();
    for (const e of [-1, 1]) c.ellipse(x + e * 7.4 * s + d, y, 1.3 * s, 2.7 * s * o, 0, 0, TAU);
    c.fill();
  });
}

export const scene: Scene = {
  layers: [
    { depth: 0, w: 960, h: 540, bottom: 540, draw: sky, live: moon },
    { depth: 0.025, w: 1240, h: 214, bottom: 262, drift: 1.6, draw: moonMist },
    { depth: 0.07, w: 1180, h: 760, bottom: 540, draw: far },
    {
      depth: 0.16, w: 1560, h: 860, bottom: 540, draw: mid,
      live(c, t, _th, n) {
        peek(c, t, n);
        eyes(c, t, n);
      },
    },
    { depth: 0.32, w: 1500, h: 1000, bottom: 540, draw: near },
  ],
  live(c, cam, t) {
    const cv = flame();
    for (let i = 0; i < 5; i++) {
      const x = wrap(i * 253 + 90 + Math.sin(t * 0.5 + i * 1.7) * 34 - cam.x * (0.2 + i * 0.035), 1120) - 80;
      const y = 300 + (i % 3) * 38 + Math.sin(t * 0.83 + i * 2.1) * 20 + (cam.H - cam.y - cam.h) * 0.1;
      const s = 0.62 + (i % 3) * 0.13;
      const f = 1 + Math.sin(t * 9 + i * 3) * 0.07;
      c.globalAlpha = 0.55 + 0.25 * Math.sin(t * 0.7 + i * 2);
      halo(c, x, y - 12 * s, 40 * s, '#8fb0ea', 0.09, 2);
      c.drawImage(cv, x - 17 * s, y - 40 * s * f, 34 * s, 48 * s * f);
    }
    c.globalAlpha = 1;
  },
  air(c, cam, t) {
    // 地を這う霧
    c.fillStyle = '#8fb9bd';
    c.globalAlpha = 0.075;
    for (let i = 0; i < 4; i++) {
      const x = wrap(i * 470 + t * (11 + i * 5) * (i % 2 ? -1 : 1) - cam.x * 1.12, 1760) - 460;
      const y = 332 + (i % 3) * 40 + Math.sin(t * 0.4 + i) * 6;
      c.fill(suyari([[x + 70, x + 260], [x, x + 390], [x + 120, x + 320]], y, 18));
    }
  },
};
