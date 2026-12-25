// 進行役(大会の流れ)の試験。本物の屋台を機械に遊ばせながら、人の代わりにでたらめな入力も流して、必ず最後まで行くことを確かめる
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { pickBits, touchBits, word } from '../src/core/pad.ts';
import { clone, hashState } from '../src/core/state.ts';
import type { Cue, Seat } from '../src/core/types.ts';
import { HOW_MAX, LENS, WIPE_END, WIPE_MID, director, isLast, newWorld, rankPt } from '../src/game/director.ts';
import { PICK, awake, seated } from '../src/game/world.ts';
import type { Scene, World } from '../src/game/world.ts';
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

// ───────── 点検で見つけた不具合の試験 ─────────
/** 1人だけが押す1フレーム */
const press = (w: World, n: number): void => director.step(w, [pickBits(n), 0, 0, 0], NOFX, []);
const idle = (w: World, n: number): void => {
  for (let i = 0; i < n; i++) director.step(w, [0, 0, 0, 0], NOFX, []);
};
/** 表彰の場面まで飛ばす */
function atFinal(seed: number, last = 'taiko'): World {
  const w = newWorld(seed, 'おや');
  w.cpu = 0;
  director.step(w, [0, 0, 0, 0], NOFX, [cue('join', 1, 'こ')]);
  w.cup = { n: 3, no: 3, done: [], pt: [6, 2, 0, 0], tie: [-1, -1, -1, -1], hist: [] };
  w.last = [last];
  w.scene = { t: 'final', k: 400, rank: [0, 1, -1, -1], ready: [0, 0, 0, 0] };
  return w;
}
test('主役を替えても、かぶり物は替わらない(画面は、同じ番号を4フレーム続けて送る)', () => {
  const w = newWorld(3, 'おや', { hat: 5, color: 0 });
  for (let f = 0; f < 4; f++) press(w, PICK.SEAT + 2);
  assert.equal(w.at[0], 2);
  assert.deepEqual([w.seats[2].name, w.seats[2].look.hat], ['おや', 5]);
});
test('同じフレームに2人が同じ主役を選んだら、1人だけが替わる', () => {
  const w = newWorld(3, 'おや');
  director.step(w, [0, 0, 0, 0], NOFX, [cue('join', 1, 'こ')]);
  for (let f = 0; f < 4; f++) director.step(w, [pickBits(PICK.SEAT + 3), pickBits(PICK.SEAT + 3), 0, 0], NOFX, []);
  assert.deepEqual(w.at, [3, 1, -1, -1]);
  assert.deepEqual([w.seats[3].name, w.seats[1].name], ['おや', 'こ']);
});
test('もう1回: 幕が閉じきるまで前の点が残り、直前と同じ屋台では始まらず、出て行った人の席は空く', () => {
  for (let seed = 1; seed < 40; seed++) {
    const last = ['taiko', 'oonawa', 'hanabi'][seed % 3];
    const w = atFinal(seed, last);
    director.step(w, [0, 0, 0, 0], NOFX, [cue('leave', 1)]);
    press(w, PICK.START);
    idle(w, WIPE_MID - 1);
    assert.ok(w.scene.t === 'final');
    assert.deepEqual(w.cup!.pt, [6, 2, 0, 0]);
    idle(w, 1);
    const s = w.scene as Scene;
    assert.ok(s.t === 'how' && s.id !== last);
    assert.deepEqual(w.cup!.pt, [0, 0, 0, 0]);
    assert.equal(w.at[1], -1);
    assert.equal(w.seats[1].on, 2); // 相手がいなくなったので、機械が1人入る
  }
});
test('幕の途中で「やめて待合室へ」を押しても、取り消されない', () => {
  for (const at of [3, WIPE_MID - 1, WIPE_MID + 2, WIPE_END - 1]) {
    const w = newWorld(3, 'おや');
    press(w, PICK.LIST);
    idle(w, 60);
    press(w, PICK.ITEM);
    idle(w, at);
    press(w, PICK.ABORT);
    idle(w, WIPE_END * 2);
    assert.equal(w.scene.t, 'lobby', `幕の${at}フレーム目`);
  }
});
test('遊び方の「いくぞ!」は、幕が開いてすぐでも効く', () => {
  const w = newWorld(3, 'おや');
  press(w, PICK.START);
  while (w.wipe) idle(w, 1);
  press(w, PICK.START);
  assert.ok(w.scene.t === 'how' && w.scene.ready[0]);
});

/**
 * でたらめな順番で、入る・抜ける・留守・戻る・押す・連打・何も押さない、を起こす。屋台は早く切り上げ、順位もでたらめ(同点あり)。
 * SOAK=600 node --test tests/director.test.ts で、その数だけ回す
 */
test('でたらめに出入りしても、止まらず、決めたことが取り消されない', () => {
  const NEXT: Record<string, string[]> = { lobby: ['how', 'list'], list: ['how', 'lobby'], how: ['play', 'lobby'], play: ['result', 'lobby'], result: ['choose', 'final', 'list', 'lobby'], choose: ['how', 'tie', 'lobby'], tie: ['how', 'lobby'], final: ['how', 'lobby'] };
  const seen = new Set<string>();
  const N = Number(process.env.SOAK ?? 40);
  for (let seed = 1; seed <= N; seed++) {
    const r = lcg(seed);
    const w = newWorld(seed, 'おや', { hat: 1, color: 0 });
    w.len = LENS[Math.floor(r() * 3)];
    w.cpu = Math.floor(r() * 4);
    const net = ['居る', '', '', '']; // '' か '留守' か '居る'
    const name = ['おや', '', '', ''];
    const hat = [1, 0, 0, 0];
    const mode = Math.floor(r() * 4); // 0=ふつう 1=始めたあとは、だれも押さない 2=親だけ押す 3=連打(幕の間も)
    const churn = r() < 0.7 ? 0.004 * r() : 0;
    const word4 = [0, 0, 0, 0];
    const left = [0, 0, 0, 0];
    let since = 0;
    let no = 0;
    let last = '';
    let old = clone(w);
    const must = (ok: unknown, s: string): void => assert.ok(ok, `${s} 種${seed} ${w.f}フレーム ${w.scene.t}`);
    for (let f = 0; f < 14000; f++) {
      const cues: Cue[] = [];
      if (r() < churn || (f < 20 && r() < 0.1)) {
        const n = 1 + Math.floor(r() * 3);
        const enter = (): void => {
          (net[n] = '居る'), (name[n] = '客' + ++no), (hat[n] = no % 20);
          cues.push({ ...cue('join', n, name[n]), look: { hat: hat[n], color: 0 } });
        };
        const to = (s: string, kind: Cue['kind']): void => ((net[n] = s), void cues.push(cue(kind, n)));
        if (!net[n]) enter();
        else if (net[n] === '留守') r() < 0.7 ? to('居る', 'back') : to('', 'leave');
        else if (r() < 0.5) to('留守', 'away');
        else if ((to('', 'leave'), r() < 0.2)) enter(); // 抜けた席に、すぐ別の人
      }
      const raw = [0, 1, 2, 3].map((n) => {
        const me = w.at[n];
        const s = w.scene;
        if (net[n] !== '居る' || me < 0) return 0;
        if (left[n] > 0) return left[n]--, word4[n];
        if ((w.wipe && mode !== 3) || r() > (mode === 3 ? 0.3 : 0.03)) return 0;
        let p = -1;
        const q = r();
        if (n === 0 && r() < 0.01) p = PICK.ABORT;
        else if (s.t === 'lobby') p = n || s.k < 60 ? PICK.SEAT + Math.floor(q * 4) : q < 0.15 ? PICK.START : q < 0.17 ? PICK.LIST : q < 0.27 ? PICK.CPU : PICK.SEAT + Math.floor(r() * 4);
        else if (mode === 1 || (mode === 2 && n > 0)) p = -1;
        else if (s.t === 'list') p = q < 0.5 ? PICK.BACK : PICK.ITEM + Math.floor(r() * STALLS.length);
        else if (s.t === 'how' || s.t === 'result') p = PICK.START;
        else if (s.t === 'choose' || s.t === 'tie') p = PICK.ITEM + Math.floor(q * 4);
        else if (s.t === 'final') p = q < 0.5 ? PICK.START : PICK.BACK;
        if (p < 0) return 0;
        left[n] = 3;
        return (word4[n] = pickBits(p));
      });
      const g = w.scene;
      if (g.t === 'play' && g.ph === 'play' && g.k > 30 && !w.wipe) {
        const sc = [0, 1, 2, 3].map((i) => (g.who.includes(i) ? Math.floor(r() * 4) : 0));
        g.res = { rank: sc.map((x, i) => (g.who.includes(i) ? g.who.filter((j) => sc[j] > x).length : -1)), score: sc };
        g.ph = 'end';
        g.k = 0;
        old = clone(w);
      }
      director.step(w, raw, NOFX, cues);
      const s = w.scene;
      const o = old.scene;
      since++;
      if (w.n !== old.n) {
        since = 0;
        seen.add(o.t + '>' + s.t);
        must(w.n === old.n + 1 && NEXT[o.t].includes(s.t), `場面の順が違う(${o.t}から)`);
        if (s.t === 'result') last = s.id;
        if (s.t === 'how' && w.cup) must(s.id !== last, '同じ屋台が続く');
        if (s.t === 'final') {
          const c = w.cup!;
          must(c.hist.length === c.n && c.pt.every((p, i) => p === c.hist.reduce((a, h) => a + h.gain[i], 0)), '点の合計');
        }
        if (s.t === 'list' || s.t === 'lobby' || (s.t === 'how' && w.cup?.no === 0)) must(net.every((q, n) => q || w.at[n] < 0), '出て行った人の席が残る');
      } else {
        if ('ready' in s && 'ready' in o) must(s.ready.every((x, i) => x >= o.ready[i]), '返事が取り消された');
        if (s.t === 'tie' && o.t === 'tie') must(s.sel.every((x, i) => x >= 0 || o.sel[i] < 0), '札が取り消された');
        if (s.t === 'choose' && o.t === 'choose') must(o.got < 0 || s.got === o.got, '選んだ屋台が変わった');
        if (s.t === 'final') must(JSON.stringify(w.cup!.pt) === JSON.stringify(old.cup!.pt), '表彰の間に点が変わった');
        if (s.t !== 'lobby' && s.t !== 'list' && s.t !== 'final') must(since < 60 * 26, '止まった');
      }
      if (!old.wipe && w.wipe && o.t !== 'lobby') must(since > 6 || w.wipe.to.t === 'lobby', '幕がすぐ2回閉まった');
      const used = w.at.filter((i) => i >= 0);
      must(new Set(used).size === used.length && w.seats.every((q, i) => q.on !== 1 || used.includes(i)) && seated(w).length > 1, '席が合わない');
      for (let n = 0; n < 4; n++) {
        const i = w.at[n];
        if (net[n]) must(i >= 0, '入った人に席が無い');
        if (net[n] === '居る') must(awake(w, i) && w.seats[i].name === name[n] && w.seats[i].look.hat === hat[n], '名前かかぶり物が変わった');
      }
      old = clone(w);
      if (s.t === 'final' && s.k > 400 && (mode === 1 || mode === 2)) break;
    }
  }
  if (N >= 40) for (const t of Object.keys(NEXT)) for (const u of NEXT[t]) assert.ok(seen.has(t + '>' + u), `試していない道: ${t} → ${u}`);
});
