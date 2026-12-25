// 落とし穴: 6枚の床のうち、落ちる床を、1人が1枚ずつだけ知っている。教えるか、黙るか、うそをつくか
import { bot } from './ana/bot.ts';
import { TALK, draw, icon, onFx } from './ana/draw.ts';
import { SAY_NG, SAY_OK, canSay, init, result, step } from './ana/rule.ts';
import type { S } from './ana/rule.ts';
import { registerStall } from './reg.ts';
import type { Award } from './reg.ts';

function awards(s: S): Award[] {
  const out: Award[] = [];
  const give = (who: number, name: string, why: string): void => void (!out.some((a) => a.who === who || a.name === name) && out.push({ who, name, why }));
  const top = (q: readonly number[]): number => s.who.reduce((a, i) => (q[i] > q[a] ? i : a), s.who[0]);
  const a = top(s.act);
  if (s.act[a]) give(a, '千両役者', '落ちる床で知らん顔。寸前で逃げた');
  const t = top(s.tricks);
  if (s.tricks[t] >= 3) give(t, 'きつねの弟子', `自分の秘密で${s.tricks[t]}回、人が落ちた`);
  const o = top(s.own);
  if (s.own[o]) give(o, '策におぼれた', '落ちると知っていて、落ちた');
  const f = top(s.falls);
  if (s.falls[f] >= 4) give(f, '池の主', `6回のうち${s.falls[f]}回、池にいた`);
  const c = top(s.coins);
  if (s.coins[c] >= 2) give(c, '小判の虫', '小判の床で、生きのこった');
  for (const i of s.who) if (s.falls[i] <= 1) give(i, '石橋たたき', s.falls[i] ? '落ちたのは、たったの1回' : '1回も落ちなかった');
  return out;
}

registerStall<S>({
  id: 'ana', name: '落とし穴', how: '落ちる床を1人1枚知っている。教える?だます?', ctl: 'move', music: 'ch3',
  demo: { seed: 138, from: 1041, len: 455 },
  init, step, result, bot, draw, onFx, awards, icon,
  taps: (s, me) => (canSay(s, me) ? TALK.map((b) => ({ key: b.key, x: b.x, y: b.y, w: b.w, h: b.h, pick: b.key === 'ng' ? SAY_NG : SAY_OK })) : []),
});
