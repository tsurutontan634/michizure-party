// 通信の試験の舞台: 親1台と子を、模擬の線(net-sim.ts)でつなぎ、それぞれの画面の更新の速さで動かす。
import assert from 'node:assert/strict';
import { Clock, SimNet, seeded } from './net-sim.ts';
import type { Cond } from './net-sim.ts';
import { toyBot, toySim, toyWorld } from './net-toy.ts';
import type { Toy } from './net-toy.ts';
import { HostBoard } from '../src/net/host.ts';
import type { HostOptions } from '../src/net/host.ts';
import { GuestBoard } from '../src/net/guest.ts';
import type { GuestOptions } from '../src/net/guest.ts';
import type { Board } from '../src/net/board.ts';

export const WIFI: Cond = { base: 6, jitter: 10, loss: 0.005 };
export const MOBILE: Cond = { base: 50, jitter: 25, loss: 0.02 };
export const BAD: Cond = { base: 80, jitter: 30, loss: 0.05, dup: 0.02 };
export const FAR: Cond = { base: 400, jitter: 40, loss: 0.02 };

const look = { hat: 0, color: 0 };

/** 1台。画面の更新ごとに tick を呼び、様子を数える */
export class Phone<B extends Board<Toy> = Board<Toy>> {
  readonly board: B;
  readonly hashes = new Map<number, number>();
  readonly fx = new Map<string, number>();
  /** 画面の更新の間隔(ミリ秒)。0 なら止まっている */
  every = 1000 / 60;
  /** 1コマごとの: 進んだフレーム数、先読みの深さ、計算したフレーム数 */
  moves: number[] = [];
  aheads: number[] = [];
  steps: number[] = [];
  readonly bot: () => number;
  private alive = true;
  private readonly clock: Clock;
  private word = 0;
  private botAt = 0;
  private readonly rnd: () => number;
  constructor(clock: Clock, seed: number, make: (p: Phone<any>) => B, drag?: number) {
    this.clock = clock;
    this.rnd = seeded(seed * 77 + 5);
    this.bot = toyBot(this.rnd, drag);
    this.board = make(this);
    clock.at(clock.t + this.rnd() * 16, () => this.loop());
  }
  private loop(): void {
    if (!this.alive) return;
    if (this.every > 0) {
      // 操作は、画面の速さによらず 1/60 秒ごとに変わる
      for (; this.botAt < this.clock.t; this.botAt += 1000 / 60) this.word = this.bot();
      const f = this.board.frame;
      this.board.tick(this.word);
      if (f > 0) this.moves.push(this.board.frame - f);
      this.aheads.push(this.board.ahead);
      this.steps.push(this.board.lastSteps);
    }
    // 画面の更新には、少しのゆれがある
    this.clock.at(this.clock.t + (this.every || 50) + (this.rnd() - 0.5) * 2, () => this.loop());
  }
  stop(): void {
    this.alive = false;
  }
  clear(): void {
    this.moves = [];
    this.aheads = [];
    this.steps = [];
  }
  /** 止まって見えた(1コマも進まなかった)割合と、いちばん長く止まったコマ数 */
  get still(): { rate: number; longest: number } {
    let n = 0;
    let run = 0;
    let longest = 0;
    for (const m of this.moves) {
      if (m === 0) longest = Math.max(longest, ++run);
      else run = 0;
      if (m === 0) n++;
    }
    return { rate: n / this.moves.length, longest };
  }
}
export const avg = (a: number[]): number => a.reduce((x, y) => x + y, 0) / a.length;
export const pct = (a: number[], p: number): number => a.slice().sort((x, y) => x - y)[Math.floor((a.length - 1) * p)];

export class Stage {
  readonly clock = new Clock();
  host: Phone<HostBoard<Toy>>;
  readonly guests: Phone<GuestBoard<Toy>>[] = [];
  readonly nets: SimNet[] = [];
  readonly desyncs: string[] = [];
  private readonly seed: number;
  private readonly drag: number | undefined;
  /** 盤面1フレームの計算が何ミリ秒かかる端末のまねをするか */
  private readonly cost: number;
  private spent = 0;

  constructor(seed: number, o: { drag?: number; cost?: number; host?: Partial<HostOptions<Toy>> } = {}) {
    this.seed = seed;
    this.drag = o.drag;
    this.cost = o.cost ?? 0;
    this.host = this.makeHost(o.host);
  }
  private common(p: Phone): Partial<HostOptions<Toy>> {
    return {
      sim: this.cost ? { step: (w, i, fx, c) => ((this.spent += this.cost), toySim.step(w, i, fx, c)) } : toySim,
      now: () => this.clock.t,
      cpu: this.cost ? () => this.spent : () => 0,
      hashEvery: 20,
      onHash: (f, h) => p.hashes.set(f, h),
      onDesync: (d) => this.desyncs.push(`${d.frame} ${d.diff.join(' ')}`),
      onError: (e) => assert.fail(String(e)),
      fx: (n, _x, _y, a) => p.fx.set(n + a, (p.fx.get(n + a) ?? 0) + 1),
    };
  }
  makeHost(o: Partial<HostOptions<Toy>> = {}): Phone<HostBoard<Toy>> {
    return new Phone(this.clock, this.seed, (p) => new HostBoard<Toy>({ init: () => toyWorld(this.seed), build: 'b1', me: { name: '親', look, token: 'host' }, ...(this.common(p) as any), ...o }), this.drag);
  }
  /** 子を1人加える。token が同じなら、同じ端末 */
  join(name: string, cond: Cond, o: Partial<GuestOptions<Toy>> = {}): Phone<GuestBoard<Toy>> {
    const i = this.guests.length;
    const net = new SimNet(this.clock, this.seed * 100 + i, cond);
    const p = new Phone<GuestBoard<Toy>>(
      this.clock,
      this.seed * 100 + i + 1,
      (q) => new GuestBoard<Toy>({ link: net.ends[1], build: 'b1', me: { name, look, token: 't-' + name }, ...(this.common(q) as any), ...o }),
      this.drag,
    );
    this.host.board.add(net.ends[0]);
    this.guests.push(p);
    this.nets.push(net);
    return p;
  }
  /** a b c の3人を、この順に席 1 2 3 に着かせる */
  trio(cond: Cond): Phone<GuestBoard<Toy>>[] {
    return ['a', 'b', 'c'].map((n) => {
      const p = this.join(n, cond);
      this.run(400);
      return p;
    });
  }
  run(ms: number): void {
    this.clock.run(this.clock.t + ms);
  }
  clear(): void {
    for (const p of [this.host, ...this.guests]) p.clear();
  }
  /** 全員の確定盤面の照合値が、重なる範囲で全部同じ。比べた数を返す */
  same(atLeast: number, who: Phone[] = this.guests): number {
    let n = 0;
    for (const g of who) {
      let k = 0;
      for (const [f, h] of g.hashes) {
        const v = this.host.hashes.get(f);
        if (v === undefined) continue;
        assert.equal(h, v, `${f} フレーム目の盤面が違う`);
        k++;
      }
      assert.ok(k >= atLeast, `比べた数が少ない: ${k} < ${atLeast}`);
      n += k;
    }
    assert.deepEqual(this.desyncs, []);
    return n;
  }
  report(label: string): void {
    for (const [i, p] of [this.host, ...this.guests].entries()) {
      const g = p.board as unknown as GuestBoard<Toy>;
      const s = p.still;
      console.log(
        `  ${label} ${i === 0 ? '親' : '子' + i}: 先読み 平均${avg(p.aheads).toFixed(1)} 95%${pct(p.aheads, 0.95)} 最大${Math.max(...p.aheads)} / 計算 平均${avg(p.steps).toFixed(1)} 95%${pct(p.steps, 0.95)} 最大${Math.max(...p.steps)} / 止まり ${(s.rate * 100).toFixed(1)}% 最長${s.longest}コマ` +
          (i ? ` / 往復${Math.round(g.rtt)}ms 遅れ${g.delay} 埋め${this.host.board.filled[i]}` : ''),
      );
    }
  }
}
