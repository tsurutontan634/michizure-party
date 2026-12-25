// 情景(背景の絵)1つの形。枠組みは ../bg.ts、情景は <id>.ts、一覧は all.ts。
import type { Theme } from '../theme.ts';

/** 映している世界の範囲(左上と大きさ、世界px)と、世界の大きさ */
export interface BgCam {
  x: number;
  y: number;
  w: number;
  h: number;
  W: number;
  H: number;
}

export interface SceneLayer {
  /** 0=動かない(とても遠い) 〜 1=地形と同じ速さ。奥から順に 0.05 0.15 0.3 0.5 くらい */
  depth: number;
  /** 縦の動き。省略すると depth の半分 */
  depthY?: number;
  /** 1枚の幅と高さ(論理px)。横に繰り返す。左端と右端がつながる絵にする */
  w: number;
  h: number;
  /**
   * カメラが世界の一番下を映しているとき、絵の下端が画面のどの高さに来るか(論理px。540 が画面の下端)。
   * カメラが上がると、絵は depthY の割合で下へ沈む。負の値にすると、登ったときだけ見える絵になる
   */
  bottom: number;
  /**
   * 1枚分を (0,0)-(w,h) に描く。最初に1回だけ呼ばれ、焼かれる。
   * 一番下の行を全部不透明にしておくと、絵の下端が見える高さまで登っても、その色が画面の下まで伸びて切れ目が出ない
   */
  draw(c: CanvasRenderingContext2D, w: number, h: number, theme: Theme): void;
  /** 横に流れる速さ(px/秒)。雲など。+ で右へ */
  drift?: number;
  /** true なら縦にも繰り返す(上端と下端もつながる絵にする)。塔の中や竹林など、どこまで登っても続くもの */
  repeatY?: boolean;
  /**
   * この層のすぐ手前(次の層の奥)に毎フレーム描く動くもの。座標は draw と同じで、絵の中の決まった場所に物を置ける。
   * 見えている1枚ごとに呼ばれ、n はその番号(同じ物が隣の1枚と同時に動いて見えないよう、ずらすのに使う)。軽く
   */
  live?(c: CanvasRenderingContext2D, time: number, theme: Theme, n: number): void;
}

export interface Scene {
  /** 奥から順に */
  layers: SceneLayer[];
  /**
   * 空の色を上から順に、等間隔で(2つ以上)。省略すると theme.sky。
   * カメラの高さで色が変わる舞台はここで返す。登り具合は 1 - (cam.y + cam.h) / cam.H のように求める
   */
  sky?(cam: BgCam, theme: Theme): readonly string[];
  /** 全部の層より手前に毎フレーム描く動くもの(明滅する灯り、鳥、花火など)。画面座標(960x540)。軽く */
  live?(c: CanvasRenderingContext2D, cam: BgCam, time: number, theme: Theme): void;
  /** キャラより手前の空気(霧、花びら、火の粉)。画面座標。弱く、少なく */
  air?(c: CanvasRenderingContext2D, cam: BgCam, time: number, theme: Theme): void;
}
