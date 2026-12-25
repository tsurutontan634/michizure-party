// 金魚すくい: 1つの池を、全員のポイでかき回す。盤面は kingyo/sim.ts、機械は kingyo/bot.ts、絵と音は kingyo/art.ts
import { draw, icon, onFx } from './kingyo/art.ts';
import { bot } from './kingyo/bot.ts';
import { init, over, step } from './kingyo/sim.ts';
import type { S } from './kingyo/sim.ts';
import { rankBy, registerStall } from './reg.ts';
import type { Award, Outcome } from './reg.ts';

const result = (s: S): Outcome | null => (over(s) ? { rank: rankBy(s.who, s.score), score: [...s.score] } : null);

/** 1人1つまで。めずらしい順に見て、当てはまった物を渡す */
function awards(s: S): Award[] {
  const out: Award[] = [];
  for (const i of s.who) {
    const p = s.p[i];
    const [red, black, big, koi] = p.bag;
    const give = (name: string, why: string): number => out.push({ who: i, name, why });
    if (p.trick) give('しめしめ', '大ごいは、相手だけに上げさせた');
    else if (p.slap > 1) give('ほっぺ赤飯', '往復びんたを、2回もらった');
    else if (p.slap) give('往復びんた', '大ごいに、1人でいどんだ');
    else if (koi > 1) give('鯉の乗り手', '大ごいで、池を2周した');
    else if (p.best >= 4) give('ごっそり', `1回で${p.best}匹すくった`);
    else if (red + black + big === 0) give('見学', '金魚を1匹もこわがらせなかった');
    else if (p.rip >= 6) give('紙やぶり', `ポイを${p.rip}本だめにした`);
    else if (big >= 4) give('大物ねらい', `出目金を${big}匹すくった`);
  }
  return out;
}

registerStall<S>({
  id: 'kingyo', name: '金魚すくい', how: 'そっと近づけて、指をはなしてすくう', ctl: 'touch',
  demo: { seed: 346, from: 30, len: 300 },
  init, step, result, bot, draw, onFx, awards, icon,
});
