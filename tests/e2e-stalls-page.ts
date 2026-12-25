// 屋台の通し試験(e2e-stalls.mjs)が開くページ。本物のゲームに、機械の指と、出来事の控えを足したもの。
import './e2e-bend.ts';
import '../src/main.ts';
import { clone } from '../src/core/state.ts';
import { director, newWorld } from '../src/game/director.ts';
import type { World } from '../src/game/world.ts';
import { stallOf } from '../src/stalls/index.ts';

const mz = (window as any).mz;
interface Ev { f: number; n: string; a: number; b: number }
const t = {
  /** 鳴らした出来事 / 確定した盤面で起きた出来事。f は盤面の番号 */
  fired: [] as Ev[], truth: [] as Ev[],
  /** 1コマごとの: 盤面を進めるのにかかった時間、計算したフレーム数、先読み */
  ms: [] as number[], steps: [] as number[], aheads: [] as number[],
  /** 遊んでいる間に、機械の指で動かした屋台のフレーム数 */
  bot: 0,
  /** 何コマに1回描くか(4枚を1台の機械で動かすので、間引く) */
  every: 4,
};
(window as any).t = t;

// 確定した盤面で起きた事を控える
const step = director.step;
director.step = (w, inputs, fx, cues) => {
  const f = w.f;
  if (w !== mz.room?.core?.base) return step(w, inputs, fx, cues);
  step(w, inputs, (n, x, y, a = 0, b = 0) => (t.truth.push({ f, n, a, b }), fx(n, x, y, a, b)), cues);
};
const fx = mz.fx;
mz.fx = (n: string, x = 0, y = 0, a = 0, b = 0): void => {
  t.fired.push({ f: mz.room.frame, n, a, b });
  fx(n, x, y, a, b);
};

// 遊んでいる間は、その屋台の bot を自分の席で動かして、指の代わりにする
const read = mz.touch.read.bind(mz.touch);
let mem: any = {};
let no = -1;
let at = 0;
let word = 0;
mz.touch.read = (): number => {
  const w = mz.room?.ready ? mz.room.world : null;
  const s = w?.scene;
  const me = w ? w.at[mz.room.seat] : -1;
  const now = performance.now();
  if (s?.t !== 'play' || s.ph !== 'play' || me === undefined || me < 0) {
    at = now;
    return read();
  }
  if (no !== w.n) (no = w.n), (mem = {});
  for (at = Math.max(at, now - 200); at + 1000 / 60 <= now; at += 1000 / 60) {
    word = stallOf(s.id)!.bot(s.m, me, mem, Math.random, me % 3) | 0;
    t.bot++;
  }
  return word;
};
let n = 0;
const draw = mz.draw;
mz.draw = (): void => void (++n % t.every === 0 && draw.call(mz));

// 盤面を進める重さ
const frame = mz.frame;
mz.frame = (now: number): void => {
  const p = mz.room;
  if (p && !p.timed) {
    p.timed = true;
    const tick = p.tick.bind(p);
    p.tick = (w: number): void => {
      const t0 = performance.now();
      tick(w);
      t.ms.push(performance.now() - t0);
      t.steps.push(p.core?.lastSteps ?? 0);
      t.aheads.push(p.ahead);
    };
  }
  frame.call(mz, now);
};

/** 重さを測る(tools/net-cost.mjs): 機械4人で最後まで進め、10フレームの計算し直し(写し込み2回つき)にかかる時間を並べる */
(window as any).cost = (id: string): { redo: number[]; bytes: number } => {
  mz.manual = true;
  const w = newWorld(7);
  w.cpu = 3;
  const inputs = [0, 0, 0, 0];
  const none = (): void => {};
  const run = (x: World, k: number): void => {
    for (let i = 0; i < k; i++) director.step(x, inputs, none, []);
  };
  director.step(w, inputs, none, [{ frame: 0, seat: 0, kind: 'join', name: 'あ', look: { hat: 0, color: 0 } }, { frame: 0, seat: 0, kind: 'away' }]);
  w.wipe = { k: 0, to: { t: 'play', id } };
  run(w, 150);
  const redo: number[] = [];
  let bytes = 0;
  while (w.scene.t === 'play') {
    const t0 = performance.now();
    const a = clone(w);
    run(a, 10);
    clone(a);
    redo.push(performance.now() - t0);
    run(w, 10);
    bytes = Math.max(bytes, redo.length % 60 ? 0 : JSON.stringify(w).length);
  }
  return { redo, bytes };
};
