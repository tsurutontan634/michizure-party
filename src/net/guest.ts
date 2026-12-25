// 子の側の同期。自分の入力を親へ送り、親が配る「確定した入力」で盤面を進める。
//
// 時計
//   head  … 自分の入力の番号。親が使う時にちょうど間に合うよう、親より少し先を行く。どれだけ先かは、親が
//           「その入力は何フレーム早く(遅く)届いたか」を毎回教えてくれるので、それを見て速さを少しずつ変える
//   frame … 見せる盤面の番号。ふつうは head と同じ。回線が遅くて先読みが深くなりすぎるときは、head から少し遅らせる
//           (= 自分の入力が効くのを少し遅らせる代わりに、ほかの人の動きの見込み違いを減らす)
import type { Seat } from '../core/types.ts';
import { holdOn } from '../core/pad.ts';
import { Board, PER_MS, RING } from './board.ts';
import type { BoardOptions, Crew } from './board.ts';
import { NOTHING } from './host.ts';
import type { Join, Me, Peer, Refusal } from './host.ts';
import type { NetLink } from './link.ts';
import { decodeDown, encodeUp, MAX_ROWS } from './packet.ts';
import { diffState, pack, unpack } from './record.ts';

/** 確定していないフレームを、いくつまで先読みしてよいか */
export const MAX_AHEAD = 24;
/** 先読みがこれより深くなる分は、半分ほどを入力の遅れに回す */
const EASY = 11;
/** 親からの包みがこれだけ来なければ、時計を止める(ミリ秒) */
const FREEZE = 500;
/** 親の様子を見る試料の数(1秒に60ほど) */
const SAMPLES = 128;
const MASK = RING - 1;

export interface GuestOptions<W> extends BoardOptions<W> {
  link: NetLink;
  build: string;
  me: Me;
  /** 前にいた席(読み込み直した親に伝える)。なければ -1 */
  lastSeat?: number;
}

export class GuestBoard<W> extends Board<W> {
  /** 席や名簿が変わった、入れなかった */
  onChange: (() => void) | null = null;
  /** 親から send() で届いたもの */
  onMessage: ((m: any) => void) | null = null;
  /** 入れなかった理由。入れたら null */
  refused: Refusal | null = null;
  peers: Peer[] = [];
  /** 自分の入力が効くまでのフレーム数。近い回線なら 0 */
  delay = 0;
  /** 親との往復ミリ秒 */
  rtt = 0;

  private readonly o: GuestOptions<W>;
  private ep = '';
  private wid = 0;
  /** 親がまだ受け取っていないかもしれない、いちばん古い自分の入力 */
  private sendFrom = 0;
  private last: readonly number[] = [0, 0, 0, 0];
  private downAt = -1e9;
  private frozen = false;
  private hashFrame = -1;
  private hash = 0;
  private joinAt = -1e9;
  private sentAt = -1e9;
  // 時計合わせ。marks は、送った時刻と、その時の時計のずれ
  private readonly marks: { time: number; o: number }[] = [];
  private zs: number[] = [];
  private zAt = 0;
  private z = 0;
  private lastMark = -1;
  private settle = 0;
  private need = 0;
  private delayAt = 0;

  constructor(o: GuestOptions<W>) {
    super(o);
    this.o = o;
    const l = o.link;
    l.onFast = (d) => this.onDown(d);
    l.onSafe = (s) => this.onSafe(s);
    l.onState = (s) => s === 'open' && this.join();
    if (l.state === 'open') this.join();
  }
  destroy(): void {
    const l = this.o.link;
    l.onFast = l.onSafe = l.onState = null;
  }

  /** 親の盤面が進んでいない(親のページが止まっている、線が切れた) */
  get stale(): boolean {
    return this.ready && this.now() - this.downAt > 1500;
  }

  // ---- 挨拶 ----

  private join(): void {
    if (this.refused) return;
    this.joinAt = this.now();
    const j: Join = { ...this.o.me, build: this.o.build, seat: this.seat >= 0 ? this.seat : (this.o.lastSeat ?? -1), ep: this.ep, wid: this.wid, ack: this.known };
    this.o.link.sendSafe('J' + JSON.stringify(j));
  }
  setMe(p: Partial<Pick<Me, 'name' | 'look'>>): void {
    Object.assign(this.o.me, p);
    if (this.ready) this.o.link.sendSafe('C' + JSON.stringify(p));
  }
  send(m: unknown): void {
    this.o.link.sendSafe('M' + JSON.stringify(m));
  }
  /** 出ていくと知らせる。席は空く */
  bye(): void {
    this.o.link.sendSafe('B');
  }

  private onSafe(s: string): void {
    const kind = s[0];
    if (kind === 'W') this.onWorld(s);
    else if (kind === 'P') {
      const list = JSON.parse(s.slice(1)) as Peer[];
      this.peers = list.map((p) => ({ ...p, me: p.seat === this.seat }));
      this.onChange?.();
    } else if (kind === 'M') this.onMessage?.(JSON.parse(s.slice(1)));
    else if (kind === 'N') {
      this.refused = s.slice(1) as Refusal;
      this.onChange?.();
    } else if (kind === 'Q' && this.ready) {
      // 読み込み直した親へ、確定した盤面を渡す
      this.o.link.sendSafe(`R${JSON.stringify({ f: this.done, crew: this.crew })}\n${pack(this.base)}`);
    }
  }
  private onWorld(s: string): void {
    const [head, text, proof] = s.slice(1).split('\n');
    const h = JSON.parse(head) as { seat: Seat; ep: string; wid: number; f: number; crew: (Crew | null)[]; bad: number };
    if (h.bad >= 0) {
      const pin = this.pins.find((p) => p.f === h.bad);
      this.totals.desyncs++;
      const d = { frame: h.bad, diff: pin && proof ? diffState(pin.w, unpack(proof)) : [], record: this.record() };
      if (this.bo.onDesync) this.bo.onDesync(d);
      else console.warn(`[net] ${h.bad} フレーム目の盤面がズレていたので直した(自分 / 親)`, d.diff);
    }
    const again = this.ready;
    this.seat = h.seat;
    this.ep = h.ep;
    this.wid = h.wid;
    this.adopt(h.f, unpack<W>(text), h.crew);
    this.last = [0, 0, 0, 0];
    this.hashFrame = -1;
    this.downAt = this.now();
    if (this.head > h.f + 200) this.head = 0; // 親が、もっと前から始め直した
    if (!again || this.head < h.f) this.restart(h.f);
    this.onChange?.();
  }

  // ---- 時計 ----

  /** 時計を合わせ直す。from は、もう確定している番号 */
  private restart(from: number): void {
    // 往復ぶん先へ行けば、ほぼ間に合う。細かいずれは、親からの知らせで直す
    const lead = Math.ceil(Math.max(this.rtt, this.o.link.rtt) * PER_MS) + 2;
    const w = this.head > 0 ? holdOn(this.mine[(this.head - 1) & MASK]) : 0;
    const to = Math.max(this.head, from + lead);
    for (let f = Math.max(this.head, to - RING); f < to; f++) this.mine[f & MASK] = w;
    this.clock = this.head = to;
    this.sendFrom = to;
    this.zs = [];
    this.settle = this.now() + 1500;
    this.need = lead;
  }

  /** 時計の進む速さ(1 が等速) */
  private rate(t: number): number {
    if (t - this.downAt > FREEZE) {
      this.frozen = true;
      return 0;
    }
    if (this.frozen) {
      this.frozen = false; // 止まっていたのは親かもしれない。前に見た様子は当てにしない
      this.zs = [];
      this.settle = t + 1500;
    }
    if (this.zs.length < 6) return 1;
    if (t - this.zAt > 80) {
      this.zAt = t;
      const v = this.zs.slice().sort((a, b) => a - b);
      this.z = v[Math.floor(v.length * 0.2)];
    }
    // 今の時計のままなら、入力が何フレーム早く届くか。遅い方から2割の所が、ちょうど間に合うようにする(それより遅れた分は、親の締め切りが吸収する)
    const err = -(this.z + this.clock - t * PER_MS);
    const size = Math.abs(err);
    if (size > 25 || (t < this.settle && size > 1.5)) {
      // 大きく外れているのは、入った直後か、長く止まっていたとき。待っていると遊べないので、一度で合わせる
      if (err > 0) {
        const to = this.head + Math.round(err);
        if (err > 100) this.restart(to);
        else {
          const w = this.head > 0 ? holdOn(this.mine[(this.head - 1) & MASK]) : 0;
          while (this.head < to) this.mine[this.head++ & MASK] = w;
          this.clock += Math.round(err);
        }
        return 1;
      }
      if (err < -200) {
        this.head = 0; // 先へ行きすぎて、親が受け取ってくれない
        this.restart(this.known);
        return 1;
      }
      return t < this.settle ? 0.3 : 0.75;
    }
    const most = size > 6 ? 0.15 : 0.05;
    return 1 + Math.max(-most, Math.min(most, err * 0.04));
  }

  /** 画面の更新のたびに呼ぶ(何回/秒でもよい)。word は今の自分の入力 */
  tick(word: number): void {
    const t = this.now();
    if (!this.ready) {
      if (this.o.link.state === 'open' && t - this.joinAt > 3000) this.join();
      return;
    }
    if (this.head < this.known && !this.frozen) this.restart(this.known); // 親はもう先へ行った
    const k = this.pace(t, this.rate(t));
    this.commit(word, k, t);

    this.need += (this.head - this.known - this.need) * 0.05;
    if (t - this.delayAt > 250) {
      this.delayAt = t;
      const want = Math.max(0, (this.need - EASY) * 0.6, this.need - MAX_AHEAD + 6);
      const gap = want - this.delay;
      if (Math.abs(gap) > 0.8) this.delay += Math.abs(gap) > 6 ? Math.round(gap / 2) : Math.sign(gap);
    }
    // 見せる盤面は、滑らかに進むことを優先する。離れすぎたときだけ飛ぶ
    const goal = Math.max(this.frame, Math.min(this.head - this.delay, this.known + MAX_AHEAD));
    const room = goal - this.frame;
    const target = room > 40 ? goal : this.frame + Math.min(room, k + 1);
    this.alpha = this.locked ? 1 : Math.min(1, Math.max(0, this.clock - this.head));
    this.run(target);
    if (this.o.link.state === 'open' && (k > 0 || t - this.sentAt > 50)) this.post(t);
  }

  protected peek(s: number, f: number): number {
    if (s === this.seat) return f < this.head ? this.mine[f & MASK] : this.head > 0 ? holdOn(this.mine[(this.head - 1) & MASK]) : 0;
    return holdOn(this.last[s]);
  }
  protected override check(f: number, h: number): void {
    this.hashFrame = f;
    this.hash = h;
  }

  // ---- 包み ----

  private post(t: number): void {
    this.sentAt = t;
    if (this.head - this.sendFrom > MAX_ROWS) this.sendFrom = this.head - 60; // 長く届いていない。古い分は、もう間に合わない
    const words: number[] = [];
    for (let f = this.sendFrom; f < this.head; f++) words.push(this.mine[f & MASK]);
    const time = Math.round(t) & 0xffff;
    this.marks.push({ time, o: this.clock - t * PER_MS });
    if (this.marks.length > 200) this.marks.splice(0, 100);
    this.o.link.sendFast(encodeUp({ wid: this.wid, time, rtt: this.rtt, ack: this.known, first: this.sendFrom, words, hashFrame: this.hashFrame, hash: this.hash }));
  }

  private onDown(d: Uint8Array): void {
    if (!this.ready) return;
    const p = decodeDown(d);
    if (!p || p.wid !== this.wid) return;
    const t = this.now();
    this.downAt = t;
    if (p.ack <= this.head && p.ack > this.sendFrom) this.sendFrom = p.ack;
    // 画面が消えている間も包みは届く。計算が追いつかないほどためても、盤面をもらい直す方が早い
    for (let i = this.known - p.first; i >= 0 && i < p.rows.length && this.known - this.done < 500; i++) {
      this.last = p.rows[i].in;
      this.learn(p.rows[i]);
    }
    if (p.time < 0) return;
    const rtt = (Math.round(t) - p.time - p.held) & 0xffff;
    if (rtt < 8000) this.rtt = this.rtt === 0 ? rtt : this.rtt + (rtt - this.rtt) * 0.1;
    if (p.time === this.lastMark || p.early === NOTHING) return;
    this.lastMark = p.time;
    for (let i = this.marks.length - 1; i >= 0; i--)
      if (this.marks[i].time === p.time) {
        this.zs.push(p.early - this.marks[i].o);
        if (this.zs.length > SAMPLES) this.zs.shift();
        break;
      }
  }
}
