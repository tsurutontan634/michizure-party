// 狸はだれだ: 狸の絵と、席を持たない飾りの描き手(かかし・こけし)の顔
import { drawFace } from '../../art/hero.ts';
import type { HeroMood, Seat } from '../../art/hero.ts';
import { text } from '../../art/ui.ts';
import type { View } from '../../core/types.ts';
import { PAL, fade, seatCol } from '../kit.ts';
import { seated } from './board.ts';
import type { S } from './board.ts';
import { leaf } from './brush.ts';
import type { C2D } from './brush.ts';

const FUR = '#b87b45';
const FUR_D = '#8a5531';
const FUR_L = '#d79c62';
const DARK = '#4a2c27';
const CREAM = '#fbe9c6';
export type TanukiMood = 'pop' | 'smug' | 'cry';

function oval(c: C2D, x: number, y: number, a: number, b: number, rot = 0): void {
  c.moveTo(x + a, y);
  c.ellipse(x, y, a, b, rot, 0, Math.PI * 2);
}
function fill(c: C2D, col: string, d: () => void): void {
  c.fillStyle = col;
  c.beginPath();
  d();
  c.fill();
}
/** 狸。(x,y) は座った尻の下、h は葉っぱを除いた高さ。t は秒 */
export function tanuki(c: C2D, x: number, y: number, h: number, mood: TanukiMood, t: number, rope = mood === 'cry'): void {
  const hop = mood === 'smug' ? Math.abs(Math.sin(t * 7)) : 0;
  const sob = mood === 'cry' ? Math.sin(t * 22) * 1.6 : 0;
  c.save();
  c.translate(x + sob, y);
  c.scale(h / 300, (h / 300) * (1 - hop * 0.03));
  c.lineJoin = c.lineCap = 'round';
  const wag = Math.sin(t * (mood === 'smug' ? 9 : 3)) * 0.16;
  const tail = (): void => {
    c.moveTo(70, -20);
    c.bezierCurveTo(150 + wag * 60, 10, 210 + wag * 120, -60, 168 + wag * 160, -138);
    c.bezierCurveTo(140 + wag * 120, -112, 120, -96, 66, -92);
    c.closePath();
  };
  const body = (): void => {
    c.moveTo(-60, -140);
    c.bezierCurveTo(-116, -100, -122, -4, -74, 0);
    c.lineTo(74, 0);
    c.bezierCurveTo(122, -4, 116, -100, 60, -140);
    c.closePath();
  };
  const ears = (): void => {
    oval(c, -78, -272, 34, 38, -0.3);
    oval(c, 78, -272, 34, 38, 0.3);
  };
  const head = (): void => {
    c.moveTo(0, -300);
    c.bezierCurveTo(92, -300, 116, -246, 132, -186);
    c.bezierCurveTo(150, -128, 70, -110, 0, -110);
    c.bezierCurveTo(-70, -110, -150, -128, -132, -186);
    c.bezierCurveTo(-116, -246, -92, -300, 0, -300);
    c.closePath();
  };
  // 切り紙の白い縁
  c.strokeStyle = c.fillStyle = PAL.paperL;
  c.lineWidth = 22;
  for (const d of [tail, body, ears, head]) {
    c.beginPath();
    d();
    c.stroke();
    c.fill();
  }
  fill(c, FUR_D, tail);
  c.save();
  c.beginPath();
  tail();
  c.clip();
  fill(c, DARK, () => oval(c, 182 + wag * 160, -132, 50, 40));
  c.restore();
  fill(c, FUR_D, body);
  // 腹
  fill(c, CREAM, () => oval(c, 0, -56, 74, 62));
  fill(c, '#ecd2a2', () => oval(c, 0, -30, 5, 6));
  // 足
  for (const s of [-1, 1]) fill(c, DARK, () => oval(c, s * 58, -8, 34, 15));
  if (rope) {
    // 縄でぐるぐる
    for (const yy of [-104, -80, -56]) {
      c.strokeStyle = PAL.woodX;
      c.lineWidth = 21;
      c.beginPath();
      c.moveTo(-98, yy - 4);
      c.quadraticCurveTo(0, yy + 22, 98, yy - 4);
      c.stroke();
      c.strokeStyle = PAL.strawL;
      c.lineWidth = 14;
      c.stroke();
      c.strokeStyle = PAL.strawD;
      c.lineWidth = 3;
      c.beginPath();
      for (let k = -4; k <= 4; k++) {
        const yb = yy + 9 - k * k * 0.8;
        c.moveTo(k * 21 - 6, yb - 6);
        c.lineTo(k * 21 + 6, yb + 6);
      }
      c.stroke();
    }
  } else {
    // 腕。得意顔なら、腹づつみを打つ
    const beat = Math.sin(t * 14);
    for (const s of [-1, 1]) {
      const up = mood === 'smug' ? Math.max(0, beat * s) : 0;
      const px = mood === 'smug' ? s * (44 + up * 34) : s * 112;
      const py = mood === 'smug' ? -70 - up * 18 : -176;
      c.strokeStyle = DARK;
      c.lineWidth = 32;
      c.beginPath();
      c.moveTo(s * 82, -108);
      c.quadraticCurveTo(s * 124, -90, px, py);
      c.stroke();
    }
  }
  fill(c, DARK, ears);
  fill(c, '#d98a6c', () => (oval(c, -76, -266, 17, 20, -0.3), oval(c, 76, -266, 17, 20, 0.3)));
  fill(c, FUR, head);
  c.save();
  c.beginPath();
  head();
  c.clip();
  fill(c, FUR_L, () => oval(c, -40, -306, 120, 44, -0.16));
  fill(c, FUR_D, () => oval(c, 30, -100, 150, 30, -0.05));
  // 目のまわりの黒
  fill(c, DARK, () => (oval(c, -62, -190, 50, 35, -0.42), oval(c, 62, -190, 50, 35, 0.42)));
  fill(c, CREAM, () => oval(c, 0, -146, 52, 38));
  fill(c, CREAM, () => (oval(c, -46, -248, 20, 9, -0.35), oval(c, 46, -248, 20, 9, 0.35)));
  c.restore();
  if (mood !== 'pop') fill(c, fade('#ff7d6a', 0.8), () => (oval(c, -96, -152, 17, 11), oval(c, 96, -152, 17, 11)));
  // 目
  if (mood === 'smug') {
    c.strokeStyle = PAL.paperL;
    c.lineWidth = 9;
    c.beginPath();
    for (const s of [-1, 1]) {
      c.moveTo(s * 54 - 20, -186);
      c.quadraticCurveTo(s * 54, -212, s * 54 + 20, -186);
    }
    c.stroke();
  } else {
    const r = mood === 'pop' ? 24 : 21;
    fill(c, PAL.white, () => (oval(c, -52, -196, r, r + 2), oval(c, 52, -196, r, r + 2)));
    const q = mood === 'pop' ? 8 : 12;
    fill(c, PAL.ink, () => (oval(c, -50, -194, q, q + 1), oval(c, 50, -194, q, q + 1)));
    fill(c, PAL.white, () => (oval(c, -54, -200, 4, 4), oval(c, 46, -200, 4, 4)));
  }
  // 鼻と口
  fill(c, PAL.ink, () => oval(c, 0, -168, 16, 11));
  c.strokeStyle = PAL.ink;
  c.lineWidth = 6;
  c.beginPath();
  if (mood === 'smug') {
    c.moveTo(-28, -146);
    c.quadraticCurveTo(0, -128, 28, -146);
    c.stroke();
    fill(c, '#f0566b', () => {
      c.moveTo(-14, -139);
      c.lineTo(14, -139);
      c.lineTo(13, -118);
      c.quadraticCurveTo(0, -102, -13, -118);
      c.closePath();
    });
  } else if (mood === 'cry') {
    c.moveTo(-26, -126);
    c.quadraticCurveTo(-13, -142, 0, -132);
    c.quadraticCurveTo(13, -142, 26, -126);
    c.stroke();
    // 涙
    for (const s of [-1, 1]) {
      const k = (t * 1.6 + (s > 0 ? 0.5 : 0)) % 1;
      fill(c, PAL.waterL, () => oval(c, s * (74 + k * 34), -172 + k * k * 70, 9, 13, -s * 0.4));
    }
  } else {
    c.stroke();
    fill(c, '#7d2331', () => oval(c, 0, -132, 14, 15));
  }
  leaf(c, 6, -326 - hop * 10, 44, 0.3 + wag * 0.6, PAL.paperL);
  c.restore();
}

// ───────── 描き手の顔 ─────────
/** 席を持たない描き手の、何人目か */
const extra = (s: S, i: number): number => [0, 1, 2, 3].filter((j) => !seated(s, j)).indexOf(i);
export const nameOf = (v: View, s: S, i: number): string => (i === v.me ? 'あなた' : seated(s, i) ? v.names[i] : ['かかし', 'こけし'][extra(s, i)] ?? '');
export const colorOf = (s: S, i: number): { base: string; deep: string; light: string } =>
  seated(s, i) ? seatCol(i) : extra(s, i) ? { base: '#e58aa0', deep: '#7a2f49', light: '#ffc6d2' } : { base: PAL.straw, deep: PAL.woodD, light: PAL.strawL };
export function face(c: C2D, s: S, i: number, x: number, y: number, r: number, mood: HeroMood = 'normal'): void {
  if (seated(s, i)) return drawFace(c, i as Seat, x, y, r, mood);
  c.save();
  c.translate(x, y);
  c.scale(r / 14, r / 14);
  c.fillStyle = PAL.paperL;
  c.beginPath();
  c.arc(0, 0, 16, 0, 7);
  c.fill();
  if (extra(s, i) === 0) {
    // かかし。へのへのもへじ
    c.fillStyle = '#f3dcae';
    c.beginPath();
    c.arc(0, 1, 13, 0, 7);
    c.fill();
    const q = (ch: string, X: number, Y: number, z: number): number => text(c, ch, X, Y, { size: z, align: 'center', base: 'middle', color: PAL.ink });
    q('へ', -5, -4, 8);
    q('へ', 5, -4, 8);
    q('の', -5, 1.5, 7);
    q('の', 5, 1.5, 7);
    q('も', 0, 5, 7);
    q('へ', 0, 10.5, 7);
    c.fillStyle = PAL.strawD;
    c.beginPath();
    c.moveTo(-18, -7);
    c.quadraticCurveTo(0, -30, 18, -7);
    c.quadraticCurveTo(0, -12, -18, -7);
    c.fill();
    c.fillStyle = PAL.strawL;
    c.beginPath();
    c.moveTo(-18, -7);
    c.quadraticCurveTo(-4, -26, 2, -18);
    c.quadraticCurveTo(-3, -13, -4, -9.6);
    c.quadraticCurveTo(-11, -9.6, -18, -7);
    c.fill();
  } else {
    c.fillStyle = '#ffeccb';
    c.beginPath();
    c.arc(0, 0, 13.5, 0, 7);
    c.fill();
    c.save();
    c.clip();
    c.fillStyle = PAL.ink;
    c.beginPath();
    c.arc(0, -13, 11, 0, 7);
    c.rect(-15, -9, 4.6, 14);
    c.rect(10.4, -9, 4.6, 14);
    c.fill();
    c.restore();
    c.fillStyle = PAL.red;
    c.beginPath();
    c.arc(0, -13, 3.4, 0, 7);
    c.arc(-5, -13.6, 2.6, 0, 7);
    c.arc(5, -13.6, 2.6, 0, 7);
    c.fill();
    c.strokeStyle = PAL.ink;
    c.lineWidth = 1.5;
    c.lineCap = 'round';
    c.beginPath();
    c.moveTo(-7.5, 2);
    c.quadraticCurveTo(-5, 0, -2.5, 2);
    c.moveTo(2.5, 2);
    c.quadraticCurveTo(5, 0, 7.5, 2);
    c.stroke();
    c.fillStyle = PAL.red;
    c.beginPath();
    c.arc(0, 7.6, 1.7, 0, 7);
    c.fill();
  }
  c.restore();
}
