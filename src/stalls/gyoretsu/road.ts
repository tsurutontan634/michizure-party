// おさき行列の、盤面の形と寸法。計算(gyoretsu.ts)と絵(art.ts)の両方が使う
import { clamp } from '../../core/dmath.ts';
import type { Body } from '../phys.ts';

/** 道の高さと、列の先頭が見える所。先が見えるように、真ん中より左 */
export const FLOOR = 492;
export const HX = 254;
export const GAP = 66;
/** 先頭の体が門に着く間合い */
export const TOUCH = 32;
/** 門の間口(絵) */
export const GATEW = 118;
export const FENCE_H = 34;
/** 門にさわってから見せるまで。初めの JUDGE フレームまでは、前へ出れば間に合う */
export const HOLD = 18;
export const JUDGE = 8;
export const FLIPT = 16;
export const KNOCKT = 38;
export const BIRDT = 42;
/** 札が出るのは、門に着く何フレーム前か */
export const SHOW = 270;
/** 終わりの何フレームが小判2倍か */
export const DOUBLE = 600;

/** 前へ出たあと、息が整うまで(頭の上の輪)。整う前でも出られるが、あわてて小判を1枚落とす。連打すれば勝てる、を無くす。自分の門のときは落とさない */
export const BREATH = 100;
/** 前へ出たあと、これだけは出られない。自分の門のときは SELF */
export const WAIT = 40;
export const SELF = 22;
/** 門にぶつかった人が、ばらまく枚数 */
export const SPILL = 5;

export const RUN = 0;
export const FLIP = 1;
export const FALL = 2;
export const BIRD = 3;
export const KNOCK = 4;

export interface Gate { x: number; o: number }
export interface Obst { x: number; w: number; pit: number }
export interface Coin { x: number; h: number }
/** 落ちている小判。x0,y0 から飛んで、x に落ちる */
export interface Drop { x: number; x0: number; y0: number; t: number }
/** x は画面の位置。道の上の位置は cam + x */
export interface P extends Body {
  st: number;
  t: number;
  x0: number;
  y0: number;
  /** 前へ出られない残り、早押しの控え、柵に当たらない残り、柵に重なった長さ、目が回っている残り(絵) */
  cd: number;
  /** 息が整うまで */
  br: number;
  bb: number;
  safe: number;
  tc: number;
  dz: number;
}
export interface S {
  rng: number;
  k: number;
  /** 着くフレーム。初めから決まっている */
  T: number;
  who: number[];
  cam: number;
  v: number;
  /** 道の並び。作ったら変えない */
  $road: { gates: Gate[]; obs: Obst[]; coins: Coin[]; end: number };
  /** 次の門、門で止まっている長さ、来てほしい人が来たか、いま当たっている人 */
  g: number;
  hold: number;
  ok: number;
  hit: number;
  /** 札に出ている門と、出たフレーム */
  show: number;
  sk: number;
  /** 門ごと: 1=開いた -1=こわれた と、そのフレーム */
  res: number[];
  rt: number[];
  /** 列。先頭から */
  ord: number[];
  p: P[];
  ci: number;
  oi: number;
  got: number[];
  drop: Drop[];
  c: number[];
  /** 続けて得た枚数(頭の上に出す)と、最後に得たフレーム */
  cn: number[];
  cf: number[];
  nSaki: number[];
  nGon: number[];
  nFall: number[];
  nOpen: number[];
  nMiss: number[];
  end: number;
}
export const slotX = (n: number): number => HX - GAP * n;
/** 道のり x での速さ */
export const speedAt = (x: number): number => 3.3 + 1.15 * clamp((x - 2200) / 6400, 0, 1);
export const coinHere = (p: Body, wx: number, x: number, y: number): boolean => Math.abs(wx - x) < 25 && y < p.y + 12 && y > p.y - 84;
/** i が n 枚もらう。頭の上に、続けて得た数を出す */
export function gain(s: S, i: number, n: number): void {
  s.c[i] += n;
  s.cn[i] = s.k - s.cf[i] < 26 ? s.cn[i] + n : n;
  s.cf[i] = s.k;
}
