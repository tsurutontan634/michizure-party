// 親と子1人をつなぐ「線」の形と、線が作り直されても文字列を必ず届ける仕組み。

export type LinkState = 'open' | 'lost' | 'closed';
/** direct 直接 / relay WebRTC の中継 / mqtt 公開の MQTT を通す細い道 / local 自分 / ? 分からない */
export type Route = 'direct' | 'relay' | 'mqtt' | 'local' | '?';
/** left = 相手が閉じた / net = 回線が切れた、つながらなかった */
export type Cause = 'left' | 'net';

export interface NetLink {
  /** 順不同・欠落あり。遅れて届くくらいなら捨てる */
  sendFast(d: Uint8Array): void;
  /** 順番どおり必ず届く。長い文字列は内部で分割する */
  sendSafe(s: string): void;
  onFast: ((d: Uint8Array) => void) | null;
  onSafe: ((s: string) => void) | null;
  /** lost は一時的な切断(自動で復帰を試みる) */
  onState: ((s: LinkState) => void) | null;
  readonly state: LinkState;
  /** 往復ミリ秒。まだ分からなければ 0 */
  readonly rtt: number;
  readonly route: Route;
  close(): void;
}

/** 開いた接続1本。RtcLink が、これを取り替えながら1本の線に見せる */
export interface Line {
  onSafe: ((s: string) => void) | null;
  onFast: ((d: Uint8Array) => void) | null;
  onDead: ((why: Cause) => void) | null;
  onWeak: ((weak: boolean) => void) | null;
  /** 真なら、sendSafe でも失われることがある(上の層が送り直す) */
  readonly lossy: boolean;
  sendSafe(s: string): void;
  sendFast(d: Uint8Array): void;
  stats(): Promise<{ route: Route; rtt: number }>;
  /** quiet = 新しい線に乗り換えたので閉じる。相手が乗り換え終わる前に「さようなら」を届けない */
  close(quiet?: boolean): void;
}

/** 0-9a-z の乱数の文字列(1文字あたり約5ビット) */
export function randomId(n: number): string {
  const b = new Uint8Array(n);
  crypto.getRandomValues(b);
  let s = '';
  for (let i = 0; i < n; i++) s += (b[i] % 36).toString(36);
  return s;
}

/** 1片の文字数。日本語でも(1文字3バイト)どのブラウザでも通る 64KB 未満に収まる */
const PIECE = 16000;
/** 受け取りの返事をまとめる数 */
const ACK_EVERY = 8;

/**
 * 順番どおり必ず届く文字列の線。
 * WebRTC の線は、作り直すと送りかけの中身が消える。番号をつけて控えておき、
 * つなぎ直した相手が同じ相手なら続きから送り直し、別の相手(再読み込み後)なら控えを捨てる。
 *
 * 線に流す片の形(1文字目が種類)
 *   H 名札,知っている流れ,そこから受け取った数,一言  … つながるたびに最初に送る
 *   S 流れ,番号                                      … 相手の H を見て「この流れの、この番号から送る」
 *   P 番号:中身(続きあり) / E 番号:中身(ここで終わり)
 *   A 受け取った数
 *   h 中身は H と同じ。「そちらの H が届いていないので、もう一度ください」
 */
export class SafePipe {
  onMessage: ((s: string) => void) | null = null;
  /**
   * 相手の挨拶が届いて使えるようになった。fresh = 初めての相手(再読み込みで別人になった場合も)。
   * note は、相手がこの線の attach に添えた一言
   */
  onReady: ((fresh: boolean, note: string) => void) | null = null;
  ready = false;

  private out: ((piece: string) => void) | null = null;
  private readonly id = randomId(8);
  private stream = randomId(8);
  private sent = 0; // 送った片の数
  private kept: string[] = []; // まだ受領が確認できていない片(古い順)
  private pushed = 0; // kept のうち、今の線に流し終えた数
  private peer = ''; // 相手の名札
  private from = ''; // 受け取っている流れ
  private got = 0; // そこから受け取った片の数
  private acked = 0;
  private part = '';
  private note = '';
  /** 前に催促したときの、届いたと分かっている数 */
  private asked = -1;

  /**
   * 新しい線につながった。out は1片を線へ流す関数(失敗しても例外を出さないこと)。
   * note は控えに残らず、この線とともに消える。だから2人とも「この線で交わした一言」の同じ組を見ることになる
   */
  attach(out: (piece: string) => void, note = ''): void {
    this.out = out;
    this.ready = false;
    this.note = note;
    this.asked = -1;
    this.hail('H');
  }
  private hail(kind: 'H' | 'h'): void {
    this.out?.(`${kind}${this.id},${this.from},${this.got},${this.note}`);
  }
  /** 片が失われることのある道で、1秒に1回ほど呼ぶ。挨拶や、受領の来ない分を送り直す */
  nag(): void {
    if (!this.out) return;
    if (!this.ready) this.hail('h');
    else if (this.kept.length > 0) {
      const done = this.sent - this.kept.length;
      if (this.asked === done) {
        this.out(`S${this.stream},${done + 1}`);
        this.pushed = 0;
        this.pump();
        this.asked = -1; // 送り直した分の受領を、もう1回分待つ
      } else this.asked = done;
    }
  }
  detach(): void {
    this.out = null;
    this.ready = false;
  }

  send(s: string): void {
    let i = 0;
    do {
      let j = Math.min(i + PIECE, s.length);
      // 絵文字などの2つ組の文字を途中で切ると壊れるので、手前で切る
      if (j < s.length && (s.charCodeAt(j - 1) & 0xfc00) === 0xd800) j--;
      this.kept.push(`${j < s.length ? 'P' : 'E'}${++this.sent}:${s.slice(i, j)}`);
      i = j;
    } while (i < s.length);
    this.pump();
  }

  /** 相手に届いたと確認できていない片の数 */
  get waiting(): number {
    return this.kept.length;
  }

  /** 受け取った数を知らせる(定期的にも呼ぶ)。知らせることが無ければ何もしない */
  ack(): void {
    if (this.out && this.ready && this.got > this.acked) {
      this.acked = this.got;
      this.out(`A${this.got}`);
    }
  }

  /** 線から1片が届いた */
  recv(piece: string): void {
    const kind = piece[0];
    if (kind === 'P' || kind === 'E') this.recvPart(piece, kind === 'E');
    else if (kind === 'A') this.confirm(Number(piece.slice(1)));
    else if (kind === 'S') {
      const [stream, n] = piece.slice(1).split(',');
      if (stream !== this.from || Number(n) > this.got + 1) {
        this.from = stream;
        this.got = this.acked = Number(n) - 1;
        this.part = '';
      }
    } else if (kind === 'H' || kind === 'h') {
      if (kind === 'h') this.hail('H');
      this.greet(piece);
    }
  }

  private greet(piece: string): void {
    const [id, known, n] = piece.slice(1).split(',', 3);
    const fresh = id !== this.peer;
    if (known === this.stream) this.confirm(Number(n));
    else if (fresh && this.peer) {
      // 前の相手あての控えは、新しい相手には意味がない
      this.kept = [];
      this.sent = 0;
      this.stream = randomId(8);
    }
    this.peer = id;
    this.out?.(`S${this.stream},${this.sent - this.kept.length + 1}`);
    this.pushed = 0;
    this.ready = true;
    this.pump();
    this.onReady?.(fresh, piece.slice(4 + id.length + known.length + n.length));
  }

  private recvPart(piece: string, end: boolean): void {
    const c = piece.indexOf(':');
    const n = Number(piece.slice(1, c));
    if (n !== this.got + 1) {
      if (n <= this.got) this.acked = Math.min(this.acked, this.got - 1); // 送り直しで重なった分。受領が届いていないので、もう一度知らせる
      return;
    }
    this.got++;
    this.part += piece.slice(c + 1);
    if (this.got - this.acked >= ACK_EVERY) this.ack();
    if (!end) return;
    const s = this.part;
    this.part = '';
    this.onMessage?.(s);
  }

  private pump(): void {
    if (!this.out || !this.ready) return;
    while (this.pushed < this.kept.length) this.out(this.kept[this.pushed++]);
  }

  private confirm(n: number): void {
    const drop = n - (this.sent - this.kept.length); // kept の先頭は (sent - kept.length + 1) 番
    if (drop <= 0) return;
    this.kept.splice(0, drop);
    this.pushed = Math.max(0, this.pushed - drop);
  }
}
