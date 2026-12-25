// 盤面の計算係。「確定した盤面」と「先読みした盤面」を1つずつ持ち、入力が確定するたびに進める。
// 親(host.ts)と子(guest.ts)の両方の土台で、通信のことは何も知らない。
//
// 番号の決まり
//   盤面 f … 入力を f 個適用した後の状態 / 入力 i … 盤面 i を i+1 に進めるときに使う入力
//
// 3つの盤面
//   base(番号 done)  … 確定した入力だけで進めた、全員に共通の盤面。見せない
//   world(番号 frame)… 見せる盤面。確定していない分は、見込みの入力で先読みしている
//   alt (番号 altF)  … 見込みが外れたとき、base から計算し直している途中の盤面。world に追いついたら入れ替わる
//   計算し直しを何コマかに分けられるので、先読みが深くても、1コマの計算の量には上限がある。
import type { Cue, Fx, Look, Seat, Sim } from '../core/types.ts';
import { clone, hashState } from '../core/state.ts';
import { isEdge } from '../core/pad.ts';
import { FxLog } from './fxlog.ts';
import type { Row } from './packet.ts';
import { Recorder } from './record.ts';
import type { Recording } from './record.ts';

export interface DesyncInfo {
  /** 照合値が食い違った盤面番号 */
  frame: number;
  /** 食い違った場所(自分 / 親)。調べられなかったときは空 */
  diff: string[];
  /** 自分の側の記録。replay() で計算し直せる */
  record: Recording<any> | null;
}

export interface BoardOptions<W> {
  sim: Sim<W>;
  /** 音と粒。1つの出来事につき1回だけ、tick の終わりに呼ばれる */
  fx?: Fx;
  /** 先読みの中で起きても、確かになるまで fx に知らせない出来事(勝った、落ちた、など、間違いだと困るもの)。a と b は、その出来事に付いた数(ふつう a は席) */
  wait?: (name: string, a: number, b: number) => boolean;
  /** 盤面の計算が例外を出した。省くと console.error に1種類1回だけ出す */
  onError?: (e: unknown) => void;
  onDesync?: (d: DesyncInfo) => void;
  /** 確定した盤面の照合値(試験と調査用) */
  onHash?: (frame: number, hash: number) => void;
  /** 照合の間隔(フレーム)。全員が同じ値にすること */
  hashEvery?: number;
  /** 1回の tick で計算に使ってよい時間の目安(ミリ秒) */
  budget?: number;
  /** 時計(ミリ秒)。試験で差し替える */
  now?: () => number;
  /** 計算の速さを測る時計 */
  cpu?: () => number;
}

/** 入力の輪の大きさ(2のべき)。約17秒 */
export const RING = 1024;
const MASK = RING - 1;
/** 先読みで使った入力の控え。先読みの上限より大きければよい */
const USED = 127;
const NEVER = 0x7fffffff;
const BUTTONS = 0x7f;
export const PER_MS = 60 / 1000;
const NO_CUES: readonly Cue[] = Object.freeze([]) as readonly Cue[];
/** 反映できなかった入力を覚えておく時間(ミリ秒)。長い停止の後に暴発させない */
const CARRY = 150;

/** 確定した指図から分かる、席の様子(盤面が知っている事と、いつも一致する) */
export interface Crew {
  name: string;
  look: Look;
  away: boolean;
}

interface Ev {
  f: number;
  v: [string, number | undefined, number | undefined, number | undefined, number | undefined];
}

const differs = (used: readonly number[], row: Row): boolean => row.cues !== null || used.some((w, i) => w !== row.in[i]);

export abstract class Board<W> {
  /** 今の盤面。書き換えない。次の tick までに読む */
  world!: W;
  /** 1つ前の盤面。描画の補間に使う。進んでいない間は world と同じもの */
  prev!: W;
  frame = 0;
  /** prev から world への補間 0〜1。画面の更新が60回/秒なら、ほぼいつも 1 */
  alpha = 1;
  /** 盤面があるか。false の間は world と prev が無い */
  ready = false;
  /** 自分の席。決まるまでは -1 */
  seat: Seat | -1 = -1;
  /** 調査用の累計: 計算したフレーム数(全部 / 計算し直しの分)、計算し直しの回数、盤面を直した回数 */
  readonly totals = { steps: 0, redone: 0, rebuilds: 0, desyncs: 0 };
  /** いちばん最近の tick で計算したフレーム数 */
  lastSteps = 0;

  protected readonly bo: BoardOptions<W>;
  protected readonly now: () => number;
  /** 確定した入力の、次の番号(この手前までは手元にある) */
  protected known = 0;
  protected base!: W;
  protected done = 0;
  /** base の時点の席の様子。親が読み込み直したとき、盤面と一緒に渡す */
  protected crew: (Crew | null)[] = [null, null, null, null];
  /** 自分の入力の、次の番号 */
  protected head = 0;
  protected readonly mine = new Int32Array(RING);
  protected clock = 0;
  protected locked = false;
  /** 照合に使った確定盤面の、最近の3つ。食い違ったときに中身を見比べる */
  protected pins: { f: number; w: W; h: number }[] = [];

  private readonly rows: (Row | undefined)[] = new Array(RING).fill(undefined);
  private used: (readonly number[])[] = new Array(USED + 1).fill([]);
  private altUsed: (readonly number[])[] = new Array(USED + 1).fill([]);
  /** world の先読みが外れていた、いちばん古い入力番号 */
  private bad = NEVER;
  private alt: W | null = null;
  private altF = 0;
  private altAt = 0;
  private altFrom = 0;
  private altBad = NEVER;
  private altEv: Ev[] = [];
  private baseEv: Ev[] = [];
  private readonly every: number;
  private readonly cpu: () => number;
  private stepMs = 0.1;
  private tickAt = -1;
  private gap = 1000 / 60;
  /** 枠がなくて入れられなかった、押した瞬間 */
  private carry = 0;
  private carryAt = 0;
  private lastWord = 0;
  private readonly fxlog = new FxLog();
  private readonly rec = new Recorder<W>();
  private readonly errors = new Set<string>();

  constructor(o: BoardOptions<W>) {
    this.bo = o;
    this.now = o.now ?? (() => performance.now());
    this.cpu = o.cpu ?? (() => performance.now());
    this.every = o.hashEvery ?? 60;
  }

  /** まだ確定していないフレーム f での、席 s の入力(届いていればそれ、なければ見込み) */
  protected abstract peek(s: number, f: number): number;
  /** 照合値がとれた */
  protected check(_f: number, _h: number): void {}

  /** world のうち、確定していない(まだ変わるかもしれない)フレーム数 */
  get ahead(): number {
    return Math.max(0, this.frame - Math.min(this.known, this.bad));
  }
  /** 入力の記録(長くて直近2分)。ズレの調査や、再現の試験に使う */
  record(): Recording<W> | null {
    return this.rec.get();
  }

  /** 画面の更新のたびに呼ぶ。word は今の自分の入力 */
  abstract tick(word: number, ...more: number[]): void;

  // ---- 時計 ----

  /** 前の呼び出しからの時間で時計を進め、自分の入力を何フレーム分作るかを返す。画面の更新が何回/秒でもよい */
  protected pace(t: number, rate = 1): number {
    const dt = this.tickAt < 0 ? 1000 / 60 : Math.max(0, Math.min(250, t - this.tickAt));
    this.tickAt = t;
    this.clock += dt * PER_MS * rate;
    if (dt < 100) this.gap += (dt - this.gap) * 0.1;
    const lead = this.clock - this.head;
    // 60回/秒の画面では、1コマ1フレームに固定する(時刻の小さなゆれで 0 と 2 が交互に出ると、がたついて見える)
    this.locked = this.gap > 15.4 && this.gap < 18 && lead > 0.25 && lead < 2.25;
    return this.locked ? 1 : Math.max(0, Math.floor(lead));
  }

  /** 自分の入力を k フレーム分決める。0 のときは、押した瞬間だけ覚えておいて次に回す */
  protected commit(word: number, k: number, t: number): void {
    if (t - this.carryAt > CARRY) this.carry = 0;
    if (k === 0) {
      if (!isEdge(word, this.lastWord)) return;
      this.carry = merge(word & BUTTONS & ~this.lastWord, merge(this.carry, word & ~BUTTONS));
      this.carryAt = t;
      return;
    }
    // 画面が遅い端末では、1回の word が何フレーム分にもなる。一覧の番号も続けたままにする(間を空けると、1回押しただけで何度も押したことになる)
    for (let i = 0, w = merge(this.carry, word); i < k; i++, w = word) this.mine[this.head++ & MASK] = w;
    this.carry = 0;
    this.lastWord = word;
  }

  // ---- 確定した入力 ----

  protected rowAt(f: number): Row {
    return this.rows[f & MASK]!;
  }
  /** known 番の入力が確定した */
  protected learn(row: Row): void {
    const f = this.known++;
    this.rows[f & MASK] = row;
    if (f < this.frame && f < this.bad && differs(this.used[f & USED], row)) this.bad = f;
    if (this.alt !== null && f < this.altF && f < this.altBad && differs(this.altUsed[f & USED], row)) this.altBad = f;
  }

  /** 盤面を丸ごと入れ替える */
  protected adopt(f: number, w: W, crew: (Crew | null)[]): void {
    this.crew = crew;
    this.base = w;
    this.done = this.known = f;
    this.alt = null;
    this.altBad = NEVER;
    this.baseEv = [];
    this.pins = [];
    if (this.ready && this.frame > f && this.frame <= f + 60) this.bad = f; // 近ければ、計算し直しで滑らかにつなぐ
    else {
      this.world = this.prev = clone(w);
      this.frame = f;
      this.bad = NEVER;
      this.fxlog.clear();
    }
    this.ready = true;
    this.rec.start(f, w);
  }

  // ---- 計算 ----

  /** 確定した分を base に入れ、world を target まで進める */
  protected run(target: number): void {
    const t0 = this.cpu();
    const limit = Math.max(5, Math.min(60, Math.floor((this.bo.budget ?? 3) / this.stepMs)));
    const behind = this.known - this.done;
    let n = 0;
    let before: W | null = null; // base が T に追いつくときの、1つ前の盤面
    for (const most = behind > 8 ? limit * 4 : 8; this.done < this.known && n < most; n++) {
      if (this.done === target - 1 && this.frame < target - 1) before = clone(this.base);
      this.stepBase();
    }
    if (this.done < this.known) this.prev = this.world; // 大きく遅れている。追いつくまで見せる盤面は止める
    else {
      const T = Math.max(target, this.done, this.frame);
      if (this.bad < NEVER) n += this.rebuild(T, Math.max(3, limit - n - 1), before);
      for (; this.frame < T; n++) {
        if (this.frame === T - 1) {
          this.prev = this.world;
          this.world = clone(this.world);
        }
        const f = this.frame;
        const r = f < this.known ? this.rowAt(f) : this.guess(f);
        this.used[f & USED] = r.in;
        this.fxlog.at(f);
        this.step(this.world, r, this.fxlog.fx);
        this.frame++;
      }
    }
    this.lastSteps = n;
    this.totals.steps += n;
    if (n > 0) this.stepMs = Math.max(0.005, this.stepMs + ((this.cpu() - t0) / n - this.stepMs) * 0.08);
    this.fxlog.flush(this.frame, this.bo.fx, Math.min(this.known, this.bad), this.bo.wait);
  }

  private stepBase(): void {
    const f = this.done;
    const row = this.rowAt(f);
    if (f % this.every === 0) {
      const h = hashState(this.base);
      this.pins.push({ f, h, w: clone(this.base) });
      if (this.pins.length > 3) this.pins.shift();
      this.check(f, h);
      this.bo.onHash?.(f, h);
    }
    this.rec.push(this.base, row);
    if (f >= this.frame && f < this.bad) this.bad = f; // 見せている盤面より先へ進む
    const hot = f >= this.bad || f >= this.altBad;
    this.step(this.base, row, hot ? this.catcher(this.baseEv, f) : quiet);
    this.done++;
    if (row.cues) for (const q of row.cues) this.seatCue(q);
  }
  private seatCue(q: Cue): void {
    const c = this.crew;
    const old = c[q.seat];
    if (q.kind === 'join') c[q.seat] = { name: q.name!, look: q.look!, away: false };
    else if (q.kind === 'leave') c[q.seat] = null;
    else if (!old) return;
    else if (q.kind === 'away' || q.kind === 'back') old.away = q.kind === 'away';
    else if (q.kind === 'name') [old.name, old.look] = [q.name!, q.look!];
  }

  /** 外れた先読みを、base から計算し直す。1回で終わらなければ、次の tick に続ける。計算したフレーム数を返す */
  private rebuild(T: number, room: number, before: W | null): number {
    if (this.alt === null || this.altF < this.done) {
      this.alt = clone(this.base);
      this.altF = this.altAt = this.done;
      this.altFrom = this.bad;
      this.altBad = NEVER;
      this.altEv = [];
      this.totals.rebuilds++;
    }
    let n = 0;
    for (; this.altF < T - 1 && n < room; n++) {
      const f = this.altF++;
      const r = f < this.known ? this.rowAt(f) : this.guess(f);
      this.altUsed[f & USED] = r.in;
      this.step(this.alt, r, this.catcher(this.altEv, f));
    }
    this.totals.redone += n;
    if (this.altF < T - 1) return n;
    // 追いついた。入れ替える
    this.fxlog.rewind(this.altFrom);
    for (const list of [this.baseEv.filter((e) => e.f >= this.altFrom && e.f < this.altAt), this.altEv])
      for (const e of list) {
        this.fxlog.at(e.f);
        this.fxlog.fx(...e.v);
      }
    if (this.altF < T) this.prev = this.alt; // このあと1フレーム進めるときに決まる
    else if (this.frame < T) this.prev = this.frame === T - 1 ? this.world : (before ?? this.alt);
    this.world = this.alt;
    this.frame = this.altF;
    [this.used, this.altUsed] = [this.altUsed, this.used];
    this.bad = this.altBad;
    this.altBad = NEVER;
    this.alt = null;
    this.altEv = [];
    this.baseEv = this.baseEv.filter((e) => e.f >= this.bad);
    return n;
  }

  private guess(f: number): Row {
    return { in: [this.peek(0, f), this.peek(1, f), this.peek(2, f), this.peek(3, f)], cues: null };
  }
  private catcher(to: Ev[], f: number): Fx {
    return (...v) => void to.push({ f, v: v as Ev['v'] });
  }
  private step(w: W, r: Row, fx: Fx): void {
    try {
      this.bo.sim.step(w, r.in, fx, r.cues ?? NO_CUES);
    } catch (e) {
      // 外れた先読みの中だけで起きる例外もある。止めると1台だけ固まるので、知らせて続ける(全員が同じ所で起きるのでズレない)
      const key = String(e);
      if (this.errors.has(key)) return;
      this.errors.add(key);
      if (this.bo.onError) this.bo.onError(e);
      else console.error('[net] 盤面の計算で例外', e);
    }
  }
}
const quiet: Fx = () => {};

/** 覚えておいた入力 old に、今の入力 word を重ねる。両方のボタンが入り、指や番号は今のものが優先 */
function merge(old: number, word: number): number {
  const rest = word & ~BUTTONS;
  return ((old | word) & BUTTONS) | (rest || old & ~BUTTONS);
}
