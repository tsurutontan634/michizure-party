// にょっきの物の絵: 竹やぶ、たけのこ、茶碗、くわ、手ぬぐい、一覧の札
import { drawFace, drawHero } from '../../art/hero.ts';
import type { HeroMood } from '../../art/hero.ts';
import { bake, hash, mix, whenLost } from '../../art/ink.ts';
import { bow } from '../../art/ui.ts';
import { smooth } from '../../core/dmath.ts';
import { BH, BW } from '../../core/types.ts';
import type { Seat, View } from '../../core/types.ts';
import { PAL, fade, seatCol } from '../kit.ts';
import { GY, TALL } from './rule.ts';

type C2D = CanvasRenderingContext2D;
let bgCv: HTMLCanvasElement | null = null;
const skins = new Map<string, HTMLCanvasElement>();
whenLost(() => ((bgCv = null), skins.clear()));

export const SOILC = ['#8a5a38', '#74482f', '#5f3a29'] as const;
/** 竹やぶと、土の断面。1回だけ焼く */
export function backdrop(v: View): void {
  bgCv ??= bake(BW, BH, v.px, drawBg);
  v.c.drawImage(bgCv, 0, 0, BW, BH);
}
function drawBg(c: C2D): void {
  const g = c.createLinearGradient(0, 0, 0, GY);
  g.addColorStop(0, '#5fae8c');
  g.addColorStop(1, '#e8f0b8');
  c.fillStyle = g;
  c.fillRect(0, 0, BW, GY);
  // 奥から手前へ、竹を3段
  for (let d = 0; d < 3; d++) {
    const col = ['#a9d3a0', '#7dbb86', '#4d9668'][d];
    for (let i = 0; i < 9 - d * 2; i++) {
      const w = 9 + d * 7;
      const x = ((i + 0.5) / (9 - d * 2)) * BW + (hash(i, d) - 0.5) * 46;
      c.fillStyle = col;
      c.fillRect(x - w / 2, 0, w, GY);
      c.fillStyle = fade(PAL.paperL, 0.28);
      c.fillRect(x - w / 2 + 2, 0, w * 0.22, GY);
      c.fillStyle = mix(col, '#1f5a4c', 0.4);
      for (let y = hash(i, d + 7) * 70; y < GY; y += 74 + d * 14) c.fillRect(x - w / 2 - 1.5, y, w + 3, 3);
      for (let n = 0; n < 5; n++) {
        const y = hash(i * 9 + n, d + 3) * 210;
        const e = hash(n, i + d) < 0.5 ? -1 : 1;
        c.fillStyle = mix(col, PAL.leaf, 0.35);
        c.beginPath();
        c.moveTo(x, y);
        c.quadraticCurveTo(x + e * 18, y - 6, x + e * 34, y + 16);
        c.quadraticCurveTo(x + e * 14, y + 10, x, y);
        c.fill();
      }
    }
  }
  // 土。3段の色面
  for (let k = 0; k < 3; k++) {
    c.fillStyle = SOILC[k];
    c.beginPath();
    const y = [GY, GY + 74, GY + 158][k];
    c.moveTo(0, BH);
    c.lineTo(0, y);
    for (let x = 0; x <= BW; x += 45) c.quadraticCurveTo(x + 22, y + (k ? (hash(x, k) - 0.5) * 26 : -3), x + 45, y);
    c.lineTo(BW, BH);
    c.fill();
  }
  for (let i = 0; i < 34; i++) {
    c.fillStyle = [fade(PAL.woodL, 0.35), fade(PAL.woodX, 0.3), fade(PAL.stoneL, 0.4)][i % 3];
    c.beginPath();
    c.ellipse(hash(i, 1) * BW, GY + 26 + hash(i, 2) * 214, 3 + hash(i, 3) * 6, 2 + hash(i, 4) * 4, hash(i, 5) * 3, 0, 7);
    c.fill();
  }
  // 地面の落ち葉
  c.fillStyle = '#6f9a45';
  c.fillRect(0, GY - 5, BW, 12);
  c.fillStyle = '#a7c65b';
  c.fillRect(0, GY - 7, BW, 5);
  for (let i = 0; i < 40; i++) {
    const x = hash(i, 11) * BW;
    c.fillStyle = [PAL.straw, '#b9c75a', PAL.strawD][i % 3];
    c.beginPath();
    c.ellipse(x, GY - 2 + hash(i, 12) * 8, 9, 2.6, (hash(i, 13) - 0.5) * 0.9, 0, 7);
    c.fill();
  }
}
/** たけのこの形。足元の中央が (0,0)、先が (0,-h) */
export function cone(c: C2D, w: number, h: number): void {
  c.beginPath();
  c.moveTo(-w * 0.4, 0);
  c.bezierCurveTo(-w * 0.62, -h * 0.3, -w * 0.42, -h * 0.66, 0, -h);
  c.bezierCurveTo(w * 0.42, -h * 0.66, w * 0.62, -h * 0.3, w * 0.4, 0);
  c.quadraticCurveTo(0, h * 0.05, -w * 0.4, 0);
  c.closePath();
}
/** 皮。先のとがった葉を、左右交互に重ねる。下の皮ほど外側(あとから描く)。ふちは席の色 */
function sheaths(c: C2D, rim: string): void {
  c.lineJoin = c.lineCap = 'round';
  c.fillStyle = '#c99a5f';
  c.fillRect(-60, -TALL - 10, 120, TALL + 30);
  for (let i = 5; i >= 0; i--) {
    const e = i % 2 ? 1 : -1;
    const y = 14 - i * 25; // 葉の付け根
    const tip = e * (30 - i * 4.4);
    const top = y - 74;
    c.beginPath();
    c.moveTo(-e * 62, y + 40);
    c.lineTo(-e * 62, y + 2);
    c.quadraticCurveTo(-e * 6, y - 14, tip, top);
    c.quadraticCurveTo(e * 48, y - 40, e * 66, y - 26);
    c.lineTo(e * 66, y + 40);
    c.closePath();
    c.fillStyle = ['#8a5832', '#b07b45', '#9a673a'][i % 3];
    c.fill();
    c.strokeStyle = rim;
    c.lineWidth = 4.5;
    c.stroke();
    c.strokeStyle = fade(PAL.woodX, 0.32);
    c.lineWidth = 1.7;
    c.beginPath();
    for (const n of [-1, 0, 1]) c.moveTo(tip * 0.5 + n * 17, y + 20), c.quadraticCurveTo(tip * 0.8 + n * 12, y - 24, tip + n * 3, top + 24);
    c.stroke();
    // 葉先の緑
    c.strokeStyle = '#7fae4a';
    c.lineWidth = 7;
    c.beginPath();
    c.moveTo(tip, top + 3);
    c.lineTo(tip + e * 3, top - 5);
    c.stroke();
  }
}
const FACE_Y = -62;
interface Tone { base: string; dark: string; light: string; deep: string }
const MOLE: Tone = { base: '#9a8b86', dark: '#6d5f60', light: '#cfc3ba', deep: '#3a2f36' };
export const toneOf = (seat: number): Tone => (seat < 0 ? MOLE : seatCol(seat));
const SW = 128;
const SH = 224;
/** 皮をかぶった姿(peel=false)と、つるんとした姿。1回だけ焼く */
function skin(v: View, seat: number, peel: boolean): HTMLCanvasElement {
  const key = `${seat}${peel}`;
  let cv = skins.get(key);
  if (cv) return cv;
  const col = toneOf(seat);
  cv = bake(SW, SH, v.px * 1.1, (c) => {
    c.translate(SW / 2, SH - 12);
    c.lineJoin = c.lineCap = 'round';
    cone(c, 96, TALL);
    c.strokeStyle = PAL.paperL;
    c.lineWidth = 7;
    c.stroke();
    c.fillStyle = peel ? '#fffbea' : '#a87443';
    c.fill();
    c.save();
    cone(c, 96, TALL);
    c.clip();
    if (peel) {
      c.fillStyle = '#ecdfae';
      c.beginPath();
      c.ellipse(46, -40, 34, 110, 0.14, 0, 7);
      c.fill();
      c.strokeStyle = '#dccf98';
      c.lineWidth = 2.5;
      for (const y of [-108, -124, -138, -150]) {
        c.beginPath();
        c.moveTo(-40, y);
        c.quadraticCurveTo(0, y + 9, 40, y);
        c.stroke();
      }
      c.fillStyle = fade(PAL.pink, 0.55);
      for (const e of [-1, 1]) {
        c.beginPath();
        c.ellipse(e * 30, -20, 9, 5, 0, 0, 7);
        c.fill();
      }
    } else {
      sheaths(c, col.base);
      c.fillStyle = '#7fae4a';
      c.beginPath();
      c.moveTo(-16, -146);
      c.quadraticCurveTo(0, -136, 16, -146);
      c.lineTo(0, -180);
      c.fill();
      c.fillStyle = fade(PAL.ink, 0.16);
      c.beginPath();
      c.ellipse(50, -50, 24, 110, 0.16, 0, 7);
      c.fill();
    }
    c.restore();
    // 顔の穴のふち
    c.fillStyle = peel ? '#fffbea' : PAL.strawL;
    c.beginPath();
    c.ellipse(0, FACE_Y, 39, 37, 0, 0, 7);
    c.fill();
    c.strokeStyle = col.dark;
    c.lineWidth = 3;
    c.stroke();
    hat(c, seat);
  });
  skins.set(key, cv);
  return cv;
}
/** 先っぽの飾り。土の上に出ているこれだけで、だれか分かる */
function hat(c: C2D, seat: number): void {
  c.save();
  c.translate(0, -TALL);
  c.strokeStyle = PAL.paperL;
  c.lineWidth = 5;
  if (seat === 0) {
    c.beginPath();
    c.moveTo(0, -18);
    c.quadraticCurveTo(12, -2, 32, 12);
    c.quadraticCurveTo(0, 21, -32, 12);
    c.quadraticCurveTo(-12, -2, 0, -18);
    c.stroke();
    c.fillStyle = PAL.woodL;
    c.fill();
    c.strokeStyle = '#2f8a57';
    c.lineWidth = 4;
    c.beginPath();
    c.moveTo(-15, 2);
    c.quadraticCurveTo(0, 7, 15, 2);
    c.stroke();
  } else if (seat === 1) {
    c.fillStyle = PAL.michi;
    c.beginPath();
    c.arc(0, 4, 15, 0, 7);
    c.stroke();
    c.fill();
    c.fillStyle = PAL.paperL;
    c.strokeStyle = PAL.michiD;
    c.lineWidth = 1.5;
    c.beginPath();
    c.moveTo(-15, 1);
    c.lineTo(-34, -10);
    c.lineTo(-27, 2);
    c.lineTo(-35, 14);
    c.lineTo(-15, 9);
    c.quadraticCurveTo(0, 15, 15, 9);
    c.lineTo(15, 1);
    c.quadraticCurveTo(0, 7, -15, 1);
    c.fill();
    c.stroke();
  } else if (seat === 2) {
    c.beginPath();
    c.moveTo(-6, 8);
    c.lineTo(-9, -8);
    c.quadraticCurveTo(4, -30, 24, -20);
    c.quadraticCurveTo(24, -4, 6, 8);
    c.closePath();
    c.stroke();
    c.fillStyle = PAL.ink;
    c.fill();
    c.fillStyle = PAL.gold;
    c.fillRect(-9, 0, 17, 6);
  } else if (seat === 3) bow(c, 0, 2, 50, { color: '#e0336a', dark: '#9c1a4c', edge: PAL.paperL });
  else {
    c.fillStyle = PAL.stone;
    c.beginPath();
    c.arc(0, 6, 12, 0, 7);
    c.stroke();
    c.fill();
  }
  c.restore();
}
/** もぐらの顔(2人のときの助っ人) */
function moleFace(c: C2D, i: number, mood: HeroMood, t: number): void {
  c.fillStyle = MOLE.base;
  c.fillRect(-40, -40, 80, 80);
  c.fillStyle = MOLE.light;
  c.beginPath();
  c.ellipse(0, 16, 21, 15, 0, 0, 7);
  c.fill();
  c.fillStyle = PAL.pink;
  c.beginPath();
  c.ellipse(0, 6, 9, 6.5, 0, 0, 7);
  c.fill();
  c.strokeStyle = c.fillStyle = PAL.ink;
  c.lineWidth = 3;
  const shut = mood === 'sleepy' || mood === 'happy' || (t + i) % 3.1 < 0.12;
  for (const e of [-1, 1]) {
    c.beginPath();
    if (mood === 'dizzy') {
      c.moveTo(e * 15 - 5, -13);
      c.lineTo(e * 15 + 5, -5);
      c.moveTo(e * 15 + 5, -13);
      c.lineTo(e * 15 - 5, -5);
      c.stroke();
    } else if (shut) {
      c.arc(e * 15, -7, 5, Math.PI, 0);
      c.stroke();
    } else {
      c.arc(e * 15 + Math.sin(t * 1.3 + i) * 2, -9, mood === 'scared' ? 5.5 : 4, 0, 7);
      c.fill();
    }
    if (i > 2) {
      c.beginPath();
      c.arc(e * 15, -9, 11, 0, 7);
      c.moveTo(e * 4, -9);
      c.lineTo(0, -9);
      c.stroke();
    }
  }
  c.beginPath();
  if (mood === 'dizzy' || mood === 'scared') c.arc(0, 25, 5, Math.PI, 0);
  else c.arc(0, 17, 6, 0.3, Math.PI - 0.3);
  c.stroke();
}
/** 穴からのぞく顔。原点が顔の中心 */
function face(v: View, i: number, seat: number, mood: HeroMood, look: number, up = 0): void {
  const c = v.c;
  c.save();
  c.beginPath();
  c.ellipse(0, 0, 36, 34, 0, 0, 7);
  c.clip();
  if (seat < 0) moleFace(c, i, mood, v.time);
  else {
    c.fillStyle = seatCol(seat).base;
    c.fillRect(-40, -40, 80, 80);
    const [fx, fy, k] = [[1.6, -20.6, 3.3], [3.4, -21, 3], [2.2, -20.6, 3.1], [2.2, -18.8, 2.9]][seat]; // 手や輪郭が穴に入らない寄せ方
    drawHero(c, { who: seat as Seat, x: -fx * k, y: -fy * k, face: 1, act: 'idle', t: (v.time + seat) % 3, vx: 0, vy: 0, scale: k, mood, look: [look, up], outfit: { hat: 0, color: v.looks[seat]?.color ?? 0 } });
  }
  c.restore();
}
interface Pose { peel?: boolean; mood: HeroMood; look?: number; rot?: number; sx?: number; sy?: number }
export function shoot(v: View, i: number, seat: number, x: number, y: number, o: Pose): void {
  const c = v.c;
  c.save();
  c.translate(x, y);
  c.rotate(o.rot ?? 0);
  c.scale(o.sx ?? 1, o.sy ?? 1);
  c.drawImage(skin(v, seat, o.peel ?? false), -SW / 2, 12 - SH, SW, SH);
  c.translate(0, FACE_Y);
  face(v, i, seat, o.mood, o.look ?? 0);
  c.restore();
}
/** 湯気 */
function steam(c: C2D, x: number, y: number, t: number): void {
  c.lineCap = 'round';
  for (let i = 0; i < 3; i++) {
    const u = (t * 0.7 + i / 3) % 1;
    c.strokeStyle = fade(PAL.paperL, 0.85 * Math.sin(u * Math.PI));
    c.lineWidth = 7;
    const px = x + (i - 1) * 26;
    const py = y - u * 46;
    c.beginPath();
    c.moveTo(px, py);
    c.bezierCurveTo(px + 11, py - 9, px - 11, py - 19, px + 3, py - 29);
    c.stroke();
  }
}
/** たけのこご飯。茶碗の底が (x,y) */
export function bowl(v: View, i: number, seat: number, x: number, y: number, k: number): void {
  const c = v.c;
  const z = k < 1 ? 0.4 + 0.75 * smooth(k) : 1;
  const col = toneOf(seat);
  c.save();
  c.translate(x, y);
  c.scale(z * (k < 1 ? 1.1 : 1), z);
  // ご飯の山
  c.fillStyle = PAL.paperL;
  c.beginPath();
  c.ellipse(0, -52, 58, 53, 0, Math.PI, 0);
  c.fill();
  c.fillStyle = '#f3dba2';
  c.beginPath();
  c.ellipse(0, -52, 53, 48, 0, Math.PI, 0);
  c.fill();
  for (let n = 0; n < 26; n++) {
    const a = Math.PI * (1.04 + 0.92 * hash(n, 4));
    const d = 0.55 + 0.42 * hash(n, 5);
    c.fillStyle = n % 3 ? PAL.rice : '#e4c27c';
    c.beginPath();
    c.ellipse(Math.cos(a) * 52 * d, -52 + Math.sin(a) * 47 * d, 5, 2.6, a, 0, 7);
    c.fill();
  }
  // うす切りのたけのこ
  for (const [px, py, r] of [[-42, -72, -0.7], [42, -74, 0.7], [-18, -104, -0.25], [19, -103, 0.3]]) {
    c.save();
    c.translate(px, py);
    c.rotate(r);
    c.scale(0.21, 0.19);
    cone(c, 96, TALL);
    c.fillStyle = '#fff6cf';
    c.fill();
    c.strokeStyle = '#c79a4c';
    c.lineWidth = 9;
    c.stroke();
    c.beginPath();
    for (const q of [-40, -75, -110]) c.moveTo(-24, q), c.lineTo(24, q);
    c.stroke();
    c.restore();
  }
  c.translate(0, -66);
  c.save();
  c.scale(0.86, 0.86);
  c.fillStyle = PAL.paperL;
  c.beginPath();
  c.ellipse(0, 0, 40, 38, 0, 0, 7);
  c.fill();
  face(v, i, seat, 'dizzy', 0);
  c.restore();
  c.translate(0, 66);
  // 茶碗。席の色
  c.beginPath();
  c.moveTo(-63, -55);
  c.quadraticCurveTo(-56, -5, -22, -2);
  c.lineTo(-20, 5);
  c.lineTo(20, 5);
  c.lineTo(22, -2);
  c.quadraticCurveTo(56, -5, 63, -55);
  c.quadraticCurveTo(0, -30, -63, -55);
  c.closePath();
  c.strokeStyle = PAL.paperL;
  c.lineWidth = 6;
  c.stroke();
  c.fillStyle = col.base;
  c.fill();
  c.strokeStyle = col.deep;
  c.lineWidth = 3;
  c.beginPath();
  c.moveTo(-59, -44);
  c.quadraticCurveTo(0, -19, 59, -44);
  c.stroke();
  c.fillStyle = PAL.paperL;
  for (const q of [-30, 0, 30]) {
    c.beginPath();
    c.arc(q, -19 + (q ? -4 : 0), 5, 0, 7);
    c.fill();
  }
  c.restore();
  if (k >= 1) steam(c, x, y - 112, v.time + i * 0.37);
}
/** くわ。刃の先が (x,y) に当たる。a は振り上げた角度 */
export function hoe(c: C2D, x: number, y: number, a: number): void {
  c.save();
  c.translate(x + 150, y - 30);
  c.rotate(a);
  c.lineCap = c.lineJoin = 'round';
  for (const [col, w] of [[PAL.paperL, 18], [PAL.wood, 11], [PAL.woodL, 4]] as const) {
    c.strokeStyle = col;
    c.lineWidth = w;
    c.beginPath();
    c.moveTo(60, 14);
    c.lineTo(-132, -52);
    c.stroke();
  }
  // 平たい刃が、柄の先から手前へ曲がる
  c.beginPath();
  c.moveTo(-146, -66);
  c.lineTo(-118, -58);
  c.quadraticCurveTo(-118, -14, -134, 34);
  c.lineTo(-164, 28);
  c.quadraticCurveTo(-158, -20, -146, -66);
  c.closePath();
  c.strokeStyle = PAL.paperL;
  c.lineWidth = 6;
  c.stroke();
  c.fillStyle = PAL.stoneD;
  c.fill();
  c.beginPath();
  c.moveTo(-161, 10);
  c.lineTo(-129, 16);
  c.lineTo(-134, 34);
  c.lineTo(-164, 28);
  c.closePath();
  c.fillStyle = PAL.stoneL;
  c.fill();
  c.restore();
}
/** 手ぬぐい。取れそうで取れない所を、ひらひら逃げる */
export function towel(c: C2D, x: number, y: number, t: number): void {
  c.save();
  c.translate(x, y);
  c.rotate(Math.sin(t * 5) * 0.25);
  for (let n = 0; n < 5; n++) {
    const d = Math.sin(t * 9 + n) * 3;
    c.fillStyle = PAL.paperL;
    c.fillRect(-27 + n * 11, -13 + d, 12, 28);
    c.fillStyle = PAL.indigo;
    c.fillRect(-25 + n * 11, (n % 2 ? -11 : 1) + d, 10, 12);
  }
  c.restore();
}
/** 根元の盛り土。たけのこの手前にかぶせる */
export function lip(c: C2D, x: number): void {
  c.fillStyle = SOILC[0];
  c.beginPath();
  c.ellipse(x - 26, GY + 2, 17, 8, 0, 0, 7);
  c.ellipse(x + 26, GY + 2, 17, 8, 0, 0, 7);
  c.fill();
  c.fillStyle = '#a7c65b';
  for (const e of [-1, 1]) {
    c.beginPath();
    c.ellipse(x + e * 29, GY - 4, 13, 3, e * 0.2, 0, 7);
    c.fill();
  }
}
/** 土の割れ目。力が入るほど広がる */
export function crack(c: C2D, x: number, k: number, t: number, own: boolean): void {
  c.strokeStyle = PAL.woodX;
  c.lineCap = 'round';
  c.lineWidth = own ? 5 : 4;
  for (const e of [-1, 1]) {
    c.beginPath();
    c.moveTo(x + e * 14, GY);
    c.lineTo(x + e * (14 + 18 * k), GY + 7);
    c.lineTo(x + e * (14 + 32 * k), GY + 1);
    c.stroke();
  }
  for (let n = 0; n < 6; n++) {
    const u = (t * 3.4 + n * 0.37) % 1;
    const e = n % 2 ? 1 : -1;
    const r = 5 + (n % 3) * 1.6;
    c.fillStyle = SOILC[n % 3];
    c.beginPath();
    c.arc(x + e * (20 + n * 5 + u * 9), GY - 2 - Math.sin(u * Math.PI) * (16 + n * 3) * k, r, 0, 7);
    c.fill();
  }
}
/** 札の絵: 土からにょきっと出た、たけのこ1本 */
export function icon(c: C2D, r: number, t: number): void {
  const z = r / 100;
  c.save();
  c.scale(z, z);
  c.beginPath();
  c.arc(0, 0, 96, 0, 7);
  c.clip();
  c.fillStyle = '#bfe0a4';
  c.fillRect(-100, -100, 200, 200);
  c.fillStyle = '#7dbb86';
  c.fillRect(-74, -100, 16, 200);
  c.fillRect(56, -100, 20, 200);
  c.fillStyle = PAL.leafD;
  for (const y of [-56, 4]) c.fillRect(-76, y, 20, 4), c.fillRect(54, y + 20, 24, 4);
  c.save();
  c.translate(0, 66 + Math.sin(t * 3) * 3);
  c.scale(1.16, 0.94);
  cone(c, 104, TALL);
  c.strokeStyle = PAL.paperL;
  c.lineWidth = 9;
  c.lineJoin = 'round';
  c.stroke();
  c.fillStyle = '#a26f3f';
  c.fill();
  c.clip();
  sheaths(c, PAL.strawL);
  c.restore();
  drawFace(c, 1, 0, 16, 36, 'happy');
  c.fillStyle = SOILC[0];
  c.beginPath();
  c.ellipse(0, 100, 120, 44, 0, 0, 7);
  c.fill();
  c.restore();
}
