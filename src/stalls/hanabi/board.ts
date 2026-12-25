// 花火おに: 盤面。決定論(Math.random・sin・cos・** は使わない)
import { rnd, rndInt, rndRange } from '../../core/state.ts';
import type { Fx, Pads } from '../../core/types.ts';
import { FEEL, drive, move, newBody, push } from '../phys.ts';
import type { Body, Feel, Plat } from '../phys.ts';
import { rankBy } from '../reg.ts';
import type { Outcome, StallArg } from '../reg.ts';

export const W = 540;
export const FLOOR = 566;
export const L1 = 460; // 1段目の屋根
export const L2 = 354;
export const L3 = 248;
/** すり抜けて乗れる屋根。左右の端はつながっているので、3段目の屋根は端をまたいだ1枚 */
export const LOW: readonly Plat[] = [{ x: 40, y: L1, w: 175 }, { x: 325, y: L1, w: 175 }, { x: 140, y: L2, w: 260 }];
export const HIGH: readonly Plat[] = [...LOW, { x: 390, y: L3, w: 230 }, { x: -80, y: L3, w: 230 }];
/** 1段が 106 なので、ふつうより少し高く跳ぶ(押し続けて約126) */
const RUN: Feel = { ...FEEL, jump: 10.4 };
const HOLD: Feel = { ...RUN, run: FEEL.run * 1.12 };

/** 回の中の段どり(フレーム) */
export const READY = 64; // 玉が飛んできて、だれかの手に乗るまで
export const SWELL = 30; // 手にくっついて、ふくらむ。もう渡せない
export const GAP = 14; // 2つめの玉が鳴るまでの間
export const AFTER = 112; // 黒こげを見せる
const PAYAT = 40; // 点が入る所
const TOUCH = 6; // 続けて重なったら渡る
const STUN = 21; // 受けた人が動けない。この間は、次の人へも渡らない(目で追えるように)

interface Bomb {
  at: number; // 持っている席。飛んでいる間は -1
  to: number; // 最初に渡される席
  from: number; // 最後に渡した席。-1=まだ
  cool: number; // from へ返せない残り
  mv: number; // 手に乗ってからのフレーム
  touch: number[]; // 席ごとの、続けて重なったフレーム
  gone: number; // 爆発したら1
}
interface Candy { x: number; y: number; t: number }
/** のれんにあいた、人の形の穴 */
interface Hole { x: number; y: number; who: number; hair: number }
export interface S {
  rng: number;
  k: number;
  who: number[];
  b: Body[];
  ph: number; // 0=玉が飛んでくる 1=追いかけっこ 2=ふくらむ 3=どかん
  t: number; // その段に入ってからのフレーム
  r: number;
  rounds: number;
  fuse: number; // 残りのフレーム(持っている人だけの秘密)
  bombs: Bomb[];
  candy: Candy[];
  left: number; // この回に、まだ出ていない飴
  next: number;
  score: number[];
  bag: number[]; // この回に拾った飴。爆発すると落とす
  gain: number[]; // この回で入った点(絵に使う)
  hair: number[]; // 爆発した回数。髪の大きさ
  soot: number[]; // 1=まっ黒
  holes: Hole[];
  pass: number[];
  cand: number[];
  held: number[]; // 持っていたフレームの合計
}
export const isLast = (s: S): boolean => s.r === s.rounds - 1;
const mul = (s: S): number => (isLast(s) ? 2 : 1);
const platsOf = (s: S): readonly Plat[] => (s.who.length === 2 ? LOW : HIGH);
/** 端がつながった横の差(-270〜270) */
export function gapX(a: number, b: number): number {
  const d = b - a;
  return d > W / 2 ? d - W : d < -W / 2 ? d + W : d;
}
export const bombOf = (s: S, i: number): Bomb | undefined => s.bombs.find((q) => q.at === i && !q.gone);

export function init(a: StallArg): S {
  const n = a.who.length;
  const z = (): number[] => [0, 0, 0, 0];
  const s: S = {
    rng: a.seed, k: 0, who: a.who, b: [], ph: 0, t: 0, r: 0, rounds: n === 2 ? 5 : 3, fuse: 0, bombs: [], candy: [], left: 0, next: 0,
    score: z(), bag: z(), gain: z(), hair: z(), soot: z(), holes: [], pass: z(), cand: z(), held: z(),
  };
  // 立ち位置は種ごとに回す(席の有利不利を無くす)
  const turn = rndInt(s, n);
  for (let i = 0; i < 4; i++) {
    const k = (Math.max(0, a.who.indexOf(i)) + turn) % n;
    s.b.push(newBody((W * (k + 0.5)) / n, FLOOR));
  }
  setup(s);
  return s;
}
/** 次の回の支度。玉は、いちばん点の高い人へ飛ぶ */
function setup(s: S): void {
  const n = s.who.length;
  s.ph = s.t = 0;
  const [lo, hi] = n === 2 ? [5.5, 9] : n === 3 && isLast(s) ? [6, 9] : isLast(s) ? [11, 15] : [9, 14.5];
  s.fuse = Math.round(rndRange(s, lo, hi) * 60);
  s.bombs = [];
  let pool = s.who.slice();
  for (let q = 0; q < (n === 4 && isLast(s) ? 2 : 1); q++) {
    const top = Math.max(...pool.map((i) => s.score[i]));
    const best = q ? pool : pool.filter((i) => s.score[i] === top);
    const to = best[rndInt(s, best.length)];
    pool = pool.filter((i) => i !== to);
    s.bombs.push({ at: -1, to, from: -1, cool: 0, mv: 0, touch: [0, 0, 0, 0], gone: 0 });
  }
  s.candy = [];
  s.left = n === 2 ? 2 : 4;
  s.next = 50;
  for (const i of s.who) if (s.soot[i]) s.b[i].stun = 0;
  for (let i = 0; i < 4; i++) s.bag[i] = s.gain[i] = s.soot[i] = 0;
}
/** 飴が出る所(屋根の上と地面) */
export const SPOT: readonly [number, number][] = [[60, FLOOR], [185, FLOOR], [355, FLOOR], [480, FLOOR], [100, L1], [440, L1], [205, L2], [335, L2], [50, L3], [490, L3]];
function putCandy(s: S): void {
  const n = s.who.length === 2 ? 8 : 10;
  // 何度か選び直して、だれからも遠い所にする
  let best = -1;
  let far = -1;
  for (let k = 0; k < 4; k++) {
    const q = rndInt(s, n);
    let d = 999;
    for (const c of s.candy) if (c.x === SPOT[q][0] && c.y === SPOT[q][1]) d = -1;
    for (const i of s.who) d = Math.min(d, Math.abs(gapX(s.b[i].x, SPOT[q][0])) + Math.abs(s.b[i].y - SPOT[q][1]));
    if (d > far) (far = d), (best = q);
  }
  if (best < 0) return;
  s.candy.push({ x: SPOT[best][0], y: SPOT[best][1], t: 0 });
  s.left--;
}
export function step(s: S, pads: Pads, fx: Fx): void {
  s.k++;
  s.t++;
  const plats = platsOf(s);
  for (const i of s.who) {
    const b = s.b[i];
    const q = bombOf(s, i);
    if (q && s.ph === 2) b.stun = 2; // くっついて、動けない
    if (drive(b, pads[i], q ? HOLD : RUN)) fx('hanabi_hop', b.x, b.y, i);
    move(b, FLOOR, plats, -999, 1999);
    if (b.x < 0) b.x += W;
    if (b.x >= W) b.x -= W;
    if (q) s.held[i]++;
  }
  for (const q of s.bombs) {
    q.mv++;
    if (q.cool > 0) q.cool--;
  }
  if (s.ph === 0) {
    if (s.t >= READY) {
      s.ph = 1;
      s.t = 0;
      for (const q of s.bombs) {
        q.at = q.to;
        q.mv = 0;
        fx('hanabi_get', s.b[q.at].x, s.b[q.at].y - 80, q.at, -1);
      }
    }
  } else if (s.ph === 1) {
    s.fuse--;
    for (const q of s.bombs) hand(s, q, fx);
    // 玉を持った2人どうしは、渡せずに押し合う
    if (s.bombs.length > 1) push(s.b[s.bombs[0].at], s.b[s.bombs[1].at]);
    sweets(s, fx);
    // 導火線の音。持っている人の端末だけで鳴らす(onFx で見分ける)
    const beat = s.fuse > 180 ? 60 : s.fuse > 60 ? 30 : 15;
    if (s.fuse % beat === 0 && s.fuse > 0) for (const q of s.bombs) fx('hanabi_tick', s.b[q.at].x, 0, q.at, s.fuse);
    if (s.fuse <= 0) {
      s.ph = 2;
      s.t = 0;
      for (const q of s.bombs) fx('hanabi_swell', s.b[q.at].x, s.b[q.at].y - 80, q.at);
    }
  } else if (s.ph === 2) {
    s.bombs.forEach((q, n) => {
      if (s.t === SWELL + n * GAP) boom(s, q, fx);
    });
    if (s.t >= SWELL + (s.bombs.length - 1) * GAP) (s.ph = 3), (s.t = 0);
  } else {
    if (s.t === PAYAT) pay(s, fx);
    if (s.t === 74) for (const q of s.bombs) fx('hanabi_keho', s.b[q.at].x, s.b[q.at].y - 50, q.at);
    if (s.t >= AFTER && !isLast(s)) {
      s.r++;
      for (const i of s.who) if (s.soot[i]) fx('hanabi_clean', s.b[i].x, s.b[i].y - 30, i);
      setup(s);
      fx('hanabi_next', W / 2, 200, s.r);
    }
  }
}
/** 体が重なり続けた人へ、玉を渡す */
function hand(s: S, q: Bomb, fx: Fx): void {
  const a = s.b[q.at];
  let to = -1;
  let near = 999;
  for (const j of s.who) {
    const b = s.b[j];
    const dx = Math.abs(gapX(a.x, b.x));
    const ok = q.mv > STUN && j !== q.at && dx < 38 && Math.abs(a.y - b.y) < 40 && !(j === q.from && q.cool > 0) && !s.bombs.some((o) => o.at === j);
    q.touch[j] = ok ? q.touch[j] + 1 : 0;
    if (q.touch[j] >= TOUCH && dx < near) (near = dx), (to = j);
  }
  if (to < 0) return;
  const b = s.b[to];
  const d = gapX(a.x, b.x) || (a.face > 0 ? 1 : -1);
  const w = d > 0 ? 1 : -1;
  // 少し弾けて離れる。受けた人は、目を丸くして止まる
  a.vx = -w * 6;
  a.vy = Math.min(a.vy, -2.5);
  a.on = 0;
  b.vx = w * 5;
  b.vy = Math.min(b.vy, -4.5);
  b.on = 0;
  b.stun = STUN;
  s.pass[q.at]++;
  fx('hanabi_pass', b.x, b.y - 80, to, q.at);
  q.from = q.at;
  q.at = to;
  q.cool = s.who.length === 2 ? 40 : 48;
  q.mv = 0;
  for (let j = 0; j < 4; j++) q.touch[j] = 0;
}
function sweets(s: S, fx: Fx): void {
  if (s.left > 0 && s.candy.length < 2 && --s.next <= 0) {
    putCandy(s);
    s.next = 75;
  }
  for (let n = s.candy.length - 1; n >= 0; n--) {
    const c = s.candy[n];
    c.t++;
    let got = -1;
    let near = 40;
    for (const i of s.who) {
      const b = s.b[i];
      const dx = Math.abs(gapX(c.x, b.x));
      if (dx < near && b.y > c.y - 50 && b.y < c.y + 24) (near = dx), (got = i);
    }
    if (got < 0) continue;
    s.candy.splice(n, 1);
    s.bag[got] += mul(s);
    s.cand[got]++;
    fx('hanabi_candy', c.x, c.y - 30, got, mul(s));
  }
}
function boom(s: S, q: Bomb, fx: Fx): void {
  const i = q.at;
  const b = s.b[i];
  q.gone = 1;
  s.hair[i]++;
  s.soot[i] = 1;
  s.holes.push({ x: Math.round(b.x), y: Math.round(b.y), who: i, hair: s.hair[i] });
  fx('hanabi_boom', b.x, b.y - 40, i, s.bag[i]);
  s.bag[i] = 0;
  b.stun = AFTER + GAP;
  b.vx = 0;
  s.candy = [];
  // 近くの人は、爆風でころんと飛ばされる(点は減らない)。先に黒こげになった人は、そのまま
  for (const j of s.who) {
    const o = s.b[j];
    const dx = gapX(b.x, o.x);
    if (j === i || s.soot[j] || Math.abs(dx) > 120 || Math.abs(o.y - b.y) > 90 || bombOf(s, j)) continue;
    o.vx = dx < 0 ? -8 : 8;
    o.vy = -6;
    o.on = 0;
    o.stun = 24;
    fx('hanabi_blow', o.x, o.y - 70, j);
  }
}
/** 回の終わりの点。生き残り+2、爆発した人へ最後に渡した人は+1(最後の回は2倍) */
function pay(s: S, fx: Fx): void {
  for (const i of s.who) {
    const lost = s.bombs.some((q) => q.at === i);
    const by = s.bombs.filter((q) => q.from === i && q.at !== i).length;
    const p = ((lost ? 0 : 2) + by) * mul(s);
    s.gain[i] = p + s.bag[i];
    s.score[i] += p + s.bag[i];
    s.bag[i] = 0;
    if (p) fx('hanabi_pay', s.b[i].x, s.b[i].y - 92, i, p + (by ? 100 : 0));
  }
}
export function result(s: S): Outcome | null {
  if (s.ph !== 3 || !isLast(s) || s.t < AFTER + 10) return null;
  return { rank: rankBy(s.who, s.score), score: [0, 1, 2, 3].map((i) => (s.who.includes(i) ? s.score[i] : 0)) };
}
