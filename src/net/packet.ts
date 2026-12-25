// 速い線で送る包み。欠けても次の包みで取り返せるよう、受領が確認できていない分を毎回全部入れる。
// 中身はビット単位で詰める(ふつう 15〜40 バイト)。
//   上り(子 → 親) Up   … 自分の入力
//   下り(親 → 子) Down … 確定した4席ぶんの入力と、指図
import { PICK_SHIFT, SEATS, TX_SHIFT, TY_SHIFT } from '../core/types.ts';
import type { Cue } from '../core/types.ts';

export interface Up {
  /** 盤面の版の印(8bit)。違う版の包みは、受領や入力として読まない */
  wid: number;
  /** 送った時刻(ミリ秒の下16bit) */
  time: number;
  /** 子が測った往復ミリ秒(4ミリ秒刻み、4092 まで) */
  rtt: number;
  /** 次に欲しい、確定した入力の番号(= その手前までは受け取った) */
  ack: number;
  /** words[0] の入力番号と、自分の入力 */
  first: number;
  words: number[];
  /** 照合値をとった盤面番号。まだ無ければ -1 */
  hashFrame: number;
  hash: number;
}
export interface Row {
  in: readonly number[];
  /** この入力と一緒に渡す指図。ふつうは null */
  cues: Cue[] | null;
}
export interface Down {
  wid: number;
  /** 親の今の盤面番号 */
  frame: number;
  /** 最後に届いた上りの time と、そこから親の手元で待たせたミリ秒。まだ無ければ time は -1 */
  time: number;
  held: number;
  /** その上りの入力が、親で使う時より何フレーム早く届いたか(負なら遅刻) */
  early: number;
  /** 次に欲しい、この子の入力番号 */
  ack: number;
  /** rows[0] の入力番号 */
  first: number;
  rows: Row[];
}

/** 1包みに入れられる入力の数 */
export const MAX_ROWS = 127;
/** 1包みの大きさの目安(ビット)。これを超えたら、残りは次の包みで送る。通信路の1包み(約1200バイト)に収める */
const FULL = 1100 * 8;

const buf = new Uint8Array(4096);
let pos = 0; // ビット単位の位置
let src: Uint8Array = buf;

function put(v: number, n: number): void {
  for (let left = n; left > 0; ) {
    const off = pos & 7;
    const take = Math.min(8 - off, left);
    if (off === 0) buf[pos >> 3] = 0;
    // v の下位から take ビットずつ
    buf[pos >> 3] |= ((v >>> (n - left)) & ((1 << take) - 1)) << off;
    pos += take;
    left -= take;
  }
}
function get(n: number): number {
  let v = 0;
  for (let left = n; left > 0; ) {
    const off = pos & 7;
    const take = Math.min(8 - off, left);
    v |= (((src[pos >> 3] ?? 0) >>> off) & ((1 << take) - 1)) << (n - left);
    pos += take;
    left -= take;
  }
  return v >>> 0;
}
/** 小さい数ほど短い、0以上の整数 */
function putVar(v: number): void {
  while (v > 127) {
    put((v & 127) | 128, 8);
    v = Math.floor(v / 128);
  }
  put(v, 8);
}
function getVar(): number {
  let v = 0;
  let m = 1;
  for (let i = 0; i < 6; i++) {
    const b = get(8);
    v += (b & 127) * m;
    if (b < 128) return v;
    m *= 128;
  }
  return v;
}
/** 0に近いほど短い、負もある整数 */
const putSigned = (v: number): void => putVar(v < 0 ? -v * 2 - 1 : v * 2);
function getSigned(): number {
  const v = getVar();
  return v & 1 ? -(v + 1) / 2 : v / 2;
}

/** 入力の中身のまとまり(pad.ts の並びと同じ): ボタンと指の有無 / 指の x / 指の y / 一覧の番号 */
const PARTS: readonly (readonly [number, number])[] = [
  [0, TX_SHIFT],
  [TX_SHIFT, TY_SHIFT - TX_SHIFT],
  [TY_SHIFT, PICK_SHIFT - TY_SHIFT],
  [PICK_SHIFT, 30 - PICK_SHIFT],
];
function putWord(w: number, prev: number): void {
  if (w === prev) {
    put(0, 1);
    return;
  }
  put(1, 1);
  for (const [at, n] of PARTS) {
    const a = (w >>> at) & ((1 << n) - 1);
    if (a === ((prev >>> at) & ((1 << n) - 1))) put(0, 1);
    else {
      put(1, 1);
      put(a, n);
    }
  }
}
function getWord(prev: number): number {
  if (!get(1)) return prev;
  let w = 0;
  for (const [at, n] of PARTS) w |= (get(1) ? get(n) : (prev >>> at) & ((1 << n) - 1)) << at;
  return w | 0;
}


export function encodeUp(p: Up): Uint8Array {
  pos = 0;
  const n = Math.min(p.words.length, MAX_ROWS);
  put(p.wid, 8);
  put(p.time, 16);
  put(Math.max(0, Math.min(1023, Math.round(p.rtt / 4))), 10);
  put(p.hashFrame >= 0 ? 1 : 0, 1);
  put(n, 7);
  putVar(p.ack);
  putSigned(p.first - p.ack);
  if (p.hashFrame >= 0) {
    putSigned(p.ack - p.hashFrame);
    put(p.hash, 32);
  }
  let prev = 0;
  for (let i = 0; i < n; i++) {
    putWord(p.words[i], prev);
    prev = p.words[i];
  }
  return buf.slice(0, (pos + 7) >> 3);
}
/** 壊れていたら null */
export function decodeUp(d: Uint8Array): Up | null {
  src = d;
  pos = 0;
  const wid = get(8);
  const time = get(16);
  const rtt = get(10) * 4;
  const has = get(1);
  const n = get(7);
  const ack = getVar();
  const first = ack + getSigned();
  const hashFrame = has ? ack - getSigned() : -1;
  const hash = has ? get(32) : 0;
  const words: number[] = [];
  let prev = 0;
  for (let i = 0; i < n; i++) words.push((prev = getWord(prev)));
  return pos > d.length * 8 ? null : { wid, time, rtt, ack, first, words, hashFrame, hash };
}

const utf8 = new TextEncoder();
const text = new TextDecoder();
const ZERO: readonly number[] = new Array(SEATS).fill(0);

export function encodeDown(p: Down): Uint8Array {
  pos = 0;
  put(p.wid, 8);
  put(p.time >= 0 ? 1 : 0, 1);
  const nAt = pos;
  put(0, 7); // 行の数は、入れ終わってから書く
  putVar(p.frame);
  if (p.time >= 0) {
    put(p.time, 16);
    putVar(Math.min(60000, Math.round(p.held)));
    putSigned(p.early);
  }
  putSigned(p.ack - p.frame);
  putSigned(p.first - p.frame);
  let prev = ZERO;
  let n = 0;
  for (; n < p.rows.length && n < MAX_ROWS && (pos < FULL || n === 0); n++) {
    const r = p.rows[n];
    const same = !r.cues && r.in.every((w, i) => w === prev[i]);
    put(same ? 0 : 1, 1); // だれも動きを変えていない行は 1bit
    if (same) continue;
    for (let i = 0; i < SEATS; i++) putWord(r.in[i], prev[i]);
    put(r.cues ? 1 : 0, 1);
    if (r.cues) {
      const b = utf8.encode(JSON.stringify(r.cues));
      putVar(b.length);
      for (const v of b) put(v, 8);
    }
    prev = r.in;
  }
  const end = pos;
  pos = nAt;
  buf[pos >> 3] &= ~(127 << (pos & 7)); // 1 + 7bit なので、必ず1バイトに収まっている
  buf[pos >> 3] |= n << (pos & 7);
  return buf.slice(0, (end + 7) >> 3);
}
/** 壊れていたら null */
export function decodeDown(d: Uint8Array): Down | null {
  src = d;
  pos = 0;
  const wid = get(8);
  const has = get(1);
  const n = get(7);
  const frame = getVar();
  const time = has ? get(16) : -1;
  const held = has ? getVar() : 0;
  const early = has ? getSigned() : 0;
  const ack = frame + getSigned();
  const first = frame + getSigned();
  const rows: Row[] = [];
  let prev = ZERO;
  for (let i = 0; i < n; i++) {
    if (!get(1)) {
      rows.push({ in: prev, cues: null });
      continue;
    }
    const row: number[] = [];
    for (let k = 0; k < SEATS; k++) row.push(getWord(prev[k]));
    let cues: Cue[] | null = null;
    if (get(1)) {
      const len = getVar();
      if (pos + len * 8 > d.length * 8) return null;
      const b = new Uint8Array(len);
      for (let k = 0; k < len; k++) b[k] = get(8);
      try {
        cues = JSON.parse(text.decode(b));
      } catch {
        return null;
      }
    }
    rows.push({ in: row, cues });
    prev = row;
  }
  return pos > d.length * 8 ? null : { wid, frame, time, held, early, ack, first, rows };
}
