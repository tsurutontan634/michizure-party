// 境内(昼)。うろこ雲の下に、低い山なみと里の茅葺き屋根、杉木立に囲まれた社殿。風にはためく幟。
import { fade, mix } from '../ink.ts';
import { clamp, curve, dice, halo, kiri, lerp, loopX, poly, puffs, ridge, smooth, stamp, sugi, suyari, swell, TAU, wrap } from './kit.ts';
import type { Pt } from './kit.ts';
import type { Scene } from './types.ts';

type C2D = CanvasRenderingContext2D;
// 上(濃い)から地平(明るい)へ
const SKY = ['#8cc7d8', '#a1d2dc', '#b7ddde', '#cde7dc', '#e0ecd8', '#f1edd6'];
const MIST = '#e3eedb';

/** 空。色の違う紙を、地平の側から順に重ねる */
function sky(c: C2D, w: number, h: number): void {
  c.fillStyle = SKY[5];
  c.fillRect(0, 0, w, h);
  const edge = [312, 258, 200, 140, 78];
  for (let i = 0; i < 5; i++) {
    const f = swell(i + 3, [1, 2, 3]);
    const p = new Path2D();
    p.moveTo(-20, -20);
    for (let x = -20; x <= w + 20; x += 6) p.lineTo(x, edge[i] + f(x / 1500) * 17);
    p.lineTo(w + 20, -20);
    p.closePath();
    kiri(c, p, { base: SKY[4 - i], drop: 5, dropCol: 'rgba(90,140,150,0.08)' });
  }
  halo(c, 168, 96, 104, '#fdf7de', 0.2, 3);
  c.fillStyle = '#fdf8e4';
  c.beginPath();
  c.arc(168, 96, 33, 0, TAU);
  c.fill();
}

/** うろこ雲。手前(上)ほど大きい鱗を、筋に沿って並べる */
function uroko(c: C2D, w: number, h: number): void {
  const r = dice(21);
  const a = swell(5, [1, 2, 4]);
  const b = swell(9, [2, 3, 5]);
  const rows = 11;
  for (let j = 0; j < rows; j++) {
    const t = j / (rows - 1); // 0=遠い 1=手前
    const n = Math.round(w / lerp(24, 82, t ** 1.25));
    const s = w / n;
    const y0 = lerp(h - 24, 30, t ** 0.72);
    for (let i = 0; i < n; i++) {
      const x = (i + (j & 1 ? 0.5 : 0)) * s + r.in(-0.1, 0.1) * s;
      const u = x / w;
      const d = a(u + t * 0.16) * 0.7 + b(u * 1 + t * 0.4) * 0.42 + 0.06;
      const k = smooth(d * 2.2);
      const rx = s * 0.47 * (0.42 + 0.58 * k) * r.in(0.88, 1.08);
      const ry = rx * lerp(0.3, 0.5, t) * r.in(0.9, 1.1);
      const y = y0 + a(u) * lerp(6, 26, t) + r.in(-1, 1) * ry * 0.3;
      if (d < 0.02) continue;
      const m = 8;
      const o = r.in(0, 1);
      const pts: Pt[] = Array.from({ length: m }, (_, q) => {
        const g = ((q + o) / m) * TAU;
        const f = r.in(0.9, 1.12);
        return [Math.cos(g) * rx * f, y + Math.sin(g) * ry * f];
      });
      const p = curve(pts, true);
      const white = mix('#e2efe2', '#f7f8ef', t);
      loopX(c, w, x, rx * 1.3, () => kiri(c, p, { base: white, shade: mix('#cfe5df', '#d3e6e6', t), k: lerp(1.6, 5, t) }));
    }
  }
}

/** 木の茂った丸い山。こずえの丸みを輪郭に出す */
function wooded(x: number, y: number, hw: number, hh: number, size: number, seed: number): Path2D {
  const r = dice(seed);
  const cs: [number, number, number][] = [];
  const n = Math.max(6, Math.round((hw * 2) / (size * 1.15)));
  for (let i = 0; i <= n; i++) {
    const u = (i / n) * 2 - 1;
    const v = Math.cos(u * 1.35) ** 1.15;
    cs.push([x + u * hw + r.in(-0.2, 0.2) * size, y - hh * v + size * 0.6, size * r.in(0.72, 1.12)]);
  }
  return puffs(cs, y + 200);
}

function farHills(c: C2D, w: number, h: number): void {
  const rows: [string, string, string, number, number, number[], number][] = [
    ['#bcd9d5', '#afd0cd', '#cae2dc', 52, 25, [2, 3, 5], 1],
    ['#aed0c8', '#a0c6be', '#bfdbd2', 96, 22, [1, 3, 4], 2],
  ];
  for (const [base, shade, light, y, amp, waves, seed] of rows) {
    const f = swell(seed + 40, waves);
    const p = ridge(w, h + 60, (x) => y - f(x / w) * amp - Math.max(0, f(x / w + 0.013)) * amp * 0.45);
    kiri(c, p, { base, shade, light, k: 13, kl: 5, drop: 5, dropCol: 'rgba(70,120,130,0.1)' });
  }
  // 遠い山ほど、すそが霞に溶ける
  c.fillStyle = MIST;
  c.fill(suyari([[-60, w * 0.18], [-60, w * 0.3], [-60, w + 60], [-60, w + 60]], 142, 15));
  c.fill(suyari([[w * 0.56, w * 0.84], [w * 0.5, w + 60], [w * 0.4, w + 60]], 129, 15));
  c.fillRect(0, 176, w, h);
}

/** 茅葺きの家 */
function kaya(c: C2D, x: number, y: number, s: number, dark: boolean): void {
  c.save();
  c.translate(x, y);
  c.scale(s, s);
  kiri(c, poly([[-27, -13], [27, -13], [27, 0], [-27, 0]], 1), { base: '#efe8d2', shade: '#d6cfb8', k: 7 });
  c.fillStyle = '#a9a48f';
  c.fillRect(-15, -10, 9, 10);
  c.fillRect(3, -9, 13, 5);
  const roof = new Path2D('M-15 -40 C-20 -32 -30 -20 -38 -11 Q-38 -7 -34 -7 L34 -7 Q38 -7 38 -11 C30 -20 20 -32 15 -40 Z');
  kiri(c, roof, { base: dark ? '#b9b394' : '#c9bf9b', shade: dark ? '#a39e83' : '#b2a987', light: '#d8d0b0', k: 9, kl: 2.4, drop: 3, dropCol: 'rgba(70,90,80,0.16)' });
  kiri(c, poly([[-19, -44], [19, -44], [17, -37], [-17, -37]], 2), { base: '#98957f', shade: '#86846f', k: 3 });
  c.restore();
}
/** 瓦屋根の家 */
function kawara(c: C2D, x: number, y: number, s: number): void {
  c.save();
  c.translate(x, y);
  c.scale(s, s);
  kiri(c, poly([[-24, -15], [24, -15], [24, 0], [-24, 0]], 1), { base: '#f0ead7', shade: '#d9d3bf', k: 7 });
  c.fillStyle = '#aaa793';
  c.fillRect(-14, -11, 10, 6);
  c.fillRect(6, -10, 8, 10);
  kiri(c, new Path2D('M-24 -29 L24 -29 Q26 -20 35 -13 Q0 -10 -35 -13 Q-26 -20 -24 -29 Z'), { base: '#9fb5b3', shade: '#8ba4a4', light: '#b1c4c0', k: 6, kl: 2, drop: 3, dropCol: 'rgba(70,90,80,0.16)' });
  kiri(c, poly([[-27, -33], [27, -33], [25, -28], [-25, -28]], 1.5), { base: '#839c9d', k: 2 });
  c.restore();
}

function village(c: C2D, w: number, h: number): void {
  const hill = (x: number, y: number, hw: number, hh: number, size: number, seed: number, deep: number): void => {
    loopX(c, w, x, hw + size * 2, () => {
      c.save();
      c.translate(-x, 0);
      kiri(c, wooded(x, y, hw, hh, size, seed), {
        base: mix('#a6cbb7', '#93bfa4', deep), shade: mix('#97bfab', '#83b195', deep), light: mix('#b6d6c2', '#a5cbb1', deep), k: 11, kl: 4, drop: 5, dropCol: 'rgba(60,110,100,0.12)',
      });
      // こずえを三日月で少しだけ
      const r = dice(seed + 90);
      c.fillStyle = mix('#b3d4c0', '#a2c9ae', deep);
      for (let i = 0; i < hw / 11; i++) {
        const u = r.in(-0.8, 0.7);
        const top = y - hh * Math.cos(u * 1.35);
        const X = x + u * hw;
        const Y = top + size * 0.9 + r.in(0, 1) * (y - top) * 0.7;
        const q = size * r.in(0.4, 0.62);
        c.beginPath();
        c.arc(X, Y, q, Math.PI * 1.02, Math.PI * 1.82);
        c.arc(X + q * 0.22, Y + q * 0.34, q * 0.95, Math.PI * 1.78, Math.PI * 1.06, true);
        c.fill();
      }
      c.restore();
    });
  };
  hill(60, 120, 190, 62, 13, 1, 0);
  hill(660, 122, 230, 78, 13, 2, 0.1);
  hill(1080, 124, 210, 52, 12, 3, 0);
  hill(1470, 122, 220, 74, 13, 4, 0.1);
  hill(330, 136, 170, 40, 12, 5, 0.6);
  hill(890, 138, 180, 48, 13, 6, 0.65);
  hill(1290, 136, 170, 36, 12, 7, 0.6);
  // 里の地面
  const g = swell(17, [2, 3]);
  kiri(c, ridge(w, h + 40, (x) => 124 + g(x / w) * 5), { base: '#b8d6b0', light: '#c9e1be', kl: 4, drop: 4, dropCol: 'rgba(60,110,90,0.12)' });
  // 棚田。扇の重なりのように
  for (const [x, y, n] of [[470, 166, 4], [1240, 164, 3], [1010, 168, 3]] as const)
    for (let i = 0; i < n; i++) {
      c.fillStyle = i % 2 ? '#c3dfb9' : '#d6e8c6';
      c.beginPath();
      c.ellipse(x + i * 9, y + i * 5, 74 - i * 15, 17 - i * 3.4, 0, Math.PI, TAU);
      c.fill();
    }
  const homes: [number, number, number, number][] = [
    [268, 142, 0.82, 0], [322, 136, 0.7, 2], [372, 150, 1, 1], [446, 140, 0.76, 2], [548, 152, 0.92, 0],
    [905, 144, 0.84, 1], [958, 138, 0.68, 2], [1120, 150, 0.96, 0], [1172, 140, 0.72, 2], [1330, 148, 0.9, 1], [1392, 142, 0.74, 0], [1600, 146, 0.86, 2], [90, 148, 0.8, 1],
  ];
  homes.sort((p, q) => p[1] - q[1]);
  for (const [x, y, s, k] of homes) loopX(c, w, x, 60, () => (k === 2 ? kawara(c, 0, y, s) : kaya(c, 0, y, s, k === 1)));
  // 家のまわりの丸い木
  const r = dice(33);
  for (let i = 0; i < 26; i++) {
    const x = homes[i % homes.length][0] + r.in(-58, 58);
    const y = r.in(142, 158);
    const q = r.in(6, 11);
    loopX(c, w, x, 30, () => kiri(c, puffs([[-q * 0.8, y - q * 0.7, q * 0.72], [0, y - q * 1.2, q], [q * 0.85, y - q * 0.65, q * 0.7]], y), { base: '#9cc6a3', shade: '#8ab795', light: '#aed3b2', k: 3, kl: 1.6 }));
  }
  c.fillStyle = MIST;
  c.fill(suyari([[w * 0.03, w * 0.11], [w * -0.1, w * 0.2], [-60, w * 0.52], [-60, w + 60], [-60, w + 60]], 150, 13));
  c.fill(suyari([[w * 0.72, w * 0.8], [w * 0.62, w * 0.93], [w * 0.5, w + 60]], 163, 13));
  c.fillRect(0, 205, w, h);
}

/** 社殿。銅葺きの大屋根に、千木と鰹木 */
function shaden(c: C2D, x: number, y: number, s: number): void {
  c.save();
  c.translate(x, y);
  c.scale(s, s);
  const verm = '#dba58c';
  const vermD = '#c68f7a';
  kiri(c, poly([[-104, -12], [104, -12], [110, 4], [-110, 4]], 1), { base: '#d5dccb', shade: '#bfc9b9', k: 6 });
  kiri(c, poly([[-84, -66], [84, -66], [84, -12], [-84, -12]], 0), { base: '#f2ead5', shade: '#ddd5c0', k: 12 });
  // 格子戸と、まん中の幕
  c.fillStyle = '#cfc9b2';
  for (const a of [-1, 1]) for (let i = 0; i < 2; i++) c.fillRect(a * (31 + i * 30) - 11, -46, 22, 32);
  c.fillStyle = '#e6dfca';
  for (const a of [-1, 1]) for (let i = 0; i < 2; i++) for (let k = 0; k < 3; k++) c.fillRect(a * (31 + i * 30) - 9.5 + k * 6.8, -44, 4.8, 28);
  c.fillStyle = '#a7a994';
  c.fillRect(-14, -50, 28, 38);
  for (const px of [-84, -50, -17, 17, 50, 84]) {
    c.fillStyle = verm;
    c.fillRect(px - 3.4, -66, 6.8, 55);
    c.fillStyle = vermD;
    c.fillRect(px + 1, -66, 2.4, 55);
  }
  c.fillStyle = verm;
  c.fillRect(-88, -20, 176, 4);
  // 垂れ幕
  const maku = new Path2D('M-84 -66 L84 -66 L84 -54 Q70 -44 56 -54 Q42 -44 28 -54 Q14 -44 0 -54 Q-14 -44 -28 -54 Q-42 -44 -56 -54 Q-70 -44 -84 -54 Z');
  kiri(c, maku, { base: '#b9b2cf', shade: '#a49dbd', k: 3 });
  // 軒の影
  c.fillStyle = 'rgba(80,100,100,0.32)';
  c.beginPath();
  c.moveTo(-100, -70);
  c.lineTo(100, -70);
  c.lineTo(88, -58);
  c.lineTo(-84, -58);
  c.fill();
  const roof = new Path2D('M-72 -158 L72 -158 C80 -122 100 -92 140 -76 Q142 -70 138 -68 Q0 -52 -138 -68 Q-142 -70 -140 -76 C-100 -92 -80 -122 -72 -158 Z');
  kiri(c, roof, { base: '#9dbcb4', shade: '#84a8a1', light: '#b4cdc4', k: 14, kl: 3, drop: 6, dropCol: 'rgba(50,90,90,0.16)' });
  c.save();
  c.clip(roof);
  // 葺き目
  c.strokeStyle = 'rgba(110,150,144,0.5)';
  c.lineWidth = 1.2;
  for (let i = -9; i <= 9; i++) {
    c.beginPath();
    c.moveTo(i * 7.6, -158);
    c.bezierCurveTo(i * 8.6, -122, i * 10.6, -92, i * 14.8, -58);
    c.stroke();
  }
  // 軒先の厚み
  c.strokeStyle = '#7f9f99';
  c.lineWidth = 7;
  c.beginPath();
  c.moveTo(-142, -70);
  c.quadraticCurveTo(0, -53, 142, -70);
  c.stroke();
  c.restore();
  // 唐破風
  const kara = new Path2D('M-52 -62 C-40 -64 -34 -72 -26 -84 Q-14 -99 0 -99 Q14 -99 26 -84 C34 -72 40 -64 52 -62 L46 -54 C32 -56 24 -64 17 -74 Q8 -84 0 -84 Q-8 -84 -17 -74 C-24 -64 -32 -56 -46 -54 Z');
  c.fillStyle = '#d9d0b8';
  c.fill(new Path2D('M-40 -56 Q-24 -62 -16 -75 Q-8 -85 0 -85 Q8 -85 16 -75 Q24 -62 40 -56 Z'));
  kiri(c, kara, { base: '#8fb1aa', shade: '#7b9f98', light: '#aac6bd', k: 4, kl: 2, drop: 4, dropCol: 'rgba(50,90,90,0.18)' });
  c.fillStyle = '#ecd9a2';
  c.beginPath();
  c.arc(0, -72, 5, 0, TAU);
  c.fill();
  // 千木
  for (const a of [-1, 1]) {
    kiri(c, poly([[a * 58, -158], [a * 65, -158], [a * 90, -200], [a * 82, -200]], 1), { base: '#a9bfb4', shade: '#90aaa0', k: 2.4 });
    kiri(c, poly([[a * 78, -158], [a * 71, -158], [a * 54, -190], [a * 61, -192]], 1), { base: '#9ab3a9', shade: '#86a198', k: 2.4 });
  }
  kiri(c, poly([[-80, -168], [80, -168], [76, -155], [-76, -155]], 2), { base: '#86a69f', shade: '#75968f', light: '#a3beb5', k: 4, kl: 2 });
  for (let i = -2; i <= 2; i++) kiri(c, poly([[i * 24 - 8, -176], [i * 24 + 8, -176], [i * 24 + 8, -167], [i * 24 - 8, -167]], 4), { base: '#d9cda4', shade: '#c1b58d', k: 3 });
  c.restore();
}

/** 杉の木立 */
function grove(c: C2D, w: number, list: readonly (readonly [number, number, number])[], y: number, deep: number): void {
  for (const [x, hh, seed] of list)
    loopX(c, w, x, hh * 0.24, () => {
      const half = hh * (0.13 + (seed % 5) * 0.008);
      const p = sugi(0, y, hh, half, seed);
      kiri(c, p, { base: mix('#9ac4ae', '#82b096', deep), shade: mix('#8ab7a0', '#70a187', deep), light: mix('#abd0bb', '#95c0a7', deep), k: half * 0.62, kl: 2.6, drop: 5, dropCol: 'rgba(50,100,90,0.13)' });
    });
}

function shrine(c: C2D, w: number, h: number): void {
  const y = 268;
  grove(c, w, [[12, 196, 3], [84, 226, 5], [186, 172, 8], [574, 190, 9], [640, 236, 12], [708, 214, 14], [826, 226, 17], [900, 250, 19], [972, 198, 21], [1290, 190, 23], [1356, 230, 25], [1500, 210, 31], [1790, 216, 33], [1850, 246, 35], [2010, 224, 39]], y - 4, 0);
  grove(c, w, [[46, 252, 41], [140, 218, 42], [540, 150, 47], [1012, 176, 44], [1326, 170, 46], [1450, 244, 48], [1546, 160, 49], [1744, 172, 51], [2062, 254, 53]], y + 4, 0.75);
  shaden(c, 768, y, 1);
  // 神楽殿の小さな屋根
  c.save();
  c.translate(1930, y);
  kiri(c, poly([[-56, -40], [56, -40], [56, 0], [-56, 0]], 0), { base: '#efe7d2', shade: '#dad2bd', k: 10 });
  c.fillStyle = '#b9b9a4';
  c.fillRect(-40, -34, 80, 26);
  for (const px of [-52, -20, 20, 52]) {
    c.fillStyle = '#dba58c';
    c.fillRect(px - 3, -42, 6, 42);
  }
  kiri(c, new Path2D('M0 -98 C10 -72 44 -52 82 -44 Q0 -32 -82 -44 C-44 -52 -10 -72 0 -98 Z'), { base: '#9dbcb4', shade: '#84a8a1', light: '#b4cdc4', k: 12, kl: 3, drop: 5, dropCol: 'rgba(50,90,90,0.16)' });
  c.fillStyle = '#e6d6a4';
  c.beginPath();
  c.arc(0, -101, 5.4, 0, TAU);
  c.fill();
  c.restore();
  // 足もとの植え込み
  const r = dice(71);
  for (let i = 0; i < 46; i++) {
    const x = (i / 46) * w + r.in(-14, 14);
    const q = r.in(13, 24);
    loopX(c, w, x, 60, () => kiri(c, puffs([[-q, y + 10 - q * 0.3, q * 0.8], [0, y + 10 - q * 0.75, q], [q * 1.05, y + 10 - q * 0.25, q * 0.75]], y + 60), { base: '#a3cba6', shade: '#90bd97', light: '#b6d9b6', k: 6, kl: 3, drop: 3, dropCol: 'rgba(50,100,80,0.12)' }));
  }
  c.fillStyle = MIST;
  c.fill(suyari([[w * 0.12, w * 0.2], [w * 0.09, w * 0.27], [-60, w + 60], [-60, w + 60]], y - 2, 14));
  c.fill(suyari([[w * 0.49, w * 0.56], [w * 0.46, w * 0.62], [w * 0.4, w + 60]], y - 2, 14));
  c.fill(suyari([[w * 0.76, w * 0.81], [w * 0.7, w * 0.85]], y + 2, 14));
  c.fillRect(0, y + 38, w, h);
}

const POLES: [number, number, number][] = [[84, 176, 0], [142, 188, 1], [520, 168, 2], [946, 184, 1], [1002, 172, 0], [1216, 180, 2]];
function front(c: C2D, w: number, h: number): void {
  const y = 226;
  for (const [x, hh] of POLES) {
    c.fillStyle = '#c0b78f';
    c.fillRect(x - 1.8, y - hh, 3.6, hh + 20);
    c.fillStyle = '#a9a27d';
    c.fillRect(x + 0.4, y - hh, 1.4, hh + 20);
    c.fillStyle = '#c0b78f';
    c.fillRect(x - 3, y - hh + 8, 34, 2.6);
    c.fillStyle = '#e6d6a4';
    c.beginPath();
    c.arc(x, y - hh - 2, 4, 0, TAU);
    c.fill();
  }
  // 低い生け垣
  const r = dice(5);
  const cs: [number, number, number][] = [];
  for (let i = -2; i < 64; i++) {
    const q = 15 + r.in(-3, 5);
    cs.push([(i / 62) * w, y + 4 - r.in(0, 5), q]);
  }
  for (let i = 0; i < 2; i++) cs[i][2] = cs[i + 62][2];
  kiri(c, puffs([...cs, ...cs.slice(2, 5).map(([x, yy, q]) => [x + w, yy, q] as [number, number, number])], h + 80), { base: '#9fc79f', shade: '#8db990', light: '#b3d6b0', k: 7, kl: 3.5, drop: 4, dropCol: 'rgba(60,110,80,0.14)' });
  // 手前の芝。穴の底に見えても地面と間違えないよう、明るく霞ませる
  const f = swell(29, [1, 2]);
  kiri(c, ridge(w, h + 60, (x) => y + 24 + f(x / w) * 4), { base: '#c6e0bd', light: '#d6e9ca', kl: 4, drop: 3, dropCol: 'rgba(60,110,80,0.12)' });
  kiri(c, ridge(w, h + 60, (x) => y + 58 + f(x / w + 0.3) * 7), { base: '#d5e8ca', light: '#e2efd6', kl: 4 });
  c.fillStyle = '#e1eed6';
  c.fillRect(0, y + 100, w, h);
}

const CLOTH: [string, string, string][] = [['#f4ecd6', '#e0d8c2', '#e0a48c'], ['#e6b7a0', '#d3a28d', '#f7eedb'], ['#b3cbd6', '#9dbac8', '#f4efdf']];
/** 幟の布。風で横に波打つ */
function nobori(c: C2D, x: number, y: number, kind: number, t: number): void {
  const [base, shade, mark] = CLOTH[kind];
  const W = 27;
  const H = 122;
  const N = 9;
  const off = (v: number, u: number): number => {
    const g = v * v * 0.4 + u * 0.35;
    return (Math.sin(t * 2.3 - v * 4.6 - u * 1.2) * 5 + Math.sin(t * 3.7 - v * 7) * 1.6) * g;
  };
  const strip = (u0: number, u1: number, v0: number, v1: number, col: string): void => {
    c.fillStyle = col;
    c.beginPath();
    for (let i = 0; i <= N; i++) {
      const v = lerp(v0, v1, i / N);
      c.lineTo(x + W * u0 + off(v, u0), y + H * v);
    }
    for (let i = N; i >= 0; i--) {
      const v = lerp(v0, v1, i / N);
      c.lineTo(x + W * u1 + off(v, u1), y + H * v + off(v, u1) * 0.12);
    }
    c.fill();
  };
  strip(0, 1, 0, 1, base);
  strip(0.72, 1, 0, 1, shade);
  strip(0, 1, 0.86, 0.91, mark);
  strip(0, 1, 0.94, 0.965, mark);
  c.fillStyle = mark;
  for (let i = 0; i < 3; i++) {
    const v = 0.2 + i * 0.2;
    c.beginPath();
    c.arc(x + W * 0.47 + off(v, 0.5), y + H * v, i === 1 ? 7.4 : 5, 0, TAU);
    c.fill();
  }
}

export const scene: Scene = {
  layers: [
    { depth: 0, w: 960, h: 540, bottom: 540, draw: sky },
    { depth: 0.02, w: 1600, h: 300, bottom: 296, drift: 1.6, draw: uroko },
    { depth: 0.05, w: 1440, h: 300, bottom: 540, draw: farHills },
    {
      depth: 0.1, w: 1700, h: 300, bottom: 540, draw: village,
      live(c, t, _th, n) {
        // かまどの煙
        c.fillStyle = 'rgba(250,250,238,0.5)';
        for (const [x, y, s] of [[372, 108, 1], [1120, 110, 0.9]] as const)
          for (let i = 0; i < 6; i++) {
            const k = wrap(t * 0.09 + i / 6 + n * 0.13, 1);
            c.beginPath();
            c.arc(x + Math.sin(k * 5 + t * 0.4 + i) * 5 * k + k * 26, y - k * 62 * s, (2 + k * 8) * s * smooth(Math.min(1, (1 - k) * 2.4)), 0, TAU);
            c.fill();
          }
      },
    },
    { depth: 0.2, w: 2100, h: 400, bottom: 540, draw: shrine },
    {
      depth: 0.38, w: 1300, h: 360, bottom: 540, draw: front,
      live(c, t, _th, n) {
        for (const [x, hh, k] of POLES) nobori(c, x + 2, 226 - hh + 11, k, t + x * 0.013 + n * 1.7);
      },
    },
  ],
  live(c, _cam, t) {
    // とんびが2羽、ゆっくり輪を描く
    c.strokeStyle = 'rgba(92,128,132,0.6)';
    c.lineCap = 'round';
    for (let i = 0; i < 2; i++) {
      const a = t * (0.16 + i * 0.05) + i * 2.4;
      const x = 470 + i * 150 + Math.cos(a) * 90;
      const y = 120 + i * 46 + Math.sin(a) * 26;
      const s = 7 - i * 1.8;
      const f = Math.sin(t * 3 + i) > 0.72 ? Math.sin(t * 14) * 2.4 : 0;
      c.lineWidth = 2.2 - i * 0.5;
      c.beginPath();
      c.moveTo(x - s * 1.6, y - s * 0.32 - f);
      c.quadraticCurveTo(x - s * 0.7, y - s * 0.62, x, y);
      c.quadraticCurveTo(x + s * 0.7, y - s * 0.62, x + s * 1.6, y - s * 0.32 - f);
      c.stroke();
    }
  },
  air(c, cam, t) {
    // 風に乗る葉
    for (let i = 0; i < 9; i++) {
      const sp = 14 + (i % 4) * 7;
      const x = wrap(i * 127.3 + t * sp - cam.x * (0.9 + (i % 3) * 0.12), 1080) - 60;
      const y = wrap(i * 83.7 + t * (9 + (i % 3) * 4) + Math.sin(t * 0.8 + i) * 18 - cam.y * 1.05, 620) - 40;
      const cv = stamp(`leaf${i % 3}`, 14, 8, (k) => {
        const p = new Path2D('M1 4 Q6 -1 13 4 Q6 9 1 4 Z');
        kiri(k, p, { base: ['#a9cf8d', '#dfe7b0', '#8fbf90'][i % 3], shade: ['#8fbb77', '#c9d396', '#79ac7d'][i % 3], k: 2 });
      });
      c.save();
      c.translate(x, y);
      c.rotate(Math.sin(t * 1.4 + i * 2) * 0.9 + i);
      c.scale(1, clamp(Math.abs(Math.sin(t * 1.9 + i)), 0.25, 1));
      c.globalAlpha = 0.75;
      c.drawImage(cv, -7, -4, 14, 8);
      c.restore();
    }
  },
};
void fade;
