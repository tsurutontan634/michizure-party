// 効果音を鳴らす係。連打を耳障りにしない工夫と、鳴らしすぎの歯止めはここにまとめる。
import { db } from './dsp.ts';
import { SynthKit } from './kit.ts';
import type { SfxOpts } from './kit.ts';
import { SFX_DB, SFX_DB_ANY } from './levels.ts';
import type { Mixer } from './mixer.ts';
import { SFX_DEFS } from './sfx.ts';
import type { SfxDef, SfxPlay } from './sfx.ts';

/** 同時に鳴らす効果音の上限 */
export const MAX_VOICES = 24;

const defs = new Map<string, SfxDef & { g: number }>();
for (const [name, d] of Object.entries(SFX_DEFS)) defs.set(name, { ...d, g: (SFX_DB[name] ?? 0) + (d.lv ?? 0) });

/**
 * 音を足す。ミニゲームが固有の音を持つための入口。
 * extra は省略してよい。lv=大きさの差(dB) gap=最短間隔(秒) vary=高さのばらつき pri=大事さ0〜3 max=同時に鳴る数
 */
export function registerSfx(name: string, play: SfxPlay, extra: Omit<SfxDef, 'play'> = {}): void {
  defs.set(name, { ...extra, play, g: SFX_DB_ANY + (extra.lv ?? 0) });
}
export const hasSfx = (name: string): boolean => defs.has(name);
export const sfxNames = (): string[] => [...defs.keys()];
export const sfxDef = (name: string): (SfxDef & { g: number }) | undefined => defs.get(name);

interface Voice {
  name: string;
  kit: SynthKit;
  out: GainNode;
  wet: GainNode;
  pan: AudioNode | null;
  pri: number;
  t: number;
  end: number;
}
interface Count {
  last: number;
  n: number;
  turn: number;
}

export class SfxPlayer {
  private mx: Mixer;
  private keyAt: (t: number) => number;
  private live: Voice[] = [];
  private count = new Map<string, Count>();
  rnd: () => number = Math.random;

  constructor(mx: Mixer, keyAt: (t: number) => number) {
    this.mx = mx;
    this.keyAt = keyAt;
  }
  get voices(): number {
    return this.live.length;
  }

  /** 鳴らしたら true。間隔が短すぎる・混みすぎなら鳴らさない */
  play(name: string, o: SfxOpts = {}, at?: number): boolean {
    const d = defs.get(name);
    if (!d) return false;
    const ctx = this.mx.ctx;
    const now = ctx.currentTime;
    // 予約が過去にならないよう、ほんの少し先に置く(4ミリ秒は聞いて分からない)
    const t = at ?? now + 0.004;
    const vol = Math.min(2, Math.max(0, o.vol ?? 1));
    if (!(vol > 0.008)) return false;
    let c = this.count.get(name);
    if (!c) this.count.set(name, (c = { last: -99, n: 0, turn: 0 }));
    const since = t - c.last;
    // 2人が同じ瞬間に同じことをした、など。重ねても濁って大きくなるだけなので1つで済ます
    if (since >= 0 && since < (d.gap ?? 0.03)) return false;
    if (!this.makeRoom(name, d, now)) return false;
    c.n = since < (d.chain ?? 0.5) ? c.n + 1 : 0;
    c.last = t;

    // 続けて鳴ると耳につくので、上へ下へと高さを散らし、速い連打は少しずつ小さくする
    const vary = d.vary ?? 0.03;
    const side = c.turn & 1 ? 1 : -1;
    const rate = (o.rate ?? 1) * (1 + side * vary * (0.35 + 0.65 * this.rnd()));
    const tire = since < 0.22 && !d.chain && (d.pri ?? 1) < 3 ? Math.max(0.6, 1 - 0.06 * c.n) : 1;

    const out = ctx.createGain();
    const wet = ctx.createGain();
    out.gain.value = wet.gain.value = vol * tire * db(d.g);
    let pan: AudioNode | null = null;
    if (o.pan && typeof ctx.createStereoPanner === 'function') {
      const p = ctx.createStereoPanner();
      p.pan.value = Math.min(1, Math.max(-1, o.pan));
      out.connect(p);
      p.connect(this.mx.sfx);
      pan = p;
    } else out.connect(this.mx.sfx);
    wet.connect(this.mx.sfxWet);

    const kit = new SynthKit(ctx, out, wet);
    kit.rnd = this.rnd;
    kit.t = t;
    kit.rate = Math.min(4, Math.max(0.25, rate));
    kit.key = this.keyAt(t);
    kit.n = c.n;
    kit.turn = c.turn++;
    try {
      d.play(kit, o);
    } catch (e) {
      // 音の失敗でゲームを止めない
      console.warn(`[audio] 効果音 '${name}' を鳴らせなかった`, e);
    }
    this.live.push({ name, kit, out, wet, pan, pri: d.pri ?? 1, t, end: kit.end });
    if (d.dip && vol > 0.35) this.mx.dip(d.dip[0], d.dip[1], t);
    return true;
  }

  /** 鳴り終わったものを片づける */
  sweep(now: number): void {
    if (this.live.length === 0) return;
    this.live = this.live.filter((v) => {
      if (v.end + 0.05 > now) return true;
      v.out.disconnect();
      v.wet.disconnect();
      v.pan?.disconnect();
      return false;
    });
  }
  private kill(v: Voice, now: number): void {
    for (const g of [v.out.gain, v.wet.gain]) {
      g.cancelScheduledValues(now);
      g.setTargetAtTime(0, now, 0.012);
    }
    v.kit.stop(now + 0.07);
    v.end = Math.min(v.end, now + 0.07);
    this.live = this.live.filter((x) => x !== v);
    // 消え際の「プツッ」を避けるため、切り離すのは音が消えてから
    setTimeout(() => {
      v.out.disconnect();
      v.wet.disconnect();
      v.pan?.disconnect();
    }, 200);
  }
  private makeRoom(name: string, d: SfxDef, now: number): boolean {
    this.sweep(now);
    const same = this.live.filter((v) => v.name === name);
    if (same.length >= (d.max ?? 3)) this.kill(same[0], now);
    if (this.live.length < MAX_VOICES) return true;
    // 大事でないもの、古いものから消す
    let w = this.live[0];
    for (const v of this.live) if (v.pri < w.pri || (v.pri === w.pri && v.t < w.t)) w = v;
    if (w.pri > (d.pri ?? 1)) return false;
    this.kill(w, now);
    return true;
  }
}
