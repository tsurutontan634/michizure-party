// だるまさんの音。となえる太鼓、ぴくっ、くるっ、石になる、つつー、張り手、ごろごろ
import { registerSfx } from '../../audio/index.ts';

registerSfx('daruma_moji', (k) => {
  k.taiko({ kind: 'pon', rate: 0.9, vol: 0.9 });
  k.wood({ kind: 'moku', rate: 0.9, vol: 0.7 });
}, { vary: 0, gap: 0.05 });
registerSfx('daruma_piku', (k) => {
  k.wood({ kind: 'hyoshi', rate: 1.25, vol: 0.9 });
  k.wood({ kind: 'hyoshi', rate: 1.5, vol: 0.8, at: 0.07 });
}, { vary: 0, pri: 3 });
registerSfx('daruma_kuru', (k) => {
  k.noise({ kind: 'bp', f: [[0, 500], [0.12, 2600], [0.24, 900]], q: 1.4, dur: 0.26, a: 0.05, vol: 1.2 });
  k.taiko({ kind: 'oo_soft', vol: 0.8, at: 0.24 });
  k.flute({ f: 1180, dur: 0.34, kind: 'noh', vol: 0.55, at: 0.24, to: 1420 });
}, { vary: 0, pri: 3, dip: [0.25, 1.1] });
registerSfx('daruma_ishi', (k) => {
  k.taiko({ kind: 'pon', rate: 0.6, vol: 0.8 });
  k.wood({ kind: 'knock', rate: 0.6, vol: 1.5 });
  k.grains({ kind: 'stone', dur: 0.2, n: 12, vol: 1.3 });
}, { gap: 0.05 });
registerSfx('daruma_tsu', (k) => {
  k.tone({ type: 'triangle', f: [[0, 1500], [0.25, 1320], [0.7, 760]], dur: 0.7, vol: 0.75, env: 'hold', r: 0.1 });
  k.noise({ kind: 'bp', f: [[0, 3200], [0.7, 1500]], q: 3, dur: 0.66, a: 0.05, vol: 0.8, am: [28, 0.7] });
}, { gap: 0.2 });
registerSfx('daruma_harite', (k) => {
  k.wood({ kind: 'clap', rate: 0.9, vol: 1 });
  k.taiko({ kind: 'pon', rate: 1.2, vol: 0.8 });
});
registerSfx('daruma_goro', (k) => {
  k.taiko({ kind: 'oo_soft', vol: 0.9 });
  for (let i = 0; i < 6; i++) k.wood({ kind: 'knock', rate: 0.75 - i * 0.05, vol: 0.9 - i * 0.12, at: 0.1 + i * 0.085 });
  k.grains({ kind: 'stone', dur: 0.5, n: 22, vol: 0.6, at: 0.05 });
}, { gap: 0.08 });
registerSfx('daruma_fuu', (k) => {
  k.voice({ say: 'u', dur: 0.42, pitch: [[0, 210], [1, 120]], size: 1, breath: 0.7, vol: 0.8 });
}, { gap: 0.3 });
registerSfx('daruma_tatch', (k) => {
  k.wood({ kind: 'clap', rate: 1.1, vol: 0.8 });
  for (let i = 0; i < 4; i++) k.bell({ kind: 'rin', vol: 0.5, at: 0.05 + i * 0.07, rate: 1 + i * 0.2 });
}, { vary: 0 });
