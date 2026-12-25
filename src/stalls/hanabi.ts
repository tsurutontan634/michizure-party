// 花火おに: 火のついた花火玉を、さわって人に押しつける。残り秒は、持っている人の画面にだけ出る
import { clamp } from '../core/dmath.ts';
import { word } from '../core/pad.ts';
import { ago, byLv } from './brain.ts';
import { draw, icon, onFx } from './hanabi/art.ts';
import { FLOOR, L1, L2, L3, SPOT, W, bombOf, gapX, init, result, step } from './hanabi/board.ts';
import type { S } from './hanabi/board.ts';
import type { Body } from './phys.ts';
import { registerStall } from './reg.ts';
import type { Award } from './reg.ts';

// ======== 機械の相手 ========
const levelOf = (y: number): number => (y > L1 + 4 ? 0 : y > L2 + 4 ? 1 : y > L3 + 4 ? 2 : 3);
/** 上の段へ跳ぶ所。[立つ x の範囲, 跳んでから寄せる x] */
const LADDER: readonly (readonly [number, number, number])[][] = [
  [[60, 195, 125], [345, 480, 415]],
  [[160, 205, 180], [335, 380, 360]],
  [[142, 150, 110], [390, 398, 430]],
];
/** (tx, ty) へ向かうボタン。段がちがえば、上る所か屋根の端へ */
function walk(b: Body, tx: number, ty: number, m: any): number {
  const here = levelOf(b.y);
  const there = levelOf(ty);
  let gx = tx;
  let jump = false;
  if (!b.on) {
    // 空中: 上るつもりなら、乗る所へ寄せる
    if (typeof m.land === 'number' && m.land >= 0) gx = m.land;
  } else {
    m.land = -1;
    if (there > here && here < 3) {
      let bd = 999;
      for (const [l, r, to] of LADDER[here]) {
        const p = clamp(b.x, l, r);
        const d = gapX(b.x, p);
        if (Math.abs(d) < bd) {
          bd = Math.abs(d);
          gx = p;
          if (bd < 8) (jump = true), (m.land = to);
        }
      }
    } else if (there < here) {
      // 相手のいる方の端から降りる。降りるまで向きを変えない(真上で行ったり来たりしないように)
      if (m.dn !== here) {
        const d = gapX(b.x, tx);
        m.dn = here;
        m.dd = d === 0 ? b.face : d > 0 ? 1 : -1;
      }
      gx = b.x + m.dd * 99;
    }
    if (there >= here) m.dn = -1;
  }
  const d = gapX(b.x, gx);
  let w = Math.abs(d) < 7 ? 0 : d > 0 ? word('R') : word('L');
  // 跳ぶときは、上がりきるまで押し続ける。押した瞬間に気づけるよう、着いている間は1回離す
  if (jump && !m.was) w |= word('A');
  if (!b.on && b.vy < 0) w |= word('A');
  m.was = w & word('A') ? 1 : 0;
  return w;
}
const HOME: readonly [number, number][] = [...SPOT, [270, FLOOR], [270, L2]];
function bot(s: S, i: number, m: any, r: () => number, lv: number): number {
  const w = think(s, i, m, r, lv);
  // 左右をせわしなく切り替えない(指は、そんなに速く動かない)
  const x = w & word('L', 'R');
  if (x && m.dir && x !== m.dir && m.n - m.dirAt < 12) return (w & word('A')) | m.dir;
  if (x !== (m.dir ?? 0)) (m.dir = x), (m.dirAt = m.n);
  return w;
}
function think(s: S, i: number, m: any, r: () => number, lv: number): number {
  const b = s.b[i];
  // 0.25秒ほど前に見た、みんなの居場所と、玉を持っている人
  const now = s.who.map((j) => [j, s.b[j].x, s.b[j].y, bombOf(s, j) ? 1 : 0]);
  const seen = ago<number[][]>(m, 'see', now, byLv(lv, [27, 15, 10]));
  m.n = (m.n ?? Math.floor(r() * 30)) + 1;
  if (b.stun > 0) {
    m.was = 0;
    return 0;
  }
  const mine = bombOf(s, i);
  if (mine && s.ph === 1) {
    // いちばん近い人を追う。4秒に1回は、狙いを変える
    const free = seen.filter((q) => q[0] !== i && !q[3] && !(q[0] === mine.from && mine.cool > 10));
    if (!free.length) return walk(b, b.x + 60 * b.face, b.y, m);
    if (m.aim === undefined || m.aim < 0 || !free.some((q) => q[0] === m.aim) || m.n - m.aimAt > 240 || (m.n % 45 === 0 && r() < 0.5)) {
      const cost = (q: number[]): number => Math.abs(gapX(b.x, q[1])) + Math.abs(b.y - q[2]) * 1.6;
      const sort = free.slice().sort((p, q) => cost(p) - cost(q) || p[0] - q[0]);
      const old = m.aim;
      m.aim = sort[0][0];
      if (m.aimAt !== undefined && m.n - m.aimAt > 240 && sort.length > 1 && m.aim === old) m.aim = sort[1][0];
      m.aimAt = m.n;
      // 下手な人は、ときどき足が止まる
      m.lazy = r() < byLv(lv, [0.55, 0.12, 0]) && s.fuse > 200 ? m.n + byLv(lv, [55, 22, 0]) : 0;
    }
    if (m.n < (m.lazy ?? 0)) return 0;
    const q = free.find((p) => p[0] === m.aim)!;
    // 上手な人は、逃げる先を読む
    const lead = byLv(lv, [-12, 0, 16]) * (gapX(b.x, q[1]) > 0 ? 1 : -1);
    // 同じ向きに逃げ続ける相手は、追いかけても差が縮まらない。反対へ回って、端の向こうで待ちぶせる
    const gap = gapX(b.x, q[1]);
    const run = Math.abs(gap) > 70 && Math.abs(gap) < 230 && levelOf(q[2]) === levelOf(b.y) ? (gap > 0 ? 1 : -1) : 0;
    if (run && run === m.run) m.runN++;
    else if (run || Math.abs(gap) <= 70) (m.run = run), (m.runN = 0);
    if (m.runN > byLv(lv, [130, 60, 40])) (m.back = m.n + 60), (m.backD = -run), (m.runN = 0);
    if (m.n < (m.back ?? 0) && Math.abs(gap) > 60 && gap * m.backD < 0) return walk(b, b.x + m.backD * 99, b.y, m);
    let w = walk(b, q[1] + lead, q[2], m);
    // 相手がすぐ上に跳んだら、つられて跳ぶ
    if (b.on && !m.was && Math.abs(gapX(b.x, q[1])) < 70 && q[2] < b.y - 30 && r() < byLv(lv, [0.04, 0.1, 0.2])) (w |= word('A')), (m.was = 1);
    return w;
  }
  m.aim = -1;
  // 逃げる: 玉から遠い所を選ぶ。飴が近ければ、欲ばることもある
  const oni = seen.filter((q) => q[3] && q[0] !== i);
  const danger = (x: number, y: number): number => {
    let d = 600;
    for (const q of oni) d = Math.min(d, Math.abs(gapX(q[1], x)) + Math.abs(q[2] - y) * 1.5);
    return d;
  };
  const close = danger(b.x, b.y);
  if (m.gx === undefined || m.n >= m.till || (close < 120 && m.n % byLv(lv, [40, 22, 14]) === 0)) {
    let best = -1e9;
    for (const [x, y] of HOME) {
      if (s.who.length === 2 && y === L3) continue;
      const way = Math.abs(gapX(b.x, x)) + Math.abs(b.y - y) * 1.4;
      // 玉の持ち主の方へ横切る道は、避ける
      let cross = 0;
      for (const q of oni) if (gapX(b.x, q[1]) * gapX(b.x, x) > 0 && Math.abs(gapX(b.x, q[1])) < Math.abs(gapX(b.x, x)) + 30 && Math.abs(q[2] - b.y) < 70) cross = 160;
      const v = Math.min(330, danger(x, y)) - way * 0.35 - cross * byLv(lv, [0.2, 0.8, 1]) + r() * byLv(lv, [260, 110, 50]);
      if (v > best) (best = v), (m.gx = x), (m.gy = y);
    }
    for (const c of s.candy) {
      if (c.t < 20) continue;
      const way = Math.abs(gapX(b.x, c.x)) + Math.abs(b.y - c.y) * 1.4;
      if (danger(c.x, c.y) > way * 0.8 + byLv(lv, [20, 60, 70]) && r() < byLv(lv, [0.35, 0.65, 0.85])) (m.gx = c.x), (m.gy = c.y);
    }
    m.till = m.n + byLv(lv, [80, 60, 45]) + Math.floor(r() * 40);
    // 遠ければ、のんびりする
    m.rest = close > 260 && !s.candy.length ? m.n + Math.floor(r() * byLv(lv, [60, 40, 24])) : 0;
  }
  if (m.n < (m.rest ?? 0) && close > 200) return 0;
  let w = walk(b, m.gx, m.gy, m);
  // 玉のすぐ近くでは、行き先より、まず離れる
  for (const q of oni) {
    const d = gapX(b.x, q[1]);
    if (Math.abs(d) > byLv(lv, [60, 100, 130]) || Math.abs(q[2] - b.y) > 80) continue;
    w = (w & word('A')) | word(d > 0 ? 'L' : 'R');
    // 追いつかれそうなら、跳んでかわす
    if (b.on && !m.was && Math.abs(d) < 90 && r() < byLv(lv, [0.02, 0.06, 0.1])) (w |= word('A')), (m.was = 1);
  }
  return w;
}

const AWARD: readonly [(s: S, i: number) => boolean, string, (s: S, i: number) => string][] = [
  [(s, i) => s.hair[i] >= s.rounds, '全身花火', () => 'ぜんぶの回で、爆発した'],
  [(s, i) => s.hair[i] >= 2, 'もじゃもじゃ大将', (s, i) => `${s.hair[i]}回爆発して、髪が育った`],
  [(s, i) => s.pass[i] >= 8 && s.pass[i] === Math.max(...s.pass), '押しつけ名人', (s, i) => `${s.pass[i]}回も、人に渡した`],
  [(s, i) => s.hair[i] === 0 && s.held[i] < 150, '逃げ足だけは一流', () => '玉にほとんど、さわらなかった'],
  [(s, i) => s.cand[i] >= 4 && s.cand[i] === Math.max(...s.cand), '飴ちゃん命', (s, i) => `逃げながら、飴を${s.cand[i]}つ`],
];
function awards(s: S): Award[] {
  const out: Award[] = [];
  for (const i of s.who) {
    const a = AWARD.find((q) => q[0](s, i));
    if (a) out.push({ who: i, name: a[1], why: a[2](s, i) });
  }
  return out;
}

registerStall<S>({
  id: 'hanabi', name: '花火おに', how: '花火玉を押しつけろ! 秒数は、持つ人だけ見える', ctl: 'move',
  demo: { seed: 113, from: 597, len: 380 },
  init, step, result, bot, draw, onFx, awards,
  icon,
});
