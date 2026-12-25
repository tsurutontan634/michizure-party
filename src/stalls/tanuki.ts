// 狸はだれだ: 全員が同時にお題の絵を描く。1人だけ、お題が少しちがう(本人も知らない)。絵を見せ合って、仲間はずれを当てる。
// お題と手本の線は tanuki/words.ts、盤面は tanuki/board.ts、機械は tanuki/bot.ts、絵と音は tanuki/art.ts
import { registerStall } from './reg.ts';
import type { Award } from './reg.ts';
import { draw, icon, onFx } from './tanuki/art.ts';
import { DEMO_SEED, INK, blank, init, result, step, wordOf } from './tanuki/board.ts';
import type { S } from './tanuki/board.ts';
import { bot } from './tanuki/bot.ts';

function awards(s: S): Award[] {
  const out: Award[] = [];
  const men = s.who.filter((i) => i !== s.fox).length;
  for (const i of s.who) {
    const give = (name: string, why: string): number => out.push({ who: i, name, why });
    const w = wordOf(s, i).name;
    if (blank(s, i)) give('余白の美', '白い紙を、そのまま出した');
    else if (i === s.fox && !s.caught && s.got[i] === 0) give('化けの達人', '一人だけお題がちがうのに、0票');
    else if (i === s.fox && s.caught && s.got[i] === men) give('しっぽ丸出し', '全員に見やぶられた狸');
    else if (i === s.fox && s.vote[i] >= 0) give('葉っぱの一票', '自分が狸とも知らず、人を疑った');
    else if (i !== s.fox && s.got[i] >= 2) give('ぬれぎぬ画伯', `ちゃんと「${w}」を描いたのに ${s.got[i]}票`);
    else if (s.m[i] <= 2) give('ひと筆の人', `線${s.m[i]}本で、${w}と言いはる`);
    else if (s.n[i] >= INK) give('描きこみ職人', '墨を使い切った');
    else if (s.hit[i] && s.who.filter((j) => s.hit[j]).length === 1) give('目きき', '狸を見ぬいたのは、この人だけ');
  }
  return out;
}
registerStall<S>({
  id: 'tanuki', name: '狸はだれだ', how: '1人だけ お題がちがう。絵で見やぶれ!', ctl: 'touch', music: 'ch3',
  demo: { seed: DEMO_SEED, from: 1, len: 500 },
  init, step, result, bot, draw, onFx, awards, icon,
});
