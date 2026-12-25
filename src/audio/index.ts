// 音の入口。ゲームの他の部分は、ここの audio と registerSfx だけを使う。
//
//   audio.unlock();                       最初のクリックやキー入力で呼ぶ(ブラウザは操作があるまで音を出させない)
//   audio.sfx('jump0', { pan: -0.3 });    効果音。毎フレーム呼んでも、近すぎる連打は自動で間引く
//   audio.music('ch1');                   曲。毎フレーム呼んでよい(同じ曲なら何もしない)。null で止める
//   audio.tension(0.8);                   盛り上がり 0〜1。太鼓や副旋律が足される
//   audio.beat();                         いま耳に届いている拍(曲の頭が0)。曲が無ければ null
//
// 音を出せない環境(Node、古いブラウザ)では、何もしないだけで落ちない。
import type { SfxOpts, SynthKit } from './kit.ts';
import { Mixer } from './mixer.ts';
import type { VolKind } from './mixer.ts';
import { MusicPlayer } from './music.ts';
import { TRACK_DEFS } from './tracks/index.ts';
import type { TrackDef } from './score.ts';
import { SfxPlayer, hasSfx, registerSfx as register } from './sfxplayer.ts';
import type { SfxDef } from './sfx.ts';
import { Warmer } from './warm.ts';

export type { SfxOpts, SynthKit } from './kit.ts';
export type { VolKind } from './mixer.ts';

const STORE = 'michizure-ennichi.audio';
/** 予約の間隔(ミリ秒)と、先読みの長さ(秒)。画面が0.2秒固まっても曲は途切れない */
const PUMP = 45;
const AHEAD = 0.28;
/** 盛り上がりを一度も指定されていないときの値。伴奏がひととおりそろう */
const REST_TENSION = 0.4;

type Ctor = new (o?: AudioContextOptions) => AudioContext;
const ctor = (): Ctor | null => {
  const g = globalThis as { AudioContext?: Ctor; webkitAudioContext?: Ctor };
  return g.AudioContext ?? g.webkitAudioContext ?? null;
};
const unit = (v: number): number => (Number.isFinite(v) ? Math.min(1, Math.max(0, v)) : 0);

const vols: Record<VolKind, number> = { master: 0.9, music: 0.75, sfx: 0.85 };
try {
  const x = JSON.parse(globalThis.localStorage?.getItem(STORE) ?? 'null') as Partial<Record<VolKind, unknown>> | null;
  for (const k of ['master', 'music', 'sfx'] as const) if (typeof x?.[k] === 'number') vols[k] = unit(x[k]);
} catch {
  // 保存が使えない・壊れているときは標準の音量で始める
}

const warned = new Set<string>();
function warnOnce(key: string, text: string): void {
  if (warned.has(key)) return;
  warned.add(key);
  console.warn(`[audio] ${text}`);
}

let ctx: AudioContext | null = null;
let mx: Mixer | null = null;
let player: MusicPlayer | null = null;
let shots: SfxPlayer | null = null;
let warmer: Warmer | null = null;
let timer: ReturnType<typeof setInterval> | null = null;
/** 鳴らしたい曲。音が出せるようになるまで、ここに覚えておく */
let want: string | null = null;
let tense = REST_TENSION;
let ducked = false;
/** 裏に回ったとき、どこまで演奏したか */
let paused: { id: string; beat: number } | null = null;
/** 音を出せない環境だと分かったら、二度と試さない */
let dead = false;
/** 「音なしで遊ぶ」を選んでいる。操作があっても起こさない */
let muted = false;
/** 解錠の直後は、まだ再生が始まっていなくても効果音を予約してよい(押した音そのものを鳴らすため) */
let graceTo = 0;

const nowMs = (): number => (typeof performance === 'object' ? performance.now() : Date.now());
const hidden = (): boolean => typeof document === 'object' && document.visibilityState === 'hidden';
/** 予約した音が耳に届くまでの遅れ(秒)。無線のイヤホンでは0.2秒ほどになる */
const latency = (): number => (ctx ? Math.min(0.5, ctx.outputLatency || ctx.baseLatency || 0) : 0);

function build(): boolean {
  if (ctx) return true;
  const C = dead ? null : ctor();
  if (!C) return false;
  try {
    const c = new C({ latencyHint: 'interactive' });
    const m = new Mixer(c);
    for (const k of ['master', 'music', 'sfx'] as const) m.setVolume(k, vols[k], true);
    m.duck(ducked);
    const p = new MusicPlayer(m);
    p.tension(tense, 0);
    ctx = c;
    mx = m;
    player = p;
    shots = new SfxPlayer(m, (t) => p.keyAt(t));
    warmer = new Warmer(c.sampleRate);
  } catch (e) {
    dead = true;
    console.warn('[audio] 音を出せない環境。音なしで続ける', e);
    return false;
  }
  c0();
  return true;
}
/** 初めて音が出せるようになったときの仕事 */
function c0(): void {
  if (!ctx) return;
  ctx.onstatechange = () => {
    if (ctx?.state === 'running') begin(0.05);
  };
  timer ??= setInterval(pump, PUMP);
  setInterval(watch, 1000);
  warmer?.sfx(0);
  begin(0.05);
}
function pump(): void {
  if (!ctx || ctx.state !== 'running') return;
  player?.pump(ctx.currentTime, AHEAD);
  shots?.sweep(ctx.currentTime);
}
const defOf = (id: string): TrackDef | undefined => (Object.hasOwn(TRACK_DEFS, id) ? TRACK_DEFS[id as keyof typeof TRACK_DEFS] : undefined);

/** 鳴らしたい曲と、鳴っている曲をそろえる */
function begin(fade: number, from = 0): void {
  if (!ctx || !player || ctx.state !== 'running' || hidden()) return;
  if (player.id === want) return;
  const def = want ? defOf(want) : undefined;
  if (paused && paused.id === want) from = paused.beat;
  paused = null;
  player.play(def ?? null, fade, ctx.currentTime + 0.03, from);
  if (def) {
    // 途中から始めるときだけ、いきなり大きな音で入らないようにする
    if (from > 0) player.fadeIn(ctx.currentTime, 0.5);
    warmer?.track(def);
    warmer?.sfx(player.keyAt(ctx.currentTime));
  }
  pump();
}

function wake(): void {
  // ゲームパッドだけの操作は「利用者の操作」と認められない。早まって作ると、音が出ないまま警告だけ残る
  const ua = typeof navigator === 'object' ? (navigator as Navigator & { userActivation?: { hasBeenActive: boolean } }).userActivation : undefined;
  if (ua && !ua.hasBeenActive) return;
  if (muted) return;
  try {
    // iPhone は、ふつうだと消音スイッチで Web の音が鳴らない。「音あり」を選んだ人にだけ、動画と同じ扱いにする
    const s = (navigator as Navigator & { audioSession?: { type: string } }).audioSession;
    if (s && s.type !== 'playback') s.type = 'playback';
  } catch {
    // 無い端末
  }
  if (!build() || !ctx) return;
  if (ctx.state === 'running') return;
  graceTo = nowMs() + 600;
  // iOS は着信などで interrupted になる。そのときも操作のたびに再開を試みる
  void ctx.resume().catch(() => {});
}

/** iPhone で、電話や別のアプリから戻ると「動いているのに無音」になることがある。時計が進んでいなければ、起こし直す */
let seen = -1;
let stuck = 0;
function watch(): void {
  if (!ctx || hidden() || muted || ctx.state !== 'running') {
    seen = -1;
    stuck = 0;
    return;
  }
  const c = ctx;
  stuck = c.currentTime === seen ? stuck + 1 : 0;
  seen = c.currentTime;
  if (stuck === 2) void c.suspend().then(() => (muted ? undefined : c.resume())).catch(() => {});
}

function onVisible(): void {
  if (!ctx || !player) return;
  if (hidden()) {
    // 裏では予約の間隔が1秒に延びて曲が乱れる。曲だけ止めて、効果音は生かす(相方が来た合図が聞こえるように)
    const b = player.beat(ctx.currentTime);
    if (player.id && b !== null) paused = { id: player.id, beat: Math.max(0, b) };
    player.play(null, 0.3, ctx.currentTime);
  } else begin(0.3);
}

if (typeof document === 'object' && typeof document.addEventListener === 'function') {
  document.addEventListener('visibilitychange', onVisible);
  // 呼び忘れがあっても音が出るように、自分でも操作を待つ
  for (const ev of ['pointerdown', 'keydown', 'touchend', 'click'] as const) addEventListener(ev, (e) => (e.target as Element | null)?.closest?.('.quiet') || wake(), { capture: true, passive: true }); // 「音なし」にするための指では、一瞬も鳴らさない
}

export const audio = {
  /** クリックやキー入力の中で呼ぶ。何度呼んでもよい */
  unlock(): void {
    if (ctx?.state === 'running') return;
    wake();
  },

  /** 効果音。vol=大きさ(1がふつう) pan=左右(-1〜1) rate=高さの倍率。未知の名前は警告を1回出して無視する */
  sfx(name: string, o?: SfxOpts): void {
    if (!hasSfx(name)) {
      warnOnce('s:' + name, `知らない効果音 '${name}'`);
      return;
    }
    if (muted || !ctx || !shots) return;
    if (ctx.state !== 'running' && nowMs() > graceTo) return;
    shots.play(name, o);
  },

  /** 曲を替える。fade=前の曲が消えるまでの秒(標準0.8) at=何拍目から始めるか */
  music(id: string | null, o?: { fade?: number; at?: number }): void {
    let next = id || null;
    if (next && !defOf(next)) {
      warnOnce('m:' + next, `知らない曲 '${next}'`);
      next = null;
    }
    if (next === want) return;
    want = next;
    if (paused && paused.id !== next) paused = null;
    begin(o?.fade ?? 0.8, o?.at ?? 0);
  },

  /** 曲の前奏が終わる拍。music の at に渡すと、いきなり主題から始まる(題名の「見本」で、場面ごとに短く流すとき) */
  intro(id: string | null): number {
    const d = id ? defOf(id) : undefined;
    const f = d?.form[0];
    return d && f ? d.sec[typeof f === 'string' ? f : f.s].bars * d.beats : 0;
  },

  /** 盛り上がり 0〜1 */
  tension(n: number): void {
    const v = unit(n);
    if (v === tense) return;
    tense = v;
    if (ctx) player?.tension(v, ctx.currentTime);
  },

  /** 音を出すか。false にすると、すぐ止まり、操作があっても起きない */
  enable(on: boolean): void {
    muted = !on;
    if (on) wake();
    else void ctx?.suspend().catch(() => {});
  },
  get enabled(): boolean {
    return !muted;
  },

  /** 音量 0〜1。端末に覚えておく */
  setVolume(kind: VolKind, v: number): void {
    if (!(kind in vols)) return;
    const n = unit(v);
    if (n === vols[kind]) return;
    vols[kind] = n;
    mx?.setVolume(kind, n);
    try {
      globalThis.localStorage?.setItem(STORE, JSON.stringify(vols));
    } catch {
      // 保存できなくても、今回の分は効いている
    }
  },
  getVolume(kind: VolKind): number {
    return vols[kind];
  },

  /** 一時停止中は、曲を小さく、こもらせる */
  duck(on: boolean): void {
    if (on === ducked) return;
    ducked = on;
    mx?.duck(on);
  },

  /** いま耳に届いている拍。曲の頭が0。曲が鳴っていなければ null */
  beat(): number | null {
    return ctx && player && ctx.state === 'running' ? player.beat(ctx.currentTime - latency()) : null;
  },
  /** 拍に合わせるミニゲーム用。「いま聞こえるべき拍」を毎フレーム渡すと、曲の方が盤面に寄ってくる */
  syncBeat(b: number): void {
    if (!ctx || !player || ctx.state !== 'running' || !player.id || !Number.isFinite(b)) return;
    const def = defOf(player.id)!;
    player.align(b + (latency() * def.bpm) / 60, ctx.currentTime);
  },
  /** いま流れている曲の名前(止まっていれば null) */
  get playing(): string | null {
    return want;
  },
  /** 音が出せる状態か。題名画面の「クリックで音が出ます」などに */
  get ready(): boolean {
    return ctx?.state === 'running';
  },
};

/**
 * ミニゲームが固有の音を足す入口。k は音の部品箱(使い方は kit.ts の冒頭)。
 *   registerSfx('mochi_pon', (k) => k.taiko({ kind: 'pon' }));
 * extra: lv=大きさの差(dB) gap=最短間隔(秒) vary=高さのばらつき(標準0.03。音程のある音は0) pri=大事さ0〜3 max=同時に鳴る数
 */
export function registerSfx(name: string, play: (k: SynthKit, o: SfxOpts) => void, extra?: Omit<SfxDef, 'play'>): void {
  register(name, play, extra);
}

/** 検査用。ゲームからは使わない */
export const audioInside = { ctx: () => ctx, voices: () => shots?.voices ?? 0, warming: () => warmer?.left ?? 0 };
