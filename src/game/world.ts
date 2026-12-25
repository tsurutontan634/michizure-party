// ゲーム全体の盤面。全員の端末で同じものを計算し続ける。素のデータだけ
import type { Look } from '../core/types.ts';
import type { Award, Outcome } from '../stalls/reg.ts';
import type { Body } from '../stalls/phys.ts';

export interface SeatInfo {
  /** 0=空き 1=人 2=機械 */
  on: 0 | 1 | 2;
  name: string;
  look: Look;
  /** 人だが、いま席をはずしている(機械が代わりに遊ぶ)。1=すぐ戻るかも 2=出て行った(待合室へ戻ったら席を空ける) */
  away: 0 | 1 | 2;
  /** 機械の腕前 */
  lv: 0 | 1 | 2;
}
/** 大会の進み具合 */
export interface Cup {
  /** 全部で何軒か / いま何軒目か(0から) */
  n: number;
  no: number;
  done: string[];
  pt: number[];
  /** 最後の屋台の「道連れ」。だれに乗ったか。-1=なし */
  tie: number[];
  hist: { id: string; rank: number[]; gain: number[] }[];
}
export type Req =
  | { t: 'lobby' }
  | { t: 'list' }
  /** cup=新しい大会の1軒目 */
  | { t: 'how'; id: string; cup?: true }
  | { t: 'play'; id: string }
  | { t: 'choose' }
  | { t: 'tie'; id: string }
  | { t: 'final' };

export interface LobbyScene { t: 'lobby'; k: number; b: Body[]; ball: { x: number; y: number; vx: number; vy: number } }
export interface ListScene { t: 'list'; k: number }
export interface HowScene { t: 'how'; id: string; k: number; ready: number[] }
export interface PlayScene { t: 'play'; id: string; k: number; ph: 'count' | 'play' | 'end'; who: number[]; m: any; res: Outcome | null; mem: any[] }
export interface ResultScene {
  t: 'result'; id: string; k: number; who: number[]; rank: number[]; score: number[];
  /** この屋台で入った点と、道連れで入った点 */
  gain: number[]; tie: number[];
  /** 最後の屋台: だれがだれの道連れだったか(-1=なし)。それ以外の屋台では null */
  sel: number[] | null;
  awards: Award[]; ready: number[];
}
export interface ChooseScene { t: 'choose'; k: number; who: number; cards: string[]; got: number }
export interface TieScene { t: 'tie'; id: string; k: number; sel: number[]; open: number }
export interface FinalScene { t: 'final'; k: number; rank: number[]; ready: number[] }
export type Scene = LobbyScene | ListScene | HowScene | PlayScene | ResultScene | ChooseScene | TieScene | FinalScene;

export interface World {
  f: number;
  rng: number;
  /** 前のフレームの入力(主役の席の順) */
  p: number[];
  /** 通信の席(つないだ順。0=親)→ 主役の席。居なければ -1 */
  at: number[];
  seats: SeatInfo[];
  /** 入れる機械の数(人が増えれば、その分は減る) */
  cpu: number;
  /** 大会の軒数 */
  len: number;
  scene: Scene;
  /** 場面の通し番号。画面側の記憶を作り直す合図 */
  n: number;
  wipe: { k: number; to: Req } | null;
  cup: Cup | null;
  /** 最近遊んだ屋台(続けて同じ物を出さない) */
  last: string[];
}

/** 一覧や待合室で押せる物の番号(pad.pick)。30まで */
export const PICK = {
  START: 0, LIST: 1, LEN: 2, CPU: 3, BACK: 4,
  /** 5+席: その主役に替わる */
  SEAT: 5,
  /** 親だけ: 途中でやめて待合室へ */
  ABORT: 9,
  /** 10+n: 一覧の n 番目の屋台・札・人(20まで) */
  ITEM: 10,
} as const;

/** 主役の名前。「旅は道連れ、世は情け」 */
export const NAMES = ['タビ', 'ミチ', 'ヅレ', 'ナサケ'];
/** 遊ぶ人の席 */
export const seated = (w: World): number[] => w.seats.flatMap((s, i) => (s.on ? [i] : []));
/** 人が、いま自分で動かしているか */
export const awake = (w: World, i: number): boolean => w.seats[i].on === 1 && !w.seats[i].away;
/** 順位ごとの点。人数で変わる */
export const POINTS: Record<number, number[]> = { 1: [3], 2: [2, 0], 3: [3, 1, 0], 4: [3, 2, 1, 0] };
export function cleanName(s: unknown, or: string): string {
  const t = typeof s === 'string' ? [...s.replace(/[\u0000-\u001f\u007f\u200b-\u200f\u2028-\u202f]/g, '').trim()].slice(0, 8).join('') : '';
  return t || or;
}
