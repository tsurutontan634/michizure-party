// おさき行列の絵と音
import { drawFace, SEATS } from '../../art/hero.ts';
import type { HeroMood, HeroPose } from '../../art/hero.ts';
import { bake, hash, pattern, stamp, whenLost } from '../../art/ink.ts';
import type { PatternKind } from '../../art/ink.ts';
import { text } from '../../art/ui.ts';
import { registerSfx } from '../../audio/index.ts';
import { clamp, lerp, smooth } from '../../core/dmath.ts';
import { BH, BW } from '../../core/types.ts';
import type { Seat, View } from '../../core/types.ts';
import { PAL, SCALE, drawPops, fade, hero, hudScores, hudTime, mark, pop, seatCol, shade, snd } from '../kit.ts';
import type { Award, Outcome } from '../reg.ts';
import { BIRD, BREATH, DOUBLE, FALL, FENCE_H, FLIP, FLIPT, FLOOR, GATEW, HX, KNOCK, KNOCKT, SHOW, TOUCH } from './road.ts';
import type { S } from './road.ts';

type C2D = CanvasRenderingContext2D;
const TAU = Math.PI * 2;
/** この屋台の主役は少し大きめ(4人が横に並んで、ちょうど入る) */
const Z = SCALE * 1.18;

// ---- 焼き置き ----
let px = 0;
const cache = new Map<string, HTMLCanvasElement>();
whenLost(() => cache.clear());
function baked(v: View, key: string, w: number, h: number, f: (c: C2D) => void): HTMLCanvasElement {
  const q = Math.min(2, Math.max(1, Math.ceil(v.px * 2) / 2));
  // 見本(小さい)と本番(大きい)で焼き直さないように、細かい方に合わせておく
  if (q > px) (cache.clear(), (px = q));
  let cv = cache.get(key);
  if (!cv) cache.set(key, (cv = bake(w, h, px, f)));
  return cv;
}
const poly = (c: C2D, col: string, ...q: number[]): void => {
  c.fillStyle = col;
  c.beginPath();
  for (let i = 0; i < q.length; i += 2) c.lineTo(q[i], q[i + 1]);
  c.closePath();
  c.fill();
};
const box = (c: C2D, col: string, x: number, y: number, w: number, h: number): void => ((c.fillStyle = col), c.fillRect(x, y, w, h));

/** 空と富士。浮世絵の、上だけ濃い空 */
function sky(c: C2D): void {
  const g = c.createLinearGradient(0, 0, 0, FLOOR);
  g.addColorStop(0, '#2f5b94');
  g.addColorStop(0.2, '#6ba3bf');
  g.addColorStop(0.55, '#cfe3cf');
  g.addColorStop(1, '#fdeac4');
  c.fillStyle = g;
  c.fillRect(0, 0, BW, FLOOR);
  c.fillStyle = '#f2795c';
  c.beginPath();
  c.arc(452, 214, 34, 0, TAU);
  c.fill();
  c.fillStyle = '#7d9cc4';
  c.beginPath();
  c.moveTo(-60, 420);
  c.quadraticCurveTo(110, 340, 172, 224);
  c.lineTo(214, 224);
  c.quadraticCurveTo(290, 350, 470, 420);
  c.fill();
  c.fillStyle = PAL.paperL;
  c.beginPath();
  c.moveTo(137, 283);
  c.quadraticCurveTo(158, 252, 172, 224);
  c.lineTo(214, 224);
  c.quadraticCurveTo(230, 256, 252, 286);
  for (const [x, y] of [[236, 276], [226, 298], [212, 280], [196, 306], [182, 280], [166, 298], [154, 278]]) c.lineTo(x, y);
  c.fill();
  // すやり霞
  c.fillStyle = fade(PAL.paperL, 0.8);
  for (const [x, y, w] of [[-40, 322, 190], [60, 340, 260], [330, 300, 260], [390, 318, 200]]) {
    c.beginPath();
    c.roundRect(x, y, w, 15, 8);
    c.fill();
  }
}
/** 横につながる絵。左右の端をまたぐ物は、両側に描く */
const wrap = (w: number, x: number, r: number, f: (x: number) => void): void => {
  f(x);
  if (x - r < 0) f(x + w);
  if (x + r > w) f(x - w);
};
const FAR = 720;
function far(c: C2D): void {
  const hill = (base: number, amp: number, col: string, n: number): void => {
    c.fillStyle = col;
    c.beginPath();
    c.moveTo(0, 130);
    for (let x = 0; x <= FAR; x += 12) c.lineTo(x, base - amp * Math.sin((x / FAR) * TAU * n) - amp * 0.5 * Math.sin((x / FAR) * TAU * (n + 2) + 1));
    c.lineTo(FAR, 130);
    c.fill();
  };
  hill(48, 18, '#a9c9ae', 2);
  hill(76, 13, '#8bb795', 3);
  for (let i = 0; i < 26; i++) {
    const x = (i * FAR) / 26 + hash(i, 1) * 16;
    const s = 0.7 + hash(i, 2) * 0.5;
    wrap(FAR, x, 20, (q) => {
      for (let k = 0; k < 3; k++) poly(c, '#6f9f86', q - (15 - k * 3) * s, 112 - k * 12 * s, q + (15 - k * 3) * s, 112 - k * 12 * s, q, 92 - k * 12 * s);
    });
  }
  box(c, '#c9d49c', 0, 110, FAR, 20);
}
const MID = 960;
function pine(c: C2D, x: number, h: number, seed: number): void {
  const top = 226 - h;
  const lean = (hash(seed, 3) - 0.5) * 34;
  c.strokeStyle = '#a57f63';
  c.lineWidth = 11;
  c.lineCap = 'round';
  c.beginPath();
  c.moveTo(x, 232);
  c.quadraticCurveTo(x - lean, 226 - h * 0.5, x + lean, top + 14);
  c.stroke();
  const pad = (px0: number, py: number, w: number): void => {
    for (const [dy, col] of [[4, '#548a78'], [0, '#74a88c']] as const) {
      c.fillStyle = col;
      c.beginPath();
      c.ellipse(px0, py + dy, w, w * 0.3, 0, Math.PI, TAU);
      c.arc(px0 - w * 0.62, py + dy, w * 0.38, 0, Math.PI);
      c.arc(px0 + w * 0.6, py + dy, w * 0.4, 0, Math.PI);
      c.rect(px0 - w * 0.7, py + dy - 1, w * 1.4, w * 0.18);
      c.fill();
    }
  };
  pad(x + lean, top + 14, 42);
  pad(x + lean * 0.2 - 28, top + 48, 34);
  pad(x + lean * 0.1 + 28, top + 70, 32);
}
function tea(c: C2D, x: number, col: string, ch: string): void {
  box(c, '#d9bd92', x - 62, 158, 124, 74);
  box(c, '#8d7262', x - 50, 172, 100, 60);
  for (let i = 0; i < 4; i++) {
    box(c, col, x - 50 + i * 25.5, 170, 23.5, 27);
    if (ch[i]) text(c, ch[i], x - 38 + i * 25.5, 184, { size: 15, font: 'head', align: 'center', base: 'middle', color: PAL.paper });
  }
  box(c, '#b3907a', x - 66, 158, 8, 74);
  box(c, '#b3907a', x + 58, 158, 8, 74);
  poly(c, '#b89868', x - 84, 164, x - 44, 112, x + 44, 112, x + 84, 164);
  poly(c, '#cfb27e', x - 84, 164, x - 44, 112, x - 20, 112, x - 46, 164);
  box(c, '#927451', x - 48, 106, 96, 10);
  box(c, '#c1766a', x - 40, 218, 62, 7);
}
function mid(c: C2D): void {
  wrap(MID, 150, 90, (x) => tea(c, x, '#6f8fae', 'だんご'));
  wrap(MID, 640, 90, (x) => tea(c, x, '#c47e6e', 'おちゃ'));
  [30, 268, 342, 480, 545, 760, 838, 905].forEach((x, i) => wrap(MID, x, 90, (q) => pine(c, q, 120 + hash(i, 7) * 60, i)));
  box(c, '#b9c987', 0, 226, MID, 14);
}
const TILE = 480;
function ground(c: C2D): void {
  const h = BH - FLOOR + 6;
  box(c, '#8a5f45', 0, 6, TILE, h);
  box(c, '#77503c', 0, 74, TILE, h);
  c.fillStyle = '#a27455';
  for (let i = 0; i < 15; i++) {
    c.beginPath();
    c.ellipse(20 + ((i * 97) % (TILE - 40)), 44 + hash(i, 5) * 78, 5 + hash(i, 6) * 9, 4 + hash(i, 8) * 4, 0, 0, TAU);
    c.fill();
  }
  box(c, '#ecd2a0', 0, 5, TILE, 20);
  box(c, '#cfa873', 0, 22, TILE, 7);
  box(c, PAL.paperL, 0, 3, TILE, 3);
  c.fillStyle = '#d9b983';
  for (let i = 0; i < 9; i++) c.fillRect((i * 53 + 11) % (TILE - 26), 11 + (i % 3) * 4, 22, 2.5);
}

// ---- 門 ----
const DW = GATEW - 24;
const DH = 206;
const PAT: PatternKind[] = ['shima', 'asanoha', 'seigaiha', 'ichimatsu'];
/** 門の戸。来てほしい人の色と柄と、大きな顔 */
const door = (v: View, i: number, mood: HeroMood): HTMLCanvasElement =>
  baked(v, `戸${i}${mood}`, DW, DH, (c) => {
    const col = seatCol(i);
    box(c, col.base, 0, 0, DW, DH);
    c.fillStyle = pattern(c, PAT[i], fade(col.dark, 0.5), 1.5);
    c.fillRect(0, 0, DW, DH);
    c.strokeStyle = PAL.paperL;
    c.lineWidth = 4;
    c.strokeRect(5, 5, DW - 10, DH - 10);
    c.fillStyle = PAL.paperL;
    c.beginPath();
    c.arc(DW / 2, 104, 43, 0, TAU);
    c.fill();
    drawFace(c, i as Seat, DW / 2, 110, 34, mood);
    c.fillStyle = PAL.goldL;
    for (const y of [22, DH - 26]) for (const x of [20, DW - 20]) (c.beginPath(), c.arc(x, y, 5, 0, TAU), c.fill());
  });
const frame = (v: View, i: number): HTMLCanvasElement =>
  baked(v, `枠${i}`, 170, 262, (c) => {
    c.translate(26, 0);
    const col = seatCol(i);
    for (const x of [0, GATEW - 14]) {
      box(c, PAL.woodX, x - 1, 40, 16, 222);
      box(c, PAL.wood, x, 40, 13, 222);
      box(c, PAL.woodL, x, 40, 4, 222);
    }
    box(c, PAL.woodX, -6, 38, GATEW + 12, 18);
    box(c, PAL.wood, -6, 38, GATEW + 12, 13);
    // 屋根
    poly(c, PAL.paperL, -26, 41, -7, 1, GATEW + 7, 1, GATEW + 26, 41);
    poly(c, col.deep, -22, 38, -4, 4, GATEW + 4, 4, GATEW + 22, 38);
    poly(c, col.dark, -17, 31, -4, 6, GATEW + 4, 6, GATEW + 17, 31);
    c.strokeStyle = col.deep;
    c.lineWidth = 2.5;
    for (let q = 1; q < 9; q++) {
      c.beginPath();
      c.moveTo(-4 + (q * (GATEW + 8)) / 9, 6);
      c.lineTo(-17 + (q * (GATEW + 34)) / 9, 31);
      c.stroke();
    }
  });
function drawGate(v: View, s: S, g: number, x: number): void {
  const c = v.c;
  const o = s.$road.gates[g].o;
  const t = s.res[g] ? s.k - s.rt[g] + v.a : 0;
  const top = FLOOR - DH;
  shade(c, x + GATEW / 2, FLOOR + 6, 78, 0.2);
  const D = (cv: HTMLCanvasElement, dx: number, dy: number): void => c.drawImage(cv, dx, dy, DW, DH);
  if (s.res[g] >= 0) {
    // 開くときは、上へガラッと上がる
    const up = s.res[g] ? smooth(clamp(t / 13, 0, 1)) * 172 : 0;
    const h = g === s.g ? s.hold : 0;
    c.save();
    c.beginPath();
    c.rect(x + 12, top, DW, DH);
    c.clip();
    const ox = h ? Math.sin(h * 2.4) * 2.2 : 0;
    D(door(v, o, s.res[g] ? 'happy' : g === s.g && s.ord[0] === o ? 'normal' : 'angry'), x + 12 + ox, top - up);
    c.restore();
    c.drawImage(frame(v, o), x - 26, FLOOR - 262, 170, 262);
    return;
  }
  // こわれた。門は道の向こうへ吹っ飛び、戸は真っ二つに割れて、顔ごと飛んで行く
  if (t > 70) return;
  c.save();
  c.translate(x + GATEW / 2 + 7 * t, FLOOR - 130 - 12 * t + 0.34 * t * t);
  c.rotate(0.075 * t);
  c.drawImage(frame(v, o), -GATEW / 2 - 26, -132, 170, 262);
  c.restore();
  for (const k of [0, 1]) {
    c.save();
    c.translate(x + 12 + DW / 2 + (k ? 5.2 : 2.4) * t, top + 60 + k * 86 - (k ? 6 : 10.5) * t + 0.27 * t * t);
    c.rotate((k ? 0.09 : -0.07) * t);
    c.beginPath();
    // ぎざぎざの割れ目
    const edge = [-50, 0, -28, 14, -10, -8, 12, 14, 30, -8, 50, 6];
    for (let j = 0; j < edge.length; j += 2) c.lineTo(edge[j], edge[j + 1]);
    c.lineTo(50, k ? 130 : -130);
    c.lineTo(-50, k ? 130 : -130);
    c.closePath();
    c.clip();
    D(door(v, o, 'dizzy'), -DW / 2, -104);
    c.restore();
  }
}
/** 最後の大きな関所 */
const bigGate = (v: View): HTMLCanvasElement =>
  baked(v, '大関所', 500, 330, (c) => {
    for (const x of [44, 424]) {
      box(c, PAL.redD, x, 70, 32, 260);
      box(c, PAL.red, x, 70, 24, 260);
      box(c, PAL.woodX, x - 6, 310, 44, 20);
    }
    box(c, PAL.redD, 20, 104, 460, 30);
    box(c, PAL.red, 20, 104, 460, 22);
    poly(c, PAL.paperL, 0, 76, 44, 6, 456, 6, 500, 76);
    poly(c, PAL.indigoD, 7, 72, 48, 10, 452, 10, 493, 72);
    poly(c, PAL.indigo, 19, 60, 49, 13, 451, 13, 481, 60);
    c.strokeStyle = PAL.indigoD;
    c.lineWidth = 4;
    for (let i = 1; i < 16; i++) {
      c.beginPath();
      c.moveTo(49 + i * 25.1, 13);
      c.lineTo(19 + i * 28.9, 60);
      c.stroke();
    }
    box(c, PAL.woodX, 164, 82, 172, 62);
    box(c, PAL.paper, 170, 88, 160, 50);
    text(c, 'とうちゃく', 250, 114, { size: 29, font: 'head', align: 'center', base: 'middle', color: PAL.ink });
  });

// ---- 小物 ----
function koban(c: C2D, x: number, y: number, z: number, spin: number, d: number): void {
  c.save();
  c.translate(x, y);
  c.scale(Math.max(0.24, Math.abs(Math.cos(spin))) * z, z);
  stamp(c, '小判', -16, -21, 32, 42, d * z, (k) => {
    const e = (col: string, r: number): void => ((k.fillStyle = col), k.beginPath(), k.ellipse(0, 0, 12 + r, 17 + r, 0, 0, TAU), k.fill());
    e(PAL.paperL, 3.2);
    e(PAL.woodD, 1.2);
    e(PAL.gold, -0.6);
    k.strokeStyle = PAL.goldD;
    k.lineWidth = 2;
    for (const q of [-8, -2.5, 3, 8.5]) (k.beginPath(), k.moveTo(-6, q), k.lineTo(6, q), k.stroke());
    k.fillStyle = PAL.goldL;
    k.beginPath();
    k.ellipse(-5.5, -7, 2.4, 5, 0.5, 0, TAU);
    k.fill();
  });
  c.restore();
}
function drawPit(c: C2D, x: number, w: number, time: number): void {
  box(c, '#4b3128', x, FLOOR - 5, w, BH - FLOOR + 5);
  box(c, PAL.waterD, x + 6, FLOOR + 46, w - 12, BH);
  c.fillStyle = PAL.water;
  c.beginPath();
  c.moveTo(x + 6, BH);
  for (let q = 0; q <= 8; q++) c.lineTo(x + 6 + ((w - 12) * q) / 8, FLOOR + 48 + Math.sin(time * 3 + q * 1.9) * 3);
  c.lineTo(x + w - 6, BH);
  c.fill();
  c.strokeStyle = PAL.waterL;
  c.lineWidth = 3;
  c.stroke();
  // ふちの草。落ちる所がひと目で分かるように
  for (const k of [-1, 1]) {
    const e = k < 0 ? x : x + w;
    poly(c, PAL.paperL, e, FLOOR + 14, e + k * 20, FLOOR - 1, e + k * 8, FLOOR - 13, e - k * 3, FLOOR - 7);
    poly(c, PAL.leafD, e, FLOOR + 10, e + k * 16, FLOOR - 1, e + k * 7, FLOOR - 9, e, FLOOR - 5);
  }
}
/** 低い柵。紅白の棒の、ひと目で「跳ぶ」と分かる形 */
function drawFence(c: C2D, x: number, w: number): void {
  const y = FLOOR - FENCE_H - 4;
  for (const e of [2, 0]) {
    const k = (col: string): string => (e ? PAL.paperL : col);
    for (const q of [x - 6, x + w - 2]) box(c, k(PAL.woodD), q - e, y - 3 - e, 8 + e * 2, FENCE_H + 8 + e);
    box(c, k(PAL.red), x - 16 - e, y + 2 - e, w + 32 + e * 2, 13 + e * 2);
  }
  for (let q = x - 7; q < x + w + 12; q += 18) box(c, PAL.paperL, q, y + 2, 9, 13);
}
function drawBird(c: C2D, x: number, y: number, t: number): void {
  const f = Math.sin(t * 16);
  c.save();
  c.translate(x, y);
  c.lineJoin = 'round';
  const path = (): void => {
    c.beginPath();
    c.moveTo(-6, 0);
    c.quadraticCurveTo(-24, -20 - f * 14, -48, -f * 20);
    c.quadraticCurveTo(-28, 2, -8, 13);
    c.lineTo(10, 13);
    c.quadraticCurveTo(28, 2, 46, -f * 20);
    c.quadraticCurveTo(24, -20 - f * 14, 8, 0);
    c.closePath();
  };
  path();
  c.strokeStyle = PAL.paperL;
  c.lineWidth = 6;
  c.stroke();
  c.fillStyle = PAL.woodD;
  c.fill();
  c.fillStyle = PAL.wood;
  c.beginPath();
  c.ellipse(1, 5, 12, 11, 0, 0, TAU);
  c.fill();
  c.fillStyle = PAL.paper;
  c.beginPath();
  c.arc(5, -4, 8, 0, TAU);
  c.fill();
  poly(c, PAL.gold, 11, -6, 21, -2, 11, 1);
  c.fillStyle = PAL.ink;
  c.beginPath();
  c.arc(7, -5, 1.8, 0, TAU);
  c.fill();
  c.restore();
}

// ---- 次の門の札 ----
function board(v: View, s: S, rem: number): void {
  const g = s.g;
  const G = s.$road.gates;
  if (g >= G.length || s.show < g || s.end) return;
  const c = v.c;
  const o = G[g].o;
  const col = seatCol(o);
  const head = s.ord[0];
  const me = v.me;
  const mine = me === o;
  const ready = head === o;
  const inn = smooth(clamp((s.k - s.sk + v.a) / 9, 0, 1));
  const beat = 0.5 + 0.5 * Math.sin(v.time * (rem < 90 ? 16 : 9));
  const X = 14;
  const W = BW - 28;
  const H = 92;
  c.save();
  c.translate(0, 62 - (1 - inn) * 60);
  c.globalAlpha *= inn;
  const rr = (d: number, r: number): void => (c.beginPath(), c.roundRect(X - d, -d, W + d * 2, H + d * 2, r + d));
  if (mine && !ready) {
    rr(5 + beat * 4, 16);
    c.fillStyle = beat > 0.5 ? PAL.goldL : PAL.paperL;
    c.fill();
  }
  rr(3, 16);
  c.fillStyle = PAL.paperL;
  c.fill();
  rr(0, 16);
  c.fillStyle = col.dark;
  c.fill();
  c.save();
  c.clip();
  c.fillStyle = pattern(c, PAT[o], fade(col.base, 0.5), 1.4);
  c.fillRect(X, 0, W, H);
  // 残りの道のり
  box(c, fade(PAL.ink, 0.55), X, H - 17, W, 17);
  box(c, rem < 90 ? PAL.redL : PAL.goldL, X, H - 14, W * clamp(rem / SHOW, 0, 1), 11);
  c.restore();
  c.fillStyle = PAL.paperL;
  c.beginPath();
  c.arc(X + 48, 40, 36, 0, TAU);
  c.fill();
  drawFace(c, o as Seat, X + 48, 46, 27, ready ? 'happy' : 'angry');
  // 言葉は、見ている人ごとに変える
  const nm = v.names[o] || SEAT_OF[o];
  const [small, big] = mine ? (ready ? ['あなたの門', 'そのまま 進め!'] : ['あなたの門', 'あなた! 前へ!']) : ready ? ['よし!', `${nm}が 開ける`] : head === me ? [rem < 130 ? 'ぶつかる!' : '先頭は あなた', `${nm}を 呼べ!`] : ['つぎの門', `${nm}! 前へ!`];
  const z = !ready ? 1 + beat * 0.045 : 1;
  const nx = nextFaces(s, g);
  const mw = W - 108 - nx.length * 42;
  text(c, small, X + 98, 17, { size: 20, weight: 800, base: 'middle', color: PAL.goldL, stroke: col.deep, strokeW: 3 });
  c.save();
  c.translate(X + 98, 49);
  c.scale(z, z);
  text(c, big, 0, 0, { size: 38, font: 'head', base: 'middle', color: PAL.paperL, stroke: col.deep, strokeW: 5, max: mw });
  c.restore();
  // 続けて来る門の顔
  nx.forEach((i, n) => {
    const x = X + W - 28 - (nx.length - 1 - n) * 42;
    c.fillStyle = seatCol(i).light;
    c.beginPath();
    c.arc(x, 44, 19, 0, TAU);
    c.fill();
    drawFace(c, i as Seat, x, 47, 14);
    if (!n) text(c, '次', x, 14, { size: 20, font: 'head', align: 'center', base: 'middle', color: PAL.paperL, stroke: col.deep, strokeW: 3 });
  });
  c.restore();
}
const SEAT_OF = ['タビ', 'ミチ', 'ヅレ', 'ナサケ'];
/** 続けざまに来る門だけ、先の2つまで見せる */
function nextFaces(s: S, g: number): number[] {
  const G = s.$road.gates;
  const out: number[] = [];
  for (let q = g + 1; q < G.length && q < g + 3; q++) if (G[q].x - G[q - 1].x < 560) out.push(G[q].o);
  return out;
}

// ---- 人 ----
function person(v: View, s: S, prev: S, i: number, n: number, rem: number): void {
  const c = v.c;
  const p = s.p[i];
  const q = prev.p[i];
  // 状態が変わって飛んだときは、つながない
  const jump = Math.abs(p.x - q.x) > 40 || Math.abs(p.y - q.y) > 60;
  let x = jump ? p.x : lerp(q.x, p.x, v.a);
  const y = jump ? p.y : lerp(q.y, p.y, v.a);
  const g = s.g < s.$road.gates.length ? s.$road.gates[s.g] : null;
  const wait = g && s.show === s.g ? g.o : -1;
  const wrong = wait >= 0 && s.ord[0] !== wait && rem < 110;
  const o: Partial<HeroPose> = { face: 1, act: 'run', vx: 3.6, vy: 0, mood: 'normal' };
  if (s.end) {
    const best = Math.max(...s.who.map((j) => s.c[j]));
    const top = s.c[i] === best;
    if (s.end < 34) o.mood = 'happy';
    else Object.assign(o, { act: top ? 'cheer' : 'sad', mood: top ? 'happy' : 'sleepy', vx: 0 });
  } else if (p.st === FLIP) {
    const u = (p.t + v.a) / FLIPT;
    Object.assign(o, { act: 'jump', angle: u * TAU, mood: 'smug', vy: -4 });
  } else if (p.st === KNOCK) {
    const u = (p.t + v.a) / KNOCKT;
    Object.assign(o, { act: 'panic', angle: -u * TAU * 1.5, mood: 'dizzy' });
  } else if (p.st === FALL) {
    if (p.t > 16) return;
    Object.assign(o, { act: 'panic', mood: 'scared', angle: p.t * 0.06 });
  } else if (p.st === BIRD) {
    drawBird(c, x, y - 98, v.time);
    Object.assign(o, { act: 'hang', mood: 'sleepy' });
  } else if (!p.on) Object.assign(o, { act: p.vy < 0 ? 'jump' : 'fall', vy: p.vy });
  else if (s.hold) {
    // 門に「ぐぐっ」。先頭が押し、後ろは玉突きになる
    const h = smooth(clamp((s.hold + v.a) / 9, 0, 1));
    x += n * 11 * h + (n ? 0 : 4 * h);
    Object.assign(o, { act: 'push', squash: -0.42 * h, mood: n ? 'scared' : 'angry' });
  } else if (wrong && n === 0) Object.assign(o, { act: 'panic', mood: 'scared' });
  else if (wrong && i !== wait) o.mood = 'smug';
  if (p.dz && !s.end && p.st !== KNOCK) o.mood = 'dizzy';
  if (i === wait && s.ord[0] !== i && p.st < FALL && !s.end) o.aura = Math.sin(v.time * 12) > 0 ? PAL.goldL : seatCol(i).light;
  if (y <= FLOOR + 1 && p.st !== FALL && !(p.st <= FLIP && onPit(s, s.cam + x))) shade(c, x, FLOOR + 4, clamp(24 - (FLOOR - y) * 0.08, 10, 24));
  if (v.me === i && !s.end && y <= FLOOR + 1 && !onPit(s, s.cam + x)) {
    // 自分の足もとの輪。列が入れかわっても、見失わないように
    for (const [col, w] of [[PAL.paperL, 7], [seatCol(i).base, 3.5]] as const) {
      c.strokeStyle = col;
      c.lineWidth = w;
      c.beginPath();
      c.ellipse(x, FLOOR + 5, 33, 8, 0, 0, TAU);
      c.stroke();
    }
  }
  hero(v, i, x, y, { scale: Z, ...o });
  mark(v, i, x, y, 92, s.k);
  // 息が整うまでの、小さな輪(自分だけ)。閉じる前に前へ出ると、小判を落とす
  if (v.me === i && p.br > 0 && p.st !== FLIP && !s.end) {
    c.lineWidth = 5;
    for (const [col, to] of [[PAL.ink, 1], [p.br > BREATH / 2 ? PAL.michiL : PAL.goldL, 1 - p.br / BREATH]] as const) {
      c.strokeStyle = col;
      c.beginPath();
      c.arc(x, y - 104, 15, -TAU / 4, -TAU / 4 + TAU * to);
      c.stroke();
    }
  }
}
const onPit = (s: S, wx: number): boolean => {
  const o = s.$road.obs;
  for (let j = s.oi; j < o.length && o[j].x < wx; j++) if (o[j].pit && wx < o[j].x + o[j].w) return true;
  return false;
};

export function draw(v: View, s: S, prev: S): void {
  const c = v.c;
  const cam = lerp(prev.cam, s.cam, v.a);
  const R = s.$road;
  // ---- 街道 ----
  c.drawImage(baked(v, '空', BW, FLOOR, sky), 0, 0, BW, FLOOR);
  const roll = (cv: HTMLCanvasElement, w: number, h: number, y: number, k: number): void => {
    let x = -((cam * k) % w);
    for (; x < BW; x += w) c.drawImage(cv, x, y, w, h);
  };
  roll(baked(v, '遠', FAR, 130, far), FAR, 130, FLOOR - 176, 0.1);
  roll(baked(v, '中', MID, 240, mid), MID, 240, FLOOR - 236, 0.42);
  box(c, fade('#fdeac4', 0.3), 0, FLOOR - 236, BW, 236); // 遠くをかすませて、走る人を目立たせる
  roll(baked(v, '地', TILE, BH - FLOOR + 6, ground), TILE, BH - FLOOR + 6, FLOOR - 6, 1);
  for (const o of R.obs) if (o.pit && o.x < cam + BW + 30 && o.x + o.w > cam - 30) drawPit(c, o.x - cam, o.w, v.time);
  const left = s.T - s.k;
  // 「先頭」の場所を、地面に書いておく
  if (!s.end && !onPit(s, s.cam + HX - 34) && !onPit(s, s.cam + HX + 34) && !onPit(s, s.cam + HX)) {
    const y = FLOOR + 47;
    poly(c, PAL.goldL, HX - 11, y - 2, HX, y - 17, HX + 11, y - 2);
    text(c, '先頭', HX, y + 16, { size: 25, font: 'head', align: 'center', base: 'middle', color: PAL.goldL, stroke: PAL.woodX, strokeW: 4 });
  }
  if (left < 300) c.drawImage(bigGate(v), R.end + 58 - cam - 250, FLOOR - 330, 500, 330);
  R.gates.forEach((g, n) => {
    const x = g.x - cam;
    if (x < BW + 60 && x > -320) drawGate(v, s, n, x);
  });
  v.parts.draw(c, 'back');
  for (const o of R.obs) if (!o.pit && o.x < cam + BW + 30 && o.x + o.w > cam - 30) drawFence(c, o.x - cam, o.w);
  // ---- 小判 ----
  const z = left <= DOUBLE && !s.end ? 1.22 : 1;
  for (let j = s.ci; j < R.coins.length && R.coins[j].x < cam + BW + 30; j++) {
    const q = R.coins[j];
    if (!s.got[j]) koban(c, q.x - cam, FLOOR - 26 - q.h + Math.sin(v.time * 4 + j) * 2, z, z > 1 ? v.time * 5 + j * 0.5 : 0.35, v.px);
  }
  // ---- 人。後ろの人から描き、自分はいつも手前 ----
  const rem = s.g < R.gates.length ? (R.gates[s.g].x - TOUCH - HX - cam) / (s.v || 3.6) : 999;
  for (let n = s.ord.length - 1; n >= 0; n--) if (s.ord[n] !== v.me && s.p[s.ord[n]].st !== KNOCK) person(v, s, prev, s.ord[n], n, rem);
  if (v.me >= 0 && s.ord.includes(v.me) && s.p[v.me].st !== KNOCK) person(v, s, prev, v.me, s.ord.indexOf(v.me), rem);
  s.ord.forEach((i, n) => s.p[i].st === KNOCK && person(v, s, prev, i, n, rem));
  for (const d of s.drop) {
    const u = clamp((d.t + v.a) / 24, 0, 1);
    koban(c, d.x0 + (d.x - d.x0) * u - cam, d.y0 + (FLOOR - 24 - d.y0) * u - 4 * 95 * u * (1 - u), 1, u < 1 ? v.time * 18 : 0.35, v.px);
  }
  v.parts.draw(c, 'front');
  drawPops(v);
  // 得た枚数を、頭の上で数え上げる
  for (const i of s.who) {
    const f = s.k - s.cf[i] + v.a;
    if (f > 40 || s.end || s.p[i].st === FALL) continue;
    const big = s.cn[i] > 2 ? 38 : 27;
    text(c, `+${s.cn[i]}`, s.p[i].x + 4, s.p[i].y - (i === v.me ? 128 : 106) - Math.min(8, f), { size: big * (1 + 0.35 * Math.max(0, 1 - f / 7)), font: 'head', align: 'center', base: 'middle', color: PAL.goldL, stroke: PAL.woodX, strokeW: 5, alpha: clamp((40 - f) / 10, 0, 1) });
  }
  // ---- 表示 ----
  board(v, s, rem);
  if (s.end > 34) for (const i of s.who) text(c, `${s.c[i]}枚`, s.p[i].x, FLOOR - (i === v.me ? 128 : 106), { size: 30, font: 'head', align: 'center', base: 'middle', color: PAL.goldL, stroke: PAL.woodX, strokeW: 5, alpha: clamp((s.end - 34) / 8, 0, 1) });
  hudScores(v, s.who, s.c, { mood: (i) => (s.p[i].st === FALL || s.p[i].dz ? 'dizzy' : 'normal') });
  hudTime(v, left);
  if (left <= DOUBLE && !s.end) text(c, '小判2倍', BW - 16, 172, { size: 25, font: 'head', align: 'right', base: 'middle', color: PAL.goldL, stroke: PAL.redD, strokeW: 4 });
}

// ---- 音 ----
registerSfx('gyoretsu_flip', (k) => {
  k.noise({ f: [[0, 700], [0.09, 3000], [0.24, 1000]], q: 1.5, dur: 0.25, a: 0.06, vol: 0.8 });
  k.voice({ say: [{ v: 'o', ms: 60 }, { v: 'a', ms: 50 }, { v: 'i', ms: 90 }], pitch: [[0, 360], [0.5, 560], [1, 470]], size: 0.72, vol: 0.6 });
}, { gap: 0.06 });
registerSfx('gyoretsu_coin', (k) => {
  const n = Math.min(k.n, 7);
  k.mallet({ kind: 'tekkin', f: k.deg(5 + n), vol: 0.75 });
  k.bell({ kind: 'chiki', rate: 1.3, at: 0.02, vol: 0.35 });
}, { vary: 0, gap: 0.04, chain: 0.6, lv: -4 });
registerSfx('gyoretsu_gon', (k) => {
  k.taiko({ kind: 'oo', vol: 1 });
  k.bell({ kind: 'gong', rate: 1.3, vol: 0.75 });
  k.wood({ kind: 'knock', rate: 0.6, vol: 1 });
  k.boing({ f: 240, to: 130, dur: 0.5, depth: 0.3, wob: [12, 26], bright: 1.4, at: 0.09, vol: 0.7 });
}, { pri: 3, dip: [0.6, 0.4], gap: 0.1 });
registerSfx('gyoretsu_open', (k) => {
  k.noise({ f: [[0, 500], [0.18, 1300]], q: 1.1, am: [30, 0.8], dur: 0.2, vol: 0.7 });
  k.wood({ kind: 'hyoshi', at: 0.17, vol: 0.8 });
  [2, 4, 7].forEach((d, i) => k.pluck({ kind: 'koto', f: k.deg(d), at: 0.05 + i * 0.06, vol: 0.7, rev: 0.2 }));
}, { vary: 0, pri: 2 });
registerSfx('gyoretsu_call', (k) => {
  // 「あなたの門」。自分の端末でだけ鳴る
  [0, 0.13].forEach((at, i) => (k.taiko({ kind: 'pon', rate: 1.2 + i * 0.2, at, vol: 0.8 }), k.mallet({ kind: 'tekkin', f: k.deg(4 + i * 3), at, vol: 0.8 })));
}, { vary: 0, pri: 3, lv: 1 });

let firstAt = -9;
export function onFx(v: View, name: string, x: number, y: number, a: number, b: number): void {
  const who = a;
  const nm = v.names[b] || SEAT_OF[b];
  switch (name) {
    case 'gyoretsu_osaki':
      snd(v, 'gyoretsu_flip', x, { who });
      pop(v, b ? 'はいよ!' : 'おさき!', x + 30, y - 34, { color: seatCol(a).light, edge: seatCol(a).deep, size: 27, life: 0.6 });
      break;
    case 'gyoretsu_first':
      if (v.me !== a || Math.abs(v.time - firstAt) < 0.9) return; // 連打しても、言葉は重ねない
      firstAt = v.time;
      snd(v, 'ui_error', x, { who, vol: 0.6 });
      pop(v, 'もう先頭!', x, y - 14, { size: 24 });
      break;
    case 'gyoretsu_drop':
      snd(v, 'letgo', x, { who });
      if (v.me === a) pop(v, `息切れ! −${b}`, Math.min(x, 140), FLOOR + 62, { size: 27, color: PAL.goldL, edge: PAL.redD, life: 1 }); // 足もとの土の上。頭の上は「おさき!」や枚数で混み合う
      break;
    case 'gyoretsu_jump':
      snd(v, a === 1 || a === 0 ? 'jump0' : 'jump1', x, { who, vol: 0.8 });
      v.parts.emit('jump', x, y);
      break;
    case 'gyoretsu_land':
      v.parts.emit('land', x, y, 0.4);
      break;
    case 'gyoretsu_flop':
      snd(v, 'land_hard', x, { who });
      v.parts.emit('dust', x, y, 26);
      break;
    case 'gyoretsu_coin':
      snd(v, 'gyoretsu_coin', x, { who });
      v.parts.emit('sparkle', x, y, 16);
      break;
    case 'gyoretsu_next':
      if (v.me === a) snd(v, 'gyoretsu_call', x, { who });
      break;
    case 'gyoretsu_touch':
      snd(v, 'brace', x, { who });
      break;
    case 'gyoretsu_open':
      snd(v, 'gyoretsu_open', x);
      if (!b) return;
      v.parts.emit('confetti', x + 50, y - 70, 50);
      pop(v, v.me === a ? '開いた!' : 'ありがと!', x + 44, y - 158, { color: seatCol(a).light, edge: seatCol(a).deep, size: 34, life: 0.9 });
      break;
    case 'gyoretsu_gon':
      snd(v, 'gyoretsu_gon', x);
      v.parts.emit('star', x - 10, y + 40, 7);
      v.parts.emit('break', x + 50, y + 20, 1, 90);
      pop(v, 'ゴン!', x - 24, FLOOR - 196, { size: 54, color: PAL.goldL, edge: PAL.redD, tilt: -0.14, life: 0.85 });
      // だれのせいかを、はっきりさせる
      pop(v, `${nm}、来ず!`, 376, FLOOR - 300, { size: 33, color: seatCol(b).light, edge: seatCol(b).deep, life: 1.25, tilt: 0.05 });
      if (v.me === a) v.shake(8);
      break;
    case 'gyoretsu_trip':
      snd(v, 'bonk', x, { who });
      v.parts.emit('star', x, y, 4);
      pop(v, 'すてん!', x, y - 50, { size: 28 });
      if (v.me === a) v.shake(5);
      break;
    case 'gyoretsu_fall':
      snd(v, 'splash', x, { who });
      v.parts.emit('splash', x, y);
      pop(v, 'ぼちゃん', Math.max(78, x), y - 70, { color: PAL.waterL, size: 29 });
      if (v.me === a) v.shake(6);
      break;
    case 'gyoretsu_bird':
      snd(v, 'voice_wow1', x, { who, vol: 0.5 });
      break;
    case 'gyoretsu_double':
      snd(v, 'drum_roll', x);
      pop(v, '小判 2倍!', 160, 262, { size: 44, color: PAL.goldL, edge: PAL.redD, life: 1.3 });
      break;
    case 'gyoretsu_goal':
      snd(v, 'goal', x);
      v.parts.emit('confetti', 270, 150, 460, 1);
      break;
  }
}

/** 結果の一言。1人1つ */
export function awards(s: S, _o: Outcome): Award[] {
  const out: Award[] = [];
  const most = (a: number[], min: number, name: string, why: (n: number) => string): void => {
    let w = -1;
    for (const i of s.who) if (a[i] >= min && !out.some((q) => q.who === i) && (w < 0 || a[i] > a[w])) w = i;
    if (w >= 0) out.push({ who: w, name, why: why(a[w]) });
  };
  most(s.nGon, 2, '石頭', (n) => `門に顔から${n}回`);
  most(s.nMiss, 2, 'るす番', (n) => `呼ばれても${n}回来なかった`);
  most(s.nFall, 3, '水もしたたる', (n) => `${n}回も落ちたり転んだり`);
  most(s.nSaki, 9, 'お先に失礼', (n) => `${n}回も割りこんだ`);
  most(s.nOpen, 3, '門番の友', (n) => `${n}回、顔だけで通った`);
  return out;
}

/** 札の絵: 門の顔と、頭の上を跳び越える人 */
export function icon(c: C2D, r: number, t: number): void {
  c.save();
  c.scale(r / 100, r / 100);
  c.beginPath();
  c.arc(0, 0, 96, 0, TAU);
  c.clip();
  box(c, '#9fd0d8', -100, -100, 200, 200);
  box(c, '#fbe6bd', -100, 8, 200, 60);
  box(c, '#c9995f', -100, 56, 200, 60);
  box(c, PAL.paperL, -100, 54, 200, 4);
  const col = seatCol(SEATS[1]);
  box(c, PAL.paperL, 14, -66, 96, 124);
  box(c, col.base, 20, -58, 90, 116);
  c.fillStyle = pattern(c, 'asanoha', fade(col.dark, 0.5), 1.5);
  c.fillRect(20, -58, 90, 116);
  poly(c, PAL.paperL, 0, -54, 24, -92, 130, -92, 130, -54);
  poly(c, col.deep, 6, -58, 27, -88, 130, -88, 130, -58);
  c.fillStyle = PAL.paperL;
  c.beginPath();
  c.arc(58, 0, 34, 0, TAU);
  c.fill();
  drawFace(c, 1, 56, 5, 25, 'angry');
  // 後ろから先頭へ、頭の上を跳び越える
  for (const [col, w] of [[PAL.woodX, 13], [PAL.goldL, 7]] as const) {
    c.strokeStyle = col;
    c.lineWidth = w;
    c.lineCap = c.lineJoin = 'round';
    c.beginPath();
    c.arc(-42, 28, 66, -2.75, -0.5);
    c.moveTo(-3, -11);
    c.lineTo(17, -3);
    c.lineTo(17, -25);
    c.stroke();
  }
  drawFace(c, 2, -22, 36, 21, 'scared');
  drawFace(c, 0, -68, 36, 21, 'normal');
  c.save();
  c.translate(-42, -40 + Math.sin(t * 5) * 3);
  c.rotate(-0.25);
  drawFace(c, 1, 0, 0, 26, 'happy');
  c.restore();
  c.restore();
}
