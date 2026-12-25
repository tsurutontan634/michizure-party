// 福笑い: 目や鼻を、勘で貼る。貼ると見えなくなり、最後に4人の顔がいっせいに出る
import { bot } from './fukuwarai/bot.ts';
import { awards, init, result, step } from './fukuwarai/board.ts';
import type { S } from './fukuwarai/board.ts';
import { draw, icon } from './fukuwarai/draw.ts';
import { onFx } from './fukuwarai/sound.ts';
import { registerStall } from './reg.ts';

registerStall<S>({
  id: 'fukuwarai', name: '福笑い', how: '目や鼻を指で運び、勘で貼る。貼ると消える', ctl: 'touch',
  demo: { seed: 124, from: 1110, len: 540 },
  init, step, result, bot, draw, onFx, awards,
  icon,
});
