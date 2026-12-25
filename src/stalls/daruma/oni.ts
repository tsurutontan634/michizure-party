// 鬼の絵。後ろ姿(背中に「鬼」の札)、ぴくっ、くるっ、飛び出した目玉
import { drawHero, lastFace } from '../../art/hero.ts';
import type { HeroPose } from '../../art/hero.ts';
import { PAL, SEAT_COL, fade } from '../../art/ink.ts';
import type { Seat } from '../../art/ink.ts';
import { text } from '../../art/ui.ts';
import { clamp, smooth } from '../../core/dmath.ts';
import type { View } from '../../core/types.ts';
import { shade } from '../kit.ts';
import { BACK, CAUGHT, CLOSE, FIN, INTRO, LANE, ONI_X, ONI_Y, STARE, STARE_MAX, TURN, TWITCH, T_SPIN, oniOf, runners } from './sim.ts';
import type { S } from './sim.ts';

type C2D = CanvasRenderingContext2D;
const TAU = Math.PI * 2;
export const BIG = 3.15;
/** 目玉が見ている所。絵だけの値 */
const gaze = { x: 200, y: 440, on: 0 };

/** だれを見るか: すべっている人。居なければ、道をゆっくり見わたす */
function aim(v: View, s: S): void {
  let tx = 210 + Math.sin(s.t * 0.045) * 130;
  let ty = 450;
  let far = -1;
  for (const i of runners(s)) {
    const r = s.r[i];
    if (r.st === CAUGHT && r.x > far) (far = r.x), (tx = r.x), (ty = LANE[r.lane] - 40);
  }
  const k = 1 - Math.exp(-(v.dt || 1 / 60) * 7);
  gaze.x += (tx - gaze.x) * k;
  gaze.y += (ty - gaze.y) * k;
}
/** 目から出る光の帯。道の上に、うすく */
export function drawGaze(v: View, s: S): void {
  if (s.ph !== STARE) return void (gaze.x = 330);
  aim(v, s);
  const c = v.c;
  const k = smooth(clamp((s.t + v.a) / 8, 0, 1));
  const [ex, ey] = [ONI_X - 20, ONI_Y - 74];
  const dx = gaze.x - ex;
  const dy = gaze.y - ey;
  const l = Math.sqrt(dx * dx + dy * dy) || 1;
  const L = Math.max(l + 60, 120) * k;
  const [ux, uy] = [dx / l, dy / l];
  const w = 70 * k;
  c.save();
  for (const [q, a] of [[1, 0.34], [0.55, 0.4]] as const) {
    c.fillStyle = fade(PAL.goldL, a);
    c.beginPath();
    c.moveTo(ex - uy * 14, ey + ux * 14);
    c.lineTo(ex + ux * L - uy * w * q, ey + uy * L + ux * w * q);
    c.lineTo(ex + ux * L + uy * w * q, ey + uy * L - ux * w * q);
    c.lineTo(ex + uy * 14, ey - ux * 14);
    c.fill();
  }
  c.restore();
}
/** 飛び出した目玉。(x,y) は顔の中心 */
function eyeballs(c: C2D, x: number, y: number, k: number, who: Seat, t: number): void {
  const col = SEAT_COL[who];
  for (const d of [1, -1]) {
    const ex = x + d * 20 - k * 10;
    const ey = y + (d > 0 ? 1 : 0) - k * 3;
    const r = 15 + 11 * k;
    c.fillStyle = PAL.ink;
    c.beginPath();
    c.arc(ex, ey, r + 3, 0, TAU);
    c.fill();
    c.fillStyle = PAL.white;
    c.beginPath();
    c.arc(ex, ey, r, 0, TAU);
    c.fill();
    // 血走り
    c.strokeStyle = PAL.redL;
    c.lineWidth = 2;
    c.beginPath();
    for (const a of [-0.7, 0.2, 1]) {
      c.moveTo(ex + Math.cos(a) * r * 0.95, ey + Math.sin(a) * r * 0.95);
      c.lineTo(ex + Math.cos(a + 0.14) * r * 0.62, ey + Math.sin(a + 0.14) * r * 0.62);
    }
    c.stroke();
    const dx = gaze.x - ex;
    const dy = gaze.y - ey;
    const l = Math.sqrt(dx * dx + dy * dy) || 1;
    const px = ex + (dx / l) * r * 0.5;
    const py = ey + (dy / l) * r * 0.5;
    c.fillStyle = PAL.ink;
    c.beginPath();
    c.arc(px, py, r * 0.4 + Math.sin(t * 30) * 0.4, 0, TAU);
    c.fill();
    c.fillStyle = PAL.white;
    c.beginPath();
    c.arc(px - 2.5, py - 3, r * 0.13, 0, TAU);
    c.fill();
  }
  // 怒り眉
  c.lineCap = 'round';
  for (const [w, q] of [[11, PAL.paperL], [7, col.deep]] as const) {
    c.strokeStyle = q;
    c.lineWidth = w;
    c.beginPath();
    c.moveTo(x - 53, y - 22 - k * 5);
    c.lineTo(x - 14, y - 15);
    c.moveTo(x + 30, y - 28 - k * 5);
    c.lineTo(x - 6, y - 15);
    c.stroke();
  }
}
/** 顔を隠して、後ろ姿にする。背中に「鬼」の札 */
function backside(c: C2D, who: Seat): void {
  const col = SEAT_COL[who];
  const f = lastFace();
  const rx = who === 3 ? 13.2 : who === 0 ? 10 : 11.8;
  c.save();
  c.translate(f.x, f.y);
  c.rotate(f.rot);
  c.fillStyle = col.base;
  c.beginPath();
  c.ellipse(-0.8, 2.6, rx, 9.4, 0, 0, TAU);
  c.fill();
  c.restore();
}
function badge(c: C2D, x: number, y: number, z: number, rot: number): void {
  c.save();
  c.translate(x, y);
  c.rotate(rot);
  c.scale(z, z);
  c.fillStyle = PAL.paperL;
  c.beginPath();
  c.roundRect(-20, -20, 40, 42, 5);
  c.fill();
  c.fillStyle = PAL.red;
  c.beginPath();
  c.roundRect(-17, -17, 34, 36, 4);
  c.fill();
  text(c, '鬼', 0, 2, { size: 28, font: 'head', align: 'center', base: 'middle', color: PAL.paperL });
  c.restore();
}
/** 頭のつの */
function horns(c: C2D, x: number, y: number, z: number): void {
  c.lineJoin = 'round';
  for (const d of [-1, 1]) {
    c.beginPath();
    c.moveTo(x + d * 9 * z, y);
    c.quadraticCurveTo(x + d * 14 * z, y - 14 * z, x + d * 21 * z, y - 21 * z);
    c.quadraticCurveTo(x + d * 25 * z, y - 7 * z, x + d * 22 * z, y + 3 * z);
    c.closePath();
    c.strokeStyle = PAL.paperL;
    c.lineWidth = 6;
    c.stroke();
    c.fillStyle = PAL.gold;
    c.fill();
    c.strokeStyle = PAL.goldD;
    c.lineWidth = 2.5;
    c.beginPath();
    c.moveTo(x + d * 14 * z, y - 7 * z);
    c.lineTo(x + d * 23 * z, y - 5 * z);
    c.stroke();
  }
}
const HORN_Y = [-117, -103, -98, -93];
export function drawOni(v: View, s: S, touched: number): void {
  const c = v.c;
  const who = oniOf(s) as Seat;
  const t = s.t + v.a;
  let x = ONI_X;
  let y = ONI_Y;
  let sx = 1;
  let sy = 1;
  let back = s.ph !== STARE;
  let eye = 0;
  let lean = 0.05;
  const say = Math.max(0, 1 - (s.gap + v.a) / 8);
  if (s.ph === INTRO) back = t > 50;
  else if (s.ph === TWITCH) {
    // 肩がぴくっ
    const k = Math.sin(clamp(t / 9, 0, 1) * Math.PI);
    sy = 1 + k * 0.13;
    sx = 1 - k * 0.07;
    y -= k * 9;
    x += Math.sin(t * 2.6) * 3;
  } else if (s.ph === TURN) {
    const u = clamp(t / T_SPIN, 0, 1);
    back = u < 0.5;
    sx = Math.max(0.12, Math.abs(1 - u * 2));
    y -= Math.sin(u * Math.PI) * 14;
    eye = clamp((u - 0.6) / 0.4, 0, 1);
    lean = 0;
  } else if (s.ph === STARE) {
    // ぐいっと身を乗り出す。長くにらむほど近づく
    eye = 1 + 0.12 * Math.sin(clamp(t / 10, 0, 1) * Math.PI);
    x -= 10 + smooth(clamp(t / STARE_MAX, 0, 1)) * 12;
    lean = -0.12;
  } else if (s.ph === BACK) {
    const u = clamp(t / 12, 0, 1);
    back = u > 0.5;
    sx = Math.max(0.12, Math.abs(1 - u * 2));
    // ひと息
    sy = u >= 1 ? 1 + Math.sin((t - 12) * 0.22) * 0.05 : 1;
  } else if (s.ph === CLOSE || s.ph === FIN) back = false;
  else sy = 1 - say * 0.07;
  if (touched > 0) x += Math.sin(touched * 1.7) * 5 * (touched / 20);
  shade(c, x, ONI_Y + 2, 46, 0.3);
  const pose: HeroPose = { who, x: 0, y: 0, face: back ? 1 : -1, act: back ? 'idle' : s.ph === CLOSE ? 'idle' : 'brace', t: v.time, vx: 0, vy: 0, scale: BIG, mood: back ? 'normal' : 'angry', outfit: v.looks[who], angle: lean };
  if (s.ph === INTRO && !back) (pose.act = 'cheer'), (pose.mood = 'smug');
  if (s.ph === CLOSE) pose.mood = 'normal';
  c.save();
  c.translate(x, y);
  c.scale(sx, sy);
  drawHero(c, pose);
  const f = lastFace();
  if (back) {
    c.save();
    c.translate(0, -17 * BIG);
    c.rotate(lean);
    c.scale(BIG, BIG);
    c.translate(0, 17);
    backside(c, who);
    c.restore();
    badge(c, 7, -49, 1.18 + say * 0.18, 0.04);
  }
  horns(c, 0, HORN_Y[who], 1.15);
  if (eye > 0) eyeballs(c, -f.x * BIG, f.y * BIG, eye, who, v.time);
  c.restore();
  if (s.ph === TWITCH) {
    // ぴくっの線
    c.strokeStyle = PAL.paperL;
    c.lineWidth = 6;
    c.lineCap = 'round';
    const k = clamp(t / 5, 0, 1);
    c.beginPath();
    for (const a of [-2.7, -2.2, -1.57, -0.95]) {
      c.moveTo(x + Math.cos(a) * 76, y - 58 + Math.sin(a) * 84);
      c.lineTo(x + Math.cos(a) * (82 + 22 * k), y - 58 + Math.sin(a) * (90 + 22 * k));
    }
    c.stroke();
  }
}
