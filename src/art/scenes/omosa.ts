// 4章 重さ。ムスビさまの巨大な台所。かまどの大釜と湯気、味噌樽、米俵の山、積まれた桝。棚の器も、吊るした杓子も、みんな見上げる大きさ。
import { fade, mix, pattern } from '../ink.ts';
import { curve, dice, kiri, lerp, loopX, poly, puffs, smooth, stamp, suyari, TAU, wrap } from './kit.ts';
import type { Pt } from './kit.ts';
import type { Scene } from './types.ts';

type C2D = CanvasRenderingContext2D;
const SHADOW = 'rgba(90,50,30,0.13)';
/** 奥の物ほど、湯気でかすんだ壁の色に近づける */
const air = (k: number) => (col: string): string => mix(col, '#ecd5ac', k);
type Air = (col: string) => string;

/** 板壁と土壁。窓からの光が斜めに差す */
function wall(c: C2D, w: number, h: number): void {
  c.fillStyle = '#e6cb9e';
  c.fillRect(0, 0, w, h);
  // 土壁の段。塗り重ねた跡を大きな面で
  for (const [y, col] of [[0, '#d9b988'], [70, '#dfc293'], [150, '#e4c99c'], [250, '#ead3a9'], [350, '#eed9b3']] as const) {
    const p = curve([[-40, y], [w * 0.2, y + 9], [w * 0.45, y - 7], [w * 0.72, y + 8], [w + 40, y - 3]]);
    p.lineTo(w + 40, h);
    p.lineTo(-40, h);
    p.closePath();
    c.fillStyle = col;
    c.fill(p);
  }
  // 光の筋
  c.save();
  c.globalAlpha = 0.24;
  c.fillStyle = '#fff3d0';
  for (const [x, q] of [[-30, 96], [120, 60], [230, 120]] as const) c.fill(poly([[x, -10], [x + q, -10], [x + q + 330, h], [x + 330 - q * 0.6, h]]));
  c.restore();
}

function lattice(c: C2D, x: number, y: number, w: number, h: number): void {
  // 連子窓。外はまぶしい朝
  kiri(c, poly([[x - 12, y - 12], [x + w + 12, y - 12], [x + w + 12, y + h + 12], [x - 12, y + h + 12]], 2), { base: '#c39b6b', shade: '#ab8357', light: '#d6b283', k: 6, kl: 3, drop: 7, dropCol: SHADOW });
  c.save();
  c.beginPath();
  c.rect(x, y, w, h);
  c.clip();
  c.fillStyle = '#fdf0cf';
  c.fillRect(x, y, w, h);
  c.fillStyle = '#f3e2b4';
  c.fill(puffs([[x + w * 0.2, y + h, h * 0.3], [x + w * 0.5, y + h * 1.05, h * 0.42], [x + w * 0.86, y + h, h * 0.34]], y + h + 5));
  c.fillStyle = 'rgba(150,100,60,0.18)';
  c.fillRect(x, y, w, 9);
  c.fillRect(x, y, 6, h);
  const n = Math.round(w / 26);
  for (let i = 0; i < n; i++) {
    const a = x + ((i + 0.5) / n) * w - 5;
    c.fillStyle = '#c9a272';
    c.fillRect(a, y, 10, h);
    c.fillStyle = '#b08a5d';
    c.fillRect(a + 6.5, y, 3.5, h);
  }
  c.fillStyle = '#bd9565';
  c.fillRect(x, y + h * 0.5 - 4, w, 8);
  c.restore();
}

// ---- 台所の道具 ----
function bowl(c: C2D, x: number, y: number, s: number, col: string, dark: string, q: Air): void {
  kiri(c, new Path2D(`M${x - 24 * s} ${y - 24 * s} L${x + 24 * s} ${y - 24 * s} C${x + 22 * s} ${y - 8 * s} ${x + 14 * s} ${y - 4 * s} ${x + 9 * s} ${y - 4 * s} L${x + 9 * s} ${y} L${x - 9 * s} ${y} L${x - 9 * s} ${y - 4 * s} C${x - 14 * s} ${y - 4 * s} ${x - 22 * s} ${y - 8 * s} ${x - 24 * s} ${y - 24 * s} Z`), { base: q(col), shade: q(dark), k: 8 * s, drop: 4 * s, dropCol: SHADOW });
}
function jar(c: C2D, x: number, y: number, s: number, kind: number, q: Air): void {
  if (kind === 0) {
    // 徳利
    kiri(c, new Path2D(`M${x - 6 * s} ${y - 56 * s} L${x + 6 * s} ${y - 56 * s} L${x + 5 * s} ${y - 42 * s} C${x + 20 * s} ${y - 32 * s} ${x + 19 * s} ${y - 8 * s} ${x + 13 * s} ${y} L${x - 13 * s} ${y} C${x - 19 * s} ${y - 8 * s} ${x - 20 * s} ${y - 32 * s} ${x - 5 * s} ${y - 42 * s} Z`), { base: q('#d8cbb0'), shade: q('#bfae91'), light: q('#ebe1c9'), k: 9 * s, kl: 3 * s, drop: 4 * s, dropCol: SHADOW });
    c.fillStyle = q('#9fb0ae');
    c.fillRect(x - 17 * s, y - 24 * s, 34 * s, 3 * s);
  } else {
    // 壺と紙の蓋
    kiri(c, new Path2D(`M${x - 17 * s} ${y - 42 * s} L${x + 17 * s} ${y - 42 * s} C${x + 31 * s} ${y - 32 * s} ${x + 28 * s} ${y - 8 * s} ${x + 17 * s} ${y} L${x - 17 * s} ${y} C${x - 28 * s} ${y - 8 * s} ${x - 31 * s} ${y - 32 * s} ${x - 17 * s} ${y - 42 * s} Z`), { base: q('#b98a62'), shade: q('#9f7350'), light: q('#cda279'), k: 12 * s, kl: 4 * s, drop: 5 * s, dropCol: SHADOW });
    kiri(c, poly([[x - 21 * s, y - 34 * s], [x - 18 * s, y - 48 * s], [x + 18 * s, y - 48 * s], [x + 21 * s, y - 34 * s]], 3 * s), { base: q('#f0e2c2'), shade: q('#dcc9a4'), k: 6 * s });
    c.fillStyle = q('#b26a56');
    c.fillRect(x - 19 * s, y - 40 * s, 38 * s, 2.6 * s);
  }
}
/** 味噌樽。竹の箍を巻き、蓋に石をのせる */
function barrel(c: C2D, x: number, y: number, s: number, q: Air, stones: boolean): void {
  c.save();
  c.translate(x, y);
  c.scale(s, s);
  if (stones) {
    for (const [a, b, r] of [[-26, -128, 19], [18, -127, 21], [-4, -146, 16]] as const) kiri(c, puffs([[a, b, r], [a + r * 0.5, b + 2, r * 0.8]], b + r * 0.6), { base: q('#a9a090'), shade: q('#8f8678'), light: q('#c0b7a6'), k: 7, kl: 2.5, drop: 3, dropCol: SHADOW });
    kiri(c, poly([[-56, -120], [56, -120], [56, -111], [-56, -111]], 2), { base: q('#cda673'), shade: q('#b38c5d'), k: 4 });
  }
  const p = new Path2D('M-68 -114 L68 -114 L57 0 L-57 0 Z');
  kiri(c, p, { base: q('#c99b64'), shade: q('#ab7f4e'), light: q('#dbb27d'), k: 26, kl: 5, drop: 8, dropCol: SHADOW });
  c.save();
  c.clip(p);
  c.fillStyle = q('#b0844f');
  for (let i = -5; i <= 5; i++) c.fill(poly([[i * 12.6 - 0.8, -116], [i * 12.6 + 0.8, -116], [i * 10.6 + 0.8, 2], [i * 10.6 - 0.8, 2]]));
  // 箍
  for (const yy of [-98, -58, -14]) {
    c.fillStyle = q('#dcc081');
    c.fillRect(-72, yy, 144, 11);
    c.fillStyle = q('#bf9f62');
    for (let i = -12; i <= 12; i++) c.fill(poly([[i * 6.4, yy + 11], [i * 6.4 + 2.4, yy + 11], [i * 6.4 + 6.4, yy], [i * 6.4 + 4, yy]]));
    c.fillStyle = 'rgba(110,70,40,0.2)';
    c.fillRect(-72, yy + 11, 144, 3);
  }
  c.fillStyle = 'rgba(120,75,45,0.16)';
  c.fill(poly([[26, -116], [80, -116], [80, 4], [22, 4]]));
  c.restore();
  // 屋号の札
  kiri(c, poly([[-17, -84], [17, -84], [17, -24], [-17, -24]], 2), { base: q('#f3e6c8'), shade: q('#ddcca8'), k: 4, drop: 3, dropCol: SHADOW });
  c.strokeStyle = q('#b0705a');
  c.lineWidth = 3;
  c.beginPath();
  c.arc(0, -54, 11, 0, TAU);
  c.stroke();
  c.fillStyle = q('#b0705a');
  c.fill(poly([[0, -61], [6.4, -50], [-6.4, -50]], 2));
  c.restore();
}
/** 桝。角の組み木が見える箱 */
function masu(c: C2D, x: number, y: number, s: number, q: Air): void {
  c.save();
  c.translate(x, y);
  c.scale(s, s);
  kiri(c, poly([[-36, -50], [36, -50], [31, -58], [-31, -58]], 1), { base: q('#a87b4d'), drop: 5, dropCol: SHADOW });
  kiri(c, poly([[-38, -50], [38, -50], [38, 0], [-38, 0]], 2), { base: q('#dfba83'), shade: q('#c59d68'), light: q('#eed1a1'), k: 7, kl: 3 });
  c.fillStyle = q('#cda670');
  for (const a of [-1, 1]) for (let i = 0; i < 3; i++) c.fillRect(a > 0 ? 28 : -38, -46 + i * 16, 10, 8);
  c.fillStyle = q('#c2996a');
  c.globalAlpha = 0.7;
  c.fillRect(-22, -36, 40, 1.4);
  c.fillRect(-24, -14, 46, 1.4);
  c.globalAlpha = 1;
  c.strokeStyle = q('#b0705a');
  c.lineWidth = 2.6;
  c.beginPath();
  c.arc(0, -25, 9.5, 0, TAU);
  c.stroke();
  c.fillStyle = q('#b0705a');
  c.fill(poly([[0, -31], [5.6, -21], [-5.6, -21]], 2));
  c.restore();
}
/** 米俵(口の側) */
function tawara(c: C2D, x: number, y: number, r: number, q: Air, seed: number): void {
  c.save();
  c.translate(x, y);
  const p = new Path2D();
  p.arc(0, 0, r, 0, TAU);
  kiri(c, p, { base: q('#dcc188'), shade: q('#c0a26b'), light: q('#ecd6a4'), k: r * 0.24, kl: r * 0.09, drop: r * 0.16, dropCol: SHADOW });
  c.save();
  c.clip(p);
  c.rotate(seed * 1.3);
  c.fillStyle = q('#c8aa70');
  for (let i = 0; i < 18; i++) {
    c.rotate(TAU / 18);
    c.fill(poly([[r * 0.42, -0.7], [r, -1.5], [r, 1.5], [r * 0.42, 0.7]]));
  }
  c.restore();
  for (const [k, col] of [[0.44, '#c3a467'], [0.38, '#e6cd98'], [0.2, '#c3a467'], [0.13, '#e6cd98']] as const) {
    c.fillStyle = q(col);
    c.beginPath();
    c.arc(0, 0, r * k, 0, TAU);
    c.fill();
  }
  c.strokeStyle = q('#b3925a');
  c.lineWidth = r * 0.07;
  c.beginPath();
  c.arc(0, 0, r * 0.72, 0, TAU);
  c.stroke();
  c.restore();
}
const pyramid = (c: C2D, x: number, y: number, r: number, n: number, q: Air): void => {
  for (let j = 0; j < n; j++) for (let i = 0; i < n - j; i++) tawara(c, x + (i - (n - j - 1) / 2) * r * 2.04, y - r - j * r * 1.75, r, q, i + j * 3);
};

/** かまどと大釜 */
function kamado(c: C2D, x: number, y: number, s: number, q: Air): void {
  c.save();
  c.translate(x, y);
  c.scale(s, s);
  // 釜
  kiri(c, new Path2D('M-66 -122 C-70 -150 -58 -172 -48 -178 L48 -178 C58 -172 70 -150 66 -122 Z'), { base: q('#8f7f78'), shade: q('#76675f'), light: q('#a99a90'), k: 20, kl: 6, drop: 7, dropCol: SHADOW });
  kiri(c, new Path2D('M-88 -130 Q0 -118 88 -130 L88 -122 Q0 -108 -88 -122 Z'), { base: q('#9f8e85'), shade: q('#7c6d65'), k: 3 });
  // 木の蓋
  kiri(c, poly([[-58, -190], [58, -190], [60, -177], [-60, -177]], 3), { base: q('#d4ab74'), shade: q('#b98f5b'), light: q('#e6c594'), k: 5, kl: 3, drop: 5, dropCol: SHADOW });
  for (const a of [-26, 26]) kiri(c, poly([[a - 7, -202], [a + 7, -202], [a + 8, -188], [a - 8, -188]], 2), { base: q('#c69a63'), shade: q('#a97f4d'), k: 4 });
  // かまど
  const p = new Path2D('M-122 0 C-124 -64 -112 -112 -92 -124 L92 -124 C112 -112 124 -64 122 0 Z');
  kiri(c, p, { base: q('#e9d3ab'), shade: q('#cfb489'), light: q('#f6e6c6'), k: 26, kl: 6, drop: 9, dropCol: SHADOW });
  c.save();
  c.clip(p);
  c.fillStyle = q('#c9a071');
  c.fillRect(-130, -22, 260, 26);
  c.fillStyle = q('#b98e60');
  for (let i = -8; i <= 8; i++) c.fillRect(i * 17 + (i % 2) * 3, -22, 2.4, 26);
  c.fillStyle = pattern(c, 'seigaiha', fade(q('#c9a071'), 0.34), 1.5);
  c.fillRect(-130, -124, 260, 100);
  c.restore();
  // 焚き口
  c.fillStyle = q('#c4a273');
  c.fill(new Path2D('M-46 0 L-46 -44 C-46 -84 46 -84 46 -44 L46 0 Z'));
  c.fillStyle = q('#6e4636');
  c.fill(new Path2D('M-38 0 L-38 -42 C-38 -75 38 -75 38 -42 L38 0 Z'));
  c.restore();
}
/** 焚き口の火。揺れる3枚の紙 */
function fire(c: C2D, x: number, y: number, s: number, t: number): void {
  c.save();
  c.translate(x, y);
  c.scale(s, s);
  for (const [k, col] of [[1, '#d98a54'], [0.72, '#ecb067'], [0.42, '#f9dd9c']] as const) {
    c.fillStyle = col;
    c.beginPath();
    c.moveTo(-32 * k, 0);
    for (let i = 0; i < 3; i++) {
      const a = -32 * k + i * 21.3 * k;
      const hh = (34 + 12 * Math.sin(t * 6.1 + i * 2 + k * 5) + (i === 1 ? 14 : 0)) * k;
      c.quadraticCurveTo(a + 2 * k, -hh * 0.7, a + (10.6 + Math.sin(t * 4.7 + i) * 3) * k, -hh);
      c.quadraticCurveTo(a + 17 * k, -hh * 0.55, a + 21.3 * k, i < 2 ? -9 * k : 0);
    }
    c.fill();
  }
  c.restore();
}

/** 吊り棚。登っても、棚の先にまた棚がある */
function shelves(c: C2D, w: number, h: number): void {
  const q = air(0.5);
  const r = dice(8);
  for (const px of [150, 640, 1130]) {
    kiri(c, poly([[px - 15, -20], [px + 15, -20], [px + 15, h + 20], [px - 15, h + 20]]), { base: q('#a97a4e'), shade: q('#8f6440'), light: q('#c1956a'), k: 14, kl: 4, drop: 9, dropCol: SHADOW });
    c.fillStyle = q('#99703f');
    c.fillRect(px - 3, 0, 1.6, h);
  }
  for (const y of [96, 258]) {
    c.fillStyle = SHADOW;
    c.fillRect(0, y + 13, w, 12);
    c.fillStyle = q('#b98b5a');
    c.fillRect(0, y, w, 14);
    c.fillStyle = q('#d3ab7a');
    c.fillRect(0, y, w, 3.4);
    c.fillStyle = q('#96693f');
    c.fillRect(0, y + 10.5, w, 3.5);
  }
  for (let j = 0; j < 2; j++) {
    const y = j ? 258 : 96;
    let x = 196;
    while (x < w + 130) {
      const kind = Math.floor(r() * 5);
      const X = x > w ? x - w : x;
      if ([150, 640, 1130].every((p) => Math.abs(X - p) > 44)) {
        if (kind === 0) for (let i = 0; i < 3; i++) bowl(c, X, y - i * 11, 0.86, ['#b56a55', '#8b5a48', '#b56a55'][i], '#96543f', q);
        else if (kind === 1) jar(c, X, y, 1, 0, q);
        else if (kind === 2) jar(c, X, y, 1, 1, q);
        else if (kind === 3) {
          // 立てた大皿
          const p = new Path2D();
          p.arc(X, y - 31, 31, 0, TAU);
          kiri(c, p, { base: q('#e9e2cf'), shade: q('#cfc6ae'), light: q('#f6f1e2'), k: 7, kl: 3, drop: 5, dropCol: SHADOW });
          c.strokeStyle = q('#8fa6ac');
          c.lineWidth = 2.4;
          for (const g of [25, 12]) {
            c.beginPath();
            c.arc(X, y - 31, g, 0, TAU);
            c.stroke();
          }
        } else masu(c, X, y, 0.74, q);
      }
      x += r.in(66, 104);
    }
  }
}

function backRow(c: C2D, w: number, h: number): void {
  const q = air(0.34);
  const y = 236;
  lattice(c, 150, -190 + 230, 230, 96);
  void h;
  barrel(c, 560, y, 1.06, q, true);
  loopX(c, w, 706, 90, () => barrel(c, 0, y + 6, 0.92, q, false));
  loopX(c, w, 634, 90, () => barrel(c, 0, y + 12, 0.7, q, true));
  loopX(c, w, 60, 160, () => pyramid(c, 0, y + 8, 33, 3, q));
  loopX(c, w, 1000, 160, () => kamado(c, 0, y + 6, 0.78, q));
  loopX(c, w, 1250, 160, () => pyramid(c, 0, y + 8, 30, 4, q));
  loopX(c, w, 1460, 100, () => barrel(c, 0, y + 8, 1, q, true));
  c.fillStyle = '#f0dcb8';
  c.fill(suyari([[w * 0.16, w * 0.3], [w * 0.1, w * 0.4], [-60, w * 0.5], [-60, w + 60]], y - 16, 14));
  c.fill(suyari([[w * 0.7, w * 0.82], [w * 0.6, w * 0.9], [w * 0.5, w + 60]], y - 8, 14));
  c.fillRect(0, y + 34, w, h);
}

const KAMA: [number, number, number][] = [[760, 330, 1.12], [1820, 336, 1]];
function frontRow(c: C2D, w: number, h: number): void {
  const q = air(0.12);
  const y = 336;
  for (const [x, yy, s] of KAMA) kamado(c, x, yy, s, q);
  // 桝の塔
  for (const [x, n, s] of [[318, 4, 0.98], [1180, 5, 0.9], [1262, 2, 0.9], [2120, 3, 1]] as const) for (let i = 0; i < n; i++) masu(c, x + (i % 2 ? 7 : -5), y + 8 - i * 51 * s, s, q);
  loopX(c, w, 1470, 160, () => pyramid(c, 0, y + 10, 42, 3, q));
  loopX(c, w, 60, 100, () => barrel(c, 0, y + 6, 1.3, q, true));
  c.fillStyle = '#f3e2c2';
  c.fill(suyari([[w * 0.1, w * 0.22], [w * 0.04, w * 0.3], [w * 0.09, w * 0.26]], y - 8, 14));
  c.fill(suyari([[w * 0.44, w * 0.56], [w * 0.4, w * 0.64]], y + 4, 14));
  c.fill(suyari([[w * 0.72, w * 0.8], [w * 0.68, w * 0.88]], y - 2, 14));
  c.fillRect(0, y + 22, w, h);
}

/** 梁から吊るした道具。長い紐で、ずっと上から下がっている */
function hung(c: C2D, w: number, h: number): void {
  const q = air(0.2);
  const cord = (x: number, y: number): void => {
    c.fillStyle = q('#b08a5c');
    c.fillRect(x - 1.6, -10, 3.2, y + 10);
  };
  const shamoji = (x: number, y: number, s: number): void => {
    cord(x, y);
    c.save();
    c.translate(x, y);
    c.scale(s, s);
    kiri(c, new Path2D('M-7 -4 Q0 -10 7 -4 L9 66 C12 82 38 92 38 128 C38 160 20 172 0 172 C-20 172 -38 160 -38 128 C-38 92 -12 82 -9 66 Z'), { base: q('#d6ad76'), shade: q('#bb905b'), light: q('#e8c997'), k: 11, kl: 4, drop: 8, dropCol: SHADOW });
    c.fillStyle = q('#c59a65');
    for (const a of [-16, 0, 16]) c.fill(new Path2D(`M${a} 106 Q${a * 1.5} 130 ${a * 1.1} 156 Q${a * 1.5 + 3} 130 ${a} 106 Z`));
    c.fillStyle = q('#a97c4b');
    c.beginPath();
    c.arc(0, 4, 3, 0, TAU);
    c.fill();
    c.restore();
  };
  const otama = (x: number, y: number, s: number): void => {
    cord(x, y);
    c.save();
    c.translate(x, y);
    c.scale(s, s);
    kiri(c, poly([[-4, 0], [4, 0], [6, 112], [-6, 112]], 2), { base: q('#c1996a'), shade: q('#a57d50'), k: 5, drop: 6, dropCol: SHADOW });
    kiri(c, new Path2D('M-30 104 L30 104 C30 138 14 148 0 148 C-14 148 -30 138 -30 104 Z'), { base: q('#a58f7f'), shade: q('#897466'), light: q('#bfab99'), k: 12, kl: 4, drop: 7, dropCol: SHADOW });
    c.fillStyle = q('#86705f');
    c.beginPath();
    c.ellipse(0, 104, 30, 6, 0, 0, TAU);
    c.fill();
    c.restore();
  };
  const zaru = (x: number, y: number, s: number): void => {
    cord(x, y);
    c.save();
    c.translate(x, y + 54 * s);
    c.scale(s, s);
    const p = new Path2D();
    p.arc(0, 0, 54, 0, TAU);
    kiri(c, p, { base: q('#d9bd86'), shade: q('#bb9c66'), light: q('#ead4a4'), k: 12, kl: 4, drop: 8, dropCol: SHADOW });
    c.save();
    c.beginPath();
    c.arc(0, 0, 44, 0, TAU);
    c.clip();
    c.fillStyle = q('#c5a56d');
    c.fillRect(-50, -50, 100, 100);
    c.fillStyle = pattern(c, 'ichimatsu', q('#dcc18b'), 0.75);
    c.fillRect(-50, -50, 100, 100);
    c.restore();
    c.restore();
  };
  shamoji(436, 356, 1);
  otama(548, 330, 0.94);
  zaru(1010, 330, 0.92);
  shamoji(1392, 318, 1.12);
  zaru(1500, 366, 0.78);
  otama(1604, 340, 1);
  void h;
}

const puff = (): HTMLCanvasElement => stamp('steam', 120, 90, (c) => {
  c.fillStyle = 'rgba(255,248,230,0.95)';
  c.fill(puffs([[30, 56, 22], [52, 38, 28], [80, 44, 26], [96, 60, 18], [62, 62, 26]]));
  c.fillStyle = 'rgba(238,214,170,0.55)';
  c.fill(puffs([[84, 58, 18], [98, 64, 14], [66, 70, 18]]));
});
function steam(c: C2D, x: number, y: number, s: number, t: number, col: number): void {
  const cv = puff();
  for (let i = 0; i < 7; i++) {
    const k = wrap(t * 0.12 + i / 7 + col, 1);
    const q = lerp(0.3, 1.15, smooth(k)) * s;
    c.globalAlpha = 0.62 * smooth(Math.min(1, k * 6)) * smooth(Math.min(1, (1 - k) * 1.7));
    c.drawImage(cv, x + Math.sin(k * 5 + i * 2 + t * 0.3) * 22 * k + k * 34 - 60 * q, y - k * 210 * s - 45 * q, 120 * q, 90 * q);
  }
  c.globalAlpha = 1;
}

export const scene: Scene = {
  layers: [
    { depth: 0, w: 960, h: 540, bottom: 540, draw: wall },
    { depth: 0.05, w: 1280, h: 324, bottom: 380, repeatY: true, draw: shelves },
    {
      depth: 0.13, w: 1620, h: 380, bottom: 540, draw: backRow,
      live(c, t, _th, n) {
        fire(c, 1000, 242, 0.76, t + n);
        steam(c, 1000, 84, 0.72, t + n, 0.4);
      },
    },
    {
      depth: 0.27, w: 2240, h: 460, bottom: 540, draw: frontRow,
      live(c, t, _th, n) {
        for (const [x, y, s] of KAMA) {
          fire(c, x, y, s, t + x + n);
          steam(c, x, y - 200 * s, s, t + n, x * 0.37);
        }
      },
    },
    { depth: 0.36, w: 1720, h: 560, bottom: 230, draw: hung },
  ],
  air(c, cam, t) {
    // 光の中を舞う粉
    c.fillStyle = '#fff6dc';
    for (let i = 0; i < 16; i++) {
      const x = wrap(i * 97.3 + t * (5 + (i % 3) * 3) + Math.sin(t * 0.5 + i) * 12 - cam.x * 0.95, 1000) - 20;
      const y = wrap(i * 61.7 - t * (6 + (i % 4) * 2.4) - cam.y * 0.95, 580) - 20;
      c.globalAlpha = 0.35 + 0.3 * Math.sin(t * 0.9 + i * 1.9);
      if (c.globalAlpha < 0.05) continue;
      c.beginPath();
      c.arc(x, y, 1.2 + (i % 3) * 0.7, 0, TAU);
      c.fill();
    }
  },
};
export type { Pt };
