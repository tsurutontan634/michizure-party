// しらんぷり: 全員でたこ焼きを食べ、わさび入りを引いた人は顔に出さずにごまかす。ほかの人は、だれが当たったかを当てる。
// 盤面と機械は wasabi/play.ts、絵と音は wasabi/draw.ts
import { registerStall } from './reg.ts';
import type { Award } from './reg.ts';
import { draw, icon, onFx } from './wasabi/draw.ts';
import { bot, init, result, step } from './wasabi/play.ts';
import type { S } from './wasabi/play.ts';

function awards(s: S): Award[] {
  const out: Award[] = [];
  const used = new Set<number>();
  const give = (list: readonly number[], lo: number, name: string, why: (n: number) => string): void => {
    let best = -1;
    for (const i of s.who) if (!used.has(i) && list[i] >= lo && (best < 0 || list[i] > list[best])) best = i;
    if (best < 0) return;
    used.add(best);
    out.push({ who: best, name, why: why(list[best]) });
  };
  give(s.nFool, 1, '千両役者', (n) => (n > 1 ? `${n}回も だまし通した` : 'わさびを食べて、しらんぷり'));
  give(s.nBurn, 1, '人間かまど', (n) => (n > 1 ? `${n}回も 自分で火を吹いた` : 'もぐもぐ中に 火を吹いた'));
  give(s.nHit, 2, '名探偵', (n) => `${n}回 見ぬいた`);
  give(s.nBlame, 3, 'ぬれぎぬ王', (n) => `何もしていないのに ${n}票`);
  give(s.nDrop, 1, 'お残し', () => 'たこ焼きを ころがした');
  give(s.nSweat, 4, '大汗かき', (n) => `汗を ${n}つぶ`);
  return out;
}
registerStall<S>({
  id: 'wasabi', name: 'しらんぷり', how: 'わさび入りは だれ? 顔に出すな!', ctl: 'touch', music: 'ch3',
  // たこ焼きを指でおさえる所から、投票、種明かしまで
  demo: { seed: 7, from: 380, len: 690 },
  init, step, result, bot, draw, onFx, awards, icon,
});
