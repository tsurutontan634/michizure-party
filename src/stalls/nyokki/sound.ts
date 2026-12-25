// にょっきの音と、一瞬の言葉・粒
import { registerSfx } from '../../audio/index.ts';
import type { View } from '../../core/types.ts';
import { PAL, pop, snd } from '../kit.ts';
import { GY } from './rule.ts';

const SIZE = [0.62, 0.74, 0.96, 0.82];
const HIGH = [1.18, 1, 0.68, 0.88];
/** 「にょっき!」の声。席ごとに高さが違う */
for (let i = 0; i < 4; i++)
  registerSfx(`nyokki_say${i}`, (k) => {
    k.voice({ say: [{ v: 'n', ms: 34 }, { v: 'i', ms: 26 }, { v: 'o', ms: 95 }, { v: 'o', ms: 52, amp: 0.02 }, { v: 'i', ms: 170 }], pitch: [[0, 330 * HIGH[i]], [0.35, 420 * HIGH[i]], [0.55, 560 * HIGH[i]], [1, 610 * HIGH[i]]], size: SIZE[i], vol: 1.1 });
    k.taiko({ kind: 'pon', rate: 1.2, vol: 0.7 });
  }, { vary: 0, pri: 2 });
registerSfx('nyokki_mozo', (k) => {
  k.noise({ kind: 'bp', f: [[0, 1500], [0.1, 700]], q: 0.8, dur: 0.13, vol: 2 });
  k.taiko({ kind: 'pon', rate: 0.95, vol: 0.5 });
}, { gap: 0.05 });
registerSfx('nyokki_rustle', (k) => {
  for (let i = 0; i < 3; i++) k.noise({ kind: 'bp', f: 700 + i * 160, q: 1.2, dur: 0.07, at: i * 0.085, vol: 1.9 });
}, { gap: 0.1 });
registerSfx('nyokki_seno', (k) => {
  k.voice({ say: [{ v: 'e', ms: 330 }, { v: 'n', ms: 50 }, { v: 'o', ms: 200 }], pitch: [[0, 260], [0.55, 280], [1, 210]], size: 0.9, vol: 0.8 });
  k.taiko({ kind: 'shime', vol: 0.7 });
  k.taiko({ kind: 'shime', at: 0.4, vol: 0.7 });
}, { vary: 0, pri: 2 });
registerSfx('nyokki_peel', (k) => {
  k.tone({ f: [[0, 520], [0.16, 1500]], dur: 0.17, vol: 1.7, at: 0.04 });
  k.noise({ kind: 'hp', f: 2600, dur: 0.16, vol: 1.1, at: 0.03 });
}, { max: 4 });
registerSfx('nyokki_dig', (k) => {
  k.taiko({ kind: 'oo', vol: 0.9 });
  k.noise({ kind: 'lp', f: [[0, 1200], [0.16, 260]], dur: 0.2, vol: 0.9 });
  k.pluck({ kind: 'koto', f: k.deg(2), at: 0.24, vol: 0.6 });
  k.pluck({ kind: 'koto', f: k.deg(0), at: 0.36, vol: 0.6 });
}, { vary: 0, pri: 2 });

export function onFx(v: View, name: string, x: number, y: number, a: number, b: number): void {
  const own = a >= 0 && a === v.me;
  const who = a >= 0 ? { who: a } : {};
  switch (name) {
    case 'nyokki_seno':
      snd(v, 'nyokki_seno', x);
      break;
    case 'nyokki_go':
      snd(v, 'count_go', x);
      break;
    case 'nyokki_tick':
      snd(v, 'tick', x, { rate: b === 1 ? 1.25 : 1 });
      break;
    case 'nyokki_mozo':
      snd(v, 'nyokki_mozo', x, who);
      v.parts.emit('dust', x, y, own ? 26 : 16);
      break;
    case 'nyokki_furi':
      snd(v, 'nyokki_rustle', x, who);
      if (own) pop(v, 'ふり!', x, GY - 96, { color: PAL.goldL, size: 30 });
      break;
    case 'nyokki_out':
      v.parts.emit('break', x, y, 1, 46);
      if (own) v.shake(3);
      break;
    case 'nyokki_hop':
      snd(v, 'land', x, who);
      break;
    case 'nyokki_num':
      // 飛び出した声は、全員に聞こえるべき合図。親の端末からも、はっきり鳴らす
      if (own || v.loud) snd(v, `nyokki_say${a < 0 ? 2 : a}`, x, { rate: 1 + b * 0.06, ...(own ? who : {}) });
      v.parts.emit('leaf', x, y + 20);
      break;
    case 'nyokki_bonk':
      snd(v, 'bonk', x);
      v.parts.emit('star', x, y, 6);
      for (const e of [-1, 1]) v.parts.emit('break', x + e * 34, y + 50, 7, 60);
      pop(v, b > 2 ? `${b}人 ごっつんこ!` : 'ごっつんこ!', x, y - 26, { size: 40, color: PAL.goldL, edge: PAL.michiX, life: 0.6, tilt: -0.06 });
      break;
    case 'nyokki_peel':
      snd(v, 'nyokki_peel', x, who);
      if (own) v.shake(6);
      break;
    case 'nyokki_dig':
      snd(v, 'nyokki_dig', x);
      v.parts.emit('break', x, y, 1, 60);
      if (own) v.shake(5);
      break;
    case 'nyokki_cook':
      snd(v, 'nyokki_dig', x);
      v.parts.emit('smoke', x, y, 1.2);
      break;
    case 'nyokki_grow':
      snd(v, 'drum_roll', x);
      break;
  }
}
