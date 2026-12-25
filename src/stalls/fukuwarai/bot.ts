// 福笑い: 機械の相手。お手本は覚えているが、置く場所も、はなす時も、ずれる
import { TAU, angDiff, clamp, dcos, dsin, smooth } from '../../core/dmath.ts';
import { touchBits } from '../../core/pad.ts';
import { byLv } from '../brain.ts';
import { ABOVE, CX, CY, EACH, KINDS, TRAY, cellX, cellY, homeOf, pickFace } from './board.ts';
import type { S } from './board.ts';

function plan(s: S, n: number, m: any, r: () => number, lv: number): void {
  const kind = s.ord[n];
  const o = homeOf(s.star, kind);
  // 6つのうち1つは、大きく外す
  if (n === 0) m.bad = Math.floor(r() * KINDS);
  const bad = m.bad === n;
  const w = r() * TAU;
  const d = byLv(lv, [44, 30, 17]) * (0.55 + r() * 0.8) + (bad ? byLv(lv, [62, 66, 80]) : 0);
  m.x = clamp(CX + o.x + dcos(w) * d, 80, 460);
  m.y = clamp(CY + o.y + dsin(w) * d, 120, 470);
  m.a = (r() < 0.5 ? -1 : 1) * (byLv(lv, [0.72, 0.46, 0.24]) * (0.4 + r()) + (bad ? byLv(lv, [0.8, 0.9, 1.1]) : 0));
  m.wait = byLv(lv, [30, 22, 16]) + Math.floor(r() * 16);
  m.dur = byLv(lv, [58, 48, 42]) + Math.floor(r() * 18);
  m.gx = TRAY.x + (r() - 0.5) * 30;
  m.f = 0;
  m.up = 0;
}
/** ちょんと押す。始めの4フレームだけ触れて、はなす */
const tapAt = (m: any, x: number, y: number): number => (m.tp++ < 5 ? touchBits(x, y) : touchBits(x, y, false));

export function bot(s: S, i: number, m: any, r: () => number, lv: number): number {
  if (m.ph !== s.ph) {
    m.ph = s.ph;
    m.n = -1;
    m.tp = 0;
    m.at = Math.floor((s.ph === 3 ? 66 : 24) + r() * (s.ph === 3 ? 110 : 60));
    m.go = r() < 0.6 ? 1 : 0;
    m.to = -1;
  }
  if (s.ph === 1) {
    const h = s.h[i];
    if (h.n >= KINDS) {
      if (!m.go || h.t < m.at || (h.sn < 0 && !s.who.some((j) => s.h[j].n < KINDS))) return 0;
      return tapAt(m, 270, 340);
    }
    if (m.n !== h.n) {
      m.n = h.n;
      plan(s, h.n, m, r, lv);
    }
    m.f++;
    if (m.f < m.wait) return 0;
    if (m.up > 0) {
      // はなした。貼れていなければ、もう一度つかむ
      if (m.up++ > 6) (m.f = 0), (m.up = 0);
      return touchBits(m.x, m.y + ABOVE, false);
    }
    const k = smooth(clamp((m.f - m.wait) / m.dur, 0, 1));
    const x = m.gx + (m.x - m.gx) * k;
    const y = TRAY.y + 10 + (m.y + ABOVE - TRAY.y - 10) * k + dsin(k * 3.14) * -18;
    if (k >= 1 && m.f > m.wait + m.dur + 8 && (Math.abs(angDiff(h.a, m.a)) < 0.1 || h.t > EACH - 12)) {
      m.up = 1;
      return touchBits(x, y, false);
    }
    return touchBits(x, y);
  }
  if (s.ph === 3 && s.t >= m.at) {
    if (m.to < 0) m.to = pickFace(s, i, r);
    return tapAt(m, cellX(m.to) + 130, cellY(m.to) + 120);
  }
  return 0;
}
