// 音の波形を計算だけで作る部品。WebAudio には触らないので、Node でもそのまま試せる。
// 盤面の計算ではないので Math.sin などを使ってよい(2台で最後の桁が違っても困らない)。

export type Rng = () => number;

/** 種つき乱数。毎回同じ音色になるよう、波形づくりでは Math.random を使わない */
export function seeded(seed: number): Rng {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), s | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const TAU = Math.PI * 2;

// ───────── フィルタ ─────────

/** 2次フィルタの係数 [b0 b1 b2 a1 a2] */
export type Coef = readonly [number, number, number, number, number];
export type FilterKind = 'lp' | 'hp' | 'bp' | 'ap' | 'peak' | 'ls' | 'hs';

export function biquad(kind: FilterKind, f: number, q: number, sr: number, db = 0): Coef {
  const w = (TAU * Math.min(f, sr * 0.46)) / sr;
  const c = Math.cos(w);
  const al = Math.sin(w) / (2 * q);
  const A = Math.pow(10, db / 40);
  let b0 = 1;
  let b1 = 0;
  let b2 = 0;
  let a0 = 1 + al;
  let a1 = -2 * c;
  let a2 = 1 - al;
  if (kind === 'lp') {
    b0 = (1 - c) / 2;
    b1 = 1 - c;
    b2 = b0;
  } else if (kind === 'hp') {
    b0 = (1 + c) / 2;
    b1 = -(1 + c);
    b2 = b0;
  } else if (kind === 'bp') {
    b0 = al;
    b2 = -al;
  } else if (kind === 'ap') {
    b0 = 1 - al;
    b1 = -2 * c;
    b2 = 1 + al;
  } else if (kind === 'peak') {
    b0 = 1 + al * A;
    b1 = -2 * c;
    b2 = 1 - al * A;
    a0 = 1 + al / A;
    a2 = 1 - al / A;
  } else {
    const s = kind === 'ls' ? 1 : -1;
    const r = 2 * Math.sqrt(A) * al;
    b0 = A * (A + 1 - s * (A - 1) * c + r);
    b1 = s * 2 * A * (A - 1 - s * (A + 1) * c);
    b2 = A * (A + 1 - s * (A - 1) * c - r);
    a0 = A + 1 + s * (A - 1) * c + r;
    a1 = -s * 2 * (A - 1 + s * (A + 1) * c);
    a2 = A + 1 + s * (A - 1) * c - r;
  }
  return [b0 / a0, b1 / a0, b2 / a0, a1 / a0, a2 / a0];
}

/** x をその場で書き換える */
export function filt(x: Float32Array, k: Coef): Float32Array {
  const [b0, b1, b2, a1, a2] = k;
  let z1 = 0;
  let z2 = 0;
  for (let i = 0; i < x.length; i++) {
    const v = x[i];
    const y = b0 * v + z1;
    z1 = b1 * v - a1 * y + z2;
    z2 = b2 * v - a2 * y;
    x[i] = y;
  }
  return x;
}

/** フィルタが周波数 f の音を何倍にするか */
export function gainAt(k: Coef, f: number, sr: number): number {
  const w = (TAU * f) / sr;
  const c1 = Math.cos(w);
  const s1 = Math.sin(w);
  const c2 = Math.cos(2 * w);
  const s2 = Math.sin(2 * w);
  const nr = k[0] + k[1] * c1 + k[2] * c2;
  const ni = -k[1] * s1 - k[2] * s2;
  const dr = 1 + k[3] * c1 + k[4] * c2;
  const di = -k[3] * s1 - k[4] * s2;
  return Math.sqrt((nr * nr + ni * ni) / (dr * dr + di * di));
}

// ───────── 聴感上の大きさ(LUFS の近似) ─────────

/** 耳の感度に合わせた重みづけ(ITU-R BS.1770 の K特性)。どの標本化周波数でも使える形 */
export function kWeight(sr: number): [Coef, Coef] {
  const K = Math.tan((Math.PI * 1681.974450955533) / sr);
  const Q = 0.7071752369554196;
  const Vh = Math.pow(10, 3.999843853973347 / 20);
  const Vb = Math.pow(Vh, 0.4996667741545416);
  const a0 = 1 + K / Q + K * K;
  const shelf: Coef = [
    (Vh + (Vb * K) / Q + K * K) / a0,
    (2 * (K * K - Vh)) / a0,
    (Vh - (Vb * K) / Q + K * K) / a0,
    (2 * (K * K - 1)) / a0,
    (1 - K / Q + K * K) / a0,
  ];
  const K2 = Math.tan((Math.PI * 38.13547087602444) / sr);
  const Q2 = 0.5003270373238773;
  const d = 1 + K2 / Q2 + K2 * K2;
  const hp: Coef = [1, -2, 1, (2 * (K2 * K2 - 1)) / d, (1 - K2 / Q2 + K2 * K2) / d];
  return [shelf, hp];
}

/**
 * いちばん大きく聞こえる win 秒間の大きさ(LUFS相当)。
 * 耳は0.2秒ほどの音をまとめて感じるので、短い音も長い音も同じ物差しで比べられる。
 */
export function loudness(chs: Float32Array[], sr: number, win = 0.2): number {
  const [k1, k2] = kWeight(sr);
  const n = chs[0].length;
  const w = Math.max(1, Math.round(win * sr));
  const hop = Math.max(1, Math.round(0.01 * sr));
  // 短い音でも窓いっぱいで割る(無音を足して測るのと同じ)
  const blocks = new Float64Array(Math.ceil((n + 1) / hop));
  for (const ch of chs) {
    const x = filt(filt(Float32Array.from(ch), k1), k2);
    for (let i = 0; i < n; i++) blocks[(i / hop) | 0] += x[i] * x[i];
  }
  const m = Math.max(1, Math.round(w / hop));
  let sum = 0;
  let best = 0;
  for (let i = 0; i < blocks.length; i++) {
    sum += blocks[i];
    if (i >= m) sum -= blocks[i - m];
    if (sum > best) best = sum;
  }
  return -0.691 + 10 * Math.log10(best / (m * hop) + 1e-12);
}

export const db = (v: number): number => Math.pow(10, v / 20);

/** 楽器の「音量1」の基準。どの楽器のどの高さも、同じ大きさに聞こえるようにそろえる */
export const UNIT = -20;

/** 波形を基準の大きさにそろえる。とがった音はピークの上限も守る */
export function fit(x: Float32Array, sr: number, lufs = UNIT, peak = 1.6): Float32Array {
  let g = db(lufs - loudness([x], sr));
  let p = 0;
  for (let i = 0; i < x.length; i++) p = Math.max(p, Math.abs(x[i]));
  if (p * g > peak) g = peak / p;
  for (let i = 0; i < x.length; i++) x[i] *= g;
  return x;
}

/**
 * 倍音の山がそろってできる鋭いとがりを、音色を変えずにならす。
 * とがりが減るぶん、割れずに大きく鳴らせる(本物の胴も同じように波をばらけさせる)
 */
export function blur(x: Float32Array, sr: number): Float32Array {
  for (const f of [170, 390, 880, 1900, 4100]) filt(x, biquad('ap', f, 0.6, sr));
  return x;
}

/** 終わりをなめらかに消す(切れ目の「プツッ」を防ぐ) */
export function fadeTail(x: Float32Array, sr: number, sec: number): Float32Array {
  const n = Math.min(x.length, Math.round(sec * sr));
  for (let i = 0; i < n; i++) x[x.length - 1 - i] *= 0.5 - 0.5 * Math.cos((Math.PI * i) / n);
  return x;
}

// ───────── 弦 ─────────

export interface StringSpec {
  /** 220Hz での余韻(60dB減るまでの秒) */
  t60: number;
  /** 高い倍音ほど早く消える度合い 0〜0.5 */
  soft: number;
  /** はじく位置 0.05(端)〜0.5(中央) */
  pick: number;
  /** 爪やバチの硬さ。これより高い倍音は出ない */
  cut: number;
  /** ひっかき音の量 */
  scrape: number;
  /** さわり(弦が棹に触れてビーンと濁る) */
  buzz: number;
  /** 胴の響き [Hz, Q, 量] */
  body: readonly (readonly [number, number, number])[];
  /** 打った瞬間の胴鳴り [Hz, 量, 秒] */
  thump: readonly (readonly [number, number, number])[];
  /** バチが当たる音の量 */
  click: number;
}

/** 弦をはじいた音。輪にした短い波形を、少しずつ鈍らせながら回し続ける(Karplus–Strong) */
export function stringWave(sr: number, f: number, dur: number, s: StringSpec, seed = 1): Float32Array {
  const rnd = seeded(seed * 7919 + Math.round(f * 10));
  const n = Math.ceil(dur * sr);
  const x = new Float32Array(n);
  const hi = Math.pow(220 / f, 0.55);
  const damp = Math.min(0.5, s.soft * Math.min(1.25, hi));
  const g = Math.pow(10, -3 / (f * s.t60 * Math.pow(220 / f, 0.4)));
  // 輪の長さ = 周期。端数はオールパスで合わせて、音程のずれをなくす
  const D = sr / f - damp;
  const N = Math.floor(D - 0.3);
  const fr = D - N;
  const C = (1 - fr) / (1 + fr);
  const line = new Float32Array(N);

  // はじき始めの形: 正と負の短い山(間隔がはじく位置)+少しのひっかき音
  const exc = new Float32Array(Math.min(n, N * 2 + 64));
  const gap = Math.max(1, Math.round((sr / f) * s.pick));
  exc[2] += 1;
  if (gap + 2 < exc.length) exc[gap + 2] -= 0.92;
  const nn = Math.min(N, exc.length);
  for (let i = 0; i < nn; i++) exc[i] += (rnd() * 2 - 1) * s.scrape * 0.12;
  filt(exc, biquad('lp', s.cut, 0.6, sr));

  let idx = 0;
  let prev = 0;
  let apx = 0;
  let apy = 0;
  let pk = 0;
  const pkFall = Math.pow(0.5, 1 / (sr * 0.03));
  for (let i = 0; i < n; i++) {
    const out = line[idx];
    let lp = g * ((1 - damp) * out + damp * prev);
    prev = out;
    if (s.buzz > 0) {
      // 片側だけ軽くつぶすと、余韻の中で高い倍音が生まれ続ける
      pk = Math.max(Math.abs(lp), pk * pkFall);
      const th = pk * 0.62;
      if (lp > th) lp = th + (lp - th) * (1 - s.buzz);
    }
    const ap = C * lp + apx - C * apy;
    apx = lp;
    apy = ap;
    line[idx] = ap + (i < exc.length ? exc[i] : 0);
    x[i] = line[idx];
    if (++idx >= N) idx = 0;
  }
  filt(x, biquad('hp', Math.max(30, f * 0.4), 0.7, sr));

  let top = 1e-6;
  for (let i = 0; i < n; i++) top = Math.max(top, Math.abs(x[i]));
  for (let i = 0; i < n; i++) x[i] /= top;
  if (s.body.length) {
    const dry = Float32Array.from(x);
    for (const [bf, bq, bg] of s.body) {
      const y = filt(Float32Array.from(dry), biquad('bp', bf, bq, sr));
      for (let i = 0; i < n; i++) x[i] += y[i] * bg;
    }
  }
  for (const [tf, tg, td] of s.thump) {
    const m = Math.min(n, Math.ceil(td * 1.2 * sr));
    const r = Math.pow(0.001, 1 / (td * sr));
    let e = tg;
    for (let i = 0; i < m; i++) {
      x[i] += Math.sin((TAU * tf * i) / sr) * e;
      e *= r;
    }
  }
  if (s.click > 0) {
    const m = Math.ceil(0.012 * sr);
    const c = new Float32Array(m);
    for (let i = 0; i < m; i++) c[i] = (rnd() * 2 - 1) * Math.exp(-i / (0.0022 * sr));
    filt(c, biquad('bp', 2600, 0.8, sr));
    for (let i = 0; i < m && i < n; i++) x[i] += c[i] * s.click;
  }
  return fadeTail(blur(x, sr), sr, Math.min(0.12, dur * 0.3));
}

// ───────── 鳴り物(鈴・鐘・木) ─────────

/** 1つの響き [高さHz, 強さ, 60dB減るまでの秒] */
export type Mode1 = readonly [number, number, number];

/** 減っていく響きを足し合わせる。鐘、鈴、木、金物はぜんぶこれ */
export function modalWave(sr: number, dur: number, modes: readonly Mode1[], out?: Float32Array, at = 0): Float32Array {
  const n = Math.ceil(dur * sr);
  const x = out ?? new Float32Array(n);
  const s0 = Math.round(at * sr);
  for (const [f, a, d] of modes) {
    if (f >= sr * 0.46) continue;
    const r = Math.pow(0.001, 1 / (d * sr));
    const w = (TAU * f) / sr;
    // 三角関数を毎回呼ばず、漸化式で回す
    const c1 = 2 * r * Math.cos(w);
    const c2 = -r * r;
    let y1 = 0;
    let y2 = (-a * Math.sin(w)) / r;
    const m = Math.min(x.length - s0, Math.ceil(d * 1.15 * sr));
    for (let i = 0; i < m; i++) {
      const y = c1 * y1 + c2 * y2;
      y2 = y1;
      y1 = y;
      x[s0 + i] += y;
    }
  }
  return x;
}

/** 短い雑音のかたまりを足す */
export function addBurst(
  x: Float32Array,
  sr: number,
  o: { at?: number; dur: number; amp: number; lo?: number; hi?: number; seed?: number; attack?: number },
): Float32Array {
  const rnd = seeded(o.seed ?? 5);
  const m = Math.ceil(o.dur * 1.6 * sr);
  const b = new Float32Array(m);
  const at = o.attack ?? 0;
  for (let i = 0; i < m; i++) {
    const t = i / sr;
    b[i] = (rnd() * 2 - 1) * Math.exp((-t / o.dur) * 5) * (at > 0 ? Math.min(1, t / at) : 1);
  }
  if (o.lo) filt(b, biquad('hp', o.lo, 0.7, sr));
  if (o.hi) filt(b, biquad('lp', o.hi, 0.7, sr));
  const s0 = Math.round((o.at ?? 0) * sr);
  for (let i = 0; i < m && s0 + i < x.length; i++) x[s0 + i] += b[i] * o.amp;
  return x;
}

// ───────── 太鼓 ─────────

export interface DrumSpec {
  f: number;
  dur: number;
  /** 打った瞬間の音程の上ずり(倍率−1)と、戻るまでの秒 */
  bend: number;
  bendT: number;
  /** 膜の響き [基音に対する比, 強さ, 秒] */
  modes: readonly Mode1[];
  /** バチの当たり: 量・長さ・明るさ */
  hit: number;
  hitDur: number;
  hitHi: number;
  /** 歪みの量。小さいスピーカーでも低音の存在が分かるように倍音を足す */
  sat: number;
}

export function drumWave(sr: number, s: DrumSpec, seed = 1): Float32Array {
  const n = Math.ceil(s.dur * sr);
  const x = new Float32Array(n);
  const ph = new Float64Array(s.modes.length);
  const amp = Float64Array.from(s.modes, (m) => m[1]);
  const fall = Float64Array.from(s.modes, (m) => Math.pow(0.001, 1 / (m[2] * sr)));
  const kb = Math.exp(-1 / (s.bendT * sr));
  let bend = s.bend;
  const w0 = (TAU * s.f) / sr;
  for (let i = 0; i < n; i++) {
    const w = w0 * (1 + bend);
    bend *= kb;
    let y = 0;
    for (let m = 0; m < ph.length; m++) {
      if (amp[m] < 1e-5) continue;
      ph[m] += w * s.modes[m][0];
      y += Math.sin(ph[m]) * amp[m];
      amp[m] *= fall[m];
    }
    x[i] = y;
  }
  if (s.sat > 0) for (let i = 0; i < n; i++) x[i] = Math.tanh(x[i] * s.sat) / Math.tanh(s.sat);
  addBurst(x, sr, { dur: s.hitDur, amp: s.hit, hi: s.hitHi, seed: seed * 31 + 3 });
  return fadeTail(x, sr, s.dur * 0.25);
}

// ───────── 声 ─────────

/** 母音ごとの響きの山 [F1, F2, F3] */
export const VOWELS: Record<string, readonly [number, number, number]> = {
  a: [780, 1220, 2550],
  i: [300, 2250, 3050],
  u: [350, 1280, 2300],
  e: [500, 1880, 2580],
  o: [480, 860, 2450],
  n: [270, 1050, 2200],
};

/** 声の1区間。v=母音(a i u e o n)、ms=長さ、amp=声の強さ、air=息の強さ、hiss=「シ」のような雑音 */
export interface Phone {
  v: string;
  ms: number;
  amp?: number;
  air?: number;
  hiss?: number;
}

export interface VoiceSpec {
  phones: readonly Phone[];
  /** 声の高さ。[0〜1の位置, Hz] を結ぶ */
  pitch: readonly (readonly [number, number])[];
  /** 体の大きさ。1より大きいと口が大きく(低く)、小さいと小動物のようになる */
  size: number;
  /** がなり(うなり声) 0〜1 */
  growl?: number;
  /** ビブラート [回/秒, 深さ(割合)] */
  vib?: readonly [number, number];
  /** 声のかすれ */
  breath?: number;
}

/** 「あいうえお」風の短い声。声帯の波を、口の形(共鳴の山)に通す */
export function voiceWave(sr: number, s: VoiceSpec, seed = 1): Float32Array {
  const rnd = seeded(seed * 101 + 17);
  const total = s.phones.reduce((a, p) => a + p.ms, 0) / 1000;
  const tail = 0.05;
  const n = Math.ceil((total + tail) * sr);
  const x = new Float32Array(n);
  const F = [0, 0, 0, 3500 / s.size, 4600 / s.size];
  const BW = [70, 90, 130, 220, 300];
  const y1 = new Float64Array(5);
  const y2 = new Float64Array(5);
  const A = new Float64Array(5);
  const B = new Float64Array(5);
  const Cc = new Float64Array(5);
  // 区間の境目の時刻
  const edge: number[] = [0];
  for (const p of s.phones) edge.push(edge[edge.length - 1] + p.ms / 1000);
  const pitchAt = (u: number): number => {
    const q = s.pitch;
    if (u <= q[0][0]) return q[0][1];
    for (let i = 1; i < q.length; i++)
      if (u <= q[i][0]) {
        const t = (u - q[i - 1][0]) / Math.max(1e-6, q[i][0] - q[i - 1][0]);
        const e = t * t * (3 - 2 * t);
        return q[i - 1][1] * Math.pow(q[i][1] / q[i - 1][1], e);
      }
    return q[q.length - 1][1];
  };
  let ph = 0;
  let sub = 0;
  let amp = 0;
  let air = 0;
  let hiss = 0;
  let hz1 = 0;
  let hz2 = 0;
  let jit = 0;
  const cur = [VOWELS[s.phones[0].v][0], VOWELS[s.phones[0].v][1], VOWELS[s.phones[0].v][2]];
  let k = 0;
  const step = 32;
  let f0 = 100;
  let tgt: Phone = s.phones[0];
  const slew = 1 - Math.exp(-step / (0.018 * sr));
  const fast = 1 - Math.exp(-step / (0.007 * sr));
  for (let i = 0; i < n; i++) {
    if (i % step === 0) {
      const t = i / sr;
      while (k < s.phones.length - 1 && t >= edge[k + 1]) k++;
      tgt = s.phones[k];
      const off = t >= total;
      const vw = VOWELS[tgt.v];
      for (let j = 0; j < 3; j++) cur[j] += (vw[j] - cur[j]) * slew;
      for (let j = 0; j < 5; j++) {
        const fj = Math.min(sr * 0.45, j < 3 ? cur[j] / s.size : F[j]);
        const bw = BW[j] * (tgt.v === 'n' ? 1.6 : 1);
        const r = Math.exp((-Math.PI * bw) / sr);
        B[j] = 2 * r * Math.cos((TAU * fj) / sr);
        Cc[j] = -r * r;
        A[j] = 1 - B[j] - Cc[j];
      }
      const am = off ? 0 : (tgt.amp ?? 1);
      amp += (am - amp) * fast;
      air += ((off ? 0 : (tgt.air ?? 0)) - air) * fast;
      hiss += ((off ? 0 : (tgt.hiss ?? 0)) - hiss) * fast;
      const u = Math.min(1, t / total);
      jit += (rnd() * 2 - 1 - jit) * 0.2;
      f0 = pitchAt(u) * (1 + jit * 0.012);
      if (s.vib) f0 *= 1 + Math.sin(TAU * s.vib[0] * t) * s.vib[1] * Math.min(1, t / 0.12);
    }
    const dt = f0 / sr;
    ph += dt;
    if (ph >= 1) {
      ph -= 1;
      sub ^= 1;
    }
    // のこぎり波の角を丸めて、きんきんした折り返し雑音を防ぐ
    let saw = 2 * ph - 1;
    if (ph < dt) {
      const t = ph / dt;
      saw -= t + t - t * t - 1;
    } else if (ph > 1 - dt) {
      const t = (ph - 1) / dt;
      saw -= t * t + t + t + 1;
    }
    const gr = s.growl ? 1 - s.growl * (sub ? 0.75 : 0) : 1;
    const nz = rnd() * 2 - 1;
    let v = -saw * amp * gr + nz * (air * 0.5 + (s.breath ?? 0.04) * amp);
    for (let j = 0; j < 5; j++) {
      const y = A[j] * v + B[j] * y1[j] + Cc[j] * y2[j];
      y2[j] = y1[j];
      y1[j] = y;
      v = y;
    }
    // 「シ」「ス」の雑音は口の共鳴を通さず、高い所だけ残す
    const h = nz - hz1;
    hz1 = nz;
    const hh = h - hz2 * 0.4;
    hz2 = h;
    x[i] = v + hh * hiss * 0.12;
  }
  filt(x, biquad('hp', 70, 0.7, sr));
  filt(x, biquad('hs', 1700, 0.7, sr, 6)); // 小さいスピーカーでも母音が聞き分けられるように
  return fadeTail(blur(x, sr), sr, 0.03);
}

// ───────── 雑音の素材 ─────────

/** 繰り返し鳴らせる雑音。端どうしを混ぜて継ぎ目を消す */
export function noiseLoop(sr: number, sec: number, seed: number, color: 'white' | 'pink' | 'breath'): Float32Array {
  const rnd = seeded(seed);
  const n = Math.round(sr * sec);
  const x = new Float32Array(n + 2048);
  let b0 = 0;
  let b1 = 0;
  let b2 = 0;
  for (let i = 0; i < x.length; i++) {
    const w = rnd() * 2 - 1;
    if (color === 'pink') {
      b0 = 0.99765 * b0 + w * 0.099046;
      b1 = 0.963 * b1 + w * 0.2965164;
      b2 = 0.57 * b2 + w * 1.0526913;
      x[i] = (b0 + b1 + b2 + w * 0.1848) * 0.22;
    } else x[i] = w;
  }
  // 笛の息: 1000Hz を中心にした雑音。再生速度を変えて笛の高さに合わせる
  if (color === 'breath') {
    const air = filt(Float32Array.from(x), biquad('hp', 3200, 0.7, sr));
    filt(x, biquad('bp', 1000, 2.2, sr));
    filt(x, biquad('hp', 400, 0.7, sr));
    for (let i = 0; i < x.length; i++) x[i] = x[i] * 2.4 + air[i] * 0.16;
  }
  for (let i = 0; i < 2048; i++) {
    const t = i / 2048;
    x[i] = x[i] * Math.sqrt(t) + x[n + i] * Math.sqrt(1 - t);
  }
  return x.slice(0, n);
}

/** 残響の素。はじめに何回か跳ね返り、あとは高い音から先に消えていく雑音 */
export function roomWave(sr: number, sec: number, bright: number, seed: number): [Float32Array, Float32Array] {
  const n = Math.ceil(sec * sr);
  const out: [Float32Array, Float32Array] = [new Float32Array(n), new Float32Array(n)];
  for (let c = 0; c < 2; c++) {
    const rnd = seeded(seed + c * 977);
    const x = out[c];
    let lp = 0;
    let lp2 = 0;
    const pre = Math.round(0.009 * sr);
    for (let i = pre; i < n; i++) {
      const u = i / n;
      const cut = bright * Math.pow(0.16, u); // 時間とともに暗く
      const a = 1 - Math.exp((-TAU * cut) / sr);
      const w = rnd() * 2 - 1;
      lp += (w - lp) * a;
      lp2 += (lp - lp2) * a;
      const rise = Math.min(1, (i - pre) / (0.012 * sr));
      x[i] = (lp2 / Math.sqrt(a)) * Math.pow(0.001, u) * rise;
    }
    // 早い跳ね返り(壁や鳥居)
    for (let j = 0; j < 7; j++) {
      const at = Math.round((0.007 + rnd() * 0.045) * sr);
      x[at] += (rnd() < 0.5 ? -1 : 1) * (1.6 - j * 0.16);
    }
    filt(x, biquad('hp', 170, 0.7, sr)); // 低音は濁るので響かせない
    filt(x, biquad('lp', 9000, 0.7, sr));
  }
  return out;
}
