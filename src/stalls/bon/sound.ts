// かたむき盆の音。どんっ(着地)、ぎりぎり(だるまの歯ぎしり)、ひゅう(落ちる)、ぺたっ(大福)、ぴぃ(鳥)
import { registerSfx } from '../../audio/index.ts';

registerSfx('bon_don', (k) => {
  // 小さなスピーカーでも聞こえるように、低い太鼓に木の音と締め太鼓を重ねる
  k.taiko({ kind: 'oo_soft', vol: 0.4 });
  k.taiko({ kind: 'pon', rate: 0.8, vol: 0.6 });
  k.wood({ kind: 'knock', rate: 0.8, vol: 0.9 });
});
registerSfx('bon_giri', (k) => {
  k.noise({ kind: 'bp', f: [[0, 700], [0.25, 1100], [0.5, 800]], q: 5, dur: 0.5, a: 0.04, vol: 2.2, am: [34, 0.9] });
  k.voice({ say: 'u', dur: 0.5, pitch: [[0, 100], [0.7, 128], [1, 112]], size: 1.4, growl: 0.5, vol: 0.55, at: 0.05 });
}, { gap: 1, max: 1 });
registerSfx('bon_aa', (k) => {
  k.tone({ type: 'triangle', f: [[0, 980], [0.1, 1080], [0.42, 300]], dur: 0.42, vol: 0.8, env: 'hold', r: 0.06 });
});
registerSfx('bon_peta', (k) => {
  k.tone({ f: [[0, 480], [0.1, 190]], dur: 0.24, vol: 2.4 });
  k.taiko({ kind: 'pon', rate: 1.2, vol: 0.9 });
  k.noise({ kind: 'lp', f: 1400, dur: 0.07, vol: 1.2 });
});
registerSfx('bon_tori', (k) => {
  for (let i = 0; i < 2; i++) k.flute({ f: k.deg(9 + i * 2), dur: 0.09, at: i * 0.1, vol: 0.7 });
});
registerSfx('bon_ga', (k) => {
  k.bell({ kind: 'gong', vol: 0.8 });
  k.voice({ say: 'a', dur: 0.6, pitch: [[0, 150], [1, 76]], size: 1.4, vol: 0.8, at: 0.04 });
}, { dip: [0.5, 0.6], gap: 0.8, max: 1 });
