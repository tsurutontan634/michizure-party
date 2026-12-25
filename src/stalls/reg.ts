// 屋台の登録簿。1つの屋台 = 1つの Stall。書き方は docs/STALL.md
import type { Fx, Pads, View } from '../core/types.ts';

/** 下の操作の場所に何を出すか。move=左右+ジャンプ xy=上下左右+ジャンプ jump=ジャンプだけ(どこを押してもよい) two=2つのボタン touch=盤面を指で直接 */
export type Ctl = 'move' | 'xy' | 'jump' | 'two' | 'touch';

export interface StallArg {
  /** 出る人の席。2〜4人。小さい順 */
  who: number[];
  seed: number;
  /** 最後の屋台か(点が2倍。中身は変えなくてよい) */
  last?: boolean;
  /** 遊び方の見本か。長い流れの屋台は、早回しにしてよい */
  demo?: boolean;
}
export interface Outcome {
  /** 席ごとの順位。0=1位。同着は同じ番号。出ていない席は -1 */
  rank: number[];
  /** 席ごとの、結果に出す数(点・秒・回など)。出ていない席は 0 */
  score: number[];
}
export interface Award {
  who: number;
  name: string;
  why: string;
}
/** S は素のデータだけ(関数・クラス・undefined・NaN は不可) */
export interface Stall<S = any> {
  id: string;
  /** 一覧に出す名前。8文字まで */
  name: string;
  /** 遊び方の1行。20文字くらいまで。これと動く見本だけで分かること */
  how: string;
  ctl: Ctl;
  /** ボタンの字。省くと A=「ジャンプ」。two なら B(左)と A(右) */
  btn?: { A?: string; B?: string };
  /** 役(鬼と走る人など)でボタンの字が替わる屋台は、こちらで返す。btn より優先 */
  btnOf?(s: S, me: number): { A?: string; B?: string };
  /** 結果の数の単位。省くと「点」。fmt があればそちら */
  unit?: string;
  fmt?(n: number): string;
  /** 曲。省くと mini_fast。null なら無し */
  music?: string | null;
  /** 遊び方の見本。本物の盤面を機械4人で動かして見せる。seed と、見せ始めるフレーム(おもしろい所から見せる)、見せる長さ */
  demo?: { seed?: number; from?: number; len?: number };
  init(arg: StallArg): S;
  /** 1フレーム(60分の1秒)進める。決定論。pads は席の番号で引く */
  step(s: S, pads: Pads, fx: Fx): void;
  /** 終わったら順位。まだなら null。必ず終わること(時間切れを必ず入れる)。決着の場面を1〜2秒見せてから返す */
  result(s: S): Outcome | null;
  /**
   * 機械の相手。押すボタンの整数を返す。盤面の計算の中で動くので、決定論で書く。
   *  m … この人が覚えておくこと(素のデータ。最初は {}) r … 0〜1の乱数 lv … 腕前 0=下手 1=ふつう 2=上手
   * 見えている物だけで決め、反応の遅れ(14フレームほど)と迷いを入れる
   */
  bot(s: S, seat: number, m: any, r: () => number, lv: number): number;
  /** 盤面(540x600)を描く。s と prev を書き換えない。v.a で prev→s をつなぐ */
  draw(v: View, s: S, prev: S): void;
  /** fx で知らせた出来事を、音・言葉・粒に変える */
  onFx?(v: View, name: string, x: number, y: number, a: number, b: number): void;
  /** 下のボタンを「ここを押せ」と光らせたいとき。me の人に光らせるビット(BTN.A | BTN.B など)を返す。描くだけで、入力には影響しない */
  hot?(s: S, me: number): number;
  /** 盤面に置く小さなボタン。離すと番号が pad.pick に入る(10〜30 を使う)。絵は、屋台が draw で描く */
  taps?(s: S, me: number): { key: string; x: number; y: number; w: number; h: number; pick: number }[];
  /** 結果の一言。1人1つまで。茶化す */
  awards?(s: S, o: Outcome): Award[];
  /** 一覧の札の絵。(0,0) を中心に、半径 r の丸に収める */
  icon(c: CanvasRenderingContext2D, r: number, t: number): void;
}
export const STALLS: Stall[] = [];
export function registerStall<S>(d: Stall<S>): void {
  STALLS.push(d as Stall);
}
export const stallOf = (id: string): Stall | undefined => STALLS.find((d) => d.id === id);
export const fmtScore = (d: Stall | undefined, n: number): string => d?.fmt?.(n) ?? `${n}${d?.unit ?? '点'}`;

/** 点の高い順(low なら低い順)に順位を付ける。同点は同じ順位 */
export function rankBy(who: readonly number[], score: readonly number[], low = false): number[] {
  const out = [-1, -1, -1, -1];
  for (const i of who) {
    let n = 0;
    for (const j of who) if (low ? score[j] < score[i] : score[j] > score[i]) n++;
    out[i] = n;
  }
  return out;
}
