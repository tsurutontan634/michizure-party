// 切り絵の下ごしらえ。情景(scenes/*.ts)が共通で使う、形の作り方と塗り方。
// 焼くときに使う物は凝ってよい。毎フレーム使ってよいのは stamp / halo / wrap だけ。
import { brushOf, hash, pattern, whenLost } from '../ink.ts';
import type { PatternKind } from '../ink.ts';

type C2D = CanvasRenderingContext2D;
export type Pt = readonly [number, number];
export const TAU = Math.PI * 2;
export const clamp = (v: number, a: number, b: number): number => (v < a ? a : v > b ? b : v);
export const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;
export const smooth = (t: number): number => ((t = clamp(t, 0, 1)), t * t * (3 - 2 * t));
/** 0〜n に折り返す(負の数でも) */
export const wrap = (v: number, n: number): number => ((v % n) + n) % n;

// ---- ゆらぎ ----
export interface Dice {
  (): number;
  /** a〜b の間 */
  in(a: number, b: number): number;
  pick<T>(a: readonly T[]): T;
}
/** 種つきのさいころ。同じ種なら毎回同じ並びになる(焼き直しても絵が変わらない) */
export function dice(seed: number): Dice {
  let i = 0;
  const r = (() => hash(seed * 7919 + 13, i++)) as Dice;
  r.in = (a, b) => a + (b - a) * r();
  r.pick = (a) => a[Math.min(a.length - 1, Math.floor(r() * a.length))];
  return r;
}
/** 左右がつながるゆるい波。u は 0〜1 で1周、値はおよそ -1〜1。waves は1周に入る波の数 */
export function swell(seed: number, waves: readonly number[]): (u: number) => number {
  const r = dice(seed);
  const a = waves.map((k, i) => ({ k, p: r() * TAU, w: 1 / (1 + i * 0.8) }));
  const sum = a.reduce((s, q) => s + q.w, 0) * 0.72;
  return (u) => a.reduce((s, q) => s + Math.sin(u * TAU * q.k + q.p) * q.w, 0) / sum;
}

// ---- 形 ----
/** 点をなめらかにつなぐ */
export function curve(pts: readonly Pt[], closed = false, k = 1, p = new Path2D()): Path2D {
  const n = pts.length;
  const at = (i: number): Pt => (closed ? pts[(i + n) % n] : pts[clamp(i, 0, n - 1)]);
  p.moveTo(pts[0][0], pts[0][1]);
  for (let i = 0; i < (closed ? n : n - 1); i++) {
    const [a, b, d, e] = [at(i - 1), at(i), at(i + 1), at(i + 2)];
    p.bezierCurveTo(b[0] + ((d[0] - a[0]) / 6) * k, b[1] + ((d[1] - a[1]) / 6) * k, d[0] - ((e[0] - b[0]) / 6) * k, d[1] - ((e[1] - b[1]) / 6) * k, d[0], d[1]);
  }
  if (closed) p.closePath();
  return p;
}
/** はさみで切ったように、角がわずかに丸い多角形 */
export function poly(pts: readonly Pt[], r = 0, p = new Path2D()): Path2D {
  const n = pts.length;
  for (let i = 0; i < n; i++) {
    const a = pts[(i + n - 1) % n];
    const b = pts[i];
    const d = pts[(i + 1) % n];
    const la = Math.hypot(a[0] - b[0], a[1] - b[1]) || 1;
    const ld = Math.hypot(d[0] - b[0], d[1] - b[1]) || 1;
    const u = Math.min(r, la / 2) / la;
    const v = Math.min(r, ld / 2) / ld;
    const x = b[0] + (a[0] - b[0]) * u;
    const y = b[1] + (a[1] - b[1]) * u;
    if (i) p.lineTo(x, y);
    else p.moveTo(x, y);
    if (r) p.quadraticCurveTo(b[0], b[1], b[0] + (d[0] - b[0]) * v, b[1] + (d[1] - b[1]) * v);
  }
  p.closePath();
  return p;
}
/** 左右がつながる稜線。f(x) が高さ(y)。下は floor まで */
export function ridge(w: number, floor: number, f: (x: number) => number, step = 5, p = new Path2D()): Path2D {
  p.moveTo(-40, floor);
  for (let x = -40; x <= w + 40; x += step) p.lineTo(x, f(x));
  p.lineTo(w + 40, floor);
  p.closePath();
  return p;
}
/** 丸 [x, y, 半径] を並べた輪郭。floor があれば下は平ら(雲・茂み)、無ければ下も丸い(湯気) */
export function puffs(cs: readonly (readonly [number, number, number])[], floor?: number, p = new Path2D()): Path2D {
  const xs: number[] = [];
  for (const [x, , r] of cs) for (let i = 0; i <= 28; i++) xs.push(x - Math.cos((i / 28) * Math.PI) * r);
  xs.sort((a, b) => a - b);
  const edge = (x: number, up: 1 | -1): number => {
    let v = up > 0 ? Infinity : -Infinity;
    for (const [cx, cy, r] of cs) {
      const d = r * r - (x - cx) * (x - cx);
      if (d < -1e-6) continue;
      const y = cy - up * Math.sqrt(Math.max(0, d));
      v = up > 0 ? Math.min(v, y) : Math.max(v, y);
    }
    return Number.isFinite(v) ? v : (floor ?? 0);
  };
  const flat = floor ?? 0;
  p.moveTo(xs[0], floor === undefined ? edge(xs[0], 1) : flat);
  for (const x of xs) p.lineTo(x, floor === undefined ? edge(x, 1) : Math.min(flat, edge(x, 1)));
  if (floor === undefined) for (let i = xs.length - 1; i >= 0; i--) p.lineTo(xs[i], edge(xs[i], -1));
  else p.lineTo(xs[xs.length - 1], flat);
  p.closePath();
  return p;
}
/** すやり霞(絵巻物の横長の霞)。上から順に [左端, 右端] の帯を積む。h は帯1本の太さ */
export function suyari(rows: readonly Pt[], y: number, h: number, p = new Path2D()): Path2D {
  const r = h / 2;
  const n = rows.length;
  p.moveTo(rows[0][0], y);
  for (let i = 0; i < n; i++) {
    p.lineTo(rows[i][1], y + i * h);
    p.arc(rows[i][1], y + i * h + r, r, -Math.PI / 2, Math.PI / 2);
  }
  for (let i = n - 1; i >= 0; i--) {
    p.lineTo(rows[i][0], y + (i + 1) * h);
    p.arc(rows[i][0], y + i * h + r, r, Math.PI / 2, (Math.PI * 3) / 2);
  }
  p.closePath();
  return p;
}

// ---- 塗り ----
export interface Kiri {
  base: string;
  /** 右下の影の面 */
  shade?: string;
  /** 左上の光の面 */
  light?: string;
  /** 影の幅 */
  k?: number;
  /** 光の幅 */
  kl?: number;
  /** 後ろの紙に落ちる影のずれ。0 なら落とさない */
  drop?: number;
  dropCol?: string;
  /** 和柄 [種類, 色, 大きさ] */
  pat?: readonly [PatternKind, string, number];
}
const BIG = 9000;
/** 画面で見て右下へ k だけずれる向きを、いまの座標で表す。裏返しや傾けて描いても、光はいつも左上から来る */
function slant(c: C2D, k: number): Pt {
  const m = c.getTransform();
  const det = m.a * m.d - m.b * m.c;
  const s = Math.sqrt(Math.abs(det)) * k;
  if (!det) return [0, 0];
  return [((m.d * 0.55 - m.c * 0.83) * s) / det, ((m.a * 0.83 - m.b * 0.55) * s) / det];
}
/** 切った紙を1枚重ねる。落ち影 → 面 → 和柄 → 光の面 → 影の面 */
export function kiri(c: C2D, p: Path2D, o: Kiri): void {
  if (o.drop) {
    c.save();
    c.translate(...slant(c, o.drop));
    c.fillStyle = o.dropCol ?? 'rgba(40,40,70,0.12)';
    c.fill(p);
    c.restore();
  }
  c.fillStyle = o.base;
  c.fill(p);
  if (o.pat) {
    c.fillStyle = pattern(c, o.pat[0], o.pat[1], o.pat[2]);
    c.fill(p);
  }
  if (!o.shade && !o.light) return;
  const inv = new Path2D();
  inv.rect(-BIG, -BIG, BIG * 2, BIG * 2);
  inv.addPath(p);
  const side = (col: string, k: number): void => {
    c.save();
    c.translate(...slant(c, -k));
    c.fillStyle = col;
    c.fill(inv, 'evenodd');
    c.restore();
  };
  c.save();
  c.clip(p);
  if (o.light) side(o.light, -(o.kl ?? 3));
  if (o.shade) side(o.shade, o.k ?? 6);
  c.restore();
}
/** 絵の左右の端をまたぐ形を、反対側にも描いて継ぎ目を消す。half は形の半分の幅 */
export function loopX(c: C2D, w: number, x: number, half: number, draw: () => void): void {
  for (const dx of [0, w, -w]) {
    if (x + dx + half < 0 || x + dx - half > w) continue;
    c.save();
    c.translate(x + dx, 0);
    draw();
    c.restore();
  }
}

/**
 * 空の地層。色の違う紙を、地平の側(cols の最後)から順に重ねる。いちばん手前がいちばん上の色。
 * edge は紙の下端の高さ(上から順に cols より1つ少なく)。amp は縁のうねり
 */
export function strata(c: C2D, w: number, h: number, cols: readonly string[], edge: readonly number[], seed: number, amp: number, drop = 'rgba(60,70,110,0.07)'): void {
  c.fillStyle = cols[cols.length - 1];
  c.fillRect(0, 0, w, h);
  for (let i = edge.length - 1; i >= 0; i--) {
    const f = swell(seed + i, [1, 2, 3]);
    const p = new Path2D();
    p.moveTo(-20, -30);
    for (let x = -20; x <= w + 20; x += 6) p.lineTo(x, edge[i] + f(x / (w * 1.5)) * amp);
    p.lineTo(w + 20, -30);
    p.closePath();
    kiri(c, p, { base: cols[i], drop: 5, dropCol: drop });
  }
}

/** 幅いっぱいの霞。上の縁が、すやり霞の段々になる。左右はつながる。段は y から上へ最大 lv 段 */
export function kasumi(w: number, y: number, h: number, seed: number, lv = 2, long = 150): Path2D {
  const r = dice(seed);
  const n = Math.max(2, Math.round(w / long / 2)) * 2;
  // 高さを1段ずつ上げ下げして、ひと回りで元の高さに戻す
  const at: number[] = [];
  let v = 0;
  for (let i = 0; i < n; i++) {
    at.push(v);
    const left = n - 1 - i;
    v += v >= lv ? -1 : v <= 0 ? 1 : v >= left ? -1 : r() < 0.5 ? 1 : -1;
  }
  const xs = at.map((_, i) => ((i + r.in(0.1, 0.72)) / n) * w);
  const p = new Path2D();
  p.moveTo(-w, 9000);
  p.lineTo(-w, y - at[0] * h);
  for (const d of [-w, 0, w]) {
    for (let i = 0; i < n; i++) {
      const a = y - at[i] * h;
      const x = xs[i] + d;
      p.lineTo(x, a);
      if (at[(i + 1) % n] < at[i]) p.arc(x, a + h / 2, h / 2, -Math.PI / 2, Math.PI / 2);
      else p.arc(x, a - h / 2, h / 2, Math.PI / 2, (Math.PI * 3) / 2);
    }
  }
  p.lineTo(w * 2, 9000);
  p.closePath();
  return p;
}
/** 足もとの霞。薄い紙から濃い紙へ重ねて、奥の物の足を消す。y から下は隙間なく塗る */
export function fog(c: C2D, w: number, y: number, col: string, seed: number, h = 13): void {
  const g = c.globalAlpha;
  c.fillStyle = col;
  for (const [i, a] of [[0, 0.34], [1, 0.5], [2, 1]] as const) {
    c.globalAlpha = g * a;
    c.fill(kasumi(w, y - (2 - i) * h * 1.5, h, seed * 5 + i, i === 2 ? 1 : 2, 130 + i * 30));
  }
  c.globalAlpha = g;
}

// ---- 毎フレーム使う物の作り置き ----
const stamps = new Map<string, HTMLCanvasElement>();
let stampQ = 1;
whenLost(() => stamps.clear());
/** 枠組み(bg.ts)が呼ぶ。作り置きの細かさを画面に合わせる */
export function stampScale(q: number): void {
  if (Math.abs(q - stampQ) < 0.001) return;
  stampQ = q;
  stamps.clear();
}
export function clearStamps(): void {
  stamps.clear();
}
/** 小さな絵を1回だけ焼いて使い回す。貼るときは c.drawImage(stamp(...), x, y, w, h) */
export function stamp(key: string, w: number, h: number, draw: (c: C2D) => void): HTMLCanvasElement {
  let cv = stamps.get(key);
  if (!cv) {
    cv = document.createElement('canvas');
    cv.width = Math.max(1, Math.ceil(w * stampQ));
    cv.height = Math.max(1, Math.ceil(h * stampQ));
    const c = brushOf(cv);
    c.scale(cv.width / w, cv.height / h);
    c.lineJoin = c.lineCap = 'round';
    draw(c);
    stamps.set(key, cv);
  }
  return cv;
}
/** 灯りのにじみ。ぼかさず、薄い丸紙を重ねる */
export function halo(c: C2D, x: number, y: number, r: number, col: string, a: number, n = 3): void {
  const g = c.globalAlpha;
  c.fillStyle = col;
  c.globalAlpha = g * a;
  for (let i = n; i > 0; i--) {
    c.beginPath();
    c.arc(x, y, (r * i) / n, 0, TAU);
    c.fill();
  }
  c.globalAlpha = g;
}

// ---- よく使う形 ----
export interface HouseCol {
  wall: string;
  wallD: string;
  hole: string;
  roof: string;
  roofD: string;
  roofL: string;
  ridge: string;
}
/** 里の家。kind 0=茅葺き 1=瓦。(x, y) は足もとの中央、s=1 で幅およそ76 */
export function house(c: C2D, x: number, y: number, s: number, kind: number, o: HouseCol, shadow = 'rgba(70,90,80,0.16)'): void {
  c.save();
  c.translate(x, y);
  c.scale(s, s);
  if (kind) {
    kiri(c, poly([[-24, -15], [24, -15], [24, 0], [-24, 0]], 1), { base: o.wall, shade: o.wallD, k: 7 });
    c.fillStyle = o.hole;
    c.fillRect(-14, -11, 10, 6);
    c.fillRect(6, -10, 8, 10);
    kiri(c, new Path2D('M-24 -29 L24 -29 Q26 -20 35 -13 Q0 -10 -35 -13 Q-26 -20 -24 -29 Z'), { base: o.roof, shade: o.roofD, light: o.roofL, k: 6, kl: 2, drop: 3, dropCol: shadow });
    kiri(c, poly([[-27, -33], [27, -33], [25, -28], [-25, -28]], 1.5), { base: o.ridge, k: 2 });
  } else {
    kiri(c, poly([[-27, -13], [27, -13], [27, 0], [-27, 0]], 1), { base: o.wall, shade: o.wallD, k: 7 });
    c.fillStyle = o.hole;
    c.fillRect(-15, -10, 9, 10);
    c.fillRect(3, -9, 13, 5);
    kiri(c, new Path2D('M-15 -40 C-20 -32 -30 -20 -38 -11 Q-38 -7 -34 -7 L34 -7 Q38 -7 38 -11 C30 -20 20 -32 15 -40 Z'), { base: o.roof, shade: o.roofD, light: o.roofL, k: 9, kl: 2.4, drop: 3, dropCol: shadow });
    kiri(c, poly([[-19, -44], [19, -44], [17, -37], [-17, -37]], 2), { base: o.ridge, k: 3 });
  }
  c.restore();
}
/** 杉。(x, y) は根元、h は高さ。段になった枝が下へ垂れる */
export function sugi(x: number, y: number, h: number, half: number, seed: number, p = new Path2D()): Path2D {
  const r = dice(seed);
  const n = Math.max(5, Math.round(h / 24));
  const L: Pt[] = [];
  const R: Pt[] = [];
  for (let i = 1; i <= n; i++) {
    const t = i / n;
    const w = half * (0.16 + 0.84 * Math.pow(t, 0.72)) * (i === n ? 0.86 : 1);
    const yy = y - h + h * 0.94 * t;
    for (const [s, out] of [[-1, L], [1, R]] as const) {
      const ww = w * r.in(0.84, 1.12);
      out.push([x + s * ww, yy + r.in(-0.1, 0.12) * (h / n)], [x + s * ww * r.in(0.6, 0.7), yy - (h / n) * 0.16]);
    }
  }
  p.moveTo(x, y - h);
  const side = (a: Pt[], back: boolean): void => {
    // 枝先は丸く垂れ、付け根は細く切れ込む
    if (!back) {
      let px = x;
      let py = y - h;
      for (let i = 0; i < a.length; i += 2) {
        const [tx, ty] = a[i];
        const [ix, iy] = a[i + 1];
        p.bezierCurveTo(px + (tx - px) * 0.35, py + (ty - py) * 0.4, tx - (tx - px) * 0.04, ty - (ty - py) * 0.42, tx, ty);
        p.quadraticCurveTo(ix + (tx - ix) * 0.4, ty + (ty - iy) * 0.35, ix, iy);
        px = ix;
        py = iy;
      }
    } else {
      for (let i = a.length - 2; i >= 0; i -= 2) {
        const [tx, ty] = a[i];
        const [ix, iy] = a[i + 1];
        const px = i ? a[i - 1][0] : x;
        const py = i ? a[i - 1][1] : y - h;
        p.lineTo(ix, iy);
        p.quadraticCurveTo(ix + (tx - ix) * 0.4, ty + (ty - iy) * 0.35, tx, ty);
        p.bezierCurveTo(tx - (tx - px) * 0.04, ty - (ty - py) * 0.42, px + (tx - px) * 0.35, py + (ty - py) * 0.4, px, py);
      }
    }
  };
  side(R, false);
  p.lineTo(x + half * 0.13, y);
  p.lineTo(x - half * 0.13, y);
  side(L, true);
  p.closePath();
  return p;
}
