// 波形の下ごしらえ。音の波形は最初の1回だけ計算で作る。遊んでいる最中に作ると画面が一瞬止まるので、
// 手の空いた時間に少しずつ先に作っておく。鳴らさない仮の AudioContext に向けて一度弾くだけで済む。
import { SynthKit } from './kit.ts';
import { seeded } from './dsp.ts';
import { warmTrack } from './music.ts';
import type { TrackDef } from './score.ts';
import { sfxDef, sfxNames } from './sfxplayer.ts';

/** 1回の作業に使ってよい時間(ミリ秒)と、作業の間隔 */
const SLICE = 5;
const REST = 24;

export class Warmer {
  private sr: number;
  private jobs: (() => void)[] = [];
  private timer: ReturnType<typeof setTimeout> | null = null;

  constructor(sr: number) {
    this.sr = sr;
  }
  private dummy(): BaseAudioContext {
    return new OfflineAudioContext(2, 128, this.sr);
  }
  /** 効果音。音程のある音は曲の調で使う波形が変わるので、調ごとに呼ぶ */
  sfx(key: number): void {
    let ctx: BaseAudioContext | null = null;
    for (const name of sfxNames())
      // 言い回しが順番に変わる音(ムスビさまの声は8種類)も一通り
      for (let n = 0; n < (name === 'voice_musubi' ? 8 : 4); n++)
        this.jobs.push(() => {
          const c = (ctx ??= this.dummy());
          const k = new SynthKit(c, c.destination, c.destination);
          k.rnd = seeded(n + 1);
          k.key = key;
          k.n = k.turn = n;
          sfxDef(name)?.play(k, {});
        });
    this.go();
  }
  /** 曲。いま流れ始めるものなので、列の先頭に入れる */
  track(def: TrackDef): void {
    this.jobs.unshift(...warmTrack(def, this.dummy()));
    this.go();
  }
  get left(): number {
    return this.jobs.length;
  }
  private go(): void {
    if (this.timer === null) this.timer = setTimeout(this.step, REST);
  }
  private step = (): void => {
    this.timer = null;
    const t0 = performance.now();
    while (this.jobs.length > 0 && performance.now() - t0 < SLICE) {
      try {
        this.jobs.shift()!();
      } catch {
        // 下ごしらえの失敗は無視してよい。本番で作り直す
      }
    }
    if (this.jobs.length > 0) this.go();
  };
}
