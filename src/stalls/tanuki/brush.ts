// 狸はだれだ: 墨の線とうちわの絵。線は、入りが太く、払いが細い筆の形に直して塗る
import { bake, fade, hash, pattern, whenLost } from '../../art/ink.ts';
import { PAL } from '../kit.ts';
import { PAPER } from './words.ts';

export type C2D = CanvasRenderingContext2D;
type Line = readonly number[];
export const SUMI = '#211a26';

/** 1本の線を、筆の形の輪郭にして path へ足す。n は何点目まで描くか(途中まで見せるとき) */
function brush(path: Path2D, p: Line, n: number, done: boolean): void {
  const e = Math.min(n, p.length / 2);
  if (e < 1) return;
  const X = (i: number): number => p[Math.max(0, Math.min(e - 1, i)) * 2];
  const Y = (i: number): number => p[Math.max(0, Math.min(e - 1, i)) * 2 + 1];
  let total = 0;
  for (let i = 1; i < e; i++) total += Math.hypot(X(i) - X(i - 1), Y(i) - Y(i - 1));
  const seed = hash(p[0], p[1]) * 6;
  if (total < 9) {
    path.moveTo(X(0) + 7.6, Y(0));
    path.ellipse(X(0), Y(0), 7.6, 6.8, seed, 0, 7);
    return;
  }
  // 入りはぐっと太く、途中はゆるく波うち、終わりは細く払う
  const wide = (d: number): number => {
    const a = Math.min(1, d / 12);
    const z = done ? Math.min(1, (total - d) / Math.min(46, total * 0.4)) : 1;
    return (5.5 + 1.9 * Math.max(0, 1 - Math.abs(d - 9) / 16) + 0.9 * Math.sin(d / 37 + seed)) * (0.62 + 0.38 * a) * (0.46 + 0.54 * Math.sqrt(Math.max(0, z)));
  };
  let x0 = X(0);
  let y0 = Y(0);
  let d = 0;
  let w0 = wide(0);
  path.moveTo(x0 + w0, y0);
  path.arc(x0, y0, w0, 0, 7);
  for (let i = 0; i < e - 1; i++) {
    const L = Math.hypot(X(i + 1) - X(i), Y(i + 1) - Y(i));
    const k = Math.max(1, Math.min(7, Math.ceil(L / 8)));
    for (let j = 1; j <= k; j++) {
      const t = j / k;
      const g = (a: number, b: number, c: number, q: number): number => 0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - q) * t * t + (3 * b - a - 3 * c + q) * t * t * t);
      const x = g(X(i - 1), X(i), X(i + 1), X(i + 2));
      const y = g(Y(i - 1), Y(i), Y(i + 1), Y(i + 2));
      const l = Math.hypot(x - x0, y - y0);
      if (l < 0.01) continue;
      d += l;
      const w = wide(Math.min(d, total));
      const nx = -(y - y0) / l;
      const ny = (x - x0) / l;
      // 四角と丸の向きをそろえる(重なっても穴があかない)
      path.moveTo(x0 - nx * w0, y0 - ny * w0);
      path.lineTo(x - nx * w, y - ny * w);
      path.lineTo(x + nx * w, y + ny * w);
      path.lineTo(x0 + nx * w0, y0 + ny * w0);
      path.closePath();
      path.moveTo(x + w, y);
      path.arc(x, y, w, 0, 7);
      x0 = x;
      y0 = y;
      w0 = w;
    }
  }
}
/** 描き終えた線は二度と変わらないので、形を覚えておく */
const known = new WeakMap<Line, Path2D>();
function pathOf(p: Line): Path2D {
  let q = known.get(p);
  if (!q) known.set(p, (q = new Path2D())), brush(q, p, 1e9, true);
  return q;
}
/** 絵を描く。座標は、描いたときの盤面のまま。k=0〜1 で途中まで。open なら、最後の線に cur を足して、筆が付いたままの形にする */
export function drawInk(c: C2D, ink: readonly Line[], o: { k?: number; cur?: Line; open?: boolean; tip?: [number, number] } = {}): void {
  c.fillStyle = SUMI;
  if (o.k !== undefined && o.k < 1) {
    let left = ink.reduce((s, p) => s + p.length / 2 + 4, 0) * o.k;
    for (const p of ink) {
      if (left <= 0) return;
      if (left >= p.length / 2) c.fill(pathOf(p));
      else {
        const q = new Path2D();
        brush(q, p, Math.ceil(left), false);
        c.fill(q);
      }
      left -= p.length / 2 + 4;
    }
    return;
  }
  const last = o.open ? ink.length - 1 : ink.length;
  for (let i = 0; i < last; i++) c.fill(pathOf(ink[i]));
  const now = [...(o.open ? ink[last] : []), ...(o.cur ?? []), ...(o.tip ?? [])];
  if (now.length) {
    const q = new Path2D();
    brush(q, now, 1e9, false);
    c.fill(q);
  }
}

// ───────── うちわ ─────────
const { x: PX, y: PY, w: PW, h: PH, r: PR } = PAPER;
/** 紙の形。(0,0) が中心 */
export function fanShape(c: C2D | Path2D, g = 0): void {
  c.roundRect(-PW - g, -PH - g, (PW + g) * 2, (PH + g) * 2, PR + g);
}
const baked = new Map<string, HTMLCanvasElement>();
whenLost(() => baked.clear());
export function keep(key: string, w: number, h: number, px: number, d: (c: C2D) => void): HTMLCanvasElement {
  let cv = baked.get(key);
  if (!cv) {
    if (baked.size > 40) baked.clear();
    baked.set(key, (cv = bake(w, h, px, d)));
  }
  return cv;
}
const HW = 270;
const HT = 236;
const HB = 330;
/** うちわ1枚(柄つき)。(0,0) が紙の中心。front=白い面、back=狸の葉っぱの裏面 */
function fanArt(c: C2D, back: boolean): void {
  // 柄
  c.fillStyle = fade(PAL.nightX, 0.35);
  c.beginPath();
  c.roundRect(-11, PH - 14, 38, 116, 14);
  c.fill();
  c.fillStyle = PAL.woodD;
  c.beginPath();
  c.roundRect(-18, PH - 20, 36, 116, 14);
  c.fill();
  c.fillStyle = PAL.woodL;
  c.beginPath();
  c.roundRect(-18, PH - 20, 27, 113, 12);
  c.fill();
  c.fillStyle = PAL.strawL;
  c.fillRect(-10, PH, 5, 80);
  // 影と縁
  c.fillStyle = fade(PAL.nightX, 0.38);
  c.beginPath();
  c.save();
  c.translate(7, 10);
  fanShape(c, 5);
  c.restore();
  c.fill();
  c.fillStyle = back ? '#7d2331' : PAL.paperD;
  c.beginPath();
  fanShape(c, 6);
  c.fill();
  c.save();
  c.beginPath();
  fanShape(c);
  c.fillStyle = back ? '#b4313f' : '#fffaf0';
  c.fill();
  c.clip();
  // 骨。扇のように、下の真ん中から
  c.strokeStyle = back ? fade('#5f1626', 0.35) : fade(PAL.paperX, 0.16);
  c.lineWidth = back ? 4 : 2.5;
  c.beginPath();
  for (let i = -8; i <= 8; i++) {
    c.moveTo(i * 2.4, PH + 6);
    c.lineTo(Math.sin(i * 0.19) * 620, PH - Math.cos(i * 0.19) * 620);
  }
  c.stroke();
  if (back) {
    c.fillStyle = pattern(c, 'asanoha', fade('#ff9b8a', 0.17), 3.4);
    c.fillRect(-PW, -PH, PW * 2, PH * 2);
    c.fillStyle = PAL.paper;
    c.beginPath();
    c.arc(0, -8, 118, 0, 7);
    c.fill();
    leaf(c, 0, 0, 92, 0.12);
  } else {
    // 和紙の繊維
    c.strokeStyle = fade(PAL.paperX, 0.2);
    c.lineWidth = 1.4;
    c.beginPath();
    for (let i = 0; i < 46; i++) {
      const x = (hash(i, 1) * 2 - 1) * PW;
      const y = (hash(i, 2) * 2 - 1) * PH;
      const a = hash(i, 3) * 6.28;
      c.moveTo(x, y);
      c.quadraticCurveTo(x + Math.cos(a) * 9, y + Math.sin(a) * 9, x + Math.cos(a + 0.8) * 17, y + Math.sin(a + 0.8) * 17);
    }
    c.stroke();
  }
  c.restore();
  // 根もとの半月の紙
  c.fillStyle = back ? PAL.gold : '#c9384a';
  c.beginPath();
  c.moveTo(-58, PH + 5);
  c.quadraticCurveTo(-42, PH - 25, 0, PH - 28);
  c.quadraticCurveTo(42, PH - 25, 58, PH + 5);
  c.closePath();
  c.fill();
}
/** 狸の葉っぱ。(x,y) が中心、r が長さの半分 */
export function leaf(c: C2D, x: number, y: number, r: number, rot = 0, edge = ''): void {
  c.save();
  c.translate(x, y);
  c.rotate(rot);
  c.scale(r / 100, r / 100);
  c.beginPath();
  c.moveTo(0, -100);
  c.bezierCurveTo(70, -72, 86, 10, 8, 74);
  c.lineTo(4, 100);
  c.lineTo(-8, 98);
  c.lineTo(-7, 74);
  c.bezierCurveTo(-86, 14, -72, -70, 0, -100);
  c.closePath();
  if (edge) {
    c.strokeStyle = edge;
    c.lineWidth = 26;
    c.lineJoin = 'round';
    c.stroke();
  }
  c.fillStyle = PAL.leaf;
  c.fill();
  c.save();
  c.clip();
  c.fillStyle = PAL.leafL;
  c.beginPath();
  c.moveTo(0, -100);
  c.bezierCurveTo(-90, -70, -100, 20, 0, 80);
  c.closePath();
  c.fill();
  c.restore();
  c.strokeStyle = PAL.leafD;
  c.lineWidth = 7;
  c.lineCap = 'round';
  c.beginPath();
  c.moveTo(0, -70);
  c.lineTo(-2, 90);
  for (const [a, b] of [[-40, 34], [-8, 44], [26, 38]]) {
    c.moveTo(-1, a + 26);
    c.lineTo(b, a);
    c.moveTo(-1, a + 26);
    c.lineTo(-b, a);
  }
  c.stroke();
  c.restore();
}
/** 焼く細かさは、大きく見せる用と、並べる用の2つだけにする(動かしている途中で、何度も焼き直さないように) */
const fineness = (px: number, k: number): number => Math.min(3, Math.max(0.6, Math.ceil(px * (k > 0.5 ? 1 : 0.5) * 4) / 4));
/** うちわを貼る。k は大きさ、turn は横の縮み(めくる途中) */
export function fan(c: C2D, x: number, y: number, k: number, back: boolean, px: number, turn = 1, rot = 0): void {
  const q = fineness(px, k);
  const cv = keep(`fan${back}${q}`, HW * 2, HT + HB, q, (g) => (g.translate(HW, HT), fanArt(g, back)));
  c.save();
  c.translate(x, y);
  if (rot) c.rotate(rot);
  c.scale(k * Math.max(0.02, Math.abs(turn)), k);
  c.drawImage(cv, -HW, -HT, HW * 2, HT + HB);
  c.restore();
}
/** 席 i の描き終えた絵を、1枚に焼いておく(4枚並べても軽いように) */
const inks = new Map<string, { ink: unknown; q: number; cv: HTMLCanvasElement }>();
whenLost(() => inks.clear());
export function inkOn(c: C2D, i: number, ink: readonly Line[], x: number, y: number, k: number, px: number, turn = 1): void {
  if (!ink.length) return;
  const q = fineness(px, k);
  const key = `${i}/${k > 0.5}`;
  let b = inks.get(key);
  if (!b || b.ink !== ink || b.q !== q)
    inks.set(key, (b = { ink, q, cv: bake(PW * 2, PH * 2, q, (g) => (g.translate(PW - PX, PH - PY), drawInk(g, ink))) }));
  c.save();
  c.translate(x, y);
  c.scale(k * Math.max(0.02, Math.abs(turn)), k);
  c.drawImage(b.cv, -PW, -PH, PW * 2, PH * 2);
  c.restore();
}
