// 福笑いの絵の部品: のっぺらぼうの顔、切り紙の目鼻、和紙、目かくしの手ぬぐい、座布団
import { SEAT_COL } from '../../art/hero.ts';
import { PAL, bake, deco, fade, flat, hash, line, mix, oval, pattern, pen, resetPen, shape, solid, whenLost } from '../../art/ink.ts';
import { text, vtext } from '../../art/ui.ts';
import { clamp } from '../../core/dmath.ts';
import { CX, CY, SHEET, homeOf } from './board.ts';

export type C2D = CanvasRenderingContext2D;
const TAU = Math.PI * 2;
const baked = new Map<string, HTMLCanvasElement>();
whenLost(() => baked.clear());
export function keep(key: string, w: number, h: number, px: number, d: (c: C2D) => void): HTMLCanvasElement {
  let cv = baked.get(key);
  if (!cv) {
    if (baked.size > 16) baked.clear();
    baked.set(key, (cv = bake(w, h, px, d)));
  }
  return cv;
}
export const NAME = ['タビ', 'ミチ', 'ヅレ', 'ナサケ'];
export const KIND = ['右のまゆ', '左のまゆ', '右の目', '左の目', 'はな', 'くち'];

// ======== のっぺらぼう(1 = 盤面の10) ========
const HEAD = [
  'M0,-14.4 C8.4,-14.4 13.4,-9 13.8,-1 C14.2,9 9.6,15 0,15 C-9.6,15 -14.2,9 -13.8,-1 C-13.4,-9 -8.4,-14.4 0,-14.4Z',
  'M0,-14.8 C8.8,-14.8 14.6,-9.4 15,-1 C15.5,8.8 9.8,15 0,15 C-9.8,15 -15.5,8.8 -15,-1 C-14.6,-9.4 -8.8,-14.8 0,-14.8Z',
  'M0,-14.4 C7.4,-14.4 12.2,-9.6 14.2,-2 C16.8,8 11,15 0,15 C-11,15 -16.8,8 -14.2,-2 C-12.2,-9.6 -7.4,-14.4 0,-14.4Z',
  'M0,-13 C11.6,-13 14.8,-11.2 15.3,1 C15.8,13.2 12.6,15 0,15 C-12.6,15 -15.8,13.2 -15.3,1 C-14.8,-11.2 -11.6,-13 0,-13Z',
];
const CHEEK = ['#ff9a4a', '#ff9470', '#f39a88', '#ff8fbe'];
const KASA = 'M-17.4,4.4 C-12.6,-1.4 -7.4,-6.8 -3.4,-9.4 Q0,-11.2 3.4,-9.4 C7.4,-6.8 12.6,-1.4 17.4,4.4 C11,7.2 5,7.2 0,7.2 C-5,7.2 -11,7.2 -17.4,4.4Z';
const LOBE = 'M-0.6,1.4 C1,-5 5.8,-12.4 11,-13.4 C15.4,-13.8 17.2,-7.4 15.8,-1 C14.8,3.8 7,4 -0.6,1.4Z';
const mirror = (d: string): string => d.replace(/(-?[\d.]+),/g, (_, n) => `${-n},`);
const LOBE_L = mirror(LOBE);

function top(c: C2D, star: number, back: boolean): void {
  c.save();
  if (star === 0 && !back) {
    // 旅の笠
    c.translate(0, -15.1);
    c.rotate(-0.04);
    c.scale(0.92, 0.88);
    solid(KASA, '#c58a4e', '#84502c', '#ecbf80', 2.8, 1.3);
    line('M-2.6,-8.6 Q-7.4,-2 -11,5.6 M-0.8,-9.4 Q-2.4,-2 -3.8,6.4 M1.2,-9.4 Q3,-2 4.4,6.4 M2.8,-8.6 Q7.6,-2 11.4,5.4', fade('#84502c', 0.8), 0.8);
    line('M-9.8,-3 Q0,0.6 9.8,-3', '#2f8a5c', 2.2);
    line('M-16.6,4.5 Q0,9.2 16.6,4.5', PAL.woodX, 1.5);
    deco('M-3.6,-9 Q0,-11.6 3.6,-9 Q0,-7 -3.6,-9Z', PAL.woodD);
  } else if (star === 1 && back) {
    // はちまきの結び目
    solid('M-13,-9.4 C-16,-12.6 -19,-13.6 -21.4,-13 L-19,-9.6 L-21.8,-5.4 C-18.6,-5 -15.6,-5.8 -13,-7.4Z', PAL.paperL, '#e6c9bd', '', 1.6);
  } else if (star === 2 && back) {
    // ちょんまげ
    c.translate(0, -13.2);
    c.scale(0.86, 0.8);
    flat('M-7.6,1.8 C-7,-2.4 -2.8,-3.4 0,-3.4 C3,-3.4 6,-1.6 6.8,1.6 Q0,-0.6 -7.6,1.8Z', PAL.ink);
    c.translate(-0.8, -2.4);
    c.rotate(-0.25);
    flat('M-2.3,0.6 L-1.7,-3.2 L1.7,-3.2 L2.3,0.6Z', PAL.ink);
    c.translate(0, -3.4);
    c.save();
    c.rotate(1);
    c.scale(1.1, 1);
    flat('M-1.5,0.4 C-2.4,-2.4 -3.7,-5 -3.2,-7.8 Q0.2,-9.6 3.2,-7.2 C3,-4.6 2.2,-2.2 1.6,0.4Z', PAL.ink);
    line('M-1.9,-2.6 Q-2.4,-5.2 -1.9,-7.2', PAL.inkL, 0.9);
    c.restore();
    deco('M-2.3,-1 h4.6 v2 h-4.6Z', PAL.gold);
  } else if (star === 3 && !back) {
    // リボン
    const col = '#e23a6e';
    const dark = '#9e1f50';
    const hi = mix(col, PAL.white, 0.45);
    c.translate(0, -12.6);
    c.rotate(-0.05);
    c.scale(0.9, 0.86);
    solid(LOBE, col, dark, hi, 2.4, 1.3);
    solid(LOBE_L, col, dark, hi, 2.4, 1.3);
    for (const sd of [1, -1]) {
      c.save();
      c.scale(sd, 1);
      line('M2.4,-0.6 Q6,-3.6 9.4,-4.4 M2.6,0.4 Q6.4,0 9,0.6', dark, 1);
      deco('M9.4,-10.6 a1.2,1.2 0 1 0 0.01,0Z M13.4,-7.4 a1.2,1.2 0 1 0 0.01,0Z M12.4,-2.8 a1.2,1.2 0 1 0 0.01,0Z', PAL.paperL);
      c.restore();
    }
    solid('M-3.6,-1.6 C-3.6,-4.6 -1.8,-5 0,-5 C2,-5 3.6,-4.4 3.6,-1.4 C3.6,1.8 2,2.6 0,2.6 C-2,2.6 -3.6,1.6 -3.6,-1.6Z', col, dark, hi, 1.4, 0.9);
  }
  c.restore();
}
/** のっぺらぼうの顔。原点が顔の中心、1 = 盤面の1 */
export function blank(c: C2D, star: number): void {
  const col = SEAT_COL[star as 0];
  c.save();
  c.scale(10, 10);
  c.lineJoin = c.lineCap = 'round';
  resetPen();
  pen.c = c;
  c.save();
  c.translate(0.5, 0.8);
  pen.edge = 1.3;
  pen.edgeCol = fade(PAL.ink, 0.16);
  c.lineWidth = 1.3;
  c.fillStyle = c.strokeStyle = pen.edgeCol;
  c.fill(shape(HEAD[star]).p);
  c.restore();
  pen.edgeCol = PAL.paperL;
  top(c, star, true);
  solid(HEAD[star], col.base, col.dark);
  top(c, star, false);
  pen.edge = 0;
  top(c, star, true);
  solid(HEAD[star], col.base, mix(col.base, col.deep, 0.26), col.light, 1.7, 0.9);
  c.save();
  c.clip(shape(HEAD[star]).p);
  c.fillStyle = CHEEK[star];
  for (const x of [-11.4, 11.4]) {
    oval(x, 5.4, 2.9, 1.9);
    c.fill();
  }
  if (star === 1) {
    c.fillStyle = '#e6c9bd';
    c.fill(shape('M-17,-9.4 Q0,-6.6 17,-9.4 L17,-7.8 Q0,-5 -17,-7.8Z').p);
    c.fillStyle = PAL.paperL;
    c.fill(shape('M-17,-13.4 Q0,-10.6 17,-13.4 L17,-9 Q0,-6.2 -17,-9Z').p);
  }
  c.restore();
  top(c, star, false);
  resetPen();
  c.restore();
}

// ======== 切り紙の目鼻(原点が部品の中心) ========
/** 動きだした顔の様子。k=0 なら止まっている */
export interface Live {
  t: number;
  k: number;
  /** 席ごとの、ずれの種 */
  id: number;
}
const STILL: Live = { t: 0, k: 0, id: 0 };
/** 目の形 [幅, 高さ, 黒目の大きさ] */
const EYE = [[33, 37, 0.5], [37, 38, 0.56], [40, 33, 0.56], [36, 38, 0.66]];
/** まゆ [長さの半分, 太さ, 傾き(+で外が上がる)] */
const BROW = [[33, 13, -0.1], [42, 26, 0.36], [38, 20, -0.06], [30, 19, -0.42]];
const NOSE = ['M0,-22 C16,-22 27,-12 27,3 C27,18 15,25 0,25 C-15,25 -27,18 -27,3 C-27,-12 -16,-22 0,-22Z', 'M0,-30 C9,-30 11,-10 21,-3 C35,4 31,24 15,22 C7,29 -7,29 -15,22 C-31,24 -35,4 -21,-3 C-11,-10 -9,-30 0,-30Z', 'M0,-32 C8,-32 9,-12 16,-2 C30,4 28,22 13,21 C6,27 -6,27 -13,21 C-28,22 -30,4 -16,-2 C-9,-12 -8,-32 0,-32Z', 'M0,-19 C10,-19 14,-8 21,0 C28,10 18,20 9,17 C4,21 -4,21 -9,17 C-18,20 -28,10 -21,0 C-14,-8 -10,-19 0,-19Z'];
const paths = new Map<string, Path2D>();
const path = (d: string): Path2D => {
  let p = paths.get(d);
  if (!p) paths.set(d, (p = new Path2D(d)));
  return p;
};
function browPath(star: number, sd: number): Path2D {
  const [l, w, a] = BROW[star];
  const key = `b${star}${sd}`;
  let p = paths.get(key);
  if (!p) {
    // 内側が太く、外へ細くなる筆の形。sd=1 は画面の右(内側は左)
    const q = new Path2D(`M${-l},${-w * 0.42} C${-l * 0.7},${-w * 0.75} ${l * 0.2},${-w * 0.7} ${l},${-w * 0.12} Q${l * 1.06},${w * 0.1} ${l * 0.94},${w * 0.16} C${l * 0.2},${w * 0.04} ${-l * 0.4},${w * 0.3} ${-l * 0.86},${w * 0.52} Q${-l * 1.06},${w * 0.5} ${-l},${-w * 0.42}Z`);
    p = new Path2D();
    p.addPath(q, new DOMMatrix().scale(sd, 1).rotate((-a * 180) / Math.PI));
    paths.set(key, p);
  }
  return p;
}
/** 口のいちばん外の形。o は開きぐあい 0〜1 */
function mouthOuter(c: C2D, star: number, o: number): void {
  c.beginPath();
  if (star === 0) {
    const h = 20 + o * 20;
    c.moveTo(-40, -14);
    c.quadraticCurveTo(0, -4, 40, -14);
    c.bezierCurveTo(38, h * 0.7, 18, h, 0, h);
    c.bezierCurveTo(-18, h, -38, h * 0.7, -40, -14);
  } else if (star === 1) {
    const h = 28 + o * 16;
    c.moveTo(-54, -20);
    c.quadraticCurveTo(0, -12, 56, -26);
    c.bezierCurveTo(56, h * 0.6, 26, h, 2, h);
    c.bezierCurveTo(-26, h, -54, h * 0.6, -54, -20);
  } else if (star === 2) {
    // へ の字の厚いくちびる
    const h = 13 + o * 15;
    c.moveTo(-46, 12);
    c.bezierCurveTo(-34, -10, -14, -18, 0, -13);
    c.bezierCurveTo(14, -18, 34, -10, 46, 12);
    c.quadraticCurveTo(48, 20, 38, 18);
    c.bezierCurveTo(20, h, -20, h, -38, 18);
    c.quadraticCurveTo(-48, 20, -46, 12);
  } else {
    // おちょぼ口
    const h = 20 + o * 14;
    c.moveTo(-28, -2);
    c.bezierCurveTo(-22, -16, -8, -20, 0, -11);
    c.bezierCurveTo(8, -20, 22, -16, 28, -2);
    c.bezierCurveTo(22, h * 0.8, 10, h, 0, h);
    c.bezierCurveTo(-10, h, -22, h * 0.8, -28, -2);
  }
  c.closePath();
}
function mouthIn(c: C2D, star: number, o: number): void {
  mouthOuter(c, star, o);
  if (star < 2) {
    c.fillStyle = '#5a1024';
    c.fill();
    c.save();
    c.clip();
    const h = star ? 28 + o * 16 : 20 + o * 20;
    // 舌と、上の歯
    c.fillStyle = PAL.redL;
    c.beginPath();
    c.ellipse(4, h * 0.98, star ? 30 : 21, h * 0.42, 0, 0, TAU);
    c.fill();
    c.fillStyle = PAL.white;
    c.beginPath();
    if (star) {
      c.moveTo(-60, -30);
      c.lineTo(60, -34);
      c.lineTo(52, -7);
      c.quadraticCurveTo(0, 6, -52, -1);
    } else c.rect(4, -20, 15, 21);
    c.closePath();
    c.fill();
    if (star) {
      c.strokeStyle = fade(PAL.inkL, 0.55);
      c.lineWidth = 2;
      c.beginPath();
      for (const x of [-32, -11, 11, 32]) (c.moveTo(x, -20), c.lineTo(x * 0.98, 4));
      c.stroke();
    }
    c.restore();
    mouthOuter(c, star, o);
    c.lineWidth = 5;
    c.strokeStyle = PAL.ink;
    c.stroke();
  } else if (star === 2) {
    c.fillStyle = '#d8603f';
    c.fill();
    c.fillStyle = '#5a1024';
    c.beginPath();
    c.moveTo(-38, 11);
    c.quadraticCurveTo(0, -10, 38, 11);
    c.quadraticCurveTo(0, -4 + o * 17, -38, 11);
    c.fill();
    c.strokeStyle = PAL.ink;
    c.lineWidth = 4;
    c.beginPath();
    c.moveTo(-40, 12);
    c.quadraticCurveTo(0, -11, 40, 12);
    c.stroke();
    // くわえ楊枝
    c.strokeStyle = PAL.woodX;
    c.lineWidth = 7;
    c.beginPath();
    c.moveTo(18, 2);
    c.lineTo(58, -16);
    c.stroke();
    c.strokeStyle = PAL.strawL;
    c.lineWidth = 3.6;
    c.stroke();
  } else {
    c.fillStyle = '#dd2f55';
    c.fill();
    c.fillStyle = '#7a1230';
    c.beginPath();
    c.ellipse(0, 2 + o * 3, 15, 2.6 + o * 9, 0, 0, TAU);
    c.fill();
    c.fillStyle = fade(PAL.white, 0.7);
    c.beginPath();
    c.ellipse(-9, -8, 5, 2.6, -0.5, 0, TAU);
    c.fill();
  }
}
function lash(c: C2D, sd: number, rx: number, ry: number): void {
  c.beginPath();
  for (const [a, l] of [[-0.62, 13], [-0.24, 15], [0.14, 12]]) {
    c.moveTo(Math.cos(a) * rx * sd, Math.sin(a) * ry);
    c.lineTo(Math.cos(a - 0.1) * (rx + l) * sd, Math.sin(a - 0.1) * (ry + l));
  }
}
/** 部品の外の形をなぞる(白いふちと、影に使う) */
function rim(c: C2D, star: number, kind: number, w: number, o: number): void {
  c.lineWidth = w;
  if (kind < 2) {
    const p = browPath(star, kind ? -1 : 1);
    c.stroke(p);
    c.fill(p);
  } else if (kind < 4) {
    const [rx, ry] = EYE[star];
    c.beginPath();
    c.ellipse(0, 0, rx + w / 2, ry + w / 2, 0, 0, TAU);
    c.fill();
    if (star === 3) {
      lash(c, kind === 2 ? 1 : -1, rx, ry);
      c.stroke();
    }
  } else if (kind === 4) {
    c.stroke(path(NOSE[star]));
    c.fill(path(NOSE[star]));
  } else {
    mouthOuter(c, star, o);
    c.stroke();
    c.fill();
    if (star === 2) {
      c.beginPath();
      c.moveTo(18, 2);
      c.lineTo(58, -16);
      c.stroke();
    }
  }
}
function eyeIn(c: C2D, star: number, sd: number, l: Live): void {
  const [rx, ry, pr] = EYE[star];
  const col = SEAT_COL[star as 0];
  const lid = mix(col.base, col.dark, 0.4);
  c.fillStyle = PAL.white;
  c.beginPath();
  c.ellipse(0, 0, rx, ry, 0, 0, TAU);
  c.fill();
  c.save();
  c.clip();
  // 動きだすと、目が別々にきょろきょろする
  const g = l.t * 1.7 + l.id * 2.1 + sd * 0.9;
  const lx = 0.25 * (1 - l.k) + l.k * Math.sin(g) * 0.95;
  const ly = 0.12 * (1 - l.k) + l.k * Math.sin(g * 1.37 + 1) * 0.6;
  const x = lx * rx * (1 - pr) * 0.95;
  const y = ly * ry * (1 - pr) * 0.95 + (star === 2 ? 4 : 0);
  c.fillStyle = PAL.ink;
  c.beginPath();
  c.ellipse(x, y, rx * pr, ry * pr * 1.04, 0, 0, TAU);
  c.fill();
  c.fillStyle = PAL.white;
  c.beginPath();
  c.ellipse(x - rx * pr * 0.35, y - ry * pr * 0.42, rx * pr * 0.34, ry * pr * 0.32, 0, 0, TAU);
  if (star === 3) c.ellipse(x + rx * pr * 0.3, y + ry * pr * 0.45, rx * pr * 0.36, ry * pr * 0.2, 0, 0, TAU);
  c.fill();
  // まぶた(まばたきは、そのまま下りる)
  const b = l.t * 0.62 + l.id * 0.37 + (sd > 0 ? 0 : 0.045);
  const wink = l.k * clamp(1 - Math.abs((b % 1) - 0.5) * 22, 0, 1);
  const rest = star === 2 ? -0.02 : star === 1 ? -0.5 : -1.2;
  const edge = (rest + (1.05 - rest) * wink) * ry;
  const tilt = star === 1 ? 15 * (1 - wink) : star === 2 ? -4 : 0;
  if (rest > -1 || wink > 0) {
    c.beginPath();
    c.moveTo(-rx - 4, -ry - 6);
    c.lineTo(rx + 4, -ry - 6);
    c.lineTo(rx + 4, edge - tilt * sd);
    c.lineTo(-rx - 4, edge + tilt * sd);
    c.closePath();
    c.fillStyle = lid;
    c.fill();
    c.strokeStyle = PAL.ink;
    c.lineWidth = 6;
    c.beginPath();
    c.moveTo(-rx - 4, edge + tilt * sd);
    c.lineTo(rx + 4, edge - tilt * sd);
    c.stroke();
  }
  c.restore();
  c.strokeStyle = PAL.ink;
  c.lineWidth = 4.5;
  c.beginPath();
  c.ellipse(0, 0, rx - 1, ry - 1, 0, 0, TAU);
  c.stroke();
  if (star === 3) {
    lash(c, sd, rx - 1, ry - 1);
    c.lineWidth = 5;
    c.stroke();
  }
}
function noseIn(c: C2D, star: number, l: Live): void {
  const col = SEAT_COL[star as 0];
  const p = path(NOSE[star]);
  c.fillStyle = star === 0 ? '#f08a3c' : mix(col.base, col.light, 0.55);
  c.fill(p);
  c.save();
  c.clip(p);
  c.fillStyle = star === 0 ? '#c4602a' : mix(col.base, col.dark, 0.45);
  c.beginPath();
  c.ellipse(4, 26, 34, 11, 0, 0, TAU);
  c.fill();
  c.fillStyle = fade(PAL.white, 0.55);
  c.beginPath();
  c.ellipse(-8, star === 0 ? -9 : -6, 5, 8, 0.4, 0, TAU);
  c.fill();
  c.restore();
  c.strokeStyle = PAL.ink;
  c.lineWidth = 4;
  c.stroke(p);
  // 鼻の穴
  const flare = 1 + l.k * 0.35 * Math.max(0, Math.sin(l.t * 5 + l.id));
  const [nx, ny, nr] = star === 0 ? [9, 14, 4.2] : star === 3 ? [8, 10, 3.2] : [11, 13, 5.2];
  c.fillStyle = PAL.ink;
  c.beginPath();
  c.ellipse(-nx, ny, nr * flare, nr * 0.8 * flare, 0.2, 0, TAU);
  c.ellipse(nx, ny, nr * flare, nr * 0.8 * flare, -0.2, 0, TAU);
  c.fill();
  if (star === 1) {
    // ばんそうこう
    c.save();
    c.translate(0, -7);
    c.rotate(-0.32);
    c.fillStyle = PAL.ink;
    c.beginPath();
    c.roundRect(-25, -8, 50, 16, 7);
    c.fill();
    c.fillStyle = '#f6d9a8';
    c.beginPath();
    c.roundRect(-22.5, -5.5, 45, 11, 5);
    c.fill();
    c.fillStyle = '#d9a86a';
    c.fillRect(-8, -5.5, 16, 11);
    c.restore();
  } else if (star === 2) {
    // 鼻ちょうちん。息でふくらむ
    const r = 11 + l.k * (6 + 9 * Math.sin(l.t * 2.4 + l.id));
    c.fillStyle = fade(PAL.waterL, 0.86);
    c.strokeStyle = PAL.waterD;
    c.lineWidth = 2.5;
    c.beginPath();
    c.arc(12 + r * 0.5, 14 + r * 0.72, r, 0, TAU);
    c.fill();
    c.stroke();
    c.fillStyle = PAL.white;
    c.beginPath();
    c.arc(12 + r * 0.2, 14 + r * 0.35, r * 0.22, 0, TAU);
    c.fill();
  }
}
/** 部品を1つ描く。shadow は影のずれ(浮いているほど大きく) */
export function part(c: C2D, star: number, kind: number, l: Live = STILL, shadow = 3): void {
  const talk = l.k * (0.5 + 0.5 * Math.sin(l.t * 11 + l.id * 1.7)) * (Math.sin(l.t * 2.3 + l.id * 2) > -0.45 ? 1 : 0.1);
  c.save();
  c.lineJoin = c.lineCap = 'round';
  c.scale(1.17, 1.17);
  if (l.k > 0) {
    if (kind < 2) c.translate(0, -l.k * 5 * Math.max(0, Math.sin(l.t * 4.2 + l.id * 1.3 + kind * 0.5)));
    if (kind === 5) c.scale(1 + talk * 0.05, 1);
  }
  if (shadow > 0) {
    // 影は、画面のいつも右下へ
    const m = c.getTransform();
    const s = Math.sqrt(m.a * m.a + m.b * m.b) || 1;
    c.save();
    c.setTransform(m.a, m.b, m.c, m.d, m.e + shadow * 0.7 * s, m.f + shadow * s);
    c.fillStyle = c.strokeStyle = fade(PAL.ink, 0.24);
    rim(c, star, kind, 9, talk);
    c.restore();
  }
  c.fillStyle = c.strokeStyle = PAL.paperL;
  rim(c, star, kind, 10, talk);
  if (kind < 2) {
    c.fillStyle = PAL.ink;
    c.fill(browPath(star, kind ? -1 : 1));
  } else if (kind < 4) eyeIn(c, star, kind === 2 ? 1 : -1, l);
  else if (kind === 4) noseIn(c, star, l);
  else mouthIn(c, star, talk);
  c.restore();
}
/** お手本どおりの顔 */
export function model(c: C2D, star: number, l: Live = STILL): void {
  for (const k of [2, 3, 0, 1, 4, 5]) {
    const o = homeOf(star, k);
    c.save();
    c.translate(o.x, o.y);
    part(c, star, k, l);
    c.restore();
  }
}

// ======== 和紙と、布 ========
/** 何も描いていない和紙。左上が (0,0)、大きさは SHEET と同じ */
function sheet(px: number): HTMLCanvasElement {
  return keep(`紙${px}`, SHEET.w + 12, SHEET.h + 12, px, (c) => {
    const { w, h } = SHEET;
    const edge = (o: number): void => {
      // 手ですいた紙の、少しがたつく縁
      c.beginPath();
      const p: [number, number][] = [];
      for (let i = 0; i < 24; i++) p.push([(w * i) / 24, 0]);
      for (let i = 0; i < 22; i++) p.push([w, (h * i) / 22]);
      for (let i = 0; i < 24; i++) p.push([w - (w * i) / 24, h]);
      for (let i = 0; i < 22; i++) p.push([0, h - (h * i) / 22]);
      p.forEach(([x, y], i) => c.lineTo(x + 5 + o + (hash(i, 3) - 0.5) * 4, y + 3 + o + (hash(i, 7) - 0.5) * 4));
      c.closePath();
    };
    edge(5);
    c.fillStyle = fade(PAL.nightX, 0.35);
    c.fill();
    edge(0);
    c.fillStyle = '#fbeed2';
    c.fill();
    c.save();
    c.clip();
    c.fillStyle = pattern(c, 'asanoha', fade('#d8a868', 0.16), 1.6);
    c.fillRect(0, 0, w + 12, h + 12);
    c.lineCap = 'round';
    for (let i = 0; i < 90; i++) {
      // すきこんだ繊維
      c.strokeStyle = i % 3 ? fade('#c79a5c', 0.35) : fade(PAL.white, 0.9);
      c.lineWidth = 1 + hash(i, 1);
      const x = hash(i, 11) * w;
      const y = hash(i, 13) * h;
      const a = hash(i, 17) * TAU;
      const l = 6 + hash(i, 19) * 14;
      c.beginPath();
      c.moveTo(x, y);
      c.quadraticCurveTo(x + Math.cos(a) * l, y + Math.sin(a) * l, x + Math.cos(a + 0.7) * l * 1.7, y + Math.sin(a + 0.7) * l * 1.7);
      c.stroke();
    }
    c.restore();
  });
}
/** のっぺらぼうを、顔の中心を原点にして貼る。w,h は、飾りも入る大きさ */
export function putHead(c: C2D, px: number, star: number): void {
  const cv = keep(`頭${star}${px}`, 440, 430, px, (b) => {
    b.translate(230, 265);
    blank(b, star);
  });
  c.drawImage(cv, -230, -265, 440, 430);
}
/** 紙だけを、盤面の本来の場所に貼る */
export function putPaper(c: C2D, px: number): void {
  c.drawImage(sheet(px), SHEET.x - 5, SHEET.y - 3, SHEET.w + 12, SHEET.h + 12);
}
/** 紙と、のっぺらぼうの顔 */
export function putSheet(c: C2D, px: number, star: number): void {
  putPaper(c, px);
  c.save();
  c.translate(CX, CY);
  putHead(c, px, star);
  c.restore();
}
/** 目かくしの手ぬぐい。顔の中心が原点 */
export const CLOTH = { w: 356, h: 270 };
export function cloth(c: C2D, px: number, word: string, ink = 0.9): void {
  const { w, h } = CLOTH;
  const cv = keep(`布${px}`, w + 20, h + 24, px, (b) => {
    const pt = (o: number): void => {
      b.beginPath();
      b.moveTo(8 + o, 8 + o);
      b.quadraticCurveTo(w / 2, 1 + o, w + 6 + o, 10 + o);
      b.quadraticCurveTo(w + 1 + o, h / 2, w + 8 + o, h + 4 + o);
      for (let i = 9; i >= 0; i--) b.lineTo(8 + o + (w * i) / 9.0 - (i % 2 ? 2 : -2) * 0.5, h + 6 + o + (i % 2 ? 7 : 0));
      b.quadraticCurveTo(14 + o, h / 2, 8 + o, 8 + o);
      b.closePath();
    };
    pt(5);
    b.fillStyle = fade(PAL.nightX, 0.3);
    b.fill();
    pt(0);
    b.fillStyle = PAL.indigo;
    b.fill();
    b.save();
    b.clip();
    b.fillStyle = pattern(b, 'seigaiha', fade(PAL.white, 0.2), 1.7);
    b.fillRect(0, 0, w + 20, h + 24);
    // たれたしわ
    b.fillStyle = fade(PAL.indigoD, 0.4);
    for (const x of [64, 176, 288]) {
      b.beginPath();
      b.moveTo(x, 0);
      b.quadraticCurveTo(x + 14, h * 0.5, x - 4, h + 20);
      b.lineTo(x + 24, h + 20);
      b.quadraticCurveTo(x + 26, h * 0.5, x + 10, 0);
      b.fill();
    }
    b.fillStyle = PAL.paperL;
    b.fillRect(0, 22, w + 20, 6);
    b.fillRect(0, h - 22, w + 20, 6);
    b.restore();
  });
  c.drawImage(cv, -w / 2 - 6, -h / 2 - 6, w + 20, h + 24);
  text(c, word, 0, 0, { size: 66, font: 'head', align: 'center', base: 'middle', color: PAL.paperL, max: w - 40, alpha: ink });
}
/** 席の色の座布団 */
export function zabuton(c: C2D, x: number, y: number, r: number, who: number, rot = 0): void {
  const col = SEAT_COL[who as 0];
  c.save();
  c.translate(x, y);
  c.rotate(rot);
  c.scale(r / 30, r / 30);
  c.lineJoin = 'round';
  const p = path('M-29,-7 Q0,-12 29,-7 Q33,0 29,7 Q0,12 -29,7 Q-33,0 -29,-7Z');
  c.strokeStyle = PAL.paperL;
  c.lineWidth = 6;
  c.stroke(p);
  c.fillStyle = col.dark;
  c.fill(p);
  c.fillStyle = col.base;
  c.fill(path('M-29,-7 Q0,-12 29,-7 Q31,-1 27,1 Q0,-3 -27,1 Q-31,-1 -29,-7Z'));
  c.strokeStyle = PAL.goldL;
  c.lineWidth = 2.6;
  c.beginPath();
  for (const s of [-1, 1]) {
    c.moveTo(29 * s, -6);
    c.lineTo(36 * s, -10);
    c.moveTo(29 * s, 6);
    c.lineTo(36 * s, 11);
  }
  c.moveTo(-3, -5);
  c.lineTo(3, -1);
  c.moveTo(3, -5);
  c.lineTo(-3, -1);
  c.stroke();
  c.restore();
}
/** 赤い毛氈(もうせん)の台と、紅白の幕 */
export function table(c: C2D, px: number): void {
  const cv = keep(`台${px}`, 540, 600, px, (b) => {
    b.fillStyle = '#93233a';
    b.fillRect(0, 0, 540, 600);
    b.fillStyle = pattern(b, 'asanoha', fade('#ffb0a0', 0.09), 1.9);
    b.fillRect(0, 0, 540, 600);
    b.fillStyle = fade(PAL.nightX, 0.22);
    b.fillRect(0, 0, 540, 60);
    b.fillStyle = PAL.woodD;
    b.fillRect(0, 590, 540, 10);
    b.fillStyle = PAL.gold;
    b.fillRect(0, 586, 540, 4);
    // 書体は、使った字から順に届く。後で出す字を、ここで先に呼んでおく(見えない)
    const later = '手本顔出右左目貼消勘指向合部品前自分押変種明最後投票似度笑座布団枚点作待全員回人鼻口旅雨入見客';
    for (const font of ['head', 'body'] as const) text(b, later, 0, 20, { font, size: 20, alpha: 0.004 });
  });
  c.drawImage(cv, 0, 0, 540, 600);
}
/** 漆のお盆 */
export function tray(c: C2D, x: number, y: number): void {
  c.fillStyle = fade(PAL.nightX, 0.4);
  c.beginPath();
  c.ellipse(x + 3, y + 7, 92, 36, 0, 0, TAU);
  c.fill();
  c.fillStyle = PAL.gold;
  c.beginPath();
  c.ellipse(x, y, 92, 36, 0, 0, TAU);
  c.fill();
  c.fillStyle = '#2a1626';
  c.beginPath();
  c.ellipse(x, y, 88, 32.5, 0, 0, TAU);
  c.fill();
  c.fillStyle = '#45263a';
  c.beginPath();
  c.ellipse(x, y + 3, 74, 24, 0, 0, TAU);
  c.fill();
}
/** 紙の右はしに、縦書きの題 */
export function title(c: C2D, star: number): void {
  vtext(c, `${NAME[star]}の福笑い`, 478, 112, { size: 25, font: 'head', color: PAL.ink, align: 'center', base: 'top' });
}
