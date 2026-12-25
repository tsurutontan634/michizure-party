// かたむき盆の盤面の形と、計算と絵の両方で使う数
import type { Body } from '../phys.ts';

export const deg = (n: number): number => (n * 3.141592653589793) / 180;
// お盆を支える点。お盆の上の面の、真ん中
export const PX = 270;
export const PY = 384;
export const MAX_TILT = deg(22);
// 1本の長さと、お盆が縮み始める時
export const ROUND = 60 * 16;
export const SHRINK = 60 * 10;
// 落ちたと決まってから: ここまで宙でじたばた / ここで水がめに刺さる / ここで鳥になる
export const DIVE_AT = 13;
export const SPLASH_AT = 26;
export const BIRD_AT = 78;

export interface Mochi {
  x: number;
  y: number;
  d: number; // お盆に乗った後の、真ん中からの位置
  vy: number;
  by: number; // 落とした席。4=機械の鳥
  on: number;
  t: number;
  hit: number; // もう当たった席(ビット)
}
export interface S {
  rng: number;
  k: number;
  who: number[];
  rd: number; // 何本目(0〜2)
  ph: number; // 0=本番 1=決着 2=次の構え
  t: number; // その段になってからのフレーム
  h0: number;
  half: number; // お盆の半分の幅
  th: number; // かたむき(右が下がると正)
  om: number;
  b: Body[];
  sl: number[]; // すべる速さ
  out: number[]; // 落ちたと決まったフレーム。-1=乗っている
  ox: number[];
  oy: number[];
  sd: number[]; // 落ちた側
  slot: number[]; // 水がめの中の場所
  kb: number[]; // 大福で落とした人
  hb: number[];
  ha: number[];
  bx: number[]; // 鳥の位置。4番は機械の鳥
  bv: number[];
  cd: number[]; // 次の大福まで
  bp: number;
  order: number[];
  m: Mochi[];
  sc: number[];
  pay: number[];
  mass: number; // まとめて落ちたフレーム
  last: number;
  groan: number;
  first: number[];
  kill: number[];
  thud: number[];
  stay: number[];
  end: number;
}
export const JAR = [100, 440] as const;
export const slotX = (s: S, i: number): number => JAR[s.sd[i] < 0 ? 0 : 1] + [-20, 22, -58, 60][s.slot[i] & 3];
// 鳥の飛ぶ高さ。落ちた順に段を変えて、重ならないようにする
export function birdY(s: S, i: number): number {
  if (i === 4) return 134;
  let n = 0;
  for (const j of s.who) if (s.out[j] >= 0 && (s.out[j] < s.out[i] || (s.out[j] === s.out[i] && j < i))) n++;
  return 122 + (n % 2) * 64;
}
