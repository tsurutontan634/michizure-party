// だるまさんの場面: 夕焼けの道、大きな松、旗、唱えた文字の札
import { bake, fade, hash, mix, whenLost } from '../../art/ink.ts';
import { text } from '../../art/ui.ts';
import { clamp, smooth } from '../../core/dmath.ts';
import { BH, BW } from '../../core/types.ts';
import type { View } from '../../core/types.ts';
import { PAL } from '../kit.ts';
import { BACK, CHANT, FLAG, FULL, LANE, NEED, SAY, STARE, START, TURN, TWITCH } from './sim.ts';
import type { S } from './sim.ts';

type C2D = CanvasRenderingContext2D;
const TAU = Math.PI * 2;
export const ROAD = 318; // 道の奥の端
export const LINE = START + 27; // 線(体の前)
const disc = (c: C2D, x: number, y: number, rx: number, ry = rx, rot = 0): void => {
  c.beginPath();
  c.ellipse(x, y, rx, ry, rot, 0, TAU);
  c.fill();
};

let ground: { px: number; cv: HTMLCanvasElement } | null = null;
let tree: { px: number; cv: HTMLCanvasElement } | null = null;
whenLost(() => (ground = tree = null));
const GY = ROAD - 26;
export function drawGround(v: View): void {
  const px = Math.min(2, Math.max(0.6, v.px));
  if (!ground || Math.abs(ground.px - px) > 0.01) ground = { px, cv: bake(BW, BH - GY, px, paintGround) };
  v.c.drawImage(ground.cv, 0, GY, BW, BH - GY);
}
function paintGround(g: C2D): void {
  g.translate(0, -GY);
  // 奥の草。切り紙の波
  const hill = (y: number, amp: number, step: number, seed: number, col: string, edge = true): void => {
    g.beginPath();
    g.moveTo(-10, BH);
    g.lineTo(-10, y);
    for (let x = -10, i = 0; x < BW + step; x += step, i++) g.quadraticCurveTo(x + step / 2, y - amp * (0.5 + hash(i, seed)), x + step, y);
    g.lineTo(BW + 20, BH);
    g.closePath();
    if (edge) {
      g.strokeStyle = PAL.paperL;
      g.lineWidth = 5;
      g.stroke();
    }
    g.fillStyle = col;
    g.fill();
  };
  hill(ROAD - 6, 20, 27, 3, '#4f7d57');
  hill(ROAD + 1, 14, 21, 8, '#6d9a5a', false);
  g.fillStyle = '#d9a474';
  g.fillRect(0, ROAD, BW, BH - ROAD);
  g.fillStyle = '#c48b61';
  g.fillRect(0, ROAD, BW, 6);
  // 3本の走る道。明るさを変えて、だれがどこを走るか見やすく
  LANE.forEach((y, i) => {
    g.fillStyle = i & 1 ? '#e3b484' : '#ddab7b';
    g.fillRect(0, y - 40, BW, 86);
    g.fillStyle = fade(PAL.paperL, 0.22);
    g.fillRect(0, y - 41, BW, 2.5);
  });
  g.fillStyle = '#c48b61';
  g.fillRect(0, LANE[2] + 34, BW, 60);
  for (let i = 0; i < 90; i++) {
    const y = ROAD + 14 + hash(i, 5) * 240;
    g.fillStyle = i % 3 ? fade('#a86c4a', 0.35) : fade(PAL.paperL, 0.3);
    disc(g, hash(i, 2) * BW, y, 3 + hash(i, 9) * 8, 1.6 + hash(i, 4) * 1.4);
  }
  // 手前の草
  g.lineJoin = 'round';
  for (let i = 0; i < 16; i++) {
    const x = i * 36 + hash(i, 12) * 20 - 6;
    const y = BH + 4;
    const h = 22 + hash(i, 13) * 16;
    g.beginPath();
    for (const [d, q] of [[-11, 0.7], [0, 1], [10, 0.78]] as const) {
      g.moveTo(x + d - 5, y);
      g.quadraticCurveTo(x + d * 1.2, y - h * q * 0.6, x + d * 1.9, y - h * q);
      g.quadraticCurveTo(x + d * 1.1 + 4, y - h * q * 0.5, x + d + 6, y);
    }
    g.fillStyle = i & 1 ? '#4f7d57' : '#6d9a5a';
    g.fill();
  }
  // 線。地面に引いた白い粉
  const chalk = (x: number, col: string, w: number, seed: number): void => {
    g.fillStyle = col;
    for (let y = ROAD + 10; y < LANE[2] + 32; y += 4) g.fillRect(x - w / 2 + (hash(y, seed) - 0.5) * 2.4, y, w, 4.6);
  };
  chalk(LINE, PAL.paperL, 7, 1);
  chalk(FLAG, PAL.goldL, 6, 2);
}
/** 3分の2の旗。番の終わりに、ここを越えていれば+1 */
export function drawFlag(v: View, lit: boolean): void {
  const c = v.c;
  const y = ROAD + 12;
  const w = Math.sin(v.time * 3) * 3;
  c.save();
  c.translate(FLAG, y);
  c.lineCap = 'round';
  for (const [q, s] of [[9, PAL.paperL], [4.5, PAL.woodD]] as const) {
    c.strokeStyle = s;
    c.lineWidth = q;
    c.beginPath();
    c.moveTo(0, 0);
    c.lineTo(0, -66);
    c.stroke();
  }
  c.beginPath();
  c.moveTo(2, -66);
  c.quadraticCurveTo(24, -72 + w, 50, -64 + w);
  c.lineTo(42 + w * 0.5, -48 + w * 0.6);
  c.lineTo(50, -31 + w);
  c.quadraticCurveTo(24, -39 + w, 2, -33);
  c.closePath();
  c.strokeStyle = PAL.paperL;
  c.lineWidth = 5;
  c.lineJoin = 'round';
  c.stroke();
  c.fillStyle = lit ? PAL.red : PAL.gold;
  c.fill();
  text(c, '+1', 23, -49 + w * 0.5, { size: 22, font: 'head', align: 'center', base: 'middle', color: lit ? PAL.paperL : PAL.ink });
  c.restore();
}
/** 大きな松。幹は鬼のすぐ右 */
const TW = 250;
const TH = 420;
const TX = BW - 200;
export function drawTree(v: View, jolt = 0): void {
  const px = Math.min(2, Math.max(0.6, v.px));
  if (!tree || Math.abs(tree.px - px) > 0.01) tree = { px, cv: bake(TW, TH, px, paintTree) };
  v.c.drawImage(tree.cv, TX + jolt, 70, TW, TH);
}
function paintTree(g: C2D): void {
  g.translate(-TX, -70);
  g.lineJoin = g.lineCap = 'round';
  const trunk = (): void => {
    g.beginPath();
    g.moveTo(488, 482);
    g.quadraticCurveTo(506, 440, 500, 380);
    g.quadraticCurveTo(494, 300, 512, 230);
    g.quadraticCurveTo(516, 190, 506, 150);
    g.lineTo(600, 130);
    g.lineTo(600, 490);
    g.quadraticCurveTo(560, 474, 530, 484);
    g.quadraticCurveTo(508, 474, 488, 482);
    g.closePath();
  };
  // 左へのびる枝
  for (const [w, s] of [[24, PAL.paperL], [18, PAL.woodX], [10, PAL.woodD]] as const) {
    g.strokeStyle = s;
    g.lineWidth = w;
    g.beginPath();
    g.moveTo(520, 250);
    g.quadraticCurveTo(480, 226, 430, 232);
    g.moveTo(520, 190);
    g.quadraticCurveTo(480, 172, 452, 160);
    g.stroke();
  }
  trunk();
  g.strokeStyle = PAL.paperL;
  g.lineWidth = 7;
  g.stroke();
  g.fillStyle = PAL.woodX;
  g.fill();
  g.save();
  trunk();
  g.clip();
  g.fillStyle = PAL.woodD;
  g.beginPath();
  g.moveTo(480, 500);
  g.quadraticCurveTo(504, 440, 498, 380);
  g.quadraticCurveTo(492, 300, 510, 230);
  g.lineTo(505, 140);
  g.lineTo(530, 130);
  g.quadraticCurveTo(524, 300, 532, 500);
  g.fill();
  // うろこの木の皮
  g.strokeStyle = fade(PAL.woodL, 0.75);
  g.lineWidth = 3;
  for (let i = 0; i < 22; i++) {
    const y = 160 + i * 15;
    const x = 508 + (i % 3) * 11;
    g.beginPath();
    g.moveTo(x - 7, y);
    g.quadraticCurveTo(x, y + 9, x + 7, y);
    g.stroke();
  }
  g.restore();
  // しめ縄と紙垂
  for (const [w, s] of [[21, PAL.paperL], [15, PAL.strawD], [9, PAL.straw]] as const) {
    g.strokeStyle = s;
    g.lineWidth = w;
    g.beginPath();
    g.moveTo(503, 322);
    g.quadraticCurveTo(524, 336, 560, 332);
    g.stroke();
  }
  g.strokeStyle = PAL.strawD;
  g.lineWidth = 2.5;
  for (let i = 0; i < 5; i++) {
    g.beginPath();
    g.moveTo(503 + i * 10, 320 + i * 2);
    g.lineTo(510 + i * 10, 334 + i * 1.5);
    g.stroke();
  }
  g.fillStyle = PAL.paperL;
  g.beginPath();
  for (const [x, y] of [[522, 340]]) {
    g.moveTo(x, y);
    g.lineTo(x + 12, y + 2);
    g.lineTo(x + 8, y + 13);
    g.lineTo(x + 17, y + 15);
    g.lineTo(x + 8, y + 33);
    g.lineTo(x + 9, y + 21);
    g.lineTo(x - 1, y + 19);
  }
  g.fill();
  // 葉。雲のような松の形
  const tuft = (x: number, y: number, r: number, n: number): void => {
    const path = (k: number): void => {
      g.beginPath();
      for (let i = 0; i < n; i++) {
        const u = n > 1 ? i / (n - 1) : 0.5;
        const rr = r * (0.62 + 0.38 * Math.sin(u * Math.PI)) + k;
        const xx = x + (u - 0.5) * r * n * 0.8;
        const yy = y - Math.sin(u * Math.PI) * r * 0.5;
        g.moveTo(xx + rr, yy);
        g.arc(xx, yy, rr, Math.PI, TAU);
        g.lineTo(xx + rr, yy + 8 + k * 0.4);
        g.lineTo(xx - rr, yy + 8 + k * 0.4);
        g.closePath();
      }
    };
    path(3.4);
    g.fillStyle = PAL.paperL;
    g.fill();
    path(0);
    g.fillStyle = PAL.pine;
    g.fill();
    g.save();
    path(0);
    g.clip();
    g.translate(-4, -7);
    g.fillStyle = '#2f7a5c';
    path(-3);
    g.fill();
    g.strokeStyle = fade(PAL.leafL, 0.5);
    g.lineWidth = 2;
    for (let i = 0; i < n * 7; i++) {
      const xx = x + (hash(i, x) - 0.5) * r * n * 0.95;
      const yy = y - hash(i, y) * r * 0.95;
      g.beginPath();
      g.moveTo(xx - 5, yy - 5);
      g.lineTo(xx, yy);
      g.lineTo(xx + 5, yy - 5);
      g.stroke();
    }
    g.restore();
  };
  tuft(434, 236, 26, 3);
  tuft(520, 268, 24, 3);
  tuft(450, 168, 28, 3);
  tuft(520, 196, 32, 3);
  tuft(502, 138, 34, 3);
}

/** 唱えた文字。4文字目からは、いつ振り向いてもおかしくないので、赤くなっていく */
export function drawSay(v: View, s: S, mine: boolean): void {
  const c = v.c;
  const W = 49;
  const x0 = (BW - W * FULL) / 2 + W / 2;
  const y = 92;
  const hot = s.ph === TWITCH || s.ph === TURN || s.ph === STARE;
  const t = s.t + v.a;
  if (s.ph === STARE) {
    // にらみの帯
    const k = smooth(clamp(t / 6, 0, 1));
    c.save();
    c.translate(BW / 2, y);
    c.scale(1, 0.3 + 0.7 * k);
    c.fillStyle = PAL.paperL;
    c.fillRect(-BW / 2, -33, BW, 66);
    c.fillStyle = PAL.redD;
    c.fillRect(-BW / 2, -29, BW, 58);
    c.fillStyle = PAL.red;
    c.fillRect(-BW / 2, -29, BW, 50);
    text(c, mine ? 'じーーーっ' : 'うごくな!', 0, -2, { size: 40, font: 'head', align: 'center', base: 'middle', color: PAL.paperL, stroke: PAL.michiX, strokeW: 6, track: 0.08 });
    c.restore();
    return;
  }
  c.save();
  if (hot) c.translate(Math.sin(v.time * 70) * 2.5, 0);
  for (let i = 0; i < FULL; i++) {
    const on = i < s.n && s.ph !== BACK;
    const x = x0 + i * W;
    const danger = i >= NEED - 1;
    const pop = on && i === s.n - 1 ? Math.max(0, 1 - (s.gap + v.a) / 9) : 0;
    const col = danger ? mix(PAL.gold, PAL.red, clamp((i - 3) / 5, 0, 1)) : PAL.paper;
    c.save();
    c.translate(x, y - pop * 5);
    c.scale(1 + pop * 0.45, 1 + pop * 0.45);
    c.rotate(on ? ((i * 37) % 7 - 3) * 0.014 : 0);
    c.beginPath();
    c.roundRect(-22, -26, 44, 52, 9);
    if (on) {
      c.fillStyle = PAL.paperL;
      c.fill();
      c.beginPath();
      c.roundRect(-19.5, -23.5, 39, 47, 7);
      c.fillStyle = hot ? PAL.red : col;
      c.fill();
      const dark = !hot && i < 6;
      text(c, SAY[i], 0, 1, { size: 36, font: 'head', align: 'center', base: 'middle', color: dark ? PAL.ink : PAL.paperL, ...(dark ? {} : { stroke: PAL.michiX, strokeW: 4 }) });
    } else {
      c.fillStyle = fade(PAL.ink, 0.42);
      c.fill();
      c.lineWidth = 3;
      c.strokeStyle = danger ? fade(col, 0.95) : fade(PAL.paperL, 0.55);
      c.stroke();
      // 次に出る文字は、鬼にだけ薄く見せる
      if (mine && i === s.n && s.ph === CHANT) text(c, SAY[i], 0, 1, { size: 36, font: 'head', align: 'center', base: 'middle', color: PAL.paperL, alpha: 0.4 + 0.25 * Math.sin(v.time * 7) });
    }
    c.restore();
  }
  c.restore();
}
