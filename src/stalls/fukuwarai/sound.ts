// 福笑い: 出来事を、音と粒に変える。置いている間の音は、本人の端末でだけ鳴らす
import { registerSfx } from '../../audio/index.ts';
import type { View } from '../../core/types.ts';
import { PAL, pop, snd } from '../kit.ts';
import { cellX, cellY } from './board.ts';

registerSfx('fukuwarai_peta', (k) => {
  k.noise({ kind: 'bp', f: 1500, q: 0.8, dur: 0.05, vol: 1.3 });
  k.taiko({ kind: 'pon', rate: 1.2, vol: 1.05 });
  k.tone({ f: [[0, 520], [0.16, 180]], dur: 0.17, at: 0.03, vol: 0.65 });
}, { pri: 2 });
registerSfx('fukuwarai_bara', (k) => {
  // 目鼻が飛び散る
  for (let n = 0; n < 6; n++) k.tone({ type: 'triangle', f: [[0, 500 + n * 130], [0.12, 1100 + n * 150]], dur: 0.12, at: n * 0.055, vol: 1.95 });
}, { pri: 2, vary: 0 });
registerSfx('fukuwarai_nuno', (k) => {
  k.noise({ kind: 'bp', f: [[0, 700], [0.14, 2400], [0.3, 900]], q: 0.7, dur: 0.3, a: 0.05, vol: 1.45 });
}, { pri: 1 });
registerSfx('fukuwarai_ha', (k) => {
  for (const [n, f] of [[0, 330], [1, 400]]) k.tone({ type: 'reed', f: [[0, f], [0.13, f * 1.25]], dur: 0.15, a: 0.03, at: n * 0.24, vol: 3.3, lp: 1800 });
}, { pri: 2, vary: 0 });
registerSfx('fukuwarai_kushon', (k) => {
  k.noise({ kind: 'bp', f: [[0, 2600], [0.09, 1500], [0.4, 500]], q: 0.6, dur: 0.42, a: 0.004, vol: 1.3 });
  k.tone({ type: 'reed', f: [[0, 760], [0.08, 420], [0.26, 240]], dur: 0.28, at: 0.03, vol: 0.9, lp: 2600 });
}, { pri: 3, vary: 0 });
registerSfx('fukuwarai_za', (k) => {
  k.taiko({ kind: 'oo_soft', rate: 1.5, vol: 0.9 });
  k.noise({ kind: 'lp', f: 900, dur: 0.09, vol: 0.8 });
}, { pri: 2 });

/** 部品がはまるたびに、少しずつ高くなる */
const RISE = [1, 1.06, 1.12, 1.19, 0.84];
const LAUGH = ['voice_wow0', 'voice_yay0', 'voice_wow1', 'voice_yay1'];
export function onFx(v: View, name: string, x: number, y: number, a: number, b: number): void {
  const mine = v.me === a;
  switch (name) {
    case 'fuku_open':
      snd(v, 'fukuwarai_nuno');
      snd(v, 'drum_don', 270, { vol: 0.8 });
      return;
    case 'fuku_scatter':
      snd(v, 'fukuwarai_bara');
      return;
    case 'fuku_start':
      snd(v, 'whistle');
      return;
    case 'fuku_grab':
      snd(v, 'grab', x, { who: a, own: true, vol: 0.7 });
      return;
    case 'fuku_put':
      if (!mine) return;
      snd(v, 'fukuwarai_peta', x, { who: a, own: true });
      v.parts.emit('ring', x, y);
      if (b === 2) pop(v, 'ぽとり…', x, y - 60);
      else pop(v, 'ぺたっ', x, y - 66, { color: PAL.goldL });
      v.shake(2);
      return;
    case 'fuku_blind':
      snd(v, 'fukuwarai_nuno', x, { who: a, own: true });
      return;
    case 'fuku_done':
      snd(v, 'ui_ok', x, { who: a });
      return;
    case 'fuku_tickle':
      snd(v, 'fukuwarai_ha', x);
      return;
    case 'fuku_sneeze':
      snd(v, 'fukuwarai_kushon', x);
      if (mine) {
        v.shake(5);
        pop(v, b > 0 ? `${b}人の部品が ぐるぐる!` : 'もう、だれもいなかった…', 270, 210, { size: 32, color: PAL.goldL, life: 1.3 });
      }
      return;
    case 'fuku_gust':
      if (mine) v.shake(7);
      return;
    case 'fuku_line':
      snd(v, 'drum_ka');
      return;
    case 'fuku_roll':
      snd(v, 'drum_roll');
      return;
    case 'fuku_pon':
      snd(v, 'drum_don', x, { rate: RISE[a] });
      v.shake(a === 4 ? 6 : 3);
      return;
    case 'fuku_alive':
      LAUGH.forEach((n, i) => i % 2 === 0 && snd(v, n, cellX(i) + 129));
      return;
    case 'fuku_ask':
      snd(v, 'bell');
      return;
    case 'fuku_self':
      snd(v, 'ui_error', x, { who: a, own: true });
      if (mine) pop(v, '自分には、入れられない', x, y - 30, { size: 26 });
      return;
    case 'fuku_vote':
      // だれに入れたかは、しめきりまで秘密
      snd(v, 'ui_ok', x, { who: a, own: true });
      if (mine) v.parts.emit('ring', x, y);
      return;
    case 'fuku_close':
      snd(v, 'drum_ka');
      return;
    case 'fuku_sim':
      snd(v, 'tick');
      return;
    case 'fuku_pt':
      snd(v, 'drum_don');
      return;
    case 'fuku_zab':
      snd(v, 'fukuwarai_za', x);
      v.parts.emit('dust', x, y);
      pop(v, '+2', cellX(a) + 170, cellY(a) + 170, { size: 34, color: PAL.goldL });
      if (mine) v.shake(3);
      return;
    case 'fuku_best':
      snd(v, 'fanfare');
      v.parts.emit('confetti', 130, 160);
      v.parts.emit('confetti', 410, 160);
      if (mine) v.shake(6);
  }
}
