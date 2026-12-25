// 通信の試験の舞台: 本物の進行役と屋台を、模擬の線(net-sim.ts)でつないだ4台で遊ばせる。
// 親が「1軒だけ遊ぶ」で屋台を選び、全員が「いくぞ」を押し、遊んでいる間は、その屋台の bot を自分の席で動かして指の代わりにする。
//
// 数える物
//   うそ   … 鳴ったのに、確定した盤面では起きていない出来事(先読みの外れ)
//   抜け   … 確定した盤面で起きたのに、鳴らなかった出来事
//   見違え … 見せた盤面の値(文字・真偽・整数)のうち、確定した盤面の、前後 NEAR フレームのどこにも無かったもの
import { Clock, SimNet, seeded } from './net-sim.ts';
import type { Cond } from './net-sim.ts';
import { pickBits } from '../src/core/pad.ts';
import { BTN } from '../src/core/types.ts';
import type { Fx, Sim } from '../src/core/types.ts';
import { director, newWorld } from '../src/game/director.ts';
import { PICK } from '../src/game/world.ts';
import type { World } from '../src/game/world.ts';
import type { Board } from '../src/net/board.ts';
import { GuestBoard } from '../src/net/guest.ts';
import { HostBoard } from '../src/net/host.ts';
import { STALLS, stallOf } from '../src/stalls/index.ts';

const NEAR = 14;
export interface Ev { f: number; n: string; x: number; y: number; a: number; b: number }
/** 盤面の値のうち、途中の値が無いもの(文字・真偽・整数)を、場所ごとに並べる */
export function leaves(v: any, out: Map<string, string | number | boolean>, path = ''): void {
  if (v === null || typeof v !== 'object') {
    if (v !== null && (typeof v !== 'number' || Number.isInteger(v))) out.set(path, v);
    return;
  }
  for (const k in v) leaves(v[k], out, path + '.' + k);
}

export class Player<B extends Board<World> = Board<World>> {
  board!: B;
  readonly fired: Ev[] = [];
  readonly truth: Ev[] = [];
  readonly hashes = new Map<number, number>();
  /** フレームごとの、見せた盤面と、確定した盤面 */
  readonly shown = new Map<number, Map<string, any>>();
  readonly sure = new Map<number, Map<string, any>>();
  readonly desyncs: string[] = [];
  readonly errors: string[] = [];
  readonly aheads: number[] = [];
  /** 画面の更新の間隔(ミリ秒) */
  every = 1000 / 60;
  /** 待合室と一覧での押す番号。play の中では使わない */
  picks: number[] = [];
  private pickLeft = 0;
  private mem: any = {};
  private no = -1;
  private acc = 0;
  private last = 0;
  private word = 0;
  private readonly rnd: () => number;
  private readonly clock: Clock;
  private readonly lv: number;
  watch = false;
  /** 人らしい気まぐれ(急な切り返し・とっさの一押し)を混ぜる割合。1秒に何回か */
  whim = 0;
  /** 確かになるまで待たせる出来事(me は自分の主役の席) */
  hold: ((n: string, a: number, me: number) => boolean) | null = null;
  private odd = 0;
  private oddWord = 0;

  constructor(clock: Clock, seed: number, lv: number) {
    this.clock = clock;
    this.lv = lv;
    this.rnd = seeded(seed * 77 + 5);
  }
  get options(): { sim: Sim<World>; fx: Fx; now(): number; cpu(): number; onHash(f: number, h: number): void; onDesync(d: { frame: number; diff: string[] }): void; onError(e: unknown): void; hashEvery: number; wait(n: string, a: number): boolean } {
    const sim: Sim<World> = {
      step: (w, inputs, fx, cues) => {
        const base = w === (this.board as any)?.base;
        const f = w.f;
        director.step(w, inputs, base ? (n, x = 0, y = 0, a = 0, b = 0) => (this.truth.push({ f, n, x, y, a, b }), fx(n, x, y, a, b)) : fx, cues);
        if (base && this.watch && w.scene.t === 'play') this.sure.set(w.f, (leaves(w.scene.m, m0()), last));
      },
    };
    return {
      sim, hashEvery: 60, now: () => this.clock.t, cpu: () => 0,
      fx: (n, x = 0, y = 0, a = 0, b = 0) => void this.fired.push({ f: this.board.frame, n, x, y, a, b }),
      wait: (n, a) => !!this.hold?.(n, a, this.me),
      onHash: (f, h) => void this.hashes.set(f, h),
      onDesync: (d) => void this.desyncs.push(`${d.frame} ${d.diff.join(' ')}`),
      onError: (e) => void this.errors.push(String((e as Error)?.stack ?? e)),
    };
  }
  /** 主役の席 */
  get me(): number {
    return this.board.ready && this.board.seat >= 0 ? this.board.world.at[this.board.seat] : -1;
  }
  go(): void {
    this.last = this.clock.t;
    const loop = (): void => {
      this.frame();
      this.clock.at(this.clock.t + this.every + (this.rnd() - 0.5) * 2, loop);
    };
    this.clock.at(this.clock.t + this.rnd() * 16, loop);
  }
  private frame(): void {
    const { board } = this;
    this.acc = Math.min(12, this.acc + ((this.clock.t - this.last) * 60) / 1000);
    this.last = this.clock.t;
    let w = 0;
    if (board.ready && this.me >= 0) {
      const s = board.world.scene;
      if (s.t === 'play' && s.ph === 'play') {
        if (this.no !== board.world.n) (this.no = board.world.n), (this.mem = {});
        for (; this.acc >= 1; this.acc--) this.word = stallOf(s.id)!.bot(s.m, this.me, this.mem, this.rnd, this.lv) | 0;
        w = this.word;
        if (this.odd > 0) this.odd--, (w = (w & ~15) ^ this.oddWord);
        else if (this.rnd() < this.whim / 60) (this.odd = 4 + Math.floor(this.rnd() * 10)), (this.oddWord = [BTN.LEFT, BTN.RIGHT, BTN.A, 0][Math.floor(this.rnd() * 4)]);
      } else if (s.t === 'how' && s.k > 45) w = s.k % 20 < 6 ? BTN.A : 0;
      this.acc %= 1;
      if (s.t !== 'play') {
        // 画面(touch.ts)と同じに、4回続けて出し、1回空ける
        if (this.pickLeft === 0 && this.picks.length) this.pickLeft = 6;
        if (this.pickLeft > 0) {
          this.pickLeft--;
          if (this.pickLeft > 1) w = pickBits(this.picks[0]);
          if (this.pickLeft === 0) this.picks.shift();
        }
      }
    }
    board.tick(w);
    if (!board.ready) return;
    this.aheads.push(board.ahead);
    if (this.watch && board.world.scene.t === 'play') this.shown.set(board.frame, (leaves(board.world.scene.m, m0()), last));
  }
}
let last = new Map<string, any>();
const m0 = (): Map<string, any> => (last = new Map());

export class Fair {
  readonly clock = new Clock();
  readonly host: Player<HostBoard<World>>;
  readonly guests: Player<GuestBoard<World>>[] = [];
  readonly nets: SimNet[] = [];
  private readonly seed: number;
  constructor(seed: number, conds: Cond[], every = 1000 / 60) {
    this.seed = seed;
    const h = (this.host = new Player<HostBoard<World>>(this.clock, seed, 2));
    h.every = every;
    h.board = new HostBoard<World>({ ...h.options, init: () => newWorld(seed), build: 'b', me: { name: '', look: { hat: 0, color: 0 }, token: 'host' } });
    h.go();
    conds.forEach((c, i) => {
      const net = new SimNet(this.clock, seed * 100 + i, c);
      const g = new Player<GuestBoard<World>>(this.clock, seed * 100 + i + 1, [1, 1, 0][i]);
      g.every = every;
      g.board = new GuestBoard<World>({ ...g.options, link: net.ends[1], build: 'b', me: { name: '', look: { hat: 0, color: 0 }, token: 't' + i } });
      h.board.add(net.ends[0]);
      this.guests.push(g);
      this.nets.push(net);
      g.go();
      this.run(500);
    });
  }
  get all(): Player[] {
    return [this.host, ...this.guests];
  }
  run(ms: number): void {
    this.clock.run(this.clock.t + ms);
  }
  until(what: string, ok: () => boolean, ms: number): void {
    const end = this.clock.t + ms;
    while (!ok()) {
      if (this.clock.t > end) throw new Error(`種${this.seed}: ${what} にならない(${JSON.stringify(this.host.board.world.scene).slice(0, 200)})`);
      this.run(50);
    }
  }
  /** 屋台を1つ、結果まで遊ぶ */
  play(id: string, watch = false): void {
    const h = this.host.board;
    const at = (t: string) => (): boolean => this.all.every((p) => p.board.ready && p.board.world.scene.t === t && !p.board.world.wipe);
    this.until('4人', () => this.all.every((p) => p.board.ready && p.board.world.seats.filter((s) => s.on === 1).length === 1 + this.guests.length), 20000);
    this.run(1500);
    for (const p of this.all) (p.fired.length = p.truth.length = 0), (p.watch = watch);
    this.host.picks.push(PICK.LIST);
    this.until('一覧', at('list'), 8000);
    this.host.picks.push(PICK.ITEM + STALLS.findIndex((d) => d.id === id));
    this.until('遊び方', at('how'), 8000);
    this.until('結果', () => h.world.scene.t === 'result', 160000);
    this.run(2500);
  }
}

/** 鳴った物と、確定した盤面で起きた物を突き合わせる */
export function compare(p: Player, truth: readonly Ev[]): { bad: Ev[]; lost: Ev[] } {
  const same = (e: Ev, t: Ev, w: number): boolean => t.n === e.n && Math.abs(t.f - e.f) <= w && t.a === e.a && (t.b === e.b || !Number.isInteger(t.b));
  const end = p.board.frame - 60;
  const bad = p.fired.filter((e) => e.f < end && !e.n.startsWith('yard_') && !truth.some((t) => same(e, t, 40)));
  const lost = truth.filter((t) => t.f < end && t.f > truth[0].f + 5 && !p.fired.some((e) => same(t, e, 45)));
  return { bad, lost };
}
/** 見せた盤面の値のうち、確定した盤面の近くに一度も無かったもの。場所(番号は [] にまとめる)ごとの、続いた長さ(フレーム)の一覧 */
export function ghosts(p: Player, sure: ReadonlyMap<number, Map<string, any>>): Map<string, { n: number; worst: number; eg: string }> {
  const out = new Map<string, { n: number; worst: number; eg: string }>();
  const runs = new Map<string, { len: number; f: number; v: string }>();
  const frames = [...p.shown.keys()].sort((a, b) => a - b);
  for (const f of frames) {
    const s = p.shown.get(f)!;
    const t = sure.get(f);
    if (!t) continue;
    for (const [k, v] of s) {
      let ok = t.get(k) === v;
      for (let d = 1; !ok && d <= NEAR; d++) ok = sure.get(f - d)?.get(k) === v || sure.get(f + d)?.get(k) === v || !sure.has(f + d);
      if (ok) {
        const r = runs.get(k);
        if (r) end(k, r);
        continue;
      }
      const r = runs.get(k);
      if (r && r.f >= f - 2) (r.len += f - r.f), (r.f = f);
      else runs.set(k, { len: 1, f, v: String(v) });
    }
  }
  function end(k: string, r: { len: number; f: number; v: string }): void {
    runs.delete(k);
    const key = k.replace(/\.\d+/g, '[]');
    const o = out.get(key) ?? { n: 0, worst: 0, eg: '' };
    o.n++;
    if (r.len > o.worst) (o.worst = r.len), (o.eg = `${r.v}@${r.f}`);
    out.set(key, o);
  }
  for (const [k, r] of [...runs]) end(k, r);
  return out;
}
