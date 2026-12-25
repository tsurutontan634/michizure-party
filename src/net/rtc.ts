// WebRTC の接続1つ(Wire)と、それを作り直しながら1本の線に見せる入れ物(RtcLink)。
// 直し方は「作り直し」に一本化している。回線の切り替わりでも、相手の再読み込みでも、同じ手順で戻れるため。
import { SafePipe } from './link.ts';
import type { Cause, Line, LinkState, NetLink, Route } from './link.ts';

export const ICE_SERVERS: RTCIceServer[] = [
  { urls: 'stun:stun.l.google.com:19302' },
  { urls: 'stun:stun.cloudflare.com:3478' },
  { urls: ['turn:eu-0.turn.peerjs.com:3478', 'turn:us-0.turn.peerjs.com:3478'], username: 'peerjs', credential: 'peerjsp' },
];

export class Wire implements Line {
  readonly lossy = false;
  onOpen: (() => void) | null = null;
  onDead: ((why: Cause) => void) | null = null;
  /** 回線が怪しい(true)・持ち直した(false) */
  onWeak: ((weak: boolean) => void) | null = null;
  onSafe: ((s: string) => void) | null = null;
  onFast: ((d: Uint8Array) => void) | null = null;
  /** 見つかった経路の候補。相手に渡す */
  onIce: ((list: RTCIceCandidateInit[]) => void) | null = null;
  open = false;
  dead = false;
  readonly pc: RTCPeerConnection;
  private readonly safe: RTCDataChannel;
  private readonly fast: RTCDataChannel;
  private readonly found: RTCIceCandidateInit[] = [];
  private foundTimer: ReturnType<typeof setTimeout> | undefined;
  /** 相手の候補のうち、相手の説明(SDP)がまだ無くて渡せないもの */
  private early: RTCIceCandidateInit[] | null = [];
  /** 自分の側が開き終わる前に届いた文字列 */
  private earlySafe: string[] = [];

  constructor(ice: RTCIceServer[]) {
    const pc = (this.pc = new RTCPeerConnection({ iceServers: ice }));
    // 番号を決めて両側で作る。どちらからつないだかを気にしなくてよくなる
    this.safe = pc.createDataChannel('safe', { negotiated: true, id: 0 });
    this.fast = pc.createDataChannel('fast', { negotiated: true, id: 1, ordered: false, maxRetransmits: 0 });
    for (const ch of [this.safe, this.fast]) {
      ch.binaryType = 'arraybuffer';
      ch.onopen = () => this.check();
      ch.onclose = () => this.die(pc.connectionState === 'connected' ? 'left' : 'net');
    }
    this.safe.onmessage = (e) => (this.open ? this.onSafe?.(e.data) : this.earlySafe.push(e.data));
    this.fast.onmessage = (e) => this.onFast?.(new Uint8Array(e.data));
    pc.onconnectionstatechange = () => {
      const s = pc.connectionState;
      if (s === 'closed' || s === 'failed') this.die('net');
      else if (s === 'disconnected') this.onWeak?.(true);
      else if (s === 'connected') this.onWeak?.(false);
    };
    pc.onicecandidate = (e) => {
      if (!e.candidate?.candidate) return;
      // 1つずつ送ると手紙が増えるので、少しだけためてまとめて渡す
      this.found.push(e.candidate.toJSON());
      this.foundTimer ??= setTimeout(() => {
        this.foundTimer = undefined;
        this.onIce?.(this.found.splice(0));
      }, 60);
    };
  }

  /** つなぎに行く側: 申し出を作る */
  async offer(): Promise<string> {
    await this.pc.setLocalDescription(await this.pc.createOffer());
    return this.sdp;
  }
  /** 受ける側: 申し出を読んで返事を作る */
  async answer(sdp: string): Promise<string> {
    await this.remote('offer', sdp);
    await this.pc.setLocalDescription(await this.pc.createAnswer());
    return this.sdp;
  }
  /** つなぎに行った側: 返事を読む */
  accept(sdp: string): Promise<void> {
    return this.remote('answer', sdp);
  }
  private async remote(type: RTCSdpType, sdp: string): Promise<void> {
    await this.pc.setRemoteDescription({ type, sdp });
    const list = this.early ?? [];
    this.early = null;
    this.addIce(list);
  }
  get sdp(): string {
    return this.pc.localDescription?.sdp ?? '';
  }

  /** 相手の候補を加える。だめな候補(未対応の種類など)が混じっていても、ほかでつながればよい */
  addIce(list: RTCIceCandidateInit[]): void {
    if (this.dead) return;
    if (this.early) this.early.push(...list);
    else for (const c of list) this.pc.addIceCandidate(c).catch(() => {});
  }

  private check(): void {
    if (this.open || this.dead || this.safe.readyState !== 'open' || this.fast.readyState !== 'open') return;
    this.open = true;
    this.onOpen?.();
    for (const s of this.earlySafe) this.onSafe?.(s);
    this.earlySafe = [];
  }

  sendSafe(s: string): void {
    // 失敗しても、番号つきの控え(SafePipe)から送り直される
    try {
      if (this.safe.readyState === 'open') this.safe.send(s);
    } catch {
      this.die('net');
    }
  }
  sendFast(d: Uint8Array): void {
    // 詰まっているなら捨てる。次の包みに同じ中身が入っている
    if (this.fast.readyState !== 'open' || this.fast.bufferedAmount > 4096) return;
    try {
      this.fast.send(d as Uint8Array<ArrayBuffer>);
    } catch {
      // 閉じる途中。気づくのは onclose に任せる
    }
  }

  /** 使われている経路: 直接か中継か、往復ミリ秒 */
  async stats(): Promise<{ route: Route; rtt: number }> {
    const all = new Map<string, any>();
    (await this.pc.getStats()).forEach((r) => all.set(r.id, r));
    let pair: any;
    for (const r of all.values()) if (r.type === 'transport' && r.selectedCandidatePairId) pair = all.get(r.selectedCandidatePairId);
    // Firefox には transport が無く、候補の組に印がつく
    if (!pair) for (const r of all.values()) if (r.type === 'candidate-pair' && (r.selected || (r.nominated && r.state === 'succeeded'))) pair = r;
    if (!pair) return { route: '?', rtt: 0 };
    const relay = [pair.localCandidateId, pair.remoteCandidateId].some((id) => all.get(id)?.candidateType === 'relay');
    return { route: relay ? 'relay' : 'direct', rtt: (pair.currentRoundTripTime ?? 0) * 1000 };
  }

  private die(why: Cause): void {
    if (this.dead) return;
    const tell = this.onDead;
    this.close();
    tell?.(why);
  }
  close(): void {
    if (this.dead) return;
    this.dead = true;
    this.open = false;
    clearTimeout(this.foundTimer);
    this.onOpen = this.onDead = this.onWeak = this.onSafe = this.onFast = this.onIce = null;
    for (const ch of [this.safe, this.fast]) ch.onopen = ch.onclose = ch.onmessage = null;
    this.pc.onconnectionstatechange = this.pc.onicecandidate = null;
    this.pc.close();
  }
}

/** 何も届かない時間がこれを超えたら、切れたとみなす(相手は1秒に1回は必ず合図を送っている) */
const SILENT = 4000;
/** 回線が怪しいと言われてから、切れたとみなすまで。よく自然に戻るので少し待つ */
const WEAK = 1500;

export class RtcLink implements NetLink {
  onFast: ((d: Uint8Array) => void) | null = null;
  onSafe: ((s: string) => void) | null = null;
  onState: ((s: LinkState) => void) | null = null;
  /** 新しい接続で相手の挨拶が済んだ。fresh = 相手のページが新しくなった / note = 相手が attach に添えた一言 */
  onReady: ((fresh: boolean, note: string) => void) | null = null;
  state: LinkState = 'lost';
  rtt = 0;
  route: Route = '?';
  /** 最後に切れた理由 */
  cause: Cause = 'net';
  /** 最後に何かが届いた時刻 */
  heard = 0;
  /** 状態か道が変わった(onState は盤面の側が使うので、部屋の側はこちらを使う) */
  onChange: (() => void) | null = null;
  private wire: Line | null = null;
  private readonly pipe = new SafePipe();
  private weakTimer: ReturnType<typeof setTimeout> | undefined;
  private readonly timer = setInterval(() => this.beat(), 1000);
  private beatAt = Date.now();

  constructor() {
    this.pipe.onMessage = (s) => this.onSafe?.(s);
    this.pipe.onReady = (fresh, note) => {
      this.open();
      this.onReady?.(fresh, note);
    };
  }

  /** 開いた接続に乗り換える。前の接続は閉じる。note は挨拶に添えて相手に届く */
  attach(w: Line, note = ''): void {
    const old = this.wire;
    this.wire = w;
    old?.close(true);
    clearTimeout(this.weakTimer);
    this.heard = Date.now();
    w.onSafe = (s) => {
      this.hear();
      this.pipe.recv(s);
    };
    w.onFast = (d) => {
      this.hear();
      this.onFast?.(d);
    };
    w.onDead = (why) => this.drop(why);
    w.onWeak = (weak) => {
      clearTimeout(this.weakTimer);
      if (weak) this.weakTimer = setTimeout(() => this.lost('net'), WEAK);
    };
    this.route = '?';
    this.pipe.attach((s) => w.sendSafe(s), note);
    this.look();
  }
  /** 接続を捨てる。次の attach を待つ */
  drop(why: Cause): void {
    const w = this.wire;
    this.wire = null;
    this.pipe.detach();
    w?.close();
    this.lost(why);
  }


  private open(): void {
    if (this.state !== 'lost') return;
    this.state = 'open';
    this.onState?.('open');
    this.onChange?.();
  }
  /** 切れたと知らせる。接続が残っていれば、また何か届いた時点で自然に戻る */
  private lost(why: Cause): void {
    clearTimeout(this.weakTimer);
    if (this.state === 'closed') return;
    this.cause = why;
    if (this.state === 'lost') return;
    this.state = 'lost';
    this.onState?.('lost');
    this.onChange?.();
  }
  private hear(): void {
    this.heard = Date.now();
    if (this.pipe.ready) this.open();
  }

  private beat(): void {
    const t = Date.now();
    // 自分の側が止まっていた(スリープなど)。たまった分を読む前に、切れたと決めつけない
    if (t - this.beatAt > 3000) this.heard = Math.max(this.heard, t - 2000);
    this.beatAt = t;
    if (!this.wire) return;
    this.pipe.ack();
    if (this.wire.lossy) this.pipe.nag();
    this.wire.sendSafe('K');
    this.look();
    if (this.state === 'open' && t - this.heard > SILENT) this.lost('net');
  }
  private look(): void {
    const w = this.wire;
    w?.stats().then(
      (s) => {
        if (w !== this.wire) return;
        if (this.route !== s.route) {
          this.route = s.route;
          if (this.state === 'open') this.onChange?.();
        }
        if (s.rtt > 0) this.rtt = s.rtt;
      },
      () => {},
    );
  }

  sendFast(d: Uint8Array): void {
    this.wire?.sendFast(d);
  }
  sendSafe(s: string): void {
    if (this.state !== 'closed') this.pipe.send(s);
  }
  close(): void {
    if (this.state === 'closed') return;
    this.state = 'closed';
    clearInterval(this.timer);
    clearTimeout(this.weakTimer);
    this.pipe.detach();
    this.wire?.close();
    this.wire = null;
    this.onState?.('closed');
    this.onChange?.();
  }
}
