// 曲の演奏。譜面(tracks/*.ts)を少しずつ先読みして鳴らす。
// 録音した音を回しているのではなく毎回その場で演奏するので、継ぎ目でプツッと鳴らず、盛り上がり(tension)で楽器を足し引きできる。
import { SynthKit, midiHz } from './kit.ts';
import type { Mixer } from './mixer.ts';
import { compile } from './score.ts';
import type { Ev, InstId, PartDef, Score, TrackDef } from './score.ts';
import { db, seeded } from './dsp.ts';
import type { Rng } from './dsp.ts';
import { TRACK_DB } from './levels.ts';

const scores = new Map<string, Score>();
export function scoreOf(def: TrackDef): Score {
  let s = scores.get(def.id);
  if (!s || s.def !== def) scores.set(def.id, (s = compile(def)));
  return s;
}

/** 音1つを楽器で鳴らす。k.t には鳴らす時刻が入っている */
function sound(k: SynthKit, i: InstId, e: Ev, sec: number, rnd: Rng, short: boolean): void {
  const f = e.m > 0 ? midiHz(e.m) : 0;
  const v = e.v;
  const cut = e.a.includes("'");
  switch (i) {
    case 'fue':
    case 'shaku':
    case 'noh': {
      const same = e.leg && !e.g && !e.s;
      k.flute({
        kind: i,
        f,
        vol: v,
        dur: cut ? Math.min(0.13, sec * 0.5) : Math.max(0.06, sec * (e.leg ? 0.95 : 0.93)),
        // 続く音は、しゃくらずに指だけで移る。フレーズの頭は下からふっと入る
        scoop: same ? 0.12 : i === 'noh' ? 1.6 : undefined,
        grace: e.g ? midiHz(e.g) : undefined,
        from: e.s ? midiHz(e.s) : undefined,
        trill: e.a.includes('*') ? midiHz(e.m + 2) : undefined,
        to: e.a.includes('_') ? f * 0.84 : e.a.includes('>') ? f * 1.5 : undefined,
      });
      return;
    }
    case 'syami':
    case 'futo':
    case 'koto':
      if (e.g) k.pluck({ kind: i, f: midiHz(e.g), vol: v * 0.6, dur: 0.05 });
      if (e.a.includes('*')) for (let n = 1; n < 3; n++) k.pluck({ kind: i, f, vol: v * (1 - n * 0.22), at: n * Math.min(0.09, sec / 3) });
      k.pluck({
        kind: i,
        f,
        vol: v,
        at: e.g ? 0.055 : 0,
        dur: cut ? Math.min(0.11, sec * 0.6) : short ? sec : i === 'koto' ? undefined : Math.max(0.16, sec * 1.4),
        bend: i === 'koto' ? 0.08 : 0.28,
        from: e.s ? midiHz(e.s) : undefined,
        to: e.a.includes('_') ? f * 0.87 : undefined,
      });
      return;
    case 'bass':
      k.pluck({ kind: 'bass', f, vol: v, dur: cut ? sec * 0.5 : sec * 0.96, from: e.s ? midiHz(e.s) : undefined });
      return;
    case 'mokkin':
    case 'tekkin':
    case 'dorei':
      if (e.g) k.mallet({ kind: i, f: midiHz(e.g), vol: v * 0.5 });
      if (e.a.includes('*')) for (let n = 1; n < 4; n++) k.mallet({ kind: i, f, vol: v * (0.8 - n * 0.12), at: (n * sec) / 4 });
      k.mallet({ kind: i, f, vol: v, at: e.g ? 0.05 : 0 });
      return;
    case 'tuba':
    case 'brass':
    case 'lead':
    case 'pulse':
    case 'sho':
      k.horn({ kind: i, f, vol: v, dur: cut ? sec * 0.42 : sec * (i === 'sho' ? 0.98 : 0.86), from: e.s ? midiHz(e.s) : undefined });
      return;
    // ── 鳴り物 ──
    case 'oo':
      if (e.h === 'K' || e.h === 'k') k.taiko({ kind: 'ka', vol: v * 0.9 });
      else k.taiko({ kind: v < 0.6 ? 'oo_soft' : 'oo', vol: v, rate: 0.985 + rnd() * 0.03 });
      return;
    case 'shime':
      k.taiko({ kind: v < 0.6 ? 'shime_soft' : 'shime', vol: v, rate: 0.98 + rnd() * 0.04 });
      return;
    case 'tsuzumi':
      if (e.h === 'T' || e.h === 't') k.taiko({ kind: 'ta', vol: v * 0.8 });
      // P/p は高い方の「ぽん」
      else k.taiko({ kind: 'pon', vol: v, rate: (e.h === 'P' || e.h === 'p' ? 1.335 : 1) * (0.985 + rnd() * 0.03) });
      return;
    case 'kane':
      k.bell({ kind: e.h === 'K' || e.h === 'k' ? 'chiki' : 'chan', vol: v * (e.h === 'k' ? 0.8 : 1), rate: 0.99 + rnd() * 0.02 });
      return;
    case 'clap':
      k.wood({ kind: 'clap', vol: v, rate: 0.95 + rnd() * 0.1 });
      return;
    case 'suzu':
      k.bell({ kind: 'suzu', vol: v, rate: 0.96 + rnd() * 0.08 });
      return;
    case 'hyoshi':
      k.wood({ kind: 'hyoshi', vol: v });
      return;
    case 'moku':
      // K/k は高い木魚
      k.wood({ kind: 'moku', vol: v, rate: (e.h === 'K' || e.h === 'k' ? 1.5 : 1) * (0.985 + rnd() * 0.03) });
      return;
    case 'metal':
      k.bell({ kind: 'clank', vol: v, rate: e.h === 'K' || e.h === 'k' ? 1.42 : e.h === 'L' || e.h === 'l' ? 0.7 : 1 });
      return;
    case 'chappa':
      k.bell({ kind: 'chappa', vol: v });
      return;
    case 'gong':
      k.bell({ kind: 'gong', vol: v });
      return;
    case 'rin':
      k.bell({ kind: 'rin', vol: v });
      return;
    case 'steam':
      // 機械が息を吐く「プシュッ」。k は短い「チッ」
      if (e.h === 'k' || e.h === 'K') k.noise({ kind: 'hp', f: 6500, dur: 0.045, vol: v * 1.5 });
      else k.noise({ f: 3800, q: 0.7, dur: 0.16, vol: v * 1.6, a: 0.012 });
      return;
    case 'kake':
      shout(k, e.h, v, rnd);
      return;
    case 'bird':
      uguisu(k, v);
      return;
  }
}

/** かけ声。何人かが少しずつずれて叫ぶ。W=わっ S=しょい H=ハッ Y=よい O=おー */
function shout(k: SynthKit, h: string, v: number, rnd: Rng): void {
  const say = {
    W: { say: [{ v: 'u', ms: 35, amp: 0.7 }, { v: 'a', ms: 130 }, { v: 'a', ms: 30, amp: 0.2, air: 0.5 }], p: [[0, 1], [0.3, 1.12], [1, 0.98]] },
    S: { say: [{ v: 'i', ms: 70, amp: 0, hiss: 1 }, { v: 'o', ms: 130 }, { v: 'i', ms: 90 }], p: [[0, 1.1], [0.45, 1.18], [1, 0.8]] },
    H: { say: [{ v: 'a', ms: 40, amp: 0, air: 1 }, { v: 'a', ms: 110 }, { v: 'a', ms: 30, amp: 0.15, air: 0.6 }], p: [[0, 1.2], [1, 0.95]] },
    Y: { say: [{ v: 'i', ms: 35, amp: 0.7 }, { v: 'o', ms: 110 }, { v: 'i', ms: 80 }], p: [[0, 0.95], [0.4, 1.2], [1, 0.9]] },
    O: { say: [{ v: 'o', ms: 420 }], p: [[0, 0.9], [0.3, 1.1], [1, 1]] },
  } as const;
  const w = say[h.toUpperCase() as keyof typeof say];
  if (!w) return;
  const crowd = [
    [150, 1, 0],
    [186, 0.92, 0.012],
    [228, 0.84, 0.022],
    [128, 1.08, 0.03],
  ];
  for (const [hz, size, at] of crowd)
    k.voice({
      say: w.say,
      size,
      pitch: w.p.map(([u, m]) => [u, Math.round(hz * m)] as const),
      vol: v * 0.42,
      at: at + rnd() * 0.012,
      growl: 0.15,
      breath: 0.14,
    });
}
/** うぐいす。ホー、ホケキョ */
function uguisu(k: SynthKit, v: number): void {
  k.tone({ f: 1180, dur: 0.95, env: 'swell', vol: v * 0.7, rev: 0.6 });
  const c: [number, number, number, number][] = [
    [1.0, 0.08, 2000, 2350],
    [1.1, 0.1, 3300, 2500],
    [1.22, 0.2, 2100, 1650],
  ];
  for (const [at, d, a, b] of c) k.tone({ f: [[0, a], [d, b]], dur: d, a: 0.012, env: 'hold', r: 0.03, vol: v * 0.8, at, rev: 0.6 });
}

interface Lane {
  def: PartDef;
  kit: SynthKit;
  gain: GainNode;
  /** 盛り上がりに応じた今の音量 */
  lv: number;
}

/** 曲1つ分の演奏。曲を替えるときは2つが少し重なる */
class Deck {
  readonly score: Score;
  private ctx: BaseAudioContext;
  private lanes: Lane[] = [];
  readonly out: GainNode;
  private wet: GainNode;
  private i = 0;
  /** 譜面の拍0にあたる拍の通し番号(くり返すたびに増える) */
  private off = 0;
  /** 拍 → 時刻の対応。t = t0 + (拍 - b0) * spb */
  private t0: number;
  private b0: number;
  readonly spb: number;
  private rnd: Rng;
  dead = false;
  private extra: AudioNode[] = [];

  constructor(mx: Mixer, def: TrackDef, t0: number, from: number, tension: number) {
    this.ctx = mx.ctx;
    this.score = scoreOf(def);
    this.spb = 60 / def.bpm;
    this.t0 = t0;
    this.b0 = from;
    this.rnd = seeded(from * 7 + def.bpm);
    this.out = this.ctx.createGain();
    this.out.connect(mx.music);
    this.wet = this.ctx.createGain();
    this.wet.connect(mx.musicWet);
    const trim = this.ctx.createGain();
    const level = db(def.gain + (TRACK_DB[def.id] ?? 0));
    trim.gain.value = level;
    trim.connect(this.out);
    const wetTrim = this.ctx.createGain();
    wetTrim.gain.value = level * 1.4;
    wetTrim.connect(this.wet);
    let echo: AudioNode | null = null;
    if (def.echo) {
      // こだま。拍に合わせて返すので、旋律が自分自身と掛け合いになる
      const d = this.ctx.createDelay(2);
      d.delayTime.value = def.echo.beats * this.spb;
      const fb = this.ctx.createGain();
      fb.gain.value = def.echo.fb;
      const lp = this.ctx.createBiquadFilter();
      lp.type = 'bandpass';
      lp.frequency.value = 1500;
      lp.Q.value = 0.4;
      d.connect(lp);
      lp.connect(fb);
      fb.connect(d);
      const pan = this.pan(-0.45);
      lp.connect(pan);
      pan.connect(trim);
      pan.connect(wetTrim);
      this.extra.push(d, fb, lp);
      echo = d;
    }
    for (const name of this.score.parts) {
      const pd = def.parts[name];
      const g = this.ctx.createGain();
      const lv = laneLevel(pd, tension);
      g.gain.value = pd.v * lv;
      const p = this.pan(pd.p ?? 0);
      g.connect(p);
      p.connect(trim);
      if (pd.r) {
        const w = this.ctx.createGain();
        w.gain.value = pd.r;
        p.connect(w);
        w.connect(wetTrim);
      }
      if (echo && pd.e) {
        const w = this.ctx.createGain();
        w.gain.value = pd.e;
        g.connect(w);
        w.connect(echo);
      }
      const kit = new SynthKit(this.ctx, g);
      kit.rnd = this.rnd;
      this.lanes.push({ def: pd, kit, gain: g, lv });
    }
    this.seek(from);
  }
  private pan(v: number): AudioNode {
    if (!v || typeof this.ctx.createStereoPanner !== 'function') return this.ctx.createGain();
    const n = this.ctx.createStereoPanner();
    n.pan.value = v;
    return n;
  }
  private seek(b: number): void {
    const { evs, beats, loopB } = this.score;
    const span = beats - loopB;
    const laps = b < beats ? 0 : Math.floor((b - beats) / span) + 1;
    this.off = laps * span;
    const x = b - this.off;
    let i = 0;
    while (i < evs.length && evs[i].b < x - 1e-6) i++;
    this.i = i;
  }
  timeOf(b: number): number {
    return this.t0 + (b - this.b0) * this.spb;
  }
  beatAt(t: number): number {
    return this.b0 + (t - this.t0) / this.spb;
  }
  /** until(秒)までに鳴る音を予約する */
  pump(until: number, now: number): void {
    if (this.dead) return;
    const { evs, beats, loopB } = this.score;
    for (let guard = 0; guard < 4000; guard++) {
      if (this.i >= evs.length) {
        this.off += beats - loopB;
        this.i = 0;
        while (this.i < evs.length && evs[this.i].b < loopB - 1e-6) this.i++;
        if (this.i >= evs.length) return;
      }
      const e = evs[this.i];
      const t = this.timeOf(e.b + this.off);
      if (t > until) return;
      this.i++;
      // 画面が固まって予約が間に合わなかった音は、まとめて鳴らさず捨てる
      if (t < now - 0.05) continue;
      const ln = this.lanes[e.p];
      if (ln.lv <= 0.001) continue;
      // 人が弾くときの、わずかなずれ(千分の数秒)
      const loose = e.m > 0 ? this.rnd() * 0.006 : this.rnd() * 0.002;
      ln.kit.t = Math.max(now, t + loose);
      sound(ln.kit, ln.def.i, e, e.d * this.spb, this.rnd, ln.def.s !== undefined);
    }
  }
  tension(v: number, t: number): void {
    for (const l of this.lanes) {
      const lv = laneLevel(l.def, v);
      if (Math.abs(lv - l.lv) < 0.004) continue;
      l.lv = lv;
      l.gain.gain.cancelScheduledValues(t);
      l.gain.gain.setTargetAtTime(l.def.v * lv, t, 0.25);
    }
  }
  /** b 拍目が、いまこの瞬間(t)に来るように合わせる。小さいずれは少しずつ、大きいずれは一気に直す */
  align(b: number, t: number): void {
    const err = (b - this.beatAt(t)) * this.spb;
    if (Math.abs(err) > 0.12) {
      this.cut(t);
      this.t0 = t;
      this.b0 = b;
      this.seek(b);
    } else if (Math.abs(err) > 0.005) this.t0 -= Math.max(-0.0016, Math.min(0.0016, err));
  }
  private cut(t: number): void {
    for (const l of this.lanes) l.kit.stop(t + 0.02);
  }
  fadeIn(t: number, sec: number): void {
    if (sec <= 0) return;
    for (const g of [this.out.gain, this.wet.gain]) {
      g.setValueAtTime(0, t);
      g.linearRampToValueAtTime(1, t + sec);
    }
  }
  /** 消していく。鳴らし終わる時刻を返す */
  fadeOut(t: number, sec: number): number {
    this.dead = true;
    const s = Math.max(0.03, sec);
    for (const g of [this.out.gain, this.wet.gain]) {
      g.cancelScheduledValues(t);
      g.setTargetAtTime(0, t, s / 3.5);
    }
    for (const l of this.lanes) l.kit.stop(t + s * 1.6);
    return t + s * 1.6 + 0.1;
  }
  free(): void {
    this.out.disconnect();
    this.wet.disconnect();
    for (const l of this.lanes) l.gain.disconnect();
    for (const n of this.extra) n.disconnect();
  }
}

/**
 * 曲で使う波形を先に作っておくための仕事の一覧。1つずつ呼べばよい。
 * 曲の途中で新しい波形を作ると画面が一瞬止まるので、暇なときに済ませておく。
 */
export function warmTrack(def: TrackDef, ctx: BaseAudioContext): (() => void)[] {
  const score = scoreOf(def);
  const seen = new Set<string>();
  const jobs: (() => void)[] = [];
  const kit = new SynthKit(ctx, ctx.destination);
  const rnd = seeded(1);
  kit.rnd = rnd;
  for (const e of score.evs) {
    const i = def.parts[score.parts[e.p]].i;
    // 弦と鍵盤は3半音ごとに1つ、鳴り物は打ち方ごとに1つ作れば足りる
    const key = e.m > 0 ? `${i}${Math.round(e.m / 3)}` : `${i}${e.h}${e.v < 0.6 ? 's' : ''}`;
    if (seen.has(key)) continue;
    seen.add(key);
    // 弦は2種類を交互に使うので2回
    for (let n = 0; n < 2; n++) jobs.push(() => sound(kit, i, { ...e, g: 0, s: 0, a: '' }, 0.2, rnd, false));
  }
  return jobs;
}

function laneLevel(p: PartDef, tension: number): number {
  if (!p.t) return 1;
  const [a, b] = p.t;
  const u = Math.min(1, Math.max(0, (tension - a) / Math.max(0.001, b - a)));
  return u * u * (3 - 2 * u);
}

/** 曲の入れ替えと先読みを受け持つ */
export class MusicPlayer {
  private mx: Mixer;
  private cur: Deck | null = null;
  private old: { d: Deck; end: number }[] = [];
  private tens = 0;

  constructor(mx: Mixer) {
    this.mx = mx;
  }
  get id(): string | null {
    return this.cur ? this.cur.score.def.id : null;
  }
  /** 効果音を合わせる五音音階の調(半音)。いま鳴っている場所の移調も数える */
  keyAt(t: number): number {
    if (!this.cur) return 0;
    const { def, secs, beats, loopB } = this.cur.score;
    let b = this.cur.beatAt(t);
    if (b >= beats) b = loopB + ((b - beats) % (beats - loopB));
    const s = secs.find((x) => b < x.b1) ?? secs[0];
    const k = (def.penta ?? def.key) + (s.key - def.key);
    return ((((k + 6) % 12) + 12) % 12) - 6;
  }
  play(def: TrackDef | null, fade: number, t: number, from = 0): void {
    if (this.cur) {
      const end = this.cur.fadeOut(t, fade);
      this.old.push({ d: this.cur, end });
      this.cur = null;
    }
    if (!def) return;
    // 前の曲の余韻と頭の音がぶつからないよう、少し待ってから始める
    const wait = this.old.length && fade > 0 ? Math.min(0.35, fade * 0.45) : 0;
    this.cur = new Deck(this.mx, def, t + wait, from, this.tens);
  }
  tension(v: number, t: number): void {
    this.tens = v;
    this.cur?.tension(v, t);
  }
  pump(now: number, ahead: number): void {
    this.cur?.pump(now + ahead, now);
    if (this.old.length)
      this.old = this.old.filter((o) => {
        if (o.end > now) return true;
        o.d.free();
        return false;
      });
  }
  beat(t: number): number | null {
    return this.cur ? this.cur.beatAt(t) : null;
  }
  align(b: number, t: number): void {
    this.cur?.align(b, t);
  }
  fadeIn(t: number, sec: number): void {
    this.cur?.fadeIn(t, sec);
  }
}
