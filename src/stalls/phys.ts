// 走る・跳ぶの共通の計算。屋台と待合室で、同じ手触りにそろえる。決定論
import { approach, clamp } from '../core/dmath.ts';
import { BTN, BW } from '../core/types.ts';
import type { Pad } from '../core/types.ts';

/** 体。x は中央、y は足の裏 */
export interface Body {
  x: number;
  y: number;
  vx: number;
  vy: number;
  w: number;
  h: number;
  /** 0=空中 1=床 2=板や人の上 */
  on: number;
  face: number;
  /** 床を離れてから跳べる残り、早押しの残り、上がっている途中で放したか */
  coy: number;
  buf: number;
  cut: number;
  /** 動けない残り(しびれ・尻もちなど) */
  stun: number;
}
export const newBody = (x: number, y: number, w = 38, h = 50): Body => ({ x, y, vx: 0, vy: 0, w, h, on: 1, face: x < BW / 2 ? 1 : -1, coy: 0, buf: 0, cut: 0, stun: 0 });

/** 手触り。速さは1フレームあたり。跳ぶ高さは約108(押し続けたとき)、横に約190届く */
export interface Feel {
  run: number;
  acc: number;
  air: number;
  jump: number;
  up: number;
  dn: number;
  max: number;
}
export const FEEL: Feel = { run: 3.7, acc: 0.6, air: 0.42, jump: 9.6, up: 0.42, dn: 0.62, max: 12 };
/** すり抜けて上に乗れる板 */
export interface Plat {
  x: number;
  y: number;
  w: number;
}

/** 入力から速さを決める。戻り値: このフレームに跳んだか */
export function drive(b: Body, p: Pad, f: Feel = FEEL): boolean {
  const go = b.stun > 0 ? 0 : p.x;
  if (b.stun > 0) b.stun--;
  b.vx = approach(b.vx, go * f.run, b.on ? f.acc : f.air);
  if (go) b.face = go;
  b.buf = p.pressed & BTN.A && b.stun === 0 ? 7 : b.buf > 0 ? b.buf - 1 : 0;
  b.coy = b.on ? 6 : b.coy > 0 ? b.coy - 1 : 0;
  let hop = false;
  if (b.buf > 0 && b.coy > 0) {
    b.vy = -f.jump;
    b.on = b.buf = b.coy = b.cut = 0;
    hop = true;
  }
  // 早く放すと低く跳ぶ
  if (b.vy < -3.4 && !(p.held & BTN.A) && !b.cut && !hop) {
    b.cut = 1;
    b.vy = -3.4;
  }
  b.vy = Math.min(f.max, b.vy + (b.vy < 0 ? f.up : f.dn));
  return hop;
}
/** 速さのぶん動かし、床と板で止める。floor は床の y(なければ大きな数)。戻り値: 着地したか */
export function move(b: Body, floor: number, plats: readonly Plat[] = [], l = 0, r = BW): boolean {
  b.x += b.vx;
  if (b.x < l + b.w / 2) (b.x = l + b.w / 2), (b.vx = Math.max(0, b.vx));
  if (b.x > r - b.w / 2) (b.x = r - b.w / 2), (b.vx = Math.min(0, b.vx));
  const y0 = b.y;
  b.y += b.vy;
  const was = b.on;
  b.on = 0;
  if (b.vy >= 0) {
    for (const q of plats)
      if (y0 <= q.y + 0.01 && b.y >= q.y && b.x + b.w / 2 > q.x + 4 && b.x - b.w / 2 < q.x + q.w - 4) {
        b.y = q.y;
        b.vy = 0;
        b.on = 2;
      }
    if (b.y >= floor) {
      b.y = floor;
      b.vy = 0;
      b.on = 1;
    }
  }
  return !was && !!b.on;
}
/** 体どうしの押し合い。横に重なったぶんを、半分ずつ離す。戻り値: 触れているか */
export function push(a: Body, b: Body, k = 0.5): boolean {
  const dx = b.x - a.x;
  const ox = (a.w + b.w) / 2 - Math.abs(dx);
  const oy = Math.min(a.y, b.y) - Math.max(a.y - a.h, b.y - b.h);
  if (ox <= 0 || oy <= 6) return false;
  const s = dx > 0 || (dx === 0 && a.face > 0) ? 1 : -1;
  a.x -= s * ox * k;
  b.x += s * ox * (1 - k);
  const m = (a.vx + b.vx) / 2;
  a.vx = clamp(m + (a.vx - m) * 0.3, -9, 9);
  b.vx = clamp(m + (b.vx - m) * 0.3, -9, 9);
  return true;
}
/** a が b の頭を上から踏んだか(落ちている途中で、足が b の頭のあたり) */
export const stomp = (a: Body, b: Body): boolean => a.vy > 0.5 && !a.on && Math.abs(a.x - b.x) < (a.w + b.w) / 2 - 4 && a.y > b.y - b.h - 6 && a.y < b.y - b.h * 0.45;
