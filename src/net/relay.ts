// 直接つながらないときの代わりの道。公開の MQTT ブローカーを通す、細くて遅い線(1秒に20回ほど)。
// 話題の名前は、親がページごとに作る乱数から決まるので、部屋の人にしか分からない。
//
// 1通の形: 種類1文字 + 子の札12文字 + 中身
//   h もしもし(子 → 親) / o はい(親 → 子) / s 必ず届けたい文字列 / f 速い包み / b さようなら
import { randomId } from './link.ts';
import type { Cause, Line, Route } from './link.ts';
import { Mqtt, sha256 } from './mqtt.ts';

/** 速い包みを送る間隔(ミリ秒)。包みには届いていない分が全部入っているので、間の分は捨ててよい */
const EVERY = 50;
const ID = 12;
const utf8 = new TextEncoder();
const text = new TextDecoder();

export class ThinLine implements Line {
  onSafe: ((s: string) => void) | null = null;
  onFast: ((d: Uint8Array) => void) | null = null;
  onDead: ((why: Cause) => void) | null = null;
  onWeak: ((weak: boolean) => void) | null = null;
  readonly lossy = true;
  rtt = 0;
  private early: string[] = [];
  private next: Uint8Array | null = null;
  private timer: ReturnType<typeof setTimeout> | undefined;
  private sentAt = 0;
  private dead = false;
  private readonly out: (kind: string, body: Uint8Array) => void;
  constructor(out: (kind: string, body: Uint8Array) => void) {
    this.out = out;
  }
  sendSafe(s: string): void {
    if (!this.dead) this.out('s', utf8.encode(s));
  }
  sendFast(d: Uint8Array): void {
    if (this.dead) return;
    this.next = d;
    if (this.timer !== undefined) return;
    const wait = this.sentAt + EVERY - Date.now();
    if (wait <= 4) this.flush();
    else this.timer = setTimeout(() => this.flush(), wait);
  }
  private flush(): void {
    this.timer = undefined;
    this.sentAt = Date.now();
    if (this.next && !this.dead) this.out('f', this.next);
    this.next = null;
  }
  take(kind: string, body: Uint8Array): void {
    if (this.dead) return;
    if (kind === 'f') this.onFast?.(body);
    else if (kind === 'b') this.die('left');
    else if (kind === 's') {
      const s = text.decode(body);
      if (this.onSafe) this.onSafe(s);
      else this.early.push(s);
    }
  }
  /** 受け取り手がつく前に届いた分を渡す */
  start(): void {
    for (const s of this.early.splice(0)) this.onSafe?.(s);
  }
  async stats(): Promise<{ route: Route; rtt: number }> {
    return { route: 'mqtt', rtt: this.rtt };
  }
  die(why: Cause): void {
    const tell = this.onDead;
    this.close(true);
    tell?.(why);
  }
  close(quiet = false): void {
    if (this.dead) return;
    if (!quiet) this.out('b', new Uint8Array(0));
    this.dead = true;
    clearTimeout(this.timer);
    this.onSafe = this.onFast = this.onDead = this.onWeak = null;
  }
}

const topicOf = (rid: string, to: string): string => `mz4r/${sha256('ミチヅレ縁日 細い道 ' + rid).slice(0, 32)}/${to}`;

/** ブローカー1つとの接続。切れたら、close されるまでつなぎ直す */
class Broker {
  up = false;
  private mq: Mqtt | null = null;
  private timer: ReturnType<typeof setTimeout> | undefined;
  private wait = 500;
  private readonly url: string;
  private readonly topic: string;
  private readonly take: (d: Uint8Array) => void;
  private readonly change: (up: boolean) => void;
  constructor(url: string, topic: string, take: (d: Uint8Array) => void, change: (up: boolean) => void) {
    this.url = url;
    this.topic = topic;
    this.take = take;
    this.change = change;
    this.open();
  }
  private open(): void {
    let mq: Mqtt;
    try {
      mq = new Mqtt(this.url, this.topic, 'mz4r' + randomId(18));
    } catch {
      return; // 接続先の書き間違い
    }
    this.mq = mq;
    mq.onMessage = this.take;
    mq.onState = (up) => {
      const was = this.up;
      this.up = up;
      if (up) this.wait = 500;
      else this.timer = setTimeout(() => this.open(), (this.wait = Math.min(15000, this.wait * 2)));
      if (was !== up) this.change(up);
    };
  }
  send(topic: string, kind: string, id: string, body: Uint8Array): void {
    const d = new Uint8Array(1 + ID + body.length);
    d.set(utf8.encode(kind + id));
    d.set(body, 1 + ID);
    this.mq?.publish(topic, d);
  }
  close(): void {
    clearTimeout(this.timer);
    if (this.mq) this.mq.onState = null;
    this.mq?.close();
    this.up = false;
  }
}
const NONE = new Uint8Array(0);
const split = (d: Uint8Array): [string, string, Uint8Array] => [String.fromCharCode(d[0]), text.decode(d.subarray(1, 1 + ID)), d.slice(1 + ID)];

/** 親の側。子が呼んできたら、線を1本作って渡す */
export class ThinHost {
  private readonly brokers: Broker[];
  private readonly lines = new Map<string, { line: ThinLine; via: Broker }>();
  constructor(urls: string[], rid: string, onLine: (inst: string, line: ThinLine) => void) {
    this.brokers = urls.map((url) => {
      const b: Broker = new Broker(
        url,
        topicOf(rid, 'h'),
        (d) => {
          if (d.length < 1 + ID) return;
          const [kind, id, body] = split(d);
          const have = this.lines.get(id);
          if (kind !== 'h') {
            if (have?.via === b) have.line.take(kind, body);
            return;
          }
          b.send(topicOf(rid, id), 'o', id, NONE);
          if (have) return;
          const line = new ThinLine((k, x) => {
            b.send(topicOf(rid, id), k, id, x);
            if (k === 'b') this.lines.delete(id);
          });
          this.lines.set(id, { line, via: b });
          onLine(id, line);
          line.start();
        },
        (up) => {
          if (!up) for (const [id, l] of this.lines) if (l.via === b) this.lose(id);
        },
      );
      return b;
    });
  }
  private lose(id: string): void {
    const l = this.lines.get(id);
    this.lines.delete(id);
    l?.line.die('net');
  }
  /** 子が別の道に移った、または消えた */
  forget(id: string): void {
    this.lines.delete(id);
  }
  close(): void {
    for (const id of [...this.lines.keys()]) this.lose(id);
    for (const b of this.brokers) b.close();
  }
}

/** 子の側。どのブローカーで親と話せるか試し、最初に返事の来たものを使う */
export class ThinGuest {
  private readonly brokers: Broker[];
  private via: Broker | null = null;
  private line: ThinLine | null = null;
  private readonly timer: ReturnType<typeof setInterval>;
  private callAt = 0;
  constructor(urls: string[], rid: string, me: string, onLine: (line: ThinLine) => void) {
    const topic = topicOf(rid, 'h');
    const call = (): void => {
      if (this.via) return;
      this.callAt = Date.now();
      for (const b of this.brokers) if (b.up) b.send(topic, 'h', me, NONE);
    };
    this.brokers = urls.map((url) => {
      const b: Broker = new Broker(
        url,
        topicOf(rid, me),
        (d) => {
          if (d.length < 1 + ID) return;
          const [kind, , body] = split(d);
          if (!this.via && (kind === 'o' || kind === 's')) {
            this.via = b;
            const line = (this.line = new ThinLine((k, x) => b.send(topic, k, me, x)));
            line.rtt = Date.now() - this.callAt;
            onLine(line);
            line.start();
          }
          if (this.via === b) this.line?.take(kind, body);
        },
        (up) => {
          if (up) call();
          else if (this.via === b) {
            this.via = null; // ほかのブローカーか、つなぎ直した後で、もう一度呼ぶ
            this.line?.die('net');
          }
        },
      );
      return b;
    });
    this.timer = setInterval(call, 700);
  }
  close(): void {
    clearInterval(this.timer);
    const l = this.line;
    this.line = null;
    l?.close();
    for (const b of this.brokers) b.close();
  }
}
