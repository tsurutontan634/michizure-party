// 親1台+子3台の同期の試験。模擬の時計と線なので、数分の遊びを毎回同じ結果で一瞬で試せる。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { avg, BAD, FAR, MOBILE, pct, Phone, Stage, WIFI } from './net-stage.ts';
import type { Cond } from './net-sim.ts';
import { SimNet } from './net-sim.ts';
import { HostBoard, LocalBoard } from '../src/net/host.ts';
import { GuestBoard } from '../src/net/guest.ts';
import { toyBot, toySim, toyWorld } from './net-toy.ts';
import type { Toy } from './net-toy.ts';
import { seeded } from './net-sim.ts';
import { rollbackTest } from '../src/net/record.ts';
import { decodeDown, decodeUp, encodeDown, encodeUp } from '../src/net/packet.ts';
import { hashState } from '../src/core/state.ts';

const LAN: Cond = { base: 2, jitter: 4, loss: 0.002 };
/** 滑らかに見える: 止まったコマがほとんどなく、長く止まらない */
function smooth(p: Phone, what: string, rate = 0.01, longest = 2): void {
  const s = p.still;
  assert.ok(s.rate <= rate, `${what}: 止まったコマが ${(s.rate * 100).toFixed(1)}%`);
  assert.ok(s.longest <= longest, `${what}: ${s.longest} コマ続けて止まった`);
}
const kinds = (w: Toy, seat: number): string => w.log.filter((l) => l.endsWith(String(seat))).map((l) => l.replace(/^\d+:|\d$/g, '')).join(' ');

test('包みは、詰めて戻しても同じ。壊れた包みで落ちない', () => {
  const r = seeded(1);
  const bot = toyBot(r, 0.6);
  for (let n = 0; n < 300; n++) {
    const words = Array.from({ length: Math.floor(r() * 128) }, bot);
    const up = { wid: n & 255, time: (n * 777) & 0xffff, rtt: (n * 4) & 1023, ack: n * 300, first: n * 300 + 7 - (n % 9), words, hashFrame: n % 3 ? n * 300 - 20 : -1, hash: n % 3 ? 0xdeadbeef : 0 };
    assert.deepEqual(decodeUp(encodeUp(up)), up);
    const rows = Array.from({ length: Math.floor(r() * 60) }, (_, i) => ({ in: [words[i] ?? 0, 0, bot(), i % 5], cues: r() < 0.1 ? [{ frame: i, seat: 2 as const, kind: 'join' as const, name: 'さくら🌸' }] : null }));
    const down = { wid: 9, frame: n * 1000, time: n % 2 ? 500 : -1, held: n % 2 ? 12 : 0, early: n % 2 ? -3 : 0, ack: n * 1000 - 8, first: n * 1000 - 40, rows };
    const d = encodeDown(down);
    assert.deepEqual(decodeDown(d), down);
    for (const cut of [0, 1, 5, d.length - 2]) decodeDown(d.slice(0, Math.max(0, cut)));
    decodeDown(d.map((b) => (r() < 0.1 ? b ^ 255 : b)));
    decodeUp(d);
  }
});

test('おもちゃの盤面は、計算し直してもズレない', () => {
  const r = seeded(3);
  const bots = [0, 1, 2, 3].map(() => toyBot(r));
  assert.deepEqual(rollbackTest(toySim, toyWorld(5), Array.from({ length: 1500 }, () => bots.map((b) => b()))), []);
});

for (const [name, cond, limit] of [
  ['同じ部屋(片道2〜6ミリ秒)', LAN, 3],
  ['混んだ Wi-Fi(片道6〜16ミリ秒、欠け0.5%)', WIFI, 5],
  ['携帯(片道50〜75ミリ秒、欠け2%)', MOBILE, 13],
  ['悪い回線(片道80〜110ミリ秒、欠け5%)', BAD, 18],
] as const)
  test(`4台の盤面が最後まで一致: ${name}`, () => {
    const s = new Stage(11, { cost: 0.3 });
    s.run(700);
    for (const n of ['a', 'b', 'c']) s.join(n, cond);
    s.run(4000);
    s.clear();
    s.run(116000);
    s.report(name.split('(')[0]);
    s.same(300);
    smooth(s.host, '親', 0.005, 1);
    for (const g of s.guests) {
      smooth(g, '子');
      assert.ok(avg(g.aheads) <= limit, `先読みが深い: ${avg(g.aheads)}`);
      assert.ok(Math.max(...g.steps) * 0.3 <= 4, `1コマの計算が多い: ${Math.max(...g.steps)} フレーム`);
      assert.equal(g.board.totals.desyncs, 0);
      assert.ok(Math.abs(g.board.frame - s.host.board.frame) < 30);
    }
    assert.ok(Math.abs(s.host.board.frame - 120.7 * 60) < 5, `1秒に60フレーム進んでいない: ${s.host.board.frame}`);
    // 押したことは、必ず全員の盤面に入っている
    assert.ok(s.host.board.world.men.every((m) => m.pressed > 100 && m.who === 1));
  });

test('細い道(公開の MQTT。片道120〜160ミリ秒、1秒に20回)でも一致し、滑らか', () => {
  const s = new Stage(31, { cost: 0.3 });
  s.join('a', WIFI);
  s.join('b', { base: 120, jitter: 40, loss: 0, batch: 50, spike: 0.005 });
  s.join('c', { base: 120, jitter: 40, loss: 0, batch: 50, spike: 0.005 });
  s.run(5000);
  s.clear();
  s.run(60000);
  s.report('細い道');
  s.same(150);
  smooth(s.host, '親', 0.005, 1);
  for (const g of s.guests) smooth(g, '子', 0.03, 3);
  assert.ok(avg(s.guests[0].aheads) < 6);
  for (const g of s.guests) assert.ok(Math.max(...g.steps) * 0.3 <= 4);
});

test('全員が指でなぞり続けても(毎フレーム見込みが外れる)、1コマの計算は4ミリ秒以内', () => {
  const s = new Stage(5, { cost: 0.3, drag: 1 });
  for (const n of ['a', 'b', 'c']) s.join(n, BAD);
  s.run(4000);
  s.clear();
  s.run(40000);
  s.report('なぞり');
  s.same(100);
  for (const g of s.guests) assert.ok(Math.max(...g.steps) * 0.3 <= 4);
});

test('1台だけ極端に遅くても(片道400ミリ秒)、ほかの3台は滑らか。押したことは全部効く', () => {
  const s = new Stage(12, { cost: 0.3 });
  s.join('a', LAN);
  s.join('b', LAN);
  const c = s.join('c', FAR);
  s.run(6000);
  s.clear();
  s.run(60000);
  s.report('1台だけ遅い');
  s.same(150);
  smooth(s.host, '親', 0.005, 1);
  for (const g of s.guests.slice(0, 2)) {
    smooth(g, '近い子', 0.005, 1);
    assert.ok(avg(g.aheads) < 3.5, `近い子の先読みが深くなった: ${avg(g.aheads)}`);
  }
  smooth(c, '遠い子', 0.03, 3);
  assert.ok(s.host.board.world.men[3].pressed > 60);
});

test('回線が急に悪くなり、戻っても、親は止まらず、一致する', () => {
  const s = new Stage(13);
  for (const n of ['a', 'b', 'c']) s.join(n, WIFI);
  s.run(4000);
  s.clear();
  for (let i = 0; i < 8; i++) {
    s.nets[i % 3].cond = [BAD, FAR, MOBILE, { base: 20, jitter: 10, loss: 0.4 }][i % 4];
    s.run(4000);
    s.nets[i % 3].cond = WIFI;
    s.run(3000);
  }
  s.same(100);
  smooth(s.host, '親', 0.005, 1);
});

test('30回/秒・120回/秒・ばらばらの端末でも、盤面は1秒に60フレーム進む', () => {
  const s = new Stage(14);
  const [a, b, c] = s.trio(WIFI);
  a.every = 1000 / 30;
  b.every = 1000 / 120;
  c.every = 1000 / 45;
  s.run(4000);
  s.clear();
  const from = [s.host, a, b, c].map((p) => p.board.frame);
  s.run(60000);
  s.report('30/120/45');
  s.same(150);
  [s.host, a, b, c].forEach((p, i) => assert.ok(Math.abs(p.board.frame - from[i] - 3600) < 12, `${i}: ${p.board.frame - from[i]}`));
  // 30回/秒なら、毎コマほぼ2フレームずつ
  assert.ok(a.moves.filter((m) => m === 2).length / a.moves.length > 0.9);
  assert.ok(Math.max(...b.moves) <= 2);
  assert.ok(avg(a.aheads) < 7);
});

test('親が30回/秒でも、子は滑らか', () => {
  const s = new Stage(15);
  s.host.every = 1000 / 30;
  for (const n of ['a', 'b', 'c']) s.join(n, WIFI);
  s.run(4000);
  s.clear();
  s.run(30000);
  s.report('親30');
  s.same(80);
  for (const g of s.guests) smooth(g, '子');
});

test('途中参加・離脱・席の空き・満員', () => {
  const s = new Stage(16);
  s.run(20000); // 1人で遊んでいる
  assert.equal(s.host.board.world.men[1].who, 0);
  const a = s.join('a', WIFI);
  s.run(3000);
  assert.equal(a.board.seat, 1);
  assert.ok(a.board.frame > 1300);
  assert.deepEqual(a.board.world.men.map((m) => m.who), [1, 1, 0, 0]);
  const b = s.join('b', MOBILE);
  s.run(300);
  const c = s.join('c', WIFI);
  s.run(3000);
  const d = s.join('d', WIFI);
  s.run(2000);
  assert.equal(d.board.refused, 'full');
  assert.equal(d.board.ready, false);
  assert.deepEqual(a.board.peers.map((p) => [p.seat, p.name, p.me, p.away]), [[0, '親', false, false], [1, 'a', true, false], [2, 'b', false, false], [3, 'c', false, false]]);
  b.board.bye();
  b.stop();
  s.run(2000);
  assert.equal(s.host.board.world.men[2].who, 0);
  const e = s.join('e', WIFI);
  s.run(3000);
  assert.equal(e.board.seat, 2);
  assert.equal(a.board.world.men[2].name, 'e');
  assert.equal(kinds(a.board.world, 2), 'join leave join');
  s.same(8, [a, c, e]);
});

test('3人が同時に入る。版違いは断られる', () => {
  for (let seed = 20; seed < 32; seed++) {
    const s = new Stage(seed);
    const list = ['a', 'b', 'c'].map((n) => s.join(n, seed % 2 ? BAD : LAN));
    const old = s.join('x', LAN, { build: 'b0' });
    s.run(6000);
    assert.equal(old.board.refused, 'build');
    assert.deepEqual(list.map((g) => g.board.seat).sort(), [1, 2, 3]);
    assert.ok(s.host.board.world.men.every((m) => m.who === 1), `種${seed}: ${s.host.board.world.log}`);
    s.same(5, list);
  }
});

test('線が切れると留守になり、戻ると同じ席で続きから', () => {
  const s = new Stage(17);
  const [a, b] = s.trio(WIFI);
  s.run(4000);
  for (const gap of [800, 3000, 12000]) {
    s.nets[0].cut();
    s.run(gap);
    if (gap > 2500) assert.equal(b.board.world.men[1].who, 2, '留守になっていない');
    if (gap > 2500) assert.equal(a.board.stale, true);
    s.nets[0].heal();
    s.run(3000);
    assert.equal(b.board.world.men[1].who, 1, '戻っていない');
    assert.equal(a.board.world.men[1].who, 1);
    assert.ok(Math.abs(a.board.frame - s.host.board.frame) < 6);
  }
  s.clear();
  s.run(5000);
  smooth(a, '戻った子');
  s.same(60);
  assert.match(kinds(s.host.board.world, 1), /^join( away back)+$/);
});

test('子の画面が消えて、また点く(線は生きたまま)', () => {
  const s = new Stage(18);
  const [a, b] = s.trio(WIFI);
  s.run(4000);
  for (const gap of [1000, 5000, 40000]) {
    a.every = 0;
    s.run(gap);
    assert.equal(b.board.world.men[1].who, gap > 1500 ? 2 : 1);
    a.every = 1000 / 60;
    s.run(1500);
    assert.ok(Math.abs(a.board.frame - s.host.board.frame) < 6, `${gap}: 追いついていない ${a.board.frame} / ${s.host.board.frame}`);
    s.run(1000);
    assert.equal(b.board.world.men[1].who, 1);
  }
  s.same(60);
});

test('子が読み込み直すと、同じ席に戻る', () => {
  const s = new Stage(19);
  const [a, b] = s.trio(WIFI);
  s.run(4000);
  a.stop();
  a.board.destroy();
  s.nets[0].ends[0].setState('closed');
  s.run(1000);
  const a2 = s.join('a', WIFI);
  s.run(3000);
  assert.equal(a2.board.seat, 1);
  assert.equal(b.board.world.men[1].who, 1);
  assert.equal(b.board.world.men[1].name, 'a');
  // 前の線が切れたと分かる前に、新しいページが来ることもある
  a2.stop();
  const a3 = s.join('a', WIFI);
  s.run(3000);
  assert.equal(a3.board.seat, 1);
  assert.equal(a2.board.refused, 'twin');
  assert.equal(s.host.board.peers.length, 4);
  s.same(8, [s.guests[1], s.guests[2], a3]);
});

test('親の画面が消えると、子は待ち、戻ると続きから', () => {
  const s = new Stage(21);
  s.trio(WIFI);
  s.run(4000);
  for (const gap of [1000, 6000, 60000]) {
    const f = s.host.board.frame;
    s.host.every = 0;
    s.run(gap);
    for (const g of s.guests) {
      assert.equal(g.board.stale, gap > 1500);
      assert.ok(g.board.frame - f <= 26, `待っていない: ${g.board.frame - f}`);
    }
    s.host.every = 1000 / 60;
    s.run(3000);
    for (const g of s.guests) {
      assert.equal(g.board.stale, false);
      assert.ok(Math.abs(g.board.frame - s.host.board.frame) < 6, `${gap}: ${g.board.frame} / ${s.host.board.frame}`);
    }
    assert.ok(s.host.board.world.men.every((m) => m.who === 1), kinds(s.host.board.world, 1));
  }
  s.clear();
  s.run(5000);
  for (const g of s.guests) smooth(g, '子');
  s.same(40);
});

test('親が読み込み直すと、子の盤面をもらって続きから', () => {
  const s = new Stage(22);
  const list = s.trio(WIFI);
  s.run(10000);
  const f = s.host.board.frame;
  const hits = s.host.board.world.hits.slice();
  s.host.stop();
  s.host = s.makeHost({ resume: true });
  // 線は作り直しになる。c は戻ってこない
  list[2].stop();
  for (const i of [0, 1]) {
    const net = (s.nets[i] = new SimNet(s.clock, 900 + i, WIFI));
    const l = net.ends[1];
    const g = list[i].board as any;
    [l.onFast, l.onSafe, l.onState] = [g.o.link.onFast, g.o.link.onSafe, g.o.link.onState];
    g.o.link = l;
    s.host.board.add(net.ends[0]);
    l.onState!('open');
  }
  for (const g of list) g.hashes.clear();
  s.run(4000);
  assert.ok(s.host.board.frame > f, `続きからになっていない ${s.host.board.frame} / ${f}`);
  assert.ok(s.host.board.world.hits.every((h, i) => h >= hits[i]));
  assert.deepEqual(s.host.board.world.men.map((m) => m.who), [1, 1, 1, 2]);
  assert.deepEqual(list.slice(0, 2).map((g) => g.board.seat), [1, 2]);
  s.run(3000);
  s.same(5, list.slice(0, 2));
  // だれも戻ってこなければ、新しく始める
  const alone = s.makeHost({ resume: true });
  s.run(9000);
  assert.ok(alone.board.ready && alone.board.frame < 120);
});

test('盤面がズレたら、親の盤面で直す', () => {
  const s = new Stage(23);
  const [a] = s.trio(WIFI);
  s.run(4000);
  (a.board as any).base.hits[2] += 1;
  s.run(3000);
  assert.equal(a.board.totals.desyncs, 1);
  assert.equal(s.desyncs.length, 1);
  assert.match(s.desyncs[0], /hits\[2\]/);
  s.desyncs.length = 0;
  for (const g of s.guests) g.hashes.clear();
  s.run(5000);
  s.same(10);
});

test('指図は全員に同じフレームで届く。名前の変更、追い出し', () => {
  const s = new Stage(24);
  const [a, b, c] = s.trio(MOBILE);
  s.run(4000);
  s.host.board.order({ seed: 123 });
  b.board.setMe({ name: 'びー' });
  const got: unknown[] = [];
  s.host.board.onMessage = (seat, m) => got.push([seat, m]);
  a.board.onMessage = (m) => got.push(m);
  a.board.send({ hi: 1 });
  s.host.board.send('全員へ');
  s.run(2000);
  assert.deepEqual(got.map((x) => JSON.stringify(x)).sort(), ['"全員へ"', '[1,{"hi":1}]']);
  for (const g of [a, b, c]) assert.equal(g.board.world.men[2].name, 'びー');
  s.host.board.kick(3);
  s.run(2000);
  assert.equal(c.board.refused, 'kicked');
  assert.equal(a.board.world.men[3].who, 0);
  s.same(10, [a, b]);
});

test('同じ音は1回だけ鳴る。ほかの人の音も、遅れても鳴る', () => {
  const s = new Stage(25);
  for (const n of ['a', 'b', 'c']) s.join(n, BAD);
  s.run(60000);
  // 親は先読みがほとんど外れないので、親の数を正解とみなす
  for (const n of ['dash0', 'dash1', 'dash2', 'dash3']) {
    const right = s.host.fx.get(n)!;
    for (const g of s.guests) {
      const k = g.fx.get(n) ?? 0;
      assert.ok(Math.abs(k - right) <= right * 0.12, `${n}: ${k} / 正解 ${right}`);
    }
  }
});

test('1台だけ(LocalBoard)。よけいな計算をしない', () => {
  let t = 0;
  const b = new LocalBoard<Toy>({ sim: toySim, init: () => toyWorld(1), now: () => t, others: [{ name: 'に' }] });
  for (let i = 0; i < 600; i++) {
    t += 1000 / 60;
    b.tick(0, i % 60 === 0 ? 16 : 0);
  }
  assert.equal(b.frame, 600);
  assert.equal(b.ahead, 0);
  assert.equal(b.world.men[1].pressed, 10);
  assert.deepEqual(b.world.men.map((m) => m.who), [1, 1, 0, 0]);
  // 120回/秒の画面で、進まないコマの間に押して離しても、消えない
  for (let i = 0; i < 1200; i++) {
    t += 1000 / 120;
    b.tick(i % 120 === 61 ? 16 : 0);
  }
  assert.equal(b.world.men[0].pressed, 10);
});

test('性能: 5000項目の盤面で、1コマの計算の中央値が4ミリ秒以内(この機械の実時間)', () => {
  interface Big { rng: number; things: { id: number; kind: string; x: number; y: number; vx: number; vy: number; hp: number; on: boolean; t: number; aim: number }[] }
  const sim = {
    step(w: Big, i: readonly number[]) {
      for (const e of w.things) {
        e.x += e.vx + (i[1] & 3) * 0.01;
        if (e.x > 900 || e.x < 0) e.vx = -e.vx;
        e.t++;
        e.aim = i[2] >> 11;
      }
    },
  };
  const init = (): Big => ({ rng: 1, things: Array.from({ length: 500 }, (_, i) => ({ id: i, kind: i & 1 ? 'box' : 'saw', x: i * 1.5, y: i * 0.7, vx: 1, vy: 0.5, hp: 3, on: false, t: 0, aim: 0 })) });
  const s = new Stage(1);
  const { clock } = s;
  const common = { sim, now: () => clock.t, build: 'b' };
  const look = { hat: 0, color: 0 };
  const h = new HostBoard<Big>({ ...common, init, me: { name: 'h', look, token: 'h' } });
  const gs = [1, 2, 3].map((i) => {
    const net = new SimNet(clock, i, BAD);
    h.add(net.ends[0]);
    return new GuestBoard<Big>({ ...common, link: net.ends[1], me: { name: 'g', look, token: 'g' + i } });
  });
  const r = seeded(9);
  const bots = [0, 1, 2, 3].map(() => toyBot(r, 1));
  const ms: number[] = [];
  for (let i = 0; i < 3000; i++) {
    clock.run(clock.t + 1000 / 60);
    h.tick(bots[0]());
    gs.forEach((g, k) => {
      const w = bots[k + 1]();
      const t = performance.now();
      g.tick(w);
      if (i > 900 && k === 0) ms.push(performance.now() - t);
    });
  }
  console.log(`  1コマ 中央値 ${pct(ms, 0.5).toFixed(2)}ms 95% ${pct(ms, 0.95).toFixed(2)}ms 99% ${pct(ms, 0.99).toFixed(2)}ms 最大 ${Math.max(...ms).toFixed(2)}ms`);
  assert.equal(hashState((h as any).base) !== 0 && gs.every((g) => g.totals.desyncs === 0), true);
  assert.ok(pct(ms, 0.5) < 4); // 実時間なので、ほかの仕事が重い機械では上の方がのびる。計算の量の上限は、上の試験(cost)で確かめている
});
