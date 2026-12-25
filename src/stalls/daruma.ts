// だるまさん: だるまさんがころんだ。鬼は、遊んでいる人の1人。1番ごとに交代する。
// 盤面は daruma/sim.ts、機械は bot.ts、絵は art.ts と stone.ts、音は sound.ts
import { BTN } from '../core/types.ts';
import { icon, draw, onFx } from './daruma/art.ts';
import { bot } from './daruma/bot.ts';
import { BACK, CHANT, FULL, NEED, RUN, STARE, ahead, awards, init, oniOf, result, runners, step } from './daruma/sim.ts';
import type { S } from './daruma/sim.ts';
import { registerStall } from './reg.ts';

registerStall<S>({
  id: 'daruma',
  name: 'だるまさん',
  how: '鬼が見たら止まれ! となりは どつけ!',
  ctl: 'two',
  btn: { B: 'すすむ', A: 'どつく' },
  btnOf: (s, me) => (me === oniOf(s) ? { B: 'となえる', A: s.ph === STARE ? 'にらむ' : 'ふりむく' } : { B: 'すすむ', A: 'どつく' }),
  music: 'mini_fast',
  demo: { seed: 2, from: 1840, len: 330 },
  init, step, result, bot, draw, onFx, awards, icon,
  hot(s, me) {
    if (me === oniOf(s)) return s.ph !== CHANT || s.n >= FULL ? 0 : s.n >= NEED ? BTN.B | BTN.A : BTN.B;
    if (!s.who.includes(me)) return 0;
    const r = s.r[me];
    // 前に手がとどく人が居たら、どつくも光らせる
    const hit = r.st === RUN && r.cool === 0 && r.slide === 0 && s.ph === CHANT && s.n >= NEED && ahead(s, me, runners(s)) >= 0 ? BTN.A : 0;
    return hit | (s.ph === BACK || (s.ph === CHANT && s.n < NEED && r.st === RUN) ? BTN.B : 0);
  },
});
