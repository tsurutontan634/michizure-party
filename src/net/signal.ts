// 待ち合わせ。WebRTC でつながる前に、相手を見つけて「手紙」(短い JSON)を渡し合う場所。
//
// 親は、部屋の合言葉から決まる名前で、ずっと待ち続ける(後から来る人のため)。子は、その名前あてに手紙を出す。
// 親は合言葉を2つ持つので(数字4桁と、リンクの長い合言葉)、Meet も2つ使う。
//
// 路は2種類あり、つながっている路すべてに同じ手紙を流す(重複は手紙の札で除く)。
//   本命: PeerJS 公開サーバーの通信規約。ID は、親が mz4-<合言葉>-h、子が mz4-<合言葉>-<ページの札>。
//   予備: 公開 MQTT ブローカー。親は少し後から必ず使い、子は、本命につながらないか親が見つからないときに使う。
//
// だれを入れるか・どうつなぐかは party.ts が決める。ここは運ぶだけ。
import { randomId } from './link.ts';
import { Mqtt, sha256 } from './mqtt.ts';

export interface Letter {
  /** 種類 */
  k: string;
  /** 差出人。親は 'h'、子はページの札(ページを開くたびに変わる) */
  from: string;
  to: string;
  id: string;
  [item: string]: any;
}

export interface MeetOptions {
  /** 合言葉(数字4桁か、長い合言葉) */
  room: string;
  host: boolean;
  /** このページの札 */
  me: string;
  /** 親の名前を取り戻すための鍵。タブを読み込み直しても同じものを渡す */
  token: string;
  /** 本命のサーバー。例 wss://0.peerjs.com */
  server?: string;
  /** 予備のブローカー。空なら使わない */
  brokers?: string[];
}

export const PEER_SERVER = 'wss://0.peerjs.com';
export const BROKERS = ['wss://broker.emqx.io:8084/mqtt', 'wss://broker.hivemq.com:8884/mqtt'];
/** 予備も使い始めるまで */
const SPARE_AFTER = 6000;
/** 1回の接続を諦めるまで */
const GIVE_UP = 8000;
/** PeerJS のクライアントと同じ間隔。サーバーは90秒届かないと切る */
const HEARTBEAT = 5000;
/** 自分あての手紙で、線が生きているか確かめる間隔と、戻りを待つ時間 */
const ECHO = 25000;
const ECHO_WAIT = 5000;

interface Path {
  readonly up: boolean;
  send(m: Letter): void;
  /** 生きているか確かめる。切れているなら、待たずにすぐつなぎ直す */
  nudge(): void;
  close(): void;
}

/** 失敗するたびに間隔をのばす、やり直しの時計 */
class Retry {
  private n = 0;
  private timer: ReturnType<typeof setTimeout> | undefined;
  private readonly fn: () => void;
  constructor(fn: () => void) {
    this.fn = fn;
  }
  later(): void {
    clearTimeout(this.timer);
    this.timer = setTimeout(this.fn, Math.min(15000, 500 * 2 ** this.n++));
  }
  ok(): void {
    this.n = 0;
  }
  stop(): void {
    clearTimeout(this.timer);
  }
}

/** PeerJS サーバーの規約で話す路 */
class PeerPath implements Path {
  up = false;
  private readonly o: MeetOptions;
  private readonly meet: Meet;
  private ws: WebSocket | null = null;
  private readonly retry = new Retry(() => this.open());
  private timers: ReturnType<typeof setInterval>[] = [];
  /** 自分あての手紙の戻りを待つ時計 / このサーバーで一度でも戻ってきたか */
  private echoing: ReturnType<typeof setTimeout> | undefined;
  private echoes = false;

  constructor(meet: Meet, o: MeetOptions) {
    this.meet = meet;
    this.o = o;
    this.open();
  }
  private id(who: string): string {
    return `mz4-${this.o.room}-${who}`;
  }
  private get self(): string {
    return this.id(this.o.host ? 'h' : this.o.me);
  }

  private open(): void {
    this.retry.stop();
    const base = (this.o.server ?? PEER_SERVER).replace(/\/+$/, '');
    let ws: WebSocket;
    try {
      ws = new WebSocket(`${base}/peerjs?key=peerjs&id=${this.self}&token=${this.o.token}&version=1.5.5`);
    } catch {
      this.retry.later(); // 接続先の書き間違いなど。予備の路に任せる
      return;
    }
    this.ws = ws;
    this.timers = [setTimeout(() => !this.up && this.lost(), GIVE_UP)];
    ws.onopen = () => {
      // ふつうは OPEN が届いて登録完了。ただし同じ token でのつなぎ直しで、サーバーに前の接続が残っていると
      // OPEN は届かない。自分あての手紙が戻ってくるか、3秒断られなければ、登録できたとみなす
      this.echo();
      this.timers.push(
        setTimeout(() => this.ready(), 3000),
        setInterval(() => ws.send('{"type":"HEARTBEAT"}'), HEARTBEAT),
        setInterval(() => this.echo(), ECHO),
      );
    };
    ws.onmessage = (e) => this.read(String(e.data));
    ws.onclose = ws.onerror = () => this.lost();
  }

  private echo(): void {
    if (this.echoing) return;
    this.post('CANDIDATE', this.o.host ? 'h' : this.o.me, { k: 'echo' });
    this.echoing = setTimeout(() => {
      this.echoing = undefined;
      // 前は戻ってきたのに今回は戻らないなら、見かけだけの接続(回線の切り替わりなど)
      if (this.echoes) this.lost();
    }, ECHO_WAIT);
  }
  nudge(): void {
    if (this.up) this.echo();
    else if (!this.ws) this.open();
  }
  private post(type: string, to: string, mz: object): void {
    // payload の形は PeerJS のクライアントにならう。中身はサーバーが素通しする
    if (this.ws?.readyState === 1) this.ws.send(JSON.stringify({ type, dst: this.id(to), payload: { type: 'data', connectionId: 'mz', mz } }));
  }

  private read(s: string): void {
    let m: any;
    try {
      m = JSON.parse(s);
    } catch {
      return;
    }
    if (m.type === 'OPEN') this.ready();
    else if (m.type === 'ID-TAKEN') this.taken();
    else if (m.type === 'ERROR') this.lost();
    else if (m.type === 'EXPIRE' || m.type === 'LEAVE') this.meet.onAbsent?.();
    else if (m.payload?.mz) {
      if (m.src === this.self) {
        clearTimeout(this.echoing);
        this.echoing = undefined;
        this.echoes = true;
        this.ready();
      } else this.meet.take(m.payload.mz);
    }
  }
  private ready(): void {
    if (this.up) return;
    this.up = true;
    this.retry.ok();
    this.meet.changed();
  }
  /** この名前は使用中だった。読み込み直しの直後なら、サーバーが前の接続を忘れるまで待てば入れる */
  private taken(): void {
    this.shut();
    this.retry.later();
    this.meet.onTaken?.();
  }
  private lost(): void {
    const was = this.up;
    this.shut();
    this.retry.later();
    if (was) this.meet.changed();
  }
  private shut(): void {
    this.up = false;
    clearTimeout(this.echoing);
    this.echoing = undefined;
    for (const t of this.timers) clearInterval(t); // setTimeout の札もこれで止まる
    const ws = this.ws;
    this.ws = null;
    if (!ws) return;
    ws.onopen = ws.onmessage = ws.onclose = ws.onerror = null;
    ws.close();
  }

  send(m: Letter): void {
    this.post(m.k === 'offer' ? 'OFFER' : m.k === 'answer' ? 'ANSWER' : 'CANDIDATE', m.to, m);
  }
  close(): void {
    this.retry.stop();
    this.shut();
  }
}

/** 公開 MQTT ブローカーで話す路。話題は、受け取る人ごとに分ける */
class MqttPath implements Path {
  up = false;
  private readonly url: string;
  private readonly topic: string;
  private readonly self: string;
  private readonly meet: Meet;
  private mq: Mqtt | null = null;
  private timer: ReturnType<typeof setTimeout> | undefined;
  private readonly retry = new Retry(() => this.open());

  constructor(meet: Meet, url: string, topic: string, self: string) {
    this.meet = meet;
    this.url = url;
    this.topic = topic;
    this.self = self;
    this.open();
  }
  private open(): void {
    this.retry.stop();
    let mq: Mqtt;
    try {
      mq = new Mqtt(this.url, `${this.topic}/${this.self}`, 'mz4' + randomId(18));
    } catch {
      return; // 接続先の書き間違い。やり直しても同じ
    }
    this.mq = mq;
    this.timer = setTimeout(() => !this.up && mq.close(), GIVE_UP);
    mq.onState = (up) => {
      const changed = up !== this.up;
      this.up = up;
      if (up) this.retry.ok();
      else {
        this.mq = null;
        clearTimeout(this.timer);
        this.retry.later();
      }
      if (up) this.meet.claim();
      if (changed) this.meet.changed();
    };
    mq.onMessage = (d) => {
      try {
        this.meet.take(JSON.parse(new TextDecoder().decode(d)));
      } catch {
        // だれでも書ける場所なので、読めないものは無視する
      }
    };
  }
  send(m: Letter): void {
    this.mq?.publish(`${this.topic}/${m.to}`, new TextEncoder().encode(JSON.stringify(m)));
  }
  nudge(): void {
    if (this.mq) this.mq.ping();
    else this.open();
  }
  close(): void {
    clearTimeout(this.timer);
    if (this.mq) this.mq.onState = null;
    this.mq?.close();
    this.retry.stop();
  }
}

/** 話題の名前。合言葉がそのまま見えないようにする */
export const topicOf = (room: string): string => 'mz4/' + sha256('ミチヅレ縁日 待ち合わせ ' + room).slice(0, 40);

export class Meet {
  onLetter: ((m: Letter) => void) | null = null;
  /** どれかの路がつながった・切れた */
  onChange: (() => void) | null = null;
  /** 親: この合言葉は、ほかの部屋が使っている */
  onTaken: (() => void) | null = null;
  /** 手紙の受け取り手が、待ち合わせの場にいない */
  onAbsent: (() => void) | null = null;

  private readonly o: MeetOptions;
  private readonly peer: PeerPath;
  private spare: MqttPath[] | null = null;
  private readonly timer: ReturnType<typeof setTimeout>;
  private readonly seen: string[] = [];
  private readonly mark: string;
  /** 回線が戻った、または線が切れた。待ち合わせの路も怪しいので確かめる */
  readonly nudge = (): void => {
    for (const p of this.paths) p.nudge();
  };

  constructor(o: MeetOptions) {
    this.o = o;
    this.mark = sha256(o.token).slice(0, 12);
    this.peer = new PeerPath(this, o);
    // 親は、本命が使えない子のために、予備でも待つ
    this.timer = setTimeout(() => (o.host || !this.peer.up) && this.widen(), SPARE_AFTER);
    globalThis.addEventListener?.('online', this.nudge);
  }

  /** 手紙を出せる路がある */
  get up(): boolean {
    return this.paths.some((p) => p.up);
  }
  private get paths(): Path[] {
    return [this.peer, ...(this.spare ?? [])];
  }

  /** 予備の路も使い始める */
  widen(): void {
    this.spare ??= (this.o.brokers ?? BROKERS).map((url) => new MqttPath(this, url, topicOf(this.o.room), this.o.host ? 'h' : this.o.me));
  }

  /** to は、親あてなら 'h'、子あてなら、その子の札 */
  send(to: string, k: string, items: object = {}): void {
    const m: Letter = { ...items, k, to, from: this.o.host ? 'h' : this.o.me, id: randomId(8) };
    for (const p of this.paths) if (p.up) p.send(m);
  }

  /** 路から手紙が届いた */
  take(m: Letter): void {
    if (typeof m?.k !== 'string' || typeof m.from !== 'string' || this.seen.includes(m.id)) return;
    this.seen.push(m.id);
    if (this.seen.length > 200) this.seen.shift();
    if (!this.o.host) {
      if (m.from === 'h') this.onLetter?.(m);
    } else if (m.from !== 'h') this.onLetter?.(m);
    else if (m.mark !== this.mark) {
      // 同じ合言葉の、別の親。ブローカーは使用中だと教えてくれないので、親どうしで確かめる
      if (m.k === 'claim') this.send('h', 'mine', { mark: this.mark });
      else if (m.k === 'mine') this.onTaken?.();
    }
  }
  claim(): void {
    if (this.o.host) this.send('h', 'claim', { mark: this.mark });
  }
  changed(): void {
    this.onChange?.();
  }

  close(): void {
    clearTimeout(this.timer);
    globalThis.removeEventListener?.('online', this.nudge);
    this.onLetter = this.onChange = this.onTaken = this.onAbsent = null;
    for (const p of this.paths) p.close();
  }
}
