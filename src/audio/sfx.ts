// 効果音の全部と、それを鳴らす係。名前の一覧は names.ts。
//
// 音の作り分け: からだ=ゴムと声 / 仕掛け=木と石 / 灯籠と画面=琴と鉄琴 / 磁石とロボ=金物と電子音。
// どの部類の音かが分かれば、画面を見ていなくても何が起きたか見当がつく。
// 音程のある音は k.deg() で高さを決め、いま流れている曲の音階に必ず乗せる。
import type { SynthKit, SfxOpts } from './kit.ts';
import type { SfxName } from './names.ts';

export type SfxPlay = (k: SynthKit, o: SfxOpts) => void;
export interface SfxDef {
  play: SfxPlay;
  /** わざと付けた大きさの差(dB)。足音は小さく、爆発は大きく */
  lv?: number;
  /** 大事さ 0〜3。混み合ったら小さい方から消す(標準1) */
  pri?: 0 | 1 | 2 | 3;
  /** 同じ音をこの秒数より短い間隔では鳴らさない(標準0.03) */
  gap?: number;
  /** 毎回の高さのばらつき(割合。標準0.03)。音程のある音は 0 */
  vary?: number;
  /** 同じ音が同時に鳴る数(標準3) */
  max?: number;
  /** この秒数以内にまた鳴ったら「続けて鳴った」とみなす(標準0.5)。k.n に効く */
  chain?: number;
  /** 鳴っている間、曲を [何倍に, 何秒] 下げる */
  dip?: readonly [number, number];
}

// ───────── よく使う形 ─────────

/** 音階を順に鳴らす */
const run = (k: SynthKit, notes: readonly number[], gap: number, f: (hz: number, at: number, i: number) => void, at = 0): void =>
  notes.forEach((d, i) => f(k.deg(d), at + i * gap, i));
/** 「ぽんっ」。栓が抜けるように、一瞬で高さが上がる */
const pop = (k: SynthKit, r: number, vol: number, at = 0): void => {
  k.tone({ f: [[0, 420 * r], [0.032, 1150 * r], [0.08, 980 * r]], dur: 0.085, vol: 1.3 * vol, at });
  k.taiko({ kind: 'pon', rate: 1.35 * r, vol: 0.9 * vol, at });
  k.noise({ kind: 'hp', f: 2600, dur: 0.022, vol: 0.7 * vol, at });
};
/** 火が「ぼっ」とつく */
const fire = (k: SynthKit, vol: number, at = 0): void => {
  k.noise({ kind: 'lp', f: [[0, 260], [0.07, 1300], [0.34, 260]], dur: 0.34, a: 0.045, vol, at });
  k.tone({ f: [[0, 90], [0.08, 150], [0.2, 80]], dur: 0.2, a: 0.03, vol: vol * 0.7, at });
};
/** 蒸気「プシュ」 */
const steam = (k: SynthKit, vol: number, at = 0, dur = 0.1): void => k.noise({ kind: 'hp', f: 3800, dur, a: 0.008, vol, at });

// 声の持ち主。体が小さいほど口も小さく、声が高い
const MICHI = 0.72;
const ZURE = 0.94;
const MUSUBI = 1.42;

/** ムスビさまの1文字。[母音, 高さ]。続けて鳴らすと、文のように頭が高く、だんだん下がる */
const MUSUBI_SAY = [
  ['o', 128],
  ['a', 136],
  ['u', 122],
  ['e', 126],
  ['o', 112],
  ['i', 118],
  ['a', 108],
  ['o', 98],
] as const;

export const SFX_DEFS: Record<SfxName, SfxDef> = {
  // ───────── からだ ─────────
  jump0: {
    lv: -3,
    gap: 0.05,
    vary: 0,
    play(k) {
      const f = k.deg([3, 4, 5, 4][k.turn % 4]);
      k.tone({ type: 'triangle', f: [[0, f * 0.5], [0.055, f], [0.13, f * 1.07]], dur: 0.14, vol: 1 });
      k.noise({ f: 2600, q: 1.5, dur: 0.03, vol: 0.25 });
    },
  },
  jump1: {
    lv: -3,
    gap: 0.05,
    vary: 0,
    play(k) {
      // いったん沈んでから上がり、最後に少しへたる
      const f = k.deg([-2, -1, 0, -1][k.turn % 4]);
      k.tone({ type: 'triangle', f: [[0, f * 0.82], [0.045, f * 0.62], [0.13, f * 1.06], [0.2, f * 0.93]], dur: 0.21, vol: 1.1 });
      k.tone({ f: [[0, f * 0.41], [0.045, f * 0.31], [0.13, f * 0.53]], dur: 0.16, vol: 0.5 });
    },
  },
  jump_boost: {
    vary: 0,
    play(k) {
      k.taiko({ kind: 'pon', rate: 0.95, vol: 0.8 });
      k.tone({ type: 'triangle', f: [[0, 260], [0.05, 220], [0.24, 1180]], dur: 0.27, vol: 0.8 });
      k.noise({ f: [[0, 500], [0.26, 3200]], q: 1.4, dur: 0.3, a: 0.12, vol: 0.5 });
      run(k, [0, 2, 3, 5, 7], 0.032, (f, at, i) => k.mallet({ f, at: 0.03 + at, vol: 0.5 + i * 0.09 }));
    },
  },
  land: {
    lv: -7,
    gap: 0.05,
    vary: 0.06,
    play(k) {
      k.tone({ f: [[0, 210], [0.05, 92]], dur: 0.075, vol: 1.1 });
      k.noise({ kind: 'lp', f: 1400, dur: 0.035, vol: 0.5 });
    },
  },
  land_hard: {
    lv: -1,
    gap: 0.08,
    vary: 0.05,
    play(k) {
      k.taiko({ kind: 'oo_soft', rate: 1.3, vol: 1 });
      k.wood({ kind: 'knock', rate: 0.62, vol: 0.6 });
      k.noise({ kind: 'lp', f: [[0, 2200], [0.22, 320]], dur: 0.24, vol: 0.55 });
    },
  },
  step: {
    lv: -9,
    pri: 0,
    gap: 0.07,
    vary: 0.07,
    max: 2,
    play(k) {
      const r = k.turn & 1 ? 0.88 : 1;
      k.noise({ f: 1700 * r, q: 1.2, dur: 0.024, vol: 0.8 });
      k.tone({ f: [[0, 290 * r], [0.028, 160 * r]], dur: 0.036, vol: 0.7 });
    },
  },
  bonk: {
    lv: -2,
    gap: 0.06,
    play(k) {
      k.wood({ kind: 'moku', rate: 1.12, vol: 1 });
      k.bell({ kind: 'chiki', rate: 0.74, vol: 0.35 });
      k.tone({ f: [[0, 980], [0.075, 430]], dur: 0.13, vol: 1 });
    },
  },
  headstep: {
    gap: 0.06,
    vary: 0.05,
    play(k) {
      // 踏まれて空気が抜ける、ゴム人形の「ぷにっ」
      k.tone({ type: 'reed', f: [[0, 520], [0.045, 1120], [0.085, 1020], [0.14, 640]], dur: 0.15, a: 0.012, env: 'hold', r: 0.05, vol: 0.75, bp: [[0, 900], [0.05, 2300], [0.14, 1100]], q: 1.4 });
      k.voice({ say: [{ v: 'u', ms: 42 }, { v: 'i', ms: 70, amp: 0.8 }], pitch: [[0, 380], [0.45, 640], [1, 520]], size: 0.6, vol: 0.55, breath: 0.12 });
      k.tone({ f: [[0, 230], [0.05, 120]], dur: 0.07, vol: 0.8 });
      k.noise({ f: 3400, q: 1, dur: 0.05, at: 0.06, vol: 0.3 });
    },
  },
  push: {
    lv: -5,
    gap: 0.13,
    play(k) {
      k.noise({ f: [[0, 420], [0.12, 760]], q: 1.6, dur: 0.14, a: 0.05, vol: 0.9 });
      k.voice({ say: [{ v: 'u', ms: 90, amp: 0.8 }, { v: 'n', ms: 40, amp: 0.4 }], pitch: [[0, 260], [1, 215]], size: 0.85, vol: 0.45, breath: 0.2 });
    },
  },
  grab: {
    lv: -4,
    play(k) {
      k.wood({ kind: 'knock', rate: 1.2, vol: 0.9 });
      k.wood({ kind: 'knock', rate: 1.7, at: 0.045, vol: 0.7 });
      k.noise({ f: 1300, q: 1, dur: 0.05, vol: 0.5 });
    },
  },
  letgo: {
    lv: -6,
    play(k) {
      k.tone({ f: [[0, 760], [0.08, 400]], dur: 0.1, vol: 0.9 });
      k.noise({ kind: 'hp', f: 2800, dur: 0.035, vol: 0.45 });
    },
  },
  brace: {
    lv: -2,
    gap: 0.12,
    play(k) {
      // 「ふんっ」
      k.voice({ say: [{ v: 'u', ms: 40, amp: 0, air: 1 }, { v: 'u', ms: 90 }, { v: 'n', ms: 70, amp: 0.6 }], pitch: [[0, 270], [0.4, 250], [1, 205]], size: 0.88, growl: 0.35, vol: 0.9 });
      k.taiko({ kind: 'oo_soft', rate: 1.6, at: 0.03, vol: 0.5 });
    },
  },
  throw: {
    lv: -2,
    play(k) {
      k.noise({ f: [[0, 520], [0.1, 2800], [0.26, 900]], q: 1.5, dur: 0.28, a: 0.075, vol: 1 });
      k.tone({ type: 'triangle', f: [[0, 300], [0.14, 820]], dur: 0.17, vol: 0.4 });
    },
  },
  catch: {
    lv: -1,
    play(k) {
      k.wood({ kind: 'clap', rate: 1.2, vol: 0.8 });
      k.taiko({ kind: 'pon', rate: 1.3, vol: 0.7 });
    },
  },
  squash: {
    lv: -1,
    gap: 0.15,
    play(k) {
      // 「むぎゅう」
      k.voice({ say: [{ v: 'n', ms: 40 }, { v: 'u', ms: 70 }, { v: 'i', ms: 50 }, { v: 'u', ms: 120, amp: 0.7 }], pitch: [[0, 420], [0.3, 520], [1, 230]], size: 0.68, growl: 0.15, vol: 1 });
      k.tone({ type: 'reed', f: [[0, 700], [0.24, 260]], dur: 0.26, bp: [[0, 1700], [0.24, 700]], q: 2, vol: 0.4 });
    },
  },

  // ───────── 道連れ ─────────
  die: {
    pri: 3,
    gap: 0.1,
    vary: 0.02,
    dip: [0.75, 0.3],
    play(k) {
      pop(k, 1, 1);
      // 魂が抜ける「ひゅう」と、下駄が落ちる「カラ・コロ」
      k.tone({ f: [[0, 620], [0.1, 1240], [0.3, 760]], dur: 0.32, a: 0.03, at: 0.05, vol: 0.4 });
      k.grains({ kind: 'wood', dur: 0.22, n: 9, at: 0.03, vol: 0.4 });
      k.wood({ kind: 'moku', rate: 1.62, at: 0.17, vol: 0.55 });
      k.wood({ kind: 'moku', rate: 1.24, at: 0.255, vol: 0.5 });
    },
  },
  michizure: {
    pri: 3,
    gap: 0.2,
    vary: 0,
    dip: [0.6, 0.6],
    play(k) {
      // 時刻は絵に合わせてある(src/art/parts.ts の TIE: 0.07 で糸が張り、0.14 から引かれ、0.31 でぶつかる)
      k.noise({ f: [[0, 1500], [0.07, 4600]], q: 2, dur: 0.08, a: 0.03, vol: 0.6 });
      k.pluck({ kind: 'syami', f: 196, bend: 5, at: 0.065, dur: 0.12, vol: 0.9 });
      k.boing({ f: 165, to: 720, dur: 0.27, depth: 0.32, wob: [17, 34], bright: 2, at: 0.07, vol: 1.15 });
      k.tone({ f: [[0, 420], [0.17, 1650]], dur: 0.18, a: 0.05, env: 'hold', r: 0.02, at: 0.14, vol: 0.45 });
      pop(k, 1.18, 1.15, 0.31);
      k.wood({ kind: 'moku', rate: 1.45, at: 0.35, vol: 0.7 });
      // おまけ。毎回同じだと飽きるので、順番に4種類
      switch (k.turn % 4) {
        case 0: // 「チーン」
          k.bell({ kind: 'rin', at: 0.5, dur: 0.75, vol: 0.55 });
          break;
        case 1: // 「あ〜あ」
          k.voice({ say: [{ v: 'a', ms: 170 }, { v: 'a', ms: 40, amp: 0.3 }, { v: 'a', ms: 150, amp: 0.8 }], pitch: [[0, 430], [0.35, 520], [0.6, 340], [1, 270]], size: 0.8, at: 0.45, vol: 0.55 });
          break;
        case 2: // からす「アホー」
          k.voice({ say: [{ v: 'a', ms: 90 }, { v: 'o', ms: 40, amp: 0.2, air: 0.5 }, { v: 'o', ms: 230 }], pitch: [[0, 470], [0.4, 520], [0.6, 560], [1, 400]], size: 0.74, growl: 0.95, breath: 0.35, at: 0.47, vol: 0.5 });
          break;
        default: // 歌舞伎ふうに「イヨォ、ポン」
          k.voice({ say: [{ v: 'i', ms: 70 }, { v: 'o', ms: 180 }], pitch: [[0, 240], [0.5, 330], [1, 620]], size: 0.9, at: 0.42, vol: 0.5 });
          k.taiko({ kind: 'pon', rate: 1.1, at: 0.72, vol: 0.7 });
      }
    },
  },
  respawn: {
    lv: -3,
    gap: 0.1,
    vary: 0,
    play(k) {
      fire(k, 0.7);
      run(k, [0, 3, 5, 7], 0.052, (f, at) => k.mallet({ kind: 'tekkin', f, at, vol: 0.75, rev: 0.25 }), 0.03);
      k.bell({ kind: 'suzu', at: 0.16, vol: 0.3 });
    },
  },
  lantern1: {
    lv: -1,
    pri: 2,
    vary: 0,
    play(k) {
      // 片方だけなので、落ち着かない音で止めておく(続きは lantern2)
      fire(k, 0.9);
      k.pluck({ kind: 'koto', f: k.deg(1), at: 0.05, vol: 0.8, rev: 0.2 });
      k.mallet({ kind: 'tekkin', f: k.deg(4), at: 0.13, vol: 0.9, rev: 0.3 });
    },
  },
  lantern2: {
    lv: 1,
    pri: 3,
    vary: 0,
    dip: [0.55, 0.8],
    play(k) {
      fire(k, 0.8);
      k.taiko({ kind: 'oo_soft', vol: 0.8 });
      run(k, [-5, -3, -2, 0, 2, 3, 5], 0.036, (f, at, i) => k.pluck({ kind: 'koto', f, at, vol: 0.5 + i * 0.05, rev: 0.25 }), 0.02);
      run(k, [5, 7, 8], 0.075, (f, at) => k.mallet({ kind: 'tekkin', f, at, vol: 0.75, rev: 0.35 }), 0.2);
      k.flute({ f: k.deg(7), grace: k.deg(5), at: 0.24, dur: 0.42, vol: 0.55, rev: 0.4 });
      k.bell({ kind: 'suzu', at: 0.24, vol: 0.5, rev: 0.2 });
    },
  },
  goal: {
    lv: 3,
    pri: 3,
    gap: 0.5,
    vary: 0,
    dip: [0.3, 1.5],
    play(k) {
      // 旅の主題「ミ ソ ラ レ」を駆け上がり、最後に明るい「ミ」で決める
      const line = [
        [2, 0, 0.11],
        [3, 0.12, 0.11],
        [4, 0.24, 0.11],
        [6, 0.36, 0.22],
        [7, 0.62, 0.8],
      ];
      for (const [d, at, dur] of line) {
        k.flute({ f: k.deg(d), at, dur, vol: 0.95, rev: 0.35, vib: 1.3, scoop: 0.3 });
        k.mallet({ kind: 'tekkin', f: k.deg(d), at, vol: 0.6, rev: 0.3 });
      }
      k.taiko({ kind: 'oo', vol: 1 });
      k.taiko({ kind: 'oo', at: 0.36, vol: 0.8 });
      k.taiko({ kind: 'oo', at: 0.5, vol: 0.8 });
      k.taiko({ kind: 'oo', at: 0.62, vol: 1.2 });
      run(k, [-5, -2, 0, 2, 3, 5], 0.028, (f, at) => k.pluck({ kind: 'koto', f, at, vol: 0.6, rev: 0.3 }), 0.6);
      for (const d of [0, 2, 3]) k.horn({ kind: 'brass', f: k.deg(d), at: 0.62, dur: 0.75, vol: 0.4, rev: 0.3 });
      k.bell({ kind: 'chappa', at: 0.62, vol: 0.55 });
      k.bell({ kind: 'suzu', at: 0.62, vol: 0.5 });
      k.bell({ kind: 'suzu', at: 0.84, vol: 0.4 });
    },
  },
  gu: {
    pri: 2,
    vary: 0,
    chain: 4,
    play(k) {
      // 続けて拾うと、音階を1段ずつ上がる
      const n = Math.min(k.n, 6);
      k.pluck({ kind: 'koto', f: k.deg(2 + n), vol: 0.7 });
      k.mallet({ f: k.deg(5 + n), at: 0.075, vol: 0.8 });
      k.mallet({ kind: 'tekkin', f: k.deg(5 + n), at: 0.075, vol: 0.8, rev: 0.3 });
      k.mallet({ kind: 'tekkin', f: k.deg(7 + n), at: 0.15, vol: 0.7, rev: 0.3 });
      k.grains({ kind: 'spark', dur: 0.24, n: 6, at: 0.15, vol: 0.3 });
    },
  },

  // ───────── 仕掛け ─────────
  switch_on: {
    lv: -1,
    play(k) {
      k.wood({ kind: 'moku', rate: 1.3, vol: 0.7 });
      k.wood({ kind: 'moku', rate: 0.84, at: 0.06, vol: 1 });
      k.tone({ f: [[0, 260], [0.08, 120]], dur: 0.1, at: 0.06, vol: 0.6 });
    },
  },
  switch_off: {
    lv: -4,
    play(k) {
      k.wood({ kind: 'moku', rate: 0.88, vol: 0.7 });
      k.wood({ kind: 'moku', rate: 1.36, at: 0.055, vol: 0.9 });
    },
  },
  tick: {
    lv: -8,
    vary: 0,
    play(k) {
      // チッ・タッ・チッ・タッ
      k.wood({ kind: 'moku', rate: k.turn & 1 ? 1.72 : 2.15, vol: 0.9 });
      k.noise({ kind: 'hp', f: 4000, dur: 0.012, vol: 0.4 });
    },
  },
  door_open: {
    lv: -1,
    play(k) {
      k.creak({ f: 470, dur: 0.26, from: 24, to: 78, vol: 1 });
      k.noise({ f: [[0, 420], [0.3, 640]], q: 1.2, am: [24, 0.9], dur: 0.32, env: 'hold', a: 0.03, r: 0.06, vol: 0.9 });
      k.wood({ kind: 'knock', rate: 0.68, at: 0.31, vol: 0.75 });
    },
  },
  door_close: {
    play(k) {
      k.noise({ f: [[0, 700], [0.12, 420]], q: 1.2, am: [36, 0.8], dur: 0.13, env: 'hold', a: 0.01, r: 0.02, vol: 0.7 });
      k.wood({ kind: 'hyoshi', rate: 0.6, at: 0.125, vol: 0.7 });
      k.taiko({ kind: 'oo_soft', rate: 1.6, at: 0.125, vol: 0.8 });
    },
  },
  platform: {
    lv: -4,
    gap: 0.15,
    play(k) {
      k.wood({ kind: 'knock', rate: 0.62, vol: 0.9 });
      k.wood({ kind: 'knock', rate: 0.8, at: 0.09, vol: 0.6 });
      k.tone({ type: 'triangle', f: [[0, 98], [0.36, 147]], dur: 0.42, env: 'hold', a: 0.06, r: 0.16, at: 0.06, vol: 0.7 });
      k.creak({ f: 330, dur: 0.3, from: 30, to: 46, at: 0.08, vol: 0.35 });
    },
  },
  spring: {
    gap: 0.06,
    vary: 0.03,
    play(k) {
      // 金属のコイル。揺れが細かく、明るい
      k.tone({ f: [[0, 300], [0.09, 1150]], dur: 0.12, vol: 0.7 });
      k.boing({ f: 392, to: 330, dur: 0.44, depth: 0.36, wob: [25, 15], bright: 2.4, at: 0.02, vol: 1 });
      k.bell({ kind: 'chiki', rate: 0.6, vol: 0.4 });
    },
  },
  crumble: {
    lv: -2,
    gap: 0.12,
    play(k) {
      k.creak({ f: 360, dur: 0.24, from: 26, to: 95, seed: 1 + (k.turn % 2), vol: 0.8 });
      k.grains({ kind: 'stone', dur: 0.3, n: 11, seed: 1 + (k.turn % 2), at: 0.05, vol: 0.7 });
      k.taiko({ kind: 'oo_soft', rate: 1.45, vol: 0.35 });
    },
  },
  break: {
    lv: 1,
    gap: 0.05,
    play(k) {
      k.taiko({ kind: 'oo_soft', rate: 1.2, vol: 0.7 });
      k.wood({ kind: 'knock', rate: 0.72, vol: 0.55 });
      k.noise({ f: [[0, 3000], [0.2, 520]], q: 0.7, dur: 0.24, vol: 1 });
      k.grains({ kind: 'wood', dur: 0.36, n: 18, seed: 1 + (k.turn % 2), at: 0.02, vol: 1.1 });
    },
  },
  box: {
    lv: -7,
    pri: 0,
    gap: 0.14,
    max: 2,
    play(k) {
      k.noise({ f: [[0, 310], [0.16, 400]], q: 1.8, am: [42, 0.75], dur: 0.18, a: 0.05, vol: 1 });
      k.creak({ f: 240, dur: 0.14, from: 40, to: 60, vol: 0.45 });
    },
  },
  arrow: {
    lv: -4,
    play(k) {
      k.pluck({ kind: 'futo', f: 123, bend: 3, dur: 0.05, vol: 0.7 });
      k.noise({ f: [[0, 3600], [0.17, 1300]], q: 2.6, dur: 0.18, vol: 0.9 });
    },
  },
  arrow_hit: {
    lv: -6,
    play(k) {
      k.wood({ kind: 'knock', rate: 1.6, vol: 0.9 });
      // 刺さった矢の尾が、ぶるんと震える
      k.boing({ f: 236, dur: 0.24, depth: 0.1, wob: [46, 40], bright: 1.4, at: 0.01, vol: 0.9 });
    },
  },
  laser: {
    lv: -3,
    play(k) {
      k.tone({ type: 'sawtooth', f: [[0, 2300], [0.15, 390]], dur: 0.17, lp: 5200, drive: 0.4, vol: 0.7 });
      k.tone({ f: [[0, 3400], [0.1, 1000]], dur: 0.12, vol: 0.5 });
    },
  },
  saw: {
    lv: -3,
    gap: 0.1,
    play(k) {
      k.noise({ f: [[0, 3800], [0.1, 5200], [0.22, 4000]], q: 1.2, am: [62, 0.85], dur: 0.24, a: 0.06, vol: 0.8 });
      k.tone({ type: 'sawtooth', f: [[0, 560], [0.1, 690], [0.22, 520]], dur: 0.24, a: 0.06, bp: 2200, q: 0.8, vol: 0.6 });
      k.bell({ kind: 'clank', rate: 2.3, at: 0.03, vol: 0.35 });
    },
  },
  press_up: {
    lv: -4,
    play(k) {
      // 歯車がカタカタと巻き上がる
      for (let i = 0; i < 6; i++) k.wood({ kind: 'knock', rate: 1.1 + i * 0.12, at: i * 0.06, vol: 0.5 + i * 0.04 });
      k.tone({ type: 'sawtooth', f: [[0, 65], [0.36, 124]], dur: 0.38, env: 'hold', a: 0.03, r: 0.06, lp: 900, vol: 0.7 });
      steam(k, 0.4, 0.36);
    },
  },
  press_down: {
    lv: 2,
    pri: 2,
    vary: 0.02,
    play(k) {
      k.taiko({ kind: 'oo', rate: 0.74, vol: 1.1 });
      k.bell({ kind: 'clank', rate: 0.56, vol: 0.6 });
      k.noise({ kind: 'lp', f: [[0, 2600], [0.3, 180]], dur: 0.34, vol: 0.9 });
      k.grains({ kind: 'stone', dur: 0.26, n: 8, at: 0.05, vol: 0.35 });
      steam(k, 0.35, 0.1, 0.2);
    },
  },
  cannon: {
    lv: 2,
    pri: 2,
    vary: 0.02,
    play(k) {
      k.taiko({ kind: 'oo', rate: 0.86, vol: 1.1 });
      k.noise({ kind: 'lp', f: [[0, 5000], [0.36, 240]], dur: 0.42, vol: 1, rev: 0.25 });
      // 飛んでいく「ひゅ〜」
      k.tone({ f: [[0, 340], [0.5, 1500]], dur: 0.55, a: 0.06, at: 0.09, vol: 0.55, rev: 0.2 });
    },
  },
  wind: {
    lv: -5,
    gap: 0.2,
    play(k) {
      k.noise({ f: [[0, 360], [0.26, 950], [0.66, 420]], q: 2.4, dur: 0.7, a: 0.26, vol: 1 });
      k.noise({ f: [[0, 1300], [0.3, 2500], [0.6, 1500]], q: 3, dur: 0.62, a: 0.28, vol: 0.4 });
    },
  },
  splash: {
    play(k) {
      k.tone({ f: [[0, 460], [0.1, 170]], dur: 0.14, vol: 0.9 });
      k.noise({ f: [[0, 700], [0.06, 2600], [0.42, 900]], q: 0.7, dur: 0.46, a: 0.03, vol: 0.9 });
      for (const [at, f] of [[0.17, 520], [0.25, 700], [0.32, 600]]) k.tone({ f: [[0, f], [0.055, f * 1.8]], dur: 0.065, at, vol: 0.45 });
    },
  },
  lava: {
    lv: -1,
    play(k) {
      k.tone({ f: [[0, 110], [0.1, 270]], dur: 0.13, vol: 1.1 });
      k.tone({ f: [[0, 150], [0.07, 340]], dur: 0.09, at: 0.11, vol: 0.8 });
      k.noise({ kind: 'hp', f: 3000, dur: 0.34, a: 0.03, at: 0.05, vol: 0.4 });
      k.grains({ kind: 'fire', dur: 0.3, n: 10, at: 0.04, vol: 0.45 });
    },
  },
  boulder: {
    lv: -2,
    gap: 0.16,
    play(k) {
      k.noise({ kind: 'lp', f: 300, am: [9, 0.9], dur: 0.5, env: 'hold', a: 0.05, r: 0.2, vol: 0.9 });
      k.taiko({ kind: 'oo_soft', rate: 0.8, vol: 0.6 });
      k.taiko({ kind: 'oo_soft', rate: 0.72, at: 0.19, vol: 0.5 });
      k.grains({ kind: 'stone', dur: 0.42, n: 12, seed: 3 + (k.turn % 2), vol: 0.6 });
    },
  },
  enemy_hit: {
    lv: -1,
    play(k) {
      k.wood({ kind: 'moku', rate: 0.86, vol: 0.7 });
      k.taiko({ kind: 'shime', vol: 0.4 });
      k.tone({ type: 'triangle', f: [[0, 1300], [0.24, 230]], dur: 0.3, a: 0.012, at: 0.015, vol: 1.5 });
    },
  },
  enemy_alert: {
    vary: 0,
    gap: 0.15,
    play(k) {
      k.pluck({ kind: 'syami', f: k.deg(3), dur: 0.05, vol: 0.8 });
      k.pluck({ kind: 'syami', f: k.deg(7), at: 0.075, dur: 0.2, bend: 1, vol: 1 });
      k.flute({ kind: 'noh', f: k.deg(7), to: k.deg(9), at: 0.075, dur: 0.17, vol: 0.55 });
    },
  },
  boss_hit: {
    lv: 1,
    pri: 2,
    play(k) {
      // お米のかたまりをひっぱたく「べちん」と、「おうっ」
      k.taiko({ kind: 'oo', vol: 0.9 });
      k.wood({ kind: 'clap', rate: 0.7, vol: 0.9 });
      k.voice({ say: [{ v: 'o', ms: 80 }, { v: 'u', ms: 150, amp: 0.8 }], pitch: [[0, 190], [0.3, 170], [1, 100]], size: MUSUBI, growl: 0.45, at: 0.03, vol: 0.9 });
    },
  },
  boss_roar: {
    lv: 3,
    pri: 3,
    gap: 0.5,
    vary: 0.02,
    dip: [0.45, 1],
    play(k) {
      k.voice({ say: [{ v: 'u', ms: 150, amp: 0.6 }, { v: 'o', ms: 240 }, { v: 'a', ms: 460 }, { v: 'o', ms: 260, amp: 0.7 }], pitch: [[0, 84], [0.25, 104], [0.5, 150], [0.7, 138], [1, 66]], size: 1.55, growl: 0.75, breath: 0.22, vib: [7, 0.03], vol: 1.3, rev: 0.4 });
      k.noise({ kind: 'lp', f: 420, am: [19, 0.7], dur: 1.05, a: 0.25, vol: 0.6 });
      k.taiko({ kind: 'oo', rate: 0.72, vol: 0.8 });
      k.bell({ kind: 'gong', rate: 0.8, dur: 0.8, at: 0.1, vol: 0.35 });
    },
  },
  boss_down: {
    lv: 3,
    pri: 3,
    gap: 0.5,
    vary: 0,
    dip: [0.3, 1.8],
    play(k) {
      // 「おぉ〜れぇ〜…」と傾いて、ずしーん
      k.voice({ say: [{ v: 'o', ms: 160 }, { v: 'a', ms: 260 }, { v: 'e', ms: 220 }, { v: 'e', ms: 260, amp: 0.7 }], pitch: [[0, 180], [0.2, 225], [0.5, 175], [1, 74]], size: MUSUBI, growl: 0.25, vib: [6.5, 0.045], vol: 1, rev: 0.3 });
      k.tone({ f: [[0, 900], [0.9, 170]], dur: 0.95, env: 'hold', a: 0.1, r: 0.05, vol: 0.35 });
      k.taiko({ kind: 'oo', rate: 0.62, at: 0.94, vol: 1.3, rev: 0.4 });
      k.noise({ kind: 'lp', f: [[0, 3200], [0.6, 160]], dur: 0.8, at: 0.94, vol: 1, rev: 0.3 });
      k.grains({ kind: 'stone', dur: 0.6, n: 22, at: 0.98, vol: 0.5 });
      k.bell({ kind: 'chappa', at: 0.94, vol: 0.5 });
      k.taiko({ kind: 'oo_soft', rate: 0.8, at: 1.32, vol: 0.7 });
    },
  },

  // ───────── 章の力 ─────────
  flip: {
    lv: -1,
    pri: 2,
    gap: 0.05,
    vary: 0.012,
    play(k) {
      // 絵馬のような木札が「カタタッ」と回って「カチン」と止まる
      k.taiko({ kind: 'ka', rate: 1.5, vol: 0.55 });
      k.wood({ kind: 'knock', rate: 1.75, at: 0.032, vol: 0.45 });
      k.wood({ kind: 'knock', rate: 2.05, at: 0.058, vol: 0.45 });
      k.wood({ kind: 'hyoshi', rate: 1.12, at: 0.092, vol: 0.9 });
      k.wood({ kind: 'moku', rate: 1.2, at: 0.092, vol: 0.55 });
    },
  },
  rope_tight: {
    lv: -3,
    gap: 0.15,
    play(k) {
      k.pluck({ kind: 'syami', f: 415, bend: 4, dur: 0.14, vol: 1 });
      k.noise({ f: 2600, q: 1.4, dur: 0.035, vol: 0.4 });
      k.creak({ f: 880, dur: 0.1, from: 50, to: 90, at: 0.02, vol: 0.25 });
    },
  },
  rope_yank: {
    gap: 0.1,
    play(k) {
      // きしむ → 風を切る → 太い弦がうなって上がる
      k.creak({ f: 560, dur: 0.11, from: 55, to: 150, vol: 0.7 });
      k.pluck({ kind: 'futo', f: 175, from: 82, dur: 0.24, at: 0.05, vol: 1 });
      k.noise({ f: [[0, 480], [0.15, 2900], [0.26, 1500]], q: 1.4, dur: 0.28, a: 0.09, at: 0.05, vol: 0.85 });
    },
  },
  rope_creak: {
    lv: -7,
    pri: 0,
    gap: 0.25,
    max: 2,
    vary: 0.05,
    play(k) {
      const i = k.turn % 3;
      k.creak({ f: [640, 560, 710][i], dur: 0.3, from: [17, 26, 21][i], to: [34, 18, 40][i], seed: i + 1, vol: 1 });
    },
  },
  ping: {
    pri: 2,
    vary: 0,
    play(k) {
      k.wood({ kind: 'hyoshi', rate: 1.2, vol: 0.3 });
      k.mallet({ kind: 'tekkin', f: k.deg(5), vol: 0.9, rev: 0.3 });
      k.mallet({ kind: 'tekkin', f: k.deg(8), at: 0.095, vol: 1, rev: 0.4 });
    },
  },
  grow: {
    vary: 0.02,
    play(k) {
      // 体が大きいほど声は低い。ふくらみながら下がって、どすん
      k.tone({ type: 'reed', f: 540, shape: (u) => Math.pow(0.22, u) * (1 + 0.1 * Math.sin(u * 22)), dur: 0.36, env: 'hold', a: 0.05, r: 0.04, lp: [[0, 900], [0.36, 2600]], vol: 0.8 });
      k.boing({ f: 118, dur: 0.36, depth: 0.2, wob: [11, 6], bright: 1.2, at: 0.33, vol: 1 });
      k.taiko({ kind: 'oo_soft', at: 0.34, vol: 0.9 });
    },
  },
  shrink: {
    lv: -1,
    vary: 0.02,
    play(k) {
      // 逆に、しぼみながら上がって、ちょこん
      k.tone({ type: 'reed', f: 150, shape: (u) => Math.pow(9.5, u) * (1 + 0.08 * Math.sin(u * 30)), dur: 0.24, a: 0.01, env: 'hold', r: 0.06, lp: [[0, 2400], [0.24, 4200]], vol: 0.8 });
      k.mallet({ f: 2093, at: 0.27, vol: 0.7 });
      k.mallet({ f: 2637, at: 0.33, vol: 0.45 });
    },
  },
  mag_n: {
    lv: -2,
    vary: 0,
    play(k) {
      k.bell({ kind: 'chiki', rate: 0.8, vol: 0.5 });
      k.tone({ type: 'pulse', f: k.deg(-2), dur: 0.07, env: 'hold', r: 0.01, vol: 0.7, lp: 3000 });
      k.tone({ type: 'pulse', f: k.deg(2), at: 0.075, dur: 0.17, vol: 0.9, lp: 4000 });
    },
  },
  mag_s: {
    lv: -2,
    vary: 0,
    play(k) {
      k.bell({ kind: 'chiki', rate: 0.62, vol: 0.5 });
      k.tone({ type: 'pulse', f: k.deg(2), dur: 0.07, env: 'hold', r: 0.01, vol: 0.7, lp: 3000 });
      k.tone({ type: 'pulse', f: k.deg(-2), at: 0.075, dur: 0.17, vol: 0.9, lp: 2200 });
    },
  },
  mag_push: {
    lv: -1,
    gap: 0.08,
    play(k) {
      k.noise({ kind: 'hp', f: 2400, dur: 0.03, vol: 0.7 });
      k.tone({ type: 'square', f: [[0, 220], [0.05, 640], [0.3, 170]], dur: 0.3, drive: 0.3, lp: [[0, 3800], [0.3, 700]], vol: 0.6 });
      k.boing({ f: 250, to: 430, dur: 0.3, depth: 0.26, wob: [38, 20], bright: 2.6, vol: 0.8 });
      k.bell({ kind: 'clank', rate: 1.6, vol: 0.25 });
    },
  },
  mag_stick: {
    gap: 0.08,
    play(k) {
      // 吸い寄せられて「ガチン」
      k.tone({ type: 'pulse', f: [[0, 260], [0.055, 880]], dur: 0.06, env: 'swell', vol: 0.7 });
      k.bell({ kind: 'clank', rate: 1.24, at: 0.055, vol: 1 });
      k.taiko({ kind: 'oo_soft', rate: 1.7, at: 0.062, vol: 0.45 });
    },
  },
  gravity: {
    vary: 0,
    gap: 0.1,
    play(k) {
      // 上がる声と下がる声がすれ違う
      const a = k.deg(-5);
      const b = k.deg(5);
      k.tone({ type: 'triangle', f: [[0, a], [0.4, b]], dur: 0.46, env: 'hold', a: 0.05, r: 0.08, vol: 0.7, rev: 0.3 });
      k.tone({ type: 'triangle', f: [[0, b], [0.4, a]], dur: 0.46, env: 'hold', a: 0.05, r: 0.08, vol: 0.8, rev: 0.3 });
      k.noise({ f: [[0, 500], [0.2, 2400], [0.42, 500]], q: 1.4, dur: 0.46, a: 0.2, vol: 0.45 });
      k.mallet({ kind: 'dorei', f: k.deg(0), at: 0.4, vol: 0.45, rev: 0.4 });
      k.mallet({ kind: 'dorei', f: k.deg(3), at: 0.4, vol: 0.35, rev: 0.4 });
    },
  },
  bomb_tick: {
    lv: -6,
    vary: 0,
    play(k) {
      k.bell({ kind: 'chiki', rate: 0.92, vol: 0.8 });
      k.tone({ type: 'pulse', f: 1480, dur: 0.06, vol: 0.9 });
      // 導火線
      k.noise({ kind: 'hp', f: 4200, dur: 0.18, at: 0.02, am: [47, 0.8], vol: 0.5 });
    },
  },
  boom: {
    lv: 4,
    pri: 3,
    gap: 0.08,
    max: 2,
    vary: 0.03,
    dip: [0.45, 0.7],
    play(k) {
      // 花火のように「どーん…ぱらぱら」
      k.taiko({ kind: 'oo', rate: 0.6, vol: 1.1, rev: 0.4 });
      k.taiko({ kind: 'oo_soft', rate: 0.8, at: 0.05, vol: 0.8 });
      k.noise({ kind: 'lp', f: [[0, 6500], [0.12, 1500], [0.9, 130]], dur: 1, vol: 1.3, rev: 0.4 });
      k.grains({ kind: 'fire', dur: 0.95, n: 60, seed: 1 + (k.turn % 2), at: 0.2, vol: 0.6 });
    },
  },
  portal_shot: {
    lv: -1,
    vary: 0,
    play(k) {
      k.tone({ f: [[0, 240], [0.075, 1600]], dur: 0.1, vol: 1, rev: 0.4 });
      k.noise({ f: [[0, 900], [0.1, 4600]], q: 1.4, dur: 0.12, vol: 0.6 });
      k.mallet({ kind: 'dorei', f: k.deg(5), at: 0.06, vol: 0.6, rev: 0.7 });
    },
  },
  portal_open: {
    lv: -1,
    vary: 0,
    play(k) {
      // うずを巻いて広がる
      k.tone({ type: 'triangle', f: k.deg(0), shape: (u) => 1 + 0.16 * (1 - u) * Math.sin(u * u * 60), dur: 0.5, a: 0.12, vol: 0.7, rev: 0.6 });
      k.noise({ f: [[0, 380], [0.4, 2800]], q: 2, dur: 0.44, a: 0.2, vol: 0.4, rev: 0.4 });
      run(k, [0, 2, 4, 6], 0.07, (f, at) => k.mallet({ kind: 'dorei', f, at, vol: 0.7, rev: 0.8 }), 0.06);
    },
  },
  portal_go: {
    gap: 0.08,
    vary: 0.02,
    play(k) {
      // 吸いこまれて「しゅ」、出口で「ぽんっ」
      k.noise({ f: [[0, 600], [0.12, 4200]], q: 1.6, dur: 0.135, env: 'swell', vol: 0.9 });
      k.tone({ f: [[0, 420], [0.12, 1500]], dur: 0.13, env: 'swell', vol: 0.6 });
      k.tone({ f: [[0, 1500], [0.06, 560]], dur: 0.09, at: 0.13, vol: 0.9, rev: 0.7 });
      k.taiko({ kind: 'pon', rate: 1.6, at: 0.13, vol: 0.8, rev: 0.6 });
    },
  },
  robo_step: {
    lv: -2,
    gap: 0.1,
    vary: 0.02,
    play(k) {
      const r = k.turn & 1 ? 0.92 : 1;
      k.taiko({ kind: 'oo_soft', rate: 0.96 * r, vol: 1 });
      k.bell({ kind: 'clank', rate: 0.62 * r, vol: 0.55, dur: 0.12 });
      steam(k, 0.45, 0.075, 0.08);
    },
  },
  robo_punch: {
    lv: 1,
    pri: 2,
    play(k) {
      k.tone({ type: 'sawtooth', f: [[0, 90], [0.1, 300]], dur: 0.115, env: 'swell', lp: 1800, vol: 0.8 });
      k.noise({ f: [[0, 500], [0.1, 2200]], q: 1.3, dur: 0.115, env: 'swell', vol: 0.6 });
      k.taiko({ kind: 'oo', rate: 1.05, at: 0.11, vol: 1 });
      k.bell({ kind: 'clank', rate: 0.82, at: 0.11, vol: 0.9 });
      k.noise({ kind: 'lp', f: 3000, dur: 0.12, at: 0.11, vol: 0.7 });
    },
  },
  robo_guard: {
    pri: 2,
    play(k) {
      k.bell({ kind: 'clank', rate: 1.38, vol: 0.8 });
      k.bell({ kind: 'clank', rate: 1.03, at: 0.014, vol: 0.7 });
      k.bell({ kind: 'chan', rate: 0.72, vol: 0.7 });
      k.taiko({ kind: 'oo_soft', rate: 1.8, vol: 0.5 });
    },
  },
  mikoshi: {
    vary: 0.015,
    play(k) {
      // 「シャン・ドン」と「シャン・カカッ」が交互に来る
      k.bell({ kind: 'suzu', rate: k.turn & 1 ? 1.1 : 1, vol: 0.85 });
      if (k.turn & 1) {
        k.taiko({ kind: 'ka', vol: 0.7 });
        k.taiko({ kind: 'ka', rate: 1.05, at: 0.09, vol: 0.6 });
      } else k.taiko({ kind: 'oo', rate: 1.08, vol: 0.9 });
      k.taiko({ kind: 'shime', vol: 0.6 });
    },
  },
  swap: {
    pri: 2,
    vary: 0,
    play(k) {
      // 上がる琴と下がる鉄琴が入れ替わる
      run(k, [0, 1, 2, 3, 4, 5], 0.034, (f, at) => k.pluck({ kind: 'koto', f, at, vol: 0.6 }));
      run(k, [7, 6, 5, 4, 3, 2], 0.034, (f, at) => k.mallet({ kind: 'tekkin', f, at, vol: 0.5, rev: 0.2 }));
      k.taiko({ kind: 'pon', rate: 1.2, at: 0.21, vol: 0.8 });
      k.bell({ kind: 'suzu', at: 0.21, vol: 0.45 });
    },
  },

  // ───────── 声 ─────────
  // ミチは高く、せっかち。ヅレは低く、いつも少し遅れて始まり、のんびり伸ばす
  voice_yay0: {
    pri: 2,
    vary: 0.025,
    play(k) {
      k.voice({ say: [{ v: 'i', ms: 35, amp: 0.7 }, { v: 'a', ms: 95 }, { v: 'a', ms: 26, amp: 0.05, air: 0.4 }, { v: 'o', ms: 50 }, { v: 'i', ms: 130 }], pitch: [[0, 430], [0.3, 640], [0.45, 580], [0.65, 820], [1, 900]], size: MICHI, vol: 1 });
    },
  },
  voice_yay1: {
    pri: 2,
    vary: 0.025,
    play(k) {
      k.voice({ say: [{ v: 'o', ms: 200 }, { v: 'o', ms: 40, amp: 0.1, air: 0.4 }, { v: 'i', ms: 60, amp: 0.8 }, { v: 'e', ms: 250 }], pitch: [[0, 205], [0.28, 270], [0.45, 235], [0.7, 390], [1, 300]], size: ZURE, vib: [6, 0.02], breath: 0.08, at: 0.07, vol: 1 });
    },
  },
  voice_sorry0: {
    pri: 2,
    vary: 0.025,
    play(k) {
      // 早口で「ごめごめん」
      k.voice({ say: [{ v: 'o', ms: 60 }, { v: 'e', ms: 60 }, { v: 'o', ms: 24, amp: 0.15 }, { v: 'o', ms: 55 }, { v: 'e', ms: 100 }, { v: 'n', ms: 110, amp: 0.8 }], pitch: [[0, 500], [0.25, 590], [0.45, 500], [0.7, 540], [1, 350]], size: MICHI, vol: 1 });
    },
  },
  voice_sorry1: {
    pri: 2,
    vary: 0.025,
    play(k) {
      // しょんぼり「すまん〜」
      k.voice({ say: [{ v: 'u', ms: 70, amp: 0.2, hiss: 1 }, { v: 'u', ms: 60 }, { v: 'n', ms: 40 }, { v: 'a', ms: 190 }, { v: 'n', ms: 220, amp: 0.8 }], pitch: [[0, 260], [0.3, 285], [0.6, 235], [1, 150]], size: ZURE, vib: [5, 0.03], breath: 0.1, at: 0.07, vol: 1 });
    },
  },
  voice_hey0: {
    pri: 2,
    vary: 0.025,
    play(k) {
      // 「おいおいおい!」
      const oi = [{ v: 'o', ms: 55 }, { v: 'i', ms: 48 }, { v: 'i', ms: 14, amp: 0.1 }];
      k.voice({ say: [...oi, ...oi, { v: 'o', ms: 60 }, { v: 'i', ms: 110 }], pitch: [[0, 420], [0.2, 560], [0.32, 460], [0.5, 640], [0.65, 520], [1, 820]], size: MICHI, vol: 1 });
    },
  },
  voice_hey1: {
    pri: 2,
    vary: 0.025,
    play(k) {
      // 「おぉ〜い」
      k.voice({ say: [{ v: 'o', ms: 300 }, { v: 'i', ms: 210 }], pitch: [[0, 210], [0.35, 226], [0.65, 300], [1, 262]], size: ZURE, breath: 0.08, vib: [5.5, 0.015], at: 0.07, vol: 1 });
    },
  },
  voice_wow0: {
    pri: 2,
    vary: 0.025,
    play(k) {
      // 「うわっ!」
      k.voice({ say: [{ v: 'u', ms: 45 }, { v: 'a', ms: 170 }, { v: 'a', ms: 40, amp: 0.2, air: 0.6 }], pitch: [[0, 420], [0.45, 980], [1, 760]], size: MICHI, breath: 0.08, vol: 1 });
    },
  },
  voice_wow1: {
    pri: 2,
    vary: 0.025,
    play(k) {
      // 「…お、おぉ〜?」
      k.voice({ say: [{ v: 'o', ms: 60 }, { v: 'o', ms: 60, amp: 0.05 }, { v: 'o', ms: 330 }], pitch: [[0, 230], [0.27, 205], [0.5, 215], [1, 430]], size: ZURE, breath: 0.1, at: 0.09, vol: 1 });
    },
  },
  voice_musubi: {
    lv: -4,
    pri: 1,
    gap: 0.062,
    vary: 0.02,
    max: 2,
    chain: 0.3,
    play(k) {
      const [v, hz] = MUSUBI_SAY[k.n % MUSUBI_SAY.length];
      k.voice({ say: [{ v, ms: 74 }, { v: 'n', ms: 18, amp: 0.4 }], pitch: [[0, hz * 1.06], [1, hz * 0.94]], size: MUSUBI, growl: 0.4, breath: 0.06, vol: 1 });
    },
  },

  // ───────── 合図 ─────────
  count: {
    lv: 1,
    pri: 3,
    vary: 0,
    dip: [0.6, 0.35],
    play(k) {
      // 呼ぶ側は 3・2・1 と rate を 0.08 ずつ上げてくる。それを音階の1段ずつに読みかえる(ソ・ラ・ド)
      const d = 3 + Math.max(0, Math.min(4, Math.round((k.rate - 1) / 0.08)));
      k.rate = 1;
      k.taiko({ kind: 'shime', vol: 0.45 });
      k.mallet({ f: k.deg(d), vol: 0.9 });
      k.tone({ type: 'triangle', f: k.deg(d), dur: 0.26, vol: 1.3 });
    },
  },
  count_go: {
    lv: 2,
    pri: 3,
    vary: 0,
    dip: [0.6, 0.4],
    play(k) {
      // ソ・ラ・ド…のあとの、明るいミ。2人の声で「ハイ!」
      k.taiko({ kind: 'oo', rate: 1.05, vol: 0.9 });
      k.wood({ kind: 'clap', vol: 0.9 });
      for (const d of [5, 7]) k.mallet({ kind: 'tekkin', f: k.deg(d), vol: 0.7, rev: 0.2 });
      const hai = [{ v: 'a', ms: 26, amp: 0, air: 1 }, { v: 'a', ms: 90 }, { v: 'i', ms: 90 }];
      k.voice({ say: hai, pitch: [[0, 480], [0.4, 640], [1, 540]], size: MICHI, vol: 0.6 });
      k.voice({ say: hai, pitch: [[0, 240], [0.4, 320], [1, 270]], size: ZURE, vol: 0.6 });
    },
  },

  // ───────── 画面 ─────────
  ui_move: {
    lv: -6,
    pri: 1,
    gap: 0.04,
    vary: 0,
    play(k) {
      k.mallet({ f: k.deg(k.turn & 1 ? 6 : 5), vol: 0.9 });
      k.wood({ kind: 'moku', rate: 1.8, vol: 0.3 });
    },
  },
  ui_ok: {
    lv: -1,
    pri: 2,
    vary: 0,
    play(k) {
      k.wood({ kind: 'hyoshi', vol: 0.45 });
      k.mallet({ f: k.deg(5), vol: 0.8 });
      k.mallet({ f: k.deg(8), at: 0.065, vol: 0.95 });
      k.taiko({ kind: 'pon', rate: 1.2, at: 0.065, vol: 0.5 });
    },
  },
  ui_back: {
    lv: -3,
    pri: 2,
    vary: 0,
    play(k) {
      k.mallet({ f: k.deg(5), vol: 0.8 });
      k.mallet({ f: k.deg(2), at: 0.065, vol: 0.85 });
    },
  },
  ui_join: {
    lv: 1,
    pri: 3,
    gap: 0.4,
    vary: 0,
    dip: [0.5, 0.9],
    play(k) {
      // 主題「ミ ソ ラ レ」。相方が来た
      run(k, [2, 3, 4], 0.105, (f, at) => {
        k.mallet({ kind: 'tekkin', f, at, vol: 0.9, rev: 0.3 });
        k.pluck({ kind: 'koto', f: f / 2, at, vol: 0.5, rev: 0.2 });
      });
      k.mallet({ kind: 'tekkin', f: k.deg(6), at: 0.315, vol: 1, rev: 0.4 });
      run(k, [-4, -2, 1, 3], 0.022, (f, at) => k.pluck({ kind: 'koto', f, at, vol: 0.6, rev: 0.3 }), 0.31);
      k.bell({ kind: 'suzu', at: 0.315, vol: 0.55 });
      k.taiko({ kind: 'pon', at: 0.315, vol: 0.7 });
    },
  },
  ui_leave: {
    lv: -1,
    pri: 3,
    gap: 0.4,
    vary: 0,
    dip: [0.5, 0.9],
    play(k) {
      // 主題を逆さに。「レ ラ ソ ミ」と下りて、息が抜ける
      const line = [
        [6, 0, 0.17],
        [4, 0.18, 0.15],
        [3, 0.34, 0.15],
        [2, 0.5, 0.42],
      ];
      for (const [d, at, dur] of line) k.flute({ kind: 'shaku', f: k.deg(d) / 2, at, dur, vol: 0.95, rev: 0.45, to: d === 2 ? k.deg(1) / 2 : undefined });
      k.pluck({ kind: 'koto', f: k.deg(-6), at: 0.5, vol: 0.5, rev: 0.3 });
    },
  },
  ui_error: {
    lv: -2,
    pri: 2,
    gap: 0.12,
    vary: 0,
    play(k) {
      // 「ブブッ」
      for (const at of [0, 0.095]) {
        k.tone({ type: 'reed', f: 155, dur: 0.075, env: 'hold', a: 0.004, r: 0.015, lp: 1500, at, vol: 0.9 });
        k.tone({ type: 'reed', f: 164, dur: 0.075, env: 'hold', a: 0.004, r: 0.015, lp: 1500, at, vol: 0.5 });
      }
    },
  },
  medal: {
    pri: 3,
    vary: 0,
    play(k) {
      // 「チャリーン」
      k.bell({ kind: 'chan', rate: 1.05, vol: 0.6 });
      k.mallet({ kind: 'tekkin', f: k.deg(7), vol: 0.8, rev: 0.35 });
      k.mallet({ kind: 'tekkin', f: k.deg(10), at: 0.07, vol: 0.9, rev: 0.4 });
      k.grains({ kind: 'spark', dur: 0.4, n: 10, at: 0.07, vol: 0.45 });
    },
  },
  award: {
    lv: 1,
    pri: 3,
    vary: 0,
    dip: [0.55, 0.8],
    play(k) {
      // 「じゃ・じゃん!」と太棹。客席から「よっ!」
      for (const [at, v] of [[0, 0.75], [0.13, 1.1]]) {
        for (const d of [-10, -7, -5]) k.pluck({ kind: 'futo', f: k.deg(d), at: at + (d + 10) * 0.003, vol: 0.6 * v });
        k.pluck({ kind: 'syami', f: k.deg(-3), at: at + 0.018, vol: 0.6 * v });
        k.taiko({ kind: 'oo', at, vol: 0.8 * v });
        k.taiko({ kind: 'shime', at, vol: 0.6 * v });
      }
      k.bell({ kind: 'chappa', at: 0.13, vol: 0.4 });
      k.voice({ say: [{ v: 'i', ms: 30, amp: 0.6 }, { v: 'o', ms: 130 }], pitch: [[0, 260], [0.35, 420], [1, 340]], size: ZURE, at: 0.42, vol: 0.55, rev: 0.2 });
    },
  },
  fanfare: {
    lv: 2,
    pri: 3,
    gap: 0.5,
    vary: 0,
    dip: [0.25, 2],
    play(k) {
      // タタタ・ターン・タ・タ・ターーン。金管3本。[時刻, 長さ, 3つの音(ドからの半音)]
      const hits: [number, number, number[]][] = [
        [0, 0.085, [4, 0, -5]],
        [0.11, 0.085, [4, 0, -5]],
        [0.22, 0.085, [4, 0, -5]],
        [0.33, 0.26, [7, 4, 0]],
        [0.66, 0.12, [9, 5, 0]],
        [0.83, 0.12, [11, 7, 2]],
        [1, 0.95, [12, 7, 4]],
      ];
      for (const [at, dur, ns] of hits) ns.forEach((n, i) => k.horn({ kind: 'brass', f: k.hz(72 + k.key + n), at, dur, vol: 0.62 - i * 0.12, rev: 0.25, bright: 1.15 }));
      k.flute({ f: k.deg(10), grace: k.deg(8), at: 1, dur: 0.85, vol: 0.5, rev: 0.35, trill: k.deg(11) });
      k.taiko({ kind: 'oo', vol: 0.9 });
      k.taiko({ kind: 'oo', at: 0.33, vol: 0.9 });
      for (let i = 0; i < 6; i++) k.taiko({ kind: 'shime', at: 0.66 + i * 0.057, vol: 0.45 + i * 0.08 });
      k.taiko({ kind: 'oo', at: 1, vol: 1.2 });
      k.taiko({ kind: 'oo', at: 1.24, vol: 0.7 });
      k.taiko({ kind: 'oo', at: 1.36, vol: 0.8 });
      k.bell({ kind: 'chappa', at: 1, vol: 0.55 });
      k.bell({ kind: 'suzu', at: 1, vol: 0.5 });
    },
  },
  drum_don: { pri: 2, vary: 0.01, play: (k) => k.taiko({ kind: 'oo', vol: 1 }) },
  drum_ka: { lv: -4, pri: 2, vary: 0.01, play: (k) => k.taiko({ kind: 'ka', vol: 1 }) },
  drum_roll: {
    pri: 3,
    gap: 0.3,
    vary: 0,
    dip: [0.4, 1.5],
    play(k) {
      // だんだん速く、強く。最後の一打は、呼ぶ側が drum_don や award で決める
      let at = 0;
      for (let i = 0; at < 1.5; i++) {
        const u = at / 1.5;
        k.taiko({ kind: u < 0.7 ? 'oo_soft' : 'oo', rate: i & 1 ? 1.06 : 1, at, vol: 0.4 + u * 0.55 });
        at += 0.12 - 0.066 * u;
      }
    },
  },
  whistle: {
    pri: 3,
    vary: 0,
    play(k) {
      // 玉入りの笛「ピッ、ピーッ」。玉が転がって音が細かく震える
      const pea = (at: number, dur: number): void => {
        k.tone({ f: 2280, shape: (u) => 1 + 0.035 * Math.sin(u * dur * 230), dur, env: 'hold', a: 0.008, r: 0.03, at, vol: 0.8, rev: 0.1 });
        k.tone({ f: 2660, shape: (u) => 1 + 0.03 * Math.sin(u * dur * 230 + 1), dur, env: 'hold', a: 0.012, r: 0.03, at, vol: 0.45, rev: 0.1 });
        k.noise({ f: 3000, q: 1.5, dur, env: 'hold', a: 0.004, r: 0.03, at, vol: 0.2 });
      };
      pea(0, 0.09);
      pea(0.14, 0.42);
    },
  },
  bell: {
    lv: -1,
    play(k) {
      k.bell({ kind: 'suzu', vol: 1 });
      k.bell({ kind: 'suzu', rate: 1.07, at: 0.13, vol: 0.6 });
    },
  },
};
