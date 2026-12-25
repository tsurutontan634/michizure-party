// 音の部品箱(SynthKit)。効果音も曲も、ここの楽器だけで鳴らす。
//
// 使い方(registerSfx の中で):
//   registerSfx('mochi_pon', (k) => {
//     k.taiko({ kind: 'pon', vol: 1 });                             // すぐ鳴る
//     k.pluck({ kind: 'koto', f: k.deg(4), at: 0.05, vol: 0.6 });   // 0.05秒後。いまの曲の調に合う音
//     k.tone({ f: [[0, 400], [0.12, 900]], dur: 0.12, vol: 0.5 });  // 400→900Hz に上がる
//   });
// 約束: vol は 1 で「ふつうの大きさ」。どの楽器のどの高さも、だいたい同じ大きさに聞こえるようにそろえてある。
//       at は秒。rev は残響の量(0〜1)。
import {
  UNIT,
  addBurst,
  biquad,
  db,
  drumWave,
  fadeTail,
  filt,
  fit,
  gainAt,
  kWeight,
  modalWave,
  noiseLoop,
  seeded,
  stringWave,
  voiceWave,
} from './dsp.ts';
import type { DrumSpec, Mode1, Phone, Rng, StringSpec, VoiceSpec } from './dsp.ts';

export interface SfxOpts {
  vol?: number;
  pan?: number;
  rate?: number;
}

/** 高さなどの動き。数1つなら一定、[秒, 値] の並びなら、なめらかに結ぶ */
export type Ride = number | readonly (readonly [number, number])[];

interface Common {
  /** 何秒後に鳴らすか */
  at?: number;
  /** 1 = ふつう */
  vol?: number;
  /** 残響の量 0〜1 */
  rev?: number;
}
export type WaveKind = 'sine' | 'triangle' | 'square' | 'sawtooth' | 'pulse' | 'reed';
export interface ToneOpts extends Common {
  f: Ride;
  dur: number;
  type?: WaveKind;
  /** 立ち上がり(秒) */
  a?: number;
  /** hit=打って減る(標準) / hold=伸ばす / swell=ふくらむ */
  env?: 'hit' | 'hold' | 'swell';
  /** hold の消え際(秒) */
  r?: number;
  /** 高さの動きを関数で書く。0〜1の進み → 倍率 */
  shape?: (u: number) => number;
  lp?: Ride;
  hp?: Ride;
  bp?: Ride;
  q?: number;
  /** 歪み 0〜1 */
  drive?: number;
}
export interface NoiseOpts extends Common {
  dur: number;
  /** 帯域の中心や端(Hz) */
  f: Ride;
  kind?: 'bp' | 'lp' | 'hp';
  q?: number;
  a?: number;
  env?: 'hit' | 'hold' | 'swell';
  r?: number;
  /** ざらつき [回/秒, 深さ0〜1] */
  am?: readonly [number, number];
}
export type PluckKind = 'syami' | 'futo' | 'koto' | 'bass';
export interface PluckOpts extends Common {
  kind?: PluckKind;
  f: number;
  /** 指定すると、この長さで弦を押さえて止める */
  dur?: number;
  /** はじいた瞬間の音程のずれ(半音)。すぐ戻る */
  bend?: number;
  /** この高さからすべって入る(Hz) */
  from?: number;
  /** この高さへすべって抜ける(Hz) */
  to?: number;
}
export type TaikoKind = 'oo' | 'oo_soft' | 'shime' | 'shime_soft' | 'pon' | 'ta' | 'ka';
export interface HitOpts extends Common {
  /** 高さの倍率 */
  rate?: number;
}
export type WoodKind = 'hyoshi' | 'moku' | 'knock' | 'clap';
export type BellKind = 'suzu' | 'rin' | 'furin' | 'kane' | 'chan' | 'chiki' | 'chappa' | 'gong' | 'clank';
export interface FluteOpts extends Common {
  f: number;
  dur: number;
  kind?: 'fue' | 'shaku' | 'noh';
  /** 息の量 0〜1 */
  breath?: number;
  /** ゆれの深さ(1=標準) */
  vib?: number;
  /** 頭につける短い飾りの音(Hz) */
  grace?: number;
  /** 直前の音からつなげる(Hz) */
  from?: number;
  /** 終わりにこの高さへ動く(Hz) */
  to?: number;
  /** 頭のしゃくり上げ(半音)。標準0.5 */
  scoop?: number;
  /** 速く指を打つ飾り */
  trill?: number;
}
export interface HornOpts extends Common {
  f: number;
  dur: number;
  kind?: 'tuba' | 'brass' | 'sho' | 'lead' | 'pulse';
  from?: number;
  /** 明るさの倍率 */
  bright?: number;
}
export interface VoiceOpts extends Common {
  /** 'ao' のように母音を並べるか、細かく指定する */
  say: string | readonly Phone[];
  /** 文字で書いたときの長さ(秒) */
  dur?: number;
  /** 声の高さ。[0〜1の位置, Hz] */
  pitch: number | readonly (readonly [number, number])[];
  size?: number;
  growl?: number;
  vib?: readonly [number, number];
  breath?: number;
}
export interface GrainOpts extends Common {
  /** 粒の種類: 木くず / 小石 / きらきら / 花火の残り */
  kind: 'wood' | 'stone' | 'spark' | 'fire';
  dur: number;
  n: number;
  seed?: number;
}

export const midiHz = (m: number): number => 440 * Math.pow(2, (m - 69) / 12);

// ───────── 楽器の設計値 ─────────

export const STRINGS: Record<PluckKind, { spec: StringSpec; dur: number }> = {
  // 三味線: 立ち上がりが硬く、皮が鳴り、すぐ減る。さわりで少し濁る
  syami: {
    dur: 1.0,
    spec: {
      t60: 1.15,
      soft: 0.26,
      pick: 0.08,
      cut: 8000,
      scrape: 0.9,
      buzz: 0.22,
      body: [
        [430, 2.4, 0.9],
        [980, 2.6, 0.6],
        [2700, 1.4, 0.6],
      ],
      thump: [
        [190, 0.34, 0.07],
        [415, 0.22, 0.05],
      ],
      click: 0.8,
    },
  },
  // 太棹: 低くて太い。バチの音が強い(津軽ふう)
  futo: {
    dur: 1.1,
    spec: {
      t60: 1.25,
      soft: 0.3,
      pick: 0.1,
      cut: 6500,
      scrape: 1.2,
      buzz: 0.34,
      body: [
        [260, 1.9, 0.8],
        [640, 2.2, 0.8],
        [2100, 1.4, 0.6],
      ],
      thump: [
        [145, 0.55, 0.09],
        [320, 0.32, 0.06],
      ],
      click: 1.1,
    },
  },
  // 琴: やわらかい立ち上がりと長い余韻
  koto: {
    dur: 2.1,
    spec: {
      t60: 3,
      soft: 0.17,
      pick: 0.1,
      cut: 5600,
      scrape: 0.3,
      buzz: 0,
      body: [
        [240, 1.1, 0.35],
        [560, 1.3, 0.3],
        [3000, 1, 0.35],
      ],
      thump: [[130, 0.1, 0.05]],
      click: 0.3,
    },
  },
  // 十七絃: 低音担当。基音だけだと小さいスピーカーで消えるので、倍音を残す
  bass: {
    dur: 1.7,
    spec: {
      t60: 2.2,
      soft: 0.4,
      pick: 0.17,
      cut: 2100,
      scrape: 0.15,
      buzz: 0.05,
      body: [
        [150, 1.1, 0.3],
        [330, 1.3, 0.45],
      ],
      thump: [[85, 0.15, 0.07]],
      click: 0.05,
    },
  },
};

const HIDE: readonly Mode1[] = [
  [1, 1, 0.7],
  [1.594, 0.72, 0.4],
  [2.136, 0.55, 0.3],
  [2.296, 0.42, 0.26],
  [2.653, 0.36, 0.2],
  [2.918, 0.3, 0.17],
  [3.5, 0.26, 0.13],
  [4.23, 0.2, 0.1],
];
const scaleModes = (k: number): Mode1[] => HIDE.map(([r, a, d]) => [r, a, d * k]);
/** 大太鼓の皮の「パン」。低音の出ない小さいスピーカーでは、これが太鼓の音になる */
const slap = (a: number): Mode1[] => [
  [4.6, a, 0.1],
  [5.9, a * 0.9, 0.085],
  [7.7, a * 0.75, 0.07],
  [10.3, a * 0.55, 0.05],
  [14.2, a * 0.35, 0.035],
];

export const DRUMS: Record<Exclude<TaikoKind, 'ka'>, DrumSpec> = {
  oo: {
    f: 78,
    dur: 0.95,
    bend: 0.8,
    bendT: 0.03,
    modes: [...scaleModes(1), ...slap(0.7)],
    hit: 2.9,
    hitDur: 0.034,
    hitHi: 2600,
    sat: 2.2,
  },
  oo_soft: {
    f: 75,
    dur: 0.95,
    bend: 0.4,
    bendT: 0.03,
    modes: [...scaleModes(1), ...slap(0.35)],
    hit: 0.7,
    hitDur: 0.024,
    hitHi: 1200,
    sat: 0.9,
  },
  shime: {
    f: 395,
    dur: 0.26,
    bend: 0.22,
    bendT: 0.012,
    modes: scaleModes(0.24),
    hit: 2.4,
    hitDur: 0.02,
    hitHi: 11000,
    sat: 1.2,
  },
  shime_soft: {
    f: 385,
    dur: 0.2,
    bend: 0.12,
    bendT: 0.012,
    modes: scaleModes(0.17),
    hit: 1.2,
    hitDur: 0.014,
    hitHi: 7000,
    sat: 0.8,
  },
  // 小鼓「ぽん」: 打ったあとに音程がふわっと上がる
  pon: {
    f: 312,
    dur: 0.42,
    bend: -0.2,
    bendT: 0.045,
    modes: [
      [1, 1, 0.42],
      [1.52, 0.3, 0.2],
      [2.1, 0.12, 0.12],
    ],
    hit: 0.35,
    hitDur: 0.01,
    hitHi: 2600,
    sat: 0.7,
  },
  // 小鼓「タ」: 乾いた高い音
  ta: {
    f: 690,
    dur: 0.13,
    bend: 0.1,
    bendT: 0.01,
    modes: [
      [1, 1, 0.08],
      [1.6, 0.5, 0.06],
      [2.4, 0.4, 0.05],
    ],
    hit: 1.1,
    hitDur: 0.01,
    hitHi: 7000,
    sat: 0.8,
  },
};

type Maker = (sr: number) => Float32Array;
/** 短い打音のとがりを軽くつぶす。同じピークでも、しっかり大きく聞こえるようになる */
const dense = (x: Float32Array, drive: number): Float32Array => {
  let p = 1e-6;
  for (let i = 0; i < x.length; i++) p = Math.max(p, Math.abs(x[i]));
  const k = p / Math.tanh(drive);
  for (let i = 0; i < x.length; i++) x[i] = k * Math.tanh((x[i] / p) * drive);
  return x;
};
const WOODS: Record<'ka' | WoodKind, Maker> = {
  // 太鼓のふち「カッ」
  ka: (sr) => {
    const x = modalWave(sr, 0.2, [
      [610, 0.8, 0.1],
      [1290, 1, 0.12],
      [2240, 0.6, 0.08],
      [3650, 0.35, 0.05],
    ]);
    return fadeTail(dense(addBurst(x, sr, { dur: 0.01, amp: 1, lo: 900, hi: 7000, seed: 11 }), 2), sr, 0.05);
  },
  // 拍子木「チョン」: 硬くて響く
  hyoshi: (sr) => {
    const x = modalWave(sr, 0.34, [
      [1180, 1, 0.2],
      [2530, 0.8, 0.15],
      [3120, 0.35, 0.1],
      [4480, 0.35, 0.07],
      [6300, 0.2, 0.05],
    ]);
    return fadeTail(dense(addBurst(x, sr, { dur: 0.006, amp: 1.2, lo: 1500, seed: 12 }), 1.6), sr, 0.1);
  },
  // 木魚「ポク」: うつろな丸い音
  moku: (sr) => {
    const x = drumWave(sr, {
      f: 415,
      dur: 0.2,
      bend: 0.14,
      bendT: 0.012,
      modes: [
        [1, 1, 0.13],
        [1.47, 0.34, 0.08],
        [2.72, 0.22, 0.045],
      ],
      hit: 0.3,
      hitDur: 0.008,
      hitHi: 2600,
      sat: 0.6,
    });
    return dense(x, 1.4);
  },
  // 板を叩く「コツ」
  knock: (sr) => {
    const x = modalWave(sr, 0.17, [
      [330, 0.7, 0.1],
      [760, 1, 0.08],
      [1720, 0.45, 0.05],
    ]);
    return fadeTail(dense(addBurst(x, sr, { dur: 0.008, amp: 0.7, lo: 400, hi: 4200, seed: 13 }), 2), sr, 0.04);
  },
  // 手拍子: 何人かの手が少しずつずれて当たる
  clap: (sr) => {
    const x = new Float32Array(Math.ceil(0.24 * sr));
    const at = [0, 0.009, 0.017, 0.026];
    at.forEach((t, i) => addBurst(x, sr, { at: t, dur: i === 3 ? 0.12 : 0.012, amp: i === 3 ? 0.75 : 1, seed: 20 + i }));
    filt(x, biquad('hp', 700, 0.8, sr));
    filt(x, biquad('peak', 1350, 1.6, sr, 9));
    filt(x, biquad('lp', 5200, 0.7, sr));
    return fadeTail(dense(x, 1.6), sr, 0.06);
  },
};

const BELLS: Record<BellKind, Maker> = {
  // 神楽鈴「シャン」: 小さな鈴がたくさん、ばらばらに鳴る
  suzu: (sr) => {
    const rnd = seeded(77);
    const x = new Float32Array(Math.ceil(0.62 * sr));
    for (let i = 0; i < 46; i++) {
      const u = rnd();
      const at = i < 14 ? rnd() * 0.022 : 0.03 + u * u * 0.3;
      const f = 3100 + rnd() * 4300;
      const a = (i < 14 ? 1 : 0.55 * (1 - u)) * (0.4 + rnd() * 0.6);
      modalWave(
        sr,
        0,
        [
          [f, a, 0.09 + rnd() * 0.16],
          [f * 1.52, a * 0.35, 0.06],
        ],
        x,
        at,
      );
    }
    return fadeTail(x, sr, 0.2);
  },
  // おりん「チーン」
  rin: (sr) =>
    fadeTail(
      addBurst(
        modalWave(sr, 2.6, [
          [1046, 1, 3],
          [1048.2, 0.6, 3],
          [2868, 0.45, 1.6],
          [2873, 0.25, 1.6],
          [5380, 0.2, 0.7],
          [8400, 0.08, 0.25],
        ]),
        sr,
        { dur: 0.004, amp: 0.4, lo: 2000, seed: 31 },
      ),
      sr,
      0.8,
    ),
  // 風鈴
  furin: (sr) =>
    fadeTail(
      modalWave(sr, 1.3, [
        [2637, 1, 1.4],
        [2643, 0.5, 1.3],
        [6180, 0.35, 0.5],
        [9900, 0.12, 0.2],
      ]),
      sr,
      0.5,
    ),
  // お寺の鐘「ゴーン」
  kane: (sr) =>
    fadeTail(
      addBurst(
        modalWave(sr, 3.6, [
          [131, 0.8, 5],
          [131.9, 0.5, 5],
          [262, 1, 3.6],
          [263.4, 0.5, 3.4],
          [317, 0.55, 2.6],
          [398, 0.5, 2],
          [536, 0.45, 1.5],
          [702, 0.3, 1],
          [905, 0.22, 0.7],
          [1180, 0.16, 0.45],
        ]),
        sr,
        { dur: 0.03, amp: 0.5, hi: 1200, seed: 32 },
      ),
      sr,
      1,
    ),
  // 当り鉦「チャン」(開いた音)と「チキ」(止めた音)
  chan: (sr) =>
    fadeTail(
      addBurst(
        modalWave(sr, 0.5, [
          [1510, 0.7, 0.4],
          [2360, 1, 0.42],
          [3480, 0.7, 0.3],
          [4710, 0.5, 0.22],
          [6300, 0.32, 0.15],
          [8100, 0.18, 0.1],
        ]),
        sr,
        { dur: 0.006, amp: 0.8, lo: 2500, seed: 33 },
      ),
      sr,
      0.2,
    ),
  chiki: (sr) =>
    fadeTail(
      dense(
        addBurst(
          modalWave(sr, 0.13, [
            [1620, 0.6, 0.07],
            [2480, 1, 0.075],
            [3620, 0.8, 0.06],
            [5050, 0.6, 0.045],
          ]),
          sr,
          { dur: 0.005, amp: 0.9, lo: 2500, seed: 34 },
        ),
        1.8,
      ),
      sr,
      0.04,
    ),
  // 手平鉦「シャーン」
  chappa: (sr) => {
    const rnd = seeded(51);
    const modes: Mode1[] = [];
    for (let i = 0; i < 40; i++) {
      const f = 1900 * Math.pow(4.6, rnd());
      modes.push([f, (0.3 + rnd()) * Math.pow(2600 / f, 0.35), 0.35 + rnd() * 0.65]);
    }
    const x = modalWave(sr, 1, modes);
    addBurst(x, sr, { dur: 0.35, amp: 2.4, lo: 3500, hi: 9500, seed: 52 });
    return fadeTail(x, sr, 0.4);
  },
  // 銅鑼「グワーン」: 遅れて明るくなる
  gong: (sr) => {
    const rnd = seeded(61);
    const x = modalWave(sr, 2.6, [
      [92, 1, 3.4],
      [139, 0.8, 3],
      [197, 0.7, 2.6],
      [251, 0.6, 2.2],
      [333, 0.5, 1.9],
    ]);
    const y = new Float32Array(x.length);
    const modes: Mode1[] = [];
    for (let i = 0; i < 46; i++) modes.push([420 * Math.pow(9, rnd()), 0.12 + rnd() * 0.16, 0.7 + rnd() * 1.6]);
    modalWave(sr, 0, modes, y);
    for (let i = 0; i < x.length; i++) x[i] += y[i] * (1 - Math.exp(-i / (0.07 * sr)));
    addBurst(x, sr, { dur: 0.05, amp: 0.7, hi: 900, seed: 62 });
    return fadeTail(x, sr, 0.9);
  },
  // 鉄板「ガキン」
  clank: (sr) =>
    fadeTail(
      dense(
        addBurst(
          modalWave(sr, 0.55, [
            [412, 0.8, 0.24],
            [986, 1, 0.34],
            [1433, 0.7, 0.4],
            [2217, 0.7, 0.32],
            [3029, 0.5, 0.26],
            [4391, 0.35, 0.18],
            [5870, 0.2, 0.12],
          ]),
          sr,
          { dur: 0.012, amp: 1.2, lo: 800, seed: 35 },
        ),
        1.8,
      ),
      sr,
      0.2,
    ),
};

/** 旋律を弾く鍵盤打楽器。[基音に対する比, 強さ, 秒(C5のとき)] */
export type MalletKind = 'mokkin' | 'tekkin' | 'dorei';
const MALLETS: Record<MalletKind, { modes: readonly Mode1[]; dur: number; hit: number; hi: number }> = {
  // 木琴: 乾いて弾む
  mokkin: {
    modes: [
      [1, 1, 0.42],
      [3.01, 0.34, 0.12],
      [6.1, 0.16, 0.05],
    ],
    dur: 0.5,
    hit: 0.9,
    hi: 6500,
  },
  // 鉄琴: 澄んで長く残る
  tekkin: {
    modes: [
      [1, 1, 2],
      [2.0, 0.12, 0.9],
      [4.02, 0.2, 0.55],
      [6.7, 0.06, 0.2],
    ],
    dur: 1.8,
    hit: 0.25,
    hi: 8000,
  },
  // 土鈴: まるくて、うつろ。洞窟の水滴のような音
  dorei: {
    modes: [
      [1, 1, 0.5],
      [2.41, 0.2, 0.14],
      [3.9, 0.08, 0.07],
    ],
    dur: 0.55,
    hit: 0.18,
    hi: 2200,
  },
};

/** 笛や笙などの倍音の強さ。1番目が基音 */
const HARM = {
  fue_lo: [1, 0.5, 0.26, 0.15, 0.09, 0.05, 0.03],
  fue_mid: [1, 0.34, 0.17, 0.09, 0.05, 0.025],
  fue_hi: [1, 0.2, 0.08, 0.04, 0.015],
  shaku: [1, 0.2, 0.3, 0.07, 0.09, 0.03],
  sho: [1, 0.72, 0.5, 0.46, 0.3, 0.24, 0.16, 0.12, 0.08, 0.05],
  pulse: [1, 0.7, 0.36, 0, -0.2, -0.24, -0.15, 0, 0.12, 0.14, 0.1],
  reed: [1, 0.1, 0.6, 0.12, 0.4, 0.1, 0.26, 0.08, 0.16, 0.05, 0.1],
  // 金管: 山が2〜4倍音にある
  brass: [0.8, 1, 0.92, 0.74, 0.58, 0.44, 0.33, 0.25, 0.18, 0.13, 0.09, 0.06],
  tuba: [1, 0.95, 0.75, 0.5, 0.3, 0.2, 0.12, 0.07, 0.04],
} as const;
type HarmKind = keyof typeof HARM;

// ───────── 波形の置き場 ─────────

/** 作った波形をしまっておく棚。標本化周波数ごとに1つあればよく、別の AudioContext とも共有できる */
class Shelf {
  readonly sr: number;
  private m = new Map<string, AudioBuffer>();
  constructor(sr: number) {
    this.sr = sr;
  }
  get(ctx: BaseAudioContext, key: string, make: (sr: number) => Float32Array | [Float32Array, Float32Array]): AudioBuffer {
    let b = this.m.get(key);
    if (!b) {
      const w = make(this.sr);
      const chs = Array.isArray(w) ? w : [w];
      b = ctx.createBuffer(chs.length, chs[0].length, this.sr);
      chs.forEach((c, i) => b!.getChannelData(i).set(c));
      this.m.set(key, b);
    }
    return b;
  }
  has(key: string): boolean {
    return this.m.has(key);
  }
  get seconds(): number {
    let s = 0;
    for (const b of this.m.values()) s += b.duration * b.numberOfChannels;
    return s;
  }
}
const shelves = new Map<number, Shelf>();
export function shelfFor(ctx: BaseAudioContext): Shelf {
  // 高すぎる標本化周波数の機器では、波形づくりが重くなるので 48kHz で作る
  const sr = Math.min(48000, Math.max(22050, ctx.sampleRate));
  let s = shelves.get(sr);
  if (!s) shelves.set(sr, (s = new Shelf(sr)));
  return s;
}

const waves = new WeakMap<BaseAudioContext, Map<string, PeriodicWave>>();
function waveFor(ctx: BaseAudioContext, k: HarmKind): PeriodicWave {
  let m = waves.get(ctx);
  if (!m) waves.set(ctx, (m = new Map()));
  let w = m.get(k);
  if (!w) {
    const h = HARM[k];
    const re = new Float32Array(h.length + 1);
    const im = new Float32Array(h.length + 1);
    h.forEach((v, i) => (im[i + 1] = v));
    w = ctx.createPeriodicWave(re, im, { disableNormalization: true });
    m.set(k, w);
  }
  return w;
}

const KW = kWeight(48000);
const ear = (f: number): number => (f > 21000 ? 0 : gainAt(KW[0], f, 48000) * gainAt(KW[1], f, 48000));
const levels = new Map<string, number>();
/** 倍音の並びと高さから、「音量1」にするための振幅を出す */
function level(k: HarmKind, f: number): number {
  const key = k + Math.round(12 * Math.log2(f / 440));
  let g = levels.get(key);
  if (!g) {
    let p = 0;
    HARM[k].forEach((a, i) => (p += 0.5 * (a * ear(f * (i + 1))) ** 2));
    g = db(UNIT + 0.691) / Math.sqrt(p);
    levels.set(key, g);
  }
  return g;
}

const BASIC: Record<'sine' | 'triangle' | 'square' | 'sawtooth', number> = {
  sine: 0.146,
  triangle: 0.17,
  square: 0.088,
  sawtooth: 0.12,
};

const drives = new Map<number, Float32Array<ArrayBuffer>>();
function driveCurve(v: number): Float32Array<ArrayBuffer> {
  const k = Math.round(v * 20);
  let c = drives.get(k);
  if (!c) {
    c = new Float32Array(1025);
    const g = 1 + k * 0.6;
    for (let i = 0; i < 1025; i++) c[i] = Math.tanh((i / 512 - 1) * g) / Math.tanh(g);
    drives.set(k, c);
  }
  return c;
}

/** 五音音階(ド レ ミ ソ ラ)。deg() が使う */
const PENTA = [0, 2, 4, 7, 9];

let salt = 0;

// ───────── 部品箱 ─────────

export class SynthKit {
  readonly ctx: BaseAudioContext;
  /** 音の出口 */
  out: AudioNode;
  /** 残響への入口。無ければ残響なし */
  wet: AudioNode | null;
  /** 基準の時刻。at はここからの秒数 */
  t = 0;
  /** 高さの倍率 */
  rate = 1;
  /** いま流れている曲の調(半音)。deg() に効く */
  key = 0;
  /** 同じ音を、間をあけずに続けて鳴らした回数(最初は0)。拾うたびに音階を上がる、など */
  n = 0;
  /** この音をこれまでに鳴らした回数。言い回しを順番に変える、など */
  turn = 0;
  /** いちばん遅く鳴り終わる時刻 */
  end = 0;
  /** 揺らぎ用の乱数。確認用の書き出しでは種つきに差し替える */
  rnd: Rng = Math.random;
  /** 止めるときのために、鳴っている音源を覚えておく */
  private live: { s: AudioScheduledSourceNode; e: number }[] = [];

  constructor(ctx: BaseAudioContext, out: AudioNode, wet: AudioNode | null = null) {
    this.ctx = ctx;
    this.out = out;
    this.wet = wet;
  }

  /** 音名の番号(69=ラ)を高さに */
  hz(midi: number): number {
    return midiHz(midi);
  }
  /** いまの曲に合う五音音階の n 番目(0=ド5付近、5で1オクターブ上、マイナスも可) */
  deg(n: number): number {
    const o = Math.floor(n / 5);
    return midiHz(72 + this.key + o * 12 + PENTA[n - o * 5]);
  }

  /** いま鳴っている音を全部、fade 秒で止める */
  stop(when: number): void {
    for (const l of this.live)
      if (l.e > when)
        try {
          l.s.stop(when);
        } catch {
          // すでに止まっている音は無視
        }
    this.live = [];
  }

  // ── 下回り ──

  private track(s: AudioScheduledSourceNode, t0: number, t1: number): void {
    s.start(t0);
    s.stop(t1);
    if (t1 > this.end) this.end = t1;
    if (this.live.length > 40) this.live = this.live.filter((l) => l.e > t0 - 1);
    this.live.push({ s, e: t1 });
  }
  /** 出口(と残響)につながった音量つまみ */
  private port(o: Common, g = 1): GainNode {
    const n = this.ctx.createGain();
    n.gain.value = g;
    n.connect(this.out);
    if (this.wet && o.rev) {
      const w = this.ctx.createGain();
      w.gain.value = o.rev;
      n.connect(w);
      w.connect(this.wet);
    }
    return n;
  }
  private ride(p: AudioParam, v: Ride, t: number, mul = 1): void {
    if (typeof v === 'number') p.setValueAtTime(v * mul, t);
    else
      v.forEach(([s, x], i) => {
        const y = Math.max(0.01, x * mul);
        if (i === 0) p.setValueAtTime(y, t + s);
        else p.exponentialRampToValueAtTime(y, t + s);
      });
  }
  private env(p: AudioParam, kind: 'hit' | 'hold' | 'swell', t: number, dur: number, pk: number, a: number, r: number): number {
    const at = Math.min(a, dur * 0.6);
    p.setValueAtTime(0, t);
    if (kind === 'hold') {
      const rr = Math.min(r, dur * 0.5);
      p.linearRampToValueAtTime(pk, t + at);
      p.setValueAtTime(pk, Math.max(t + at, t + dur - rr));
      p.linearRampToValueAtTime(0, t + dur);
      return t + dur + 0.005;
    }
    if (kind === 'swell') {
      p.linearRampToValueAtTime(pk * 0.12, t + dur * 0.35);
      p.exponentialRampToValueAtTime(pk, t + dur * 0.88);
      p.linearRampToValueAtTime(0, t + dur);
      return t + dur + 0.005;
    }
    p.linearRampToValueAtTime(pk, t + at);
    p.exponentialRampToValueAtTime(pk * 0.002, t + dur);
    p.linearRampToValueAtTime(0, t + dur + 0.01);
    return t + dur + 0.015;
  }
  private chain(from: AudioNode, o: { lp?: Ride; hp?: Ride; bp?: Ride; q?: number; drive?: number }, t: number, to: AudioNode): void {
    let n = from;
    for (const kind of ['bp', 'lp', 'hp'] as const) {
      const v = o[kind];
      if (v === undefined) continue;
      const b = this.ctx.createBiquadFilter();
      b.type = kind === 'bp' ? 'bandpass' : kind === 'lp' ? 'lowpass' : 'highpass';
      b.Q.value = o.q ?? (kind === 'bp' ? 1.5 : 0.7);
      this.ride(b.frequency, v, t, this.rate);
      n.connect(b);
      n = b;
    }
    if (o.drive) {
      const pre = this.ctx.createGain();
      pre.gain.value = 4;
      const w = this.ctx.createWaveShaper();
      w.curve = driveCurve(o.drive);
      const post = this.ctx.createGain();
      post.gain.value = 0.25;
      n.connect(pre);
      pre.connect(w);
      w.connect(post);
      n = post;
    }
    n.connect(to);
  }
  /** しまってある波形を鳴らす */
  private play(b: AudioBuffer, o: Common & { rate?: number; dur?: number; bend?: number; from?: number; to?: number }): void {
    const t = this.t + (o.at ?? 0);
    const s = this.ctx.createBufferSource();
    s.buffer = b;
    const r = (o.rate ?? 1) * this.rate;
    const p = s.playbackRate;
    let len = b.duration / r;
    p.setValueAtTime(r, t);
    if (o.from) {
      p.setValueAtTime(r * o.from, t);
      p.exponentialRampToValueAtTime(r, t + 0.085);
    } else if (o.bend) {
      p.setValueAtTime(r * Math.pow(2, o.bend / 12), t);
      p.setTargetAtTime(r, t + 0.005, 0.03);
    }
    if (o.to) {
      const at = t + Math.max(0.05, (o.dur ?? len) * 0.5);
      p.setValueAtTime(r, at);
      p.exponentialRampToValueAtTime(r * o.to, at + 0.12);
    }
    const g = this.port(o, o.vol ?? 1);
    if (o.dur !== undefined && o.dur < len) {
      const e = t + o.dur;
      g.gain.setValueAtTime(o.vol ?? 1, e);
      g.gain.setTargetAtTime(0, e, 0.022);
      len = o.dur + 0.14;
    }
    s.connect(g);
    this.track(s, t, t + len);
  }

  // ── 楽器 ──

  /** 電子音。高さの動きと包絡を自由に書ける */
  tone(o: ToneOpts): void {
    const t = this.t + (o.at ?? 0);
    const type = o.type ?? 'sine';
    const n = this.ctx.createOscillator();
    let amp = (o.vol ?? 1) * 1;
    if (type === 'pulse' || type === 'reed') {
      n.setPeriodicWave(waveFor(this.ctx, type));
      amp *= level(type, typeof o.f === 'number' ? o.f : o.f[0][1]);
    } else {
      n.type = type;
      amp *= BASIC[type];
    }
    if (o.shape && typeof o.f === 'number') {
      const m = Math.max(8, Math.min(256, Math.ceil(o.dur * 160)));
      const c = new Float32Array(m);
      for (let i = 0; i < m; i++) c[i] = Math.max(1, o.f * this.rate * o.shape(i / (m - 1)));
      n.frequency.setValueCurveAtTime(c, t, o.dur);
    } else this.ride(n.frequency, o.f, t, this.rate);
    const g = this.port(o, 0);
    const e = this.env(g.gain, o.env ?? 'hit', t, o.dur, amp, o.a ?? 0.004, o.r ?? 0.03);
    this.chain(n, o, t, g);
    this.track(n, t, e);
  }

  /** 雑音。風、息、摩擦、破裂 */
  noise(o: NoiseOpts): void {
    const t = this.t + (o.at ?? 0);
    const sh = shelfFor(this.ctx);
    const b = sh.get(this.ctx, 'white', (sr) => noiseLoop(sr, 2, 9, 'white'));
    const s = this.ctx.createBufferSource();
    s.buffer = b;
    s.loop = true;
    const kind = o.kind ?? 'bp';
    const f0 = typeof o.f === 'number' ? o.f : Math.sqrt(o.f[0][1] * o.f[o.f.length - 1][1]);
    const q = o.q ?? (kind === 'bp' ? 1.2 : 0.7);
    // 通す幅が狭いほど小さくなるので、幅から逆算してそろえる
    const width = kind === 'bp' ? Math.min(20000, (f0 / q) * 1.57) : kind === 'lp' ? f0 * 1.1 : Math.max(2000, 21000 - f0);
    const amp = ((o.vol ?? 1) * 0.1) / Math.sqrt((0.333 * width) / 24000);
    const f = this.ctx.createBiquadFilter();
    f.type = kind === 'bp' ? 'bandpass' : kind === 'lp' ? 'lowpass' : 'highpass';
    f.Q.value = q;
    this.ride(f.frequency, o.f, t, this.rate);
    const g = this.port(o, 0);
    const e = this.env(g.gain, o.env ?? 'hit', t, o.dur, amp, o.a ?? 0.002, o.r ?? 0.05);
    s.connect(f);
    if (o.am) {
      const m = this.ctx.createGain();
      m.gain.value = 1 - o.am[1] / 2;
      const l = this.ctx.createOscillator();
      l.type = 'triangle';
      l.frequency.value = o.am[0] * this.rate;
      const d = this.ctx.createGain();
      d.gain.value = o.am[1] / 2;
      l.connect(d);
      d.connect(m.gain);
      f.connect(m);
      m.connect(g);
      this.track(l, t, e);
    } else f.connect(g);
    s.start(t, this.rnd() * 1.9);
    s.stop(e);
    if (e > this.end) this.end = e;
    this.live.push({ s, e });
  }

  /** 弦をはじく。syami=三味線 futo=太棹 koto=琴 bass=低い琴 */
  pluck(o: PluckOpts): void {
    const kind = o.kind ?? 'koto';
    const { spec, dur } = STRINGS[kind];
    const m = 69 + 12 * Math.log2(o.f / 440);
    const base = Math.round(m / 3) * 3; // 3半音ごとに1つ作れば、間は再生速度で足りる
    const alt = salt++ & 1; // 2種類を交互に使い、連打が機械っぽくなるのを防ぐ
    const bf = midiHz(base);
    const len = dur * Math.min(1.25, Math.max(0.45, Math.pow(262 / bf, 0.35)));
    const b = shelfFor(this.ctx).get(this.ctx, `${kind}${base}/${alt}`, (sr) => fit(stringWave(sr, bf, len, spec, alt + 1), sr));
    this.play(b, {
      ...o,
      rate: o.f / bf,
      from: o.from ? o.from / o.f : undefined,
      to: o.to ? o.to / o.f : undefined,
    });
  }

  /** 鍵盤打楽器。mokkin=木琴 tekkin=鉄琴 dorei=土鈴 */
  mallet(o: { kind?: MalletKind; f: number } & Common): void {
    const kind = o.kind ?? 'mokkin';
    const sp = MALLETS[kind];
    const m = 69 + 12 * Math.log2(o.f / 440);
    const base = Math.round(m / 3) * 3;
    const bf = midiHz(base);
    const k = Math.pow(523 / bf, 0.6);
    const b = shelfFor(this.ctx).get(this.ctx, `${kind}${base}`, (sr) => {
      const len = Math.min(2.4, sp.dur * Math.max(0.5, k));
      const x = modalWave(
        sr,
        len,
        sp.modes.map(([r, a, d]) => [bf * r, a, d * k] as const),
      );
      addBurst(x, sr, { dur: 0.008, amp: sp.hit, hi: sp.hi, lo: 250, seed: base });
      return fit(fadeTail(x, sr, len * 0.4), sr);
    });
    this.play(b, { ...o, rate: o.f / bf });
  }

  /** 太鼓。oo=大太鼓 shime=締太鼓 pon/ta=小鼓 ka=ふち */
  taiko(o: { kind?: TaikoKind } & HitOpts = {}): void {
    const kind = o.kind ?? 'oo';
    const b = shelfFor(this.ctx).get(this.ctx, kind, (sr) => fit(kind === 'ka' ? WOODS.ka(sr) : drumWave(sr, DRUMS[kind]), sr));
    this.play(b, o);
  }

  /** 木の音。hyoshi=拍子木 moku=木魚 knock=板 clap=手拍子 */
  wood(o: { kind?: WoodKind } & HitOpts = {}): void {
    const kind = o.kind ?? 'moku';
    const b = shelfFor(this.ctx).get(this.ctx, kind, (sr) => fit(WOODS[kind](sr), sr));
    this.play(b, o);
  }

  /** 金物。suzu=鈴 rin=おりん furin=風鈴 kane=お寺の鐘 chan/chiki=当り鉦 chappa=手平鉦 gong=銅鑼 clank=鉄板 */
  bell(o: { kind?: BellKind; dur?: number } & HitOpts = {}): void {
    const kind = o.kind ?? 'suzu';
    const b = shelfFor(this.ctx).get(this.ctx, kind, (sr) => fit(BELLS[kind](sr), sr));
    this.play(b, o);
  }

  /** 笛。fue=篠笛 shaku=尺八ふう noh=能管ふう(お化けの「ひゅ〜」) */
  flute(o: FluteOpts): void {
    const t = this.t + (o.at ?? 0);
    const kind = o.kind ?? 'fue';
    const f = o.f * this.rate;
    const hk: HarmKind = kind === 'fue' ? (f < 700 ? 'fue_lo' : f < 1250 ? 'fue_mid' : 'fue_hi') : kind === 'shaku' ? 'shaku' : 'fue_mid';
    const amp = (o.vol ?? 1) * level(hk, f);
    const rel = Math.min(0.07, o.dur * 0.4);
    const len = o.dur + rel;
    const m = Math.max(12, Math.min(600, Math.ceil(len * 110)));
    const fc = new Float32Array(m);
    const gc = new Float32Array(m);
    const bc = new Float32Array(m);
    const scoop = o.scoop ?? (o.from || o.grace ? 0 : kind === 'shaku' ? 0.9 : 0.5);
    const depth = (o.vib ?? 1) * (kind === 'shaku' ? 0.22 : 0.16);
    const vr = kind === 'shaku' ? 4.7 : 5.6;
    const ph = this.rnd() * 6;
    const atk = kind === 'shaku' ? 0.05 : 0.026;
    const air = (o.breath ?? (kind === 'shaku' ? 0.55 : kind === 'noh' ? 0.7 : 0.3)) * 0.5;
    for (let i = 0; i < m; i++) {
      const s = (i / (m - 1)) * len;
      // 長い音ほど、後からゆっくり揺れ始める
      const on = Math.min(1, Math.max(0, (s - 0.16) / 0.28));
      const v = Math.sin(ph + s * vr * 6.283) * on;
      let semi = v * depth + Math.sin(ph * 3 + s * 1.7) * 0.03 - scoop * Math.exp(-s / 0.028);
      let mul = 1;
      if (o.from && s < 0.07) mul = Math.pow(o.from / o.f, 1 - s / 0.07);
      if (o.grace && s < 0.05) mul = o.grace / o.f;
      if (o.trill && s < 0.2) mul = Math.floor(s / 0.05) % 2 === 0 ? o.trill / o.f : 1;
      if (o.to && s > o.dur * 0.55) mul = Math.pow(o.to / o.f, Math.min(1, (s - o.dur * 0.55) / (o.dur * 0.42)));
      if (s > o.dur) semi -= ((s - o.dur) / rel) * 0.25;
      fc[i] = f * mul * Math.pow(2, semi / 12);
      const up = Math.min(1, s / atk);
      const e = up * up * (3 - 2 * up) * (1 + 0.16 * Math.exp(-s / 0.05));
      const down = s > o.dur ? Math.max(0, 1 - (s - o.dur) / rel) : 1;
      gc[i] = amp * e * down * down * (1 + v * 0.11 * (o.vib ?? 1));
      bc[i] = amp * air * down * (0.55 + 1.3 * Math.exp(-s / 0.045)) * Math.min(1, s / 0.008) * (1 + v * 0.2);
    }
    gc[m - 1] = 0;
    bc[m - 1] = 0;
    const n = this.ctx.createOscillator();
    n.setPeriodicWave(waveFor(this.ctx, hk));
    n.frequency.setValueCurveAtTime(fc, t, len);
    const port = this.port(o, 1);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.setValueCurveAtTime(gc, t, len);
    n.connect(g);
    g.connect(port);
    this.track(n, t, t + len + 0.01);
    if (air > 0.01) {
      const b = shelfFor(this.ctx).get(this.ctx, 'breath', (sr) => noiseLoop(sr, 1.7, 21, 'breath'));
      const s = this.ctx.createBufferSource();
      s.buffer = b;
      s.loop = true;
      s.playbackRate.value = Math.min(3, (f / 1000) * 1.15);
      const h = this.ctx.createGain();
      h.gain.setValueAtTime(0, t);
      h.gain.setValueCurveAtTime(bc, t, len);
      s.connect(h);
      h.connect(port);
      s.start(t, this.rnd() * 1.6);
      s.stop(t + len + 0.01);
      this.live.push({ s, e: t + len });
    }
  }

  /** 伸ばす音。tuba=チューバ風 brass=金管風 sho=笙の和音 lead/pulse=電子の主旋律 */
  horn(o: HornOpts): void {
    const t = this.t + (o.at ?? 0);
    const kind = o.kind ?? 'brass';
    const f = o.f * this.rate;
    const hk: HarmKind = kind === 'lead' ? 'reed' : kind;
    const sp = {
      tuba: { a: 0.028, r: 0.07, open: 5, rest: 3, det: 0, scoop: 0.92, dec: 0.12 },
      brass: { a: 0.035, r: 0.09, open: 7, rest: 4.2, det: 5, scoop: 0.95, dec: 0.16 },
      sho: { a: 0.35, r: 0.55, open: 6, rest: 6, det: 3.5, scoop: 1, dec: 0.3 },
      lead: { a: 0.008, r: 0.05, open: 9, rest: 5, det: 4, scoop: 1, dec: 0.14 },
      pulse: { a: 0.004, r: 0.03, open: 10, rest: 4, det: 0, scoop: 1, dec: 0.08 },
    }[kind];
    const br = o.bright ?? 1;
    const a = Math.min(sp.a, o.dur * 0.5);
    const amp = (o.vol ?? 1) * level(hk, f) * (sp.det ? 0.92 : 1) * 1.15;
    const g = this.port(o, 0);
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(amp, t + a);
    if (kind !== 'sho') g.gain.setTargetAtTime(amp * 0.72, t + a, sp.dec);
    const off = t + Math.max(a, o.dur);
    g.gain.setTargetAtTime(0, off, sp.r / 3);
    const lp = this.ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.Q.value = kind === 'pulse' ? 2.5 : 0.8;
    const top = Math.min(9000, Math.max(kind === 'tuba' ? 480 : 1100, f * sp.open) * br);
    const low = Math.min(7000, Math.max(kind === 'tuba' ? 330 : 750, f * sp.rest) * br);
    lp.frequency.setValueAtTime(low * 0.6, t);
    lp.frequency.linearRampToValueAtTime(top, t + a + 0.012);
    lp.frequency.setTargetAtTime(low, t + a + 0.012, sp.dec);
    lp.connect(g);
    const end = off + sp.r * 2.2;
    // 2本目は弱く重ねる。同じ強さだと、うなりで音が消える瞬間ができる
    for (const [d, w] of sp.det
      ? [
          [-sp.det * 0.4, 1],
          [sp.det, 0.4],
        ]
      : [[0, 1]]) {
      const n = this.ctx.createOscillator();
      n.setPeriodicWave(waveFor(this.ctx, hk));
      const k = f * Math.pow(2, d / 1200);
      if (o.from) {
        n.frequency.setValueAtTime((k * o.from) / o.f, t);
        n.frequency.exponentialRampToValueAtTime(k, t + 0.09);
      } else {
        n.frequency.setValueAtTime(k * sp.scoop, t);
        n.frequency.exponentialRampToValueAtTime(k, t + 0.04);
      }
      if (w === 1) n.connect(lp);
      else {
        const m = this.ctx.createGain();
        m.gain.value = w;
        n.connect(m);
        m.connect(lp);
      }
      this.track(n, t, end);
    }
  }

  /** 「あいうえお」風の声。say:'ao' なら「あ→お」。作った声は覚えておいて使い回す */
  voice(o: VoiceOpts): void {
    let phones: readonly Phone[];
    if (typeof o.say === 'string') {
      const ms = ((o.dur ?? 0.25) * 1000) / o.say.length;
      phones = [...o.say].map((v) => ({ v, ms }));
    } else phones = o.say;
    const spec: VoiceSpec = {
      phones,
      pitch: typeof o.pitch === 'number' ? [[0, o.pitch]] : o.pitch,
      size: o.size ?? 1,
      growl: o.growl,
      vib: o.vib,
      breath: o.breath,
    };
    const b = shelfFor(this.ctx).get(this.ctx, 'v' + JSON.stringify(spec), (sr) => fit(voiceWave(sr, spec), sr));
    this.play(b, o);
  }

  // ── 効果 ──

  /** びよーん。ゆれが遅くなりながら弾む */
  boing(o: { f: number; dur: number; to?: number; depth?: number; wob?: readonly [number, number]; bright?: number } & Common): void {
    const [w0, w1] = o.wob ?? [15, 7];
    const dep = o.depth ?? 0.3;
    const to = (o.to ?? o.f) / o.f;
    const shape = (u: number): number => {
      const ph = 6.283 * o.dur * (w0 * u + ((w1 - w0) * u * u) / 2);
      return Math.pow(to, u) * (1 + dep * Math.pow(1 - u, 1.4) * Math.sin(ph));
    };
    this.tone({
      ...o,
      f: o.f,
      type: 'reed',
      shape,
      env: 'hit',
      a: 0.004,
      vol: (o.vol ?? 1) * 1.1,
      lp: [
        [0, 2600 * (o.bright ?? 1)],
        [o.dur, 700 * (o.bright ?? 1)],
      ],
      q: 3,
    });
  }

  /** ギシッ。ひっかかっては滑る、縄や木のきしみ */
  creak(o: { f: number; dur: number; from?: number; to?: number; seed?: number } & Common): void {
    const p0 = o.from ?? 30;
    const p1 = o.to ?? 70;
    const seed = o.seed ?? 1;
    const b = shelfFor(this.ctx).get(this.ctx, `creak${o.f}/${o.dur}/${p0}/${p1}/${seed}`, (sr) => {
      const rnd = seeded(seed * 53);
      const x = new Float32Array(Math.ceil((o.dur + 0.06) * sr));
      let t = 0.004;
      while (t < o.dur) {
        const u = t / o.dur;
        const a = Math.sin(Math.PI * Math.min(1, u * 1.15)) * (0.5 + rnd() * 0.5) + 0.05;
        const w = 1 + (rnd() - 0.5) * 0.1 + u * 0.12;
        modalWave(
          sr,
          0,
          [
            [o.f * w, a, 0.03],
            [o.f * 1.83 * w, a * 0.7, 0.022],
            [o.f * 3.1 * w, a * 0.4, 0.014],
          ],
          x,
          t,
        );
        t += (1 / (p0 * Math.pow(p1 / p0, u))) * (0.75 + rnd() * 0.5);
      }
      return fit(fadeTail(x, sr, 0.04), sr);
    });
    // from と to は「きしむ速さ」。play に渡すと音程のすべりと取り違えるので、外して渡す
    this.play(b, { at: o.at, vol: o.vol, rev: o.rev });
  }

  /** ぱらぱら。木くず、小石、きらきら、花火の残り */
  grains(o: GrainOpts): void {
    const seed = o.seed ?? 1;
    const b = shelfFor(this.ctx).get(this.ctx, `g${o.kind}/${o.dur}/${o.n}/${seed}`, (sr) => {
      const rnd = seeded(seed * 131 + o.n);
      const x = new Float32Array(Math.ceil((o.dur + 0.35) * sr));
      for (let i = 0; i < o.n; i++) {
        const u = Math.pow((i + rnd() * 0.9) / o.n, 1.25);
        const at = u * o.dur;
        const a = (1 - u * 0.8) * (0.35 + rnd() * 0.65);
        if (o.kind === 'wood') {
          const f = 380 + rnd() * 1500;
          modalWave(
            sr,
            0,
            [
              [f, a, 0.05],
              [f * 2.3, a * 0.5, 0.03],
            ],
            x,
            at,
          );
        } else if (o.kind === 'stone') {
          const f = 900 + rnd() * 2400;
          modalWave(sr, 0, [[f, a, 0.018]], x, at);
          addBurst(x, sr, { at, dur: 0.008, amp: a * 0.6, lo: 1000, hi: 6000, seed: i + seed });
        } else if (o.kind === 'spark') {
          const f = 2400 * Math.pow(2, PENTA[(rnd() * 5) | 0] / 12) * (rnd() < 0.4 ? 2 : 1);
          modalWave(
            sr,
            0,
            [
              [f, a, 0.28],
              [f * 2.76, a * 0.2, 0.1],
            ],
            x,
            at,
          );
        } else addBurst(x, sr, { at, dur: 0.012 + rnd() * 0.02, amp: a, lo: 1200, hi: 8000, seed: i * 7 + seed });
      }
      return fit(fadeTail(x, sr, 0.15), sr);
    });
    this.play(b, o);
  }
}
