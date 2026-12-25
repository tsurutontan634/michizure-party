// 6章 天地。雲の上の、空の御殿。下の雲からも上の雲からも五重塔が伸び、まんなかの明るい空で向かい合う。
// 上下どちらに立ってもよい舞台なので、絵も上下で対になる。足場の瓦と紛れないよう、塔はうんと淡くする。
import { fade } from '../ink.ts';
import { dice, fog, kiri, lerp, loopX, poly, puffs, stamp, strata, suyari, swell, TAU, wrap } from './kit.ts';
import type { Pt } from './kit.ts';
import type { Scene } from './types.ts';

type C2D = CanvasRenderingContext2D;
const SHADOW = 'rgba(110,80,150,0.11)';
/** 上下が対になる空。まんなか(MID)がいちばん明るい */
const SKY = ['#b3a5d8', '#c8b2de', '#dcbfdd', '#ecccd8', '#f6dacd', '#fbe9ca', '#f8dfcb', '#f0d0d5', '#e3c5dc'];
const MID = 214;
/** 絵の上の余白。高く登ると天井の雲も少し下がる */
const TOP = 120;

function sky(c: C2D, w: number, h: number): void {
  strata(c, w, h, SKY, [34, 74, 112, 148, 184, 250, 292, 338], 31, 9, 'rgba(120,90,160,0.06)');
  // 上半分が日、下半分が月の、ひとつの円
  const x = 566;
  c.fillStyle = 'rgba(255,248,222,0.3)';
  for (const r of [150, 118, 90]) {
    c.beginPath();
    c.arc(x, MID, r, 0, TAU);
    c.fill();
  }
  c.fillStyle = '#fff3cd';
  c.beginPath();
  c.arc(x, MID, 62, Math.PI, TAU);
  c.fill();
  c.fillStyle = '#f3e9f3';
  c.beginPath();
  c.arc(x, MID, 62, 0, Math.PI);
  c.fill();
  c.fillStyle = '#e6d8ea';
  c.beginPath();
  c.arc(x, MID, 62, 0, Math.PI);
  c.arc(x - 15, MID - 6, 60, Math.PI * 0.96, 0, true);
  c.fill('evenodd');
  c.fillStyle = '#fbe9ca';
  c.fill(suyari([[x - 104, x + 30], [x - 60, x + 112]], MID - 8, 8));
  // 金箔の砂子
  const r = dice(4);
  c.fillStyle = '#e9c98c';
  for (let i = 0; i < 90; i++) {
    const X = r.in(0, w);
    const Y = MID + (r() < 0.5 ? -1 : 1) * r.in(30, 200) * r.in(0.4, 1);
    const s = r.in(1.4, 3.6);
    c.save();
    c.translate(X, Y);
    c.rotate(r.in(0, 3));
    c.globalAlpha = r.in(0.2, 0.55);
    c.fillRect(-s / 2, -s / 2, s, s);
    c.restore();
  }
  c.globalAlpha = 1;
}

interface Tone {
  roof: string;
  roofD: string;
  roofL: string;
  wall: string;
  wallD: string;
  post: string;
  hole: string;
  gold: string;
}
const FAR: Tone = { roof: '#d3bedd', roofD: '#c8b1d6', roofL: '#dfcde5', wall: '#efdbe1', wallD: '#e4cbd9', post: '#dcbccd', hole: '#d8bed4', gold: '#eed9ab' };
const MIDT: Tone = { roof: '#c2abd4', roofD: '#b29ac8', roofL: '#d2bfe0', wall: '#f1dce0', wallD: '#dfc3d3', post: '#d6a9b8', hole: '#c5a6c4', gold: '#ebd09a' };
const NEAR: Tone = { roof: '#b39bcb', roofD: '#a189bd', roofL: '#c6b1da', wall: '#eed6dc', wallD: '#d7b9cc', post: '#ca9caf', hole: '#b596b8', gold: '#e6c78a' };

/** 五重塔。(x, y) は足もとの中央。s=1 で1層の軒の幅がおよそ120 */
function pagoda(c: C2D, x: number, y: number, s: number, tiers: number, o: Tone, dir: 1 | -1 = 1): void {
  c.save();
  c.translate(x, y);
  c.scale(s, s * dir);
  let Y = 0;
  for (let i = 0; i < tiers; i++) {
    const k = 1 - i * 0.085;
    const b = 27 * k; // 胴の半分
    const r = 60 * k; // 軒の半分
    const bh = i ? 21 : 27;
    // 胴
    kiri(c, poly([[-b, Y], [b, Y], [b, Y - bh - 4], [-b, Y - bh - 4]]), { base: o.wall, shade: o.wallD, k: 8 });
    c.fillStyle = o.hole;
    c.fillRect(-b * 0.3, Y - bh + 6, b * 0.6, bh - 6);
    for (const e of [-1, 1]) c.fillRect(e * b * 0.63 - b * 0.16, Y - bh + 8, b * 0.32, bh * 0.36);
    c.fillStyle = o.post;
    for (const e of [-1, -0.36, 0.36, 1]) c.fillRect(e * (b - 1.5) - 1.5, Y - bh, 3, bh);
    // 高欄
    if (i) {
      c.fillStyle = o.post;
      c.fillRect(-b * 1.34, Y - 8, b * 2.68, 2);
      c.fillRect(-b * 1.34, Y - 3, b * 2.68, 2.4);
      for (let j = -4; j <= 4; j++) c.fillRect((j / 4) * b * 1.3 - 0.9, Y - 9.5, 1.8, 9);
    }
    // 軒下の影と、垂木の先の金
    const e = Y - bh;
    c.fillStyle = o.roofD;
    c.fill(poly([[-r * 0.82, e - 1], [r * 0.82, e - 1], [b * 1.06, e + 4], [-b * 1.06, e + 4]]));
    // 屋根。軒先が反る
    const q = r * 0.42;
    kiri(c, new Path2D(`M${-r} ${e - 8} Q${-r * 0.93} ${e - 2} ${-r * 0.7} ${e} L${r * 0.7} ${e} Q${r * 0.93} ${e - 2} ${r} ${e - 8} Q${r * 0.66} ${e - 7} ${q} ${e - 21} L${-q} ${e - 21} Q${-r * 0.66} ${e - 7} ${-r} ${e - 8} Z`), { base: o.roof, shade: o.roofD, light: o.roofL, k: 7, kl: 2, drop: 4, dropCol: SHADOW });
    c.strokeStyle = o.roofD;
    c.lineWidth = 1.1;
    c.beginPath();
    for (let j = -4; j <= 4; j++) {
      c.moveTo((j / 4.6) * q, e - 20);
      c.quadraticCurveTo((j / 4.6) * q * 1.3, e - 10, (j / 4.6) * r * 0.78, e - 2);
    }
    c.stroke();
    c.fillStyle = o.gold;
    c.fillRect(-r * 0.68, e - 0.6, r * 1.36, 1.9);
    // 風鐸
    for (const d of [-1, 1]) c.fill(poly([[d * r * 0.95 - 1.6, e - 5], [d * r * 0.95 + 1.6, e - 5], [d * r * 0.95 + 2.6, e + 1.6], [d * r * 0.95 - 2.6, e + 1.6]]));
    Y = e - 19;
  }
  // 相輪
  c.fillStyle = o.gold;
  c.fill(poly([[-9, Y + 1], [9, Y + 1], [6, Y - 6], [-6, Y - 6]], 1));
  c.fillRect(-1.3, Y - 58, 2.6, 54);
  for (let i = 0; i < 6; i++) c.fill(poly([[-8 + i * 0.7, Y - 12 - i * 6], [8 - i * 0.7, Y - 12 - i * 6], [7 - i * 0.7, Y - 15 - i * 6], [-7 + i * 0.7, Y - 15 - i * 6]], 1));
  c.beginPath();
  c.arc(0, Y - 60, 3.6, 0, TAU);
  c.fill();
  c.restore();
}

/** 御殿の大屋根。唐破風と、金の飾り */
function palace(c: C2D, x: number, y: number, s: number, o: Tone, dir: 1 | -1 = 1): void {
  c.save();
  c.translate(x, y);
  c.scale(s, s * dir);
  kiri(c, poly([[-96, 0], [96, 0], [96, -46], [-96, -46]]), { base: o.wall, shade: o.wallD, k: 10 });
  c.fillStyle = o.hole;
  for (let i = 0; i < 7; i++) c.fillRect(-82 + i * 25, -36, 15, 36);
  c.fillStyle = o.post;
  for (let i = 0; i < 8; i++) c.fillRect(-96 + i * 27, -44, 4, 44);
  c.fillRect(-106, -14, 212, 2.6);
  c.fillRect(-106, -5, 212, 3);
  c.fillStyle = o.roofD;
  c.fill(poly([[-118, -45], [118, -45], [100, -39], [-100, -39]]));
  kiri(c, new Path2D('M-142 -56 Q-128 -44 -104 -44 L104 -44 Q128 -44 142 -56 Q98 -58 66 -96 L-66 -96 Q-98 -58 -142 -56 Z'), { base: o.roof, shade: o.roofD, light: o.roofL, k: 13, kl: 3, drop: 6, dropCol: SHADOW });
  c.strokeStyle = o.roofD;
  c.lineWidth = 1.3;
  c.beginPath();
  for (let j = -9; j <= 9; j++) {
    c.moveTo(j * 6.6, -94);
    c.quadraticCurveTo(j * 8.6, -66, j * 11.6, -46);
  }
  c.stroke();
  // 唐破風
  kiri(c, new Path2D('M-52 -44 Q-34 -46 -26 -62 Q0 -84 26 -62 Q34 -46 52 -44 L52 -38 L-52 -38 Z'), { base: o.roof, shade: o.roofD, light: o.roofL, k: 6, kl: 2, drop: 4, dropCol: SHADOW });
  c.fillStyle = o.wallD;
  c.fill(new Path2D('M-32 -42 Q-22 -46 -17 -57 Q0 -70 17 -57 Q22 -46 32 -42 Z'));
  c.fillStyle = o.gold;
  c.beginPath();
  c.arc(0, -53, 5.6, 0, TAU);
  c.fill();
  c.fillRect(-104, -46, 208, 2.2);
  kiri(c, poly([[-72, -104], [72, -104], [68, -94], [-68, -94]], 2), { base: o.roofD, light: o.roof, kl: 3 });
  for (const e of [-1, 1]) c.fill(new Path2D(`M${e * 70} -102 Q${e * 82} -108 ${e * 78} -122 Q${e * 66} -118 ${e * 62} -104 Z`));
  c.restore();
}

/** 太鼓橋 */
function bridge(c: C2D, x: number, y: number, w: number, o: Tone, dir: 1 | -1 = 1): void {
  c.save();
  c.translate(x, y);
  c.scale(1, dir);
  const h = w * 0.3;
  const arc = (k: number): string => `M${-w / 2} ${-k} Q0 ${-h * 2 - k} ${w / 2} ${-k}`;
  kiri(c, new Path2D(`${arc(9)} L${w / 2} 0 Q0 ${-h * 2} ${-w / 2} 0 Z`), { base: o.post, shade: o.roofD, k: 4, drop: 4, dropCol: SHADOW });
  c.strokeStyle = o.post;
  c.lineWidth = 2.6;
  c.stroke(new Path2D(arc(24)));
  c.lineWidth = 1.7;
  c.stroke(new Path2D(arc(17)));
  c.fillStyle = o.post;
  for (let i = 0; i <= 10; i++) {
    const t = i / 10;
    const X = lerp(-w / 2, w / 2, t);
    const Yb = -4 * h * t * (1 - t);
    c.fillRect(X - 1.6, Yb - 28, 3.2, 26);
    if (i % 5) continue;
    c.fillStyle = o.gold;
    c.beginPath();
    c.arc(X, Yb - 30, 3.6, 0, TAU);
    c.fill();
    c.fillStyle = o.post;
  }
  c.restore();
}

interface CloudTone {
  base: string;
  shade: string;
  light: string;
}
/** 雲の波。dir=-1 なら天井から下がる */
function sea(c: C2D, w: number, y: number, size: number, seed: number, dir: 1 | -1, o: CloudTone): void {
  const r = dice(seed);
  const f = swell(seed, [1, 2, 3]);
  const n = Math.round(w / (size * 1.08));
  const one: [number, number, number][] = [];
  for (let i = 0; i < n; i++) {
    const u = i / n;
    one.push([u * w + r.in(-0.14, 0.14) * size, -f(u) * size * 0.7 + (i % 2) * size * 0.26, size * r.in(0.62, 1.16) * (1 + f(u) * 0.2)]);
  }
  const all = [-w, 0, w].flatMap((d) => one.map(([a, b, q]) => [a + d, b, q] as [number, number, number])).filter(([a, , q]) => a > -q - 60 && a < w + q + 60);
  c.save();
  c.translate(0, y);
  c.scale(1, dir);
  const p = puffs(all, 900);
  kiri(c, p, { ...o, k: size * 0.13, kl: size * 0.07, drop: size * 0.16, dropCol: SHADOW });
  c.save();
  c.clip(p);
  c.strokeStyle = o.shade;
  c.lineWidth = Math.max(1.4, size * 0.055);
  for (const [a, b, q] of all) {
    if (Math.round(a * 7) % 3 === 0) continue;
    c.beginPath();
    c.arc(a + q * 0.06, b + q * 0.2, q * 0.66, Math.PI * 1.06, Math.PI * 1.74);
    c.stroke();
  }
  c.restore();
  c.restore();
}
/** 瑞雲。渦を巻いた頭と、横へたなびく尾 */
function zuiun(c: C2D, x: number, y: number, s: number, flip: 1 | -1, o: CloudTone, line: string): void {
  c.save();
  c.translate(x, y);
  c.scale(s * flip, s);
  kiri(c, suyari([[-20, 78], [-52, 116], [-30, 92]], -8, 8), { base: o.base, shade: o.shade, k: 2.4, drop: 4, dropCol: SHADOW });
  const p = puffs([[-46, -4, 15], [-26, -14, 20], [2, -20, 24], [28, -11, 18], [47, -3, 11]], 6);
  kiri(c, p, { base: o.base, shade: o.shade, light: o.light, k: 4, kl: 2, drop: 3, dropCol: SHADOW });
  c.strokeStyle = line;
  c.lineWidth = 1.9;
  for (const [a, b, q] of [[-26, -13, 11], [3, -18, 14], [28, -9, 9]] as const) {
    c.beginPath();
    for (let i = 0; i <= 26; i++) {
      const t = i / 26;
      const g = Math.PI * (0.9 + t * 2.6);
      const R = q * (1 - t * 0.82);
      c.lineTo(a + Math.cos(g) * R, b + Math.sin(g) * R);
    }
    c.stroke();
  }
  c.restore();
}

const PINK: CloudTone = { base: '#f8e6e8', shade: '#ecd1df', light: '#fff6f3' };
const LILAC: CloudTone = { base: '#ead6e8', shade: '#dcc3df', light: '#f5e7f1' };
const DEEP: CloudTone = { base: '#d6c0e2', shade: '#c6aed8', light: '#e4d2eb' };

function far(c: C2D, w: number, h: number): void {
  const lo = h - 540 + 372;
  const up = TOP + 34;
  for (const [x, dy, s, n] of [[96, 0, 0.72, 5], [196, 8, 0.52, 5], [402, 4, 0.62, 5], [742, 0, 0.8, 5], [858, 8, 0.5, 3], [1096, 2, 0.66, 5]] as const) loopX(c, w, x, 60, () => pagoda(c, 0, lo + dy, s, n, FAR));
  for (const [x, dy, s, n] of [[282, 0, 0.7, 5], [390, -8, 0.46, 3], [640, -2, 0.58, 5], [968, 0, 0.76, 5], [1062, -8, 0.5, 5], [1200, -4, 0.6, 3]] as const) loopX(c, w, x, 60, () => pagoda(c, 0, up + dy, s, n, FAR, -1));
  loopX(c, w, 300, 130, () => palace(c, 0, lo + 2, 0.6, FAR));
  loopX(c, w, 980, 130, () => palace(c, 0, lo + 2, 0.62, FAR));
  loopX(c, w, 520, 130, () => palace(c, 0, up - 2, 0.58, FAR, -1));
  loopX(c, w, 800, 130, () => palace(c, 0, up - 2, 0.6, FAR, -1));
  sea(c, w, lo - 6, 26, 51, 1, LILAC);
  sea(c, w, up + 6, 24, 52, -1, LILAC);
}
function clouds(c: C2D, w: number, h: number): void {
  void h;
  for (const [x, y, s, f, k] of [[150, 150, 0.9, 1, 0], [520, 262, 0.72, -1, 1], [860, 120, 0.66, 1, 1], [1120, 246, 0.94, -1, 0], [1440, 176, 0.76, 1, 0]] as const) loopX(c, w, x, 130, () => zuiun(c, 0, y, s, f, k ? { base: '#f7e3c0', shade: '#edd0a6', light: '#fdf2d9' } : PINK, k ? '#e3c08d' : '#dfbfd3'));
}
function mid(c: C2D, w: number, h: number): void {
  const lo = h - 540 + 384;
  const up = TOP + 22;
  for (const [x, s, n] of [[214, 0.98, 5], [874, 1.12, 5], [1420, 1, 5]] as const) pagoda(c, x, lo, s, n, MIDT);
  for (const [x, s, n] of [[474, 1.02, 5], [1150, 1.08, 5], [1640, 0.94, 5]] as const) pagoda(c, x, up, s, n, MIDT, -1);
  palace(c, 560, lo + 4, 0.94, MIDT);
  loopX(c, w, 1700, 150, () => palace(c, 0, lo + 4, 0.9, MIDT));
  palace(c, 800, up - 2, 0.9, MIDT, -1);
  loopX(c, w, 60, 150, () => palace(c, 0, up - 2, 0.96, MIDT, -1));
  bridge(c, 372, lo + 2, 170, MIDT);
  bridge(c, 1146, lo + 2, 230, MIDT);
  bridge(c, 1410, up, 200, MIDT, -1);
  sea(c, w, lo - 2, 38, 61, 1, PINK);
  sea(c, w, up + 6, 34, 62, -1, PINK);
}
function near(c: C2D, w: number, h: number): void {
  const lo = h - 540 + 470;
  const up = TOP - 46;
  for (const [x, s] of [[1010, 1.9], [1960, 1.7]] as const) loopX(c, w, x, 130, () => pagoda(c, 0, lo, s, 3, NEAR));
  for (const [x, s] of [[40, 1.7], [1500, 1.86]] as const) loopX(c, w, x, 130, () => pagoda(c, 0, up, s, 3, NEAR, -1));
  sea(c, w, lo - 34, 58, 71, 1, DEEP);
  sea(c, w, up + 34, 48, 72, -1, DEEP);
  c.fillStyle = DEEP.base;
  c.fillRect(0, lo, w, h);
}

/** 鶴。flap は -1〜1 */
function crane(c: C2D, x: number, y: number, s: number, dir: number, flap: number): void {
  c.save();
  c.translate(x, y);
  c.scale(s * dir, s);
  c.lineCap = 'round';
  c.strokeStyle = '#b3a0c6';
  c.lineWidth = 1.5;
  c.beginPath();
  c.moveTo(-10, 1);
  c.lineTo(-25, 4);
  c.stroke();
  const wing = (k: number, col: string, tip: string): void => {
    c.fillStyle = tip;
    c.beginPath();
    c.moveTo(6, -1);
    c.quadraticCurveTo(2, -15 * k, -13, -28 * k);
    c.quadraticCurveTo(-17, -12 * k, -9, 1);
    c.fill();
    c.fillStyle = col;
    c.beginPath();
    c.moveTo(6, -1);
    c.quadraticCurveTo(3, -13 * k, -8, -22 * k);
    c.quadraticCurveTo(-12, -10 * k, -8, 1);
    c.fill();
  };
  wing(flap * 0.86 + 0.1, '#ece0ee', '#a895bf');
  c.fillStyle = '#fffaf5';
  c.beginPath();
  c.moveTo(-12, 1);
  c.quadraticCurveTo(0, -5, 10, -2);
  c.quadraticCurveTo(18, -5, 25, -4);
  c.quadraticCurveTo(17, -1, 10, 2);
  c.quadraticCurveTo(0, 6, -12, 1);
  c.fill();
  wing(flap, '#fffaf5', '#b6a5ca');
  c.fillStyle = '#d58f97';
  c.beginPath();
  c.arc(24, -5, 1.6, 0, TAU);
  c.fill();
  c.restore();
}

export const scene: Scene = {
  layers: [
    { depth: 0, w: 960, h: 540, bottom: 540, draw: sky },
    { depth: 0.04, depthY: 0.016, w: 1280, h: 540 + TOP, bottom: 540, draw: far },
    { depth: 0.07, depthY: 0.02, w: 1560, h: 330, bottom: 330, drift: 3, draw: clouds },
    { depth: 0.13, depthY: 0.03, w: 1820, h: 560 + TOP, bottom: 560, draw: mid },
    { depth: 0.26, depthY: 0.05, w: 2080, h: 600 + TOP, bottom: 600, draw: near },
  ],
  live(c, cam, t) {
    // 鶴。上の空では、上下さかさまに飛ぶ
    for (const [i, y, s, v] of [[0, 268, 0.8, 21], [1, 236, 0.62, 21], [2, 128, 0.72, -17]] as const) {
      const x = wrap(i * 470 + t * v - cam.x * 0.09 + (i === 1 ? -396 : 0), 1300) - 170;
      const f = Math.sin(t * 2.7 + i * 1.3);
      c.save();
      c.translate(x, y + Math.sin(t * 0.7 + i) * 7 - f * 1.6);
      if (i === 2) c.scale(1, -1);
      crane(c, 0, 0, s, v > 0 ? 1 : -1, 0.34 + f * 0.62);
      c.restore();
    }
  },
  air(c, cam, t) {
    // 金の砂子。半分は降り、半分は昇る
    const cv = stamp('tenchi-kin', 8, 8, (k) => {
      k.fillStyle = '#e9c37a';
      k.fill(poly([[1, 1.6], [6.6, 0.8], [7, 6.4], [1.6, 7]], 0.6));
      k.fillStyle = '#fbe7b6';
      k.fill(poly([[1, 1.6], [6.6, 0.8], [1.6, 7]], 0.6));
    });
    for (let i = 0; i < 22; i++) {
      const d = 0.8 + (i % 4) * 0.12;
      const up = i % 2 ? -1 : 1;
      const x = wrap(i * 91.3 + Math.sin(t * 0.6 + i * 1.9) * 24 + t * 6 - cam.x * d, 1000) - 20;
      const y = wrap(i * 67.9 + up * t * (13 + (i % 5) * 4) - cam.y * d, 580) - 20;
      const f = Math.sin(t * 2.4 + i * 2.7);
      const s = 3 + (i % 3) * 1.1;
      c.globalAlpha = 0.45 + 0.4 * Math.abs(f);
      c.drawImage(cv, x - s, y - s * Math.max(0.2, Math.abs(f)), s * 2, s * 2 * Math.max(0.2, Math.abs(f)));
    }
  },
};
void fade;
void fog;
export type { Pt };
