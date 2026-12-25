// QRコードを作る(バイト列、誤り訂正 M、型番 1〜10)。外の部品を使わないための、必要な分だけの実装
/** 型番ごとの [誤り訂正の語数(1ブロック), ブロック数, 1ブロックのデータ語数, 1語多いブロック数] */
const EC: readonly (readonly [number, number, number, number])[] = [
  [10, 1, 16, 0], [16, 1, 28, 0], [26, 1, 44, 0], [18, 2, 32, 0], [24, 2, 43, 0], [16, 4, 27, 0], [18, 4, 31, 0], [22, 2, 38, 2], [22, 3, 36, 2], [26, 4, 43, 1],
];
const ALIGN: readonly (readonly number[])[] = [[], [6, 18], [6, 22], [6, 26], [6, 30], [6, 34], [6, 22, 38], [6, 24, 42], [6, 26, 46], [6, 28, 50]];

const EXP = new Uint8Array(512);
const LOG = new Uint8Array(256);
for (let i = 0, x = 1; i < 255; i++) {
  EXP[i] = EXP[i + 255] = x;
  LOG[x] = i;
  x = (x << 1) ^ (x & 128 ? 0x11d : 0);
}
const mul = (a: number, b: number): number => (a && b ? EXP[LOG[a] + LOG[b]] : 0);
/** 誤り訂正の語 */
function rest(data: readonly number[], n: number): number[] {
  let g = [1];
  for (let i = 0; i < n; i++) {
    const t = new Array(g.length + 1).fill(0);
    g.forEach((c, j) => ((t[j] ^= c), (t[j + 1] ^= mul(c, EXP[i]))));
    g = t;
  }
  const r = [...data, ...new Array(n).fill(0)];
  for (let i = 0; i < data.length; i++) {
    const c = r[i];
    if (c) for (let j = 1; j < g.length; j++) r[i + j] ^= mul(g[j], c);
  }
  return r.slice(data.length);
}
const MASK: readonly ((r: number, c: number) => boolean)[] = [
  (r, c) => (r + c) % 2 === 0, (r) => r % 2 === 0, (_, c) => c % 3 === 0, (r, c) => (r + c) % 3 === 0,
  (r, c) => ((r >> 1) + Math.floor(c / 3)) % 2 === 0, (r, c) => ((r * c) % 2) + ((r * c) % 3) === 0,
  (r, c) => (((r * c) % 2) + ((r * c) % 3)) % 2 === 0, (r, c) => (((r + c) % 2) + ((r * c) % 3)) % 2 === 0,
];
/** 文字列 → 黒なら true の升目(行・列)。まわりの余白は含まない(描くときに4升ぶん空ける) */
export function qr(s: string): boolean[][] {
  const bytes = [...new TextEncoder().encode(s)];
  const v = EC.findIndex(([, b, d, more], i) => b * d + more * (d + 1) >= bytes.length + (i < 9 ? 2 : 3)) + 1;
  if (!v) throw new Error('長すぎる');
  const [ecn, b1, d1, b2] = EC[v - 1];
  const size = v * 4 + 17;
  // 1) データの語
  const bits: number[] = [];
  const put = (x: number, n: number): void => {
    for (let i = n - 1; i >= 0; i--) bits.push((x >> i) & 1);
  };
  const total = b1 * d1 + b2 * (d1 + 1);
  put(4, 4);
  put(bytes.length, v < 10 ? 8 : 16);
  bytes.forEach((x) => put(x, 8));
  put(0, Math.min(4, total * 8 - bits.length));
  while (bits.length % 8) bits.push(0);
  const words: number[] = [];
  for (let i = 0; i < bits.length; i += 8) words.push(bits.slice(i, i + 8).reduce((a, x) => a * 2 + x, 0));
  for (let i = 0; words.length < total; i++) words.push(i % 2 ? 0x11 : 0xec);
  // 2) ブロックに分けて、誤り訂正を付け、互い違いに並べる
  const blocks: number[][] = [];
  for (let i = 0, at = 0; i < b1 + b2; i++) {
    const n = i < b1 ? d1 : d1 + 1;
    blocks.push(words.slice(at, at + n));
    at += n;
  }
  const ecs = blocks.map((b) => rest(b, ecn));
  const all: number[] = [];
  for (let i = 0; i <= d1; i++) for (const b of blocks) if (i < b.length) all.push(b[i]);
  for (let i = 0; i < ecn; i++) for (const e of ecs) all.push(e[i]);
  // 3) 決まった模様
  const m: (boolean | null)[][] = Array.from({ length: size }, () => new Array(size).fill(null));
  const fix = Array.from({ length: size }, () => new Array(size).fill(false));
  const set = (r: number, c: number, on: boolean): void => {
    if (r < 0 || c < 0 || r >= size || c >= size) return;
    m[r][c] = on;
    fix[r][c] = true;
  };
  for (const [r0, c0] of [[0, 0], [0, size - 7], [size - 7, 0]])
    for (let r = -1; r < 8; r++) for (let c = -1; c < 8; c++) set(r0 + r, c0 + c, r >= 0 && r < 7 && c >= 0 && c < 7 && (r === 0 || r === 6 || c === 0 || c === 6 || (r > 1 && r < 5 && c > 1 && c < 5)));
  const al = ALIGN[v - 1];
  for (const r0 of al)
    for (const c0 of al) {
      if (fix[r0][c0]) continue;
      for (let r = -2; r < 3; r++) for (let c = -2; c < 3; c++) set(r0 + r, c0 + c, Math.max(Math.abs(r), Math.abs(c)) !== 1);
    }
  for (let i = 8; i < size - 8; i++) {
    if (!fix[6][i]) set(6, i, i % 2 === 0);
    if (!fix[i][6]) set(i, 6, i % 2 === 0);
  }
  for (let i = 0; i < 9; i++) {
    if (!fix[8][i]) set(8, i, false);
    if (!fix[i][8]) set(i, 8, false);
    if (i < 8) set(8, size - 1 - i, false), set(size - 1 - i, 8, false);
  }
  set(size - 8, 8, true);
  if (v > 6) {
    let e = v;
    for (let i = 0; i < 12; i++) e = (e << 1) ^ (e >> 11 ? 0x1f25 : 0);
    const x = (v << 12) | e;
    for (let i = 0; i < 18; i++) {
      const on = ((x >> i) & 1) === 1;
      set(Math.floor(i / 3), size - 11 + (i % 3), on);
      set(size - 11 + (i % 3), Math.floor(i / 3), on);
    }
  }
  // 4) 右下から、2列ずつ上下に折り返しながら並べる
  let k = 0;
  let up = true;
  for (let c = size - 1; c > 0; c -= 2) {
    if (c === 6) c--;
    for (let i = 0; i < size; i++) {
      const r = up ? size - 1 - i : i;
      for (const q of [c, c - 1]) {
        if (fix[r][q]) continue;
        m[r][q] = k < all.length * 8 ? ((all[k >> 3] >> (7 - (k & 7))) & 1) === 1 : false;
        k++;
      }
    }
    up = !up;
  }
  // 5) 8通りの反転のうち、いちばん読みやすい物を選ぶ
  let best: boolean[][] = [];
  let low = Infinity;
  MASK.forEach((f, id) => {
    const g = m.map((row, r) => row.map((x, c) => (fix[r][c] ? !!x : !!x !== f(r, c))));
    let e = id; // 誤り訂正 M は 00
    for (let i = 0; i < 10; i++) e = (e << 1) ^ (e >> 9 ? 0x537 : 0);
    const x = ((id << 10) | e) ^ 0x5412;
    for (let i = 0; i < 15; i++) {
      const on = ((x >> i) & 1) === 1;
      if (i < 6) g[i][8] = on;
      else if (i < 8) g[i + 1][8] = on;
      else g[size - 15 + i][8] = on;
      if (i < 8) g[8][size - 1 - i] = on;
      else if (i < 9) g[8][15 - i] = on;
      else g[8][14 - i] = on;
    }
    g[size - 8][8] = true;
    const p = penalty(g);
    if (p < low) (low = p), (best = g);
  });
  return best;
}
/** 読みにくさの点(同じ色の続き・2x2のかたまり・位置決めに似た並び・黒の割合) */
function penalty(g: boolean[][]): number {
  const n = g.length;
  let p = 0;
  let dark = 0;
  for (let t = 0; t < 2; t++)
    for (let i = 0; i < n; i++) {
      let run = 0;
      let h = 0;
      for (let j = 0; j < n; j++) {
        const x = t ? g[j][i] : g[i][j];
        run = j && x === (t ? g[j - 1][i] : g[i][j - 1]) ? run + 1 : 1;
        if (run === 5) p += 3;
        else if (run > 5) p++;
        h = ((h << 1) | (x ? 1 : 0)) & 0x7ff;
        if (j > 9 && (h === 0x5d0 || h === 0x05d)) p += 40;
        if (!t && x) dark++;
      }
    }
  for (let i = 1; i < n; i++) for (let j = 1; j < n; j++) if (g[i][j] === g[i - 1][j] && g[i][j] === g[i][j - 1] && g[i][j] === g[i - 1][j - 1]) p += 3;
  return p + Math.floor(Math.abs((dark * 20) / (n * n) - 10)) * 10;
}
/** 描く。(x,y) は左上、w は余白(4升)込みの一辺 */
export function drawQr(c: CanvasRenderingContext2D, m: boolean[][], x: number, y: number, w: number): void {
  const u = w / (m.length + 8);
  c.fillStyle = '#ffffff';
  c.fillRect(x, y, w, w);
  c.fillStyle = '#14121f';
  c.beginPath();
  // 升目の境目に白い筋が出ないよう、横に続く黒は1本の帯で塗り、少しだけ重ねる
  m.forEach((row, r) => {
    for (let i = 0; i < row.length; i++) {
      if (!row[i]) continue;
      let j = i;
      while (j + 1 < row.length && row[j + 1]) j++;
      c.rect(x + (i + 4) * u, y + (r + 4) * u, (j - i + 1) * u, u * 1.03);
      i = j;
    }
  });
  c.fill();
}
