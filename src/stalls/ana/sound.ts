// 落とし穴の音。ひみつ(自分だけの鈴)、ばたん(床が抜ける)、え?(宙で止まる)、ひゅう(落ちる)、ほほほ(扇子)
import { registerSfx } from '../../audio/index.ts';

registerSfx('ana_himitsu', (k) => {
  k.bell({ kind: 'rin', vol: 0.7 });
  k.pluck({ kind: 'koto', f: k.deg(7), at: 0.05, vol: 0.7 });
  k.pluck({ kind: 'koto', f: k.deg(4), at: 0.17, vol: 0.7 });
}, { gap: 0.5, max: 1 });
registerSfx('ana_kuru', (k) => {
  for (let i = 0; i < 6; i++) k.wood({ kind: 'clap', rate: 1.05 + i * 0.05, at: i * 0.035, vol: 0.5 });
}, { gap: 0.5, max: 1 });
registerSfx('ana_pita', (k) => {
  k.wood({ kind: 'hyoshi', vol: 1.3 });
  k.taiko({ kind: 'shime', vol: 1.1 });
  k.taiko({ kind: 'pon', vol: 0.8 });
}, { gap: 0.5, max: 1 });
registerSfx('ana_batan', (k) => {
  k.wood({ kind: 'knock', rate: 0.7, vol: 1 });
  k.taiko({ kind: 'oo_soft', vol: 0.7, at: 0.01 });
  k.grains({ kind: 'wood', dur: 0.3, n: 9, vol: 0.6 });
}, { gap: 0.03, max: 2 });
registerSfx('ana_ee', (k) => {
  k.voice({ say: 'e', dur: 0.34, pitch: [[0, 250], [1, 440]], size: 0.86, vol: 0.8 });
}, { gap: 0.06, max: 3 });
registerSfx('ana_hyu', (k) => {
  k.tone({ type: 'triangle', f: [[0, 1250], [0.38, 330]], dur: 0.4, vol: 0.7, env: 'hold', r: 0.06 });
}, { gap: 0.05, max: 2 });
registerSfx('ana_hoho', (k) => {
  for (let i = 0; i < 3; i++) k.voice({ say: 'o', dur: 0.12, pitch: [[0, 430 - i * 34], [1, 370 - i * 34]], size: 0.9, at: i * 0.15, vol: 1 - i * 0.22 });
}, { gap: 0.4, max: 1 });
registerSfx('ana_ten', (k) => {
  k.pluck({ kind: 'koto', f: k.deg(5), vol: 0.8 });
  k.bell({ kind: 'chan', at: 0.06, vol: 0.45 });
}, { gap: 0.05, max: 2 });
