// 盤面データの複製・照合・乱数。盤面は「素のデータ」だけで作る。
// 名前が $ で始まる項目は「作ったら二度と書き換えない」約束のデータで、複製のとき中身をコピーしない。

export function clone<T>(v: T): T {
  if (v === null || typeof v !== 'object') return v;
  if (Array.isArray(v)) {
    const n = v.length;
    const a: any[] = new Array(n);
    for (let i = 0; i < n; i++) {
      const e = v[i];
      a[i] = e !== null && typeof e === 'object' ? clone(e) : e;
    }
    return a as any;
  }
  const o: any = {};
  for (const k in v) {
    const e = (v as any)[k];
    o[k] = e !== null && typeof e === 'object' && k.charCodeAt(0) !== 36 ? clone(e) : e;
  }
  return o;
}

const f64 = new Float64Array(1);
const u32 = new Uint32Array(f64.buffer);

/** 盤面全体の指紋(32bit)。2台の計算がズレていないかの照合に使う */
export function hashState(v: unknown, h = 0x811c9dc5): number {
  if (typeof v === 'number') {
    f64[0] = v === 0 ? 0 : v; // -0 と 0 を同じに扱う
    h = Math.imul(h ^ u32[0], 0x01000193);
    h = Math.imul(h ^ u32[1], 0x01000193);
    return (h ^ (h >>> 15)) >>> 0;
  }
  if (typeof v === 'string') {
    for (let i = 0; i < v.length; i++) h = Math.imul(h ^ v.charCodeAt(i), 0x01000193);
    return (h ^ v.length) >>> 0;
  }
  if (typeof v === 'boolean') return Math.imul(h ^ (v ? 7 : 3), 0x01000193) >>> 0;
  if (v === null || v === undefined) return Math.imul(h ^ 11, 0x01000193) >>> 0;
  if (Array.isArray(v)) {
    h = Math.imul(h ^ v.length, 0x01000193) >>> 0;
    for (let i = 0; i < v.length; i++) h = hashState(v[i], h);
    return h >>> 0;
  }
  if (typeof v === 'object') {
    for (const k in v as any) {
      if (k.charCodeAt(0) === 36) continue;
      h = hashState((v as any)[k], hashState(k, h));
    }
    return h >>> 0;
  }
  return h >>> 0;
}

/** 盤面の中に乱数の種を持つもの */
export interface HasRng {
  rng: number;
}
/** 0以上1未満の乱数。盤面 s の種を進める(計算結果は全環境で同じ) */
export function rnd(s: HasRng): number {
  let t = (s.rng = (s.rng + 0x6d2b79f5) >>> 0);
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
/** 0..n-1 の整数 */
export function rndInt(s: HasRng, n: number): number {
  return Math.floor(rnd(s) * n);
}
export function rndRange(s: HasRng, lo: number, hi: number): number {
  return lo + (hi - lo) * rnd(s);
}
