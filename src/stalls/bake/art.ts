// 化け合戦の絵: 同じお面・同じゆかたの紙人形と、やぐら。どれも1回だけ描いて使い回す(盤面からは使わない)
import { drawFace } from '../../art/hero.ts';
import type { HeroMood } from '../../art/hero.ts';
import { PAL, bake, fade, hash, whenLost } from '../../art/ink.ts';
import { text } from '../../art/ui.ts';
import type { Seat } from '../../core/types.ts';
import { FLOOR, LX, LY } from './board.ts';

type C2D = CanvasRenderingContext2D;
type P2 = readonly [number, number];
const TAU = Math.PI * 2;
/** 1コマの広さと、足もとの位置 */
const CW = 96;
const CH = 92;
const OX = 48;
const OY = 84;

// ---- からだ ----
/** 手の先(左・右)、足の先(左・右)、すその揺れ、体の傾き */
interface Pose { a: P2; b: P2; f: P2; g: P2; lean?: number; low?: number }
const POSES: readonly Pose[] = [
  // 0〜3 盆踊り: 右へかざす・手を打つ・左へかざす・手を打つ
  { a: [4, -58], b: [27, -56], f: [-6, 0], g: [9, -4], lean: 0.05 },
  { a: [-3, -31], b: [4, -31], f: [-6, 0], g: [6, 0] },
  { a: [-27, -56], b: [-4, -58], f: [-9, -4], g: [6, 0], lean: -0.05 },
  { a: [-3, -31], b: [4, -31], f: [-6, 0], g: [6, 0], low: 2 },
  // 4〜7 歩く
  { a: [-15, -24], b: [15, -30], f: [-10, -1], g: [10, 0], lean: 0.04 },
  { a: [-12, -20], b: [11, -21], f: [-2, 0], g: [3, -4] },
  { a: [-17, -30], b: [13, -24], f: [9, 0], g: [-10, -1], lean: 0.04 },
  { a: [-11, -21], b: [12, -20], f: [3, 0], g: [-2, -4] },
  // 8 しゃがむ 9 上がる 10 落ちる 11 しりもち
  { a: [-19, -14], b: [19, -14], f: [-9, 0], g: [9, 0], low: 9 },
  { a: [-15, -60], b: [15, -62], f: [-6, 3], g: [5, 5] },
  { a: [-28, -44], b: [28, -44], f: [-9, -3], g: [10, -5] },
  { a: [-23, -7], b: [23, -7], f: [-16, -3], g: [18, -3], low: 13 },
];
export const POSE = { dance: 0, walk: 4, crouch: 8, up: 9, down: 10, sit: 11 } as const;
/** 肩の高さ(頭を置く所) */
export const neckOf = (n: number): number => -42 + (POSES[n].low ?? 0);
export const leanOf = (n: number): number => POSES[n].lean ?? 0;

function sleeve(c: C2D, x: number, y: number, h: P2): void {
  const mx = (x + h[0]) / 2 + (h[0] < x ? -3 : 3);
  const my = (y + h[1]) / 2 + 3;
  c.beginPath();
  c.moveTo(x, y);
  c.quadraticCurveTo(mx, my, h[0], h[1]);
}
function robe(c: C2D, low: number): void {
  c.beginPath();
  c.moveTo(-9, -41 + low);
  c.quadraticCurveTo(0, -45 + low, 9, -41 + low);
  c.quadraticCurveTo(13, -24 + low, 13.5, -6);
  c.quadraticCurveTo(0, -3, -13.5, -6);
  c.quadraticCurveTo(-13, -24 + low, -9, -41 + low);
  c.closePath();
}
function drawBody(c: C2D, p: Pose): void {
  const low = p.low ?? 0;
  c.lineCap = 'round';
  c.lineJoin = 'round';
  c.save();
  c.rotate(p.lean ?? 0);
  // 台紙(白いふち)
  c.strokeStyle = PAL.paperL;
  for (const [f, w] of [[p.f, -5], [p.g, 5]] as const) {
    c.lineWidth = 13;
    c.beginPath();
    c.moveTo(w, -9);
    c.lineTo(f[0], f[1] - 3);
    c.stroke();
  }
  c.lineWidth = 18;
  for (const [h, x] of [[p.a, -9], [p.b, 9]] as const) sleeve(c, x, -36 + low, h), c.stroke();
  robe(c, low);
  c.lineWidth = 5.5;
  c.stroke();
  // 足とぞうり
  for (const [f, w] of [[p.f, -5], [p.g, 5]] as const) {
    c.strokeStyle = '#e0a878';
    c.lineWidth = 6;
    c.beginPath();
    c.moveTo(w, -9);
    c.lineTo(f[0], f[1] - 4);
    c.stroke();
    c.strokeStyle = PAL.woodX;
    c.lineWidth = 3.6;
    c.beginPath();
    c.moveTo(f[0] - 4, f[1] - 1.5);
    c.lineTo(f[0] + 5, f[1] - 1.5);
    c.stroke();
  }
  // 白地に藍のゆかた
  robe(c, low);
  c.fillStyle = '#e9eef6';
  c.fill();
  c.save();
  c.clip();
  c.fillStyle = '#b9c7e2';
  c.fillRect(5, -46, 12, 46);
  c.fillStyle = PAL.indigo;
  for (let y = 0; y < 5; y++) for (let x = 0; x < 5; x++) {
    c.beginPath();
    c.arc(-12 + x * 6 + (y & 1) * 3, -37 + low + y * 8, 1.7, 0, TAU);
    c.fill();
  }
  c.fillRect(-16, -10, 32, 7);
  c.fillStyle = PAL.michi;
  c.fillRect(-16, -26 + low, 32, 7.5);
  c.fillStyle = PAL.michiD;
  c.fillRect(-16, -20.5 + low, 32, 2);
  c.restore();
  // えり
  c.strokeStyle = PAL.indigo;
  c.lineWidth = 3;
  c.beginPath();
  c.moveTo(-5, -42 + low);
  c.lineTo(1.5, -31 + low);
  c.lineTo(6, -42 + low);
  c.stroke();
  // そでと手
  for (const [h, x] of [[p.a, -9], [p.b, 9]] as const) {
    c.strokeStyle = PAL.indigo;
    c.lineWidth = 12.5;
    sleeve(c, x, -36 + low, h);
    c.stroke();
    const e: P2 = [x + (h[0] - x) * 0.8, -36 + low + (h[1] + 36 - low) * 0.8];
    c.strokeStyle = '#e9eef6';
    c.lineWidth = 10;
    sleeve(c, x, -36 + low, e);
    c.stroke();
    c.fillStyle = '#f0bd8c';
    c.beginPath();
    c.arc(h[0], h[1], 4.6, 0, TAU);
    c.fill();
  }
  c.restore();
}
// ---- 頭 ----
/** ほっかむり。(0,0) が顔のまん中 */
function hood(c: C2D, face: string): void {
  const shape = (): void => {
    c.beginPath();
    c.moveTo(-1, -19);
    c.bezierCurveTo(13, -20, 19, -9, 17.5, 2);
    c.bezierCurveTo(16.5, 12, 8, 17, 0, 17);
    c.bezierCurveTo(-8, 17, -16.5, 12, -17.5, 2);
    c.bezierCurveTo(-19, -9, -13, -19, -1, -19);
    c.closePath();
  };
  c.lineJoin = 'round';
  shape();
  c.strokeStyle = PAL.paperL;
  c.lineWidth = 5.5;
  c.stroke();
  c.fillStyle = PAL.indigo;
  c.fill();
  c.save();
  c.clip();
  c.fillStyle = PAL.indigoD;
  c.beginPath();
  c.ellipse(12, 6, 11, 22, 0.3, 0, TAU);
  c.fill();
  c.fillStyle = '#dfe8f7';
  for (const [x, y] of [[-11, -10], [-3, -15.5], [6, -15.5], [13, -9], [-15.5, 0], [16, 1], [-13, 9], [13, 10]] as const) {
    c.beginPath();
    c.arc(x, y, 1.9, 0, TAU);
    c.fill();
  }
  c.restore();
  // あごの結び目
  c.fillStyle = PAL.indigoL;
  c.strokeStyle = PAL.paperL;
  c.lineWidth = 1.4;
  for (const s of [-1, 1]) {
    c.beginPath();
    c.moveTo(0, 14);
    c.lineTo(s * 9, 11.5);
    c.lineTo(s * 8, 19);
    c.closePath();
    c.fill();
    c.stroke();
  }
  c.fillStyle = face;
  c.beginPath();
  c.ellipse(1, -0.5, 12.6, 13.2, 0, 0, TAU);
  c.fill();
}
/** ひょっとこの面だけ。飛んでいくときにも使う */
function hyottoko(c: C2D): void {
  c.save();
  c.beginPath();
  c.ellipse(1, -0.5, 12.6, 13.2, 0, 0, TAU);
  c.clip();
  c.fillStyle = '#f6cf9f';
  c.fillRect(-14, -16, 30, 32);
  c.fillStyle = '#dfa673';
  c.beginPath();
  c.ellipse(12, 8, 8, 15, 0.5, 0, TAU);
  c.fill();
  c.fillStyle = '#f08a72';
  for (const x of [-7.5, 9]) {
    c.beginPath();
    c.ellipse(x, 4, 3.4, 2.7, 0, 0, TAU);
    c.fill();
  }
  c.restore();
  // 目(片方は細め)、上がり眉
  c.fillStyle = PAL.paperL;
  c.beginPath();
  c.arc(-4.4, -3, 4, 0, TAU);
  c.fill();
  c.fillStyle = PAL.ink;
  c.beginPath();
  c.arc(-3.6, -2.8, 2.1, 0, TAU);
  c.fill();
  c.strokeStyle = PAL.ink;
  c.lineCap = 'round';
  c.lineWidth = 2.1;
  c.beginPath();
  c.arc(7, -1.4, 3.3, Math.PI * 1.1, Math.PI * 1.95);
  c.moveTo(-8.5, -8.6);
  c.quadraticCurveTo(-4.5, -11.6, -1.2, -8.6);
  c.moveTo(4, -8.8);
  c.quadraticCurveTo(7.5, -12, 11, -9);
  c.stroke();
  // とがった口
  c.fillStyle = '#e39a63';
  c.beginPath();
  c.moveTo(-1.5, 4.4);
  c.quadraticCurveTo(6, 2.6, 13.6, 5.4);
  c.lineTo(12.4, 11.8);
  c.quadraticCurveTo(5, 12.4, -1, 10);
  c.closePath();
  c.fill();
  c.fillStyle = PAL.red;
  c.beginPath();
  c.ellipse(13, 8.6, 2.9, 4, 0.18, 0, TAU);
  c.fill();
  c.fillStyle = PAL.woodX;
  c.beginPath();
  c.ellipse(13.4, 8.7, 1.4, 2.2, 0.18, 0, TAU);
  c.fill();
}
/** へのへのもへじ。人形の素顔 */
function henohe(c: C2D): void {
  const o = { font: 'head', align: 'center', base: 'middle', color: PAL.ink } as const;
  text(c, 'へ', -4.6, -8, { ...o, size: 9 });
  text(c, 'へ', 6.8, -8, { ...o, size: 9 });
  text(c, 'の', -4.4, -2.2, { ...o, size: 9 });
  text(c, 'の', 6.6, -2.2, { ...o, size: 9 });
  text(c, 'も', 1.2, 3, { ...o, size: 8.5 });
  text(c, 'へ', 1, 8.6, { ...o, size: 11 });
}

// ---- 焼き置き ----
let atlas: HTMLCanvasElement | null = null;
let atlasK = 0;
let yagura: HTMLCanvasElement | null = null;
let yaguraK = 0;
whenLost(() => void (atlas = yagura = null));
const COLS = 8;
/** 頭のコマ: 面をかぶった頭・人形の素顔・面だけ・ほっかむりだけ */
const HEADS = ['mask', 'doll', 'loose', 'hood'] as const;
export type HeadKind = (typeof HEADS)[number];
function sheet(px: number): HTMLCanvasElement {
  const k = Math.min(2.6, Math.max(1, px * 1.15));
  if (atlas && atlasK > k - 0.05) return atlas; // 細かい方があれば使い回す(札の絵と盤面で、交互に焼き直さない)
  atlasK = k;
  // この屋台で初めて出る漢字の書体を、出番の前に取り寄せておく
  void document.fonts?.load('20px "Dela Gothic One"', '人形金団子丸見').catch(() => {});
  return (atlas = bake(CW * COLS, CH * 2, k, (c) => {
    POSES.forEach((p, i) => {
      c.save();
      c.translate((i % COLS) * CW + OX, Math.floor(i / COLS) * CH + OY);
      drawBody(c, p);
      c.restore();
    });
    HEADS.forEach((h, n) => {
      const i = POSES.length + n;
      c.save();
      c.translate((i % COLS) * CW + CW / 2, Math.floor(i / COLS) * CH + CH / 2);
      c.scale(1.6, 1.6); // 飛ぶ面や、大きく出す素顔のために、細かめに
      if (h === 'loose') {
        c.beginPath();
        c.ellipse(1, -0.5, 14.8, 15.4, 0, 0, TAU);
        c.fillStyle = PAL.paperL;
        c.fill();
        hyottoko(c);
      } else {
        hood(c, h === 'doll' ? '#f4e3bd' : PAL.ink);
        if (h === 'mask') hyottoko(c);
        if (h === 'doll') henohe(c);
      }
      c.restore();
    });
  }));
}
function cell(c: C2D, px: number, i: number, x: number, y: number, w: number, h: number): void {
  const a = sheet(px);
  const q = a.width / (CW * COLS);
  c.drawImage(a, (i % COLS) * CW * q, Math.floor(i / COLS) * CH * q, CW * q, CH * q, x, y, w, h);
}
/** からだを描く。原点が足もと */
export const bodyCell = (c: C2D, px: number, pose: number): void => cell(c, px, pose, -OX, -OY, CW, CH);
/** 頭を描く。原点が顔のまん中 */
export const headCell = (c: C2D, px: number, kind: HeadKind, z = 1): void => {
  const w = (CW / 1.6) * z;
  const h = (CH / 1.6) * z;
  cell(c, px, POSES.length + HEADS.indexOf(kind), -w / 2, -h / 2, w, h);
};
const BALLS = ['#ff9eb0', '#fffaf0', '#a5d65c'] as const;
/** 三色団子。(0,0) がまん中の玉。gold なら金の団子 */
export function dango(c: C2D, r: number, gold = false): void {
  c.lineCap = 'round';
  const line = (col: string, w: number): void => {
    c.strokeStyle = col;
    c.lineWidth = w;
    c.beginPath();
    c.moveTo(0, -r * 2.9);
    c.lineTo(0, r * 3.6);
    c.stroke();
  };
  line(PAL.paperL, r * 0.75);
  c.fillStyle = PAL.paperL;
  for (let i = -1; i < 2; i++) (c.beginPath(), c.arc(0, i * r * 1.75, r * 1.24, 0, TAU), c.fill());
  line(PAL.woodL, r * 0.3);
  for (let i = -1; i < 2; i++) {
    const y = i * r * 1.75;
    c.fillStyle = gold ? PAL.goldD : ['#e0708c', '#d9cdb8', '#74a83c'][i + 1];
    c.beginPath();
    c.arc(0, y, r, 0, TAU);
    c.fill();
    c.fillStyle = gold ? PAL.gold : BALLS[i + 1];
    c.beginPath();
    c.arc(-r * 0.13, y - r * 0.15, r * 0.84, 0, TAU);
    c.fill();
    c.fillStyle = gold ? PAL.goldL : PAL.white;
    c.beginPath();
    c.ellipse(-r * 0.4, y - r * 0.42, r * 0.28, r * 0.18, -0.6, 0, TAU);
    c.fill();
  }
}
/** 見せ場の顔: 口いっぱいに団子をつめた本人。r は顔の半径 */
export function stuffed(c: C2D, who: Seat, r: number, col: { base: string; dark: string; light: string }, wob: number, mood: HeroMood = 'dizzy'): void {
  drawFace(c, who, 0, 0, r, mood);
  // ふくらんだほお
  for (const s of [-1, 1]) {
    const x = s * r * 0.78;
    const y = r * 0.4;
    const q = r * (0.5 + 0.04 * Math.sin(wob + s));
    c.fillStyle = col.dark;
    c.beginPath();
    c.arc(x, y, q, 0, TAU);
    c.fill();
    c.fillStyle = col.base;
    c.beginPath();
    c.arc(x - r * 0.04, y - r * 0.06, q * 0.92, 0, TAU);
    c.fill();
    c.fillStyle = fade(PAL.redL, 0.6);
    c.beginPath();
    c.ellipse(x, y, q * 0.42, q * 0.3, 0, 0, TAU);
    c.fill();
  }
  // 口からはみ出す団子
  c.fillStyle = PAL.ink;
  c.beginPath();
  c.ellipse(0, r * 0.6, r * 0.5, r * 0.36, 0, 0, TAU);
  c.fill();
  [[-0.26, 0.52, 0], [0.26, 0.54, 2], [0, 0.72, 1]].forEach(([x, y, k]) => {
    c.fillStyle = ['#e0708c', '#d9cdb8', '#74a83c'][k];
    c.beginPath();
    c.arc(x * r, y * r, r * 0.27, 0, TAU);
    c.fill();
    c.fillStyle = BALLS[k];
    c.beginPath();
    c.arc(x * r - r * 0.03, y * r - r * 0.04, r * 0.23, 0, TAU);
    c.fill();
  });
  c.strokeStyle = PAL.woodL;
  c.lineWidth = r * 0.09;
  c.lineCap = 'round';
  c.beginPath();
  c.moveTo(r * 0.12, r * 0.74);
  c.lineTo(r * 0.62, r * 1.12);
  c.stroke();
}

/** やぐら。動かない所を1枚に描いておく */
export function stage(c: C2D, px: number): void {
  const k = Math.min(2.2, Math.max(1, px));
  if (!yagura || yaguraK < k - 0.05) {
    yaguraK = k;
    yagura = bake(540, 600, k, paintStage);
  }
  c.drawImage(yagura, 0, 0, 540, 600);
}
function paintStage(c: C2D): void {
  const L2 = LX[2];
  const L4 = LX[4];
  // 奥の暗い布。踊り手がはっきり見えるように、模様は薄く
  const back = (x: number, y: number, w: number, h: number): void => {
    c.fillStyle = fade('#241a3c', 0.72);
    c.fillRect(x, y, w, h);
  };
  back(L2[0] + 14, LY[2], L2[1] - L2[0] - 28, FLOOR - LY[2]);
  back(L4[0] + 14, LY[4], L4[1] - L4[0] - 28, LY[2] - LY[4]);
  back(L4[0] + 14, 136, L4[1] - L4[0] - 28, LY[4] - 136);
  // 柱
  const post = (x: number, y0: number, y1: number): void => {
    c.fillStyle = PAL.woodD;
    c.fillRect(x - 6, y0, 12, y1 - y0);
    c.fillStyle = PAL.wood;
    c.fillRect(x - 6, y0, 7, y1 - y0);
  };
  for (const x of [L2[0] + 14, L2[1] - 14]) post(x, LY[2], FLOOR);
  for (const x of [L4[0] + 14, L4[1] - 14]) post(x, 128, LY[2]);
  // 屋根
  c.fillStyle = PAL.paperL;
  c.beginPath();
  c.moveTo(100, 134);
  c.quadraticCurveTo(200, 112, 232, 72);
  c.lineTo(308, 72);
  c.quadraticCurveTo(340, 112, 440, 134);
  c.closePath();
  c.fill();
  c.fillStyle = '#7d2438';
  c.beginPath();
  c.moveTo(108, 130);
  c.quadraticCurveTo(204, 110, 235, 75);
  c.lineTo(305, 75);
  c.quadraticCurveTo(336, 110, 432, 130);
  c.closePath();
  c.fill();
  c.fillStyle = '#5b1830';
  c.beginPath();
  c.moveTo(270, 75);
  c.lineTo(305, 75);
  c.quadraticCurveTo(336, 110, 432, 130);
  c.lineTo(270, 130);
  c.fill();
  // 床板と、紅白の幕
  const deck = (x: number, y: number, w: number, curtain: number): void => {
    c.fillStyle = PAL.shadow;
    c.fillRect(x + 4, y + 6, w, 12 + curtain);
    if (curtain) {
      const n = Math.round(w / 20);
      for (let i = 0; i < n; i++) {
        c.fillStyle = i & 1 ? '#e8dcc6' : '#c23a40';
        c.beginPath();
        const a = x + (w * i) / n;
        const b = x + (w * (i + 1)) / n;
        c.moveTo(a, y + 8);
        c.lineTo(b, y + 8);
        c.lineTo(b, y + 9 + curtain * 0.7);
        c.quadraticCurveTo((a + b) / 2, y + 11 + curtain, a, y + 9 + curtain * 0.7);
        c.fill();
      }
    }
    c.fillStyle = PAL.woodX;
    c.fillRect(x - 2, y - 1, w + 4, 14);
    c.fillStyle = PAL.wood;
    c.fillRect(x, y, w, 10);
    c.fillStyle = PAL.woodL;
    c.fillRect(x, y, w, 4);
    c.fillStyle = PAL.woodD;
    for (let i = 1; i < w / 44; i++) c.fillRect(x + i * 44, y + 4, 2, 6);
  };
  deck(L2[0], LY[2], L2[1] - L2[0], 14);
  deck(L4[0], LY[4], L4[1] - L4[0], 14);
  // 踏み台(ここを跳んで、上の段へ)
  for (const [x0, x1, y, lv] of [[LX[1][0], LX[1][1], LY[1], 0], [476, 532, LY[1], 0], [LX[3][0], LX[3][1], LY[3], 1], [410, 464, LY[3], 1]] as const) {
    c.strokeStyle = PAL.woodD;
    c.lineWidth = 6;
    c.beginPath();
    const [px0, px1] = x0 < 270 ? [lv ? x1 + 18 : x1 + 14, x1 - 16] : [lv ? x0 - 18 : x0 - 14, x0 + 16];
    c.moveTo(px0, y + 44);
    c.lineTo(px1, y + 8);
    c.stroke();
    deck(x0, y, x1 - x0, 0);
    // 上向きのしるし
    c.fillStyle = PAL.goldL;
    c.beginPath();
    const m = (x0 + x1) / 2;
    c.moveTo(m, y + 15);
    c.lineTo(m + 9, y + 25);
    c.lineTo(m - 9, y + 25);
    c.fill();
  }
  // 地面
  c.fillStyle = PAL.woodX;
  c.fillRect(0, FLOOR - 1, 540, 40);
  c.fillStyle = '#5d4a63';
  c.fillRect(0, FLOOR, 540, 40);
  c.fillStyle = '#7c6680';
  c.fillRect(0, FLOOR, 540, 5);
  c.fillStyle = '#4a3a52';
  for (let i = 0; i < 26; i++) {
    c.beginPath();
    c.ellipse(hash(i, 3) * 540, FLOOR + 12 + hash(i, 5) * 16, 4 + hash(i, 7) * 6, 2.4, 0, 0, TAU);
    c.fill();
  }
}
