// 音の通り道。曲と効果音をまとめ、残響を足し、最後に割れないように抑える。
// 本番の AudioContext でも、確認用の OfflineAudioContext でも同じものを使う。
import { roomWave } from './dsp.ts';
import { shelfFor } from './kit.ts';

export type VolKind = 'master' | 'music' | 'sfx';

/** 出口の上限。-1dBFS */
export const CEIL = 0.89;

export class Mixer {
  readonly ctx: BaseAudioContext;
  /** 曲の入口と、その残響への入口 */
  readonly music: GainNode;
  readonly musicWet: AudioNode;
  readonly sfx: GainNode;
  readonly sfxWet: AudioNode;
  private master: GainNode;
  private musicVol: GainNode;
  private sfxVol: GainNode;
  private duckGain: GainNode;
  private duckLp: BiquadFilterNode;
  private side: GainNode;
  private dipTo = 1;
  private dipEnd = 0;

  constructor(ctx: BaseAudioContext) {
    this.ctx = ctx;
    const g = (v = 1): GainNode => {
      const n = ctx.createGain();
      n.gain.value = v;
      return n;
    };
    this.master = g();
    this.musicVol = g();
    this.sfxVol = g();
    this.music = g();
    this.sfx = g();
    this.side = g();
    this.duckGain = g();
    // 一時停止中は、曲を小さくするだけでなく「ふすまの向こう」のようにこもらせる
    this.duckLp = ctx.createBiquadFilter();
    this.duckLp.type = 'lowpass';
    this.duckLp.Q.value = 0.5;
    this.duckLp.frequency.value = 20000;
    // 曲の高い成分を少しだけ持ち上げて、こもりを取る
    const air = ctx.createBiquadFilter();
    air.type = 'highshelf';
    air.frequency.value = 4200;
    air.gain.value = 4;
    this.music.connect(air);
    air.connect(this.duckLp);
    this.duckLp.connect(this.duckGain);
    this.duckGain.connect(this.side);
    this.side.connect(this.musicVol);
    this.musicVol.connect(this.master);

    // 効果音は重なりやすいので、先に軽くならしておく
    const comp = ctx.createDynamicsCompressor();
    const even = this.limit(comp, -7, 3, 0.005, 0.12);
    this.sfx.connect(comp);
    even.connect(this.sfxVol);
    this.sfxVol.connect(this.master);

    this.musicWet = this.room('hall', 1.7, 5200, this.music);
    this.sfxWet = this.room('room', 0.8, 6800, this.sfx);

    // 最後の抑え。まとめて鳴っても割れない
    const lim = ctx.createDynamicsCompressor();
    const trim = this.limit(lim, -5, 20, 0.002, 0.11);
    this.master.connect(lim);
    const half = g(0.5);
    const clip = ctx.createWaveShaper();
    const c = new Float32Array(4097);
    const knee = 0.72;
    for (let i = 0; i < c.length; i++) {
      const x = (i / 2048 - 1) * 2;
      const a = Math.abs(x);
      const y = a < knee ? a : knee + (CEIL - knee) * Math.tanh((a - knee) / (CEIL - knee));
      c[i] = x < 0 ? -y : y;
    }
    clip.curve = c;
    trim.connect(half);
    half.connect(clip);
    clip.connect(ctx.destination);
  }

  /**
   * 圧縮器の設定。ブラウザの圧縮器は、しきい値と比率に応じて勝手に全体を持ち上げる(仕様)。
   * そのままだと小さい音まで大きくなるので、同じ量だけ下げて打ち消す。
   */
  private limit(n: DynamicsCompressorNode, th: number, ratio: number, a: number, r: number): GainNode {
    n.threshold.value = th;
    n.ratio.value = ratio;
    n.knee.value = 0;
    n.attack.value = a;
    n.release.value = r;
    const out = this.ctx.createGain();
    out.gain.value = Math.pow(10, (0.6 * th * (1 - 1 / ratio)) / 20);
    n.connect(out);
    return out;
  }
  private room(name: string, sec: number, bright: number, to: AudioNode): AudioNode {
    const c = this.ctx.createConvolver();
    const b = shelfFor(this.ctx).get(this.ctx, 'ir_' + name, (sr) => roomWave(sr, sec, bright, name === 'hall' ? 5 : 11));
    // 残響の素は機器と同じ標本化周波数でないと受け付けられない
    if (b.sampleRate === this.ctx.sampleRate) c.buffer = b;
    else {
      const w = roomWave(this.ctx.sampleRate, sec, bright, 5);
      const nb = this.ctx.createBuffer(2, w[0].length, this.ctx.sampleRate);
      nb.getChannelData(0).set(w[0]);
      nb.getChannelData(1).set(w[1]);
      c.buffer = nb;
    }
    c.connect(to);
    return c;
  }

  private glide(p: AudioParam, v: number, sec: number): void {
    const t = this.ctx.currentTime;
    p.cancelScheduledValues(t);
    p.setTargetAtTime(v, t, Math.max(0.001, sec / 3));
  }
  /** 音量。つまみの目盛り(0〜1)を、耳の感じ方に近い曲線に直す */
  setVolume(kind: VolKind, v: number, now = false): void {
    const n = kind === 'master' ? this.master : kind === 'music' ? this.musicVol : this.sfxVol;
    if (now) n.gain.value = volCurve(v);
    else this.glide(n.gain, volCurve(v), 0.05);
  }
  duck(on: boolean): void {
    this.glide(this.duckGain.gain, on ? 0.42 : 1, 0.25);
    this.glide(this.duckLp.frequency, on ? 900 : 20000, on ? 0.25 : 0.12);
  }
  /** 大事な効果音が鳴る間だけ、曲を少し下げる */
  dip(amount: number, hold: number, t = this.ctx.currentTime): void {
    // 大きく下げている最中に小さな音が鳴っても、途中で戻さない
    if (t < this.dipEnd) {
      if (amount >= this.dipTo && t + hold <= this.dipEnd) return;
      amount = Math.min(amount, this.dipTo);
      hold = Math.max(hold, this.dipEnd - t);
    }
    this.dipTo = amount;
    this.dipEnd = t + hold;
    const p = this.side.gain;
    p.cancelScheduledValues(t);
    p.setTargetAtTime(amount, t, 0.02);
    p.setTargetAtTime(1, t + hold, 0.22);
  }
}

export const volCurve = (v: number): number => Math.pow(Math.min(1, Math.max(0, v)), 1.7);
