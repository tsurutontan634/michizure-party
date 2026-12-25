// 本物の進行役と屋台を、模擬の線で4台につないで遊ばせる(net-play.ts)。くわしい数字は node tools/net-stalls.ts
import assert from 'node:assert/strict';
import test from 'node:test';
import { Fair, compare } from './net-play.ts';
import { PICK } from '../src/game/world.ts';
import type { World } from '../src/game/world.ts';
import { STALLS } from '../src/stalls/index.ts';

const WIFI = { base: 6, jitter: 10, loss: 0.005 };
const SLOW = { base: 40, jitter: 30, loss: 0.03 };
const BAD = { base: 90, jitter: 60, loss: 0.08, spike: 0.03 };

test('一覧の番号は、画面が遅くても回線が悪くても、1回押したら1回だけ効く', () => {
  for (const hz of [120, 60, 45, 30, 20])
    for (const c of [WIFI, SLOW, BAD]) {
      const g = new Fair(hz, [c, c], 1000 / hz);
      g.run(3000);
      const { truth } = g.host;
      truth.length = 0;
      const a = g.guests[0];
      for (let i = 0; i < 4; i++) {
        g.host.picks.push(PICK.LEN); // 軒数を替える
        const free = g.host.board.world.seats.findIndex((s) => s.on === 2);
        a.picks.push(PICK.SEAT + free, PICK.SEAT + a.me); // 空いている主役に替わり、すばやく元へ戻る
        g.run(1200);
      }
      const n = (name: string): number => truth.filter((e) => e.n === name).length;
      assert.deepEqual([n('ui_move'), n('ui_ok')], [4, 8], `${hz}回/秒 片道${c.base}ms`);
    }
});

for (const d of STALLS)
  test(`${d.name}: 遅い回線の4台で、結果まで同じ`, () => {
    for (const [seed, hz] of [[3, 60], [4, 30]]) {
      const g = new Fair(seed, [SLOW, WIFI, SLOW], 1000 / hz);
      for (const p of g.all) p.whim = 1.5;
      g.play(d.id);
      const end = g.all.map((p) => p.board.world.scene as any).map((s) => [s.t, s.id, s.rank, s.score]);
      assert.equal(end[0][0], 'result');
      for (const e of end) assert.deepEqual(e, end[0]);
      for (const p of g.all) {
        assert.deepEqual([p.desyncs, p.errors], [[], []]);
        for (const [f, h] of p.hashes) if (g.host.hashes.has(f)) assert.equal(h, g.host.hashes.get(f), `${f} フレーム目`);
        assert.deepEqual(compare(p, g.host.truth).lost, [], '鳴らなかった出来事');
      }
    }
  });

test('大会を、最初の屋台から表彰まで。途中で線が切れたり、画面が止まったりしても、同じ順位で終わる', () => {
  for (const seed of [1, 2]) {
    const g = new Fair(seed, [SLOW, WIFI, BAD]);
    g.run(2500);
    g.host.picks.push(PICK.START);
    const seen = new Set<string>();
    let n = 0;
    const w = (): World => g.host.board.world;
    while (w().scene.t !== 'final' || (w().scene as { k: number }).k < 200) {
      g.run(500);
      seen.add(w().scene.t);
      assert.ok(++n < 1600, `終わらない ${w().scene.t}`);
      if (n < 6 || w().scene.t === 'final') continue;
      // 札・道連れ・「つぎへ」を、めいめいに押す
      if (w().scene.t !== 'play') for (const [i, p] of g.all.entries()) if ((n + i) % 3 === 0) p.picks.push(w().scene.t === 'result' ? PICK.START : PICK.ITEM + ((n + i) % 4));
      const k = Math.floor(n / 40) % 3;
      if (n % 40 === 10) g.nets[k].cut();
      if (n % 40 === 16) g.nets[k].heal();
      if (n % 40 === 25) g.guests[k].every = 1000; // 画面が消えた
      if (n % 40 === 31) g.guests[k].every = 1000 / 60;
    }
    for (const x of g.nets) x.heal();
    for (const p of g.guests) p.every = 1000 / 60;
    g.run(6000);
    for (const t of ['how', 'play', 'result', 'choose', 'final']) assert.ok(seen.has(t), t);
    const end = g.all.map((p) => [p.board.world.scene.t, (p.board.world.scene as any).rank, p.board.world.cup]);
    for (const e of end) assert.deepEqual(e, end[0]);
    for (const p of g.all) {
      assert.deepEqual([p.desyncs, p.errors], [[], []]);
      for (const [f, h] of p.hashes) if (g.host.hashes.has(f)) assert.equal(h, g.host.hashes.get(f), `${f} フレーム目`);
    }
  }
});
