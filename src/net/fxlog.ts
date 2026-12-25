// 巻き戻しで同じフレームを何度計算しても、同じ出来事(音・粒)を1回だけ鳴らすための控え。
import type { Fx } from '../core/types.ts';

/** 計算し直しで生まれた出来事を、何フレーム遅れまで鳴らすか。ほかの人の動きは、先読みの深さ(最大24)だけ後から分かる */
const LATE = 30;
/** 計算し直しで、同じ出来事が前後にずれたとみなすフレーム数と距離(px) */
const SHIFT = 10;
const NEAR = 96;
/** 控えを残すフレーム数(巻き戻しの上限 + ずれの幅より長く) */
const KEEP = 80;

interface Ev {
  f: number;
  name: string;
  x: number;
  y: number;
  a: number;
  b: number;
  /** 今の筋書きで起きている。false は、鳴らしたが計算し直しで消えた(かもしれない)もの */
  live: boolean;
}

/** 番号(だれ・何番目か)らしい整数どうしが違えば、別の出来事とみなす */
const differs = (p: number, q: number): boolean => p !== q && Number.isInteger(p) && Number.isInteger(q);

export class FxLog {
  private log: Ev[] = [];
  private fresh: Ev[] = [];
  /** 先読みの中で起きたので、確かになるまで待たせている出来事 */
  private held: Ev[] = [];
  private f = 0;
  /** 計算中の盤面に渡す関数 */
  readonly fx: Fx = (name, x = 0, y = 0, a = 0, b = 0) => this.add(name, x, y, a, b);

  /** フレーム f から計算し直す */
  rewind(f: number): void {
    for (const e of this.log) if (e.f >= f) e.live = false;
  }
  /** これから計算するフレーム */
  at(f: number): void {
    this.f = f;
  }

  private add(name: string, x: number, y: number, a: number, b: number): void {
    // 消えかけの出来事の中に同じものがあれば、それが少しずれただけとみなして鳴らさない
    let best: Ev | null = null;
    let cost = Infinity;
    for (const e of this.log) {
      if (e.live || e.name !== name) continue;
      const df = Math.abs(e.f - this.f);
      const d = Math.abs(e.x - x) + Math.abs(e.y - y);
      if (df > SHIFT || d > NEAR || differs(e.a, a) || differs(e.b, b)) continue;
      const c = df * 16 + d;
      if (c < cost) {
        cost = c;
        best = e;
      }
    }
    if (best) {
      best.f = this.f;
      best.x = x;
      best.y = y;
      best.a = a;
      best.b = b;
      best.live = true;
      return;
    }
    const e = { f: this.f, name, x, y, a, b, live: true };
    this.log.push(e);
    this.fresh.push(e);
  }

  /**
   * 新しく起きた出来事を知らせる。frame は今の盤面番号。
   * sure より前のフレームは、もう計算し直しで変わらない。wait が真の出来事は、確かになってから知らせ、外れた先読みなら鳴らさない
   */
  flush(frame: number, out: Fx | undefined, sure = Infinity, wait?: (name: string, a: number, b: number) => boolean): void {
    if (this.fresh.length > 0) {
      const list = this.fresh;
      this.fresh = [];
      // 最後に計算したフレームは frame - 1
      for (const e of list) {
        if (e.f >= sure && wait?.(e.name, e.a, e.b)) this.held.push(e);
        else if (frame - 1 - e.f <= LATE) out?.(e.name, e.x, e.y, e.a, e.b);
      }
    }
    if (this.held.length > 0)
      this.held = this.held.filter((e) => {
        if (e.f < frame - KEEP) return false;
        if (!e.live || e.f >= sure) return true; // 消えていても、少しずれて戻ってくることがある
        out?.(e.name, e.x, e.y, e.a, e.b);
        return false;
      });
    if (this.log.length > 0 && this.log[0].f < frame - KEEP) this.log = this.log.filter((e) => e.f >= frame - KEEP);
  }

  clear(): void {
    this.log = [];
    this.fresh = [];
    this.held = [];
  }
}
