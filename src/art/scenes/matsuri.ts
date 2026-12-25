// 町と祭りの部品。瓦屋根・提灯・屋台・雲形・花火など、いくつかの情景で使い回す切り絵の型紙。
// 毎フレーム呼んでよいのは tori と hanabi だけ。ほかは重いので、焼くとき(SceneLayer.draw や stamp の中)に使う。
import { fade, hash, mix, pattern } from '../ink.ts';
import type { PatternKind } from '../ink.ts';
import { TAU, clamp, dice, lerp, puffs, stamp, swell } from './kit.ts';

export type C2 = CanvasRenderingContext2D;
/** 光の進む向き(左上 → 右下)。主役の絵とそろえる */
const LX = 0.55;
const LY = 0.83;
/** a〜b を 0〜1 になめらかに直す */
export const ramp = (a: number, b: number, v: number): number => {
  const t = clamp((v - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};
export function path(f: (p: Path2D) => void): Path2D {
  const p = new Path2D();
  f(p);
  return p;
}
/** x, y を順に並べた多角形 */
export const shape = (...xy: number[]): Path2D =>
  path((p) => {
    p.moveTo(xy[0], xy[1]);
    for (let i = 2; i < xy.length; i += 2) p.lineTo(xy[i], xy[i + 1]);
    p.closePath();
  });

export interface Card {
  /** 左上の光の縁と太さ */
  hi?: string;
  hk?: number;
  /** 右下の影の面と太さ */
  lo?: string;
  lk?: number;
  /** 後ろの紙に落ちる影と、そのずれ */
  drop?: string;
  dk?: number;
  pat?: readonly [PatternKind, string, number];
}
const PLAIN: Card = {};
/** 紙を1枚置く。kit の kiri と違い、いくつもの形を重ねて1枚にした輪郭でも縁が破れない */
export function card(c: C2, p: Path2D, base: string, o: Card = PLAIN): void {
  if (o.drop) {
    const d = o.dk ?? 4;
    c.save();
    c.translate(LX * d, LY * d);
    c.fillStyle = o.drop;
    c.fill(p);
    c.restore();
  }
  c.fillStyle = o.lo ?? base;
  c.fill(p);
  if (!o.hi && !o.lo && !o.pat) return;
  c.save();
  c.clip(p);
  if (o.lo) {
    const k = o.lk ?? 3;
    c.translate(-LX * k, -LY * k);
    c.clip(p);
  }
  if (o.hi) {
    const k = o.hk ?? 1.4;
    c.fillStyle = o.hi;
    c.fill(p);
    c.translate(LX * k, LY * k);
  }
  c.fillStyle = base;
  c.fill(p);
  if (o.pat) {
    c.clip(p);
    c.fillStyle = pattern(c, o.pat[0], o.pat[1], o.pat[2]);
    c.fill(p);
  }
  c.restore();
}
/** いま描いた絵の上にだけ空気の色をかぶせる。y0 で a0、y1 から下は a1 の濃さ */
export function haze(c: C2, w: number, h: number, y0: number, y1: number, color: string, a0: number, a1: number): void {
  c.save();
  c.globalCompositeOperation = 'source-atop';
  const g = c.createLinearGradient(0, y0, 0, y1);
  g.addColorStop(0, fade(color, a0));
  g.addColorStop(1, fade(color, a1));
  c.fillStyle = g;
  c.fillRect(0, 0, w, h);
  c.restore();
}

/**
 * 源氏雲。rows は上から順の [左端, 右端]。段の端は丸く、段と段の間は丸く切れ込む。
 * h は段の高さ、gap は切れ込みの高さ
 */
export function kumo(p: Path2D, y: number, h: number, gap: number, rows: readonly (readonly [number, number])[], inset = 26): void {
  const R = h / 2;
  const q = gap / 2;
  const Q = Math.PI / 2;
  const n = rows.length;
  const Y = (i: number): number => y + i * (h + gap);
  const cut = (i: number): number => inset * (i % 2 ? 2.1 : 1);
  p.moveTo(rows[0][0], Y(0));
  for (let i = 0; i < n; i++) {
    p.lineTo(rows[i][1], Y(i));
    p.arc(rows[i][1], Y(i) + R, R, -Q, Q);
    if (i < n - 1) p.arc(Math.min(rows[i][1], rows[i + 1][1]) - cut(i), Y(i) + h + q, q, -Q, Q, true);
  }
  for (let i = n - 1; i >= 0; i--) {
    p.lineTo(rows[i][0], Y(i) + h);
    p.arc(rows[i][0], Y(i) + R, R, Q, Q * 3);
    if (i) p.arc(Math.max(rows[i][0], rows[i - 1][0]) + cut(i), Y(i) - q, q, Q, -Q, true);
  }
  p.closePath();
}

/** 遠くを飛ぶ鳥。t は羽ばたきの位相 */
export function tori(c: C2, x: number, y: number, r: number, t: number, col: string): void {
  const f = Math.sin(t) * 0.55 + 0.2;
  c.fillStyle = col;
  c.beginPath();
  c.moveTo(x + r * 0.5, y);
  c.quadraticCurveTo(x - r * 0.1, y - r * 0.6 * f, x - r * 0.9, y - r * 1.5 * f);
  c.quadraticCurveTo(x - r * 0.35, y - r * 0.2 * f, x - r * 0.1, y + r * 0.24);
  c.quadraticCurveTo(x + r * 0.6, y - r * 0.3 * f, x + r * 1.3, y - r * 1.35 * f);
  c.quadraticCurveTo(x + r * 0.7, y - r * 0.5 * f, x + r * 0.5, y);
  c.fill();
}

/** 端がつながる、もくもくの帯 */
export function umi(c: C2, w: number, y: number, amp: number, r0: number, r1: number, seed: number, floor: number, base: string, hi: string): void {
  const r = dice(seed);
  const f = swell(seed, [1, 3, 5]);
  const n = Math.round(w / (r0 * 1.15));
  const cs = Array.from({ length: n }, (_, i): [number, number, number] => [(i * w) / n, y + f(i / n) * amp, r.in(r0, r1)]);
  const all = [...cs.slice(-3).map(([x, yy, q]): [number, number, number] => [x - w, yy, q]), ...cs, ...cs.slice(0, 4).map(([x, yy, q]): [number, number, number] => [x + w, yy, q])];
  card(c, puffs(all, floor), base, { hi, hk: 2, drop: fade('#2a1c44', 0.09), dk: 6 });
}

// ---- 瓦屋根 ----
export interface Roof {
  base: string;
  hi: string;
  lo: string;
  rib: string;
}
/** 平側(軒が正面)の瓦屋根。x,y は軒の左下、w は軒の長さ、h は高さ、cut は棟が内へ入る量、sori は軒の反り */
export function eaves(c: C2, x: number, y: number, w: number, h: number, cut: number, r: Roof, gap = 5, sori = 2.4): void {
  const top = y - h;
  const p = path((k) => {
    k.moveTo(x + cut, top);
    k.lineTo(x + w - cut, top);
    k.quadraticCurveTo(x + w - cut * 0.55, y - h * 0.34, x + w, y - sori);
    k.quadraticCurveTo(x + w * 0.86, y, x + w * 0.5, y);
    k.quadraticCurveTo(x + w * 0.14, y, x, y - sori);
    k.quadraticCurveTo(x + cut * 0.55, y - h * 0.34, x + cut, top);
    k.closePath();
  });
  c.fillStyle = r.base;
  c.fill(p);
  c.save();
  c.clip(p);
  // 左上からの光。棟の側を斜めに切った明るい面
  c.fillStyle = fade(r.hi, 0.22);
  c.fill(shape(x, y - h * 1.2, x + w * 0.74, y - h * 1.2, x + w * 0.46, y + 2, x, y + 2));
  // 瓦の筋。棟から軒へ、端ほど開く
  c.fillStyle = r.rib;
  const n = Math.max(3, Math.round(w / gap));
  for (let i = 1; i < n; i++) {
    const t = i / n;
    const a = x + cut + (w - cut * 2) * t;
    const b = x + w * t;
    c.fill(shape(a - 0.35, top, a + 0.35, top, b + 0.75, y, b - 0.75, y));
  }
  // 軒先の光
  c.strokeStyle = r.hi;
  c.lineWidth = Math.max(1, Math.min(1.6, h * 0.08));
  c.stroke(
    path((k) => {
      k.moveTo(x - 1, y - sori - 0.9);
      k.quadraticCurveTo(x + w * 0.14, y - 0.9, x + w * 0.5, y - 0.9);
      k.quadraticCurveTo(x + w * 0.86, y - 0.9, x + w + 1, y - sori - 0.9);
    }),
  );
  c.restore();
  // 棟と鬼瓦
  const m = Math.max(2.2, h * 0.16);
  c.fillStyle = r.lo;
  c.fillRect(x + cut - 2.4, top - m + 0.8, w - cut * 2 + 4.8, m + 0.6);
  c.fillStyle = r.hi;
  c.fillRect(x + cut - 2.4, top - m, w - cut * 2 + 4.8, m * 0.5);
  c.fillStyle = r.lo;
  for (const s of [-1, 1]) {
    const ex = s < 0 ? x + cut - 2.4 : x + w - cut + 2.4;
    c.beginPath();
    c.moveTo(ex - s * 2.6, top + 1.4);
    c.quadraticCurveTo(ex + s * 2.4, top + 0.6, ex + s * 2.8, top - m * 1.7);
    c.quadraticCurveTo(ex - s * 0.4, top - m * 1.2, ex - s * 2.6, top - m * 0.7);
    c.fill();
  }
}
/** 妻側(三角が正面)の屋根。x は中央、y は軒の高さ、w は軒の幅、h は軒から棟まで。wall は三角の壁の色 */
export function gable(c: C2, x: number, y: number, w: number, h: number, r: Roof, wall: string): void {
  const hw = w / 2;
  const t = Math.max(2.4, h * 0.16);
  // 軒先だけがそっと反る、ほぼまっすぐな流れ
  const slope = (k: Path2D, s: number, o: number, u: number, back: boolean): void => {
    const a = [x + s * (hw - u), y - 1.4 + o];
    const b = [x, y - h + o];
    const m = [x + s * hw * 0.6, y - h * 0.32 + o];
    if (back) k.quadraticCurveTo(m[0], m[1], a[0], a[1]);
    else k.quadraticCurveTo(m[0], m[1], b[0], b[1]);
  };
  c.fillStyle = wall;
  c.fill(
    path((k) => {
      k.moveTo(x - hw + 5, y + 2);
      slope(k, -1, t, 5, false);
      slope(k, 1, t, 5, true);
      k.closePath();
    }),
  );
  const p = path((k) => {
    k.moveTo(x - hw, y - 1.4);
    slope(k, -1, 0, 0, false);
    slope(k, 1, 0, 0, true);
    k.lineTo(x + hw - 1.4, y + t * 0.9);
    slope(k, 1, t * 1.5, 1.4, false);
    slope(k, -1, t * 1.5, 1.4, true);
    k.closePath();
  });
  card(c, p, r.base, { hi: r.hi, hk: 1.3, lo: r.lo, lk: 1 });
  // 棟の小口と、拝みに下がる懸魚
  c.fillStyle = r.lo;
  c.fill(shape(x - t * 0.7, y - h + t * 0.3, x - t * 0.5, y - h - t * 0.9, x + t * 0.5, y - h - t * 0.9, x + t * 0.7, y - h + t * 0.3));
  c.fillStyle = r.hi;
  c.fillRect(x - t * 0.5, y - h - t * 0.9, t, t * 0.35);
  if (h > 18) {
    c.fillStyle = r.base;
    c.beginPath();
    c.moveTo(x, y - h + t * 1.3);
    c.bezierCurveTo(x + t * 1.3, y - h + t * 1.9, x + t * 0.8, y - h + t * 3, x, y - h + t * 3.4);
    c.bezierCurveTo(x - t * 0.8, y - h + t * 3, x - t * 1.3, y - h + t * 1.9, x, y - h + t * 1.3);
    c.fill();
  }
}

// ---- 提灯 ----
export interface Chochin {
  body: string;
  /** 火の通った明るい面 */
  core: string;
  rib: string;
  cap: string;
}
/** 提灯。x,y はつり下げる点、r は胴の半分の幅、k は縦の比 */
export function chochin(c: C2, x: number, y: number, r: number, o: Chochin, k = 1.18): void {
  const h = r * k;
  const cy = y + r * 0.42 + h;
  c.fillStyle = o.cap;
  c.fillRect(x - r * 0.08, y, r * 0.16, r * 0.4);
  c.fillRect(x - r * 0.46, y + r * 0.24, r * 0.92, r * 0.34);
  c.fillRect(x - r * 0.42, cy + h - r * 0.16, r * 0.84, r * 0.34);
  const p = path((q) => {
    q.moveTo(x - r * 0.44, cy - h);
    q.lineTo(x + r * 0.44, cy - h);
    q.bezierCurveTo(x + r * 1.18, cy - h * 0.74, x + r * 1.18, cy + h * 0.74, x + r * 0.44, cy + h);
    q.lineTo(x - r * 0.44, cy + h);
    q.bezierCurveTo(x - r * 1.18, cy + h * 0.74, x - r * 1.18, cy - h * 0.74, x - r * 0.44, cy - h);
  });
  c.fillStyle = o.body;
  c.fill(p);
  c.save();
  c.clip(p);
  c.fillStyle = o.core;
  c.beginPath();
  c.ellipse(x - r * 0.12, cy, r * 0.6, h * 0.84, 0, 0, TAU);
  c.fill();
  // 骨。上ほど上へ、下ほど下へふくらむ
  c.strokeStyle = o.rib;
  c.lineWidth = Math.max(0.35, r * 0.085);
  const n = r > 5 ? 5 : 3;
  c.beginPath();
  for (let i = 1; i <= n; i++) {
    const t = (i / (n + 1)) * 2 - 1;
    c.moveTo(x - r * 1.05, cy + t * h * 0.86);
    c.quadraticCurveTo(x, cy + t * h * 1.16, x + r * 1.05, cy + t * h * 0.86);
  }
  c.stroke();
  c.restore();
}
/** 2点の間に、たるませた綱の上の点。u は 0〜1 */
export const sagAt = (x0: number, y0: number, x1: number, y1: number, sag: number, u: number): [number, number] => {
  const v = 1 - u;
  return [v * v * x0 + 2 * u * v * ((x0 + x1) / 2) + u * u * x1, v * v * y0 + 2 * u * v * ((y0 + y1) / 2 + sag * 2) + u * u * y1];
};
/** たるんだ綱。sag はまん中の下がり */
export function rope(c: C2, x0: number, y0: number, x1: number, y1: number, sag: number, col: string, w: number): void {
  c.strokeStyle = col;
  c.lineWidth = w;
  c.beginPath();
  c.moveTo(x0, y0);
  c.quadraticCurveTo((x0 + x1) / 2, (y0 + y1) / 2 + sag * 2, x1, y1);
  c.stroke();
}

// ---- 花火 ----
/** 切り紙の菊。原点のまわりに、先の丸い花びらを n 枚並べる */
export function kiku(c: C2, n: number, r0: number, r1: number, w: number, col: string, tip: string, turn = 0): void {
  for (let i = 0; i < n; i++) {
    const R = r1 * (i % 2 ? 0.9 : 1);
    c.save();
    c.rotate((i / n) * TAU + turn);
    c.fillStyle = col;
    c.beginPath();
    c.moveTo(r0, 0);
    c.quadraticCurveTo(lerp(r0, R, 0.55), -w * 0.35, R - w * 2.4, -w * 0.62);
    c.quadraticCurveTo(R - w * 1.2, -w * 0.6, R - w * 1.6, 0);
    c.quadraticCurveTo(R - w * 1.2, w * 0.6, R - w * 2.4, w * 0.62);
    c.quadraticCurveTo(lerp(r0, R, 0.55), w * 0.35, r0, 0);
    c.fill();
    c.fillStyle = tip;
    c.beginPath();
    c.ellipse(R, 0, w * 1.05, w * 0.8, 0, 0, TAU);
    c.fill();
    c.restore();
  }
}

const TAMA = [
  ['#e2b67c', '#cf8f70'],
  ['#cf93a2', '#e2c08e'],
  ['#8db4c2', '#d2b78e'],
] as const;
/** 遠い花火。3つの筒が、ずれた間で上がる。毎フレーム呼んでよい。w は散らばる幅、power は濃さ */
export function hanabi(c: C2, time: number, seed: number, w: number, power = 1): void {
  for (let i = 0; i < 3; i++) {
    const P = 7.4 + i * 1.9;
    const u = (time + 3.1 + i * 3.7 + seed * 2.3) / P;
    const k = Math.floor(u);
    const t = (u - k) * P;
    if (t > 4.3) continue;
    const x = ((i + 0.18 + hash(k, i + seed * 11) * 0.64) / 3) * w;
    const y = 78 + hash(k + 3, i + 9) * 74;
    const R = 50 + hash(k * 7 + i, seed + 5) * 36;
    const set = TAMA[Math.floor(hash(k, i + 21) * 3) % 3];
    if (t < 0.95) {
      const s = 1 - (1 - t / 0.95) ** 2;
      const Y = lerp(330, y, s);
      c.globalAlpha = 0.5 * power * (1 - t);
      c.fillStyle = set[0];
      c.beginPath();
      c.moveTo(x - 1.2, Y);
      c.lineTo(x + 1.2, Y);
      c.lineTo(x + Math.sin(Y * 0.08) * 1.6, Y + 26 * (1 - s) + 5);
      c.fill();
      continue;
    }
    const b = t - 0.95;
    const g = 1 - (1 - clamp(b / 0.55, 0, 1)) ** 3 + b * 0.035;
    const a = 0.7 * power * (1 - ramp(1.4, 3.3, b));
    if (a <= 0.01) continue;
    const ring = (n: string, z: number, al: number, fall: number, draw: (s: C2) => void): void => {
      if (al <= 0.01) return;
      const cv = stamp(`hanabi-${n}${set[0]}`, 200, 200, (s) => {
        s.translate(100, 100);
        draw(s);
      });
      const r = R * z;
      c.globalAlpha = al;
      c.drawImage(cv, x - r, y - r + b * b * fall, r * 2, r * 2);
    };
    ring('o', g, a, 1.1, (s) => kiku(s, 32, 46, 95, 3.4, set[0], mix(set[0], '#ffffff', 0.35)));
    ring('m', g * (0.9 + b * 0.02), a * (1 - ramp(1.1, 2.7, b)), 0.9, (s) => kiku(s, 22, 26, 70, 3.2, mix(set[0], set[1], 0.75), mix(set[1], '#ffffff', 0.2), 0.14));
    ring('i', g * 0.96, a * (1 - ramp(0.7, 2.1, b)), 0.7, (s) => kiku(s, 14, 7, 42, 3, set[1], mix(set[1], '#ffffff', 0.35)));
  }
  c.globalAlpha = 1;
}

// ---- 幟 ----
/** 幟。竿の先から縦に長い布 */
export function nobori(c: C2, x: number, y: number, h: number, cloth: string, dark: string, light: string, mark: string): void {
  c.fillStyle = dark;
  c.fillRect(x - 1.6, y - h - 8, 3.2, h + 8);
  c.fillRect(x - 1.6, y - h - 2, 25, 2);
  const p = path((q) => {
    q.moveTo(x + 2, y - h);
    q.lineTo(x + 23, y - h);
    q.bezierCurveTo(x + 27, y - h * 0.7, x + 18, y - h * 0.5, x + 23, y - 34);
    q.lineTo(x + 4, y - 31);
    q.bezierCurveTo(x - 1, y - h * 0.5, x + 7, y - h * 0.7, x + 2, y - h);
    q.closePath();
  });
  card(c, p, cloth, { hi: light, hk: 1.4, lo: mix(cloth, dark, 0.45), lk: 4 });
  c.fillStyle = mark;
  for (let i = 0; i < 3; i++) {
    c.beginPath();
    c.arc(x + 12.6 + (i % 2 ? 1.5 : 0), y - h + 18 + i * 20, 5.4, 0, TAU);
    c.arc(x + 12.6 + (i % 2 ? 1.5 : 0), y - h + 18 + i * 20, 2.4, 0, TAU, true);
    c.fill();
  }
}

// ---- 屋台 ----
export interface Yatai {
  /** 布の色2つ(濃い方・薄い方) */
  a: string;
  b: string;
  /** 中の灯りの色2つ(陰・日なた) */
  lit: string;
  litL: string;
  /** 品物の影絵、柱、いちばん暗い所 */
  goods: string;
  post: string;
  dark: string;
}
export type Shop = 'ame' | 'men' | 'kaza' | 'nabe' | 'kingyo';
/** 金魚。原点が体の中心、右向き。s は体の長さの半分 */
export function kingyo(p: Path2D, x: number, y: number, s: number, dir = 1): void {
  const X = (v: number): number => x + v * s * dir;
  const Y = (v: number): number => y + v * s;
  p.moveTo(X(1), Y(0));
  p.bezierCurveTo(X(0.8), Y(-0.62), X(-0.2), Y(-0.78), X(-0.62), Y(-0.16));
  p.bezierCurveTo(X(-1), Y(-0.9), X(-1.75), Y(-0.95), X(-2), Y(-0.5));
  p.bezierCurveTo(X(-1.7), Y(-0.34), X(-1.55), Y(-0.1), X(-1.6), Y(0.1));
  p.bezierCurveTo(X(-1.85), Y(0.4), X(-1.8), Y(0.8), X(-1.6), Y(1));
  p.bezierCurveTo(X(-1.1), Y(0.95), X(-0.85), Y(0.55), X(-0.6), Y(0.2));
  p.bezierCurveTo(X(-0.15), Y(0.72), X(0.8), Y(0.6), X(1), Y(0));
  p.closePath();
}
/** お面。狐か、ひょっとこ風の丸顔 */
function men(c: C2, x: number, y: number, r: number, round: boolean, o: Yatai): void {
  const face = mix(o.b, o.litL, 0.35);
  const red = mix(o.a, '#b0443c', 0.45);
  const p = path((q) => {
    if (round) q.ellipse(x, y, r * 0.9, r * 1.05, 0, 0, TAU);
    else {
      q.moveTo(x - r * 0.95, y - r * 1.45);
      q.quadraticCurveTo(x - r * 0.42, y - r * 1.2, x - r * 0.3, y - r * 0.78);
      q.lineTo(x + r * 0.3, y - r * 0.78);
      q.quadraticCurveTo(x + r * 0.42, y - r * 1.2, x + r * 0.95, y - r * 1.45);
      q.bezierCurveTo(x + r * 1.15, y - r * 0.2, x + r * 0.8, y + r * 0.5, x, y + r * 1.1);
      q.bezierCurveTo(x - r * 0.8, y + r * 0.5, x - r * 1.15, y - r * 0.2, x - r * 0.95, y - r * 1.45);
    }
    q.closePath();
  });
  card(c, p, face, { lo: mix(face, o.goods, 0.5), lk: 1.6, drop: fade(o.dark, 0.4), dk: 2.4 });
  c.fillStyle = red;
  if (round) {
    c.fillRect(x - r * 0.9, y - r * 0.86, r * 1.8, r * 0.34);
    c.beginPath();
    c.arc(x + r * 0.12, y + r * 0.52, r * 0.2, 0, TAU);
    c.fill();
  } else {
    c.fill(shape(x - r * 0.8, y - r * 1.12, x - r * 0.42, y - r * 0.82, x - r * 0.78, y - r * 0.5));
    c.fill(shape(x + r * 0.8, y - r * 1.12, x + r * 0.42, y - r * 0.82, x + r * 0.78, y - r * 0.5));
  }
  c.fillStyle = o.goods;
  for (const s of [-1, 1]) c.fill(shape(x + s * r * 0.14, y - r * 0.02, x + s * r * 0.6, y - r * 0.32, x + s * r * 0.56, y - r * 0.02));
}
/** 屋台1軒。x は中央、y は足もと、w は幅、h は柱の高さ。flip で店の人の立ち位置を変える */
export function yatai(c: C2, x: number, y: number, w: number, h: number, shop: Shop, o: Yatai, flip = false): void {
  const L = x - w / 2;
  const R = x + w / 2;
  const { a, b, dark } = o;
  const eave = y - h + 26;
  const desk = y - 40;
  // 奥の幕と、上からの灯り
  c.fillStyle = o.lit;
  c.fillRect(L + 6, eave, w - 12, desk - eave);
  c.fillStyle = o.litL;
  c.fill(shape(L + 22, eave, R - 22, eave, R - 40, desk, L + 40, desk));
  // 品物の影絵
  c.fillStyle = o.goods;
  const n = Math.max(2, Math.floor((w - 40) / (shop === 'nabe' ? 26 : 18)));
  c.beginPath();
  for (let i = 0; i < n; i++) {
    const X = L + 20 + ((w - 40) * (i + 0.5)) / n;
    if (shop === 'ame') {
      // りんご飴
      const Y = desk - 13 - (i & 1) * 5;
      c.moveTo(X + 5.2, Y);
      c.arc(X, Y, 5.2, 0, TAU);
      c.rect(X - 0.8, Y, 1.6, desk - Y);
    } else if (shop === 'kaza') {
      // 風車
      const Y = desk - 18 - (i % 3) * 9;
      for (let j = 0; j < 4; j++) {
        const t = (j / 4) * TAU + i;
        c.moveTo(X, Y);
        c.lineTo(X + Math.cos(t) * 8, Y + Math.sin(t) * 8);
        c.lineTo(X + Math.cos(t + 0.8) * 5.6, Y + Math.sin(t + 0.8) * 5.6);
      }
      c.rect(X - 0.6, Y, 1.2, desk - Y);
    } else if (shop === 'nabe') {
      // 鍋
      c.moveTo(X - 9, desk - 9);
      c.lineTo(X + 9, desk - 9);
      c.quadraticCurveTo(X + 8, desk, X + 4, desk);
      c.lineTo(X - 4, desk);
      c.quadraticCurveTo(X - 8, desk, X - 9, desk - 9);
      c.rect(X - 10.4, desk - 11, 20.8, 2.4);
    }
  }
  c.fill();
  if (shop === 'men')
    for (let i = 0; i < n; i++) men(c, L + 20 + ((w - 40) * (i + 0.5)) / n, eave + 23 + (i & 1) * 17, 7.4, i % 3 === 1, o);
  if (shop === 'kingyo') {
    // 金魚の袋をつるす
    c.fillStyle = fade(b, 0.3);
    for (let i = 0; i < n; i++) {
      const X = L + 20 + ((w - 40) * (i + 0.5)) / n;
      const Y = eave + 22 + (i % 2) * 9;
      c.fillRect(X - 0.4, eave, 0.8, Y - eave - 6);
      c.beginPath();
      c.moveTo(X - 2, Y - 8);
      c.quadraticCurveTo(X - 9, Y + 8, X, Y + 8.6);
      c.quadraticCurveTo(X + 9, Y + 8, X + 2, Y - 8);
      c.fill();
    }
    c.fillStyle = mix(a, '#c0563e', 0.5);
    c.fill(path((p) => {
      for (let i = 0; i < n; i++) kingyo(p, L + 20 + ((w - 40) * (i + 0.5)) / n + 0.6, eave + 25 + (i % 2) * 9, 2.9, i % 2 ? 1 : -1);
    }));
  }
  if (shop !== 'men') {
    // 店の人。はちまきと法被の肩
    const X = flip ? L + w * 0.3 : L + w * 0.69;
    c.fillStyle = o.goods;
    c.beginPath();
    c.arc(X, desk - 31, 8.6, 0, TAU);
    c.moveTo(X - 17, desk);
    c.bezierCurveTo(X - 17, desk - 19, X - 9, desk - 22.5, X, desk - 22.5);
    c.bezierCurveTo(X + 9, desk - 22.5, X + 17, desk - 19, X + 17, desk);
    c.fill();
    c.fillStyle = o.lit;
    c.fill(shape(X - 8.9, desk - 36.4, X + 8.9, desk - 37, X + 8.8, desk - 34.4, X - 8.8, desk - 33.8));
  }
  // 台
  card(c, shape(L - 2, desk, R + 2, desk, R + 2, y, L - 2, y), mix(a, dark, 0.35), { hi: mix(b, a, 0.55), hk: 2.2, lo: dark, lk: 3 });
  c.save();
  c.beginPath();
  c.rect(L + 3, desk + 7, w - 8, 26);
  c.clip();
  c.fillStyle = pattern(c, shop === 'men' || shop === 'kingyo' ? 'seigaiha' : 'ichimatsu', fade(b, 0.26), 1.1);
  c.fillRect(L, desk + 7, w, 26);
  c.restore();
  for (const X of [L + 2, R - 8]) {
    c.fillStyle = dark;
    c.fillRect(X, y - h + 10, 6.4, h - 50);
    c.fillStyle = o.post;
    c.fillRect(X, y - h + 10, 2.4, h - 50);
  }
  // 屋根の布。縞が前へ垂れて、裾は波の形
  const top = y - h - 16;
  c.fillStyle = fade(dark, 0.5);
  c.fillRect(L + 6, eave - 2, w - 12, 13);
  const k = Math.max(5, Math.round(w / 19)) | 1; // 奇数にして、両端を濃い布でしめる
  for (let i = 0; i < k; i++) {
    const [t0, t1] = [i / k, (i + 1) / k];
    const [x0, x1] = [lerp(L + 8, R - 8, t0), lerp(L + 8, R - 8, t1)];
    const [u0, u1] = [lerp(L - 12, R + 12, t0), lerp(L - 12, R + 12, t1)];
    const cloth = i % 2 ? b : a;
    c.fillStyle = mix(cloth, dark, 0.04 + t0 * 0.26); // 左上から光が当たり、右へ暗くなる
    c.fill(shape(x0, top, x1 + 0.3, top, u1 + 0.3, eave - 9, u0, eave - 9));
    c.fillStyle = mix(cloth, dark, 0.34 + t0 * 0.2);
    c.beginPath();
    c.moveTo(u0, eave - 9.4);
    c.lineTo(u1, eave - 9.4);
    c.lineTo(u1, eave - 0.4);
    c.quadraticCurveTo((u0 + u1) / 2, eave + 9.6, u0, eave - 0.4);
    c.fill();
  }
  c.fillStyle = mix(b, a, 0.2);
  c.fillRect(L + 7, top - 2.2, w - 14, 2.6);
  c.fillStyle = fade(b, 0.5);
  c.fillRect(L - 12, eave - 10, w + 24, 1.2);
}
