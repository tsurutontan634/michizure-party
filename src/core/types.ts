// 全体で共有する型。ここを変えるときは、全部に影響する。

/** 席。主役もこの順: 0=タビ(山吹) 1=ミチ(朱) 2=ヅレ(青緑) 3=ナサケ(藤) */
export type Seat = 0 | 1 | 2 | 3;
export type Who = Seat;
export const SEATS = 4;

/** 盤面(遊ぶ所)の広さ。どの端末でも同じ座標 */
export const BW = 540;
export const BH = 600;
export const VIEW_W = BW;
export const VIEW_H = BH;
export const FPS = 60;

/** 入力1フレーム1人ぶん(30ビットまでの整数)。そのまま通信に乗る */
export const BTN = {
  LEFT: 1 << 0,
  RIGHT: 1 << 1,
  UP: 1 << 2,
  DOWN: 1 << 3,
  A: 1 << 4, // ジャンプ・決定
  B: 1 << 5, // 2つ目のボタン(使う屋台だけ)
  TOUCH: 1 << 6, // 盤面に指が触れている
} as const;
/** bit7-15: 指の x、bit16-24: 指の y(2刻み)。離した後も、最後の位置が残る */
export const TX_SHIFT = 7;
export const TY_SHIFT = 16;
export const GRID = 2;
/** bit25-29: 一覧の何番目を押したか(1〜31。0=なし) */
export const PICK_SHIFT = 25;

/** ゲーム側が読む、1人分の入力 */
export interface Pad {
  held: number;
  pressed: number;
  released: number;
  x: -1 | 0 | 1;
  y: -1 | 0 | 1; // 上が -1
  /** 盤面に指が触れているか / このフレームに触れた / このフレームに離した */
  touch: boolean;
  tap: boolean;
  lift: boolean;
  /** 指の位置(盤面の座標)。触れていない間は、最後の位置 */
  tx: number;
  ty: number;
  /** 一覧の中から押した番号。無ければ null */
  pick: number | null;
}
/** 席の番号で引く。居ない席は NO_PAD */
export type Pads = readonly Pad[];

/**
 * 見た目と音だけの出来事を知らせる関数。盤面の計算に影響させてはいけない。
 * 巻き戻しで同じフレームを計算し直しても、同じ出来事は1回しか鳴らない。
 */
export type Fx = (name: string, x?: number, y?: number, a?: number, b?: number) => void;

/**
 * 席の指図。親が確定した入力に混ぜて配るので、全員が同じフレームで受け取る。seat は通信の席(つないだ順。0=親)
 *   join 人が座った(name と look) / leave 出て行った / away 留守(しばらく機械が代わる) / back 戻った / name 名前か見た目が変わった
 */
export interface Cue {
  frame: number;
  seat: Seat;
  kind: 'join' | 'leave' | 'away' | 'back' | 'name' | 'order';
  name?: string;
  look?: Look;
  data?: any;
}

/** 通信が扱う「計算の塊」。W は素のデータ(関数・クラス・循環参照は禁止) */
export interface Sim<W> {
  /** w を直接書き換えて1フレーム進める。同じ w と入力と指図なら、必ず同じ結果になること。inputs は通信の席の順 */
  step(w: W, inputs: readonly number[], fx: Fx, cues: readonly Cue[]): void;
}

/** 見た目の選択 */
export interface Look {
  hat: number;
  color: number;
  /** おでこに貼られた札。0=なし */
  fuda?: number;
}

/** 描画の道具一式。c は盤面の座標(左上が 0,0、広さ BW x BH)に合わせてある */
export interface View {
  c: CanvasRenderingContext2D;
  w: number;
  h: number;
  /** 論理1が実際の何画素か */
  px: number;
  /** この端末の人の席。機械だけの見本では -1 */
  me: Seat | -1;
  /** 遊び方の見本を描いている(音を出さない、記録を取らない) */
  demo?: boolean;
  /** この端末から、全員に共通の音も鳴らすか。同じ部屋で4台が鳴ると濁るので、ふつうは親の1台だけ */
  loud: boolean;
  /** 席ごとに、いま機械が動かしているか。人の音はその人の端末から鳴るので、親の端末では重ねて鳴らさない */
  bots: readonly boolean[];
  /** 秒。見た目のゆらぎにだけ使う */
  time: number;
  /** 前回の描画からの秒 */
  dt: number;
  /** 補間 0〜1。prev から s へ */
  a: number;
  parts: PartsApi;
  /** 席ごとの名前と見た目 */
  names: string[];
  looks: Look[];
  /** 画面を揺らす強さ。大きい方が残る */
  shake(power: number): void;
}

/** 粒の効果。実体は src/art/parts.ts */
export interface PartsApi {
  /** 名前つきの効果を出す。座標は盤面の座標 */
  emit(name: string, x: number, y: number, a?: number, b?: number): void;
  update(dt: number): void;
  draw(c: CanvasRenderingContext2D, layer: 'back' | 'front'): void;
  clear(): void;
}
