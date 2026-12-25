// 落とし穴の盤面。6枚の床、1人1枚ずつの秘密、足が止まる時刻、点。決定論
import { approach, clamp, lerp } from '../../core/dmath.ts';
import { rnd, rndInt } from '../../core/state.ts';
import type { Fx, Pads } from '../../core/types.ts';
import { FEEL, drive, move, newBody } from '../phys.ts';
import type { Body, Feel } from '../phys.ts';
import { rankBy } from '../reg.ts';
import type { Outcome, StallArg } from '../reg.ts';

export const N = 6;
export const PITCH = 90;
export const TILE = 80;
/** 床の高さ、池に立つ足の高さ */
export const FLOOR = 322;
export const POND = 500;
export const ROUNDS = 6;
/** 歩く(札を見て、言い合う) / 腰が抜けて足が止まる / 宙で止まる / 落ちる / 結果 */
export const WALK = 0;
export const STOP = 1;
export const HANG = 2;
export const FALL = 3;
export const SHOW = 4;
export const STOP_T = 18;
export const HANG_T = 34;
export const FALL_T = 24;
export const SHOW_T = 88;
/** 落ちた人が、池から床へ跳んで戻る長さ */
export const BACK = 26;
/** ふきだしの長さ。同時に出るのは2つまで(肝心な所を隠さない) */
export const SAY_T = 105;
/** 結果の中で、点が入る時 */
export const PT_AT = 8;
/** 跳んでいる間だけ、少し速い。ぎりぎりで、となりの床へ逃げられる */
const AIR: Feel = { ...FEEL, run: 4.7, jump: 8.6 };

export interface Say {
  /** 残りのフレーム。0=言っていない */
  k: number;
  f: number;
  /** 1=「平気!」 0=「だめ!」 */
  ok: number;
}
export interface S {
  rng: number;
  k: number;
  who: number[];
  round: number;
  ph: number;
  pk: number;
  len: number;
  /** 床ごと: 印の番号、落ちるか、小判が乗っているか */
  mark: number[];
  bad: number[];
  coin: number[];
  /** 前の回に抜けた床(池から上がってくる) */
  was: number[];
  /** 席ごと: 知っている床(床の番号) */
  know: number[][];
  b: Body[];
  back: number[];
  say: Say[];
  /** 足が止まった時に決まる物。at=床 sx=並ぶ所 fell=落ちたか trick=だました人数 gain=この回の点 */
  at: number[];
  sx: number[];
  fell: number[];
  trick: number[];
  gain: number[];
  pts: number[];
  /** 通しの数(結果の一言に使う) */
  falls: number[];
  tricks: number[];
  own: number[];
  coins: number[];
  /** ぎりぎりまで自分の床に立ち、逃げて、人を落とした数。foot=自分の床を離れた時の残り */
  act: number[];
  foot: number[];
  end: number;
}
export const cx = (f: number): number => 45 + f * PITCH;
/** どの床の上か。すき間なら近い方 */
export const floorOf = (x: number): number => clamp(Math.floor(x / PITCH), 0, N - 1);
export const isLast = (s: S): boolean => s.round === ROUNDS - 1;
/** 足が止まるまでの残り */
export const left = (s: S): number => (s.ph === WALK ? s.len - s.pk : 0);
export const badCount = (s: S): number => s.bad.reduce((a, b) => a + b, 0);

export function init(a: StallArg): S {
  const z = (): number[] => [0, 0, 0, 0];
  const s: S = {
    rng: a.seed, k: 0, who: a.who, round: 0, ph: WALK, pk: 0, len: 0, mark: [0, 1, 2, 3, 4, 5], bad: [0, 0, 0, 0, 0, 0], coin: [0, 0, 0, 0, 0, 0], was: [0, 0, 0, 0, 0, 0], know: [[], [], [], []],
    b: [0, 1, 2, 3].map(() => newBody(270, FLOOR)), back: z(), say: [0, 1, 2, 3].map(() => ({ k: 0, f: 0, ok: 0 })), at: z(), sx: z(), fell: z(), trick: z(), gain: z(), pts: z(),
    falls: z(), tricks: z(), own: z(), coins: z(), act: z(), foot: [999, 999, 999, 999], end: 0,
  };
  // 始めは、1枚の床に1人ずつ
  const at = shuffle(s, [0, 1, 2, 3, 4, 5]);
  a.who.forEach((i, n) => {
    s.b[i].x = cx(at[n]);
    s.b[i].face = s.b[i].x < 270 ? 1 : -1;
  });
  deal(s);
  return s;
}
function shuffle(s: S, q: number[]): number[] {
  for (let i = q.length - 1; i > 0; i--) {
    const j = rndInt(s, i + 1);
    const t = q[i];
    q[i] = q[j];
    q[j] = t;
  }
  return q;
}
/** 新しい回。床の並び、落ちる床、だれが何を知っているか、小判を決める */
function deal(s: S): void {
  s.ph = WALK;
  s.pk = 0;
  s.len = s.round === 0 ? 390 : isLast(s) ? 360 : 320;
  const was = [...s.mark];
  do shuffle(s, s.mark);
  while (s.mark.filter((m, f) => m === was[f]).length > 1);
  s.was = s.bad;
  s.bad = [0, 0, 0, 0, 0, 0];
  s.know = [[], [], [], []];
  const m = isLast(s) ? N - 1 : 3 + rndInt(s, 2);
  const base = s.who.length === 2 ? 2 : 1;
  let n = 0;
  const take = (i: number, f: number): void => {
    if (!s.bad[f]) n++;
    s.bad[f] = 1;
    s.know[i].push(f);
  };
  const order = shuffle(s, [...s.who]);
  const any = (ok: (f: number) => boolean): number => {
    const q = [0, 1, 2, 3, 4, 5].filter(ok);
    return q[rndInt(s, q.length)];
  };
  // 半分近くは、いま自分が立っている床が秘密になる(じっとしていると危ない。動けば、感づかれる)
  for (const i of order) {
    const f = floorOf(s.b[i].x);
    if (rnd(s) < 0.45 && !s.bad[f] && n < m) take(i, f);
  }
  for (const i of order) while (s.know[i].length < base) take(i, any((f) => (n < m ? !s.bad[f] : s.bad[f] === 1 && !s.know[i].includes(f))));
  // 余った秘密は、点の低い人へ
  while (n < m) {
    let to = order[0];
    for (const i of order) if (s.know[i].length < s.know[to].length || (s.know[i].length === s.know[to].length && s.pts[i] < s.pts[to])) to = i;
    take(to, any((f) => !s.bad[f]));
  }
  // 小判は、落ちる床に置かれやすい
  s.coin = [0, 0, 0, 0, 0, 0];
  for (let c = isLast(s) ? 2 : 2 + rndInt(s, 2); c > 0; c--) {
    let sum = 0;
    for (let f = 0; f < N; f++) if (!s.coin[f]) sum += s.bad[f] ? 1.7 : 1;
    let r = rnd(s) * sum;
    for (let f = 0; f < N; f++) {
      if (s.coin[f]) continue;
      r -= s.bad[f] ? 1.7 : 1;
      if (r <= 0) {
        s.coin[f] = 1;
        break;
      }
    }
  }
  for (const i of s.who) {
    s.back[i] = s.fell[i];
    s.fell[i] = s.trick[i] = s.gain[i] = 0;
    s.say[i].k = 0;
    s.foot[i] = 999;
  }
}
/** 足が止まった。だれがどの床にいるかと、点を決める */
function decide(s: S): void {
  const mul = isLast(s) ? 2 : 1;
  for (const i of s.who) {
    const b = s.b[i];
    s.at[i] = floorOf(b.x);
    s.fell[i] = s.bad[s.at[i]];
    b.vx = b.buf = 0;
    s.say[i].k = 0;
  }
  for (const i of s.who) {
    const f = s.at[i];
    // 同じ床の人は、顔が見えるように、いまの並びのまま間をあける
    const mates = s.who.filter((j) => s.at[j] === f).sort((p, q) => s.b[p].x - s.b[q].x || p - q);
    const gap = [0, 0, 40, 30, 25][mates.length];
    const half = ((mates.length - 1) / 2) * gap;
    s.sx[i] = clamp(cx(f), 30 + half, 510 - half) - half + mates.indexOf(i) * gap;
    if (!s.fell[i]) {
      s.gain[i] += 2 * mul;
      if (s.coin[f]) {
        s.gain[i] += 2 * mul;
        s.coins[i]++;
      }
    } else {
      s.falls[i]++;
      if (s.know[i].includes(f)) s.own[i]++;
    }
    for (const g of s.know[i]) if (g !== f) for (const j of s.who) if (j !== i && s.at[j] === g) s.trick[i]++;
    s.gain[i] += s.trick[i] * mul;
    s.tricks[i] += s.trick[i];
    if (s.trick[i] && s.foot[i] < 75) s.act[i]++;
  }
}
export function step(s: S, pads: Pads, fx: Fx): void {
  s.k++;
  s.pk++;
  if (s.ph === WALK) {
    if (s.pk === 1) fx('ana_deal', 270, 200, s.round);
    if (s.pk === 14) for (const i of s.who) fx('ana_secret', 270, 200, i);
    for (const i of s.who) {
      const b = s.b[i];
      const p = pads[i];
      if (s.say[i].k > 0) s.say[i].k--;
      if (s.back[i] && s.pk <= BACK) {
        // 落ちた人は、池からぴょんと戻る
        const u = s.pk / BACK;
        b.y = lerp(POND, FLOOR, u) - 4 * u * (1 - u) * 80;
        b.vy = u < 0.6 ? -6 : 4;
        b.vx = 0;
        b.on = u >= 1 ? 1 : 0;
        if (s.pk === 1) fx('ana_back', b.x, POND, i);
        if (u >= 1) b.vy = 0;
        continue;
      }
      if (drive(b, p, b.on ? FEEL : AIR)) {
        b.vy = -AIR.jump + FEEL.up;
        fx('ana_hop', b.x, b.y, i);
      }
      if (move(b, FLOOR)) fx('ana_land', b.x, b.y, i);
      if (s.know[i].includes(floorOf(b.x))) s.foot[i] = left(s);
      // 人のひとこと。いま立っている床のことを、ふきだしで言う(本当でも、うそでもよい)
      if ((p.pick === SAY_NG || p.pick === SAY_OK) && canSay(s, i)) {
        const ok = p.pick === SAY_OK ? 1 : 0;
        s.say[i] = { k: SAY_T, f: floorOf(b.x), ok };
        fx('ana_say', b.x, b.y - 90, i, ok);
      }
      // 機械のひとこと
      if (p.pick !== null && p.pick >= 12 && p.pick < 24 && s.say[i].k === 0 && s.pk > 30 && left(s) > 60 && s.who.filter((j) => s.say[j].k > 0).length < 2) {
        const n = p.pick - 12;
        s.say[i] = { k: SAY_T, f: n % 6, ok: n >= 6 ? 1 : 0 };
        fx('ana_say', b.x, b.y - 90, i, n >= 6 ? 1 : 0);
      }
    }
    const r = left(s);
    if (r === 180 || r === 120 || r === 60) fx('ana_count', 270, 120, r / 60);
    if (r === 0) {
      s.ph = STOP;
      s.pk = 0;
      decide(s);
      fx('ana_stop', 270, 200);
    }
    return;
  }
  if (s.ph === STOP) {
    for (const i of s.who) {
      const b = s.b[i];
      b.x = approach(b.x, s.sx[i], Math.max(1.5, Math.abs(b.x - s.sx[i]) / 5));
      b.y = approach(b.y, FLOOR, 14);
      b.vy = b.vx = 0;
      if (b.y >= FLOOR) b.on = 1;
    }
    if (s.pk < STOP_T) return;
    s.ph = HANG;
    s.pk = 0;
    for (const i of s.who) (s.b[i].x = s.sx[i]), (s.b[i].y = FLOOR);
    for (let f = 0; f < N; f++) if (s.bad[f]) fx('ana_drop', cx(f), FLOOR, f, s.mark[f]);
    for (const i of s.who) if (s.fell[i]) fx('ana_ee', s.b[i].x, FLOOR - 92, i);
    return;
  }
  if (s.ph === HANG) {
    if (s.pk === 14) for (const i of s.who) if (s.trick[i]) fx('ana_fan', s.b[i].x, FLOOR - 90, i, s.trick[i]);
    if (s.pk === 15) for (let f = 0; f < N; f++) if (s.bad[f]) fx('ana_chapu', cx(f), POND - 22, f);
    if (s.pk < HANG_T) return;
    s.ph = FALL;
    s.pk = 0;
    for (const i of s.who) if (s.fell[i]) fx('ana_hyu', s.b[i].x, FLOOR, i);
    return;
  }
  if (s.ph === FALL) {
    if (s.pk < FALL_T) return;
    s.ph = SHOW;
    s.pk = 0;
    for (const i of s.who)
      if (s.fell[i]) {
        s.b[i].y = POND;
        fx('ana_bocha', s.b[i].x, POND, i);
      }
    return;
  }
  if (s.pk === PT_AT)
    for (const i of s.who) {
      s.pts[i] += s.gain[i];
      if (s.gain[i]) fx('ana_pt', s.b[i].x, FLOOR - 100, i, s.gain[i]);
    }
  if (isLast(s)) s.end++;
  else if (s.pk >= SHOW_T) {
    s.round++;
    deal(s);
  }
}
/** 人のひとことのボタンの番号と、押せる間 */
export const SAY_NG = 10;
export const SAY_OK = 11;
export const canSay = (s: S, i: number): boolean => s.ph === WALK && s.pk > 30 && left(s) > 40 && s.say[i].k < SAY_T - 24;
export function result(s: S): Outcome | null {
  if (s.end < SHOW_T + 40) return null;
  return { rank: rankBy(s.who, s.pts), score: [0, 1, 2, 3].map((i) => (s.who.includes(i) ? s.pts[i] : 0)) };
}
