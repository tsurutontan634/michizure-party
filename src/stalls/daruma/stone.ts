// にらまれた人の姿: 変なかっこうの、石のだるま。かっこうは POSES 通り(sim.ts)
import { drawFace } from '../../art/hero.ts';
import type { HeroMood } from '../../art/hero.ts';
import { PAL, SEAT_COL, fade, mix } from '../../art/ink.ts';
import type { Seat } from '../../art/ink.ts';
import { DOLL } from './sim.ts';

type C2D = CanvasRenderingContext2D;
/** 手足1本: 付け根 → ひじ・ひざ → 先。体の中心が (0,0) */
type Limb = readonly [number, number, number, number, number, number];
interface Pose {
  /** 体の傾きと、足もとから体の中心までの高さ */
  rot: number;
  up: number;
  a: readonly [Limb, Limb];
  l: readonly [Limb, Limb];
  mood: HeroMood;
}
const TAU = Math.PI * 2;
const R = 27;
// 体が傾く物は、手足もいっしょに傾く
const LIST: readonly Pose[] = [
  // 鶴: 片足で立って、羽を広げる
  { rot: 0.1, up: 56, a: [[-22, -6, -42, -26, -56, -12], [22, -6, 42, -26, 56, -12]], l: [[-8, 22, -8, 40, -4, 56], [9, 22, 34, 26, 20, 44]], mood: 'smug' },
  // びっくり: 片腕を頭へ、片足を折る
  { rot: -0.14, up: 54, a: [[-20, -8, -36, -34, -6, -42], [22, 0, 38, 14, 12, 18]], l: [[-6, 22, -10, 40, -14, 54], [10, 20, 32, 34, 6, 42]], mood: 'dizzy' },
  // 駆けだしたまま: 大また
  { rot: 0.32, up: 46, a: [[-18, -6, -40, 2, -46, -18], [20, -4, 40, 10, 54, -4]], l: [[-10, 20, -32, 28, -46, 14], [10, 22, 26, 32, 10, 50]], mood: 'scared' },
  // さか立ち
  { rot: Math.PI + 0.12, up: 48, a: [[-20, -10, -30, -28, -22, -48], [20, -10, 32, -28, 24, -48]], l: [[-10, 22, -28, 36, -40, 22], [10, 22, 14, 42, 32, 48]], mood: 'dizzy' },
  // 寝そべって、ほおづえ
  { rot: -1.35, up: 27, a: [[16, -16, 30, -30, 8, -34], [14, 8, 30, 14, 26, -4]], l: [[8, 24, 20, 40, 18, 62], [-6, 24, 4, 44, -8, 62]], mood: 'smug' },
  // バレエ: つま先立ちで、腕を輪に
  { rot: -0.06, up: 62, a: [[-20, -10, -44, -36, -8, -52], [20, -10, 44, -36, 8, -52]], l: [[-4, 24, -3, 42, 0, 62], [8, 22, 26, 34, 4, 46]], mood: 'happy' },
  // しこ: 片足を高く上げる
  { rot: -0.3, up: 46, a: [[-20, 2, -36, 16, -24, 30], [22, 2, 40, 6, 38, 22]], l: [[-10, 22, -20, 32, -8, 50], [14, 18, 42, 14, 62, 0]], mood: 'angry' },
  // 腹ばいで飛ぶ
  { rot: 1.3, up: 28, a: [[-10, -20, -12, -40, -6, -62], [16, -10, 34, -2, 28, 16]], l: [[-10, 22, -18, 40, -6, 56], [10, 22, 16, 42, 30, 50]], mood: 'normal' },
  // 盆おどり: 両手をそろえて、右へ
  { rot: 0.16, up: 50, a: [[-18, -12, -8, -38, 18, -44], [20, -8, 40, -18, 44, -40]], l: [[-10, 22, -22, 34, -14, 50], [10, 22, 20, 36, 32, 48]], mood: 'sleepy' },
];
const STONE = '#aaa6b4';
const STONE_L = '#cfccd6';
const STONE_D = '#7c778a';

function limbPath(c: C2D, q: Limb): void {
  c.moveTo(q[0], q[1]);
  c.quadraticCurveTo(q[2], q[3], q[4], q[5]);
}
/**
 * 石のだるま。(x,y) は足もと。who=4 はからくりのだるま。
 *  k 0〜1 固まりぐあい(ぽんっと出る) / roll 転がる角度(0 なら立つ) / mood 顔
 */
export function stone(c: C2D, who: number, x: number, y: number, pose: number, o: { k?: number; roll?: number; rolling?: boolean; mood?: HeroMood; tilt?: number; z?: number; face?: number } = {}): void {
  const p = LIST[pose % LIST.length];
  const col = who === DOLL ? { base: PAL.red, dark: PAL.redD, light: PAL.redL, deep: PAL.michiX } : SEAT_COL[who as Seat];
  // 石に、その人の色をひと刷毛まぜる
  const [sb, sd, sl] = who === DOLL ? ['#d98a8c', '#a45560', '#efb6b2'] : [mix(STONE, col.base, 0.24), mix(STONE_D, col.dark, 0.3), mix(STONE_L, col.light, 0.25)];
  const k = o.k ?? 1;
  const z = o.z ?? 1;
  const up = o.rolling ? R + 3 : p.up;
  const rot = (o.rolling ? 0 : p.rot) + (o.roll ?? 0);
  c.save();
  c.translate(x, y);
  c.scale(z * (o.face ?? 1), z);
  if (o.tilt) c.rotate(o.tilt);
  c.scale(2 - k > 1 ? 1 + (1 - k) * 0.35 : 1, k);
  c.translate(0, -up);
  c.rotate(rot);
  c.lineCap = c.lineJoin = 'round';
  if (!o.rolling) {
    // 手足。白い紙のふち → 石 → 光の当たる側 → 先だけ、その人の色
    const all = [p.l[0], p.l[1], p.a[0], p.a[1]];
    for (const [w, s, dx, dy] of [[17, PAL.paperL, 0, 0], [11.5, sd, 0, 0], [6.5, sb, -1.4, -1.4]] as const) {
      c.strokeStyle = s;
      c.lineWidth = w;
      c.save();
      c.translate(dx, dy);
      c.beginPath();
      for (const q of all) limbPath(c, q);
      c.stroke();
      c.restore();
    }
    // 手はにぎりこぶし、足は平たい
    all.forEach((q, i) => {
      c.fillStyle = sd;
      if (i < 2) disc(c, q[4] + 2, q[5], 10, 7);
      else disc(c, q[4], q[5], 7.5, 7.5);
      c.fillStyle = sb;
      if (i < 2) disc(c, q[4] + 1, q[5] - 1.5, 8, 5);
      else disc(c, q[4] - 1.2, q[5] - 1.4, 5.8, 5.8);
    });
  }
  // 体。だるまの形
  bodyPath(c);
  c.strokeStyle = PAL.paperL;
  c.lineWidth = 6;
  c.stroke();
  c.fillStyle = sd;
  c.fill();
  c.save();
  bodyPath(c);
  c.clip();
  c.fillStyle = sb;
  disc(c, -4, -5, R * 1.02, R * 1.02);
  c.fillStyle = sl;
  disc(c, -15, -19, 12, 6, -0.6);
  // 石の粒とひび
  c.fillStyle = fade(PAL.ink, 0.22);
  for (const [a, b, r] of [[-23, 4, 1.7], [22, -13, 1.6], [25, 6, 2], [-19, 23, 1.6], [10, -25, 1.4], [20, 24, 1.7]] as const) disc(c, a, b, r, r);
  c.strokeStyle = fade(PAL.ink, 0.5);
  c.lineWidth = 1.7;
  c.beginPath();
  c.moveTo(12, -31);
  c.lineTo(15, -25);
  c.lineTo(11, -21);
  c.lineTo(17, -16);
  // だるまの衣の、金のうず
  c.stroke();
  c.strokeStyle = PAL.gold;
  c.lineWidth = 3;
  c.beginPath();
  for (const d of [-1, 1]) {
    c.moveTo(d * 4, 30);
    c.quadraticCurveTo(d * 10, 13, d * 19, 16);
    c.quadraticCurveTo(d * 25, 19, d * 20, 23);
  }
  c.stroke();
  c.restore();
  // 顔の窓。だるまの、ひたいのとがった形
  if (who === DOLL) dollFace(c, 1, -5, 18);
  else {
    c.beginPath();
    c.moveTo(1, -17);
    c.bezierCurveTo(8, -26, 24, -20, 23, -4);
    c.bezierCurveTo(22, 10, 10, 13, 1, 13);
    c.bezierCurveTo(-8, 13, -20, 10, -21, -4);
    c.bezierCurveTo(-22, -20, -6, -26, 1, -17);
    c.closePath();
    c.fillStyle = PAL.paper;
    c.fill();
    c.strokeStyle = sd;
    c.lineWidth = 1.6;
    c.stroke();
    drawFace(c, who as Seat, 1, -3, 14.5, o.mood ?? p.mood);
  }
  c.restore();
}
function disc(c: C2D, x: number, y: number, rx: number, ry: number, rot = 0): void {
  c.beginPath();
  c.ellipse(x, y, rx, ry, rot, 0, TAU);
  c.fill();
}
function bodyPath(c: C2D): void {
  c.beginPath();
  c.moveTo(0, -R - 3);
  c.bezierCurveTo(17, -R - 3, R + 1, -12, R + 2, 5);
  c.bezierCurveTo(R + 2, 19, 17, R + 1, 0, R + 1);
  c.bezierCurveTo(-17, R + 1, -R - 2, 19, -R - 2, 5);
  c.bezierCurveTo(-R - 1, -12, -17, -R - 3, 0, -R - 3);
  c.closePath();
}
/** だるまの顔。片目だけ入っている */
export function dollFace(c: C2D, x: number, y: number, r: number): void {
  c.fillStyle = PAL.paper;
  disc(c, x, y, r, r * 0.84);
  c.fillStyle = PAL.white;
  disc(c, x - r * 0.42, y - r * 0.06, r * 0.32, r * 0.34);
  disc(c, x + r * 0.42, y - r * 0.06, r * 0.32, r * 0.34);
  c.strokeStyle = PAL.ink;
  c.lineWidth = r * 0.1;
  for (const s of [-1, 1]) {
    c.beginPath();
    c.ellipse(x + s * r * 0.42, y - r * 0.06, r * 0.32, r * 0.34, 0, 0, TAU);
    c.stroke();
  }
  c.fillStyle = PAL.ink;
  disc(c, x - r * 0.38, y - r * 0.02, r * 0.15, r * 0.17);
  c.lineWidth = r * 0.2;
  c.lineCap = 'round';
  c.beginPath();
  for (const s of [-1, 1]) {
    c.moveTo(x + s * r * 0.16, y - r * 0.44);
    c.quadraticCurveTo(x + s * r * 0.5, y - r * 0.74, x + s * r * 0.82, y - r * 0.32);
  }
  c.stroke();
  c.lineWidth = r * 0.13;
  c.beginPath();
  c.moveTo(x - r * 0.24, y + r * 0.5);
  c.quadraticCurveTo(x, y + r * 0.36, x + r * 0.24, y + r * 0.5);
  c.stroke();
}
/** からくりのだるま。ぜんまいで、足だけ動く */
export function dollRun(c: C2D, x: number, y: number, t: number, go: boolean, lean = 0): void {
  c.save();
  c.translate(x, y);
  c.rotate(lean + (go ? 0.1 + Math.sin(t * 22) * 0.05 : 0));
  c.lineCap = c.lineJoin = 'round';
  const s = go ? Math.sin(t * 22) : 0;
  for (const [w, q] of [[15, PAL.paperL], [8, PAL.woodD]] as const) {
    c.strokeStyle = q;
    c.lineWidth = w;
    c.beginPath();
    for (const d of [-1, 1]) {
      const lift = Math.max(0, s * d) * 9;
      c.moveTo(d * 11, -18);
      c.lineTo(d * 11 + s * d * 10, -4 - lift);
      c.lineTo(d * 11 + s * d * 10 + 6, -4 - lift);
    }
    c.stroke();
  }
  // ぜんまい
  c.save();
  c.translate(-32, -40);
  c.scale(1, Math.cos(t * (go ? 9 : 0)));
  for (const [w, q] of [[10, PAL.paperL], [5, PAL.goldD]] as const) {
    c.strokeStyle = q;
    c.lineWidth = w;
    c.beginPath();
    c.moveTo(12, 0);
    c.lineTo(0, 0);
    c.moveTo(0, -9);
    c.ellipse(-4, -9, 7, 6, 0, 0, TAU);
    c.moveTo(0, 9);
    c.ellipse(-4, 9, 7, 6, 0, 0, TAU);
    c.stroke();
  }
  c.restore();
  c.translate(0, -44 + Math.abs(s) * -2);
  bodyPath(c);
  c.strokeStyle = PAL.paperL;
  c.lineWidth = 6;
  c.stroke();
  c.fillStyle = PAL.redD;
  c.fill();
  c.save();
  bodyPath(c);
  c.clip();
  c.fillStyle = PAL.red;
  disc(c, -4, -5, R * 1.02, R * 1.02);
  c.fillStyle = PAL.redL;
  disc(c, -15, -18, 11, 6, -0.6);
  c.strokeStyle = PAL.gold;
  c.lineWidth = 3;
  c.beginPath();
  for (const d of [-1, 1]) {
    c.moveTo(d * 5, 27);
    c.quadraticCurveTo(d * 13, 8, d * 25, 17);
  }
  c.stroke();
  c.restore();
  dollFace(c, 2, -5, 19);
  c.restore();
}
