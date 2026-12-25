// 金魚すくいの絵と音。盤面(sim.ts)は書き換えない。上から見た水そうを、全員が囲んでいる
import { SEAT_COL, drawFace } from '../../art/hero.ts';
import { bake, hash, mix, pattern, whenLost } from '../../art/ink.ts';
import { registerPart } from '../../art/parts.ts';
import { text } from '../../art/ui.ts';
import { registerSfx } from '../../audio/index.ts';
import { clamp, lerp, smooth } from '../../core/dmath.ts';
import { BH, BW } from '../../core/types.ts';
import type { Seat, View } from '../../core/types.ts';
import { PAL, banner, drawPops, fade, hero, hudScores, hudTime, mark, pop, snd } from '../kit.ts';
import { KOI_R, KOI_WIN, LIMIT, NEW, POOL, RIDE, SE, SENO, SIZE, SLAP, bitOf, bits } from './sim.ts';
import type { Fish, Koi, Poi, S } from './sim.ts';

type C2 = CanvasRenderingContext2D;
const TAU = Math.PI * 2;
const { sin, cos, abs, min, max } = Math;
const col = (i: number): (typeof SEAT_COL)[number] => SEAT_COL[i as Seat];
const disc = (c: C2, x: number, y: number, r: number, f: string): void => ((c.fillStyle = f), c.beginPath(), c.arc(x, y, r, 0, TAU), c.fill());
const oval = (c: C2, x: number, y: number, a: number, b: number, rot: number, f: string): void => ((c.fillStyle = f), c.beginPath(), c.ellipse(x, y, a, b, rot, 0, TAU), c.fill());

// ---------- 水そうと台(1回だけ描く) ----------
const WATER = '#bfe9ec';
const WATER_D = '#8fd0dc';
let tub: HTMLCanvasElement | null = null;
let tubPx = 0;
whenLost(() => (tub = null));
const pool = (c: C2, g: number): void => {
  c.beginPath();
  c.roundRect(POOL.l - g, POOL.t - g, POOL.r - POOL.l + g * 2, POOL.b - POOL.t + g * 2, POOL.c + g);
};
function drawTub(c: C2): void {
  // 台の布(市松)
  c.fillStyle = PAL.indigoD;
  c.fillRect(0, 0, BW, BH);
  c.fillStyle = pattern(c, 'ichimatsu', fade(PAL.indigo, 0.35), 2.2);
  c.fillRect(0, 0, BW, BH);
  // 木のわく
  c.save();
  c.translate(4, 7);
  pool(c, 13);
  c.fillStyle = fade(PAL.ink, 0.35);
  c.fill();
  c.restore();
  pool(c, 14);
  c.fillStyle = PAL.paperL;
  c.fill();
  pool(c, 11);
  c.fillStyle = PAL.wood;
  c.fill();
  pool(c, 11);
  c.save();
  c.clip();
  c.strokeStyle = PAL.woodL;
  c.lineWidth = 6;
  c.translate(3, 4);
  pool(c, 11);
  c.stroke();
  c.restore();
  // 水
  pool(c, 0);
  c.fillStyle = WATER;
  c.fill();
  c.save();
  c.clip();
  c.fillStyle = pattern(c, 'seigaiha', fade(PAL.white, 0.16), 3.4);
  c.fillRect(0, 0, BW, BH);
  // わくの影(左上からの光)と、奥の深い色
  c.strokeStyle = WATER_D;
  c.lineWidth = 26;
  c.translate(-5, -6);
  pool(c, 8);
  c.stroke();
  c.restore();
  // 手前の台
  c.fillStyle = PAL.woodD;
  c.fillRect(0, 534, BW, 66);
  c.fillStyle = PAL.woodL;
  c.fillRect(0, 534, BW, 4);
}
function backdrop(v: View): void {
  const px = min(2, max(1, v.px));
  if (!tub || tubPx !== px) (tub = bake(BW, BH, px, drawTub)), (tubPx = px);
  v.c.drawImage(tub, 0, 0, BW, BH);
}
/** 水面の光。短い波線が、ゆっくり流れる */
function glints(v: View): void {
  const c = v.c;
  c.strokeStyle = fade(PAL.white, 0.6);
  c.lineCap = 'round';
  c.lineWidth = 3;
  c.beginPath();
  for (let i = 0; i < 9; i++) {
    const w = 26 + hash(i, 3) * 26;
    const x = POOL.l + 40 + ((hash(i, 1) * 420 + v.time * (5 + i)) % 420);
    const y = POOL.t + 36 + hash(i, 2) * 380 + sin(v.time * 0.9 + i) * 5;
    const h = 4 * sin(v.time * 1.7 + i * 2);
    c.moveTo(x, y);
    c.quadraticCurveTo(x + w * 0.25, y - h, x + w * 0.5, y);
    c.quadraticCurveTo(x + w * 0.75, y + h, x + w, y);
  }
  c.stroke();
}

// ---------- 魚 ----------
/** 体・影の面・ひれ */
const SKIN: readonly (readonly [string, string, string])[] = [
  [PAL.red, PAL.redD, PAL.redL],
  ['#40364a', '#241a2b', '#7a6d88'],
  [PAL.gold, PAL.goldD, PAL.goldL],
];
/** 上から見た金魚。頭が +x。L=長さ ph=くねりの進み amp=くねりの大きさ */
export function goldfish(c: C2, t: number, L: number, ph: number, amp = 1): void {
  const [base, dark, fin] = SKIN[t];
  const fat = t === 2 ? 0.27 : 0.19;
  const o = sin(ph) * L * 0.07 * amp; // しっぽの付け根
  const q = sin(ph - 1.1) * L * 0.2 * amp; // しっぽの先
  const bx = -L * 0.2;
  const tail = (): void => {
    c.beginPath();
    c.moveTo(bx + L * 0.06, o * 0.6);
    c.quadraticCurveTo(bx - L * 0.1, o - L * 0.2, bx - L * 0.36, q - L * 0.24);
    c.quadraticCurveTo(bx - L * 0.3, q - L * 0.08, bx - L * 0.22, (o + q) / 2);
    c.quadraticCurveTo(bx - L * 0.3, q + L * 0.08, bx - L * 0.36, q + L * 0.24);
    c.quadraticCurveTo(bx - L * 0.1, o + L * 0.2, bx + L * 0.06, o * 0.6);
  };
  const body = (): void => {
    c.beginPath();
    c.moveTo(L * 0.44, 0);
    c.bezierCurveTo(L * 0.4, -L * fat * 1.15, L * 0.02, -L * fat * 1.25, bx, o - L * 0.05);
    c.lineTo(bx, o + L * 0.05);
    c.bezierCurveTo(L * 0.02, L * fat * 1.25, L * 0.4, L * fat * 1.15, L * 0.44, 0);
  };
  // 紙の白いふち
  c.lineJoin = 'round';
  c.strokeStyle = PAL.paperL;
  c.lineWidth = max(1.6, L * 0.085);
  tail();
  c.stroke();
  body();
  c.stroke();
  // ひれ
  const flap = 0.5 + sin(ph * 0.5) * 0.18;
  oval(c, L * 0.08, -L * fat * 1.05, L * 0.13, L * 0.055, flap, fin);
  oval(c, L * 0.08, L * fat * 1.05, L * 0.13, L * 0.055, -flap, fin);
  c.fillStyle = fin;
  tail();
  c.fill();
  c.fillStyle = base;
  body();
  c.fill();
  // 右下の影の面
  c.fillStyle = dark;
  c.beginPath();
  c.moveTo(L * 0.42, L * 0.03);
  c.bezierCurveTo(L * 0.36, L * fat * 1.1, L * 0.02, L * fat * 1.22, bx, o + L * 0.05);
  c.quadraticCurveTo(L * 0.1, L * fat * 0.45, L * 0.42, L * 0.03);
  c.fill();
  if (t === 2) {
    // 出目金の目。飛び出している
    for (const s of [-1, 1]) {
      disc(c, L * 0.27, s * L * 0.23, L * 0.105, PAL.paperL);
      disc(c, L * 0.3, s * L * 0.235, L * 0.055, PAL.ink);
    }
  } else {
    const e = t === 1 ? PAL.goldL : PAL.ink;
    disc(c, L * 0.3, -L * 0.095, L * 0.042, e);
    disc(c, L * 0.3, L * 0.095, L * 0.042, e);
  }
}
/** 椀に積む、小さな金魚 */
function mini(c: C2, t: number, x: number, y: number, a: number): void {
  c.save();
  c.translate(x, y);
  c.rotate(a);
  const [base, dark, fin] = SKIN[t];
  const L = t === 2 ? 26 : 21;
  c.strokeStyle = PAL.paperL;
  c.lineWidth = 2;
  c.beginPath();
  c.moveTo(-L * 0.12, 0);
  c.lineTo(-L * 0.55, -L * 0.24);
  c.lineTo(-L * 0.55, L * 0.24);
  c.closePath();
  c.stroke();
  c.fillStyle = fin;
  c.fill();
  c.beginPath();
  c.ellipse(L * 0.1, 0, L * 0.34, L * (t === 2 ? 0.27 : 0.21), 0, 0, TAU);
  c.stroke();
  c.fillStyle = base;
  c.fill();
  disc(c, L * 0.27, -L * 0.05, t === 2 ? 3.4 : 1.6, t === 2 ? PAL.paperL : t === 1 ? PAL.goldL : dark);
  if (t === 2) disc(c, L * 0.3, -L * 0.05, 1.7, PAL.ink);
  c.restore();
}
const WIDTH = [0.05, 0.13, 0.175, 0.19, 0.175, 0.14, 0.1, 0.06, 0.035];
/** 大ごい(錦鯉)。頭が +x。L=長さ。shadow を渡すと、その色の影だけ */
function koiFish(c: C2, L: number, ph: number, amp: number, shadow = ''): void {
  const n = WIDTH.length - 1;
  const at = (k: number): [number, number] => [L * (0.46 - (k / n) * 0.72), sin(ph - k * 0.42) * L * 0.075 * amp * (k / n) ** 1.6];
  const path = (): void => {
    c.beginPath();
    let [px, py] = at(0);
    c.moveTo(px + L * 0.03, py);
    for (const s of [-1, 1])
      for (let u = 0; u <= n; u++) {
        const k = s < 0 ? u : n - u;
        const [x, y] = at(k);
        const w = s * WIDTH[k] * L * 0.92;
        c.quadraticCurveTo(px, py, (px + x) / 2, (py + y + w) / 2);
        [px, py] = [x, y + w];
      }
    c.quadraticCurveTo(px, py, L * 0.49, at(0)[1]);
    c.closePath();
  };
  const [ex, ey] = at(n);
  const q = sin(ph - n * 0.42 - 0.6) * L * 0.12 * amp;
  const tail = (): void => {
    c.beginPath();
    c.moveTo(ex + L * 0.05, ey);
    c.quadraticCurveTo(ex - L * 0.08, ey - L * 0.05, ex - L * 0.24, ey + q - L * 0.17);
    c.quadraticCurveTo(ex - L * 0.17, ey + q, ex - L * 0.24, ey + q + L * 0.17);
    c.quadraticCurveTo(ex - L * 0.08, ey + L * 0.05, ex + L * 0.05, ey);
  };
  const [sx, sy] = at(2.4);
  const fins = (f: string): void => {
    for (const s of [-1, 1]) oval(c, sx - L * 0.05, sy + s * L * 0.2, L * 0.12, L * 0.05, s * -0.7 + sin(ph * 0.7) * 0.15, f);
  };
  if (shadow) {
    fins(shadow);
    c.fillStyle = shadow;
    tail();
    c.fill();
    path();
    c.fill();
    return;
  }
  c.strokeStyle = PAL.ink;
  c.lineJoin = 'round';
  c.lineWidth = L * 0.03;
  tail();
  c.stroke();
  path();
  c.stroke();
  fins(PAL.paperD);
  c.fillStyle = PAL.paperD;
  tail();
  c.fill();
  c.fillStyle = PAL.paperL;
  path();
  c.fill();
  c.save();
  c.clip();
  // 下の側の影と、朱の模様、うろこ
  c.fillStyle = PAL.paperD;
  c.beginPath();
  c.ellipse(-L * 0.02, L * 0.2, L * 0.55, L * 0.11, 0, 0, TAU);
  c.fill();
  for (const [k, w, h, d] of [[1, 0.1, 0.12, -0.02], [3.4, 0.13, 0.15, 0.04], [5.6, 0.1, 0.1, -0.03]] as const) {
    const [x, y] = at(k);
    oval(c, x, y + d * L, w * L, h * L, 0.3, PAL.michi);
  }
  c.strokeStyle = fade(PAL.ink, 0.16);
  c.lineWidth = 2;
  c.beginPath();
  for (let k = 2; k < 7; k++)
    for (const s of [-1, 0, 1]) {
      const [x, y] = at(k);
      const r = L * 0.042;
      c.moveTo(x, y + s * L * 0.075 - r);
      c.arc(x, y + s * L * 0.075, r, -Math.PI / 2, Math.PI / 2, true);
    }
  c.stroke();
  c.restore();
  // 目とひげ
  const [hx, hy] = at(0.9);
  for (const s of [-1, 1]) {
    disc(c, hx, hy + s * L * 0.095, L * 0.03, PAL.paperL);
    disc(c, hx + L * 0.006, hy + s * L * 0.1, L * 0.02, PAL.ink);
    c.strokeStyle = PAL.goldD;
    c.lineWidth = L * 0.016;
    c.lineCap = 'round';
    c.beginPath();
    c.moveTo(L * 0.46, s * L * 0.03);
    c.quadraticCurveTo(L * 0.52, s * L * 0.05, L * 0.53, s * L * 0.11);
    c.stroke();
  }
}

// ---------- ポイ ----------
const HOLES: readonly (readonly [number, number, number, number])[] = [
  // 角度 中心からの割合 大きさ 開き始め
  [0.7, 0.45, 17, 0.24], [3.6, 0.52, 16, 0.42], [2.2, 0.62, 13, 0.56], [5.2, 0.58, 16, 0.66], [4.4, 0.06, 13, 0.78],
];
/** 紙。wear 0=新しい 1=破れた。穴から下が見える */
function paper(c: C2, r: number, wear: number, tint: string): void {
  const holes = (): void =>
    HOLES.forEach(([a, d, z, from], n) => {
      const k = clamp((wear - from) / (1 - from), 0, 1);
      if (k <= 0) return;
      const R = z * (0.36 + 0.64 * k) * (r / 35);
      const x = cos(a) * d * r;
      const y = sin(a) * d * r;
      for (let j = 9; j >= 0; j--) {
        const b = (j / 9) * TAU;
        const m = R * (j % 2 ? 0.6 : 1) * (0.85 + hash(n, j % 9) * 0.3);
        const px = x + cos(b) * m;
        const py = y + sin(b) * m;
        j === 9 ? c.moveTo(px, py) : c.lineTo(px, py);
      }
    });
  c.beginPath();
  c.arc(0, 0, r, 0, TAU);
  holes();
  // 紙は、水と見分けがつくように少し黄みの白。弱るほど透ける
  c.fillStyle = fade(mix(PAL.paper, tint, 0.06), 0.97 - wear * 0.34);
  c.fill('evenodd');
  if (wear > HOLES[0][3]) {
    // 破れ目。奥の水が濃く見え、めくれたふちが付く
    c.beginPath();
    holes();
    c.fillStyle = fade(PAL.water, 0.5);
    c.fill();
    c.lineJoin = 'round';
    c.strokeStyle = fade(PAL.paperX, 0.95);
    c.lineWidth = 2;
    c.stroke();
  }
  // 切れ目
  if (wear > 0.12) {
    c.strokeStyle = fade(PAL.inkL, 0.55);
    c.lineWidth = 1.8;
    c.beginPath();
    HOLES.forEach(([a, d], n) => {
      const k = clamp((wear - 0.12 - n * 0.09) * 2.2, 0, 1);
      if (!k) return;
      const x = cos(a) * d * r;
      const y = sin(a) * d * r;
      const l = 21 * k;
      const z = a + 1 + hash(n) * 1.4;
      c.moveTo(x - cos(z) * l, y - sin(z) * l);
      c.lineTo(x - cos(z) * l * 0.3 + 3, y - sin(z) * l * 0.3 - 3);
      c.lineTo(x + cos(z) * l * 0.3 - 3, y + sin(z) * l * 0.3 + 3);
      c.lineTo(x + cos(z) * l, y + sin(z) * l);
    });
    c.stroke();
  }
}
/** ポイ。(x,y)=輪の中心 */
function poiArt(v: View, i: number, x: number, y: number, z: number, wear: number, wet: boolean, face = true): void {
  const c = v.c;
  const k = col(i);
  const mine = v.me === i;
  c.save();
  c.translate(x, y);
  c.scale(z, z);
  const a = mine ? 0 : (i - 1.5) * 0.42;
  c.lineCap = 'round';
  // 柄は、その人の色
  const hx = sin(-a) * 62;
  const hy = cos(a) * 62;
  const line = (w: number, s: string): void => {
    c.strokeStyle = s;
    c.lineWidth = w;
    c.beginPath();
    c.moveTo((hx / 62) * 36, (hy / 62) * 36);
    c.lineTo(hx, hy);
    c.stroke();
    c.beginPath();
    c.arc(0, 0, 37, 0, TAU);
    c.lineWidth = w * 0.72;
    c.stroke();
  };
  paper(c, 36, wear, k.light);
  line(mine ? 15 : 12, mine ? PAL.paperL : k.deep);
  line(9, k.base);
  if (wet) {
    // 水につかっている印: 輪に小さな波
    c.strokeStyle = fade(PAL.white, 0.7);
    c.lineWidth = 2.5;
    c.beginPath();
    c.arc(0, 0, 45 + sin(v.time * 5 + i) * 1.6, 3.5, 5.2);
    c.stroke();
  }
  if (face) drawFace(c, i as Seat, hx * 1.13, hy * 1.13, mine ? 12 : 14, wear > 0.75 ? 'scared' : 'normal');
  c.restore();
}

function drawPoi(v: View, s: S, prev: S, i: number): void {
  const c = v.c;
  const p = s.p[i];
  const q = prev.p[i];
  const jump = p.st !== q.st || abs(p.x - q.x) + abs(p.y - q.y) > 60;
  const x = jump ? p.x : lerp(q.x, p.x, v.a);
  const y = jump ? p.y : lerp(q.y, p.y, v.a);
  const wear = 1 - p.paper / 100;
  const t = p.t + v.a;
  if (p.st === 3) {
    // 破れた紙が、水に散っていく
    if (t < 34 && t >= 0 && !p.koi) {
      c.save();
      c.globalAlpha *= 1 - smooth((t - 14) / 20);
      poiArt(v, i, x, y - 10 * smooth(t / 10), 1.08, 1, false);
      c.restore();
    }
    return;
  }
  if (p.st === 1) {
    const d = clamp(t / 9, 0, 1);
    // 限界が近いと、ぶるぶるする
    const sh = wear > 0.78 ? sin(v.time * 60) * 1.8 : 0;
    poiArt(v, i, x + sh, y - (1 - d) * 16, 1.14 - d * 0.14, wear, d >= 1);
    if (v.me === i && wear > 0.72) {
      c.strokeStyle = fade(PAL.red, 0.5 + 0.5 * sin(v.time * 14));
      c.lineWidth = 4;
      c.beginPath();
      c.arc(x + sh, y, 49, 0, TAU);
      c.stroke();
    }
    return;
  }
  if (p.st === 2) {
    const up = p.koi ? 6 + sin(v.time * 44 + i) * 3 : 18 * sin(min(1, t / 14) * Math.PI);
    if (!p.koi) oval(c, x + 8, y + 16, 34, 26, 0, fade(PAL.waterD, 0.22));
    poiArt(v, i, x, y - up, 1 + up * 0.007, wear, false);
    return;
  }
  // 宙で待つ。新しいポイは、手元から飛んでくる
  if (s.k > LIMIT) return;
  const fresh = p.paper === 100 && p.rip + p.slap > 0 ? smooth(t / 16) : 1;
  const b = sin(v.time * 3 + i) * 3;
  const yy = lerp(BH, y, fresh) - 14 + b;
  c.save();
  c.globalAlpha *= v.me === i ? 0.95 : 0.62;
  oval(c, x + 10, yy + 28, 32, 24, 0, fade(PAL.waterD, 0.2));
  poiArt(v, i, x, yy, 1.08, wear, false);
  c.restore();
}

// ---------- 手前の台: 4人と椀 ----------
const cell = (s: S, i: number): [number, number] => {
  const w = BW / s.who.length;
  return [(s.who.indexOf(i) + 0.5) * w, w];
};
const bowlAt = (s: S, i: number): [number, number] => [cell(s, i)[0] + 28, 566];
function drawSeat(v: View, s: S, i: number): void {
  const c = v.c;
  const p = s.p[i];
  const [cx, w] = cell(s, i);
  const k = col(i);
  const kk = s.koi;
  const gone = (kk.st === 3 || (kk.st === 4)) && ((kk.by >> i) & 1) === 1;
  // 座る場所
  c.fillStyle = v.me === i ? k.base : k.dark;
  c.fillRect(cx - w / 2 + 3, 586, w - 6, 14);
  if (!gone) {
    const sad = p.mood < 0;
    const top = s.end > 20 && s.who.every((j) => s.score[j] <= s.score[i]);
    hero(v, i, cx - 34, 590, {
      scale: 1.12, face: 1, act: top || p.mood > 20 ? 'cheer' : sad ? 'sad' : 'idle',
      mood: sad ? (p.slap && p.mood < -70 ? 'dizzy' : 'scared') : top || p.mood > 0 ? 'happy' : s.koi.st === 1 ? 'smug' : 'normal',
    });
  }
  // 椀。すくった魚が山になる
  const [bx, by] = bowlAt(s, i);
  let n = 0;
  for (let t = 2; t >= 0; t--)
    for (let j = 0; j < p.bag[t] && n < 13; j++, n++) {
      const row = n < 5 ? 0 : n < 9 ? 1 : n < 12 ? 2 : 3;
      const at = n - [0, 5, 9, 12][row];
      const cnt = [5, 4, 3, 1][row];
      mini(c, t, bx + (at - (cnt - 1) / 2) * 12.5, by - 3 - row * 9, (hash(n, i) - 0.5) * 0.9 + (at % 2 ? 3.14 : 0));
    }
  c.beginPath();
  c.moveTo(bx - 35, by);
  c.bezierCurveTo(bx - 33, by + 28, bx + 33, by + 28, bx + 35, by);
  c.closePath();
  c.lineJoin = 'round';
  c.strokeStyle = PAL.paperL;
  c.lineWidth = 4;
  c.stroke();
  c.fillStyle = PAL.redD;
  c.fill();
  c.fillStyle = PAL.red;
  c.fillRect(bx - 35, by, 70, 6);
  // 鯉をすくった数だけ、金の印
  for (let j = 0; j < p.bag[3]; j++) {
    disc(c, bx - 12 + j * 24, by + 12, 9, PAL.paperL);
    disc(c, bx - 12 + j * 24, by + 12, 7.5, PAL.gold);
    oval(c, bx - 12 + j * 24, by + 12, 5, 2.4, 0.5, PAL.michi);
  }
  // 新しいポイが来るまで
  if (p.st === 3 && p.t >= 0 && !gone && s.end === 0) {
    const u = clamp((p.t + v.a) / NEW, 0, 1);
    c.save();
    c.translate(cx - 34, 519);
    disc(c, 0, 0, 16, fade(PAL.ink, 0.82));
    c.fillStyle = k.light;
    c.beginPath();
    c.moveTo(0, 0);
    c.arc(0, 0, 12.5, -Math.PI / 2, -Math.PI / 2 + TAU * u);
    c.fill();
    c.restore();
  }
}

// ---------- 大ごい ----------
function koiUnder(v: View, s: S, x: number, y: number): void {
  const c = v.c;
  const k = s.koi;
  const t = k.t + v.a;
  const rise = k.st === 1 ? smooth(t / 46) : k.st === 5 ? 1 - smooth(t / 30) : 1;
  const puff = k.st === 2 ? 1 + 0.12 * smooth(t / KOI_WIN) + sin(v.time * 40) * 0.012 : 1;
  c.save();
  c.translate(x, y);
  c.rotate(k.a);
  c.scale(puff, puff);
  c.save();
  c.globalAlpha *= 0.3;
  c.translate(cos(k.a) * 10 + sin(k.a) * 16, cos(k.a) * 16 - sin(k.a) * 10);
  koiFish(c, 236, v.time * 4, 1, PAL.indigoD);
  c.restore();
  c.globalAlpha *= 0.12 + rise * 0.88;
  koiFish(c, 230 * (0.8 + rise * 0.2), v.time * 4, 1);
  c.restore();
}
function koiMark(v: View, s: S, x: number, y: number): void {
  const c = v.c;
  const k = s.koi;
  if (k.st === 1 && k.t < 40) return;
  const n = k.st === 1 ? k.on : k.by;
  const two = bits(n) >= 2;
  // ポイを重ねる輪
  c.save();
  c.translate(x, y);
  c.lineCap = 'butt';
  c.strokeStyle = fade(PAL.ink, 0.5);
  c.lineWidth = 9;
  c.beginPath();
  c.arc(0, 0, KOI_R, 0, TAU);
  c.stroke();
  c.strokeStyle = two ? PAL.gold : PAL.paperL;
  c.lineWidth = 5;
  if (k.st === 1) {
    c.setLineDash([18, 12]);
    c.lineDashOffset = -v.time * 26;
    c.stroke();
    c.setLineDash([]);
  } else {
    // 残りの時間
    c.strokeStyle = PAL.michiL;
    c.lineWidth = 9;
    c.beginPath();
    c.arc(0, 0, KOI_R, -Math.PI / 2, -Math.PI / 2 + TAU * clamp(1 - (k.t + v.a) / KOI_WIN, 0, 1));
    c.stroke();
  }
  c.restore();
}
function koiCall(v: View, s: S, x: number, y: number): void {
  const c = v.c;
  const k = s.koi;
  if ((k.st !== 1 && k.st !== 2) || (k.st === 1 && k.t < 84)) return;
  const n = k.st === 1 ? k.on : k.by;
  const who = s.who.filter((i) => (n >> i) & 1);
  // だれが重ねているか。2人ぶんの席を見せる
  const m = max(2, who.length);
  const fy = y - KOI_R - 24;
  for (let j = 0; j < m; j++) {
    const fx = x + (j - (m - 1) / 2) * 44;
    disc(c, fx, fy, 20, PAL.ink);
    disc(c, fx, fy, 17.5, j < who.length ? col(who[j]).light : PAL.inkL);
    if (j < who.length) drawFace(c, who[j] as Seat, fx, fy + 1, 13, k.st === 2 ? 'angry' : 'normal');
    else text(c, '?', fx, fy, { size: 24, font: 'head', align: 'center', base: 'middle', color: PAL.paperL });
  }
  const ty = fy - 42;
  const big = (t: string, size: number, color: string): void => {
    text(c, t, clamp(x, 150, BW - 150), ty, { size, font: 'head', align: 'center', base: 'middle', color, stroke: PAL.ink, strokeW: 6 });
  };
  if (k.st === 2) {
    if (who.length >= 2) return big('ぐぐぐ…!', 40, PAL.goldL);
    const me = v.me >= 0 && s.who.includes(v.me);
    // 上げた本人・輪に重ねている人・離れている人で、言うことを変える
    const p = me ? s.p[v.me] : null;
    const here = !p || (p.st === 1 && abs(p.x - x) < KOI_R && abs(p.y - y) < KOI_R);
    big(p && k.by === 1 << v.me ? 'だれか 手つだって!' : here ? 'いまだ! はなせ!' : 'だれか つづけ!', 36, PAL.goldL);
  } else if (who.length < 2) big('2人で 重ねて!', 32, PAL.paperL);
  else {
    const u = k.se % SE;
    if (u >= SENO && u < SENO + 24) big('の! はなせ!', 44 + 8 * (1 - (u - SENO) / 24), PAL.goldL);
    else if (u >= 14 && u < SENO) big(u < 34 ? 'せー…' : 'せーー…', 34 + (u - 14) * 0.14, PAL.paperL);
  }
}
/** 鯉の背中に乗って、池を1周 */
function koiRide(v: View, s: S, x: number, y: number): void {
  const c = v.c;
  const k = s.koi;
  const t = k.t + v.a;
  const up = smooth(t / 12) * (1 - smooth((t - RIDE + 12) / 12));
  const hop = abs(sin(t * 0.16)) * 7 * up;
  oval(c, x + 12, y + 22, 108, 50, k.a, fade(PAL.indigoD, 0.24));
  // 引き波
  c.strokeStyle = fade(PAL.white, 0.85);
  c.lineWidth = 5;
  c.lineCap = 'round';
  c.beginPath();
  for (const d of [-1, 1]) {
    const a = k.a + d * 0.5;
    c.moveTo(x + cos(k.a) * 104 - sin(k.a) * d * 34, y + sin(k.a) * 104 + cos(k.a) * d * 34);
    c.quadraticCurveTo(x - sin(k.a) * d * 74, y + cos(k.a) * d * 74, x - cos(a) * 122, y - sin(a) * 122);
  }
  c.stroke();
  c.save();
  c.translate(x, y - hop);
  c.rotate(k.a);
  koiFish(c, 250, v.time * 11, 1.2);
  c.restore();
  const who = s.who.filter((i) => (k.by >> i) & 1);
  const at = who.map((i, j) => {
    const d = (j - (who.length - 1) / 2) * min(62, 150 / who.length) + 8;
    return { i, x: x + cos(k.a) * d, y: y - hop + sin(k.a) * d * 0.9 };
  });
  at.sort((a, b) => a.y - b.y);
  for (const q of at) hero(v, q.i, q.x, q.y + 14, { scale: 1.35, act: 'cheer', mood: 'happy', face: cos(k.a) >= 0 ? 1 : -1 });
}
/** 1人で上げた人が、尾びれで往復びんた */
function koiSlap(v: View, s: S, x: number, y: number): void {
  const c = v.c;
  const k = s.koi;
  const i = bitOf(k.by);
  const t = k.t + v.a;
  const X = clamp(x, 130, BW - 130);
  const Y = y + 46;
  const hit = t < 78 ? ((t - 10 + 150) % 15) : 9; // びんたからのフレーム
  const nth = Math.floor((t - 10 + 150) / 15);
  const dir = nth % 2 ? 1 : -1;
  const fly = smooth((t - 78) / (SLAP - 78));
  oval(c, X, Y + 6, 96 * smooth(t / 8), 30 * smooth(t / 8), 0, fade(PAL.indigoD, 0.28 * (1 - fly)));
  const on = t >= 10 && t < 78;
  const z = on && hit < 6 ? 1 - hit / 6 : 0;
  const [hx] = cell(s, i);
  const px = lerp(X + (on ? dir * z * 20 : 0), hx - 34, fly);
  const py = lerp(Y, 590, fly) - sin(fly * Math.PI) * 90;
  hero(v, i, px, py, { scale: lerp(2, 1.12, fly), act: t < 78 ? 'panic' : 'dead', mood: t < 10 ? 'scared' : 'dizzy', face: dir as 1 | -1, angle: fly > 0 ? fly * 9 : dir * z * 0.4, squash: -z * 0.35 });
  // 水から出た尾びれ
  const out = smooth(t / 7) * (1 - smooth((t - 78) / 12));
  if (out > 0) {
    const sw = 1.02 * cos((Math.PI * (t - 2.5)) / 15);
    c.save();
    c.translate(X, Y + 40);
    c.scale(out, out);
    c.rotate(sw * 0.62);
    const leaf = (g: number, f: string): void => {
      c.fillStyle = f;
      c.beginPath();
      c.moveTo(-17 - g, 0);
      c.quadraticCurveTo(-13 - g, -54, -8 - g, -72);
      c.quadraticCurveTo(-52 - g, -104, -62 - g, -150 - g);
      c.quadraticCurveTo(-24, -134 - g, 0, -112 - g);
      c.quadraticCurveTo(24, -134 - g, 62 + g, -150 - g);
      c.quadraticCurveTo(52 + g, -104, 8 + g, -72);
      c.quadraticCurveTo(13 + g, -54, 17 + g, 0);
      c.closePath();
      c.fill();
    };
    leaf(5, PAL.ink);
    leaf(0, PAL.paperL);
    oval(c, 2, -34, 12, 20, 0.2, PAL.michi);
    c.strokeStyle = PAL.michi;
    c.lineWidth = 5;
    c.lineCap = 'round';
    c.beginPath();
    for (const d of [-1, 1]) {
      c.moveTo(d * 9, -88);
      c.quadraticCurveTo(d * 30, -106, d * 44, -134);
      c.moveTo(d * 5, -94);
      c.lineTo(d * 14, -120);
    }
    c.stroke();
    c.restore();
    c.strokeStyle = PAL.paperL;
    c.lineWidth = 5;
    c.beginPath();
    c.ellipse(X, Y + 42, 40 + sin(t * 0.4) * 5, 11, 0, 0, TAU);
    c.stroke();
  }
  // ほほに当たった星
  if (z > 0 && on) {
    c.save();
    c.translate(px - dir * 26, py - 72);
    c.rotate(nth);
    c.scale(0.6 + z * 0.7, 0.6 + z * 0.7);
    c.fillStyle = PAL.goldL;
    c.strokeStyle = PAL.ink;
    c.lineWidth = 3;
    c.beginPath();
    for (let j = 0; j < 14; j++) c.lineTo(cos((j / 14) * TAU) * (j % 2 ? 12 : 27), sin((j / 14) * TAU) * (j % 2 ? 12 : 27));
    c.closePath();
    c.stroke();
    c.fill();
    c.restore();
  }
}

// ---------- 全体 ----------
function drawFish(v: View, f: Fish, q: Fish, n: number): void {
  const c = v.c;
  const L = SIZE[f.t];
  const jump = f.w > 0 || abs(f.x - q.x) + abs(f.y - q.y) > 40;
  const x = jump ? f.x : lerp(q.x, f.x, v.a);
  const y = jump ? f.y : lerp(q.y, f.y, v.a);
  const a = Math.atan2(f.vy, f.vx);
  const quick = f.sc > 0;
  const ph = v.time * (quick ? 26 : 9) + n * 1.7;
  const z = 0.5 + 0.5 * smooth(f.age / 24);
  c.save();
  c.globalAlpha *= smooth(f.age / 24);
  oval(c, x + 7, y + 12, L * 0.36, L * 0.17, a, fade(PAL.waterD, 0.24));
  c.translate(x, y);
  c.rotate(a);
  c.scale(z, z);
  goldfish(c, f.t, L, ph, quick ? 1.35 : 0.9);
  c.restore();
  // 逃げ疲れた魚は、汗をかいて遅くなる
  if (f.ti > 95) {
    for (const d of [-1, 1]) {
      const u = (v.time * 1.6 + d * 0.25 + 1) % 1;
      c.globalAlpha = 1 - u;
      oval(c, x + d * (12 + u * 10), y - 18 - u * 12, 3.4, 5, d * 0.5, PAL.water);
    }
    c.globalAlpha = 1;
  }
}
/** すくわれた魚: ポイの上で跳ねてから、椀へ飛ぶ */
function drawCaught(v: View, s: S, f: Fish, n: number): void {
  const c = v.c;
  const L = SIZE[f.t];
  if (f.gk < 0) return;
  if (f.w === 0) {
    const t = s.k - f.gk + v.a;
    c.save();
    c.translate(f.x, f.y - 20 * sin(min(1, t / 14) * Math.PI) - 4);
    c.rotate(Math.atan2(f.vy, f.vx) + sin(t * 1.3 + n) * 0.35);
    c.scale(1.12, 1.12);
    goldfish(c, f.t, L, t * 1.6, 1.8);
    c.restore();
    return;
  }
  const t = f.w0 - f.w + v.a;
  if (t > 24) return;
  const u = smooth(t / 24);
  for (const i of s.who) {
    if (!((f.by >> i) & 1)) continue;
    const [bx, by] = bowlAt(s, i);
    c.save();
    c.translate(lerp(f.x, bx, u), lerp(f.y - 4, by - 14, u) - sin(u * Math.PI) * 60);
    c.rotate(t * 0.4 * (bx < f.x ? -1 : 1));
    c.scale(1.1 - u * 0.6, 1.1 - u * 0.6);
    goldfish(c, f.t, L, t, 1.6);
    c.restore();
  }
}
function drawWave(v: View, p: Poi, i: number): void {
  const t = p.wt + v.a;
  if (t > 26) return;
  const c = v.c;
  const u = t / 26;
  c.save();
  c.globalAlpha *= 1 - u;
  for (const d of [0, 0.2]) {
    const r = 105 * smooth(clamp(u * 1.5 - d, 0, 1));
    if (r < 4) continue;
    for (const [w, f] of [[13, col(i).base], [6, PAL.white]] as const) {
      c.strokeStyle = f;
      c.lineWidth = w * (1 - u * 0.7);
      c.beginPath();
      c.arc(p.wx, p.wy, r, 0, TAU);
      c.stroke();
    }
  }
  // 手のひらの形。だれの波か分かる
  c.translate(p.wx, p.wy);
  c.rotate((i - 1.5) * 0.3);
  for (const [f, g] of [[PAL.paperL, 3], [col(i).base, 0]] as const) {
    oval(c, 0, 5, 15 + g, 14 + g, 0, f);
    for (let j = 0; j < 4; j++) oval(c, -11 + j * 7.4, -14 - (j === 1 || j === 2 ? 4 : 0), 4 + g, 10 + g, (j - 1.5) * 0.16, f);
    oval(c, 17, 1, 4 + g, 9 + g, 0.9, f);
  }
  c.restore();
}
const say = (v: View, t: string, y: number, a = 1): void => void text(v.c, t, BW / 2, y, { size: 26, font: 'head', align: 'center', base: 'middle', color: PAL.paperL, stroke: PAL.ink, strokeW: 5.5, alpha: a, max: 480 });

export function draw(v: View, s: S, prev: S): void {
  const c = v.c;
  const k = s.koi;
  const pk: Koi = prev.koi;
  const kj = k.st !== pk.st || abs(k.x - pk.x) > 40;
  const kx = kj ? k.x : lerp(pk.x, k.x, v.a);
  const ky = kj ? k.y : lerp(pk.y, k.y, v.a);
  backdrop(v);
  c.save();
  pool(c, 0);
  c.clip();
  glints(v);
  v.parts.draw(c, 'back');
  if (k.st === 1 || k.st === 2 || k.st === 5) {
    koiUnder(v, s, kx, ky);
    if (k.st !== 5) koiMark(v, s, kx, ky);
  }
  c.restore();
  for (const i of s.who) drawSeat(v, s, i);
  // 魚はポイの上を泳ぐ(どのポイの中にいるかが、いつも見える)
  for (const i of s.who) if (i !== v.me) drawPoi(v, s, prev, i);
  if (v.me >= 0 && s.who.includes(v.me)) drawPoi(v, s, prev, v.me);
  s.f.forEach((f, n) => f.gk < 0 && f.w === 0 && drawFish(v, f, prev.f[n], n));
  // 始めの2秒だけ、種類ごとの点を1匹ずつに添える
  if (s.k < 140 && k.st === 0)
    for (let t = 0; t < 3; t++) {
      const f = s.f.find((q) => q.t === t && q.w === 0 && q.gk < 0);
      if (f) text(c, `+${[1, 2, 4][t]}`, f.x + 6, f.y - 32, { size: 30, font: 'head', align: 'center', base: 'middle', color: SKIN[t][t === 1 ? 2 : 0], stroke: PAL.paperL, strokeW: 5, alpha: clamp((140 - s.k) / 20, 0, 1) });
    }
  if (k.st === 3) koiRide(v, s, kx, ky);
  if (k.st === 4) koiSlap(v, s, k.x, k.y);
  s.f.forEach((f, n) => drawCaught(v, s, f, n));
  for (const i of s.who) if (s.p[i].wt < 30) drawWave(v, s.p[i], i);
  if (v.me >= 0 && s.who.includes(v.me)) {
    const p = s.p[v.me];
    if (p.st < 2 && s.end === 0) mark(v, v.me, p.x, Math.max(p.y - (p.st ? 0 : 12), s.k < 200 ? 138 : 118), 46, s.k);
  }
  v.parts.draw(c, 'front');
  koiCall(v, s, kx, ky);
  drawPops(v);
  // 自分への手引き。1匹すくうまで
  if (v.me >= 0 && s.who.includes(v.me) && s.end === 0 && !v.demo) {
    const p = s.p[v.me];
    if (p.best === 0 && p.rip === 0 && s.k > 20) {
      if (p.st === 0) say(v, '指を置いて、金魚を追う', 488);
      else if (p.st === 1 && p.t > 30) say(v, 'ポイに入ったら、指をはなす!', 488);
    } else if (p.st === 3 && p.t > 24 && p.t < NEW - 14 && k.st !== 3) say(v, p.rip + p.slap < 3 ? '待つ間は、水をたたいてじゃま!' : '水をたたいてじゃま!', 488);
  }
  hudScores(v, s.who, s.score, { mood: (i) => (s.p[i].mood > 0 ? 'happy' : s.p[i].mood < 0 ? 'scared' : 'normal') });
  hudTime(v, LIMIT - s.k);
  if (k.st === 1) banner(v, k.n === 1 ? '大ごいだ!' : '大ごい、もう1匹!', k.t - 4, 84, { sub: '2人で重ねて、いっしょにすくえ', y: 130, color: PAL.gold });
}

// ---------- 音と言葉と粒 ----------
registerPart('kingyo_kami', (k, x, y, a) => {
  for (let i = 0; i < 9; i++) {
    const p = k.add('scrap', i % 3 ? PAL.paperL : SEAT_COL[((a ?? 0) & 3) as Seat].light, x + k.r(-14, 14), y + k.r(-14, 14), k.r(0.6, 1));
    k.shoot(p, k.r(0, TAU), k.r(60, 170));
    p.drag = 3;
    p.rot = k.r(0, TAU);
    p.vr = k.r(-6, 6);
    p.size = k.r(0.9, 1.6);
    p.out = 0.3;
  }
});
registerPart('kingyo_pocha', (k, x, y, a) => {
  k.ring(x, y, 46, PAL.white, 0.42, 4);
  for (let i = 0; i < 4 + (a ?? 0) * 3; i++) {
    const p = k.add('drop', i % 2 ? PAL.water : PAL.waterL, x, y, k.r(0.35, 0.55));
    k.shoot(p, k.r(0, TAU), k.r(90, 230));
    p.drag = 2.4;
    p.aim = true;
    p.size = k.r(0.6, 1.1);
    p.out = 0.14;
  }
});
registerSfx('kingyo_dip', (k) => {
  k.tone({ f: [[0, 300], [0.05, 190], [0.11, 420]], dur: 0.12, vol: 0.7 });
  k.noise({ f: 1500, q: 1, dur: 0.05, vol: 0.3 });
}, { lv: 5 });
registerSfx('kingyo_miss', (k) => {
  k.noise({ f: [[0, 900], [0.07, 2600], [0.18, 1100]], q: 0.8, dur: 0.2, vol: 0.6 });
  k.tone({ f: [[0, 420], [0.1, 260]], dur: 0.11, vol: 0.4 });
}, { lv: 5 });
// すくった数だけ、音が上へ重なる(rate で数を渡す)
registerSfx('kingyo_scoop', (k) => {
  const n = Math.max(1, Math.min(5, Math.round((k.rate - 1) / 0.05)));
  k.rate = 1;
  k.noise({ f: [[0, 800], [0.06, 3000], [0.2, 1500]], q: 0.8, dur: 0.22, vol: 0.55 });
  for (let i = 0; i < n + 1; i++) k.mallet({ f: k.deg(3 + i * 2), at: 0.03 + i * 0.055, vol: 0.8 });
}, { vary: 0 });
registerSfx('kingyo_rip', (k) => {
  k.noise({ kind: 'hp', f: [[0, 1500], [0.2, 4200]], dur: 0.22, vol: 0.9, am: [46, 0.9] });
  k.tone({ type: 'triangle', f: [[0, 520], [0.32, 130]], dur: 0.34, at: 0.1, vol: 0.7 });
}, { lv: 4 });
registerSfx('kingyo_slap', (k) => {
  k.wood({ kind: 'clap', rate: 1.15, vol: 1.3 });
  k.noise({ f: 1900, q: 0.8, dur: 0.05, vol: 0.9 });
  k.tone({ f: [[0, 760], [0.08, 300]], dur: 0.1, vol: 0.6 });
}, { gap: 0.08, vary: 0.08, lv: 1 });
registerSfx('kingyo_koi', (k) => {
  k.taiko({ kind: 'oo', rate: 0.8, vol: 1 });
  k.tone({ type: 'triangle', f: [[0, 90], [0.5, 150], [0.9, 80]], dur: 0.95, a: 0.1, env: 'swell', vol: 0.9 });
  k.noise({ kind: 'lp', f: [[0, 300], [0.5, 900], [1, 260]], dur: 1, a: 0.2, env: 'swell', vol: 0.5 });
  k.taiko({ kind: 'oo', rate: 0.9, at: 0.42, vol: 0.8 });
}, { pri: 3 });
registerSfx('kingyo_wave', (k) => {
  k.noise({ kind: 'lp', f: [[0, 2800], [0.25, 500]], dur: 0.28, vol: 0.9 });
  k.tone({ f: [[0, 260], [0.07, 120]], dur: 0.09, vol: 0.8 });
}, { lv: -3 });

/** 長い言葉が、画面の端で切れないように */
const inX = (x: number, w: number): number => clamp(x, w, BW - w);
const TILT = [-0.14, 0.1, -0.08, 0.14];
let twinAt = -9;
export function onFx(v: View, name: string, x: number, y: number, a: number, b: number): void {
  const mine = v.me === a;
  switch (name) {
    case 'kingyo_dip':
      snd(v, 'kingyo_dip', x, { who: a });
      if (mine && b) pop(v, 'にげた!', inX(x, 60), y - 58, { size: 24, life: 0.55 });
      return v.parts.emit('kingyo_pocha', x, y, 0);
    case 'kingyo_lift':
      if (b) snd(v, 'kingyo_scoop', x, { who: a, rate: 1 + min(5, b) * 0.05 });
      else snd(v, 'kingyo_miss', x, { who: a });
      return v.parts.emit('kingyo_pocha', x, y, b ? 2 : 0);
    case 'kingyo_get':
      return pop(v, `+${b}`, x + (a - 1.5) * 20, y - 24, { size: mine ? 34 : 24, color: col(a).light, edge: col(a).deep, tilt: TILT[a] });
    case 'kingyo_multi':
      if (mine) v.shake(3);
      snd(v, 'gu', x, { who: a, vol: 0.6 });
      return pop(v, `${b}匹まとめて +${b - 1}`, inX(x, 128), y < 190 ? y + 66 : y - 84, { size: mine ? 32 : 24, color: PAL.goldL, edge: col(a).deep, life: 1 });
    case 'kingyo_twin':
      // 2匹いっしょに分け合ったときも、言葉は1回だけ
      if (v.time >= twinAt && v.time - twinAt < 0.4) return;
      twinAt = v.time;
      snd(v, 'bell', x);
      return pop(v, 'ふたごだった!', inX(x, 120), y < 240 ? y + 112 : y - 126, { size: 32, color: PAL.goldL, life: 1.1 });
    case 'kingyo_rip':
      snd(v, 'kingyo_rip', x, { who: a });
      v.parts.emit('kingyo_kami', x, y, a);
      if (mine) v.shake(5);
      return pop(v, b ? '重すぎた!' : 'びりっ!', inX(x, 90), y - 40, { size: mine ? 38 : 26, color: b ? PAL.michiL : PAL.paperL, edge: b ? PAL.michiX : PAL.ink, life: 0.95, tilt: TILT[a] });
    case 'kingyo_new':
      return snd(v, 'catch', x, { who: a, vol: 0.7 });
    case 'kingyo_wave':
      snd(v, 'kingyo_wave', x, { who: a });
      return v.parts.emit('kingyo_pocha', x, y, 2);
    case 'kingyo_koi':
      snd(v, 'kingyo_koi', x);
      return v.parts.emit('kingyo_pocha', x, y, 2);
    case 'kingyo_se':
      return snd(v, b || a ? 'count_go' : 'count', x);
    case 'kingyo_heave':
      snd(v, 'rope_creak', x, { who: a });
      if (mine) v.shake(4);
      return v.parts.emit('kingyo_pocha', x, y, 1);
    case 'kingyo_ride':
      snd(v, 'fanfare', x);
      snd(v, 'splash', x);
      v.parts.emit('splash', x, y, 1.6);
      v.parts.emit('confetti', x, y - 40);
      return pop(v, 'すくえた! +5', inX(x, 160), y - 110, { size: 44, color: PAL.goldL, life: 1.5 });
    case 'kingyo_eat':
      snd(v, 'bonk', x, { who: a });
      v.parts.emit('splash', x, y, 1.2);
      return pop(v, `ぱくっ! ${b < -1 ? '−2' : '−1'}`, inX(x, 100), y - 130, { size: 38, color: PAL.michiL, edge: PAL.michiX, life: 1.1 });
    case 'kingyo_slap':
      snd(v, 'kingyo_slap', x);
      if (mine) v.shake(3);
      return pop(v, b % 2 ? 'ばちん!' : 'べちん!', x + (b % 2 ? 92 : -92), y - 30 - (b % 3) * 14, { size: 32, tilt: b % 2 ? 0.2 : -0.2, life: 0.5 });
    case 'kingyo_trick':
      snd(v, 'voice_yay1', x, { who: a });
      return pop(v, 'しめしめ +2', inX(x, 110), y, { size: 32, color: col(a).light, edge: col(a).deep, life: 1.6 });
    case 'kingyo_dive':
      snd(v, 'splash', x, { vol: 0.7 });
      return v.parts.emit('kingyo_pocha', x, y, 3);
  }
}

/** 札の絵: ポイの上で跳ねる金魚 */
export function icon(c: C2, r: number, t: number): void {
  c.save();
  c.scale(r / 100, r / 100);
  disc(c, 0, 0, 98, WATER);
  c.strokeStyle = fade(PAL.white, 0.8);
  c.lineWidth = 5;
  c.lineCap = 'round';
  c.beginPath();
  c.arc(0, 0, 84, 3.5, 4.4);
  c.stroke();
  c.strokeStyle = PAL.paperL;
  c.lineWidth = 27;
  c.beginPath();
  c.moveTo(28, 34);
  c.lineTo(58, 66);
  c.stroke();
  disc(c, -10, -6, 66, PAL.paperL);
  c.strokeStyle = PAL.michi;
  c.lineWidth = 17;
  c.beginPath();
  c.moveTo(32, 38);
  c.lineTo(58, 66);
  c.stroke();
  c.lineWidth = 11;
  c.beginPath();
  c.arc(-10, -6, 57, 0, TAU);
  c.stroke();
  c.translate(-12, -8 + sin(t * 3) * 3);
  c.rotate(-0.7);
  goldfish(c, 0, 112, t * 6, 1.1);
  c.restore();
}
