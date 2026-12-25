// 福笑い: 盤面の決まり。絵と音は知らない(art.ts / draw.ts)
import { PI, TAU, angDiff, clamp, dcos, dsin, len } from '../../core/dmath.ts';
import { rnd, rndInt, rndRange } from '../../core/state.ts';
import type { Fx, Pads } from '../../core/types.ts';
import { rankBy } from '../reg.ts';
import type { Award, Outcome, StallArg } from '../reg.ts';

// ---- 場所 ----
/** 顔の中心。部品の場所は、ここからのずれで持つ */
export const CX = 270;
export const CY = 338;
/** 和紙(部品を貼れる所) */
export const SHEET = { x: 36, y: 84, w: 468, h: 432 };
/** 次の部品が出てくるお盆 */
export const TRAY = { x: 270, y: 540 };
/** 指の上に、どれだけ浮かせるか */
export const ABOVE = 56;
/** これより下ではなしたら、お盆へ戻る(うっかり防止) */
export const BACK_Y = 488;
/** 4枚の顔を並べる枠。席の番号 = 場所 */
export const CELL_W = 258;
export const CELL_H = 262;
export const cellX = (i: number): number => 8 + (i % 2) * 266;
export const cellY = (i: number): number => 58 + (i > 1 ? 1 : 0) * 268;

// ---- 時間(フレーム) ----
/** お手本: 布が上がる / 見ている / 部品が飛び散る */
export const OPEN = 24;
export const LOOK = OPEN + 186;
export const SCAT = LOOK + 46;
/** 部品1つに使える時間 */
export const EACH = 220;
/** 1回転にかかる時間 */
const TURN = 108;
/** 目かくしが下りるのは、この個数を置いた後 */
export const BLIND = 3;
/** はなしたと認める、つかんだ長さ。これより短い「ちょん」は、貼らない */
const GRIP = 8;
/** くしゃみの前ぶれと、回される長さ */
export const TICKLE = 32;
export const GUST = 44;
/** 種明かしで、部品がはまる時刻(両まゆ・右目・左目・鼻・口) */
export const BEAT: readonly number[] = [62, 112, 162, 212, 282];
/** 部品の番号 → 何番目の「ぽん」で出るか */
export const BEAT_OF: readonly number[] = [0, 0, 1, 2, 3, 4];
/** 顔が動きだす時刻と、投票へ移る時刻 */
export const ALIVE = 320;
export const SHOWN = 384;
/** 投票: 早くてもここまで / 遅くてもここまで */
const VOTE_MIN = 260;
export const VOTE = 420;
/** 結果: 似ている度 → 点 → 座布団 → いちばん笑った顔 → おわり */
export const R_SIM = 20;
export const R_PT = 78;
export const R_ZAB = 122;
export const ZAB_GAP = 20;
export const ZAB_FLY = 22;
export const R_BEST = R_ZAB + ZAB_GAP * 3 + ZAB_FLY + 26;
const R_END = R_BEST + 130;

/** 0=右まゆ 1=左まゆ 2=右目 3=左目 4=鼻 5=口(右と左は、画面で見て) */
export const KINDS = 6;
/** お手本の場所。[まゆx, まゆy, 目x, 目y, 鼻y, 口y] */
export const HOME: readonly (readonly number[])[] = [
  [58, -76, 56, -18, 32, 88],
  [64, -74, 62, -12, 40, 94],
  [62, -72, 62, -16, 34, 96],
  [62, -76, 68, -10, 40, 92],
];
export function homeOf(star: number, kind: number): { x: number; y: number } {
  const h = HOME[star];
  if (kind === 4) return { x: 0, y: h[4] };
  if (kind === 5) return { x: 0, y: h[5] };
  const sd = kind % 2 ? -1 : 1;
  return kind < 2 ? { x: h[0] * sd, y: h[1] } : { x: h[2] * sd, y: h[3] };
}

/** 貼った部品。x,y は顔の中心から。ok=0 は、まだ貼っていない 1=貼った 2=さわらずに時間切れ */
export interface Put {
  x: number;
  y: number;
  a: number;
  ok: number;
}
/** 1人ぶんの、置いている途中の様子 */
export interface Hand {
  /** 何個置いたか */
  n: number;
  /** いまの部品が出てからのフレーム(置き終えた後は、終わってからのフレーム) */
  t: number;
  x: number;
  y: number;
  a: number;
  /** つかんでいるフレーム数。0=はなしている */
  hold: number;
  /** この部品に一度でもさわったか */
  got: number;
  /** くしゃみで回されている残りと、だれのくしゃみか */
  gust: number;
  by: number;
  /** くしゃみ: -1=まだ 0〜=押してからのフレーム */
  sn: number;
}
export interface S {
  rng: number;
  k: number;
  who: number[];
  /** だれの顔か */
  star: number;
  /** 部品が出てくる順、はじめの角度、回る向き。全員同じ */
  ord: number[];
  a0: number[];
  dir: number[];
  /** 0=お手本 1=置く 2=種明かし 3=投票 4=結果 */
  ph: number;
  t: number;
  h: Hand[];
  put: Put[][];
  /** 票の行き先。-1=まだ */
  vote: number[];
  /** 全員が入れ終えてからのフレーム */
  all: number;
  sim: number[];
  pt: number[];
  /** もらった座布団 */
  zab: number[];
  /** いちばん笑った顔 */
  best: number;
}
const SEATS = [0, 1, 2, 3];

function deal(s: S, i: number): void {
  const h = s.h[i];
  h.t = h.hold = h.got = h.gust = 0;
  h.x = TRAY.x;
  h.y = TRAY.y;
  h.a = h.n < KINDS ? s.a0[h.n] : 0;
}
export function init(a: StallArg): S {
  const s: S = {
    rng: a.seed, k: 0, who: a.who, star: 0, ord: [0, 1, 2, 3, 4, 5], a0: [], dir: [], ph: 0, t: 0,
    h: SEATS.map(() => ({ n: 0, t: 0, x: 0, y: 0, a: 0, hold: 0, got: 0, gust: 0, by: 0, sn: -1 })),
    put: SEATS.map(() => [0, 1, 2, 3, 4, 5].map(() => ({ x: 0, y: 0, a: 0, ok: 0 }))),
    vote: [-1, -1, -1, -1], all: 0, sim: [0, 0, 0, 0], pt: [0, 0, 0, 0], zab: [0, 0, 0, 0], best: 0,
  };
  s.star = a.who[rndInt(s, a.who.length)];
  for (let n = 5; n > 0; n--) {
    const j = rndInt(s, n + 1);
    const q = s.ord[n];
    s.ord[n] = s.ord[j];
    s.ord[j] = q;
  }
  for (let n = 0; n < KINDS; n++) {
    const d = rnd(s) < 0.5 ? -1 : 1;
    s.dir.push(d);
    // 正しい向きを通るのは、出てから 1.1〜1.7 秒後と、その1回転あと
    s.a0.push((-d * rndRange(s, 68, 100) * TAU) / TURN);
  }
  for (const i of SEATS) deal(s, i);
  return s;
}

/** 部品1つの、お手本からのずれ */
export function off(s: S, i: number, kind: number): { d: number; a: number } {
  const q = s.put[i][kind];
  const o = homeOf(s.star, kind);
  return { d: len(q.x - o.x, q.y - o.y), a: Math.abs(angDiff(0, q.a)) };
}
/** 似ている度 0〜100 */
function likeness(s: S, i: number): number {
  let sum = 0;
  for (let k = 0; k < KINDS; k++) {
    if (s.put[i][k].ok !== 1) continue;
    const o = off(s, i, k);
    sum += 68 * (1 - clamp((o.d - 5) / 100, 0, 1)) + 32 * (1 - clamp((o.a - 0.08) / 1.6, 0, 1));
  }
  return Math.round(sum / KINDS);
}
/** 機械から見た、笑える度。いちばん変な部品1つが、ものを言う。さわらずに落ちた部品は、笑えない */
export function funny(s: S, i: number): number {
  let top = 0;
  let sum = 0;
  let n = 0;
  for (let k = 0; k < KINDS; k++) {
    if (s.put[i][k].ok !== 1) continue;
    const o = off(s, i, k);
    const v = Math.min(1.5, o.d / 95) + Math.min(1, o.a / 1.7);
    top = Math.max(top, v);
    sum += v;
    n++;
  }
  if (n < 4) return 0.02;
  // でたらめに貼った顔や、1か所に固めた顔は、もう顔に見えないので笑えない
  const face = clamp((likeness(s, i) - 14) / 34, 0.03, 1);
  return (Math.min(1.7, top) + (0.5 * sum) / KINDS) * face;
}
/** 機械の1票。r は 0〜1 の乱数 */
export function pickFace(s: S, i: number, r: () => number): number {
  let best = -1;
  let to = i === 0 ? 1 : 0;
  for (const j of SEATS) {
    const v = funny(s, j) * (0.45 + r());
    if (j !== i && v > best) (best = v), (to = j);
  }
  return to;
}

/** 出ていない席は「お客さん」。勘で貼った顔を1枚、出してくれる(人数が少なくても、4枚から選べる) */
function guests(s: S): void {
  for (const i of SEATS) {
    if (s.who.includes(i)) continue;
    const bad = rndInt(s, KINDS);
    for (let k = 0; k < KINDS; k++) {
      const o = homeOf(s.star, k);
      const w = rnd(s) * TAU;
      const d = k === bad ? rndRange(s, 80, 130) : rndRange(s, 14, 52);
      s.put[i][k] = { x: clamp(o.x + dcos(w) * d, -190, 190), y: clamp(o.y + dsin(w) * d, -200, 145), a: (rnd(s) - 0.5) * (k === bad ? 5 : 1.5), ok: 1 };
    }
  }
}
function stick(s: S, i: number, ok: number, fx: Fx): void {
  const h = s.h[i];
  const kind = s.ord[h.n];
  const x = clamp(h.x, SHEET.x + 34, SHEET.x + SHEET.w - 34);
  const y = clamp(h.y, SHEET.y + 26, SHEET.y + SHEET.h - 42);
  s.put[i][kind] = { x: x - CX, y: y - CY, a: h.a, ok };
  fx('fuku_put', x, y, i, ok);
  h.n++;
  if (h.n === BLIND) fx('fuku_blind', CX, CY, i);
  if (h.n === KINDS) fx('fuku_done', CX, CY, i);
  deal(s, i);
}
function placing(s: S, pads: Pads, fx: Fx): void {
  let done = 0;
  for (const i of s.who) {
    const h = s.h[i];
    const p = pads[i];
    h.t++;
    if (h.n >= KINDS) {
      done++;
      // 早く終わった人は、1回だけ くしゃみができる
      if (h.sn < 0 && h.t > 22 && p.tap && p.ty > 150 && s.who.some((j) => s.h[j].n < KINDS)) {
        h.sn = 0;
        fx('fuku_tickle', CX, CY, i);
      } else if (h.sn >= 0 && h.sn < 999) {
        h.sn++;
        if (h.sn === TICKLE) {
          let hit = 0;
          for (const j of s.who) {
            const q = s.h[j];
            if (q.n >= KINDS) continue;
            q.gust = GUST;
            q.by = i;
            hit++;
            fx('fuku_gust', q.x, q.y, j, i);
          }
          fx('fuku_sneeze', CX, CY, i, hit);
        }
      }
      continue;
    }
    h.a += (s.dir[h.n] * TAU * (h.gust > 0 ? 5.5 : 1)) / TURN;
    if (h.gust > 0) h.gust--;
    if (p.tap) {
      h.hold = h.got = 1;
      fx('fuku_grab', p.tx, p.ty, i);
    }
    if (h.hold) {
      h.x += (clamp(p.tx, 40, 500) - h.x) * 0.45;
      h.y += (clamp(p.ty - ABOVE, 96, 556) - h.y) * 0.45;
      if (p.touch) h.hold++;
      else {
        const long = h.hold > GRIP;
        h.hold = 0;
        if (long && h.y < BACK_Y) {
          stick(s, i, 1, fx);
          continue;
        }
      }
    } else if (h.y >= BACK_Y - 6) {
      h.x += (TRAY.x - h.x) * 0.2;
      h.y += (TRAY.y - h.y) * 0.2;
    }
    if (h.t >= EACH) stick(s, i, h.got ? 1 : 2, fx);
  }
  if (done === s.who.length && s.who.every((i) => s.h[i].t > 40 && (s.h[i].sn < 0 || s.h[i].sn > TICKLE + 30))) {
    guests(s);
    s.ph = 2;
    s.t = 0;
    fx('fuku_line', CX, CY);
  }
}
function voting(s: S, pads: Pads, fx: Fx): void {
  for (const i of s.who) {
    const p = pads[i];
    if (!p.tap || s.t < 8 || s.all > 24) continue;
    for (const j of SEATS) {
      if (p.tx < cellX(j) || p.tx > cellX(j) + CELL_W || p.ty < cellY(j) || p.ty > cellY(j) + CELL_H) continue;
      if (j === i) fx('fuku_self', p.tx, p.ty, i);
      else if (s.vote[i] !== j) {
        s.vote[i] = j;
        fx('fuku_vote', cellX(j) + CELL_W / 2, cellY(j) + 110, i, j);
      }
    }
  }
  if (s.who.every((i) => s.vote[i] >= 0)) s.all++;
  if (s.t < VOTE && !(s.all > 36 && s.t >= VOTE_MIN)) return;
  // しめきり
  for (const i of SEATS) {
    if (!s.who.includes(i)) s.vote[i] = pickFace(s, i, () => rnd(s));
    s.sim[i] = likeness(s, i);
  }
  for (const i of SEATS) if (s.vote[i] >= 0) s.zab[s.vote[i]]++;
  const rk = rankBy(s.who, s.sim);
  const n = s.who.length;
  const gain = n > 3 ? [3, 2, 1, 0] : n > 2 ? [3, 1, 0, 0] : [3, 0, 0, 0];
  for (const i of s.who) s.pt[i] = gain[rk[i]] + 2 * s.zab[i];
  for (const i of SEATS) if (s.zab[i] > s.zab[s.best] || (s.zab[i] === s.zab[s.best] && s.sim[i] < s.sim[s.best])) s.best = i;
  s.ph = 4;
  s.t = 0;
  fx('fuku_close', CX, 30);
}
/** 近さで入った点(座布団の点を除いた分) */
export const nearPt = (s: S, i: number): number => s.pt[i] - 2 * s.zab[i];
/** 座布団が飛ぶ順。[だれから, だれへ] */
export const throws = (s: S): number[][] => SEATS.filter((i) => s.vote[i] >= 0).map((i) => [i, s.vote[i]]);

export function step(s: S, pads: Pads, fx: Fx): void {
  s.k++;
  s.t++;
  if (s.ph === 0) {
    if (s.t === 2) fx('fuku_open', CX, CY);
    if (s.t === LOOK) fx('fuku_scatter', CX, CY);
    if (s.t >= SCAT) {
      s.ph = 1;
      s.t = 0;
      fx('fuku_start', CX, CY);
    }
  } else if (s.ph === 1) placing(s, pads, fx);
  else if (s.ph === 2) {
    const n = BEAT.indexOf(s.t);
    if (n >= 0) fx('fuku_pon', CX, CY, n);
    if (s.t === BEAT[4] - 44) fx('fuku_roll', CX, CY);
    if (s.t === ALIVE) fx('fuku_alive', CX, CY, s.star);
    if (s.t >= SHOWN) {
      s.ph = 3;
      s.t = 0;
      fx('fuku_ask', CX, CY);
    }
  } else if (s.ph === 3) voting(s, pads, fx);
  else {
    if (s.t === R_SIM) fx('fuku_sim', CX, CY);
    if (s.t === R_PT) fx('fuku_pt', CX, CY);
    const q = s.t - R_ZAB - ZAB_FLY;
    if (q >= 0 && q % ZAB_GAP === 0) {
      const v = throws(s)[q / ZAB_GAP];
      if (v) fx('fuku_zab', cellX(v[1]) + 60, cellY(v[1]) + 190, v[1], v[0]);
    }
    if (s.t === R_BEST) fx('fuku_best', CX, 300, s.best);
  }
}
export function result(s: S): Outcome | null {
  if (s.ph !== 4 || s.t < R_END) return null;
  return { rank: rankBy(s.who, s.pt), score: [...s.pt] };
}

export function awards(s: S): Award[] {
  const out: Award[] = [];
  const low = Math.min(...s.who.map((i) => s.sim[i]));
  const top = Math.max(...s.zab);
  for (const i of s.who) {
    const q = s.put[i];
    const n = q.filter((p) => p.ok === 2).length;
    const add = (name: string, why: string): void => void out.push({ who: i, name, why });
    if (n >= 3) add('よそ見の達人', `部品を${n}つ、さわりもしなかった`);
    else if (i === s.star && s.sim[i] === low) add('鏡を見よう', '自分の顔なのに、いちばん似ていない');
    else if (s.zab[i] >= 2 && s.zab[i] === top) add('座布団長者', `変な顔で、座布団を${s.zab[i]}枚`);
    else if (s.sim[i] >= 84) add('ほぼ本人', `似ている度${s.sim[i]}点。おもしろくはない`);
    else if (q[4].y < Math.min(q[2].y, q[3].y) - 20) add('鼻高々', '鼻を、目より上に貼った');
    else if (off(s, i, 5).a > 2) add('さかさ口', '口を、上下さかさまに貼った');
    else if (Math.max(q[2].y, q[3].y) > q[5].y) add('あごで見る人', '目を、口より下に貼った');
    else if (q[2].x < q[3].x) add('左右が迷子', '右目と左目を、入れかえて貼った');
  }
  return out;
}
