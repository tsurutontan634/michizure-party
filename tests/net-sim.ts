// 通信の試験の道具: 模擬の時計と、模擬の線。
// 実時間を使わないので、遅延・ゆらぎ・欠落・順序の入れ替わりを混ぜた数分の対戦を、毎回同じ結果で一瞬で試せる。
import type { LinkState, NetLink, Route } from '../src/net/link.ts';

/** 種つきの乱数 0以上1未満 */
export function seeded(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), s | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** 予定の時刻順に実行する時計(ミリ秒) */
export class Clock {
  t = 1000;
  private n = 0;
  private q: { t: number; n: number; fn: () => void }[] = [];

  at(t: number, fn: () => void): void {
    // 二分ヒープ
    const q = this.q;
    const e = { t: Math.max(t, this.t), n: this.n++, fn };
    let i = q.push(e) - 1;
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (q[p].t < e.t || (q[p].t === e.t && q[p].n < e.n)) break;
      q[i] = q[p];
      i = p;
    }
    q[i] = e;
  }
  run(until: number): void {
    const q = this.q;
    while (q.length > 0 && q[0].t <= until) {
      const top = q[0];
      const e = q.pop()!;
      if (q.length > 0) {
        let i = 0;
        for (;;) {
          let c = i * 2 + 1;
          if (c >= q.length) break;
          if (c + 1 < q.length && (q[c + 1].t < q[c].t || (q[c + 1].t === q[c].t && q[c + 1].n < q[c].n))) c++;
          if (e.t < q[c].t || (e.t === q[c].t && e.n < q[c].n)) break;
          q[i] = q[c];
          i = c;
        }
        q[i] = e;
      }
      this.t = top.t;
      top.fn();
    }
    this.t = until;
  }
}

/** 線の具合(ミリ秒と確率) */
export interface Cond {
  /** 片道の遅れ。[親→子, 子→親] にすると、行きと帰りで違う線になる */
  base: number | [number, number];
  jitter: number;
  loss: number;
  dup?: number;
  /** ときどき起きる大きな遅れの確率 */
  spike?: number;
  /** 速い包みを、この間隔(ミリ秒)でしか送らない(relay.ts の細い道のまね)。間の分は、最後の1つだけ残る */
  batch?: number;
}

export class SimLink implements NetLink {
  onFast: ((d: Uint8Array) => void) | null = null;
  onSafe: ((s: string) => void) | null = null;
  onState: ((s: LinkState) => void) | null = null;
  state: LinkState = 'open';
  rtt = 0;
  route: Route = 'local';
  /** 送った包みの数と、最大の大きさ */
  count = 0;
  bytes = 0;
  biggest = 0;
  readonly net: SimNet;
  readonly side: 0 | 1;
  constructor(net: SimNet, side: 0 | 1) {
    this.net = net;
    this.side = side;
  }
  sendFast(d: Uint8Array): void {
    this.count++;
    this.bytes += d.length;
    this.biggest = Math.max(this.biggest, d.length);
    this.net.fast(this, d);
  }
  sendSafe(s: string): void {
    this.net.safe(this, s);
  }
  close(): void {
    this.state = 'closed';
  }
  setState(s: LinkState): void {
    if (this.state === s) return;
    this.state = s;
    this.onState?.(s);
  }
}

export class SimNet {
  cond: Cond;
  readonly ends: [SimLink, SimLink];
  private readonly clock: Clock;
  private readonly rnd: () => number;
  private safeAt = [0, 0];
  private cutted = false;
  private held: (() => void)[] = [];

  constructor(clock: Clock, seed: number, cond: Cond) {
    this.clock = clock;
    this.rnd = seeded(seed);
    this.cond = cond;
    this.ends = [new SimLink(this, 0), new SimLink(this, 1)];
  }
  private delay(side: number): number {
    const { base, jitter, spike = 0 } = this.cond;
    const b = typeof base === 'number' ? base : base[side];
    return b + jitter * this.rnd() + (this.rnd() < spike ? 80 + 170 * this.rnd() : 0);
  }
  private next: (Uint8Array | null)[] = [null, null];
  private openAt = [0, 0];
  fast(from: SimLink, d: Uint8Array): void {
    const { batch } = this.cond;
    if (!batch) return this.send(from, d);
    const waiting = this.next[from.side] !== null;
    this.next[from.side] = d;
    if (waiting) return;
    this.clock.at(Math.max(this.clock.t, this.openAt[from.side]), () => {
      this.openAt[from.side] = this.clock.t + batch;
      this.send(from, this.next[from.side]!);
      this.next[from.side] = null;
    });
  }
  private send(from: SimLink, d: Uint8Array): void {
    if (this.cutted || from !== this.ends[from.side] || this.rnd() < this.cond.loss) return;
    const n = this.rnd() < (this.cond.dup ?? 0) ? 2 : 1;
    const to = this.ends[1 - from.side];
    for (let i = 0; i < n; i++) {
      this.clock.at(this.clock.t + this.delay(from.side), () => {
        if (to === this.ends[to.side] && !this.cutted) to.onFast?.(d.slice());
      });
    }
  }
  safe(from: SimLink, s: string): void {
    if (from !== this.ends[from.side]) return;
    const to = this.ends[1 - from.side];
    const go = (): void => {
      // 順番どおり。欠けたら送り直しの分だけ遅れ、長いほど時間がかかる(1MB/秒)
      const at = this.clock.t + this.delay(from.side) + (this.rnd() < this.cond.loss ? 200 : 0) + s.length / 1000;
      this.safeAt[from.side] = Math.max(this.safeAt[from.side], at);
      this.clock.at(this.safeAt[from.side], () => {
        if (this.cutted) this.held.push(go);
        else if (to === this.ends[to.side]) to.onSafe?.(s);
      });
    };
    if (this.cutted) this.held.push(go);
    else go();
  }
  /** 線が切れる。両側が気づくのは少し後 */
  cut(): void {
    this.cutted = true;
    for (const e of this.ends) this.clock.at(this.clock.t + 300 + 700 * this.rnd(), () => this.cutted && e.setState('lost'));
  }
  heal(): void {
    this.cutted = false;
    const h = this.held;
    this.held = [];
    for (const f of h) f();
    for (const e of this.ends) this.clock.at(this.clock.t + 50 * this.rnd(), () => !this.cutted && e.setState('open'));
  }
  /** 片方がページを読み込み直した。新しい線の口を返す */
  reload(side: 0 | 1, gap: number, ready: (l: SimLink) => void): void {
    const other = this.ends[1 - side];
    this.ends[side].state = 'closed';
    this.ends[side] = new SimLink(this, side);
    this.ends[side].state = 'lost';
    this.held = [];
    other.setState('lost');
    this.clock.at(this.clock.t + gap, () => {
      this.ends[side].state = 'open';
      other.setState('open');
      ready(this.ends[side]);
    });
  }
}
