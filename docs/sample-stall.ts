// 書き方の見本(ゲームには入っていない)。おしくら: 台から押し出されたら負け。中身は手引き docs/STALL.md を先に読む
import { clamp } from '../src/core/dmath.ts';
import { word } from '../src/core/pad.ts';
import { rnd } from '../src/core/state.ts';
import type { Fx, Pads, View } from '../src/core/types.ts';
import { ago, byLv } from '../src/stalls/brain.ts';
import { PAL, actor, drawPops, fair, hudTime, mark, pop, shade, snd } from '../src/stalls/kit.ts';
import { drive, move, newBody, push } from '../src/stalls/phys.ts';
import type { Body } from '../src/stalls/phys.ts';
import { registerStall } from '../src/stalls/reg.ts';
import type { Outcome, StallArg } from '../src/stalls/reg.ts';

const FLOOR = 430;
const LIMIT = 60 * 30;
interface S {
  rng: number;
  k: number; // 始まってからのフレーム
  who: number[];
  b: Body[]; // 席の番号で引く(出ていない席の分もある)
  out: number[]; // 落ちたフレーム。-1=まだ
  end: number; // 決着してからのフレーム
}
function init(a: StallArg): S {
  return { rng: a.seed, k: 0, who: a.who, b: [0, 1, 2, 3].map((i) => newBody(150 + i * 80, FLOOR)), out: [-1, -1, -1, -1], end: 0 };
}
/** 台の半分の幅。だんだん狭くなる */
const half = (k: number): number => Math.max(60, 210 - k * 0.09);
function step(s: S, pads: Pads, fx: Fx): void {
  s.k++;
  const live = s.who.filter((i) => s.out[i] < 0);
  for (const i of live) {
    const b = s.b[i];
    if (drive(b, pads[i])) fx('osi_hop', b.x, b.y, i);
    const onTop = Math.abs(b.x - 270) < half(s.k) + 12;
    move(b, onTop && b.y <= FLOOR ? FLOOR : 2000);
    if (b.y > 600) {
      s.out[i] = s.k;
      fx('osi_drop', b.x, 590, i);
    }
  }
  for (const i of live) for (const j of live) if (i < j && push(s.b[i], s.b[j])) (s.b[i].vx -= 0.5), (s.b[j].vx += 0.5);
  if (live.length <= 1 || s.k >= LIMIT) s.end++;
}
function result(s: S): Outcome | null {
  if (s.end < 80) return null;
  // 長く残った人ほど上。同時に落ちたら同着
  const t = s.out.map((o) => (o < 0 ? LIMIT : o));
  return { rank: [0, 1, 2, 3].map((i) => (s.who.includes(i) ? s.who.filter((j) => t[j] > t[i]).length : -1)), score: [0, 1, 2, 3].map((i) => (s.who.includes(i) ? Math.round(t[i] / 6) / 10 : 0)) };
}
/** 真ん中へ戻る。上手な人ほど、速く気づき、正確 */
function bot(s: S, i: number, m: any, r: () => number, lv: number): number {
  const x = ago<number>(m, 'x', s.b[i].x, byLv(lv, [26, 18, 12])); // 自分の位置は、少し前に見た物
  if (s.k % 20 === 0 || m.aim === undefined) m.aim = 270 + (r() - 0.5) * byLv(lv, [190, 90, 30]);
  return Math.abs(x - m.aim) < 14 ? 0 : x < m.aim ? word('R') : word('L');
}
function draw(v: View, s: S, prev: S): void {
  const c = v.c;
  fair(v, 0.25);
  v.parts.draw(c, 'back');
  const w = half(s.k);
  c.fillStyle = PAL.wood;
  c.fillRect(270 - w, FLOOR, w * 2, 26);
  for (const i of s.who) {
    if (s.out[i] >= 0) continue;
    const b = s.b[i];
    if (b.y <= FLOOR) shade(c, b.x, FLOOR + 2, 22);
    actor(v, i, b, prev.b[i]);
    mark(v, i, b.x, b.y, 78, s.k);
  }
  v.parts.draw(c, 'front');
  drawPops(v);
  hudTime(v, LIMIT - s.k);
}
function onFx(v: View, name: string, x: number, y: number, a: number): void {
  if (name === 'osi_hop') snd(v, a === 1 ? 'jump0' : 'jump1', x, { who: a });
  if (name === 'osi_drop') {
    snd(v, 'splash', x, { who: a });
    v.parts.emit('splash', x, y);
    pop(v, 'ぼちゃん', x, y - 40);
    if (v.me === a) v.shake(6);
  }
}
registerStall<S>({
  id: 'sample', name: 'おしくら', how: '台から落ちないように、押し合う', ctl: 'move', unit: '秒',
  init, step, result, bot, draw, onFx,
  awards: (s) => s.who.filter((i) => s.out[i] >= 0 && s.out[i] < 300).map((i) => ({ who: i, name: '朝露', why: '5秒もたずに消えた' })),
  icon: (c, r) => ((c.fillStyle = PAL.michi), c.beginPath(), c.arc(0, 0, r * 0.7, 0, 7), c.fill()),
});
void clamp;
void rnd;
