// まわし太鼓の舞台: 大太鼓と狸、4人と自分の太鼓
import { lastFace } from '../../art/hero.ts';
import type { HeroAct, HeroMood } from '../../art/hero.ts';
import { text } from '../../art/ui.ts';
import { clamp, lerp } from '../../core/dmath.ts';
import { BW } from '../../core/types.ts';
import type { View } from '../../core/types.ts';
import { PAL, hero, mark, seatCol, shade } from '../kit.ts';
import { BEAT, BONK, CALL, CELL, DEMO, ECHO, EJUDGE, ELEAD, ENS, JUDGE, KA, LEAD, PON, READY, RIP, TAIL, TANUKI, VERDICT, YOO, demoWho, lenOf, owner } from './rule.ts';
import type { S } from './rule.ts';

type C2D = CanvasRenderingContext2D;
const TAU = Math.PI * 2;

const DRUM = 510; // 自分の太鼓の、皮の高さ
export const FEET = 524;
export const BIG = { x: 270, y: 336, r: 80 } as const;
const SIZE = 1.75;

export const seatX = (s: S, i: number): number => {
  const n = s.who.length;
  return 270 + (s.who.indexOf(i) - (n - 1) / 2) * (n === 4 ? 128 : n === 3 ? 162 : 230);
};
/** 結果が出てからの経過。次の予告の頭まで続く。終わったら -1 */
export const gagT = (s: S): number => (s.ph === JUDGE ? s.t - VERDICT : (s.ph === LEAD || s.ph === ELEAD) && s.rd > 0 && s.t < 26 ? lenOf(s, JUDGE) - VERDICT + s.t : -1);
const lastOwner = (s: S): number => (s.ph === JUDGE ? owner(s) : s.order[Math.max(0, s.rd - 1)]);

/** お手本で、いちばん最近に鳴ったマス。まだなら -1 */
export function lastNote(s: S): number {
  for (let k = Math.min(7, Math.floor(s.t / CELL)); k >= 0; k--) if (s.pat[k]) return k;
  return -1;
}
// ───────── 大太鼓と狸 ─────────
export function bigDrum(v: View, s: S): void {
  const c = v.c;
  const { x, y, r } = BIG;
  const g = gagT(s);
  const burst = s.why === 5 && g >= TANUKI;
  // 台
  c.strokeStyle = PAL.woodX;
  c.lineWidth = 15;
  c.lineCap = 'round';
  c.beginPath();
  c.moveTo(x - 70, y + r + 26);
  c.lineTo(x + 34, y + 30);
  c.moveTo(x + 70, y + r + 26);
  c.lineTo(x - 34, y + 30);
  c.stroke();
  const beat = s.ph === JUDGE || s.ph >= EJUDGE ? 0 : Math.max(0, 1 - (((s.t % BEAT) + BEAT) % BEAT) / 8) * 0.018;
  const pon = s.ph === TAIL && s.t >= PON ? Math.max(0, 1 - (s.t - PON) / 14) * 0.14 : 0;
  c.save();
  c.translate(x, y);
  c.scale(1 + beat + pon, 1 + beat + pon);
  const disc = (q: number, col: string): void => {
    c.beginPath();
    c.arc(0, 0, q, 0, TAU);
    c.fillStyle = col;
    c.fill();
  };
  disc(r + 11, PAL.paperL);
  disc(r + 8, PAL.redD);
  disc(r + 1, PAL.red);
  c.fillStyle = PAL.gold;
  for (let k = 0; k < 18; k++) {
    c.beginPath();
    c.arc(Math.cos((k / 18) * TAU) * (r + 1), Math.sin((k / 18) * TAU) * (r + 1), 3.6, 0, TAU);
    c.fill();
  }
  disc(r - 7, PAL.paperD);
  c.beginPath();
  c.arc(-3, -4, r - 11, 0, TAU);
  c.fillStyle = PAL.paper;
  c.fill();
  if (!burst) tomoe(c, r * 0.56, PAL.ink);
  else {
    // 破れた皮
    c.fillStyle = PAL.woodX;
    c.beginPath();
    for (let k = 0; k <= 22; k++) {
      const q = (k & 1 ? 0.66 : 0.88) * (r - 6);
      c.lineTo(Math.cos((k / 22) * TAU) * q, Math.sin((k / 22) * TAU) * q);
    }
    c.fill();
  }
  c.restore();
}
/** 全滅すると、大太鼓の皮を破って狸が出る。巻物より手前 */
export function rebuke(v: View, s: S): void {
  const g = gagT(s);
  if (s.why !== 5 || g < TANUKI) return;
  const k = clamp((g + v.a - TANUKI) / 9, 0, 1);
  tanuki(v.c, BIG.x, BIG.y + 32, k < 0.7 ? (k / 0.7) * 1.18 : 1.18 - ((k - 0.7) / 0.3) * 0.18, v.time);
}
/** 三つ巴。丸い頭から、しっぽが外へ細く巻く */
export function tomoe(c: C2D, r: number, col: string): void {
  c.fillStyle = col;
  for (let k = 0; k < 3; k++) {
    c.save();
    c.rotate((k / 3) * TAU);
    c.beginPath();
    c.arc(0, -r * 0.44, r * 0.31, 0, TAU);
    c.fill();
    c.beginPath();
    const at = (u: number, q: number): void => c.lineTo(Math.sin(-u * 2.9) * r * q, -Math.cos(-u * 2.9) * r * q);
    for (let u = 0; u <= 1.001; u += 0.1) at(u, 0.75 + 0.25 * Math.min(1, u * 1.7));
    for (let u = 1; u >= -0.001; u -= 0.1) at(u, u > 0.4 ? 0.84 + (0.16 * (u - 0.4)) / 0.6 : 0.3 + (0.54 * u) / 0.4);
    c.closePath();
    c.fill();
    c.restore();
  }
}
function tanuki(c: C2D, x: number, y: number, z: number, time: number): void {
  const BR = '#8a5a3a';
  const DK = PAL.woodX;
  const el = (cx: number, cy: number, rx: number, ry: number, col: string, rot = 0): void => {
    c.beginPath();
    c.ellipse(cx, cy, rx, ry, rot, 0, TAU);
    c.fillStyle = col;
    c.fill();
  };
  c.save();
  c.translate(x, y);
  c.scale(z, z);
  c.rotate(Math.sin(time * 16) * 0.025);
  // 札
  c.save();
  c.translate(66, 14);
  c.rotate(0.12 + Math.sin(time * 9) * 0.05);
  c.fillStyle = PAL.wood;
  c.fillRect(-4, -46, 8, 68);
  c.fillStyle = PAL.paperL;
  c.fillRect(-28, -84, 172, 58);
  c.fillStyle = PAL.paper;
  c.fillRect(-24, -80, 164, 50);
  c.strokeStyle = PAL.red;
  c.lineWidth = 3;
  c.strokeRect(-20, -76, 156, 42);
  text(c, 'やかましい!', 58, -54, { size: 27, font: 'head', align: 'center', base: 'middle', color: PAL.redD, max: 146 });
  c.restore();
  // 縁の紙 → 体 → 顔
  for (const [g, a] of [[5, 1], [0, 0]] as const) {
    const k = (col: string): string => (a ? PAL.paperL : col);
    el(-31, -44, 13 + g, 15 + g, k(BR), -0.4);
    el(31, -44, 13 + g, 15 + g, k(BR), 0.4);
    el(0, 36, 42 + g, 32 + g, k(BR));
    el(0, -10, 47 + g, 42 + g, k(BR));
    el(56, 14, 13 + g, 12 + g, k(BR));
  }
  el(-31, -43, 7, 9, DK, -0.4);
  el(31, -43, 7, 9, DK, 0.4);
  el(0, 42, 27, 22, PAL.paperD);
  el(0, 3, 40, 27, '#c4976a');
  el(-19, -9, 18, 15, DK, 0.5);
  el(19, -9, 18, 15, DK, -0.5);
  el(0, 9, 18, 14, PAL.paperD);
  el(-17, -11, 8, 9, PAL.white);
  el(17, -11, 8, 9, PAL.white);
  el(-15, -10, 4, 5, PAL.ink);
  el(15, -10, 4, 5, PAL.ink);
  el(0, 2, 7, 5, PAL.ink);
  // 怒った眉と、開いた口
  c.strokeStyle = PAL.paperL;
  c.lineWidth = 5;
  c.lineCap = 'round';
  c.beginPath();
  c.moveTo(-30, -29);
  c.lineTo(-9, -21);
  c.moveTo(30, -29);
  c.lineTo(9, -21);
  c.stroke();
  el(0, 16, 10, 6 + Math.abs(Math.sin(time * 14)) * 3, PAL.umeD);
  // 頭の葉
  c.fillStyle = PAL.leaf;
  c.strokeStyle = PAL.paperL;
  c.lineWidth = 3;
  c.beginPath();
  c.moveTo(-2, -50);
  c.quadraticCurveTo(-26, -76, 6, -88);
  c.quadraticCurveTo(26, -68, -2, -50);
  c.stroke();
  c.fill();
  c.restore();
}

// ───────── 4人と、それぞれの太鼓 ─────────
export function bachi(c: C2D, x: number, y: number, a: number, l = 40): void {
  c.save();
  c.translate(x, y);
  c.rotate(a);
  for (const [w, col] of [[11, PAL.paperL], [7, PAL.woodL]] as const) {
    c.lineCap = 'round';
    c.lineWidth = w;
    c.strokeStyle = col;
    c.beginPath();
    c.moveTo(-9, 0);
    c.lineTo(l - 9, 0);
    c.stroke();
  }
  c.lineWidth = 7;
  c.strokeStyle = PAL.red;
  c.beginPath();
  c.moveTo(-9, 0);
  c.lineTo(-2, 0);
  c.stroke();
  c.restore();
}
/** 破れてめくれた皮。from から半周ぶん、外へ h だけ反り返る */
function flaps(c: C2D, x: number, y: number, rx: number, ry: number, from: number, h: number): void {
  c.fillStyle = PAL.paper;
  c.strokeStyle = PAL.woodD;
  c.lineWidth = 2;
  c.lineJoin = 'round';
  for (let k = 0; k < 7; k++) {
    const a = from + Math.PI * (0.04 + (k / 6) * 0.92);
    const ex = x + Math.cos(a) * rx;
    const ey = y + Math.sin(a) * ry;
    const q = h * (k & 1 ? 0.65 : 1);
    c.beginPath();
    c.moveTo(ex - 10, ey);
    c.quadraticCurveTo(ex + Math.cos(a) * 4, ey - q * 0.5, ex + Math.cos(a) * 17, ey - (from ? q : q * 0.3 * Math.abs(Math.cos(a)) - q * 0.5 * Math.sin(a)));
    c.lineTo(ex + 10, ey);
    c.closePath();
    c.fill();
    c.stroke();
  }
}
/** 締太鼓。皮は上向き。part=back は皮(破れたら穴)、front は胴 */
function drum(c: C2D, x: number, i: number, dent: number, torn: number, part: 'back' | 'front', name = '', own = false): void {
  const col = seatCol(i);
  const y = DRUM + dent;
  const [rx, ry] = [49, 15];
  if (part === 'back') {
    c.beginPath();
    c.ellipse(x, y, rx + 3, ry + 3, 0, 0, TAU);
    c.fillStyle = PAL.paperL;
    c.fill();
    c.beginPath();
    c.ellipse(x, y, rx - 1, ry - 1, 0, 0, TAU);
    c.fillStyle = torn ? PAL.woodX : PAL.paperD;
    c.fill();
    if (!torn) {
      c.beginPath();
      c.ellipse(x - 1, y - 1, rx - 8, ry - 4, 0, 0, TAU);
      c.fillStyle = PAL.paper;
      c.fill();
    } else flaps(c, x, y, rx, ry, Math.PI, 26);
    return;
  }
  const body = (g: number): void => {
    c.beginPath();
    c.moveTo(x - rx - g, y);
    c.ellipse(x, y, rx + g, ry + g * 0.4, 0, Math.PI, 0, true);
    c.lineTo(x + rx - 5 + g, y + 36);
    c.ellipse(x, y + 36, rx - 5 + g, ry - 1 + g, 0, 0, Math.PI);
    c.closePath();
  };
  body(3);
  c.fillStyle = PAL.paperL;
  c.fill();
  body(0);
  c.fillStyle = col.dark;
  c.fill();
  c.save();
  body(0);
  c.clip();
  c.fillStyle = col.base;
  c.fillRect(x - rx, y - 4, rx * 1.45, 62);
  c.strokeStyle = PAL.paperL;
  c.lineWidth = 3;
  c.beginPath();
  for (let k = -4; k <= 4; k++) {
    c.moveTo(x + k * 13 - 7, y + 4);
    c.lineTo(x + k * 13, y + 54);
    c.lineTo(x + k * 13 + 7, y + 4);
  }
  c.stroke();
  c.restore();
  // 名札。自分のは「あなた」
  c.fillStyle = PAL.woodX;
  c.beginPath();
  c.roundRect(x - 43, y + 20, 86, 25, 6);
  c.fill();
  c.fillStyle = own ? PAL.goldL : PAL.paper;
  c.beginPath();
  c.roundRect(x - 41, y + 22, 82, 21, 4);
  c.fill();
  text(c, name, x, y + 33, { size: 20, font: own ? 'head' : 'body', weight: 800, align: 'center', base: 'middle', color: PAL.ink, max: 76 });
  if (!torn) return;
  flaps(c, x, y, rx, ry, 0, 13);
}
export function drummer(v: View, s: S, i: number): void {
  const c = v.c;
  const x = seatX(s, i);
  const o = owner(s);
  const g = gagT(s);
  const since = s.k + v.a - s.at[i];
  const hit = since < 8 && s.at[i] > 0;
  const down = hit ? 1 - since / 8 : 0;
  const fail = g >= 0 && !s.ok[i];
  const rip = fail && s.why === 4 && i === lastOwner(s);
  const torn = rip && g >= RIP ? 1 : 0;
  let act: HeroAct = 'idle';
  let mood: HeroMood = 'normal';
  let y = FEET;
  let ang = 0;
  const wait = s.ph === ECHO || s.ph === READY || s.ph === ENS || s.ph === ELEAD || (i === o && s.ph <= CALL);
  const speak = s.ph === DEMO ? lastNote(s) : -1;
  const lit = speak >= 0 && demoWho(s, speak) === i ? clamp(1 - (s.t + v.a - speak * CELL) / 15, 0, 1) : 0;
  if (g >= 0) {
    if (rip) {
      const u = clamp((g + v.a) / RIP, 0, 1);
      act = torn ? 'idle' : 'panic';
      mood = torn ? 'dizzy' : 'scared';
      y = torn ? FEET + 15 + Math.max(0, 6 - (g - RIP)) * 3 : FEET - Math.sin(u * Math.PI * 0.8) * 52;
      ang = torn ? Math.sin(v.time * 5) * 0.11 : 0;
    } else if (fail) {
      act = g < BONK ? 'panic' : 'dead';
      mood = g < BONK ? 'scared' : 'dizzy';
      ang = g >= BONK ? Math.sin((g - BONK) * 0.12) * 0.12 : 0;
    } else {
      act = 'cheer';
      mood = s.why === 1 && i === lastOwner(s) ? 'smug' : 'happy';
      y -= Math.abs(Math.sin(g * 0.16)) * 13;
    }
  } else if (s.ph === JUDGE || s.ph === EJUDGE) mood = 'scared';
  else if (s.ph === TAIL) {
    act = s.t < YOO ? 'idle' : s.t < PON ? 'carry' : s.t < PON + 9 ? 'duck' : 'cheer';
    mood = s.t < PON ? 'normal' : 'happy';
  } else if (hit) act = 'duck';
  else if (wait) act = 'carry';
  const look: [number, number] | undefined = s.ph <= CALL && i !== o ? [Math.sign(seatX(s, o) - x), -0.1] : undefined;
  shade(c, x, 556, 54, 0.34);
  drum(c, x, i, down * 4, torn, 'back');
  c.save();
  if (torn) {
    c.beginPath();
    c.rect(x - 90, 300, 180, DRUM - 300);
    c.ellipse(x, DRUM, 47, 14, 0, 0, Math.PI);
    c.clip();
  }
  hero(v, i, x, y, { scale: SIZE, act, mood, angle: ang, squash: down * -0.5, face: x < BW / 2 ? 1 : -1, aura: lit > 0.15 ? seatCol(i).light : null, ...(look ? { look: [look[0] * (x < BW / 2 ? 1 : -1), look[1]] } : {}) });
  const f = lastFace();
  c.restore();
  drum(c, x, i, down * 4, torn, 'front', v.me === i ? 'あなた' : (v.names[i] ?? ''), v.me === i);
  const dir = x < BW / 2 ? 1 : -1;
  const hx = (h: readonly number[]): number => x + dir * h[0] * SIZE;
  const hy = (h: readonly number[]): number => y + h[1] * SIZE;
  if (!torn) {
    const hs = [...f.hands].sort((p, q) => hx(p) - hx(q)) as [number, number][];
    hs.forEach((h, n) => {
      if (fail && n === 1) return; // すっぽ抜けた1本
      const side = n ? 1 : -1;
      if (hit) {
        // ドン=皮のまん中へ2本 カッ=ふちを1本ずつ
        const tx = x + side * (s.kind[i] === KA ? 50 : 13);
        const a = Math.atan2(DRUM + 2 - hy(h), tx - hx(h));
        bachi(c, tx - Math.cos(a) * 31, DRUM + 2 - Math.sin(a) * 31, a);
      } else bachi(c, hx(h), hy(h), side > 0 ? -0.9 : Math.PI + 0.9);
    });
  }
  if (hit) {
    // 皮の波(ドン)、ふちの火花(カッ)
    const k = since / 8;
    c.lineWidth = 4 * (1 - k) + 1;
    c.strokeStyle = s.kind[i] === KA ? PAL.indigoL : PAL.michiL;
    c.beginPath();
    if (s.kind[i] === KA) for (const q of [-1, 1]) for (const r of [-0.5, 0, 0.5]) (c.moveTo(x + q * (54 + k * 8), DRUM + r * 14), c.lineTo(x + q * (66 + k * 14), DRUM + r * 34));
    else c.ellipse(x, DRUM + 2, 16 + 30 * k, 5 + 9 * k, 0, 0, TAU);
    c.stroke();
  }
  // すっぽ抜けたばちが、おでこへ落ちてくる
  const fx = x + dir * f.x * SIZE;
  const fy = y + (f.y - 9) * SIZE;
  if (fail && !rip && g >= 0) {
    const t = g + v.a;
    if (t < BONK) {
      const u = t / BONK;
      bachi(c, lerp(x + 38, fx, u), lerp(DRUM - 50, fy, u) - Math.sin(u * Math.PI) * 74, u * 13);
    } else {
      const q = t - BONK;
      bachi(c, fx + q * 1.5, fy - q * 2.6 + q * q * 0.17, 0.4 + q * 0.28);
      c.fillStyle = PAL.michiL;
      c.strokeStyle = PAL.paperL;
      c.lineWidth = 3;
      c.beginPath();
      c.ellipse(fx, fy, 10, 8 * clamp(q / 5, 0.3, 1), 0, 0, TAU);
      c.stroke();
      c.fill();
    }
  }
  if (fail && g >= (rip ? RIP : BONK)) for (let k = 0; k < 3; k++) twinkle(c, fx + Math.cos(v.time * 5 + (k / 3) * TAU) * 34, fy - 20 + Math.sin(v.time * 5 + (k / 3) * TAU) * 8, 8);
  const cry = rip ? g - RIP : fail && s.why !== 5 ? g - BONK : -1; // 狸が出る番は、狸だけを見せる
  if (cry >= 0 && cry < 26) text(c, rip ? 'ズボッ!' : 'ゴン!', x + 6, FEET - (rip ? 128 : 112) - cry * 0.4, { size: (rip ? 34 : 27) * clamp((26 - cry) / 5, 0.05, 1), font: 'head', align: 'center', base: 'middle', color: PAL.paperL, stroke: PAL.redD, strokeW: 5 });
  if (!torn) mark(v, i, x, Math.min(y, FEET), i === 1 || i === 3 ? 96 : 104, s.k);
  else mark(v, i, x, FEET, 92, 999);
}
function twinkle(c: C2D, x: number, y: number, r: number): void {
  c.beginPath();
  for (let k = 0; k < 10; k++) c.lineTo(x + Math.sin((k / 10) * TAU) * (k & 1 ? r * 0.45 : r), y - Math.cos((k / 10) * TAU) * (k & 1 ? r * 0.45 : r));
  c.closePath();
  c.fillStyle = PAL.goldL;
  c.strokeStyle = PAL.goldD;
  c.lineWidth = 2;
  c.stroke();
  c.fill();
}
