// 狸はだれだの音。しゅっ(筆)、ぺらっ(うちわ)、ぺたん(はんこ)、どろん(煙)、ぽんぽこ(腹づつみ)、御用
import { registerSfx } from '../../audio/index.ts';

registerSfx('tanuki_fude', (k) => {
  k.noise({ kind: 'bp', f: [[0, 1500], [0.09, 2600]], q: 1.4, dur: 0.11, a: 0.02, vol: 3 });
}, { gap: 0.09, lv: -8 });
registerSfx('tanuki_mekuri', (k) => {
  k.noise({ kind: 'bp', f: [[0, 700], [0.07, 2400], [0.16, 1100]], q: 0.9, dur: 0.17, a: 0.03, vol: 1.7 });
  k.wood({ kind: 'knock', rate: 1.5, vol: 0.75, at: 0.12 });
});
registerSfx('tanuki_han', (k) => {
  k.taiko({ kind: 'pon', rate: 0.9, vol: 0.8 });
  k.noise({ kind: 'lp', f: 1200, dur: 0.05, vol: 1 });
});
registerSfx('tanuki_doron', (k) => {
  k.taiko({ kind: 'oo_soft', vol: 0.6 });
  k.taiko({ kind: 'pon', rate: 0.7, vol: 0.7 });
  k.noise({ kind: 'lp', f: [[0, 2600], [0.5, 300]], dur: 0.55, a: 0.01, vol: 1.2 });
  k.flute({ f: k.deg(7), dur: 0.4, kind: 'noh', to: k.deg(12), vol: 0.5, at: 0.05 });
}, { dip: [0.5, 0.7], gap: 0.6, max: 1 });
registerSfx('tanuki_ponpoko', (k) => {
  [0, 0.14, 0.28, 0.35, 0.49].forEach((at, i) => k.taiko({ kind: 'pon', rate: i === 3 ? 1.3 : 0.86, vol: i ? 0.72 : 1.1, at }));
  k.voice({ say: 'ie', dur: 0.4, pitch: [[0, 240], [0.4, 330], [1, 260]], size: 1.1, vol: 0.5, at: 0.5 });
}, { dip: [0.5, 0.8], gap: 0.8, max: 1 });
registerSfx('tanuki_goyo', (k) => {
  k.wood({ kind: 'hyoshi', vol: 1 });
  k.wood({ kind: 'hyoshi', vol: 1, at: 0.13 });
  k.voice({ say: 'aua', dur: 0.7, pitch: [[0, 330], [0.3, 400], [1, 190]], size: 1.05, vib: [9, 0.5], vol: 0.7, at: 0.18 });
}, { dip: [0.5, 0.8], gap: 0.8, max: 1 });
