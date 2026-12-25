// 音の検査のうち、ブラウザの中で動く側。本番と同じ部品で OfflineAudioContext に書き出し、数で測る。
// 呼び出すのは tools/audio-check.mjs。
import { gainAt, kWeight, filt, loudness, seeded, biquad } from '../src/audio/dsp.ts';
import { SFX_DB, TRACK_DB } from '../src/audio/levels.ts';
import { CEIL, Mixer } from '../src/audio/mixer.ts';
import { MusicPlayer, scoreOf } from '../src/audio/music.ts';
import { SFX, TRACKS } from '../src/audio/names.ts';
import type { TrackDef } from '../src/audio/score.ts';
import { SfxPlayer, registerSfx, sfxDef, sfxNames } from '../src/audio/sfxplayer.ts';
import { TRACK_DEFS } from '../src/audio/tracks/index.ts';
import { shelfFor } from '../src/audio/kit.ts';
import { lint, lintLine } from './audio-lint.ts';
import '../src/stalls/index.ts'; // 屋台が registerSfx で足した音も測る

/** 音量のつまみを全部いっぱいにしたときの、ねらいの大きさ(LUFS) */
export const SFX_AT = -13;
export const TRACK_AT = -17;

type Chs = Float32Array[];
const chsOf = (b: AudioBuffer): Chs => Array.from({ length: b.numberOfChannels }, (_, i) => b.getChannelData(i));
const dB = (v: number): number => 20 * Math.log10(Math.max(1e-7, v));
const round = (v: number, n = 1): number => Math.round(v * 10 ** n) / 10 ** n;

// ───────── 測る ─────────

function peakOf(chs: Chs): number {
  let p = 0;
  for (const c of chs) for (let i = 0; i < c.length; i++) if (Math.abs(c[i]) > p) p = Math.abs(c[i]);
  return p;
}
/** 標本と標本の間にできる山も含めた最大値(4倍に補間して見る) */
function truePeak(chs: Chs): number {
  const top = peakOf(chs);
  let p = top;
  const T = 12;
  for (const c of chs)
    for (let i = T; i < c.length - T; i++) {
      if (Math.abs(c[i]) < top * 0.7) continue;
      for (let q = -3; q <= 3; q++) {
        if (q === 0) continue;
        const u = q / 4;
        let s = 0;
        for (let k = -T; k <= T; k++) {
          const x = u - k;
          const w = 0.5 + 0.5 * Math.cos((Math.PI * x) / (T + 1));
          s += c[i + k] * w * (Math.sin(Math.PI * x) / (Math.PI * x));
        }
        if (Math.abs(s) > p) p = Math.abs(s);
      }
    }
  return p;
}
/** 曲全体の聴感上の大きさ。静かな所を除いて平均する(ITU-R BS.1770 の方法) */
function integrated(chs: Chs, sr: number): number {
  const [a, b] = kWeight(sr);
  const hop = Math.round(sr * 0.1);
  const n = Math.floor(chs[0].length / hop);
  const p = new Float64Array(n);
  for (const c of chs) {
    const x = filt(filt(Float32Array.from(c), a), b);
    for (let i = 0; i < n * hop; i++) p[(i / hop) | 0] += (x[i] * x[i]) / hop;
  }
  const w: number[] = [];
  for (let i = 0; i + 4 <= n; i++) w.push((p[i] + p[i + 1] + p[i + 2] + p[i + 3]) / 4);
  const L = (v: number): number => -0.691 + 10 * Math.log10(v + 1e-12);
  const mean = (v: number[]): number => v.reduce((s, x) => s + x, 0) / Math.max(1, v.length);
  const g1 = w.filter((v) => L(v) > -70);
  if (!g1.length) return -99;
  const th = L(mean(g1)) - 10;
  return L(mean(g1.filter((v) => L(v) > th)));
}

/** ノートPCの小さいスピーカーで鳴らしたつもりの音。300Hzより下がほとんど出ない */
function smallSpeaker(chs: Chs, sr: number): Chs {
  const hp = biquad('hp', 300, 0.7, sr);
  return chs.map((c) => filt(filt(Float32Array.from(c), hp), hp));
}

/** 高速フーリエ変換(長さは2のべき) */
function fft(re: Float64Array, im: Float64Array): void {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) {
      [re[i], re[j]] = [re[j], re[i]];
      [im[i], im[j]] = [im[j], im[i]];
    }
  }
  for (let len = 2; len <= n; len <<= 1) {
    const a = (-2 * Math.PI) / len;
    const wr = Math.cos(a);
    const wi = Math.sin(a);
    for (let i = 0; i < n; i += len) {
      let cr = 1;
      let ci = 0;
      for (let k = 0; k < len / 2; k++) {
        const p = i + k;
        const q = p + len / 2;
        const xr = re[q] * cr - im[q] * ci;
        const xi = re[q] * ci + im[q] * cr;
        re[q] = re[p] - xr;
        im[q] = im[p] - xi;
        re[p] += xr;
        im[p] += xi;
        const t = cr * wr - ci * wi;
        ci = cr * wi + ci * wr;
        cr = t;
      }
    }
  }
}
const mono = (chs: Chs): Float32Array => {
  if (chs.length === 1) return chs[0];
  const x = new Float32Array(chs[0].length);
  for (let i = 0; i < x.length; i++) x[i] = (chs[0][i] + chs[1][i]) / 2;
  return x;
};
function* spectra(x: Float32Array, N: number, hop: number): Generator<Float64Array> {
  const win = Float64Array.from({ length: N }, (_, i) => 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / N));
  for (let at = 0; at < Math.max(1, x.length - N / 2); at += hop) {
    const re = new Float64Array(N);
    const im = new Float64Array(N);
    for (let i = 0; i < N; i++) re[i] = (x[at + i] ?? 0) * win[i];
    fft(re, im);
    const p = new Float64Array(N / 2);
    for (let i = 0; i < N / 2; i++) p[i] = re[i] * re[i] + im[i] * im[i];
    yield p;
  }
}
export const BANDS = [30, 90, 250, 600, 1500, 4000, 9000, 20000];
/** 帯域ごとの強さ(全体に対する dB)と、重心の高さ(Hz) */
function balance(chs: Chs, sr: number): { bands: number[]; centre: number } {
  const x = mono(chs);
  const N = x.length > sr * 8 ? 8192 : 4096;
  const sum = new Float64Array(N / 2);
  for (const p of spectra(x, N, N / 2)) for (let i = 0; i < p.length; i++) sum[i] += p[i];
  const hz = sr / N;
  let all = 0;
  let c = 0;
  const e = new Array(BANDS.length - 1).fill(0);
  const [k1, k2] = kWeight(sr);
  let ka = 0;
  for (let i = 1; i < sum.length; i++) {
    const f = i * hz;
    const b = BANDS.findIndex((v, j) => j < BANDS.length - 1 && f >= v && f < BANDS[j + 1]);
    if (b < 0) continue;
    e[b] += sum[i];
    all += sum[i];
    // 重心は耳の感度をかけて、対数の高さで平均する(聞こえの明るさに近い)
    const w = sum[i] * (gainAt(k1, f, sr) * gainAt(k2, f, sr)) ** 2;
    ka += w;
    c += w * Math.log2(f);
  }
  return { bands: e.map((v) => round(10 * Math.log10(v / (all || 1) + 1e-9))), centre: Math.round(2 ** (c / (ka || 1))) };
}

// ───────── 書き出す ─────────

export interface Shot {
  name: string;
  chs: Chs;
  sr: number;
}
let last: Shot | null = null;
const keep = (name: string, b: AudioBuffer): Chs => {
  const chs = chsOf(b);
  last = { name, chs, sr: b.sampleRate };
  return chs;
};
/** 直前に書き出した音を、32bit 小数の並び(左右交互)で返す */
export function lastPcm(): { name: string; sr: number; b64: string } {
  const { name, chs, sr } = last!;
  const n = chs[0].length;
  const f = new Float32Array(n * 2);
  for (let i = 0; i < n; i++) {
    f[i * 2] = chs[0][i];
    f[i * 2 + 1] = (chs[1] ?? chs[0])[i];
  }
  const u = new Uint8Array(f.buffer);
  let s = '';
  for (let i = 0; i < u.length; i += 32768) s += String.fromCharCode(...u.subarray(i, i + 32768));
  return { name, sr, b64: btoa(s) };
}

/** 本番と同じように、少しずつ先読みしながら書き出す */
async function render(sec: number, sr: number, set: (c: OfflineAudioContext, mx: Mixer) => { pump?: (now: number) => void } | void): Promise<AudioBuffer> {
  const c = new OfflineAudioContext(2, Math.ceil(sec * sr), sr);
  const mx = new Mixer(c);
  const r = set(c, mx);
  if (r?.pump) {
    const f = r.pump;
    f(0);
    for (let t = 0.2; t < sec; t += 0.2)
      void c.suspend(t).then(() => {
        f(c.currentTime);
        void c.resume();
      });
  }
  return c.startRendering();
}

export interface SfxRow {
  name: string;
  /** 実際の大きさと、ねらいとの差 */
  loud: number;
  off: number;
  peak: number;
  /** 聞こえている長さ(秒)。頂点から40dB下がるまで */
  dur: number;
  /** いちばん大きくなる時刻(秒)。反応の速さ */
  hit: number;
  centre: number;
  bands: number[];
  /** 圧縮器に入る前のピーク(dB)。+4を超えると、打った瞬間がつぶれて鈍くなる */
  raw: number;
  /** 小さいスピーカーでの目減り(dB) */
  small: number;
  /** 終わりの0.5ミリ秒に残っている振幅。大きいとプツッと切れる */
  tail: number;
  first: number;
}
/** 効果音1つ。言い回しが変わるものがあるので4回分を平均する */
export async function sfxRow(name: string, o: { turns?: number; sr?: number; key?: number; n?: number } = {}): Promise<SfxRow> {
  const sr = o.sr ?? 48000;
  const turns = o.turns ?? 4;
  const lv = sfxDef(name)!.lv ?? 0;
  let pw = 0;
  let peak = 0;
  let tail = 0;
  let first = 0;
  let raw = 0;
  let row: SfxRow | null = null;
  for (let t = 0; t < turns; t++) {
    const play = (mx: Mixer): number => {
      const p = new SfxPlayer(mx, () => o.key ?? 0) as any;
      p.rnd = seeded(t * 7 + 1);
      p.count.set(name, { last: o.n ? 0.05 : -99, n: (o.n ?? 0) - 1, turn: t });
      p.play(name, {}, 0.05 + (sfxDef(name)!.gap ?? 0.03));
      return p.live[0]?.end ?? 0;
    };
    // 長さを知るための空打ちと、圧縮器を通さない書き出し
    const plain = (c: OfflineAudioContext): number => play({ ctx: c, sfx: c.destination, sfxWet: c.createGain(), dip() {} } as unknown as Mixer);
    const end = plain(new OfflineAudioContext(2, 128, sr));
    const bare = new OfflineAudioContext(2, Math.ceil(end * sr), sr);
    plain(bare);
    raw = Math.max(raw, peakOf(chsOf(await bare.startRendering())));
    const b = await render(end + 0.8, sr, (_c, mx) => void play(mx));
    const chs = keep(name, b);
    const L = loudness(chs, sr);
    pw += 10 ** (L / 10) / turns;
    peak = Math.max(peak, truePeak(chs));
    for (const c of chs) {
      for (let i = c.length - Math.round(sr * 0.0005); i < c.length; i++) tail = Math.max(tail, Math.abs(c[i]));
      first = Math.max(first, Math.abs(c[Math.round(0.02 * sr)]));
    }
    if (t === 0) {
      const x = mono(chs);
      const w = Math.round(sr * 0.005);
      const env: number[] = [];
      for (let i = 0; i + w < x.length; i += w) {
        let s = 0;
        for (let j = 0; j < w; j++) s += x[i + j] ** 2;
        env.push(Math.sqrt(s / w));
      }
      const top = Math.max(...env);
      const a = env.findIndex((v) => v > top * 0.05);
      let z = env.length - 1;
      while (z > 0 && env[z] < top * 0.01) z--;
      row = { name, loud: 0, off: 0, peak: 0, dur: round((z - a) * 0.005, 2), hit: round((env.indexOf(top) - a) * 0.005, 3), ...balance(chs, sr), small: round(loudness(smallSpeaker(chs, sr), sr) - L), raw: 0, tail: 0, first: 0 };
    }
  }
  const loud = 10 * Math.log10(pw);
  return { ...row!, loud: round(loud), off: round(loud - (SFX_AT + lv)), peak: round(dB(peak)), raw: round(dB(raw)), tail, first };
}

/**
 * 音の「形」。時間16コマ×高さ18段の強さを、0〜1にならしたもの。
 * 似た音どうしは形も近いので、聞き分けられない組み合わせを数で見つけられる。
 */
export async function shape(name: string): Promise<number[]> {
  const sr = 48000;
  const c = new OfflineAudioContext(2, sr, sr);
  const p = new SfxPlayer({ ctx: c, sfx: c.destination, sfxWet: c.createGain(), dip() {} } as unknown as Mixer, () => 0);
  p.rnd = seeded(3);
  p.play(name, {}, 0.01);
  const x = mono(chsOf(await c.startRendering()));
  const N = 2048;
  // 頭は細かく、後ろは粗く(耳は出だしで音を見分ける)
  const cuts = Array.from({ length: 17 }, (_, i) => 0.9 * (i / 16) ** 1.7);
  const out = new Float64Array(16 * 18);
  const cnt = new Float64Array(16);
  let t = 0;
  for (const s of spectra(x, N, 256)) {
    const at = (t++ * 256) / sr;
    const i = cuts.findIndex((v, j) => j < 16 && at >= v && at < cuts[j + 1]);
    if (i < 0) continue;
    cnt[i]++;
    for (let k = 2; k < s.length; k++) {
      const b = Math.floor((Math.log2((k * sr) / N / 70) / Math.log2(16000 / 70)) * 18);
      if (b >= 0 && b < 18) out[i * 18 + b] += s[k];
    }
  }
  let top = -99;
  const v = Array.from(out, (e, i) => {
    const d = 10 * Math.log10(e / Math.max(1, cnt[(i / 18) | 0]) + 1e-9);
    top = Math.max(top, d);
    return d;
  });
  return v.map((d) => round(Math.max(0, 1 + (d - top) / 45), 3));
}

export interface TrackRow {
  id: string;
  loud: number;
  off: number;
  peak: number;
  /** とがり(ピークと平均の差)。小さすぎると、抑えこみすぎてつぶれている */
  crest: number;
  /** 無音(−50LUFS未満)がいちばん長く続く秒数 */
  gap: number;
  bands: number[];
  centre: number;
  /** 小さいスピーカーでの目減り(dB) */
  small: number;
  ms: number;
}
function playTrack(def: TrackDef, tension: number, from: number) {
  return (_c: OfflineAudioContext, mx: Mixer) => {
    const mp = new MusicPlayer(mx);
    mp.tension(tension, 0);
    mp.play(def, 0, 0.05, from);
    return { pump: (now: number) => mp.pump(now, 0.5) };
  };
}
const trackDef = (id: string, only?: string[], mute?: string[]): TrackDef => {
  const d = TRACK_DEFS[id as keyof typeof TRACK_DEFS];
  if (!only && !mute) return d;
  const off = (n: string): boolean => (only ? !only.includes(n) : mute!.includes(n));
  return { ...d, parts: Object.fromEntries(Object.entries(d.parts).map(([n, p]) => [n, off(n) ? { ...p, v: 0 } : p])) };
};
export const wholeSec = (id: string): number => {
  const s = scoreOf(trackDef(id));
  return (s.beats * 60) / s.def.bpm;
};
export async function trackRow(id: string, o: { sec?: number; tension?: number; from?: number; sr?: number; only?: string[]; mute?: string[] } = {}): Promise<TrackRow> {
  const sr = o.sr ?? 48000;
  const t0 = performance.now();
  const def = trackDef(id, o.only, o.mute);
  const b = await render(o.sec ?? 60, sr, playTrack(def, o.tension ?? 0.5, o.from ?? 0));
  const ms = performance.now() - t0;
  const chs = keep(id, b);
  const loud = integrated(chs, sr);
  const peak = dB(truePeak(chs));
  // 無音の長さ
  const w = Math.round(sr * 0.1);
  let run = 0;
  let gap = 0;
  const x = mono(chs);
  for (let i = Math.round(sr * 0.1); i + w < x.length; i += w) {
    let s = 0;
    for (let j = 0; j < w; j += 2) s += x[i + j] ** 2;
    run = 10 * Math.log10(s / (w / 2) + 1e-12) < -50 ? run + 0.1 : 0;
    gap = Math.max(gap, run);
  }
  return { id, loud: round(loud), off: round(loud - (TRACK_AT + def.gain)), peak: round(peak), crest: round(peak - loud), gap: round(gap), ...balance(chs, sr), small: round(integrated(smallSpeaker(chs, sr), sr) - loud), ms: Math.round(ms) };
}
/** 主旋律が、伴奏に対してどれくらいの大きさで聞こえるか(LU) */
export async function leadRow(id: string, sec: number, tension = 0.5): Promise<{ id: string; lead: number; rest: number }> {
  const def = trackDef(id);
  const lead = await trackRow(id, { sec, tension, only: [...def.lead] });
  const rest = await trackRow(id, { sec, tension, mute: [...def.lead] });
  return { id, lead: lead.loud, rest: rest.loud };
}

/**
 * 曲の終わりから頭へ戻る所。段差があると、ふだんは出ない超高音が一瞬だけ出る。
 * 14kHzより上だけを取り出し、継ぎ目の前後20ミリ秒の最大値を、ほかの所の最大値と比べる(1以下なら普通の音と同じ)。
 */
export async function seamRow(id: string, sr = 48000): Promise<{ id: string; click: number; before: number; after: number; dip: number }> {
  const def = trackDef(id);
  const s = scoreOf(def);
  const spb = 60 / def.bpm;
  const lead = Math.min(s.beats, Math.ceil(6 / spb));
  const at = 0.05 + lead * spb;
  const b = await render(at + 5, sr, playTrack(def, 0.5, s.beats - lead));
  const chs = keep(id + '_seam', b);
  const hp = biquad('hp', 14000, 0.7, sr);
  let near = 0;
  let far = 0;
  for (const c of chs) {
    const x = filt(filt(Float32Array.from(c), hp), hp);
    const m = Math.round(at * sr);
    const r = Math.round(0.02 * sr);
    for (let i = Math.round(0.3 * sr); i < x.length; i++) {
      const v = Math.abs(x[i]);
      if (Math.abs(i - m) <= r) near = Math.max(near, v);
      else far = Math.max(far, v);
    }
  }
  const L = (a: number, z: number): number => integrated(chs.map((c) => c.slice(Math.round(a * sr), Math.round(z * sr))), sr);
  // 継ぎ目の前後1秒で、いちばん静かな0.1秒
  let dip = 0;
  const x = mono(chs);
  const w = Math.round(sr * 0.1);
  for (let i = Math.round((at - 1) * sr); i < (at + 1) * sr; i += w / 2) {
    let e = 0;
    for (let j = 0; j < w; j++) e += x[i + j] ** 2;
    dip = Math.min(dip, 10 * Math.log10(e / w + 1e-12));
  }
  return { id, click: round(near / Math.max(far, 1e-6), 2), before: round(L(at - 4, at)), after: round(L(at, at + 4)), dip: round(dip) };
}

/** 曲を次々に替え、効果音を浴びせる。割れないことと、同時に鳴る数の歯止めを見る */
export async function storm(sec = 24, sr = 48000): Promise<{ peak: number; loud: number; voices: number; played: number; ms: number }> {
  const names = Object.keys(SFX);
  const ids = ['final', 'boss', 'ch7', 'ch9'];
  const rnd = seeded(5);
  let voices = 0;
  let played = 0;
  const t0 = performance.now();
  const b = await render(sec, sr, (_c, mx) => {
    const mp = new MusicPlayer(mx);
    const sp = new SfxPlayer(mx, (t) => mp.keyAt(t));
    sp.rnd = rnd;
    mp.tension(1, 0);
    let k = -1;
    return {
      pump(now) {
        const i = Math.floor(now / 6);
        if (i !== k) mp.play(TRACK_DEFS[ids[(k = i) % ids.length] as keyof typeof TRACK_DEFS], 0.8, now + 0.03);
        mp.pump(now, 0.5);
        // 0.2秒ごとに8個。実際の遊びではまず起きない量
        for (let n = 0; n < 8; n++) if (sp.play(names[(rnd() * names.length) | 0], { pan: rnd() * 2 - 1 })) played++;
        voices = Math.max(voices, sp.voices);
      },
    };
  });
  const chs = keep('storm', b);
  return { peak: round(dB(truePeak(chs))), loud: round(integrated(chs, sr)), voices, played, ms: Math.round(performance.now() - t0) };
}

// ───────── 補正を作り直す ─────────

interface Db {
  sfx: Record<string, number>;
  track: Record<string, number>;
}
export function putDb(d: Db): void {
  for (const [name, v] of Object.entries(d.sfx)) {
    sfxDef(name)!.g += v - (SFX_DB[name] ?? 0);
    SFX_DB[name] = v;
  }
  Object.assign(TRACK_DB, d.track);
}
export const getDb = (): Db => ({ sfx: { ...SFX_DB }, track: { ...TRACK_DB } });

export const lists = (): { sfx: string[]; own: string[]; tracks: string[]; ceil: number } => ({ sfx: Object.keys(SFX), own: sfxNames().filter((n) => !(n in SFX)), tracks: Object.keys(TRACKS), ceil: CEIL });
export function lints(): { id: string; text: string; warn: string[]; loop: number; bars: number; fit: number; leaps: number; clash: number; repeat: number }[] {
  return Object.keys(TRACKS).map((id) => {
    const l = lint(scoreOf(trackDef(id)));
    return { id, text: lintLine(l), warn: l.warn, loop: l.loopSeconds, bars: l.bars, fit: l.fit, leaps: l.leaps, clash: l.clash, repeat: l.repeat };
  });
}
export const shelfSeconds = (sr = 48000): number => round(shelfFor(new OfflineAudioContext(1, 128, sr)).seconds);
export { registerSfx };

// ───────── 絵にする ─────────

/** 直前に書き出した音の、波形(上)と周波数の分布(下)を canvas に描く */
export function paint(c: CanvasRenderingContext2D, x0: number, y0: number, w: number, h: number, maxSec = 0): void {
  const { name, chs, sr } = last!;
  let x = mono(chs);
  if (maxSec) x = x.slice(0, Math.round(maxSec * sr));
  c.fillStyle = '#0c0f16';
  c.fillRect(x0, y0, w, h);
  const hw = Math.round(h * 0.26);
  c.fillStyle = '#8fd3c8';
  for (let i = 0; i < w; i++) {
    const a = Math.floor((i / w) * x.length);
    const b = Math.max(a + 1, Math.floor(((i + 1) / w) * x.length));
    let lo = 0;
    let hi = 0;
    for (let j = a; j < b; j++) {
      if (x[j] < lo) lo = x[j];
      if (x[j] > hi) hi = x[j];
    }
    c.fillRect(x0 + i, y0 + hw / 2 - (hi * hw) / 2, 1, Math.max(1, ((hi - lo) * hw) / 2));
  }
  const N = x.length > sr * 6 ? 4096 : 2048;
  const hop = Math.max(64, Math.floor(x.length / w));
  const hs = h - hw;
  const img = c.createImageData(w, hs);
  const cols = [...spectra(x, N, hop)].slice(0, w);
  let top = 1e-9;
  for (const p of cols) for (const v of p) if (v > top) top = v;
  const f0 = 50;
  const f1 = 18000;
  for (let i = 0; i < cols.length; i++)
    for (let y = 0; y < hs; y++) {
      const f = f0 * (f1 / f0) ** (1 - y / hs);
      const g = f0 * (f1 / f0) ** (1 - (y - 1) / hs);
      const a = Math.floor((f / sr) * N);
      const b = Math.max(a + 1, Math.floor((g / sr) * N));
      let v = 0;
      for (let k = a; k < b; k++) v = Math.max(v, cols[i][k] ?? 0);
      const u = Math.max(0, Math.min(1, 1 + (10 * Math.log10(v / top + 1e-12)) / 72));
      const o = (y * w + i) * 4;
      img.data[o] = 255 * Math.min(1, u * 1.7);
      img.data[o + 1] = 255 * u * u;
      img.data[o + 2] = 255 * Math.min(1, 0.12 + 0.55 * Math.sin(u * 3.1));
      img.data[o + 3] = 255;
    }
  c.putImageData(img, x0, y0 + hw);
  c.font = '10px monospace';
  for (const f of [100, 1000, 10000]) {
    const y = y0 + hw + hs * (1 - Math.log(f / f0) / Math.log(f1 / f0));
    c.fillStyle = 'rgba(255,255,255,.35)';
    c.fillRect(x0, y, 5, 1);
  }
  c.fillStyle = '#fff';
  c.fillText(`${name} ${(x.length / sr).toFixed(2)}s`, x0 + 6, y0 + 11);
}
