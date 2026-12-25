// かたむき盆の絵と、出来事の音・粒・言葉。盤面は書き換えない
import { drawFace } from '../../art/hero.ts';
import type { HeroAct, HeroMood } from '../../art/hero.ts';
import { mix } from '../../art/ink.ts';
import { text } from '../../art/ui.ts';
import { clamp, lerp, smooth } from '../../core/dmath.ts';
import { BH, BW } from '../../core/types.ts';
import type { Seat, View } from '../../core/types.ts';
import { PAL, SCALE, banner, drawPops, fade, fair, hero, hudScores, hudTime, mark, pop, seatCol, shade, snd } from '../kit.ts';
import './sound.ts';
import { BIRD_AT, DIVE_AT, JAR, MAX_TILT, PX, PY, ROUND, SHRINK, SPLASH_AT, birdY, slotX } from './state.ts';
import type { Mochi, S } from './state.ts';

type C2D = CanvasRenderingContext2D;
const TAU = Math.PI * 2;
const RIM = 530; // 水がめの口
const THICK = 15; // お盆の厚み

function oval(c: C2D, x: number, y: number, rx: number, ry: number, col: string, rot = 0): void {
  c.fillStyle = col;
  c.beginPath();
  c.ellipse(x, y, rx, ry, rot, 0, TAU);
  c.fill();
}
/** 点をつないだ、紙のような面。白いふち付き */
function sheet(c: C2D, p: readonly number[], col: string, edge = 0): void {
  c.beginPath();
  c.moveTo(p[0], p[1]);
  for (let i = 2; i < p.length; i += 2) c.lineTo(p[i], p[i + 1]);
  c.closePath();
  if (edge) {
    c.strokeStyle = PAL.paperL;
    c.lineWidth = edge;
    c.lineJoin = 'round';
    c.stroke();
  }
  c.fillStyle = col;
  c.fill();
}

// ───────── だるま ─────────
/** k=りきみ 0〜1、lean=かたむき -1〜1、faint=白目 0〜1 */
export function daruma(c: C2D, x: number, y: number, z: number, t: number, k: number, lean: number, faint: number, happy = 0): void {
  c.save();
  const buru = faint > 0.3 ? 0 : k * k * 3;
  c.translate(x + Math.sin(t * 71) * buru, y + Math.cos(t * 83) * buru * 0.5);
  c.scale(z, z);
  // 下が重い起き上がり小法師。重い方へ少しかしぐ
  c.transform(1, 0, -lean * 0.12, 1, 0, 0);
  const sq = 1 - k * 0.05;
  c.scale(2 - sq, sq);
  const red = mix(PAL.red, '#ff3520', k * 0.7);
  const path = (): void => {
    c.beginPath();
    c.moveTo(-34, -164);
    c.bezierCurveTo(-78, -158, -86, -112, -84, -76);
    c.bezierCurveTo(-83, -30, -64, 0, -36, 0);
    c.lineTo(36, 0);
    c.bezierCurveTo(64, 0, 83, -30, 84, -76);
    c.bezierCurveTo(86, -112, 78, -158, 34, -164);
    c.closePath();
  };
  path();
  c.strokeStyle = PAL.paperL;
  c.lineWidth = 7;
  c.lineJoin = 'round';
  c.stroke();
  c.fillStyle = red;
  c.fill();
  c.save();
  path();
  c.clip();
  // 右下の影と、左上の光
  c.fillStyle = PAL.redD;
  c.beginPath();
  c.moveTo(100, -170);
  c.bezierCurveTo(60, -110, 90, -30, -30, 6);
  c.lineTo(100, 10);
  c.fill();
  oval(c, -58, -120, 12, 26, fade(PAL.redL, 0.8), 0.5);
  // 腹の金の模様
  c.strokeStyle = PAL.gold;
  c.lineWidth = 5;
  c.lineCap = 'round';
  for (const q of [-1, 1]) {
    for (let i = 0; i < 2; i++) {
      c.beginPath();
      c.arc(q * (44 - i * 3), -4 - i * 2, 15 + i * 11, q > 0 ? Math.PI * 1.02 : Math.PI * 1.35, q > 0 ? Math.PI * 1.65 : Math.PI * 1.98);
      c.stroke();
    }
  }
  text(c, '福', 0, -16, { size: 25, font: 'head', align: 'center', base: 'middle', color: PAL.goldL });
  c.restore();
  // 顔
  const skin = mix(PAL.paper, '#ff7a55', faint > 0.3 ? 0 : k * 0.85);
  c.fillStyle = PAL.goldD;
  c.beginPath();
  c.roundRect(-64, -145, 128, 104, 46);
  c.fill();
  c.fillStyle = skin;
  c.beginPath();
  c.roundRect(-60, -141, 120, 96, 43);
  c.fill();
  const hot = k > 0.5;
  // ほお
  for (const q of [-1, 1]) oval(c, q * 43, -80, 11, 8, fade(PAL.michi, 0.35 + k * 0.4));
  // 目
  for (const q of [-1, 1]) {
    const ex = q * 25;
    const ey = -104;
    oval(c, ex, ey, 18, 18, PAL.ink);
    oval(c, ex, ey, 15, 15, PAL.white);
    if (faint > 0.3) {
      // 白目。血管だけ
      c.strokeStyle = PAL.redL;
      c.lineWidth = 1.6;
      c.beginPath();
      c.moveTo(ex - q * 13, ey + 3);
      c.lineTo(ex - q * 5, ey + 1);
      c.lineTo(ex - q * 2, ey + 5);
      c.stroke();
      continue;
    }
    const r = lerp(8.5, 4.5, k);
    oval(c, ex + lean * 6, ey + Math.abs(lean) * 2 - 1 - k * 2, r, r, PAL.ink);
    oval(c, ex + lean * 6 - 2, ey - 3 - k * 2, r * 0.3, r * 0.3, PAL.white);
    if (hot) {
      // ぎゅっと寄せたまぶた
      c.fillStyle = skin;
      c.beginPath();
      c.moveTo(ex - q * 20, ey - 20);
      c.lineTo(ex + q * 20, ey - 20);
      c.lineTo(ex + q * 19, ey - 13);
      c.lineTo(ex - q * 19, ey - 15 + k * 10);
      c.fill();
    }
  }
  // まゆ(鶴)
  c.strokeStyle = PAL.ink;
  c.lineCap = 'round';
  c.lineWidth = 9;
  for (const q of [-1, 1]) {
    c.beginPath();
    c.moveTo(q * 9, -121 + k * 7);
    c.quadraticCurveTo(q * 26, -138 + k * 4 - faint * 5, q * 46, -122 - k * 5 + faint * 6);
    c.stroke();
  }
  // 鼻
  c.lineWidth = 3;
  c.beginPath();
  c.arc(0, -86, 5, 0.3, Math.PI - 0.3);
  c.stroke();
  // 口
  if (faint > 0.3) {
    oval(c, 0, -63, 15, 12, PAL.ink);
    oval(c, 4, -57, 8, 6, PAL.redL);
  } else if (happy) {
    c.fillStyle = PAL.ink;
    c.beginPath();
    c.arc(0, -72, 17, 0, Math.PI);
    c.fill();
    oval(c, 0, -61, 8, 4, PAL.redL);
  } else if (k < 0.22) {
    c.lineWidth = 4.5;
    c.beginPath();
    c.moveTo(-13, -65);
    c.quadraticCurveTo(0, -70, 13, -65);
    c.stroke();
  } else {
    // 食いしばった歯
    const w = 17 + k * 15;
    const h = 7 + k * 9;
    c.fillStyle = PAL.ink;
    c.beginPath();
    c.roundRect(-w - 3, -64 - h - 3, w * 2 + 6, h * 2 + 6, 9);
    c.fill();
    c.fillStyle = PAL.white;
    c.beginPath();
    c.roundRect(-w, -64 - h, w * 2, h * 2, 6);
    c.fill();
    c.strokeStyle = PAL.inkL;
    c.lineWidth = 2.2;
    c.beginPath();
    c.moveTo(-w, -64);
    for (let i = 1; i <= 6; i++) c.lineTo(-w + (i * w) / 3, -64 + (i & 1 ? 2.4 : -2.4) * k);
    for (let i = 1; i < 6; i++) {
      c.moveTo(-w + (i * w) / 3, -64 - h);
      c.lineTo(-w + (i * w) / 3, -64 + h);
    }
    c.stroke();
  }
  if (k > 0.6 && faint <= 0.3) {
    // 青すじ
    c.save();
    c.translate(45, -128);
    c.scale(0.9 + Math.sin(t * 18) * 0.12, 0.9 + Math.sin(t * 18) * 0.12);
    c.strokeStyle = PAL.redD;
    c.lineWidth = 4;
    for (let i = 0; i < 4; i++) {
      c.rotate(TAU / 4);
      c.beginPath();
      c.moveTo(3, 11);
      c.quadraticCurveTo(3, 3, 11, 3);
      c.stroke();
    }
    c.restore();
  }
  // 汗
  if (k > 0.3 && faint <= 0.3) {
    for (let i = 0; i < 4; i++) {
      const u = (t * 1.3 + i * 0.27) % 1;
      const q = i & 1 ? 1 : -1;
      const dx = q * (74 + u * 34);
      const dy = -140 + (i >> 1) * 26 - Math.sin(u * Math.PI) * 18 + u * 30;
      c.globalAlpha = clamp((1 - u) * 3, 0, 1) * clamp((k - 0.3) * 4, 0, 1);
      c.save();
      c.translate(dx, dy);
      c.rotate(q * (0.6 + u));
      c.fillStyle = PAL.waterL;
      c.strokeStyle = PAL.waterD;
      c.lineWidth = 2;
      c.beginPath();
      c.moveTo(0, -11);
      c.quadraticCurveTo(8, 1, 0, 6);
      c.quadraticCurveTo(-8, 1, 0, -11);
      c.stroke();
      c.fill();
      c.restore();
    }
  }
  c.restore();
}

// ───────── 水がめ ─────────
function jarBack(c: C2D, x: number): void {
  oval(c, x, RIM, 94, 17, PAL.paperL);
  oval(c, x, RIM, 90, 14, PAL.indigoD);
  oval(c, x, RIM + 4, 80, 9, PAL.water);
  oval(c, x - 24, RIM + 3, 28, 3, PAL.waterL);
}
function jarFront(c: C2D, x: number): void {
  const p = (g: number): void => {
    c.beginPath();
    c.moveTo(x - 90 - g, RIM);
    c.ellipse(x, RIM, 90 + g, 14, 0, Math.PI, 0, true);
    c.bezierCurveTo(x + 94 + g, RIM + 36, x + 78 + g, BH - 4, x + 62 + g, BH + 8);
    c.lineTo(x - 62 - g, BH + 8);
    c.bezierCurveTo(x - 78 - g, BH - 4, x - 94 - g, RIM + 36, x - 90 - g, RIM);
    c.closePath();
  };
  p(4);
  c.fillStyle = PAL.paperL;
  c.fill();
  p(0);
  c.fillStyle = PAL.indigo;
  c.fill();
  c.save();
  p(0);
  c.clip();
  c.fillStyle = PAL.indigoD;
  c.beginPath();
  c.moveTo(x + 96, RIM);
  c.quadraticCurveTo(x + 52, RIM + 40, x + 40, BH + 10);
  c.lineTo(x + 100, BH + 10);
  c.fill();
  // 青海波の帯
  c.strokeStyle = PAL.waterL;
  c.lineWidth = 2.6;
  for (let r = 0; r < 2; r++)
    for (let i = -3; i <= 3; i++) {
      const wx = x + i * 30 + (r & 1) * 15;
      const wy = RIM + 47 + r * 15 - Math.abs(i) * 1.5;
      for (const q of [14, 8]) {
        c.beginPath();
        c.arc(wx, wy, q, Math.PI, 0);
        c.stroke();
      }
    }
  c.restore();
}

// ───────── お盆 ─────────
function tray(c: C2D, half: number, t: number, s: S): void {
  const w = half + 4;
  // 頭とお盆のあいだの、わらの座布団
  c.fillStyle = PAL.paperL;
  c.beginPath();
  c.roundRect(-46, THICK - 3, 92, 17, 8);
  c.fill();
  c.fillStyle = PAL.straw;
  c.beginPath();
  c.roundRect(-43, THICK - 3, 86, 14, 7);
  c.fill();
  c.strokeStyle = PAL.strawD;
  c.lineWidth = 3;
  c.beginPath();
  for (let i = -3; i <= 3; i++) {
    c.moveTo(i * 12 - 4, THICK);
    c.lineTo(i * 12 + 4, THICK + 10);
  }
  c.stroke();
  const p = (g: number): void => {
    c.beginPath();
    c.moveTo(-w - g, -g);
    c.lineTo(w + g, -g);
    c.lineTo(w - 12 + g, THICK + g);
    c.lineTo(-w + 12 - g, THICK + g);
    c.closePath();
  };
  c.lineJoin = 'round';
  p(4);
  c.fillStyle = PAL.paperL;
  c.fill();
  p(0);
  c.fillStyle = PAL.ink;
  c.fill();
  // 上の面(朱)と金の線
  c.fillStyle = PAL.michi;
  c.fillRect(-w, 0, w * 2, 6);
  c.fillStyle = PAL.michiL;
  c.fillRect(-w, 0, w * 2, 2);
  c.fillStyle = PAL.gold;
  c.fillRect(-w + 8, 9, w * 2 - 16, 2);
  // 真ん中の印
  sheet(c, [-9, 1, 9, 1, 0, 10], PAL.goldL);
  // 端の金具。縮む前と縮む間は、赤く光る
  const small = s.ph === 0 && s.t > SHRINK - 90 && s.t < SHRINK + 300;
  const blink = small && Math.sin(t * 14) > 0;
  for (const q of [-1, 1]) {
    c.fillStyle = blink ? PAL.redL : PAL.gold;
    c.beginPath();
    c.roundRect(q > 0 ? w - 15 : -w, -1, 15, THICK - 2, 4);
    c.fill();
    if (small) {
      // 内向きの矢じるし
      const m = ((t * 1.6) % 1) * 12;
      for (let i = 0; i < 2; i++) {
        const ax = q * (w + 26 - m - i * 13);
        sheet(c, [ax, 0, ax, 16, ax - q * 11, 8], i ? PAL.goldL : PAL.redL, 3);
      }
    }
  }
}
function daifuku(c: C2D, x: number, y: number, r: number, flat = 0): void {
  c.save();
  c.translate(x, y);
  c.scale(1 + flat * 0.3, 1 - flat * 0.28);
  oval(c, 0, -r * 0.85, r + 3, r * 0.9 + 3, PAL.ink);
  oval(c, 0, -r * 0.85, r, r * 0.9, PAL.riceD);
  oval(c, -r * 0.08, -r * 0.95, r * 0.88, r * 0.76, PAL.white);
  oval(c, r * 0.1, -r * 0.62, r * 0.5, r * 0.34, fade(PAL.pink, 0.5));
  // 粉
  c.fillStyle = PAL.riceX;
  for (const [a, b] of [[-0.5, -1.1], [0.3, -1.3], [0.62, -0.8]]) c.fillRect(a * r, b * r, 2.4, 2.4);
  c.restore();
}

// ───────── 鳥 ─────────
/** 折り鶴になった人。k=次の大福のできぐあい 0〜1 */
function crane(c: C2D, who: number, x: number, y: number, t: number, vx: number, k: number, mood: HeroMood): void {
  const col = who === 4 ? { base: PAL.paperD, dark: PAL.paperX, light: PAL.paperL, deep: PAL.inkL } : seatCol(who);
  const f = Math.sin(t * 11 + who) * 0.9;
  c.save();
  c.translate(x, y + Math.sin(t * 3 + who * 2) * 4);
  c.rotate(clamp(vx * 0.04, -0.2, 0.2));
  const dir = vx < -0.2 ? -1 : 1;
  // 足でつかんだ大福。できあがるほど大きい
  if (k > 0.1) daifuku(c, 0, 30 + 14 * k, 14 * k + 2);
  c.scale(dir, 1);
  const up = -30 * f - 8;
  sheet(c, [-6, -4, -30, up - 14, -46, up + 4, 4, 14], col.dark, 5);
  sheet(c, [-10, 4, -48, -14, -34, 16, 0, 20], col.dark, 5); // 尾
  sheet(c, [-26, 6, 0, -14, 26, 6, 4, 26], col.base, 5);
  sheet(c, [0, 26, 26, 6, 0, 2], col.dark);
  sheet(c, [6, -4, 26, up - 14, 46, up + 6, 12, 14], col.light, 5);
  if (who === 4) {
    // 機械の鳥の顔
    sheet(c, [14, -16, 40, -8, 16, -2], PAL.gold, 4);
    oval(c, 8, -10, 14, 13, PAL.paperL);
    oval(c, 11, -12, 5, 5, PAL.ink);
    oval(c, 13, -14, 1.6, 1.6, PAL.white);
    c.restore();
    return;
  }
  sheet(c, [20, -10, 36, -4, 20, 3], PAL.gold, 4);
  c.scale(dir, 1);
  drawFace(c, who as Seat, 0, -7, 18, mood);
  c.restore();
}

// ───────── 落ちた人 ─────────
/** 落ちたと決まってから水がめに刺さるまで。まず宙でじたばたし、それから頭から飛びこむ */
function diver(v: View, s: S, i: number, t: number): void {
  const c = v.c;
  if (t < SPLASH_AT) {
    const u = clamp((t - DIVE_AT) / (SPLASH_AT - DIVE_AT), 0, 1);
    const x = lerp(clamp(s.ox[i], 42, BW - 42), slotX(s, i), smooth(u));
    const y = lerp(s.oy[i], RIM + 34, u * u) - Math.sin(u * Math.PI) * 26;
    const wob = t < DIVE_AT ? Math.sin(t * 1.3) * 2.5 : 0;
    hero(v, i, x + wob, y, { act: 'panic', mood: 'scared', angle: s.sd[i] * Math.PI * smooth(u), vx: 4, face: s.sd[i] < 0 ? -1 : 1 });
    if (t < DIVE_AT) text(c, '!', x + (i === v.me ? 30 : 0), s.oy[i] - 92, { size: 40, font: 'head', align: 'center', base: 'middle', color: PAL.goldL, stroke: PAL.ink, strokeW: 6 });
    mark(v, i, x, y - 2, 78);
    return;
  }
  // 足だけ出して、ばたつく
  const x = slotX(s, i);
  const sink = s.ph === 1 ? 0 : 60 * smooth(clamp((t - BIRD_AT + 9) / 9, 0, 1));
  c.save();
  c.beginPath();
  c.rect(0, 0, BW, RIM + 6);
  c.clip();
  legs(c, i, x, RIM + 4 + sink + Math.sin(v.time * 9 + i * 2) * 2, v.time);
  c.restore();
  oval(c, x, RIM + 7, 27, 5, fade(PAL.waterL, 0.9));
  mark(v, i, x, RIM, 62);
}
/** さかさに刺さった人の、おしりと足。色と、それぞれの帯の柄で見分ける */
function legs(c: C2D, i: number, x: number, y: number, t: number): void {
  const col = seatCol(i);
  c.save();
  c.translate(x, y);
  c.rotate(Math.sin(t * 7 + i) * 0.09);
  c.lineCap = c.lineJoin = 'round';
  const feet: number[][] = [];
  // ふちを先に、ひとまとめで描く
  for (const pass of [0, 1]) {
    for (const q of [-1, 1]) {
      const a = Math.sin(t * 15 + i * 1.7 + (q > 0 ? Math.PI : 0));
      const kx = q * 13 + a * 3;
      const ky = -31 + a * 4;
      const fx = q * 15 + a * 14;
      const fy = -52 + a * 7;
      c.strokeStyle = pass ? (q < 0 ? col.base : col.dark) : PAL.paperL;
      c.lineWidth = pass ? 13 : 20;
      c.beginPath();
      c.moveTo(q * 8, -8);
      c.quadraticCurveTo(kx, ky, fx, fy);
      c.stroke();
      if (pass) feet.push([fx, fy, a]);
    }
    c.fillStyle = pass ? col.base : PAL.paperL;
    c.beginPath();
    c.ellipse(0, 4, pass ? 22 : 26, pass ? 19 : 23, 0, Math.PI, 0);
    c.lineTo(pass ? 22 : 26, 20);
    c.lineTo(pass ? -22 : -26, 20);
    c.fill();
  }
  // 帯
  c.fillStyle = col.deep;
  c.fillRect(-22, -2, 44, 5);
  c.fillStyle = PAL.paperL;
  for (let n = -1; n <= 1; n++) c.fillRect(n * 13 - 2.5, -2, 5, 5);
  // げた
  for (const [fx, fy, a] of feet) {
    c.save();
    c.translate(fx, fy - 5);
    c.rotate(a * 0.5);
    c.fillStyle = PAL.paperL;
    c.fillRect(-15, -12, 30, 17);
    c.fillStyle = PAL.woodD;
    c.fillRect(-8, -9, 5, 7);
    c.fillRect(4, -9, 5, 7);
    c.fillStyle = PAL.woodL;
    c.fillRect(-12, -4, 24, 6);
    c.fillStyle = PAL.red;
    c.fillRect(-4, 0, 8, 4);
    c.restore();
  }
  c.restore();
}

const bend = (a: number, b: number, t: number): number => a + (b - a) * t;
export function draw(v: View, s: S, prev: S): void {
  const c = v.c;
  const same = prev.rd === s.rd && prev.ph <= s.ph + 1;
  const p = same && !(prev.ph === 1 && s.ph === 2) ? prev : s;
  const th = bend(p.th, s.th, v.a);
  const half = bend(p.half, s.half, v.a);
  const lean = th / MAX_TILT;
  const k = clamp((Math.abs(lean) - 0.12) / 0.75, 0, 1);
  const now = s.k - 1 + v.a;
  fair(v, 0.3);
  // 台
  c.fillStyle = PAL.woodX;
  c.fillRect(0, 566, BW, 40);
  c.fillStyle = PAL.woodD;
  c.fillRect(0, 566, BW, 7);
  v.parts.draw(c, 'back');
  for (const x of JAR) jarBack(c, x);
  // だるま
  shade(c, PX, 584, 84, 0.5);
  c.fillStyle = PAL.purpleD;
  c.beginPath();
  c.roundRect(PX - 86, 568, 172, 20, 10);
  c.fill();
  c.fillStyle = PAL.purple;
  c.beginPath();
  c.roundRect(PX - 86, 566, 172, 12, 6);
  c.fill();
  const ma = now - s.mass - (SPLASH_AT - 8);
  const faint = s.mass > 0 && ma > 0 && ma < 110 ? clamp(Math.min(ma / 5, (110 - ma) / 14), 0, 1) : 0;
  daruma(c, PX, 572, 1, v.time, k, lean, faint, s.ph === 1 && s.t > 40 ? 1 : 0);
  // 落ちて刺さっている人(水がめの前の面より後ろ)
  const falling: number[] = [];
  for (const i of s.who) {
    const t = now - s.out[i];
    if (s.out[i] < 0 || (t >= BIRD_AT && s.ph !== 1 && t > BIRD_AT)) continue;
    if (t >= BIRD_AT && s.k - s.t - s.out[i] > BIRD_AT) continue; // 決着の前に、もう鳥になっている
    if (t >= SPLASH_AT) diver(v, s, i, t);
    else falling.push(i);
  }
  for (const x of JAR) jarFront(c, x);
  // お盆
  c.save();
  c.translate(PX, PY);
  c.rotate(th);
  tray(c, half, v.time, s);
  for (const m of s.m) if (m.on) stuck(c, m);
  c.restore();
  const drop = s.ph === 2 ? 1 - smooth(clamp((s.t - 1 + v.a) / 22, 0, 1)) : 0;
  // 自分をいちばん手前に描く(固まっても見失わないように)
  for (const i of s.who) if (s.out[i] < 0 && i !== v.me) rider(v, s, p, i, th, half, drop);
  if (v.me >= 0 && s.who.includes(v.me) && s.out[v.me] < 0) rider(v, s, p, v.me, th, half, drop);
  for (const i of falling) diver(v, s, i, now - s.out[i]);
  for (const m of s.m)
    if (!m.on) {
      const y = m.y - m.vy * (1 - v.a);
      // 落ちる所の影
      const sy = PY + (m.x - PX) * Math.tan(th);
      if (Math.abs(m.x - PX) < half) shade(c, m.x, sy, 10 + 12 * clamp((y - 100) / 260, 0, 1), 0.4);
      daifuku(c, m.x, y, 17);
    }
  // 鳥
  const cooked = (n: number): number => clamp(1 - n / 150, 0, 1);
  const lone = s.ph === 0 && !s.who.some((i) => s.out[i] >= 0);
  if (lone) crane(c, 4, bend(p.bx[4], s.bx[4], v.a), birdY(s, 4), v.time, s.bx[4] - p.bx[4], cooked(s.cd[4]), 'normal');
  const bird = (i: number): void => {
    const t = now - s.out[i] - BIRD_AT;
    const u = smooth(clamp(t / 20, 0, 1));
    const x = bend(p.bx[i], s.bx[i], v.a);
    const px = bend(slotX(s, i), x, u);
    const py = bend(RIM - 40, birdY(s, i), u);
    crane(c, i, px, py, v.time, s.bv[i], t < 20 ? 0 : cooked(s.cd[i]), s.cd[i] > 120 ? 'happy' : 'smug');
    mark(v, i, px, py, 34, 999);
  };
  for (const i of s.who) if (i !== v.me && s.out[i] >= 0 && flown(s, i)) bird(i);
  if (v.me >= 0 && s.out[v.me] >= 0 && flown(s, v.me)) bird(v.me);
  v.parts.draw(c, 'front');
  drawPops(v);
  hudScores(v, s.who, s.sc, { mood: (i) => (s.out[i] >= 0 ? 'angry' : 'normal') });
  if (s.ph === 0) hudTime(v, ROUND - s.t);
  text(c, `${s.rd + 1}本目/3`, 530, 68, { size: 20, font: 'head', align: 'right', base: 'middle', color: PAL.paperL, stroke: PAL.ink, strokeW: 4 });
  if (s.ph === 2) banner(v, `${s.rd + 1}本目`, s.t, 50, { y: 200 });
}
const flown = (s: S, i: number): boolean => s.k - s.out[i] > BIRD_AT && (s.ph !== 1 || s.k - s.t - s.out[i] > BIRD_AT);

function stuck(c: C2D, m: Mochi): void {
  const land = clamp(1 - m.t / 14, 0, 1);
  const out = clamp((240 - m.t) / 30, 0, 1);
  if (out < 1 && Math.floor(m.t / 4) & 1) return;
  daifuku(c, m.d, 2, 19, 0.7 + land * 0.6);
}
function rider(v: View, s: S, p: S, i: number, th: number, half: number, drop: number): void {
  const c = v.c;
  const b = s.b[i];
  const q = p.b[i];
  const x = bend(q.x, b.x, v.a);
  let y = bend(q.y, b.y, v.a);
  const d = (x - PX) / Math.cos(th);
  const on = !!b.on;
  const steep = Math.abs(th) / MAX_TILT;
  const hung = half - Math.abs(d) < 34;
  let act: HeroAct = on ? b.stun > 0 ? 'duck' : (Math.abs(b.vx) > 0.6 ? 'run' : Math.abs(s.sl[i]) > 0.7 ? 'brace' : hung ? 'panic' : 'idle') : b.vy < 0 ? 'jump' : 'fall';
  let mood: HeroMood = steep > 0.55 || hung ? 'scared' : 'normal';
  if (s.ph === 1 && s.t > 24) {
    mood = 'happy';
    if (on && act !== 'run') act = 'cheer';
  }
  let sink = 0;
  if (drop > 0) {
    y -= drop * drop * 330;
    act = 'fall';
  } else if (on && y <= PY + (x - PX) * Math.tan(th) + 8) sink = th;
  if (y < PY + (x - PX) * Math.tan(th) + 30 && Math.abs(d) < half) {
    c.save();
    c.translate(x, PY + (x - PX) * Math.tan(th) + 2);
    c.rotate(th);
    shade(c, 0, 0, on ? 22 : 15, 0.35);
    c.restore();
  }
  c.save();
  c.translate(x, y);
  c.rotate(sink * 0.9);
  hero(v, i, 0, 0, { face: act === 'brace' ? (th > 0 ? -1 : 1) : b.face < 0 ? -1 : 1, act, mood, vx: b.vx, vy: on ? 0 : b.vy, scale: SCALE });
  c.restore();
  mark(v, i, x + Math.sin(sink) * 76, y, 78, s.rd === 0 ? s.k : 999);
}

export function onFx(v: View, name: string, x: number, y: number, a: number, b: number): void {
  const w = { who: a };
  switch (name) {
    case 'bon_hop':
      snd(v, a & 1 ? 'jump0' : 'jump1', x, w);
      break;
    case 'bon_ton':
      snd(v, 'land', x, w);
      break;
    case 'bon_don':
      snd(v, 'bon_don', x, { who: a, rate: 1.25 - b / 500 });
      v.parts.emit('land', x, y, 0.5 + b / 300);
      if (b > 90) pop(v, 'どんっ', x, y - 100, { size: 20 + b / 16, color: PAL.goldL, life: 0.5 });
      break;
    case 'bon_aa':
      snd(v, 'bon_aa', x, w);
      break;
    case 'bon_bocha':
      snd(v, 'splash', x, w);
      v.parts.emit('splash', x, y, 1.25);
      pop(v, 'ぼちゃん!', clamp(x, 74, BW - 74), y + 42 - (b & 1) * 16, { size: 30, color: PAL.waterL });
      if (v.me === a) v.shake(6);
      break;
    case 'bon_mass':
      snd(v, 'bon_ga', x);
      pop(v, 'ガーン', x, y + 8, { size: 34, color: PAL.paperL, life: 1.1 });
      break;
    case 'bon_giri':
      snd(v, 'bon_giri', x);
      v.parts.emit('sweat', b || a ? x + 50 : x - 50, y - 60);
      break;
    case 'bon_tori':
      snd(v, 'bon_tori', x, w);
      v.parts.emit('dust', x, y, 24);
      if (v.me === a) pop(v, '鳥になった! 大福を落とせ', PX, 238, { size: 30, life: 1.9, color: PAL.goldL });
      break;
    case 'bon_drop':
      if (a < 4) snd(v, 'letgo', x, w);
      break;
    case 'bon_hit':
      snd(v, 'headstep', x, w);
      v.parts.emit('star', x, y);
      break;
    case 'bon_mochi':
      if (a < 4) snd(v, 'bon_peta', x, w);
      else snd(v, 'bon_peta', x);
      v.parts.emit('land', x, y, 0.9);
      break;
    case 'bon_pocha':
      v.parts.emit('splash', x, y - 10, 0.5);
      break;
    case 'bon_kill':
      snd(v, 'gu', x, w);
      pop(v, 'ねらい通り! +1', x, y + 14, { size: 28, color: PAL.goldL, life: 1.3 });
      break;
    case 'bon_small':
      snd(v, 'crumble', x);
      pop(v, 'お盆が ちぢむ!', x, 200, { size: 36, color: PAL.redL, life: 1.5, edge: PAL.paperL });
      break;
    case 'bon_kuzu':
      v.parts.emit('dust', x, y + 14, 12);
      break;
    case 'bon_time':
      snd(v, 'drum_ka', x);
      pop(v, 'たえた!', x, 200, { size: 44, color: PAL.goldL, life: 0.7 });
      break;
    case 'bon_kati':
      snd(v, 'medal', x);
      break;
    case 'bon_next':
      snd(v, 'drum_don', x);
      break;
    case 'bon_pt':
      pop(v, `+${b}`, x + (a - 1.5) * 16, y - (a & 1) * 34, { size: 44, color: seatCol(a).light, edge: seatCol(a).deep, life: 1.3 });
      break;
  }
}

/** 札の絵。歯を食いしばるだるまと、かたむいたお盆の上の2人 */
export function icon(c: C2D, r: number, t: number): void {
  c.save();
  c.beginPath();
  c.arc(0, 0, r, 0, TAU);
  c.clip();
  c.scale(r / 100, r / 100);
  daruma(c, 0, 104, 0.82, 0, 0.72, 0.7, 0);
  c.translate(0, -34);
  c.rotate(0.3 + Math.sin(t * 3) * 0.02);
  c.fillStyle = PAL.paperL;
  c.beginPath();
  c.roundRect(-92, -4, 184, 21, 7);
  c.fill();
  c.fillStyle = PAL.ink;
  c.beginPath();
  c.roundRect(-88, 0, 176, 13, 4);
  c.fill();
  c.fillStyle = PAL.michi;
  c.fillRect(-88, 0, 176, 6);
  c.fillStyle = PAL.gold;
  c.fillRect(-88, 0, 11, 11);
  c.fillRect(77, 0, 11, 11);
  for (const [w, x] of [[0, -26], [2, 16], [1, 58]] as const) {
    c.fillStyle = PAL.paperL;
    c.beginPath();
    c.arc(x, -19, 22, 0, TAU);
    c.fill();
    drawFace(c, w, x, -18, 18, 'scared');
  }
  c.restore();
}
