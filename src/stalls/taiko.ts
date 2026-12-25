// まわし太鼓: 親が作った1小節のリズムを、親もふくめて、いっせいに打ち返す
import { registerStall } from './reg.ts';
import { draw, icon, onFx } from './taiko/look.ts';
import { awards, bot, init, result, step } from './taiko/rule.ts';
import type { S } from './taiko/rule.ts';

registerStall<S>({
  id: 'taiko',
  name: 'まわし太鼓',
  how: 'お手本をおぼえて、いっせいに打ち返せ',
  ctl: 'two',
  btn: { A: 'ドン', B: 'カッ' },
  music: null,
  demo: { seed: 3, from: 240, len: 430 },
  init, step, result, bot, draw, onFx, awards, icon,
});
