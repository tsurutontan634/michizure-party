// 金魚すくいの、機械の相手。見えている物だけで決める
import { len } from '../../core/dmath.ts';
import { touchBits } from '../../core/pad.ts';
import { ago, byLv } from '../brain.ts';
import { DIP, KOI_R, LIMIT, NEW, POOL, PTS, RP, SE, SENO, UP, bits } from './sim.ts';
import type { S } from './sim.ts';

export function bot(s: S, i: number, m: any, r: () => number, lv: number): number {
  const p = s.p[i];
  m.x ??= p.x;
  m.y ??= p.y + UP;
  const off = (): number => touchBits(m.x, m.y, false);
  if (s.k >= LIMIT) return off();
  // 始めの一呼吸
  m.wt ??= 20 + Math.floor(r() * byLv(lv, [60, 40, 24]));

  // 破れている間: たまに水面をたたいて、だれかの魚を散らす
  if (p.st === 3) {
    m.tg = -1;
    m.wt = Math.floor(6 + r() * byLv(lv, [40, 26, 14]));
    if (m.hit > 0) {
      m.hit--;
      return touchBits(m.x, m.y, m.hit > 0);
    }
    if (p.t > 34 && p.t < NEW - 24 && r() < byLv(lv, [0.006, 0.014, 0.022])) {
      const o = s.who.filter((j) => j !== i && s.p[j].st === 1);
      if (o.length) {
        const q = s.p[o[Math.floor(r() * o.length)]];
        m.x = q.x + (r() - 0.5) * 70;
        m.y = Math.max(POOL.t + 12, Math.min(POOL.b - 4, q.y + (r() - 0.5) * 70));
        m.hit = 6;
        return touchBits(m.x, m.y);
      }
    }
    return off();
  }
  m.hit = 0;
  if (p.st === 2) {
    m.tg = -1;
    m.wt = Math.floor(byLv(lv, [30, 26, 22]) + r() * byLv(lv, [76, 60, 48]));
    return off();
  }
  if (m.wt > 0 && p.st === 0) {
    m.wt--;
    return off();
  }
  const go = (x: number, y: number, v: number): void => {
    const dx = x - m.x;
    const dy = y - m.y;
    const d = len(dx, dy);
    const z = d > v ? v / d : 1;
    m.x += dx * z;
    m.y += dy * z;
  };

  // 大ごい。輪に重ねて待ち、「の!」で上げる。3割は、知らん顔をする
  const c = s.koi;
  const seen = ago<number>(m, 'k', c.st * 8 + (c.st === 2 ? 1 : 0), byLv(lv, [30, 22, 17]));
  if (c.st === 1 || c.st === 2) {
    if (m.kn !== c.n) {
      m.kn = c.n;
      m.kj = s.who.length === 2 || r() < byLv(lv, [0.65, 0.8, 0.9]) ? 1 : 0;
      m.ko = Math.floor(30 + r() * 90); // 気づいて向かうまで
      m.kw = 0;
      m.kl = -1;
      // 輪の中で、席ごとにちがう側へ重ねる
      m.kx = (i & 1 ? 1 : -1) * (14 + r() * 24);
      m.ky = (i & 2 ? 1 : -1) * (8 + r() * 22);
    }
    if (m.kj && c.t > 0 && (c.st === 2 || c.t > m.ko)) {
      if (len(m.x - c.x - m.kx, m.y - UP - c.y - m.ky) > 6) go(c.x + m.kx, c.y + UP + m.ky, 7);
      const onit = p.st === 1 && len(p.x - c.x, p.y - c.y) < KOI_R - 6;
      if (onit) m.kw++;
      if (bits(c.on) >= 2 && m.kl < 0) {
        // だれと組むかを見て、合わせるか裏切るかを決める。1位の人が相手だと裏切りやすい
        let top = false;
        for (const j of s.who) if (j !== i && (c.on >> j) & 1 && s.score[j] > s.score[i] + 3 && s.who.every((q) => s.score[q] <= s.score[j])) top = true;
        m.kl = r() < (top ? 0.5 : 0.3) ? 999 : SENO + Math.floor(r() * byLv(lv, [30, 16, 8]));
      }
      if (onit && m.kl >= 0 && m.kl < 999) {
        if (c.st === 1 && c.se % SE >= m.kl) return off();
        if (seen === 17) return off(); // だれかが先に上げたのを見て、あわてて上げる
      }
      if (m.kw > 300) m.kj = 0; // だれも来ないので、あきらめる
      return touchBits(m.x, m.y);
    }
  }

  // 金魚を1匹決めて追う
  let f = m.tg >= 0 ? s.f[m.tg] : undefined;
  if (!f || f.w > 0 || f.gk >= 0 || m.tt > byLv(lv, [230, 200, 170])) {
    let best = -9999;
    m.tg = -1;
    for (let j = 0; j < s.f.length; j++) {
      const g = s.f[j];
      if (g.w > 0 || g.gk >= 0 || g.age < 30) continue;
      if (g.t === 2 && p.paper < 34) continue;
      let q = PTS[g.t] * byLv(lv, [6, 16, 22]) - len(g.x - p.x, g.y - p.y) * (p.st === 1 ? 0.3 : 0.05) + r() * byLv(lv, [120, 70, 30]);
      if (lv > 0) for (const h of s.f) if (h !== g && h.w === 0 && h.gk < 0 && len(h.x - g.x, h.y - g.y) < 44) q += 9 * lv;
      if (c.st > 0 && len(g.x - c.x, g.y - c.y) < 130) q -= 200;
      if (q > best) (best = q), (m.tg = j);
    }
    if (m.tg < 0) return p.st === 1 ? touchBits(m.x, m.y) : off();
    f = s.f[m.tg];
    m.q_t = [];
    m.tt = 0;
    m.ex = (r() - 0.5) * byLv(lv, [52, 36, 28]);
    m.ey = (r() - 0.5) * byLv(lv, [52, 36, 28]);
    if (p.st === 0) {
      // 魚の少し先(池の真ん中の側)に入れる。端へ追いこむため
      const dx = 270 - f.x;
      const dy = 288 - f.y;
      const d = len(dx, dy) + 1;
      const w = 62 + r() * 40;
      m.x = f.x + (dx / d) * w + f.vx * 14;
      m.y = f.y + (dy / d) * w + f.vy * 14 + UP;
    }
  }
  m.tt++;
  const lag = byLv(lv, [32, 24, 15]);
  // 少し前に見た場所から、いまの場所を見当づける
  const old = ago<number>(m, 't', Math.round(f.x) * 1024 + Math.round(f.y), lag);
  const q0: number = m.q_t[Math.min(6, m.q_t.length - 1)];
  const ox = Math.floor(old / 1024);
  const oy = old % 1024;
  const g = byLv(lv, [0.35, 0.7, 0.92]) * (m.q_t.length > 8 ? lag / 6 : 0);
  let gx = (Math.floor(q0 / 1024) - ox) * g;
  let gy = ((q0 % 1024) - oy) * g;
  const gd = len(gx, gy);
  if (gd > 60) (gx *= 60 / gd), (gy *= 60 / gd);
  const ax = Math.max(POOL.l + 24, Math.min(POOL.r - 24, ox + gx));
  const ay = Math.max(POOL.t + 24, Math.min(POOL.b - 22, oy + gy));
  const d = len(ax - p.x, ay - p.y);
  go(ax + m.ex, ay + m.ey + UP, d > 90 ? byLv(lv, [5, 6, 7.5]) : byLv(lv, [5.4, 4.8, 4.3]));
  if (p.st === 1 && p.t > DIP + 4) {
    if (d < RP * byLv(lv, [0.85, 0.72, 0.66]) && r() < byLv(lv, [0.1, 0.13, 0.17])) return off();
    if (p.paper < 30 && d < 60 && r() < 0.06) return off();
    if (m.tt > 150 && r() < 0.02) return off();
  }
  return touchBits(m.x, m.y);
}
