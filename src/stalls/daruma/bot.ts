// 機械の走る人と、機械の鬼。見えている物(唱えた文字・鬼の向き・みんなの場所)だけで決める
import { BTN } from '../../core/types.ts';
import { ago, byLv } from '../brain.ts';
import { BACK, CHANT, FULL, GOAL, NEED, RUN, STARE, TURN, TWITCH, ahead, oniOf, runners } from './sim.ts';
import type { S } from './sim.ts';

export function bot(s: S, i: number, m: any, r: () => number, lv: number): number {
  return i === oniOf(s) ? oniBot(s, m, r, lv) : runBot(s, i, m, r, lv);
}
/** 鬼。1文字ずつ押す。文字の数と拍子を、毎回変える */
function oniBot(s: S, m: any, r: () => number, lv: number): number {
  if (s.ph === CHANT && m.plan !== s.turn * 1000 + s.lastN + (m.cyc ?? 0)) {
    // 新しい1回。前と同じ文字数では振り向かない
    m.cyc = (m.cyc ?? 0) + 1;
    do m.n = NEED + Math.floor(r() * (FULL - NEED + 1));
    while (m.n === m.old);
    m.old = m.n;
    m.beat = Math.floor(byLv(lv, [16, 10, 9]) + r() * byLv(lv, [3, 8, 8]));
    m.slowAt = r() < 0.45 ? 2 + Math.floor(r() * 6) : -1; // ここで、ためる
    m.slow = 12 + Math.floor(r() * 28);
    m.last = 4 + Math.floor(r() * byLv(lv, [8, 16, 20]));
    m.look = Math.floor(48 + r() * byLv(lv, [6, 24, 30]));
    m.plan = s.turn * 1000 + s.lastN + m.cyc;
    m.wait = 6;
  }
  if (s.ph === TWITCH || s.ph === TURN) return BTN.A;
  if (s.ph === STARE) return ((m.plan = -1), s.t < m.look ? BTN.A : 0);
  if (s.ph !== CHANT) return 0;
  // 足音(土けむり)がすぐ後ろまで来たら、上手な鬼は早めに振り向く
  const near = ago(m, 'near', runners(s).some((j) => s.r[j].st === RUN && s.r[j].x > GOAL - 50), byLv(lv, [40, 26, 16]));
  if (s.n >= NEED && near && lv > 0 && m.last > 6) (m.n = s.n), (m.last = 4);
  if (m.wait > 0) return m.wait--, 0;
  if (s.n >= m.n) {
    if (m.last-- > 0) return 0;
    return s.k & 1 ? BTN.A : 0;
  }
  m.wait = s.n === m.slowAt ? m.slow : m.beat;
  return BTN.B;
}
function runBot(s: S, i: number, m: any, r: () => number, lv: number): number {
  const q = s.r[i];
  const all = runners(s);
  // 鬼の様子に、少し遅れて気づく
  const ph = ago<number>(m, 'ph', s.ph, byLv(lv, [21, 16, 13]) + (m.dull ?? 0));
  if (m.was !== ph) {
    m.was = ph;
    if (ph === CHANT || ph === BACK) {
      m.care = 5 + Math.floor(r() * 3); // この文字から、足をゆるめる
      m.lag = r() < byLv(lv, [0.36, 0.16, 0.07]) ? 14 + Math.floor(r() * 16) : 0; // 止まりそこね
      m.itch = r() < byLv(lv, [0.14, 0.05, 0.015]) ? 45 + Math.floor(r() * 30) : 0; // がまんできずに、ぴくっ
      m.mean = r() < byLv(lv, [0.2, 0.3, 0.5]); // 振り向くまぎわに、どつく気がある
    }
    m.seen = 0;
  }
  m.seen++;
  if (q.st !== RUN) return 0;
  const target = q.cool === 0 && q.slide === 0 ? ahead(s, i, all) : -1;
  if (ph === TWITCH || ph === TURN) {
    if (target >= 0 && m.mean && ph === TWITCH && m.seen <= 3) return (m.mean = false), BTN.A;
    return m.lag > 0 ? (m.lag--, BTN.B) : 0;
  }
  if (ph === STARE) return m.lag > 0 ? (m.lag--, BTN.B) : m.itch && m.seen > m.itch ? BTN.B : 0;
  if (ph !== CHANT && ph !== BACK) return 0;
  // 近い人が前に居たら、ときどき押しに行く
  if (target >= 0 && s.k % 30 === i * 7 && s.n >= 2 && r() < 0.3) return BTN.A;
  if (s.n < (m.care ?? 6)) return BTN.B;
  // ゆるめる: 押したり離したり。もう少しで手がとどくなら、行ってしまう
  if (q.x > GOAL - byLv(lv, [30, 60, 80])) return BTN.B;
  return (s.k + i * 9) % 24 < byLv(lv, [15, 17, 20]) ? BTN.B : 0;
}
