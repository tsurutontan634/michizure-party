// 親の側の同期。4席ぶんの入力をそろえて「確定した入力」を作り、子に配る。
//
// 親は決して待たない: 子の入力が締め切り(DEADLINE フレーム)までに届かなければ、直前の押しっぱなしで埋めて確定する。
// 遅れて届いた入力は捨てずに、押した・離したの境目だけを残して、次の確定に順に入れる(遅い回線でも、押したことは必ず効く)。
import { SEATS } from '../core/types.ts';
import type { Cue, Look, Seat } from '../core/types.ts';
import { holdOn, isEdge } from '../core/pad.ts';
import { Board, RING } from './board.ts';
import type { BoardOptions, Crew } from './board.ts';
import { randomId } from './link.ts';
import type { NetLink, Route } from './link.ts';
import { decodeUp, encodeDown } from './packet.ts';
import type { Row, Up } from './packet.ts';
import { pack, unpack } from './record.ts';

/** この数のフレームまでは、子の入力が届くのを待ってから確定する(親の画面は待たずに先読みで進む) */
export const DEADLINE = 6;
/** 入力がこれだけ届かない席は、待たずに確定する(ミリ秒) */
const SILENT = 250;
/** 入力がこれだけ届かない席は「留守」にする(ミリ秒) */
export const AWAY = 1500;
/** 席に着いてから最初の入力が届くまでは、もう少し待つ */
const GRACE = 4000;
/** 留守がこれだけ続いた席は、満員のとき、新しく来た人に譲る */
const YIELD = 30000;
/** これより遅れた子には、入力の続きではなく盤面を丸ごと送る(フレーム) */
const FAR = 400;
/** 読み込み直した親が、子から盤面をもらうのを待つ時間 */
const RESUME = 8000;
const MASK = RING - 1;
const KEEP_HASH = 16;
/** 包みに新しい入力がなかった印 */
export const NOTHING = 999;

export interface Me {
  name: string;
  look: Look;
  /** 端末(タブ)ごとの札。同じ札の人は、同じ席に戻る */
  token: string;
}
export interface Peer {
  seat: Seat;
  name: string;
  look: Look;
  me: boolean;
  /** 線が切れているか、入力が届いていない。盤面の側では CPU が代わっている */
  away: boolean;
  /** 親との往復ミリ秒。親自身は 0 */
  rtt: number;
  /** 親との道。direct 直接 / relay 中継 / mqtt 細い道 / local 自分 / ? 不明か切れている */
  route: Route;
}
/** 入れない理由 */
export type Refusal = 'build' | 'full' | 'kicked' | 'twin' | 'closed';

export interface HostOptions<W> extends BoardOptions<W> {
  init(): W;
  build: string;
  me: Me;
  /** 前にこの部屋の親だった(読み込み直し)。子が持っている盤面をもらい、続きから始める */
  resume?: boolean;
  /** 締め切り(フレーム)。試験用 */
  deadline?: number;
}

/** 子が最初に送る挨拶 */
export interface Join extends Me {
  build: string;
  /** 前にいた席。なければ -1 */
  seat: number;
  /** 持っている盤面の系統と版。続きから話せるかを見る */
  ep: string;
  wid: number;
  ack: number;
}

/** 子1人(1ページ)との線 */
class Conn {
  readonly link: NetLink;
  seat: Seat | -1 = -1;
  /** 送った盤面の版 */
  wid = 0;
  /** その版を受け取って、入力を返し始めた */
  synced = false;
  sentAt = -1e9;
  /** 子が次に欲しがっている、確定した入力の番号 */
  ack = 0;
  /** 子の入力。top は次に欲しい番号 */
  readonly words = new Int32Array(RING);
  top = 0;
  last = 0;
  /** 締め切りの後に届いた入力のうち、まだ使っていないもの */
  late: number[] = [];
  /** 最後に新しい入力が届いた時刻 */
  freshAt = -1e9;
  joinedAt = 0;
  /** 届くのがいつも締め切りより遅い人は、待たない */
  slow = false;
  slowness = 0;
  mark: { time: number; at: number; early: number } | null = null;
  rtt = 0;
  downAt = 0;
  constructor(link: NetLink) {
    this.link = link;
  }
}

/** 名前と見た目は、指図に入って速い包みで配られる。長すぎる物や、形の違う物を入れさせない */
const cleanName = (v: unknown): string => String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, 16);
const cleanLook = (v: any): Look => (v && typeof v === 'object' && JSON.stringify(v).length < 200 ? v : { hat: 0, color: 0 });

interface Member {
  seat: Seat;
  name: string;
  look: Look;
  token: string;
  away: boolean;
  awayAt: number;
  conn: Conn | null;
}

export class HostBoard<W> extends Board<W> {
  override seat: Seat = 0;
  /** 名簿が変わった(だれかが入った、留守になった、往復時間が変わった、など) */
  onPeers: (() => void) | null = null;
  /** 子から send() で届いたもの */
  onMessage: ((seat: Seat, m: any) => void) | null = null;
  /** 調査用: 締め切りに間に合わず、見込みで埋めた入力の数(席ごと) */
  readonly filled = [0, 0, 0, 0];

  protected readonly o: HostOptions<W>;
  protected readonly members: (Member | null)[] = [null, null, null, null];
  private readonly conns = new Set<Conn>();
  private ep = randomId(10);
  private wid = 0;
  private cues: Omit<Cue, 'frame'>[] = [];
  private readonly hashes = new Map<number, number>();
  private readonly banned = new Set<string>();
  private perTick = 1;
  private listAt = 0;
  private list = '';
  // 読み込み直した親が、盤面をもらうまで
  private bornAt: number;
  private waiting: [Conn, Join][] = [];
  private found: { at: number; f: number; w: W; crew: (Crew | null)[] } | null = null;

  constructor(o: HostOptions<W>) {
    super(o);
    this.bornAt = this.now();
    o = { ...o, me: { ...o.me, name: cleanName(o.me.name) } };
    this.o = o;
    this.members[0] = { seat: 0, ...o.me, away: false, awayAt: 0, conn: null };
    if (!o.resume) this.begin();
  }
  private begin(): void {
    this.adopt(0, this.o.init(), [null, null, null, null]);
    this.clock = this.head = 0;
    this.cue('join', 0, { name: this.o.me.name, look: this.o.me.look });
  }

  // ---- 毎コマ ----

  /** 画面の更新のたびに呼ぶ(何回/秒でもよい)。word は今の自分の入力 */
  tick(word: number): void {
    const t = this.now();
    if (!this.ready && !this.recover(t)) return;
    const k = this.pace(t);
    if (k > 0) this.perTick += (k - this.perTick) * 0.1;
    this.commit(word, k, t);
    this.alpha = this.locked ? 1 : Math.min(1, Math.max(0, this.clock - this.head));
    this.watch(t);
    this.confirm(this.head, t);
    this.run(this.head);
    if (k > 0) for (const c of this.conns) this.post(c, t);
    this.tellList(t);
  }

  protected peek(s: number, f: number): number {
    if (s === 0) return this.mine[f & MASK];
    const m = this.members[s];
    if (!m || m.away) return 0;
    const c = m.conn;
    if (!c) return this.local(s);
    return f < c.top && c.late.length === 0 ? c.words[f & MASK] : holdOn(c.last);
  }
  /** 線のない席の入力(LocalParty が使う) */
  protected local(_seat: number): number {
    return 0;
  }

  /** そろった分と、締め切りを過ぎた分を確定する */
  private confirm(upto: number, t: number): void {
    const deadline = this.o.deadline ?? DEADLINE;
    for (; this.known < upto; ) {
      const f = this.known;
      if (upto - f <= deadline)
        for (const m of this.members) {
          const c = m?.conn;
          if (c && !m.away && c.top <= f && !c.slow && t - c.freshAt < SILENT) return;
        }
      const row = [0, 0, 0, 0];
      for (let s = 0; s < SEATS; s++) row[s] = this.take(s, f);
      const cues = this.cues.length > 0 ? this.cues.map((q) => ({ ...q, frame: f })) : null;
      this.cues = [];
      this.learn({ in: row, cues });
    }
  }
  private take(s: number, f: number): number {
    const m = this.members[s];
    const c = m?.conn;
    if (!c || m.away) return this.peek(s, f);
    if (c.top > f) {
      const w = c.words[f & MASK];
      if (c.late.length === 0) return (c.last = w);
      this.queue(c, w);
    } else this.filled[s]++;
    // 一覧の番号も、そのまま続ける。いちど消すと、遅れて届いた続きが、もう1回押したことになる
    return (c.last = c.late.length > 0 ? c.late.shift()! : c.last);
  }
  /** 遅れた入力を列に入れる。動かしているだけの途中の分は、最後の1つにまとめる */
  private queue(c: Conn, w: number): void {
    const q = c.late;
    const prev = q.length > 0 ? q[q.length - 1] : c.last;
    if (q.length > 0 && !isEdge(w, prev) && !isEdge(prev, q.length > 1 ? q[q.length - 2] : c.last)) q[q.length - 1] = w;
    else if (w !== prev) q.push(w);
    if (q.length > 12) q.shift();
  }

  /** 留守になった席、戻った席を見つける */
  private watch(t: number): void {
    for (const m of this.members) {
      if (!m || m.seat === 0) continue;
      const c = m.conn;
      if (!m.token && !c && this.isLocal(m.seat)) continue;
      const up = c !== null && c.link.state === 'open' && t - Math.max(c.freshAt, c.joinedAt + GRACE - AWAY) < AWAY;
      if (!m.away && !up) {
        if (!c && t < m.awayAt) continue; // 親が戻ったばかり。みんながつなぎ直すのを少し待つ
        m.away = true;
        m.awayAt = t;
        if (c) c.late = [];
        this.cue('away', m.seat);
      } else if (m.away && up && c.synced && t - c.freshAt < 200 && c.top > this.head - 30) {
        m.away = false;
        c.late = [];
        c.last = 0;
        this.cue('back', m.seat);
      }
    }
  }
  protected isLocal(_seat: number): boolean {
    return false;
  }

  protected cue(kind: Cue['kind'], seat: Seat, more: Partial<Cue> = {}): void {
    this.cues.push({ seat, kind, ...more });
    this.listAt = 0;
  }
  /** 好きな指図を、全員の盤面に同じフレームで届ける(sim.step の cues に kind 'order' で入る)。data は小さな JSON */
  order(data: unknown): void {
    if (JSON.stringify(data).length > 600) throw new Error('order のデータは JSON で600文字まで');
    this.cue('order', 0, { data });
  }
  /** 自分の名前か見た目を変える */
  setMe(p: Partial<Pick<Me, 'name' | 'look'>>): void {
    this.rename(this.members[0]!, p);
  }
  private rename(m: Member, p: Partial<Pick<Me, 'name' | 'look'>>): void {
    m.name = cleanName(p.name ?? m.name);
    m.look = cleanLook(p.look ?? m.look);
    this.cue('name', m.seat, { name: m.name, look: m.look });
  }

  // ---- 子との線 ----

  /** 子1人との線を加える。子の挨拶が届くと、席が決まる */
  add(link: NetLink): void {
    const c = new Conn(link);
    this.conns.add(c);
    link.onFast = (d) => this.onUp(c, d);
    link.onSafe = (s) => this.onSafe(c, s);
    link.onState = (s) => {
      if (s === 'closed') this.drop(c);
      this.listAt = 0;
    };
  }
  /** 線を外す。席は留守になる */
  private drop(c: Conn): void {
    this.conns.delete(c);
    c.link.onFast = c.link.onSafe = c.link.onState = null;
    const m = c.seat > 0 ? this.members[c.seat] : null;
    if (m?.conn === c) m.conn = null;
  }
  /** 席の人を外す。ban なら、同じ端末からは、もう入れない。false なら、席を空けるだけ(戻ってきたら、また入れる) */
  kick(seat: Seat, ban = true): void {
    const m = this.members[seat];
    if (!m || seat === 0) return;
    if (ban && m.token) this.banned.add(m.token);
    if (m.conn) this.refuse(m.conn, 'kicked');
    this.vacate(m);
  }
  private vacate(m: Member): void {
    this.members[m.seat] = null;
    this.cue('leave', m.seat);
  }
  /** 部屋を閉じる。子には「親が部屋を閉じた」と伝わる */
  close(): void {
    for (const c of [...this.conns]) this.refuse(c, 'closed');
  }
  private refuse(c: Conn, why: Refusal): void {
    c.link.sendSafe('N' + why);
    const link = c.link;
    this.drop(c);
    setTimeout(() => link.close(), 1500); // 理由が届いてから閉じる
  }
  /** 席に着いている人へ、好きなデータ(JSON)を送る。seat を省くと全員 */
  send(m: unknown, seat?: Seat): void {
    for (const c of this.conns) if (c.seat > 0 && (seat === undefined || c.seat === seat)) c.link.sendSafe('M' + JSON.stringify(m));
  }

  private onSafe(c: Conn, s: string): void {
    const kind = s[0];
    const m = c.seat > 0 ? this.members[c.seat] : null;
    if (kind === 'J') {
      const j = JSON.parse(s.slice(1)) as Join;
      this.onJoin(c, { ...j, name: cleanName(j.name), look: cleanLook(j.look), token: String(j.token) });
    }
    else if (kind === 'R') this.onWorld(s);
    else if (!m) return;
    else if (kind === 'C') this.rename(m, JSON.parse(s.slice(1)));
    else if (kind === 'M') this.onMessage?.(m.seat, JSON.parse(s.slice(1)));
    else if (kind === 'B') {
      this.vacate(m);
      this.drop(c);
      c.link.close();
    }
  }

  /** この札の人が入れるか(is は、札が本人のものかを答える)。入れないなら理由 */
  canJoin(is: (token: string) => boolean, build: string): Refusal | null {
    if (build !== this.o.build) return 'build';
    if ([...this.banned].some(is)) return 'kicked';
    if (!this.ready) return null;
    const t = this.now();
    return this.members.some((m) => !m || is(m.token) || (m.seat > 0 && !m.token && !m.conn && !this.isLocal(m.seat)) || (m.away && t - m.awayAt > YIELD)) ? null : 'full';
  }

  private onJoin(c: Conn, j: Join): void {
    const no = this.canJoin((x) => x === j.token, j.build);
    if (no) return this.refuse(c, no);
    if (!this.ready) {
      if (j.ep) c.link.sendSafe('Q'); // 盤面を持っていたら、ください
      this.waiting = this.waiting.filter((x) => x[0] !== c);
      this.waiting.push([c, j]);
      return;
    }
    const t = this.now();
    const all = this.members;
    let m = all.find((x) => x?.token === j.token) ?? null;
    if (m?.seat === 0) return this.refuse(c, 'twin'); // 親と同じ札(タブの複製)
    // 親が読み込み直した直後は、札の控えがない。前にいた席を言ってきた人を信じる
    if (!m && all[j.seat]?.token === '' && !all[j.seat]!.conn && !this.isLocal(j.seat)) m = all[j.seat];
    if (!m) {
      let s = all.indexOf(null);
      if (s < 0) {
        const old = all.filter((x) => x!.away && t - x!.awayAt > YIELD).sort((a, b) => a!.awayAt - b!.awayAt)[0];
        if (!old) return this.refuse(c, 'full');
        this.vacate(old);
        s = old.seat;
      }
      m = all[s] = { seat: s as Seat, name: j.name, look: j.look, token: j.token, away: false, awayAt: 0, conn: null };
      this.cue('join', m.seat, { name: j.name, look: j.look });
    } else if (m.name !== j.name || JSON.stringify(m.look) !== JSON.stringify(j.look)) this.rename(m, j);
    m.token = j.token;
    if (m.conn && m.conn !== c) this.refuse(m.conn, 'twin');
    m.conn = c;
    c.seat = m.seat;
    c.joinedAt = t;
    this.listAt = 0;
    if (j.ep === this.ep && c.synced && j.wid === c.wid && this.known - j.ack < FAR) c.link.sendSafe('Y'); // 途切れた所から、そのまま続ける
    else if (t - c.sentAt > 5000 || c.synced) this.sendWorld(c, t);
  }

  /** 確定した盤面を丸ごと送る。bad は、照合が食い違った盤面番号 */
  private sendWorld(c: Conn, t: number, bad = -1): void {
    this.wid = (this.wid % 255) + 1;
    c.wid = this.wid;
    c.ack = this.done;
    c.synced = false;
    c.sentAt = t;
    const pin = this.pins.find((p) => p.f === bad);
    c.link.sendSafe(`W${JSON.stringify({ seat: c.seat, ep: this.ep, wid: c.wid, f: this.done, crew: this.crew, bad })}\n${pack(this.base)}\n${pin ? pack(pin.w) : ''}`);
    c.link.sendSafe(this.listText());
  }

  private post(c: Conn, t: number): void {
    if (c.seat < 0 || c.wid === 0 || c.link.state !== 'open') return;
    const away = this.members[c.seat]?.away;
    if (away && t - c.downAt < 200 && t - c.freshAt > AWAY) return; // 留守の人には、ときどきだけ
    c.downAt = t;
    const rows: Row[] = [];
    const first = Math.max(c.ack, this.known - RING + 60);
    for (let f = first; f < this.known && rows.length < 127; f++) rows.push(this.rowAt(f));
    const k = c.mark;
    c.link.sendFast(encodeDown({ wid: c.wid, frame: this.head, time: k ? k.time : -1, held: k ? t - k.at : 0, early: k?.early ?? 0, ack: c.top, first, rows }));
  }

  private onUp(c: Conn, d: Uint8Array): void {
    const p = decodeUp(d);
    if (!p || p.wid !== c.wid || c.seat < 0) return;
    const t = this.now();
    c.synced = true;
    c.rtt = p.rtt;
    c.ack = Math.max(c.ack, Math.min(p.ack, this.known));
    // 遅れすぎた人(止まっていたページなど)には、盤面を送り直す
    if (this.known - c.ack > FAR && t - c.sentAt > 3000 && (!this.members[c.seat]?.away || t - c.sentAt > 6000)) return this.sendWorld(c, t);
    this.hear(c, p, t);
    if (p.hashFrame >= 0) {
      const h = this.hashes.get(p.hashFrame);
      if (h !== undefined && h !== p.hash && t - c.sentAt > 3000) {
        this.totals.desyncs++;
        this.sendWorld(c, t, p.hashFrame);
      }
    }
  }
  private hear(c: Conn, p: Up, t: number): void {
    const next = p.first + p.words.length;
    // 新しい入力のうち、いちばん古いものが、次に使う時より何フレーム早く届いたか
    const early = Math.round(Math.max(-500, Math.min(500, Math.max(c.top, p.first) + 1 - this.head - this.perTick)));
    if (!c.mark || ((p.time - c.mark.time) & 0xffff) < 0x8000) c.mark = { time: p.time, at: t, early: next > c.top ? early : NOTHING };
    if (next <= c.top || next > this.head + 500) return; // 先すぎる分は、輪からあふれるので受け取らない(子は early を見て直す)
    c.freshAt = t;
    c.slowness += ((early < 1 - (this.o.deadline ?? DEADLINE) ? 1 : 0) - c.slowness) * 0.1;
    c.slow = c.slowness > (c.slow ? 0.1 : 0.5);
    if (p.first > c.top) c.top = p.first; // 止まっていた間の分は無い
    for (let i = c.top - p.first; i < p.words.length; i++) {
      const w = p.words[i];
      c.words[c.top & MASK] = w;
      if (c.top < this.known) this.queue(c, w);
      c.top++;
    }
  }

  protected override check(f: number, h: number): void {
    this.hashes.set(f, h);
    for (const k of this.hashes.keys()) {
      if (this.hashes.size <= KEEP_HASH) break;
      this.hashes.delete(k);
    }
  }

  // ---- 名簿 ----

  get peers(): Peer[] {
    const out: Peer[] = [];
    for (const m of this.members)
      if (m) {
        const up = m.conn?.link.state === 'open';
        out.push({ seat: m.seat, name: m.name, look: m.look, me: m.seat === 0, away: m.away, rtt: up ? m.conn!.rtt : 0, route: m.seat === 0 || this.isLocal(m.seat) ? 'local' : up ? m.conn!.link.route : '?' });
      }
    return out;
  }
  private listText(): string {
    return 'P' + JSON.stringify(this.peers);
  }
  private tellList(t: number): void {
    if (t - this.listAt < 1000) return;
    this.listAt = t;
    const text = this.listText();
    if (text === this.list) return;
    this.list = text;
    for (const c of this.conns) if (c.seat > 0) c.link.sendSafe(text);
    this.onPeers?.();
  }

  // ---- 親の読み込み直し ----

  private onWorld(s: string): void {
    if (this.ready) return;
    const [head, text] = s.slice(1).split('\n');
    const { f, crew } = JSON.parse(head) as { f: number; crew: (Crew | null)[] };
    if (!this.found || f > this.found.f) this.found = { at: this.found?.at ?? this.now(), f, w: unpack<W>(text), crew };
  }
  /** まだ待ち合わせの場につながっていない。盤面をもらう待ち時間を、数え始めない */
  hold(): void {
    this.bornAt = this.now();
  }
  /** 盤面が用意できたら true */
  private recover(t: number): boolean {
    const g = this.found;
    if (g ? t - g.at < 500 : t - this.bornAt < RESUME) return false; // いちばん進んだ盤面を持つ人を、少しだけ待つ
    if (g) {
      this.adopt(g.f, g.w, g.crew);
      this.clock = this.head = g.f;
      g.crew.forEach((p, i) => {
        if (p && i > 0) this.members[i] = { ...p, seat: i as Seat, token: '', awayAt: p.away ? t : t + AWAY, conn: null };
      });
      const me = g.crew[0];
      if (me?.name !== this.o.me.name || JSON.stringify(me.look) !== JSON.stringify(this.o.me.look)) this.setMe(this.o.me);
    } else this.begin();
    const list = this.waiting;
    this.waiting = [];
    for (const [c, j] of list) if (this.conns.has(c)) this.onJoin(c, j);
    return true;
  }
}

export interface LocalOptions<W> extends Omit<HostOptions<W>, 'build' | 'resume' | 'me'> {
  me?: Partial<Me>;
  /** 2席目から先に座らせておく人(試験や、1台で何人分かを動かすとき)。省けば、盤面の側の CPU が動く */
  others?: Partial<Me>[];
}
/** 1台だけの盤面。通信のときと同じ形で使える */
export class LocalBoard<W> extends HostBoard<W> {
  private words: readonly number[] = [];
  private readonly count: number;
  constructor(o: LocalOptions<W>) {
    super({ ...o, build: '', me: { name: '', look: { hat: 0, color: 0 }, token: 'local', ...o.me } });
    this.count = 1 + (o.others?.length ?? 0);
    o.others?.forEach((p, i) => {
      const seat = (i + 1) as Seat;
      const who = { name: '', look: { hat: 0, color: 0 }, ...p };
      this.members[seat] = { seat, name: who.name, look: who.look, token: '', away: false, awayAt: 0, conn: null };
      this.cue('join', seat, { name: who.name, look: who.look });
    });
  }
  protected override isLocal(seat: number): boolean {
    return seat < this.count;
  }
  protected override local(seat: number): number {
    return this.words[seat] ?? 0;
  }
  /** 0席(自分)と、others の席の入力を順に渡す */
  override tick(...words: number[]): void {
    this.words = words;
    super.tick(words[0] ?? 0);
  }
}
