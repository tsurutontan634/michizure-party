// 予備の待ち合わせ路と、直接つながらないときの細い道に使う、最小の MQTT 3.1.1 クライアント(WebSocket 上)。
// 使うのは「1つの話題を聞く・好きな話題へ流す」だけ。届くことの保証(QoS)は使わず、上の層のやり直しに任せる。

const utf8 = new TextEncoder();

/** 先頭に長さ(2バイト)のついた文字列 */
function text(s: string): number[] {
  const b = utf8.encode(s);
  return [b.length >> 8, b.length & 255, ...b];
}

/** 種類と中身から、送る1包みを作る */
function frame(head: number, body: ArrayLike<number>): Uint8Array<ArrayBuffer> {
  const len: number[] = [];
  let n = body.length;
  do {
    len.push((n & 127) | (n > 127 ? 128 : 0));
    n >>= 7;
  } while (n > 0);
  const out = new Uint8Array(1 + len.length + body.length);
  out[0] = head;
  out.set(len, 1);
  out.set(body, 1 + len.length);
  return out;
}

/** この秒数だけ何も送らないと切られるので、その半分の間隔で合図を送る */
const KEEP_ALIVE = 50;

export class Mqtt {
  /** 話題を聞き始めた(true) / 切れた(false。以後このオブジェクトは使えない) */
  onState: ((up: boolean) => void) | null = null;
  onMessage: ((data: Uint8Array) => void) | null = null;
  up = false;
  private readonly ws: WebSocket;
  private readonly topic: string;
  private rest = new Uint8Array(0);
  private timer: ReturnType<typeof setInterval> | undefined;
  /** 生存確認の返事を待つ時計 */
  private pong: ReturnType<typeof setTimeout> | undefined;
  private done = false;

  constructor(url: string, topic: string, clientId: string) {
    this.topic = topic;
    this.ws = new WebSocket(url, 'mqtt');
    this.ws.binaryType = 'arraybuffer';
    // 接続: 規約名 MQTT、版 4(= 3.1.1)、前回の続きなし(0x02)
    this.ws.onopen = () => this.ws.send(frame(0x10, [...text('MQTT'), 4, 2, 0, KEEP_ALIVE, ...text(clientId)]));
    this.ws.onmessage = (e) => this.read(new Uint8Array(e.data as ArrayBuffer));
    this.ws.onclose = this.ws.onerror = () => this.close();
  }

  publish(topic: string, data: Uint8Array): void {
    if (!this.up) return;
    const t = text(topic);
    const body = new Uint8Array(t.length + data.length);
    body.set(t);
    body.set(data, t.length);
    this.ws.send(frame(0x30, body));
  }

  close(): void {
    if (this.done) return;
    this.done = true;
    clearInterval(this.timer);
    clearTimeout(this.pong);
    if (this.ws.readyState === 1) this.ws.send(frame(0xe0, []));
    this.ws.onopen = this.ws.onmessage = this.ws.onclose = this.ws.onerror = null;
    this.ws.close();
    this.up = false;
    this.onState?.(false);
  }

  /** 1つの WebSocket の塊に、包みが半分だけ・複数まとめて入っていることがある */
  private read(d: Uint8Array): void {
    let b = d;
    if (this.rest.length > 0) {
      b = new Uint8Array(this.rest.length + d.length);
      b.set(this.rest);
      b.set(d, this.rest.length);
    }
    let i = 0;
    while (!this.done) {
      let n = 0;
      let k = 1;
      for (; ; k++) {
        const v = b[i + k];
        if (v === undefined) break;
        n += (v & 127) * 128 ** (k - 1);
        if (v < 128) break;
      }
      const at = i + k + 1;
      if (b[i + k] === undefined || b.length < at + n) break;
      this.take(b[i], b.subarray(at, at + n));
      i = at + n;
    }
    this.rest = b.slice(i);
  }

  private take(head: number, b: Uint8Array): void {
    const kind = head >> 4;
    if (kind === 2) {
      // 接続の返事。0 以外は断られた
      if (b[1] !== 0) this.close();
      else this.ws.send(frame(0x82, [0, 1, ...text(this.topic), 0]));
    } else if (kind === 9) {
      // 「話題を聞く」の返事。0x80 は断られた
      if (b[2] & 0x80) {
        this.close();
        return;
      }
      this.up = true;
      this.timer = setInterval(() => this.ping(), (KEEP_ALIVE / 2) * 1000);
      this.onState?.(true);
    } else if (kind === 3) {
      const skip = 2 + (b[0] << 8) + b[1] + (head & 6 ? 2 : 0);
      this.onMessage?.(b.slice(skip));
    } else if (kind === 13) {
      clearTimeout(this.pong);
      this.pong = undefined;
    }
  }

  /** 生きているか確かめる。返事がなければ閉じる */
  ping(): void {
    if (!this.up || this.pong) return;
    this.pong = setTimeout(() => this.close(), 5000);
    this.ws.send(frame(0xc0, []));
  }
}

/** SHA-256(16進)。crypto.subtle は http:// で開いたときに使えないので自前で持つ */
export function sha256(s: string): string {
  // 定数は「素数の平方根・立方根の小数部」。表を書き写す代わりに計算する
  const frac = (x: number): number => ((x - Math.floor(x)) * 4294967296) | 0;
  const h: number[] = [];
  const k: number[] = [];
  for (let p = 2; k.length < 64; p++) {
    let prime = true;
    for (let q = 2; q * q <= p; q++) if (p % q === 0) prime = false;
    if (!prime) continue;
    if (h.length < 8) h.push(frac(Math.sqrt(p)));
    k.push(frac(Math.cbrt(p)));
  }
  const src = utf8.encode(s);
  const b = new Uint8Array(((src.length + 72) >> 6) << 6);
  b.set(src);
  b[src.length] = 128;
  const v = new DataView(b.buffer);
  v.setUint32(b.length - 4, src.length * 8);
  const w = new Int32Array(64);
  const rot = (x: number, n: number): number => (x >>> n) | (x << (32 - n));
  for (let at = 0; at < b.length; at += 64) {
    const r = h.slice();
    for (let i = 0; i < 64; i++) {
      if (i < 16) w[i] = v.getInt32(at + i * 4);
      else {
        const x = w[i - 15];
        const y = w[i - 2];
        w[i] = w[i - 16] + (rot(x, 7) ^ rot(x, 18) ^ (x >>> 3)) + w[i - 7] + (rot(y, 17) ^ rot(y, 19) ^ (y >>> 10));
      }
      const [a, , , , e, f, g] = r;
      const t1 = (r[7] + (rot(e, 6) ^ rot(e, 11) ^ rot(e, 25)) + ((e & f) ^ (~e & g)) + k[i] + w[i]) | 0;
      const t2 = ((rot(a, 2) ^ rot(a, 13) ^ rot(a, 22)) + ((a & r[1]) ^ (a & r[2]) ^ (r[1] & r[2]))) | 0;
      r.pop();
      r.unshift((t1 + t2) | 0);
      r[4] = (r[4] + t1) | 0;
    }
    for (let i = 0; i < 8; i++) h[i] = (h[i] + r[i]) | 0;
  }
  return h.map((x) => (x >>> 0).toString(16).padStart(8, '0')).join('');
}
