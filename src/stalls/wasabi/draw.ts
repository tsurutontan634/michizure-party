// しらんぷり(わさびたこ焼き)の絵と音。
// 秘密を描いてよいのは mine(v.me の画面)の中だけ。わさびの有無で、画面の明るさ・色の量・音・揺れを変えない
// (顔への照り返しや、隣から聞こえる音でばれるため)。違うのは、たこ焼きの動きと顔と、同じ大きさの1行の字だけ
import { drawFace } from '../../art/hero.ts';
import type { HeroMood } from '../../art/hero.ts';
import { bake, whenLost } from '../../art/ink.ts';
import { bubble, panel, text } from '../../art/ui.ts';
import { registerSfx } from '../../audio/index.ts';
import { clamp, lerp, smooth } from '../../core/dmath.ts';
import { BW } from '../../core/types.ts';
import type { Seat, View } from '../../core/types.ts';
import { PAL, banner, drawPops, fade, fair, hudScores, seatCol, shade, snd } from '../kit.ts';
import { BALL, DEAL, DEAL_LEN, EAT, EAT_LEN, NONE, OPEN, PATIENCE, PIT, ROUNDS, SHOW, T_ARROW, T_DRUM, T_FIRE, T_POINT, VOTE, VOTE_LEN, WAIT, canNone, canPick, cell, colX, hidden } from './play.ts';
import type { S } from './play.ts';

type C2D = CanvasRenderingContext2D;
const { sin, cos, PI, min, max, abs } = Math;
const TAU = PI * 2;
const WASABI = '#8fc24a';
const WASABI_D = '#4f7f2a';
const out = (t: number): number => 1 - (1 - clamp(t, 0, 1)) ** 3;
const back = (t: number): number => ((t = clamp(t, 0, 1) - 1), max(0.001, 1 + 2.7 * t * t * t + 1.7 * t * t));
/** 画面の揺れ。見本では揺らさない */
const jolt = (v: View, n: number): void => void (v.demo || v.shake(n));
function disc(c: C2D, x: number, y: number, rx: number, ry = rx, rot = 0): void {
  c.beginPath();
  c.ellipse(x, y, rx, ry, rot, 0, TAU);
}

// ───────── たこ焼き ─────────
let ballArt: { px: number; cv: HTMLCanvasElement } | null = null;
let trayArt: { px: number; cv: HTMLCanvasElement } | null = null;
whenLost(() => (ballArt = trayArt = null));
const R = BALL;
/** 顔の無いたこ焼き。中心が (0,0)、半径 R。左上から光 */
function paintBall(c: C2D): void {
  c.lineJoin = c.lineCap = 'round';
  // つまようじ
  c.strokeStyle = PAL.paperL;
  c.lineWidth = 15;
  c.beginPath();
  c.moveTo(24, -50);
  c.lineTo(50, -104);
  c.stroke();
  c.strokeStyle = PAL.strawL;
  c.lineWidth = 8;
  c.stroke();
  c.fillStyle = PAL.paperL;
  disc(c, 0, 0, R + 5);
  c.fill();
  c.save();
  disc(c, 0, 0, R);
  c.fillStyle = '#a9622c';
  c.fill();
  c.clip();
  c.fillStyle = '#d8954a';
  disc(c, -7, -9, R);
  c.fill();
  c.fillStyle = '#ecb46a';
  disc(c, -30, -8, 38, 46, 0.5);
  c.fill();
  // 焼き目
  c.fillStyle = '#b8712f';
  for (const [x, y, a] of [[46, 22, 11], [-52, 32, 8], [20, 56, 9], [-22, 60, 6]]) disc(c, x, y, a, a * 0.7, 0.4), c.fill();
  // ソース
  c.fillStyle = '#5b2a1c';
  c.beginPath();
  c.moveTo(-90, -100);
  c.lineTo(90, -100);
  c.lineTo(80, -14);
  c.quadraticCurveTo(62, 4, 52, -16);
  c.quadraticCurveTo(40, -32, 26, -12);
  c.quadraticCurveTo(12, 6, 0, -16);
  c.quadraticCurveTo(-14, -34, -28, -10);
  c.quadraticCurveTo(-42, 12, -54, -12);
  c.quadraticCurveTo(-64, -26, -90, -10);
  c.fill();
  c.fillStyle = '#7c4128';
  disc(c, -26, -52, 26, 9, -0.5);
  c.fill();
  // マヨネーズ
  c.strokeStyle = PAL.paper;
  c.lineWidth = 7;
  c.beginPath();
  c.moveTo(-62, -34);
  c.bezierCurveTo(-40, -76, -34, -8, -14, -44);
  c.bezierCurveTo(2, -74, 8, -14, 28, -44);
  c.bezierCurveTo(42, -66, 46, -30, 64, -36);
  c.stroke();
  // 青のり(どのたこ焼きにも同じだけ)
  c.fillStyle = '#5f9a3c';
  for (let i = 0; i < 26; i++) {
    const a = i * 2.4;
    const q = 14 + ((i * 37) % 50);
    c.save();
    c.translate(cos(a) * q * 1.1, -42 + sin(a) * q * 0.45);
    c.rotate(a * 3);
    c.fillRect(-3.4, -1.7, 6.8, 3.4);
    c.restore();
  }
  c.restore();
  // かつおぶし
  c.fillStyle = '#e8a884';
  c.strokeStyle = PAL.paperL;
  c.lineWidth = 2.5;
  for (const [x, y, a] of [[-34, -66, -0.5], [2, -76, 0.2], [44, -50, 0.8]]) {
    c.save();
    c.translate(x, y);
    c.rotate(a);
    c.beginPath();
    c.moveTo(-14, 5);
    c.quadraticCurveTo(-8, -12, 3, -5);
    c.quadraticCurveTo(12, -12, 15, 2);
    c.quadraticCurveTo(6, 1, 1, 6);
    c.quadraticCurveTo(-7, 0, -14, 5);
    c.stroke();
    c.fill();
    c.restore();
  }
}
function ball(v: View, x: number, y: number, o: { rot?: number; sx?: number; sy?: number; z?: number } = {}): void {
  const px = v.px * 1.1;
  if (!ballArt || abs(ballArt.px - px) > 0.01) ballArt = { px, cv: bake(180, 200, px, (c) => (c.translate(90, 112), paintBall(c))) };
  const c = v.c;
  c.save();
  c.translate(x, y);
  c.rotate(o.rot ?? 0);
  const z = o.z ?? 1;
  c.scale((o.sx ?? 1) * z, (o.sy ?? 1) * z);
  c.drawImage(ballArt.cv, -90, -112, 180, 200);
  c.restore();
}
/** たこ焼きの顔。wild=わさび入り(本人にしか見せない) */
function ballFace(c: C2D, x: number, y: number, wild: boolean, t: number, dx = 0): void {
  c.save();
  c.translate(x + dx * 5, y + 18);
  c.strokeStyle = c.fillStyle = PAL.ink;
  c.lineWidth = 5.5;
  c.lineCap = c.lineJoin = 'round';
  c.beginPath();
  if (wild) {
    for (const s of [-1, 1]) c.moveTo(s * 35, -8), c.lineTo(s * 17, 1), c.lineTo(s * 35, 9);
    c.stroke();
    c.fillStyle = PAL.michiX;
    disc(c, 0, 25, 13 + sin(t * 20) * 2, 11);
    c.fill();
    c.fillStyle = PAL.umeL;
    disc(c, 0, 30, 8, 4.5);
    c.fill();
  } else {
    for (const s of [-1, 1]) c.moveTo(s * 34, 1), c.quadraticCurveTo(s * 26, 8, s * 17, 1);
    c.moveTo(-9, 18);
    c.quadraticCurveTo(0, 27, 9, 18);
    c.stroke();
  }
  c.restore();
}
/** 逃げる足 */
function legs(c: C2D, x: number, y: number, t: number, run: number): void {
  c.lineCap = 'round';
  for (const [col, w] of [[PAL.paperL, 15], ['#7a3f22', 8]] as const) {
    c.strokeStyle = col;
    c.lineWidth = w;
    c.beginPath();
    for (const s of [-1, 1]) {
      const q = sin(t * 24 + (s > 0 ? PI : 0)) * run;
      c.moveTo(x + s * 22, y + R - 8);
      c.lineTo(x + s * 24 + q * 14, y + R + 15 - max(0, cos(t * 24 + (s > 0 ? PI : 0)) * run) * 9);
    }
    c.stroke();
  }
}
/** 自分のたこ焼きを置く所。竹の皮を敷いた木の盆 */
function tray(v: View): void {
  const [x, y, w, h] = [8, 212, 524, 382];
  if (!trayArt || abs(trayArt.px - v.px) > 0.01)
    trayArt = {
      px: v.px,
      cv: bake(BW, 392, v.px, (c) => {
        c.translate(0, -208);
        panel(c, x, y, w, h, { kind: 'wood', r: 26 });
        c.save();
        c.beginPath();
        c.roundRect(x + 13, y + 44, w - 26, h - 57, 20);
        c.fillStyle = '#d9c08a';
        c.fill();
        c.clip();
        c.strokeStyle = '#c9ab70';
        c.lineWidth = 3;
        for (let i = -10; i < 24; i++) {
          c.beginPath();
          c.moveTo(i * 34, 640);
          c.lineTo(i * 34 + 130, 200);
          c.stroke();
        }
        c.fillStyle = 'rgba(96,56,24,0.22)';
        c.fillRect(x, y + 44, w, 9);
        for (const [a, b, r] of [[70, 300, 26], [470, 330, 20], [90, 540, 18], [452, 550, 30], [250, 280, 13]]) disc(c, a, b, r, r * 0.7, a), c.fill();
        c.restore();
      }),
    };
  v.c.drawImage(trayArt.cv, 0, 208, BW, 392);
}

// ───────── 顔 ─────────
/** 汗の粒 */
function drop(c: C2D, x: number, y: number, r: number, rot: number): void {
  c.save();
  c.translate(x, y);
  c.rotate(rot);
  c.beginPath();
  c.moveTo(0, -r * 1.7);
  c.bezierCurveTo(r * 0.35, -r * 0.8, r, -r * 0.35, r, r * 0.25);
  c.arc(0, r * 0.25, r, 0, PI);
  c.bezierCurveTo(-r, -r * 0.35, -r * 0.35, -r * 0.8, 0, -r * 1.7);
  c.closePath();
  c.strokeStyle = PAL.paperL;
  c.lineWidth = r * 0.62;
  c.lineJoin = 'round';
  c.stroke();
  c.fillStyle = '#58b7ea';
  c.fill();
  c.fillStyle = PAL.paperL;
  disc(c, -r * 0.35, r * 0.15, r * 0.24, r * 0.42, 0.3);
  c.fill();
  c.restore();
}
const DROPS = [[-1.0, -0.42, 0.25], [1.06, -0.3, -0.25], [-1.12, 0.32, 0.12]];
/** ちりちりの髪。顔の上にかぶせる */
function afro(c: C2D, r: number, k: number, t: number): void {
  c.save();
  c.translate(0, -r * 0.62);
  c.scale(k, k);
  for (const [grow, col] of [[4, PAL.paperL], [0, '#33232c']] as const) {
    c.fillStyle = col;
    c.beginPath();
    for (let i = 0; i < 9; i++) {
      const a = PI * (0.94 + (i / 8) * 1.12);
      const q = r * (0.86 + 0.05 * sin(t * 9 + i * 2));
      c.moveTo(cos(a) * q, sin(a) * q * 0.72);
      c.arc(cos(a) * q, sin(a) * q * 0.72, r * 0.36 + grow, 0, TAU);
    }
    c.moveTo(r * 0.9, 0);
    c.ellipse(0, -r * 0.1, r * 0.95, r * 0.6, 0, 0, TAU);
    c.fill();
  }
  c.strokeStyle = '#8a6a6e';
  c.lineWidth = max(2, r * 0.06);
  c.lineCap = 'round';
  for (let i = 0; i < 7; i++) {
    const a = PI * (1.02 + (i / 6) * 0.96);
    c.beginPath();
    c.arc(cos(a) * r * 0.78, sin(a) * r * 0.6 - r * 0.02, r * 0.16, a, a + 4.4);
    c.stroke();
  }
  c.restore();
}
/** 切り紙の炎。(0,0) の口から dir の向きへ。k=伸び 0〜1 */
function flame(c: C2D, x: number, y: number, dir: number, L: number, k: number, t: number, tilt = -0.12): void {
  if (k <= 0.02) return;
  c.save();
  c.translate(x, y);
  c.scale(dir, 1);
  c.rotate(tilt);
  c.scale(k, 0.55 + 0.45 * k);
  c.lineJoin = 'round';
  const path = (z: number): void => {
    const w = (n: number, a: number): number => a * (1 + 0.1 * sin(t * 26 + n * 2.1));
    const l = L * z;
    c.beginPath();
    c.moveTo(0, -5 * z);
    c.quadraticCurveTo(l * 0.18, -16 * z, l * 0.24, w(1, -46) * z); // 上へなめる舌
    c.quadraticCurveTo(l * 0.32, -30 * z, l * 0.42, -30 * z);
    c.quadraticCurveTo(l * 0.5, -44 * z, l * 0.5, w(2, -78) * z);
    c.quadraticCurveTo(l * 0.64, -56 * z, l * 0.7, -34 * z);
    c.quadraticCurveTo(l * 0.82, -40 * z, w(3, l * 0.94), -58 * z);
    c.quadraticCurveTo(l * 0.9, -26 * z, l * 0.86, -14 * z);
    c.quadraticCurveTo(l * 0.96, -8 * z, w(4, l * 1.08), -10 * z);
    c.quadraticCurveTo(l * 0.96, 12 * z, l * 0.8, 16 * z);
    c.quadraticCurveTo(l * 0.86, 26 * z, w(5, l * 0.92), 40 * z);
    c.quadraticCurveTo(l * 0.6, 46 * z, l * 0.4, 30 * z);
    c.quadraticCurveTo(l * 0.16, 20 * z, 0, 6 * z);
    c.closePath();
  };
  path(1);
  c.strokeStyle = PAL.paperL;
  c.lineWidth = 9;
  c.stroke();
  c.fillStyle = PAL.red;
  c.fill();
  path(0.8);
  c.fillStyle = PAL.orange;
  c.fill();
  path(0.52);
  c.fillStyle = PAL.goldL;
  c.fill();
  c.restore();
}
/** 炎の伸び。t は火を吹いてからのフレーム */
const burst = (t: number, len: number): number => (t < 0 || t > len ? 0 : back(t / 9) * (1 - smooth((t - len + 14) / 14)));
interface FaceOpt { mood: HeroMood; chew?: boolean; sweat?: number; sweatAge?: number; red?: number; lips?: boolean; hair?: number; soot?: boolean; wob?: number; phase?: number }
function face(v: View, i: number, x: number, y: number, r: number, o: FaceOpt): void {
  const c = v.c;
  const t = v.time;
  const q = o.chew ? sin(t * 13 + (o.phase ?? 0)) : 0;
  c.save();
  c.translate(x + (o.wob ? sin(t * 61 + i) * o.wob : 0), y);
  const puff = 1 + (o.red ?? 0) * 0.16;
  c.save();
  c.translate(0, r * 0.9);
  c.scale((1 + q * 0.035) * puff, (1 - q * 0.05) * puff);
  drawFace(c, i as Seat, 0, -r * 0.9, r, o.mood);
  if (o.chew) {
    // ほおばって、ふくらんだ頬。左右に動く
    const side = sin(t * 3.1 + i) > 0 ? 1 : -1;
    c.fillStyle = seatCol(i).base;
    c.beginPath();
    c.ellipse(side * r * 0.6, -r * 0.4, r * 0.36, r * (0.29 + q * 0.05), 0, 0, TAU);
    c.fill();
    c.strokeStyle = seatCol(i).dark;
    c.lineWidth = r * 0.08;
    c.lineCap = 'round';
    c.beginPath();
    c.ellipse(side * r * 0.6, -r * 0.4, r * 0.36, r * (0.29 + q * 0.05), 0, side > 0 ? -1.2 : PI - 1.4, side > 0 ? 1.4 : PI + 1.2);
    c.stroke();
    c.fillStyle = fade(PAL.pink, 0.8);
    disc(c, side * r * 0.62, -r * 0.44, r * 0.17, r * 0.11);
    c.fill();
  }
  if (o.red) {
    c.globalCompositeOperation = 'multiply';
    c.fillStyle = fade('#ff6a4a', min(1, 1.4 * o.red));
    disc(c, 0, -r * 0.7, r * 0.84, r * 0.66);
    c.fill();
    c.globalCompositeOperation = 'source-over';
  }
  if (o.lips) {
    c.fillStyle = PAL.red;
    c.strokeStyle = PAL.redD;
    c.lineWidth = r * 0.06;
    for (const s of [-1, 1]) disc(c, r * 0.1, -r * 0.3 + s * r * 0.09, r * 0.34, r * 0.13), c.fill(), c.stroke();
  }
  if (o.soot) {
    c.fillStyle = fade(PAL.ink, 0.34);
    for (const [a, b, z] of [[-0.55, -0.5, 0.24], [0.5, -0.3, 0.2], [0.1, -1.3, 0.22]]) disc(c, a * r, b * r, z * r, z * r * 0.6, a), c.fill();
  }
  c.restore();
  if (o.hair) afro(c, r, back(o.hair), t);
  const n = o.sweat ?? 0;
  for (let k = 0; k < n; k++) {
    const g = k === n - 1 ? clamp((o.sweatAge ?? 99) / 10, 0, 1) : 1;
    const [a, b, rot] = DROPS[k];
    drop(c, a * r, b * r + sin(t * 3 + k * 2) * r * 0.05, r * 0.23 * back(g), rot);
  }
  c.restore();
}
/** 場面ごとの、顔の高さと大きさ */
function pose(ph: number, n: number): [number, number] {
  if (ph === VOTE) return [292, n === 4 ? 44 : 52];
  if (ph === SHOW) return [318, n === 4 ? 45 : 52];
  return [118, 34];
}
/** 札(名札つき)。x は中央 */
function card(v: View, i: number, x: number, w: number, top: number, bot: number, o: { dim?: boolean; pick?: boolean; tag?: string; tagCol?: string } = {}): void {
  const c = v.c;
  const col = seatCol(i);
  const mine = v.me === i;
  panel(c, x - w / 2, top, w, bot - top, { kind: 'paper', r: 16, alpha: o.dim ? 0.72 : 1 });
  c.strokeStyle = o.pick ? PAL.red : col.base;
  c.lineWidth = o.pick ? 9 : mine ? 6 : 3;
  c.beginPath();
  c.roundRect(x - w / 2 + 2, top + 2, w - 4, bot - top - 4, 14);
  c.stroke();
  // 名札
  const s = o.tag ?? (mine ? 'あなた' : v.names[i]);
  c.fillStyle = o.tag ? (o.tagCol ?? PAL.ink) : col.deep;
  c.beginPath();
  c.roundRect(x - w / 2 + 6, bot - 36, w - 12, 30, 10);
  c.fill();
  text(c, s, x, bot - 20, { size: 21, font: 'head', align: 'center', base: 'middle', color: PAL.paperL, max: w - 22 });
}

// ───────── 表示 ─────────
/** 右上: 何回目か */
function clock(v: View, s: S): void {
  const c = v.c;
  panel(c, BW - 80, 8, 72, 42, { kind: 'dark', r: 12 });
  for (let i = 0; i < ROUNDS; i++) {
    c.fillStyle = i < s.rd ? PAL.goldD : i === s.rd ? PAL.goldL : fade(PAL.paperL, 0.22);
    disc(c, BW - 64 + i * 20, 30, i === s.rd ? 9 : 7);
    c.fill();
  }
}
/** 残り時間の帯 */
function bar(v: View, y: number, k: number, x = 24, w = BW - 48): void {
  const c = v.c;
  c.fillStyle = fade(PAL.ink, 0.75);
  c.beginPath();
  c.roundRect(x, y, w, 13, 6.5);
  c.fill();
  c.fillStyle = k < 0.34 ? PAL.michiL : PAL.goldL;
  c.beginPath();
  c.roundRect(x + 2.5, y + 2.5, max(8, (w - 5) * clamp(k, 0, 1)), 8, 4);
  c.fill();
}
/** 「当てた +2」のような札。字が上、数が下 */
function chip(c: C2D, s: string, n: number, x: number, y: number, w: number, col: string, k = 1): void {
  if (k <= 0) return;
  c.save();
  c.translate(x, y);
  const z = back(k);
  c.scale(z, z);
  c.fillStyle = PAL.paperL;
  c.beginPath();
  c.roundRect(-w / 2, -38, w, 76, 15);
  c.fill();
  c.fillStyle = col;
  c.beginPath();
  c.roundRect(-w / 2 + 4, -34, w - 8, 68, 12);
  c.fill();
  text(c, s, 0, -17, { size: 22, weight: 800, align: 'center', base: 'middle', color: PAL.paperL, max: w - 18 });
  text(c, `+${n}`, 0, 14, { size: 36, font: 'head', align: 'center', base: 'middle', color: PAL.goldL, stroke: PAL.ink, strokeW: 4 });
  c.restore();
}
/** わさびの印(緑のひと山) */
function lump(c: C2D, x: number, y: number, r: number): void {
  c.save();
  c.translate(x, y);
  c.lineJoin = 'round';
  c.beginPath();
  c.moveTo(-r, r * 0.6);
  c.quadraticCurveTo(-r * 0.9, -r * 0.2, -r * 0.35, -r * 0.35);
  c.quadraticCurveTo(-r * 0.2, -r, r * 0.25, -r * 0.95);
  c.quadraticCurveTo(r * 0.2, -r * 0.4, r * 0.6, -r * 0.2);
  c.quadraticCurveTo(r, r * 0.1, r, r * 0.6);
  c.closePath();
  c.strokeStyle = PAL.paperL;
  c.lineWidth = r * 0.45;
  c.stroke();
  c.fillStyle = WASABI;
  c.fill();
  c.strokeStyle = WASABI_D;
  c.lineWidth = r * 0.13;
  c.beginPath();
  c.moveTo(-r * 0.5, r * 0.2);
  c.quadraticCurveTo(0, -r * 0.25, r * 0.5, r * 0.15);
  c.stroke();
  c.restore();
}

// ───────── 場面 ─────────
/** 上に並ぶ似顔絵(配る・もぐもぐ)。わさびのことは描かない。見えるのは、指が触れているかと、汗と、全員に知らされた失敗だけ */
function row(v: View, s: S): void {
  const c = v.c;
  const n = s.who.length;
  const w = n === 4 ? 126 : 150;
  for (const i of s.who) {
    const x = colX(s, i);
    const [y, r] = pose(EAT, n);
    const burnt = s.burn[i] >= 0 ? s.t - s.burn[i] : -1;
    const fell = s.drop[i] >= 0 ? s.t - s.drop[i] : -1;
    const shown = burnt >= WAIT;
    const lost = fell >= WAIT;
    card(v, i, x, w, 60, 200, { dim: shown || lost, ...(shown ? { tag: 'ばれた!', tagCol: PAL.red } : lost ? { tag: 'こぼした', tagCol: PAL.inkL } : {}) });
    const eating = s.ph === EAT && s.on[i] > 0;
    face(v, i, x, y, r, {
      mood: shown ? 'dizzy' : lost ? 'scared' : s.sw[i] > 1 ? 'scared' : 'normal',
      chew: eating, phase: i * 2, sweat: shown ? 0 : s.sw[i], sweatAge: s.t - s.swAt[i],
      red: burnt < 0 ? 0 : shown ? 0.5 : burnt / WAIT, wob: burnt >= 0 && burnt < WAIT + 40 ? 3 : 0, lips: shown, soot: shown,
    });
    if (s.ph === EAT && !eating && hidden(s, i) && s.t > 40 && s.t < EAT_LEN) text(c, '…', x + r + 4, y - r + 2, { size: 34, font: 'head', align: 'center', base: 'middle', color: PAL.ink });
  }
  for (const i of s.who) {
    // だれかが自滅すると、ほかの全員に1点
    const h = s.burn[i] >= 0 ? s.t - s.burn[i] - WAIT - 8 : -1;
    if (h < 0 || h > 60) continue;
    for (const j of s.who)
      if (j !== i) {
        const k = back(h / 10);
        text(c, '+1', colX(s, j) + 36, 88 - h * 0.2, { size: 34 * k, font: 'head', align: 'center', base: 'middle', color: PAL.goldL, stroke: PAL.ink, strokeW: 5, alpha: clamp((60 - h) / 12, 0, 1) });
      }
  }
  for (const i of s.who)
    if (s.burn[i] >= 0) {
      const x = colX(s, i);
      flame(c, x + (x < 270 ? 8 : -8), 134, x < 270 ? 1 : -1, 112, burst(s.t - s.burn[i] - WAIT, 58), v.time);
    }
}
/** 自分のお盆。ここだけが秘密の場所 */
function mine(v: View, s: S, p: S): void {
  const c = v.c;
  const i = v.me;
  tray(v);
  const eat = s.ph === EAT;
  const open = eat ? 1 : clamp((s.t + v.a - (DEAL_LEN[s.rd] - OPEN)) / 16, 0, 1);
  const say = (t: string): void => void text(c, t, 270, 235, { size: 24, font: 'head', align: 'center', base: 'middle', color: PAL.paperL, stroke: PAL.woodX, strokeW: 4, max: 480 });
  if (i < 0 || !s.who.includes(i)) {
    c.save();
    c.translate(PIT.x, PIT.y);
    lid(c);
    c.restore();
    return say('わさびは だれの お椀に?');
  }
  const b = s.ball[i];
  const q = p.ph === s.ph && p.rd === s.rd ? p.ball[i] : b;
  const x = lerp(q.x, b.x, v.a);
  const y = lerp(q.y, b.y, v.a);
  const wild = s.w[i] === 1;
  const burnt = s.burn[i] >= 0 ? s.t - s.burn[i] : -1;
  const fell = s.drop[i] >= 0 ? s.t - s.drop[i] : -1;
  if (burnt >= WAIT || fell >= WAIT) {
    const t = max(burnt, fell) - WAIT;
    if (fell >= WAIT) {
      const g = min(1, t / 26);
      ball(v, x, y + g * g * 260, { rot: g * 2.4 });
      if (t < 60) text(c, 'ぽろっ', 270, 400, { size: 54, font: 'head', align: 'center', base: 'middle', color: PAL.paperL, stroke: PAL.woodX, strokeW: 8, alpha: clamp((60 - t) / 12, 0, 1) });
    } else {
      flame(c, 100, 440, 1, 300, burst(t, 62), v.time, -0.05);
      if (t < 66) text(c, 'からーい!!', 270, 330, { size: 58, font: 'head', align: 'center', base: 'middle', color: PAL.goldL, stroke: PAL.redD, strokeW: 9, alpha: clamp((66 - t) / 12, 0, 1) });
    }
    if (t >= 60) {
      const k = clamp((t - 60) / 14, 0, 1);
      c.save();
      c.globalAlpha *= k;
      text(c, 'みんなの 手と顔を', 270, 380, { size: 40, font: 'head', align: 'center', base: 'middle', color: PAL.woodX });
      text(c, '見はれ!', 270, 436, { size: 52, font: 'head', align: 'center', base: 'middle', color: PAL.red, stroke: PAL.paperL, strokeW: 6 });
      c.restore();
    }
    return say(fell >= WAIT ? '指を はなしちゃ だめ!' : 'わさびに 負けた…');
  }
  const t = v.time;
  const lift = 1 - open;
  const mv = eat && wild ? clamp((b.x - q.x) / 6, -1, 1) : 0;
  const hop = eat && wild && b.hop <= 0 ? -b.hop : -1; // 0〜14=縮む 15〜=飛ぶ
  const sq = hop < 0 ? 0 : hop < 15 ? (hop / 15) * 0.2 : -0.13;
  shade(c, x, y + R + 6, 62, 0.25);
  if (wild && open > 0) legs(c, x, y, t, eat ? 1 : 0.35);
  const shiver = wild && !eat ? sin(t * 50) * 2.5 : 0;
  const by = y + (eat && wild ? -abs(sin(t * 12)) * 5 : 0) + sq * 60;
  if (open > 0) ball(v, x + shiver, by, { rot: mv * 0.16 + (eat && wild ? sin(t * 12) * 0.05 : 0), sx: 1 + sq, sy: 1 - sq });
  if (open > 0) ballFace(c, x + shiver, by, wild, t, mv);
  // 指が外れている残り
  const off = s.off[i] / PATIENCE;
  if (off > 0.02 && eat) {
    c.lineCap = 'round';
    c.lineWidth = 15;
    c.strokeStyle = PAL.paperL;
    c.beginPath();
    c.arc(x, by, R + 17, -PI / 2, -PI / 2 + TAU);
    c.stroke();
    c.lineWidth = 9;
    c.strokeStyle = off > 0.55 ? PAL.red : PAL.zure;
    c.beginPath();
    c.arc(x, by, R + 17, -PI / 2, -PI / 2 + TAU * max(0.01, 1 - off));
    c.stroke();
  }
  // お椀のふた
  if (open < 1) {
    c.save();
    c.translate(PIT.x + smooth(lift === 1 ? 0 : open) * 190, PIT.y - out(open) * 250);
    c.rotate(open * 1.3);
    c.globalAlpha *= clamp((1 - open) * 3, 0, 1);
    lid(c);
    c.restore();
  }
  if (!eat && open >= 1) finger(c, x, y, t);
  if (eat && !s.on[i] && s.t < EAT_LEN && burnt < 0 && fell < 0) finger(c, x, y, t);
  if (burnt >= 0) text(c, '!!', x, y - 100, { size: 54, font: 'head', align: 'center', base: 'middle', color: PAL.red, stroke: PAL.paperL, strokeW: 7 });
  if (open < 1) return;
  if (eat && s.t >= EAT_LEN) return say('そこまで! 指を はなして');
  const early = !eat || s.t < 120;
  say(wild ? (early ? 'わさび入り! 逃げる! 指で 追え!' : '顔に 出すな! しらんぷり!') : early ? 'ふつうの味。指を のせて もぐもぐ' : '指をふると 汗が出る。だましちゃえ!');
}
/** 指を置く合図 */
function finger(c: C2D, x: number, y: number, t: number): void {
  const k = (t * 1.3) % 1;
  c.strokeStyle = fade(PAL.paperL, 1 - k);
  c.lineWidth = 7;
  disc(c, x, y + 20, 22 + k * 40);
  c.stroke();
  c.save();
  c.translate(x + 12, y + 34 - abs(sin(t * 5)) * 9);
  c.rotate(-0.35);
  c.lineJoin = 'round';
  c.beginPath();
  c.roundRect(-11, -12, 22, 56, 11);
  c.roundRect(-13, 26, 60, 46, 16);
  c.strokeStyle = PAL.ink;
  c.lineWidth = 8;
  c.stroke();
  c.fillStyle = PAL.paperL;
  c.fill();
  c.restore();
}
/** 朱塗りのお椀(ふせてある) */
function lid(c: C2D): void {
  c.lineJoin = 'round';
  const p = new Path2D('M-124,76 C-120,-14 -70,-60 0,-60 C70,-60 120,-14 124,76 Z');
  c.strokeStyle = PAL.paperL;
  c.lineWidth = 9;
  c.stroke(p);
  c.fillStyle = PAL.red;
  c.fill(p);
  c.save();
  c.clip(p);
  c.fillStyle = PAL.redD;
  c.beginPath();
  c.rect(-130, -70, 260, 150);
  c.ellipse(-22, 40, 122, 96, 0, 0, TAU);
  c.fill('evenodd');
  c.fillStyle = PAL.gold;
  c.fillRect(-130, 56, 260, 8);
  c.restore();
  c.fillStyle = PAL.redD;
  c.strokeStyle = PAL.paperL;
  c.lineWidth = 5;
  c.beginPath();
  c.roundRect(-44, -76, 88, 19, 7);
  c.stroke();
  c.fill();
  text(c, '?', 0, 4, { size: 76, font: 'head', align: 'center', base: 'middle', color: PAL.goldL, stroke: PAL.redD, strokeW: 6 });
}
/** この回に入っている数の、全員が知っていること */
const amount = (s: S): string => (s.who.length === 2 ? 'わさび入りか、ふつうか' : s.rd === ROUNDS - 1 ? '何個 入っていたか 分からない' : s.who.length === 4 ? 'わさびは 1個か 2個' : 'わさびは 1個');

function vote(v: View, s: S): void {
  const c = v.c;
  const me = v.me;
  const n = s.who.length;
  const foe = n === 2 ? s.who.find((i) => i !== me)! : -1;
  const my = me >= 0 ? s.vote[me] : -1;
  const z = back((s.t + v.a) / 14);
  c.save();
  c.translate(270, 92);
  c.scale(z, z);
  text(c, n === 2 && me >= 0 ? `${v.names[foe]}は わさび?` : 'わさびは だれだ?', 0, 0, { size: 44, font: 'head', align: 'center', base: 'middle', color: PAL.paperL, stroke: PAL.ink, strokeW: 7, max: 500 });
  c.restore();
  text(c, amount(s), 270, 134, { size: 24, weight: 800, align: 'center', base: 'middle', color: PAL.goldL, stroke: PAL.ink, strokeW: 4 });
  bar(v, 160, 1 - (s.t + v.a) / VOTE_LEN);
  const g = smooth((s.t + v.a) / 12);
  const [y1, r1] = pose(VOTE, n);
  const [y0, r0] = pose(EAT, n);
  for (const i of s.who) {
    const x = colX(s, i);
    const y = lerp(y0, y1, g);
    const r = lerp(r0, r1, g);
    const [, top, , h] = cell({ who: n === 2 ? [i, -1, -2] : s.who }, i);
    const w = n === 4 ? 126 : 156;
    const can = me >= 0 && canPick(s, me, i);
    const pick = n > 2 && my === i;
    const known = !hidden(s, i);
    const lift = pick ? -10 : 0;
    card(v, i, x, w, lerp(60, top, g) + lift, lerp(200, top + h, g) + lift, { dim: me >= 0 && !can, pick, ...(s.burn[i] >= 0 ? { tag: 'ばれた!', tagCol: PAL.red } : s.drop[i] >= 0 ? { tag: 'こぼした', tagCol: PAL.inkL } : {}) });
    face(v, i, x, y + lift, r, { mood: s.burn[i] >= 0 ? 'dizzy' : s.sw[i] > 1 ? 'scared' : 'normal', sweat: s.burn[i] >= 0 ? 0 : s.sw[i], lips: s.burn[i] >= 0, soot: s.burn[i] >= 0, red: s.burn[i] >= 0 ? 0.4 : 0 });
    if (pick) {
      c.fillStyle = PAL.red;
      c.strokeStyle = PAL.paperL;
      c.lineWidth = 4;
      c.beginPath();
      c.roundRect(x - 54, top - 32, 108, 40, 12);
      c.stroke();
      c.fill();
      text(c, 'コイツ!', x, top - 11, { size: 25, font: 'head', align: 'center', base: 'middle', color: PAL.paperL });
    }
    else if (can && my < 0 && !known && n > 2) finger2(c, x, y + r + 30, v.time + i * 0.23);
  }
  if (me < 0) return;
  const btn = (val: number, label: string, col: string): void => {
    const [x, y, w, h] = cell(s, val);
    const on = my === val;
    c.fillStyle = on ? PAL.red : PAL.paperL;
    c.beginPath();
    c.roundRect(x - 6, y - 6 + (on ? 4 : 0), w + 12, h + 12, 26);
    c.fill();
    c.fillStyle = col;
    c.beginPath();
    c.roundRect(x, y + (on ? 4 : 0), w, h, 20);
    c.fill();
    text(c, label, x + w / 2, y + h / 2 + (on ? 4 : 0), { size: n === 2 ? 34 : 30, font: 'head', align: 'center', base: 'middle', color: PAL.paperL, max: w - 20 });
    if (on) {
      c.fillStyle = PAL.red;
      c.strokeStyle = PAL.paperL;
      c.lineWidth = 4;
      disc(c, x + w - 8, y + 6, 25);
      c.fill();
      c.stroke();
      text(c, '決', x + w - 8, y + 7, { size: 27, font: 'head', align: 'center', base: 'middle', color: PAL.paperL });
    }
  };
  if (n === 2) {
    if (canPick(s, me, foe)) btn(foe, 'わさび!', WASABI_D);
    if (canPick(s, me, NONE)) btn(NONE, 'ふつう', PAL.indigo);
  } else if (canPick(s, me, NONE)) btn(NONE, s.w[me] || s.who.some((i) => s.burn[i] >= 0) ? 'ほかには いない' : 'だれも いない', PAL.indigo);
  // 点の手がかり。自分の秘密に合わせた1行(本人の画面だけ)
  const low = canNone(s) || n === 2;
  const wy = low ? 574 : 506;
  const h2 = hidden(s, me);
  const mineS = !h2 ? '' : s.w[me] ? '疑われ なければ' : '疑われたら';
  if (low) {
    text(c, `当てたら +2${h2 ? `   ${mineS} +${s.w[me] ? 3 : 1}` : ''}`, 270, n === 2 ? 582 : wy, { size: 22, weight: 800, align: 'center', base: 'middle', color: PAL.goldL, stroke: PAL.ink, strokeW: 4, max: 520 });
  } else {
    chip(c, '当てたら', 2, h2 ? 150 : 270, 486, 190, PAL.indigo);
    if (h2) chip(c, mineS, s.w[me] ? 3 : 1, 366, 486, 190, PAL.purpleD);
  }
}
/** 「押せる」の合図。小さな三角がはずむ */
function finger2(c: C2D, x: number, y: number, t: number): void {
  const d = abs(sin(t * 4)) * 8;
  c.fillStyle = PAL.michi;
  c.beginPath();
  c.moveTo(x - 13, y + 14 + d);
  c.lineTo(x + 13, y + 14 + d);
  c.lineTo(x, y - 4 + d);
  c.fill();
}
/** 票の矢印。頭の上を越えて、相手の頭に刺さる */
function arrow(c: C2D, x0: number, y0: number, x1: number, y1: number, col: string, k: number): void {
  if (k <= 0) return;
  const hx = (x0 + x1) / 2;
  const hy = min(y0, y1) - 26 - abs(x1 - x0) * 0.23;
  const at = (u: number): [number, number] => [(1 - u) * (1 - u) * x0 + 2 * u * (1 - u) * hx + u * u * x1, (1 - u) * (1 - u) * y0 + 2 * u * (1 - u) * hy + u * u * y1];
  const u1 = min(1, k);
  c.lineCap = c.lineJoin = 'round';
  for (const [w, cl, z] of [[17, PAL.paperL, 23], [9, col, 17]] as const) {
    c.strokeStyle = c.fillStyle = cl;
    c.lineWidth = w;
    c.beginPath();
    c.moveTo(x0, y0);
    for (let q = 1; q <= 14; q++) c.lineTo(...at((q / 14) * u1 * 0.93));
    c.stroke();
    const [ax, ay] = at(max(0, u1 - 0.06));
    const [bx, by] = at(u1);
    const a = Math.atan2(by - ay, bx - ax);
    c.beginPath();
    c.moveTo(bx + cos(a) * z * 0.5, by + sin(a) * z * 0.5);
    c.lineTo(bx + cos(a + 2.35) * z, by + sin(a + 2.35) * z);
    c.lineTo(bx + cos(a - 2.35) * z, by + sin(a - 2.35) * z);
    c.closePath();
    c.fill();
  }
}
function show(v: View, s: S): void {
  const c = v.c;
  const n = s.who.length;
  const t = s.t + v.a;
  const quick = s.vote.every((x) => x < 0) && s.who.every((i) => s.w[i] === 0 || s.burn[i] >= 0) && s.burn.some((x) => x >= 0) && s.rd < ROUNDS - 1 && n > 2;
  const [y, r] = pose(SHOW, n);
  const g = smooth(t / 12);
  const y0 = lerp(pose(VOTE, n)[0], y, g);
  const guilty = s.who.filter((i) => s.w[i] && s.burn[i] < 0);
  const f = t - T_FIRE;
  const w = n === 4 ? 126 : 150;
  const aim = (i: number): number => (s.who.indexOf(i) < (n - 1) / 2 ? 1 : -1);
  const struck = (i: number): boolean => guilty.some((j) => s.who[s.who.indexOf(j) + aim(j)] === i);
  // 見出し
  const head = f < 0 ? (t < T_DRUM ? (n === 2 ? 'せーの!' : 'せーの、あいつだ!') : '本当は…') : guilty.length === n ? (n === 2 ? 'ふたりとも わさび!!' : '全員 わさび!!') : guilty.length ? `わさびは ${guilty.map((i) => v.names[i]).join('と ')}!!` : s.burn.some((x) => x >= 0) ? 'ほかには いない!' : 'わさびは 0個!!';
  const hk = f < 0 ? (t < T_DRUM ? t : t - T_DRUM) : f;
  c.save();
  c.translate(270, 92);
  const z = back(hk / 10);
  c.scale(z, z);
  text(c, quick ? 'もう ばれちゃった!' : head, 0, 0, { size: 42, font: 'head', align: 'center', base: 'middle', color: f >= 0 ? PAL.goldL : PAL.paperL, stroke: f >= 0 ? PAL.redD : PAL.ink, strokeW: 7, max: 510 });
  c.restore();
  for (const i of s.who) {
    const x = colX(s, i);
    const burnt = s.burn[i] >= 0;
    const fell = s.drop[i] >= 0;
    const lit = f >= 0 && s.w[i] === 1 && !burnt;
    const sting = f >= 8 && struck(i);
    card(v, i, x, w, y0 - 78, y0 + 100, { dim: burnt || fell, ...(burnt ? { tag: 'ばれた!', tagCol: PAL.red } : lit ? { tag: 'わさび!', tagCol: WASABI_D } : {}) });
    if (lit) lump(c, x + w / 2 - 14, y0 - 68, 17);
    face(v, i, x, y0, r, {
      mood: burnt || lit || sting ? 'dizzy' : f >= 0 ? (guilty.length ? 'happy' : 'smug') : s.sw[i] > 1 ? 'scared' : 'normal',
      sweat: f >= 0 || burnt ? 0 : s.sw[i], red: lit ? 0.55 : burnt ? 0.4 : t > T_DRUM && f < 0 ? 0.25 * smooth((t - T_DRUM) / 40) : 0,
      wob: (t > T_DRUM && f < 0 ? 2.2 : 0) + (lit && f < 62 ? 3.5 : 0), lips: burnt || lit, soot: burnt || sting, hair: sting ? clamp((f - 8) / 12, 0, 1) : 0,
    });
  }
  // だまし切ったか、見ぬかれたか
  if (f > 18 && !guilty.length && !quick) text(c, s.burn.some((x) => x >= 0) ? 'のこりは みんな ふつう' : 'みんな ふつうの たこ焼きでした', 270, 142, { size: 27, weight: 800, align: 'center', base: 'middle', color: PAL.paperL, stroke: PAL.ink, strokeW: 5, alpha: clamp((f - 18) / 8, 0, 1) });
  if (f > 18 && guilty.length && guilty.length < n) {
    const ok = guilty.filter((i) => s.fool[i]).length;
    const say = ok === guilty.length ? 'だれも 見ぬけなかった!' : ok ? 'ひとりは だまし通した!' : '見ぬかれた!';
    text(c, say, 270, 142, { size: 27, weight: 800, align: 'center', base: 'middle', color: PAL.paperL, stroke: PAL.ink, strokeW: 5, alpha: clamp((f - 18) / 8, 0, 1) });
  }
  // もらった票の数
  if (t > T_ARROW + 16 && f < 0 && n > 2)
    for (const i of s.who) {
      const q = s.who.filter((j) => s.vote[j] === i).length;
      if (!q) continue;
      const k = back((t - T_ARROW - 16) / 12);
      text(c, `${q}票`, colX(s, i), y0 + (s.vote[i] === NONE || s.vote[i] < 0 ? 208 : 138), { size: (26 + q * 9) * k, font: 'head', align: 'center', base: 'middle', color: q > 1 ? PAL.michiL : PAL.goldL, stroke: PAL.ink, strokeW: 5 });
    }
  // 矢印
  if (t > T_ARROW && f < 26 && !quick) {
    const k = clamp((t - T_ARROW) / 14, 0, 1);
    c.save();
    c.globalAlpha *= clamp((26 - f) / 14, 0, 1);
    for (const i of s.who) {
      const e = s.vote[i];
      const x = colX(s, i);
      const m = s.who.indexOf(i);
      if (e === NONE || n === 2 || e < 0) continue;
      const from = s.who.filter((j) => s.vote[j] === e);
      const spread = (from.indexOf(i) - (from.length - 1) / 2) * 30;
      arrow(c, x + (colX(s, e) > x ? 12 : -12), y0 - 58, colX(s, e) + spread, y0 - 62 - (m % 2) * 5, seatCol(i).base, out(k));
    }
    for (const i of s.who) {
      const e = s.vote[i];
      if (e >= 0 && e !== NONE && n > 2) continue;
      const word = e < 0 ? '……' : n === 2 ? (e === NONE ? 'ふつう!' : 'わさび!') : 'いない!';
      bubble(c, clamp(colX(s, i), 72, 462), y0 + 104, word, { who: i as Seat, size: n === 2 ? 32 : n === 3 ? 25 : 21, k, tail: 'up' });
    }
    c.restore();
  }
  // 炎(見せ場)
  if (f >= 0) {
    const L = n === 4 ? 168 : n === 3 ? 196 : 270;
    for (const i of guilty) flame(c, colX(s, i) + aim(i) * r * 0.25, y0 + r * 0.45, aim(i), L, burst(f - (s.who.indexOf(i) % 2) * 3, 78), v.time + i, -0.1);
    if (guilty.length === n && n > 1 && f > 30) {
      // 全員の炎がまん中でぶつかって、たこ焼きが1つ焼ける
      const k = clamp((f - 30) / 14, 0, 1);
      ball(v, 270, n === 2 ? y0 - 8 - sin(min(1, (f - 30) / 40) * PI) * 50 : lerp(y0 + 10, y0 - 122, out((f - 30) / 34)), { z: 0.6 * back(k), rot: (f - 30) * 0.12 * (1 - smooth((f - 30) / 60)) });
    }
  }
  // 点
  for (const i of s.who) {
    const x = colX(s, i);
    let q = 0;
    const list: [string, number, string][] = [];
    if (s.hit[i]) list.push(['当てた', 2, PAL.indigo]);
    if (s.fool[i]) list.push(['だました', 3, WASABI_D]);
    if (s.blame[i]) list.push(['ぬれぎぬ', s.blame[i], PAL.purpleD]);
    for (const [a, b, col] of list) {
      const k = clamp((t - T_POINT - q * 8) / 12, 0, 1);
      chip(c, a, b, x, y0 + 146 + q * 82, w - 2, col, k);
      q++;
    }
  }
}
export function draw(v: View, s: S, prev: S): void {
  const c = v.c;
  fair(v, 0.42);
  v.parts.draw(c, 'back');
  if (s.ph === DEAL || s.ph === EAT) {
    mine(v, s, prev);
    row(v, s);
    if (s.ph === EAT) bar(v, 204, 1 - (s.t + v.a) / EAT_LEN);
  } else if (s.ph === VOTE) vote(v, s);
  else show(v, s);
  v.parts.draw(c, 'front');
  drawPops(v);
  hudScores(v, s.who, s.score);
  clock(v, s);
  if (s.ph === DEAL) {
    const D = DEAL_LEN[s.rd] - OPEN + 6;
    if (s.rd === 0) banner(v, '画面は 胸の前に!', 12 + s.t, D + 12, { sub: 'のぞかれるな! のぞくな!', y: 420 });
    else if (s.rd < ROUNDS - 1) banner(v, '2回目', s.t, D, { sub: 'つぎは だれに 当たる?', y: 420 });
    else banner(v, 'さいごは 何個か ひみつ!', s.t, D, { sub: s.who.length === 2 ? 'ふたりとも? それとも…' : '0個? 1個? 2個? まさか 全員?', y: 420 });
  }
}

// ───────── 出来事 ─────────
export function onFx(v: View, name: string, x: number, y: number, a: number, b: number): void {
  switch (name) {
    case 'wasabi_open': snd(v, 'wasabi_open'); break;
    case 'wasabi_last': snd(v, 'drum_roll', 270, { vol: 0.7 }); break;
    case 'wasabi_eat': snd(v, 'count_go'); break;
    // もぐもぐの音は、全員に1つだけ。だれのたこ焼きの音か分からないようにする
    case 'wasabi_munch': snd(v, 'wasabi_munch'); break;
    case 'wasabi_sweat': snd(v, 'wasabi_sweat', x, { rate: 0.9 + b * 0.12 }); break;
    case 'wasabi_burn':
      snd(v, 'wasabi_fire', x);
      v.parts.emit('spark', x, y + 10);
      if (v.me === a) jolt(v, 6);
      break;
    case 'wasabi_drop':
      snd(v, 'wasabi_drop', x);
      if (v.me === a) jolt(v, 3);
      break;
    case 'wasabi_ask': snd(v, 'wasabi_ask'); break;
    // 選んだ音は、本人の端末だけ(ほかの端末で鳴ると、いつ押したかが分かる)
    case 'wasabi_pick':
      if (v.me === a) snd(v, 'ui_ok', x, { who: a });
      break;
    case 'wasabi_tick': snd(v, 'tick', 270, { rate: a === 1 ? 1.25 : 1 }); break;
    case 'wasabi_lock': snd(v, 'drum_ka'); break;
    case 'wasabi_arrow': snd(v, 'wasabi_arrow'); break;
    case 'wasabi_drum': snd(v, 'drum_roll'); break;
    case 'wasabi_fire':
      if (!b) snd(v, 'wasabi_fire', x);
      v.parts.emit('spark', x, y + 90);
      if (v.me === a || !b) jolt(v, v.me === a ? 7 : 3);
      break;
    case 'wasabi_calm':
      snd(v, 'wasabi_calm');
      v.parts.emit('wind', 60, 200);
      for (let k = 0; k < 3; k++) v.parts.emit('leaf', 90 + k * 160, 180 + k * 30);
      break;
    case 'wasabi_point': snd(v, a === v.me && b >= 3 ? 'medal' : 'bell', x, { who: a }); break;
    case 'wasabi_done': snd(v, 'wasabi_ask'); break;
  }
}
registerSfx('wasabi_open', (k) => {
  k.taiko({ kind: 'pon', rate: 0.9, vol: 0.9 });
  k.tone({ type: 'triangle', f: [[0, 300], [0.16, 760]], dur: 0.18, vol: 0.5, at: 0.03 });
});
registerSfx('wasabi_munch', (k) => {
  for (const at of [0, 0.11]) k.noise({ kind: 'lp', f: [[0, 900], [0.05, 260]], dur: 0.07, a: 0.01, vol: 0.55, at }), k.tone({ f: [[0, 170], [0.05, 110]], dur: 0.06, vol: 0.4, at });
}, { lv: -8, vary: 0.08 });
registerSfx('wasabi_sweat', (k) => {
  k.tone({ f: [[0, 1500], [0.05, 900], [0.09, 1250]], dur: 0.1, vol: 0.6 });
}, { lv: -5 });
registerSfx('wasabi_fire', (k) => {
  k.noise({ kind: 'lp', f: [[0, 300], [0.09, 2200], [0.6, 500], [0.95, 240]], dur: 0.95, a: 0.04, vol: 1 });
  k.tone({ type: 'sawtooth', f: [[0, 90], [0.1, 190], [0.7, 70]], dur: 0.7, a: 0.03, vol: 0.5, lp: 700 });
  k.grains({ kind: 'fire', dur: 0.8, n: 40, at: 0.08, vol: 0.6 });
  k.taiko({ kind: 'oo', vol: 0.9 });
}, { pri: 3, vary: 0.02, dip: [0.5, 0.8] });
registerSfx('wasabi_drop', (k) => {
  k.tone({ type: 'triangle', f: [[0, 880], [0.26, 240]], dur: 0.28, vol: 0.7 });
  k.taiko({ kind: 'pon', rate: 0.7, vol: 0.9, at: 0.27 });
});
registerSfx('wasabi_ask', (k) => {
  k.taiko({ kind: 'oo_soft', vol: 1 });
  k.pluck({ kind: 'syami', f: k.deg(0), vol: 0.8, at: 0.02 });
  k.pluck({ kind: 'syami', f: k.deg(4), vol: 0.9, at: 0.16 });
});
registerSfx('wasabi_arrow', (k) => {
  k.noise({ f: [[0, 700], [0.16, 3400]], q: 1.4, dur: 0.18, a: 0.08, vol: 0.7 });
  k.taiko({ kind: 'ka', vol: 1, at: 0.2 });
  k.taiko({ kind: 'pon', vol: 0.8, rate: 1.2, at: 0.21 });
}, { pri: 2 });
registerSfx('wasabi_calm', (k) => {
  k.flute({ kind: 'shaku', f: k.deg(2), dur: 0.7, vol: 0.7 });
  k.wood({ kind: 'moku', vol: 0.8, at: 0.75 });
}, { vary: 0 });

export function icon(c: C2D, r: number, t: number): void {
  c.save();
  c.scale(r / 100, r / 100);
  flame(c, 20, 24, 1, 74, 1, t, -0.35);
  c.translate(-14, 12);
  c.save();
  c.scale(0.9, 0.9);
  paintBall(c);
  c.restore();
  // しらんぷりの顔: 横目と、とがらせた口と、汗
  c.fillStyle = PAL.paperL;
  for (const s of [-1, 1]) disc(c, s * 24 - 2, 10, 14, 12), c.fill();
  c.fillStyle = PAL.ink;
  for (const s of [-1, 1]) disc(c, s * 24 - 10, 9, 6, 8), c.fill();
  c.strokeStyle = PAL.ink;
  c.lineWidth = 6;
  c.lineCap = 'round';
  c.beginPath();
  for (const s of [-1, 1]) c.moveTo(s * 24 - 14, -7), c.lineTo(s * 24 + 10, -7);
  c.moveTo(-10, 38);
  c.quadraticCurveTo(4, 30, 16, 37);
  c.stroke();
  drop(c, -62, -18, 13, 0.2);
  c.restore();
}
