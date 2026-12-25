// 画面の割り付け。盤面はいつも 540x600 の比のまま、縦持ちなら上に、横持ちなら真ん中に置く。
// 操作の場所は、縦なら盤面の下、横なら盤面の両脇。どちらも、指が盤面を隠さない。
import { BH, BW } from '../core/types.ts';
import { drawLevel } from './keep.ts';

export interface Box { x: number; y: number; w: number; h: number }
/** 描く細かさの上限。描くのが遅い端末では、2 → 1.5 と下げる */
const SHARP = [2.5, 2, 1.5, 1.25, 1];

export class Stage {
  readonly root = document.getElementById('stage') as HTMLElement;
  /** 操作の場所(画面全体)。この上に盤面を重ねる */
  under = document.getElementById('pad') as HTMLCanvasElement;
  board = document.getElementById('board') as HTMLCanvasElement;
  /** 画面全体(安全な範囲)・盤面・操作の場所(縦なら下の1つ、横なら左右の2つ)。どれも CSS px、#stage の左上から */
  w = 0;
  h = 0;
  b: Box = { x: 0, y: 0, w: 1, h: 1 };
  areas: Box[] = [];
  wide = false;
  /** 盤面の1が、CSS px でいくつか */
  k = 1;
  dpr = 1;
  private level = 0;
  private was = '';
  /** 操作の場所を使わない画面では、盤面を縦の真ん中に置く(縦持ちのとき) */
  private mid = false;
  /** 大きさが変わるたびに増える */
  no = 0;
  /** 割り付けが変わったあとに呼ぶ(題名のボタンの置き場所) */
  onFit: (() => void) | null = null;

  constructor() {
    const refit = (): void => this.fit();
    addEventListener('resize', refit);
    addEventListener('orientationchange', () => setTimeout(refit, 250));
    globalThis.visualViewport?.addEventListener('resize', refit);
    // 名前を打つ間は並べ直さないので、終わったら必ず合わせ直す。iPhone は、キーボードで押し上げた分だけずれたまま残ることがある
    addEventListener('focusout', () => setTimeout(() => (scrollTo(0, 0), this.fit()), 60));
    if (typeof ResizeObserver === 'function') new ResizeObserver(refit).observe(this.root); // 向きを変えた後、遅れて大きさが決まる機種がある
    this.fit();
  }
  /** 盤面を真ん中に置くかどうかを替える。幕が閉まっている間に呼ぶ */
  center(on: boolean): void {
    if (on === this.mid) return;
    this.mid = on;
    this.fit();
  }
  fit(): void {
    const cs = getComputedStyle(this.root);
    const n = (s: string): number => parseFloat(s) || 0;
    const [l, r, t, b] = [n(cs.paddingLeft), n(cs.paddingRight), n(cs.paddingTop), n(cs.paddingBottom)];
    // アプリの中のブラウザでは svh が狂うことがあるので、見えている高さと比べて小さい方を使う
    const typing = document.activeElement instanceof HTMLInputElement; // 文字を打つ間は、キーボードで縮んでも並べ直さない
    if (typing && this.w) return;
    const W = Math.max(200, Math.min(this.root.clientWidth || innerWidth, innerWidth) - l - r);
    const H = Math.max(200, Math.min(this.root.clientHeight || innerHeight, innerHeight) - t - b);
    this.wide = W > H * 1.12;
    if (this.wide) {
      const side = Math.max(120, Math.min(230, W * 0.2)); // 片側の、ボタンの場所
      this.k = Math.min(H / BH, (W - side * 2) / BW);
      const w = BW * this.k;
      const h = BH * this.k;
      this.b = { x: l + (W - w) / 2, y: t + (H - h) / 2, w, h };
      const s = (W - w) / 2;
      this.areas = [{ x: l, y: t, w: s, h: H }, { x: l + W - s, y: t, w: s, h: H }];
    } else {
      const low = Math.max(140, Math.min(250, H * 0.29)); // 先に操作の場所を取り、残りで盤面の大きさを決める
      this.k = Math.min(W / BW, (H - low) / BH);
      const w = BW * this.k;
      const h = BH * this.k;
      const spare = Math.max(0, H - h - 330); // とても縦長の機種では、少し下げて真ん中に寄せる
      this.b = { x: l + (W - w) / 2, y: t + (this.mid ? (H - h) / 2 : spare * 0.4), w, h };
      const y = this.b.y + h;
      this.areas = [{ x: l, y, w: W, h: t + H - y }];
    }
    this.w = W + l + r;
    this.h = H + t + b;
    this.size();
  }
  private size(): void {
    // 大きな窓では、画素の数に上限を置く(CPU で描く機械では、少なめ)
    const top = drawLevel() > 1 ? 1.5e6 : 3e6;
    const fine = (q: { w: number; h: number }, dpr: number): number => Math.min(dpr, Math.sqrt(top / Math.max(1, q.w * q.h)));
    this.dpr = fine(this.b, Math.min(devicePixelRatio || 1, SHARP[this.level]));
    const put = (c: HTMLCanvasElement, q: Box, dpr: number): void => {
      c.style.left = q.x + 'px';
      c.style.top = q.y + 'px';
      c.style.width = q.w + 'px';
      c.style.height = q.h + 'px';
      const w = Math.round(q.w * dpr);
      const h = Math.round(q.h * dpr);
      if (c.width !== w || c.height !== h) (c.width = w), (c.height = h); // 代入だけで絵が消えるので、変わったときだけ
    };
    const now = JSON.stringify([this.w, this.h, this.b, this.areas, this.dpr, drawLevel()]);
    if (now === this.was) return; // 同じ知らせが何度も来る。変わっていなければ、焼き直さない
    this.was = now;
    put(this.board, this.b, this.dpr);
    put(this.under, { x: 0, y: 0, w: this.w, h: this.h }, fine({ w: this.w, h: this.h }, Math.min(this.dpr, 2)));
    this.no++;
    this.onFit?.();
  }
  /** 2枚の canvas を新しい物に取りかえる(一度決まった描き方は、同じ canvas では替えられないため) */
  renew(): void {
    const swap = (old: HTMLCanvasElement): HTMLCanvasElement => {
      const cv = old.cloneNode(false) as HTMLCanvasElement;
      cv.width = cv.height = 1;
      old.replaceWith(cv);
      old.width = old.height = 0;
      return cv;
    };
    this.under = swap(this.under);
    this.board = swap(this.board);
    this.was = ''; // 新しい紙は、まだ1画素しかない。必ず大きさを付け直す
    this.size();
  }
  /** 描くのが追いつかないとき、細かさを1段下げる。もう下げられなければ false */
  coarser(): boolean {
    if (this.level >= SHARP.length - 1) return false;
    const was = this.dpr;
    while (this.level < SHARP.length - 1 && this.dpr >= was) {
      this.level++;
      this.size();
    }
    return this.dpr < was;
  }
  /** 画面の点 → 盤面の座標 */
  toBoard(x: number, y: number): { x: number; y: number } {
    return { x: (x - this.b.x) / this.k, y: (y - this.b.y) / this.k };
  }
}
