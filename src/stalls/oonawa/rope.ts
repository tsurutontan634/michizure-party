// 大なわの寸法・盤面の形・縄の動き。盤面(oonawa.ts)と絵(art.ts)の両方から使う。決定論
import type { Body, Feel } from '../phys.ts';

export const MID = 270;
export const FLOOR = 482;
/** 跳ぶ人が動ける幅(真ん中から) */
export const REACH = 150;
/** 回し手の台の上と、左右の立ち位置 */
export const BOXY = 418;
export const POST = [36, 504];
/** 縄の持ち手。真ん中からの距離と高さ */
export const SPAN = 206;
export const HANDY = FLOOR - 136;

/** 1周の長さ(フレーム)。始めと、いちばん速いとき */
export const T0 = 90;
export const T1 = 51;
export const T2 = 45;
export const TAME = 1;
export const HAYA = 2;
/** 仕掛けの前ぶれを出す長さ */
export const TELL = 36;
/** 縄が足もとを通っているとみなす幅(1周=1)と、引っかかりになる重なり */
export const WIN = 0.05;
export const HIT = 3;
/** 着地の後、次に跳べるまで */
export const LAG = 7;
/** 回し始めの縄の位置(足もとを過ぎて、すぐ後ろ) */
export const START = 0.1;

export const SPIN = 0; // 回っている
export const TANGLE = 1; // 引っかかって、蛇がからまっている
export const END = 2; // 1本の決着
export const SET = 3; // 次の1本の並び直し
/** からまってから、回し手の台へ跳ぶまで */
export const HOP = 72;
/** 巻かれた人を、蛇が持ち上げる高さ */
export const LIFT = 112;
/** 決着してから、点が入るまで */
export const SCORE_AT = 44;

/** 滞空は約30フレーム、高さは約56 */
export const FEEL_NAWA: Feel = { run: 2.5, acc: 0.5, air: 0.3, jump: 7.2, up: 0.46, dn: 0.52, max: 12 };

export interface S {
  rng: number;
  k: number;
  who: number[];
  round: number;
  last: number; // 最後の1本か
  lim: number; // この1本の長さの上限
  mode: number;
  mk: number; // その場面になってからのフレーム
  rk: number; // この1本が始まってから
  b: Body[];
  st: number[]; // 0=跳んでいる 1=引っかかった 2=回し手(または、いない)
  low: number[]; // 縄と重なり続けたフレーム
  lag: number[];
  fell: number[]; // 引っかかった周。0=まだ
  from: number[];
  fromY: number[];
  side: number[]; // 左右の回し手の席。-1=河童
  cd: number[]; // 仕掛けがまた使えるまでの周
  call: number[]; // かけ声の残り
  ph: number; // 縄の位置。0=足もと 0.25=奥 0.5=頭の上 0.75=手前
  T: number;
  lap: number;
  rlap: number;
  kind: number; // いまの周の仕掛け
  by: number; // しかけた人(4,5=河童)
  q: number[]; // 次と、その次の周
  qb: number[];
  tk: number; // いま足もとを通った周の仕掛け
  tb: number;
  win: number;
  wait: number;
  kcd: number;
  got: number[];
  order: number[];
  pts: number[];
  gain: number[];
  drops: number[];
  duped: number[];
  first: number[];
  tops: number[];
}

/** 縄のたるみ。真ん中で1、持ち手で0 */
export function sag(x: number): number {
  const u = Math.min(1, Math.abs(x - MID) / SPAN);
  return Math.sqrt(1 - u * u * u);
}
/** 足もとを通るときの縄の高さ(y)。端ほど高い */
export const footY = (x: number): number => FLOOR - 6 - (FLOOR - 6 - HANDY) * (1 - sag(x));

export const lapLen = (T: number, kind: number): number => (kind === TAME ? T + 26 : kind === HAYA ? Math.max(40, T * 0.66) : T);
/** 縄が次に足もとへ来るまでのフレーム */
export function rem(s: S): number {
  if (s.kind === HAYA) return (1 - s.ph) * lapLen(s.T, HAYA);
  const slow = s.mk < 18 ? (6.2 * (18 - s.mk) * (18 - s.mk)) / 324 : 0; // 動き出しのゆっくりのぶん
  return slow + (1 - s.ph) * s.T + (s.kind === TAME ? 26 * Math.max(0, Math.min(1, (0.58 - s.ph) / 0.16)) : 0);
}
export const live = (s: S): number => {
  let n = 0;
  for (const i of s.who) if (s.st[i] === 0) n++;
  return n;
};
/** 持ち上げられた人の横の位置。2人以上なら、重ならないように離す */
export function liftX(s: S, i: number): number {
  const g = s.got.length;
  let n = 0;
  let sum = 0;
  for (const j of s.got) {
    sum += s.b[j].x;
    if (s.b[j].x < s.b[i].x || (s.b[j].x === s.b[i].x && j < i)) n++;
  }
  const half = ((g - 1) / 2) * 92;
  return Math.max(150 + half, Math.min(390 - half, sum / g)) + (n - (g - 1) / 2) * 92;
}
/** からまった蛇が、頭を出す側。広いほう */
export function knotSide(s: S): number {
  let sum = 0;
  for (const j of s.got) sum += s.b[j].x;
  return sum > MID * s.got.length ? -1 : 1;
}
