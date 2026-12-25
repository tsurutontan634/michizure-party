// 画面から使う入口。部屋を作る(親)・入る(子)・遊ぶ・切れたら戻る、の全部。使い方は README.md。
//
// つながるまで
//   1. 親は、合言葉2つ(数字4桁と、リンクの長い合言葉)で、待ち合わせの場にずっといる(signal.ts)。
//   2. 子は「hi」を出し、親は「yo」で返す(満員や版違いなら、ここで理由を返す)。
//   3. 子が申し出(offer)を出し、親が返事(answer)をして、WebRTC の直接の線が開く。
//      しばらく開かなければ、公開の MQTT を通す細い道(relay.ts)で先に始め、直接の線は裏で試し続ける。
//   4. 線が開いたら、その上で席を決め、盤面を渡す(host.ts / guest.ts)。
// 切れたら 2 からやり直す。手紙はどれも失われうるので、子は、つながるまで「hi」を出し続ける。
import type { Look, Seat } from '../core/types.ts';
import type { BoardOptions } from './board.ts';
import { GuestBoard } from './guest.ts';
import { HostBoard, LocalBoard } from './host.ts';
import type { Me, Peer, Refusal } from './host.ts';
import { randomId } from './link.ts';
import type { Line, Route } from './link.ts';
import { sha256 } from './mqtt.ts';
import { ThinGuest, ThinHost } from './relay.ts';
import type { ThinLine } from './relay.ts';
import { ICE_SERVERS, RtcLink, Wire } from './rtc.ts';
import { BROKERS, Meet } from './signal.ts';
import type { Letter, MeetOptions } from './signal.ts';
import { recall, savedRoom, write } from './token.ts';
import type { Memory } from './token.ts';

export { savedRoom } from './token.ts';
export type { Peer } from './host.ts';

export type PartyState =
  | 'idle' // まだ始めていない、または出た
  | 'open' // 親: 部屋が開いている。1人でも盤面は動く
  | 'waiting' // 子: 親を探している
  | 'connecting' // 子: 親が見つかって、つないでいる
  | 'connected' // 子: つながって、盤面が動いている
  | 'lost' // 子: 切れた、または親が止まっている。戻れば自動で connected になる
  | 'failed'; // 入れない。reason を見る

export type PartyReason =
  | ''
  | 'signal' // 待ち合わせの場につながらない(裏で試し続ける。親は、つながるまで新しい人が入れない)
  | 'nohost' // その合言葉の部屋が見つからない(裏で探し続ける)
  | 'ice' // 親は見つかったが、直接の道も代わりの道もつながらない(裏で試し続ける)
  | 'host' // 親がいなくなった、または親の画面が止まっている。戻るのを待っている
  | 'net' // 自分の回線が切れた。つなぎ直している
  | 'webrtc' // このブラウザでは使えない
  | Refusal; // build 版が違う / full 満員 / kicked 外された / twin 別の画面で開いた / closed 親が部屋を閉じた

/** そのまま画面に出せる説明。1行に収まる長さにしておく */
const TEXT: Record<PartyReason, string> = {
  '': '',
  signal: '待ち合わせの場所につながりません。接続を確かめてください',
  nohost: 'その部屋が見つかりません。合言葉を確かめてください',
  ice: '回線がつながりません。みんなで同じ Wi-Fi にすると、つながりやすくなります',
  host: '親が戻るのを待っています',
  net: '通信が途切れました。つなぎ直しています',
  webrtc: 'このブラウザでは通信できません。Safari か Chrome で開いてください',
  build: 'ゲームが新しくなっています。ページを読み込み直してください',
  full: '満員です(4人まで)',
  kicked: 'この部屋には入れません',
  twin: '別の画面で、同じ席に入りました',
  closed: '親が部屋を閉じました',
};

export interface PartyOptions<W> extends BoardOptions<W> {
  /** 部屋を作る人か */
  host: boolean;
  /**
   * 子: 数字4桁か、リンクの長い合言葉(hashToCode の結果)。
   * 親: ふつうは省く(新しい部屋)。savedRoom() の key を渡すと、前の部屋を続きから開き直す
   */
  code?: string;
  /** 版。違う人とは一緒に遊べない */
  build: string;
  me: { name: string; look: Look; token?: string };
  /** 最初の盤面。親だけが呼ぶ */
  init(): W;
  /** 待ち合わせの接続先。省くと、URL の ?signal= と ?mqtt= か、公開サーバー */
  server?: string;
  brokers?: string[];
  ice?: RTCIceServer[];
  /** 試験用: 直接の道を使わない / 通信部品の差し替え / 記憶の置き場 */
  noDirect?: boolean;
  makeMeet?: (o: MeetOptions) => Meet;
  makeWire?: () => Wire;
  memory?: Memory;
}

// ---- 合言葉と URL ----

/** location.hash → 合言葉(長い方でも、数字4桁でもよい)。入っていなければ null */
export function hashToCode(hash: string): string | null {
  return /(?:^#?|&)r=(\d{4}|[a-z0-9]{12})(?:&|$)/i.exec(hash)?.[1].toLowerCase() ?? null;
}
export const codeToHash = (code: string): string => '#r=' + code;
export const validCode = (code: string): boolean => /^(\d{4}|[a-z0-9]{12})$/.test(code);
const randomDigits = (): string => String(crypto.getRandomValues(new Uint32Array(1))[0] % 10000).padStart(4, '0');
const tidOf = (token: string): string => sha256('席 ' + token).slice(0, 16);

// ---- 時間 ----

/** 親を呼ぶ間隔 */
const CALL = 2000;
/** 申し出に返事がないとき、出し直すまで */
const RESEND = 2500;
/** 1回のつなぎかけを諦めるまで */
const DIAL_LIMIT = 12000;
/** 直接の線がこれだけ開かなければ、細い道も試す */
const THIN_AFTER = 4000;
/** 細い道でつながっている間、直接の線を試し直す間隔(だんだん延ばす) */
const RETRY = [5000, 15000, 30000, 60000];
/** 呼んでも返事がないとき、「親がいない」と画面に知らせるまで */
const NO_ANSWER = 9000;
/** 待ち合わせの場につながらないまま、画面に知らせるまで */
const NO_SIGNAL = 15000;
/** 親: 切れた子の線を片付けるまで */
const GONE = 60000;
/** 親: 同時に相手をするページの数 */
const CROWD = 12;

interface Dial {
  id: string;
  wire: Wire;
  at: number;
  said: number;
  answered: boolean;
}
/** 親から見た、子1ページ */
interface Guest {
  link: RtcLink | null;
  dial: Dial | null;
  meet: Meet;
  goneAt: number;
}

export class Party<W> {
  state: PartyState = 'idle';
  reason: PartyReason = '';
  /** 数字4桁(手で打つ用)。子がリンクから入ったときは、つながるまで空。ほかの部屋と重なると、変わることがある */
  digits = '';
  /** リンクの長い合言葉。子が数字で入ったときは、つながるまで空 */
  key = '';
  readonly host: boolean;
  /** 相手の send() で届いたもの。seat は送った人(子に届くのは、いつも親の 0 から) */
  onMessage: ((m: any, seat: Seat) => void) | null = null;

  private readonly o: PartyOptions<W>;
  private readonly inst = randomId(12);
  private readonly fans = new Set<(p: Party<W>) => void>();
  private me: Me;
  private memory: Memory | null = null;
  private board: HostBoard<W> | GuestBoard<W> | null = null;
  private meets: Meet[] = [];
  private timer: ReturnType<typeof setInterval> | undefined;
  private startedAt = 0;
  private upAt = 0;
  private downAt = 0;
  private ended: PartyReason = '';
  private over = false;
  // 親
  private readonly guests = new Map<string, Guest>();
  private readonly rid = randomId(20);
  private thinHost: ThinHost | null = null;
  // 子
  private link: RtcLink | null = null;
  private dial: Dial | null = null;
  private thin: ThinGuest | null = null;
  private thinId = '';
  private wasOpen = false;
  private calledAt = 0;
  /** 返事の来ていない「hi」を、最初に出した時刻。0 なら、返事が来ている */
  private unanswered = 0;
  /** つながっていない間に、親から最初に返事が来た時刻 */
  private metAt = 0;
  private fails = 0;
  private tries = 0;
  private retryAt = 0;
  private stray: Letter[] = [];
  private busy = false;

  constructor(o: PartyOptions<W>) {
    if (!o.host && !validCode(o.code ?? '')) throw new Error('合言葉は、数字4桁かリンクの12文字');
    this.o = o;
    this.host = o.host;
    this.me = { token: '', ...o.me };
  }

  // ---- 遊ぶ側から見る所 ----

  /** 盤面があるか。false の間は world と prev を読まない */
  get ready(): boolean {
    return this.board?.ready ?? false;
  }
  get world(): W {
    return this.board!.world;
  }
  get prev(): W {
    return this.board!.prev;
  }
  get frame(): number {
    return this.board?.frame ?? 0;
  }
  /** 盤面の新しい方から何フレームが、まだ変わるかもしれない先読みか */
  get ahead(): number {
    return this.board?.ahead ?? 0;
  }
  /** prev から world への補間 0〜1 */
  get alpha(): number {
    return this.board?.alpha ?? 1;
  }
  /** 自分の席。まだ決まっていなければ -1 */
  get seat(): Seat | -1 {
    return this.board?.seat ?? -1;
  }
  get peers(): Peer[] {
    return this.board?.peers ?? [];
  }
  /** 親との道と往復ミリ秒(親では local と 0) */
  get route(): Route {
    return this.host ? 'local' : this.link?.state === 'open' ? this.link.route : '?';
  }
  get rtt(): number {
    return this.board instanceof GuestBoard ? Math.round(this.board.rtt) : 0;
  }
  /** 今の状態の、画面に出せる説明。なければ空 */
  get message(): string {
    return TEXT[this.reason];
  }
  /** 盤面の計算係そのもの(調査用: totals record() lastSteps など) */
  get core(): HostBoard<W> | GuestBoard<W> | null {
    return this.board;
  }
  /** 状態・名簿・合言葉が変わるたびに呼ばれる関数を足す。戻り値を呼ぶと外れる */
  subscribe(fn: (p: Party<W>) => void): () => void {
    this.fans.add(fn);
    return () => this.fans.delete(fn);
  }

  /** 画面の更新のたびに呼ぶ(何回/秒でもよい。盤面は1秒に60フレーム進む)。word は今の自分の入力 */
  tick(word: number): void {
    this.board?.tick(word);
  }

  /** 親だけ: 好きな指図を、全員の盤面に同じフレームで届ける(sim.step の cues に、kind 'order' で入る) */
  order(data: unknown): void {
    if (this.board instanceof HostBoard && this.board.ready) this.board.order(data);
  }
  /** 盤面とは関係のないデータ(JSON)を送る。順番どおり届く。子からは親へ、親からは全員か、席 to の人へ */
  send(m: unknown, to?: Seat): void {
    if (this.board instanceof HostBoard) this.board.send(m, to);
    else this.board?.send(m);
  }
  /** 名前か見た目を変える。盤面には、kind 'name' の指図で届く */
  setMe(p: { name?: string; look?: Look }): void {
    Object.assign(this.me, p);
    this.board?.setMe(p);
  }
  /** 親だけ: その席の人を外す。同じ端末からは、もう入れない(ban を false にすると、席を空けるだけ) */
  kick(seat: Seat, ban = true): void {
    if (this.board instanceof HostBoard) this.board.kick(seat, ban);
  }

  // ---- 始める・終わる ----

  start(): void {
    if (this.timer !== undefined || this.over) return;
    this.startedAt = this.downAt = Date.now();
    this.timer = setInterval(() => this.pulse(), 500);
    if (!this.host) this.set('waiting');
    if (this.o.memory) this.enter(this.o.memory);
    else if (this.o.me.token) this.enter({ token: this.o.me.token });
    else void recall().then((m) => !this.over && this.enter(m));
  }

  private enter(m: Memory): void {
    this.memory = m;
    this.me.token = m.token;
    const code = this.o.code ?? '';
    const old = m.room && (code === m.room.key || code === m.room.digits) ? m.room : null;
    const { o, me } = this;
    if (typeof RTCPeerConnection === 'undefined' && !o.makeWire && !this.brokers.length) {
      this.ended = 'webrtc';
      return this.update();
    }
    if (this.host && code && !old) {
      this.ended = 'twin'; // タブの複製。元のタブが、まだ部屋を開いている
      return this.update();
    }
    if (this.host) {
      this.key = code || randomId(12);
      this.digits = old?.digits || randomDigits();
      const b = new HostBoard<W>({ ...o, me, resume: !!old?.host && old.guests });
      b.onPeers = () => this.tell();
      b.onMessage = (seat, x) => this.onMessage?.(x, seat);
      this.board = b;
      this.meets = [this.meet(this.key), this.meet(this.digits)];
      this.save(old?.guests ?? false);
    } else {
      if (code.length === 4) this.digits = code;
      else this.key = code;
      const link = (this.link = new RtcLink());
      const b = new GuestBoard<W>({ ...o, me, link, lastSeat: old?.seat ?? -1 });
      b.onChange = () => this.onSeat(b);
      b.onMessage = (x) => (x?.$room ? this.onRoom(x.$room) : this.onMessage?.(x, 0));
      link.onChange = () => this.onLink();
      this.board = b;
      this.meets = [this.meet(code)];
    }
    globalThis.addEventListener?.('pagehide', this.hide);
    globalThis.addEventListener?.('pageshow', this.wake);
    globalThis.document?.addEventListener?.('visibilitychange', this.wake);
    this.update();
  }

  /** 部屋を出る(親なら、部屋を閉じる)。この後は使えない */
  leave(): void {
    if (this.over) return;
    if (this.board instanceof HostBoard) this.board.close();
    else this.board?.bye();
    this.forgetRoom();
    this.end();
    this.set('idle');
  }
  /** もう戻れない部屋を、記憶から消す */
  private forgetRoom(): void {
    if (!this.memory?.room) return;
    delete this.memory.room;
    if (!this.o.memory) write(this.memory);
  }
  private end(): void {
    this.over = true;
    clearInterval(this.timer);
    globalThis.removeEventListener?.('pagehide', this.hide);
    globalThis.removeEventListener?.('pageshow', this.wake);
    globalThis.document?.removeEventListener?.('visibilitychange', this.wake);
    for (const m of this.meets) m.close();
    this.meets = [];
    this.forget(this.dial);
    for (const g of this.guests.values()) g.dial?.wire.close();
    // 「出ます」や「断る理由」が届くのを待ってから閉じる
    setTimeout(() => {
      this.link?.close();
      this.thin?.close();
      this.thinHost?.close();
      for (const g of this.guests.values()) g.link?.close();
    }, 1500);
  }

  /** ページが消える。黙って消えると、相手が気づくまで数秒かかる */
  private readonly hide = (): void => {
    this.link?.drop('net');
    for (const g of this.guests.values()) g.link?.drop('net');
  };
  /** 画面が戻った。待ち合わせの路も、止まっている間に切れているかもしれない */
  private readonly wake = (): void => {
    if (globalThis.document?.visibilityState === 'hidden') return;
    for (const m of this.meets) m.nudge();
    this.calledAt = 0;
    this.pulse();
  };

  private get brokers(): string[] {
    if (this.o.brokers) return this.o.brokers;
    const url = new URLSearchParams(globalThis.location?.search ?? '');
    const one = url.get('mqtt');
    // 待ち合わせの接続先を差し替えた試験のときに、公開のブローカーへ出ていかないように
    return one ? [one] : (this.o.server ?? url.get('signal')) ? [] : BROKERS;
  }
  private meet(room: string): Meet {
    const url = new URLSearchParams(globalThis.location?.search ?? '');
    const options: MeetOptions = { room, host: this.host, me: this.inst, token: this.me.token, server: this.o.server ?? url.get('signal') ?? undefined, brokers: this.brokers };
    const m = this.o.makeMeet ? this.o.makeMeet(options) : new Meet(options);
    m.onLetter = (l) => (this.host ? this.hostRead(m, l) : this.guestRead(m, l));
    m.onChange = () => {
      if (!this.meets.includes(m) && this.meets.length > 0) return;
      if (this.isUp) this.upAt ||= Date.now();
      else [this.upAt, this.downAt] = [0, Date.now()];
      this.calledAt = 0;
      this.pulse();
    };
    m.onTaken = () => {
      // 数字4桁は、よその部屋と重なることがある。別の数字にする(長い合言葉は、読み込み直す前の自分なので待てばよい)
      if (!this.host || room !== this.digits) return;
      m.close();
      this.digits = randomDigits();
      this.meets[1] = this.meet(this.digits);
      this.save();
      this.tell();
    };
    return m;
  }
  private get isUp(): boolean {
    return this.meets.some((m) => m.up);
  }
  private save(guests = this.memory?.room?.guests ?? false): void {
    const m = this.memory;
    if (!m) return;
    m.room = { key: this.key, digits: this.digits, host: this.host, guests, seat: this.seat, at: Date.now() };
    if (!this.o.memory) write(m);
  }

  // ---- 状態 ----

  private set(state: PartyState, reason: PartyReason = ''): void {
    if (this.state === state && this.reason === reason) return;
    this.state = state;
    this.reason = reason;
    this.tell();
  }
  private tell(): void {
    for (const f of [...this.fans]) f(this);
  }
  private update(): void {
    if (this.over) return;
    if (this.ended) return this.set('failed', this.ended);
    const t = Date.now();
    const noSignal = !this.isUp && t - this.downAt > NO_SIGNAL;
    if (this.host) return this.set('open', noSignal ? 'signal' : '');
    const b = this.board as GuestBoard<W> | null;
    const open = this.link?.state === 'open';
    const alone = this.unanswered > 0 && t - this.unanswered > NO_ANSWER;
    if (b?.ready) {
      if (open) this.set(b.stale ? 'lost' : 'connected', b.stale ? 'host' : '');
      else this.set('lost', alone || (this.link!.cause === 'left' && this.unanswered > 0) ? 'host' : 'net');
    } else if (open) this.set('connecting');
    else if (noSignal) this.set('failed', 'signal');
    else if (alone) this.set('failed', 'nohost');
    else if (this.fails >= 3) this.set('failed', 'ice');
    else this.set(this.metAt > 0 ? 'connecting' : 'waiting');
  }

  private pulse(): void {
    if (this.over || !this.board || this.ended) return;
    if (this.host) this.hostPulse(Date.now());
    else this.guestPulse(Date.now());
    this.update();
  }

  // ---- つなぎかけ(親と子で共通) ----

  private newDial(id: string, meet: Meet, to: string, dead: (d: Dial) => void, open: (d: Dial) => void): Dial {
    const wire = this.o.makeWire ? this.o.makeWire() : new Wire(this.o.ice ?? ICE_SERVERS);
    const d: Dial = { id, wire, at: Date.now(), said: 0, answered: false };
    wire.onDead = () => dead(d);
    wire.onOpen = () => open(d);
    wire.onIce = (list) => meet.send(to, 'ice', { dial: id, list });
    return d;
  }
  private keepStray(l: Letter): void {
    if (this.stray.push(l) > 30) this.stray.shift();
  }
  private useStray(d: Dial): void {
    for (const s of this.stray) if (s.dial === d.id) d.wire.addIce(s.list);
    this.stray = this.stray.filter((s) => s.dial !== d.id);
  }

  // ---- 親 ----

  private hostRead(meet: Meet, l: Letter): void {
    const b = this.board as HostBoard<W>;
    const inst = l.from;
    if (l.k === 'hi') {
      const no = b.canJoin((token) => token !== '' && tidOf(token) === l.tid, String(l.build));
      meet.send(inst, 'yo', { inst: this.inst, thin: this.rid, no });
      return;
    }
    let g = this.guests.get(inst);
    if (!g) {
      if (l.k === 'ice') return this.keepStray(l);
      if (this.guests.size >= CROWD) return;
      g = { link: null, dial: null, meet, goneAt: Date.now() };
      this.guests.set(inst, g);
    }
    g.meet = meet;
    if (l.k === 'offer') void this.onOffer(inst, g, l);
    else if (l.k === 'ice' && Array.isArray(l.list)) {
      if (g.dial?.id === l.dial) g.dial!.wire.addIce(l.list);
      else this.keepStray(l);
    } else if (l.k === 'thin') this.openThin();
  }
  private async onOffer(inst: string, g: Guest, l: Letter): Promise<void> {
    if (this.o.noDirect) return;
    const say = (d: Dial): void => {
      if (g.dial !== d || !d.wire.sdp) return;
      d.said = Date.now();
      g.meet.send(inst, 'answer', { dial: d.id, sdp: d.wire.sdp });
    };
    if (g.dial?.id === l.dial) {
      if (Date.now() - g.dial!.said > RESEND - 500) say(g.dial!); // こちらの返事が届いていない
      return;
    }
    const drop = (d: Dial): void => {
      if (g.dial === d) g.dial = null;
      d.wire.close();
    };
    if (g.dial) drop(g.dial);
    const d = (g.dial = this.newDial(l.dial, g.meet, inst, drop, () => {
      if (g.dial === d) g.dial = null;
      this.takeLine(inst, g, d.wire);
    }));
    this.useStray(d);
    try {
      await d.wire.answer(l.sdp);
      say(d);
    } catch {
      drop(d);
    }
  }
  /** 子との線が開いた。前の線が残っていれば乗り換える */
  private takeLine(inst: string, g: Guest, line: Line): void {
    if (this.over) return line.close();
    if (g.link && g.link.state === 'closed') g.link = null;
    if (!g.link) {
      const link = (g.link = new RtcLink());
      link.onChange = () => {
        g.goneAt = Date.now();
        if (link.state === 'closed' && this.guests.get(inst) === g) this.guests.delete(inst);
        if (link.state === 'open') {
          this.save(true);
          link.sendSafe('M' + JSON.stringify({ $room: { key: this.key, digits: this.digits } }));
        }
        this.tell();
      };
      (this.board as HostBoard<W>).add(link);
      this.guests.set(inst, g);
    }
    g.link.attach(line);
    if (!line.lossy) this.thinHost?.forget(inst);
  }
  private openThin(): void {
    this.thinHost ??= new ThinHost(this.brokers, this.rid, (inst, line: ThinLine) => {
      let g = this.guests.get(inst);
      if (!g) {
        if (this.guests.size >= CROWD) return line.close();
        this.guests.set(inst, (g = { link: null, dial: null, meet: this.meets[0], goneAt: Date.now() }));
      }
      this.takeLine(inst, g, line);
    });
  }
  private hostPulse(t: number): void {
    if (!this.isUp) (this.board as HostBoard<W>).hold();
    for (const [inst, g] of this.guests) {
      if (g.dial && t - g.dial.at > DIAL_LIMIT + 3000) {
        g.dial.wire.close();
        g.dial = null;
      }
      if (g.link?.state !== 'open' && !g.dial && t - g.goneAt > GONE) {
        this.guests.delete(inst);
        g.link?.close();
      }
    }
  }

  // ---- 子 ----

  private onSeat(b: GuestBoard<W>): void {
    if (b.refused) this.refuse(b.refused);
    else {
      if (b.seat !== this.memory?.room?.seat) this.save();
      this.update();
      this.tell();
    }
  }
  private onRoom(r: { key: string; digits: string }): void {
    this.key = r.key;
    this.digits = r.digits;
    this.save();
    this.tell();
  }
  /** 入れなかった。もう試さない */
  private refuse(why: Refusal): void {
    this.ended = why;
    if (why === 'closed' || why === 'kicked') this.forgetRoom();
    this.update();
    this.end();
  }

  private onLink(): void {
    const open = this.link?.state === 'open';
    if (open === this.wasOpen) return this.tell(); // 道だけが変わった
    this.wasOpen = open;
    if (open) {
      this.metAt = this.unanswered = this.fails = 0;
      this.retryAt = Date.now() + RETRY[Math.min(this.tries, RETRY.length - 1)];
    } else {
      this.calledAt = 0;
      if (this.thin) this.closeThin();
      for (const m of this.meets) m.nudge(); // 回線が変わったのなら、待ち合わせの路も切れているかもしれない
    }
    this.pulse();
  }

  private guestPulse(t: number): void {
    const open = this.link?.state === 'open';
    const d = this.dial;
    if (d && t - d.at > DIAL_LIMIT) this.missed(d);
    else if (d && !d.answered && d.wire.sdp && t - d.said > RESEND) this.offer(d);
    if (open && (this.link!.route !== 'mqtt' || this.o.noDirect || t < this.retryAt)) return;
    // 直接の線がなかなか開かない
    if (!open && !this.thin && this.thinId && (this.o.noDirect || this.tries > 0 || (this.metAt > 0 && t - this.metAt > THIN_AFTER))) this.openThinGuest();
    if (this.dial || this.busy || !this.isUp) return;
    if (t - this.calledAt >= CALL) {
      this.calledAt = t;
      if (!open) this.unanswered ||= t;
      this.meets[0].send('h', 'hi', { build: this.o.build, tid: tidOf(this.me.token) });
      // 親が本命につながっていないのかもしれない
      if (!open && t - this.unanswered > 4000) this.meets[0].widen();
    }
  }

  private guestRead(meet: Meet, l: Letter): void {
    const d = this.dial;
    if (l.k === 'yo') {
      const open = this.link?.state === 'open';
      if (l.no && !open) return this.refuse(l.no);
      this.unanswered = 0;
      if (!open) this.metAt ||= Date.now();
      if (this.thinId !== l.thin) {
        this.thinId = l.thin; // 親のページが新しくなった
        this.closeThin();
        this.tries = 0;
      }
      if (this.o.noDirect) this.pulse();
      else if (!d && !this.busy && (!open || this.link!.route === 'mqtt')) void this.call(meet);
    } else if (l.k === 'answer' && d?.id === l.dial && !d!.answered) {
      d!.answered = true;
      d!.wire.accept(l.sdp).catch(() => this.missed(d!));
    } else if (l.k === 'ice' && Array.isArray(l.list)) {
      if (d?.id === l.dial) d!.wire.addIce(l.list);
    }
    this.update();
  }
  private async call(meet: Meet): Promise<void> {
    if (typeof RTCPeerConnection === 'undefined' && !this.o.makeWire) {
      this.tries++;
      return;
    }
    const d = (this.dial = this.newDial(randomId(10), meet, 'h', (x) => this.missed(x), (x) => this.arrive(x)));
    try {
      await d.wire.offer();
      this.offer(d);
    } catch {
      this.missed(d);
    }
  }
  private offer(d: Dial): void {
    if (this.dial !== d) return;
    d.said = Date.now();
    this.meets[0]?.send('h', 'offer', { dial: d.id, sdp: d.wire.sdp });
  }
  private forget(d: Dial | null): boolean {
    if (!d || d !== this.dial) return false;
    this.dial = null;
    d.wire.close();
    return true;
  }
  /** 直接の線が開かなかった */
  private missed(d: Dial): void {
    if (!this.forget(d)) return;
    if (d.answered) {
      this.tries++;
      if (this.link?.state !== 'open') this.fails++;
    }
    this.retryAt = Date.now() + RETRY[Math.min(this.tries, RETRY.length - 1)];
    this.calledAt = 0;
    this.pulse();
  }
  private arrive(d: Dial): void {
    if (this.dial === d) this.dial = null;
    if (this.over) return d.wire.close();
    this.tries = 0;
    this.calledAt = Date.now() + 1500; // 挨拶が済むまで、次を呼ばない
    this.link!.attach(d.wire);
    this.closeThin();
  }
  private openThinGuest(): void {
    if (this.brokers.length === 0) return;
    this.meets[0].send('h', 'thin');
    this.thin = new ThinGuest(this.brokers, this.thinId, this.inst, (line) => {
      this.calledAt = Date.now() + 1500;
      this.link!.attach(line);
    });
  }
  private closeThin(): void {
    const old = this.thin;
    this.thin = null;
    old?.close();
  }
}

/**
 * 1台だけの部屋。Party と同じ形で使える(試験、部屋を作る前の練習、つながらないときの遊び)。
 * others に人を並べると、tick(自分, 2人目, 3人目 …) で、1台で何人分も動かせる。
 */
export class LocalParty<W> extends LocalBoard<W> {
  readonly host = true;
  readonly state: PartyState = 'open';
  readonly reason: PartyReason = '';
  readonly message = '';
  readonly digits = '';
  readonly key = '';
  readonly route: Route = 'local';
  readonly rtt = 0;
  get core(): this {
    return this;
  }
  start(): void {}
  leave(): void {}
  subscribe(fn: (p: this) => void): () => void {
    this.onPeers = () => fn(this);
    return () => (this.onPeers = null);
  }
}
