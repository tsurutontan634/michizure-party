// 進行役(大会の流れ)の試験。本物の屋台を機械に遊ばせながら、人の代わりにでたらめな入力も流して、必ず最後まで行くことを確かめる
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { pickBits, touchBits, word } from '../src/core/pad.ts';
import { clone, hashState } from '../src/core/state.ts';
import type { Cue, Seat } from '../src/core/types.ts';
import { HOW_MAX, director, isLast, newWorld, rankPt } from '../src/game/director.ts';
import { PICK, awake, seated } from '../src/game/world.ts';
import type { World } from '../src/game/world.ts';
import { STALLS } from '../src/stalls/index.ts';

const NOFX = (): void => {};
const cue = (kind: Cue['kind'], seat: number, name?: string): Cue => ({ frame: 0, seat: seat as Seat, kind, name, look: { hat: 2, color: 0 } });
const lcg = (seed: number): (() => number) => {
  let r = (seed * 7919 + 17) >>> 0;
  return () => ((r = (Math.imul(r, 1103515245) + 12345) >>> 0) / 4294967296);
};
/** 人の代わり。押すべき所で押し、遊んでいる間はでたらめに触る */
function human(w: World, net: number, r: () => number): number {
  const me = w.at[net];
  const s = w.scene;
  if (me < 0) return 0;
  const every = (n: number): boolean => w.f % n < 3;
  switch (s.t) {
    case 'lobby': return net === 0 && s.k > 30 && every(20) ? pickBits(PICK.START) : r() < 0.3 ? word('R', 'A') : word('L');
    case 'how': case 'result': return every(20) ? pickBits(PICK.START) : 0;
    case 'choose': return s.who === me && s.k > 20 && every(20) ? pickBits(PICK.ITEM + Math.floor(r() * 3)) : 0;
    case 'tie': return every(20) ? pickBits(PICK.ITEM + Math.floor(r() * 4)) : 0;
    case 'play': return Math.floor(r() * 64) | touchBits(r() * 540, r() * 600, r() < 0.7);
    default: return 0;
  }
}
/** 大会を1回。until で止める。毎回、控えから計算し直しても同じになるかを、ときどき見る */
function run(seed: number, men: number, len: number, cpu: number, at: (w: World, f: number) => Cue[] = () => [], max = 60 * 60 * 14): { w: World; f: number; seen: string[] } {
  const w = newWorld(seed, 'おや');
  w.len = len;
  w.cpu = cpu;
  const r = lcg(seed);
  const seen: string[] = [];
  let hold = [0, 0, 0, 0];
  for (let f = 0; f < max; f++) {
    const cues = f === 0 ? Array.from({ length: men - 1 }, (_, i) => cue('join', i + 1, '人' + (i + 1))) : at(w, f);
    if (f % 3 === 0) hold = [0, 1, 2, 3].map((n) => (n < men ? human(w, n, r) : 0));
    if (f % 701 === 0) {
      const t = clone(w);
      const u = clone(w);
      director.step(t, hold, NOFX, cues);
      director.step(u, hold, NOFX, cues);
      assert.equal(hashState(t), hashState(u));
    }
    director.step(w, hold, NOFX, cues);
    if (seen.at(-1) !== w.scene.t) seen.push(w.scene.t);
    if (w.scene.t === 'final' && w.scene.k > 10) return { w, f, seen };
  }
  assert.fail(`終わらない: ${w.scene.t} ${seen.join(' ')}`);
}

test('大会が最後の表彰まで進む(2〜4人、機械あり・なし)', () => {
  for (const [seed, men, len, cpu] of [[1, 1, 3, 3], [2, 2, 3, 0], [3, 3, 3, 1], [4, 4, 5, 0]] as const) {
    const { w, seen } = run(seed, men, len, cpu);
    const c = w.cup!;
    assert.equal(c.hist.length, Math.min(len, STALLS.length), seen.join(' '));
    assert.equal(seated(w).length, Math.max(2, Math.min(4, men + cpu)));
    // 点は、履歴の合計と合う
    for (let i = 0; i < 4; i++) assert.equal(c.pt[i], c.hist.reduce((a, h) => a + h.gain[i], 0));
    const rk = rankPt(w).filter((x) => x >= 0);
    assert.equal(Math.min(...rk), 0);
    assert.ok(isLast(c) || c.no === c.n);
  }
});
test('同じ屋台は、全部回るまで2度出ない', () => {
  if (STALLS.length < 5) return;
  const { w } = run(11, 2, 5, 2);
  assert.equal(new Set(w.cup!.hist.map((h) => h.id)).size, 5);
});
test('遊んでいる途中で抜けると機械が代わり、戻ると続きから。待合室へ戻ると席が空く', () => {
  let out = -1;
  const { w } = run(7, 3, 3, 1, (w, f) => {
    if (w.scene.t === 'play' && w.scene.ph === 'play' && out < 0) return (out = f), [cue('leave', 2)];
    if (out > 0 && f === out + 200) return assert.equal(w.seats[w.at[2]].away, 2), [cue('back', 2)];
    if (out > 0 && f === out + 210) assert.ok(awake(w, w.at[2]));
    if (out > 0 && f === out + 300) return [cue('leave', 1)];
    return [];
  });
  assert.equal(w.seats[w.at[1]].away, 2);
  // 部屋へ戻る
  for (let f = 0; f < 600 && w.scene.t !== 'lobby'; f++) director.step(w, f % 20 < 3 ? [pickBits(PICK.BACK), 0, 0, 0] : [0, 0, 0, 0], NOFX, []);
  assert.equal(w.scene.t, 'lobby');
  assert.equal(w.at[1], -1);
  assert.equal(w.seats.filter((s) => s.on === 1).length, 2);
});
test('途中から入った人は、機械の席を引きつぐ', () => {
  let ok = false;
  run(9, 1, 3, 3, (w, f) => {
    if (w.scene.t === 'play' && w.scene.k === 100 && w.at[3] < 0) return [cue('join', 3, 'あとから')];
    if (w.at[3] >= 0) ok = w.seats[w.at[3]].name === 'あとから' && w.seats[w.at[3]].on === 1;
    void f;
    return [];
  });
  assert.ok(ok);
});
test('だれも押さなくても、時間が来れば始まる', () => {
  const w = newWorld(3, 'おや');
  director.step(w, [pickBits(PICK.START), 0, 0, 0], NOFX, []);
  for (let f = 0; f < HOW_MAX + 200; f++) director.step(w, [0, 0, 0, 0], NOFX, []);
  assert.equal(w.scene.t, 'play');
});
test('親だけが、途中でやめて待合室へ戻せる', () => {
  const w = newWorld(3, 'おや');
  director.step(w, [0, 0, 0, 0], NOFX, [cue('join', 1, 'こ')]);
  director.step(w, [pickBits(PICK.START), 0, 0, 0], NOFX, []);
  for (let f = 0; f < 60; f++) director.step(w, [0, 0, 0, 0], NOFX, []);
  assert.equal(w.scene.t, 'how');
  for (let f = 0; f < 60; f++) director.step(w, [0, pickBits(PICK.ABORT), 0, 0], NOFX, []);
  assert.equal(w.scene.t, 'how');
  for (let f = 0; f < 60; f++) director.step(w, [f < 3 ? pickBits(PICK.ABORT) : 0, 0, 0, 0], NOFX, []);
  assert.equal(w.scene.t, 'lobby');
});
test('主役の交代: 空きか機械の席へだけ移れる。名前はついてくる', () => {
  const w = newWorld(3, 'おや');
  director.step(w, [0, 0, 0, 0], NOFX, [cue('join', 1, 'こ')]);
  assert.deepEqual(w.at, [0, 1, -1, -1]);
  director.step(w, [pickBits(PICK.SEAT + 1), 0, 0, 0], NOFX, []);
  assert.equal(w.at[0], 0);
  director.step(w, [0, 0, 0, 0], NOFX, []);
  director.step(w, [pickBits(PICK.SEAT + 3), 0, 0, 0], NOFX, []);
  assert.equal(w.at[0], 3);
  assert.equal(w.seats[3].name, 'おや');
  assert.equal(w.seats[3].on, 1);
  assert.equal(w.seats[0].on, 2);
});
