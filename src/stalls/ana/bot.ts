// 落とし穴の機械の相手。自分の秘密と、画面に見える物(人のいる床、ふきだし、小判)だけで決める
import { clamp } from '../../core/dmath.ts';
import { pickBits, word } from '../../core/pad.ts';
import { ago, byLv } from '../brain.ts';
import { N, WALK, cx, floorOf, left } from './rule.ts';
import type { S } from './rule.ts';

const say = (f: number, ok: boolean): number => pickBits(12 + f + (ok ? 6 : 0));

/** いちばん良さそうな床。far=間に合う距離 */
function choose(s: S, i: number, m: any, lv: number, seen: readonly number[], far: number): number {
  const x = s.b[i].x;
  let best = floorOf(x);
  let top = -1e6;
  for (let f = 0; f < N; f++) {
    const d = Math.abs(cx(f) - x);
    let v = m.nz[f] * byLv(lv, [1.7, 1.05, 0.55]) - d * 0.0012;
    if (s.know[i].includes(f)) v -= 50;
    if (d > far) v -= 20;
    if (s.coin[f]) v += byLv(lv, [0.8, 0.55, 0.4]);
    if (f === m.aim) v += 0.25;
    for (const j of s.who) {
      if (j === i) continue;
      // 人がいる床は、その人の秘密ではなさそう
      if (seen[j] === f) v += byLv(lv, [0.05, 0.2, 0.34]);
      // 始まってすぐ逃げ出した床は、あやしい
      if (m.from[j] === f && seen[j] !== f) v -= byLv(lv, [0, 0.35, 0.8]);
      const q = s.say[j];
      if (q.k > 0 && q.k < 100 && q.f === f) v += q.ok ? byLv(lv, [0.8, 0.4, 0.1]) : -byLv(lv, [0.3, 0.6, 0.7]);
    }
    if (v > top) (top = v), (best = f);
  }
  return best;
}
export function bot(s: S, i: number, m: any, r: () => number, lv: number): number {
  const seen = ago<number[]>(m, 'at', s.b.map((b) => floorOf(b.x)), 36);
  if (s.ph !== WALK) {
    m.r = -1;
    return 0;
  }
  const b = s.b[i];
  const rest = left(s);
  if (m.r !== s.round) {
    m.r = s.round;
    m.nz = [0, 1, 2, 3, 4, 5].map(() => r() * 2 - 1);
    m.from = s.b.map((q) => floorOf(q.x));
    m.aim = floorOf(b.x);
    m.off = (r() - 0.5) * 44;
    m.next = s.pk + byLv(lv, [66, 48, 36]) + Math.floor(r() * 26);
    // ときどき、わざと自分の秘密の床に立ってみせる
    m.feint = r() < byLv(lv, [0.12, 0.2, 0.28]) ? 1 : 0;
    m.flee = byLv(lv, [10, 17, 28]) + Math.floor(r() * byLv(lv, [42, 42, 28]));
    m.talk = r() < 0.8 ? 80 + Math.floor(r() * 130) : 0;
    m.hop = s.pk + 60 + Math.floor(r() * 120);
    m.hold = 0;
  }
  if (rest < 12) return 0;
  if (m.feint && rest > m.flee) {
    if (s.pk >= m.next) m.aim = s.know[i][0];
  } else if (m.feint) {
    m.feint = 0;
    m.aim = choose(s, i, m, lv, seen, 150);
    m.off = (cx(m.aim) > b.x ? -1 : 1) * 14;
    m.next = 9999;
    m.hold = s.k + 5; // 知らん顔から、すっと跳ぶ
  } else if (s.pk >= m.next) {
    m.next = s.pk + 38 + Math.floor(r() * 40);
    const to = choose(s, i, m, lv, seen, Math.max(60, (rest - 16) * 3.6));
    if (to !== m.aim) m.off = (r() - 0.5) * 44;
    m.aim = to;
  }
  if (m.talk && s.pk >= m.talk && rest > 60) {
    m.talk = r() < 0.25 && rest > 200 ? s.pk + 140 : 0;
    const mine = s.know[i][Math.floor(r() * s.know[i].length)];
    const here = floorOf(b.x);
    const q = r();
    if (m.feint || q < 0.18) return say(mine, true); // うそ
    if (q < 0.62) return say(mine, false);
    if (q < 0.84 && !s.know[i].includes(here)) return say(here, true);
    let f = Math.floor(r() * N);
    while (s.know[i].includes(f) || f === here) f = (f + 1) % N;
    return say(f, false);
  }
  const to = clamp(cx(m.aim) + m.off, 20, 520);
  const dx = to - b.x;
  let w = Math.abs(dx) < 10 ? 0 : dx > 0 ? word('R') : word('L');
  if (s.pk >= m.hop && rest > 40) {
    m.hop = s.pk + 90 + Math.floor(r() * 150);
    m.hold = s.k + 3 + Math.floor(r() * 10);
  }
  if (s.k < m.hold) w |= word('A');
  return w;
}
