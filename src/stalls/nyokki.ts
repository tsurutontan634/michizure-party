// にょっき(たけのこにょっき)。だれともかぶらない間で、土から飛び出す。あとに出るほど高い点、でも最後の1人は0点。
//  ちょんと押す=飛び出す(押した時刻で比べる)。押しっぱなし=土がもぞもぞ動くだけの「ふり」。
//  押し始めの半秒は、本番もふりも同じ見た目なので、ほかの人には区別がつかない。
//  決まりと機械の相手=nyokki/rule.ts 物の絵=figure.ts 場面=scene.ts 音=sound.ts
import { icon } from './nyokki/figure.ts';
import { bot, init, result, step } from './nyokki/rule.ts';
import type { S } from './nyokki/rule.ts';
import { draw } from './nyokki/scene.ts';
import { onFx } from './nyokki/sound.ts';
import { registerStall } from './reg.ts';
import type { Award } from './reg.ts';

/** 一言。[数え, いくつから, 名前, わけ] を上から見て、最初に当てはまる物 */
function awards(s: S): Award[] {
  const list: [number, number, string, string][] = [
    [0, 3, '石頭', '回 ごっつんこした'],
    [1, 3, '炊きたて', '回 たけのこごはんになった'],
    [4, 2, '大トリ', '回 ぎりぎりで飛び出した'],
    [2, 4, 'もぞもぞ名人', '回 出るふりをした'],
    [3, 3, '朝いちばん', '回 いちばんに飛び出した'],
  ];
  const out: Award[] = [];
  for (const i of s.who) {
    const q = list.find(([n, min]) => s.cnt[i][n] >= min);
    if (q) out.push({ who: i, name: q[2], why: `${s.cnt[i][q[0]]}${q[3]}` });
  }
  return out;
}

registerStall<S>({
  id: 'nyokki', name: 'にょっき', how: 'かぶらず飛び出せ。最後の1人は0点', ctl: 'jump', btn: { A: 'にょっき' }, music: 'mini_groove',
  demo: { seed: 61, from: 84, len: 306 },
  init, step, result, bot, draw, onFx, awards, icon,
});
