// 通信の試験に使う、小さなおもちゃのゲーム。
// 4人が押し合い、乱数で玉がわき、少しのズレがどんどん広がる(=ズレたら必ず照合に引っかかる)ように作ってある。
// 人のいない席と留守の席は、盤面の中の CPU が動かす。
import type { Cue, Fx, Sim } from '../src/core/types.ts';
import { BTN } from '../src/core/types.ts';
import { makePad, pickBits, touchBits } from '../src/core/pad.ts';
import { rnd, rndInt, rndRange } from '../src/core/state.ts';
import { clamp, datan2, dcos, dsin, len } from '../src/core/dmath.ts';

interface Man {
  x: number;
  y: number;
  vx: number;
  vy: number;
  dir: number;
  dash: number;
  name: string;
  /** 0 = CPU / 1 = 人 / 2 = 留守(CPU が代わっている) */
  who: number;
  /** 押した回数・触れた回数・エモートの回数 */
  pressed: number;
  taps: number;
  emotes: number;
}
interface Ball {
  id: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  by: number | null;
}
export interface Toy {
  rng: number;
  t: number;
  last: number[];
  men: Man[];
  balls: Ball[];
  nextId: number;
  hits: number[];
  /** 届いた指図の記録 */
  log: string[];
  /** 書き換えない約束のデータ(複製も照合もされないが、送るときは一緒に送られる) */
  $posts: { x: number; y: number; r: number }[];
}

const W = 540;
const H = 600;

export function toyWorld(seed: number): Toy {
  const w: Toy = { rng: seed, t: 0, last: [0, 0, 0, 0], men: [], balls: [], nextId: 1, hits: [0, 0, 0, 0], log: [], $posts: [] };
  for (let i = 0; i < 4; i++) w.men.push({ x: 100 + i * 110, y: 300, vx: 0, vy: 0, dir: 0, dash: 0, name: 'CPU', who: 0, pressed: 0, taps: 0, emotes: 0 });
  for (let i = 0; i < 4; i++) w.$posts.push({ x: rndRange(w, 60, W - 60), y: rndRange(w, 60, H - 60), r: rndRange(w, 15, 30) });
  return w;
}

function onCue(w: Toy, q: Cue): void {
  const m = w.men[q.seat];
  if (q.kind === 'join') [m.who, m.name] = [1, q.name!];
  else if (q.kind === 'name') m.name = q.name!;
  else if (q.kind === 'away') m.who = 2;
  else if (q.kind === 'back') m.who = 1;
  else if (q.kind === 'leave') [m.who, m.name] = [0, 'CPU'];
  else if (q.kind === 'order') w.rng ^= q.data.seed;
  w.log.push(`${q.frame}:${q.kind}${q.seat}`);
  if (w.log.length > 60) w.log.shift();
}

function step(w: Toy, inputs: readonly number[], fx: Fx, cues: readonly Cue[]): void {
  for (const q of cues) onCue(w, q);
  w.t++;
  const now: number[] = [];
  for (let i = 0; i < 4; i++) {
    const m = w.men[i];
    now.push(m.who === 1 ? inputs[i] : w.t % 20 === 0 ? rndInt(w, 32) : w.last[i]);
    const p = makePad(now[i], w.last[i]);
    m.vx = m.vx * 0.9 + p.x * 0.8;
    m.vy = m.vy * 0.9 + p.y * 0.8;
    if (p.x || p.y) m.dir = datan2(p.y, p.x);
    if (p.touch) m.dir = datan2(p.ty - m.y, p.tx - m.x);
    if (p.tap) {
      m.taps++;
      m.vx += dcos(m.dir) * 5;
      m.vy += dsin(m.dir) * 5;
      fx('tap', m.x, m.y, i);
    }
    if (p.pressed & BTN.A) {
      m.pressed++;
      m.dash = 8;
      m.vx += dcos(m.dir) * 9;
      m.vy += dsin(m.dir) * 9;
      fx('dash', m.x, m.y, i);
    }
    if (p.pick !== null) {
      m.emotes++;
      fx('emote', m.x, m.y, i, p.pick);
    }
    if (p.held & BTN.B && w.t % 7 === 0) {
      w.balls.push({ id: w.nextId++, x: m.x, y: m.y, vx: dcos(m.dir) * 7 + rndRange(w, -1, 1), vy: dsin(m.dir) * 7 + rndRange(w, -1, 1), life: 90, by: i });
      fx('shot', m.x, m.y, i);
    }
    if (m.dash > 0) m.dash--;
    m.x = clamp(m.x + m.vx, 20, W - 20);
    m.y = clamp(m.y + m.vy, 20, H - 20);
    for (const q of w.$posts) push(m, q.x, q.y, q.r + 16);
  }
  w.last = now;
  for (let i = 0; i < 4; i++) for (let k = i + 1; k < 4; k++) bump(w, w.men[i], w.men[k], fx);
  if (rndInt(w, 40) === 0) w.balls.push({ id: w.nextId++, x: rndRange(w, 50, W - 50), y: rndRange(w, 50, H - 50), vx: rndRange(w, -4, 4), vy: rndRange(w, -4, 4), life: 200 + rndInt(w, 200), by: null });
  for (const s of w.balls) {
    s.x += s.vx;
    s.y += s.vy;
    if (s.x < 10 || s.x > W - 10) s.vx = -s.vx;
    if (s.y < 10 || s.y > H - 10) s.vy = -s.vy;
    s.life--;
    for (let i = 0; i < 4; i++) {
      const m = w.men[i];
      if (s.by === i || len(s.x - m.x, s.y - m.y) > 22) continue;
      m.vx += s.vx * 0.8;
      m.vy += s.vy * 0.8;
      s.life = 0;
      w.hits[i]++;
      fx('hit', s.x, s.y, i);
    }
  }
  w.balls = w.balls.filter((s) => s.life > 0);
}
/** 押し合い。重なりを半分ずつほどき、勢いを渡す */
function bump(w: Toy, a: Man, b: Man, fx: Fx): void {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const d = len(dx, dy);
  if (d >= 32) return;
  const nx = d > 0 ? dx / d : 1;
  const ny = d > 0 ? dy / d : 0;
  const gap = (32 - d) / 2;
  a.x -= nx * gap;
  a.y -= ny * gap;
  b.x += nx * gap;
  b.y += ny * gap;
  const v = (a.vx - b.vx) * nx + (a.vy - b.vy) * ny;
  if (v <= 0) return;
  const k = v * (0.9 + 0.3 * rnd(w));
  a.vx -= nx * k;
  a.vy -= ny * k;
  b.vx += nx * k;
  b.vy += ny * k;
  if (v > 3) fx('bump', (a.x + b.x) / 2, (a.y + b.y) / 2);
}
function push(m: Man, x: number, y: number, r: number): void {
  const d = len(m.x - x, m.y - y);
  if (d >= r || d === 0) return;
  m.x = x + ((m.x - x) / d) * r;
  m.y = y + ((m.y - y) / d) * r;
  m.vx *= -0.5;
  m.vy *= -0.5;
}

export const toySim: Sim<Toy> = { step };

/** 人間らしい、でたらめな操作。1/60秒に1回ずつ呼ぶ。drag は、指でなぞり続ける割合(なぞる間は毎フレーム入力が変わる) */
export function toyBot(r: () => number, drag = 0.1): () => number {
  let dir = 0;
  let left = 0;
  let a = 0;
  let b = 0;
  let touch: { x: number; y: number; vx: number; vy: number } | null = null;
  return () => {
    if (--left <= 0) {
      dir = Math.floor(r() * 9);
      left = 6 + Math.floor(r() * 40);
      touch = r() < drag ? { x: r() * W, y: r() * H, vx: r() * 8 - 4, vy: r() * 8 - 4 } : null;
    }
    // A は数フレーム押して必ず離す
    if (a === 0 && r() < 0.05) a = 3 + Math.floor(r() * 5);
    else if (a > 0 && --a === 0) a = -3;
    else if (a < 0) a++;
    if (b === 0 && r() < 0.01) b = 20 + Math.floor(r() * 60);
    else if (b > 0) b--;
    let word = [0, 1, 2, 4, 8, 5, 6, 9, 10][dir];
    if (a > 0) word |= BTN.A;
    if (b > 0) word |= BTN.B;
    if (r() < 0.006) word |= pickBits(Math.floor(r() * 7));
    if (touch) {
      touch.x = clamp(touch.x + touch.vx, 0, W);
      touch.y = clamp(touch.y + touch.vy, 0, H);
      word |= touchBits(touch.x, touch.y);
    }
    return word;
  };
}
