// だるまさん(だるまさんがころんだ)の盤面。1番ごとに鬼が交代する
import { approach, clamp } from '../../core/dmath.ts';
import { rnd, rndInt } from '../../core/state.ts';
import { BTN } from '../../core/types.ts';
import type { Fx, Pad, Pads } from '../../core/types.ts';
import { rankBy } from '../reg.ts';
import type { Award, Outcome, StallArg } from '../reg.ts';

export const START = 50; // 線
export const GOAL = 392; // ここまで来れば鬼に手がとどく
export const FLAG = 281; // 道の3分の2。旗がある
export const LANE = [368, 450, 538] as const; // 走る人の足もとの高さ
export const ONI_X = 464;
export const ONI_Y = 472;
export const SAY = 'だるまさんがころんだ';
export const FULL = 10;
export const NEED = 4; // これだけ唱えたら、振り向ける
/** 席を持たない、からくりのだるま。2人のときだけ走る */
export const DOLL = 4;

// 番の流れ
export const INTRO = 0; // 鬼の発表
export const CHANT = 1; // 後ろを向いている
export const TWITCH = 2; // 肩がぴくっ(前ぶれ)
export const TURN = 3; // 振り向く。終わりの6フレームは、まだ見逃す
export const STARE = 4; // にらむ
export const BACK = 5; // 木の方へ向き直る
export const CLOSE = 6; // 番の終わり
export const FIN = 7;
export const T_INTRO = 96;
export const T_TWITCH = 9;
export const T_SPIN = 15;
export const T_TURN = T_SPIN + 6;
/** 木へ向き直ってから、次を唱え始めるまで。短く唱えて振り向くほど、ひと息つくのが長い(4文字の連発で勝てないように) */
export const backLen = (s: S): number => 20 + (FULL - s.lastN) * 7;
export const T_CLOSE = 72;
export const T_FIN = 80;
export const STARE_MIN = 48;
export const STARE_MAX = 120;
const SAY_HOLD = 15; // 押し続けたときの、1文字の間
const SAY_TAP = 9; // 連打のときの、いちばん短い間

// 走る人の様子
export const RUN = 0;
export const CAUGHT = 1; // 石のまま、つつーとすべる
export const ROLL = 2; // 線まで転がる
export const DIZZY = 3; // 線で目を回す
export const TOUCH = 4; // 鬼にさわった
export const HOME = 5; // 跳ねて線へ戻る
export const T_CAUGHT = 46;
export const T_TOUCH = 12;
export const T_HOME = 42;
const SPEED = 1.75;
const REACH = 74; // どつきがとどく前の距離
const LUNGE = 12; // どついた人が止まる長さ
export const SLIDE = 30; // どつかれた人がすべる長さ
const COOL = 46;

export interface Runner {
  x: number;
  vx: number;
  st: number;
  /** いまの様子になってからのフレーム */
  t: number;
  /** すべっている残り / どついている残り / つぎにどつけるまで */
  slide: number;
  lunge: number;
  cool: number;
  /** にらまれている間に「すすむ」を押していた長さ */
  hold: number;
  /** さわれる所に居た長さ */
  near: number;
  /** 固まるときの、かっこうの番号 */
  pose: number;
  /** 最後にどついた人。-1=自分のせい */
  by: number;
  lane: number;
  from: number;
}
export interface S {
  rng: number;
  k: number;
  who: number[];
  order: number[]; // 番ごとの鬼
  turn: number;
  ph: number;
  t: number;
  left: number; // この番の残り
  len: number; // この番の長さ
  n: number; // 唱えた文字の数
  gap: number; // 最後の1文字からのフレーム
  want: number; // 早押しの控え
  lastN: number; // 前に振り向いたときの文字数
  got: number; // この番で捕まえた数
  r: Runner[]; // 0〜3=席、4=からくり
  score: number[];
  dStop: number; // からくりが、何フレームで気づくか
  // 結果の一言のための数
  nOut: number[];
  nPush: number[];
  nTouch: number[];
  nGot: number[];
  nBy: number[];
}
const newRunner = (): Runner => ({ x: START, vx: 0, st: RUN, t: 0, slide: 0, lunge: 0, cool: 0, hold: 0, near: 0, pose: 0, by: -1, lane: 0, from: START });
const zero = (): number[] => [0, 0, 0, 0, 0];

/** いまの鬼の席 */
export const oniOf = (s: S): number => s.order[s.turn];
/** いま走っている人(からくりは 4) */
export function runners(s: S): number[] {
  const o = s.order[s.turn];
  const a = s.who.filter((i) => i !== o);
  if (s.who.length === 2) a.push(DOLL);
  return a;
}
/** 動いてよいか(鬼が見ていない) */
export const free = (s: S): boolean => s.ph === CHANT || s.ph === TWITCH || s.ph === TURN || s.ph === BACK;

export function init(a: StallArg): S {
  const s: S = {
    rng: a.seed, k: 0, who: a.who, order: [], turn: 0, ph: INTRO, t: 0, left: 0, len: 0, n: 0, gap: 99, want: 0, lastN: 0, got: 0,
    r: [0, 1, 2, 3, 4].map(newRunner), score: [0, 0, 0, 0], dStop: 14, nOut: zero(), nPush: zero(), nTouch: zero(), nGot: zero(), nBy: zero(),
  };
  const o = [...a.who];
  for (let i = o.length - 1; i > 0; i--) {
    const j = rndInt(s, i + 1);
    [o[i], o[j]] = [o[j], o[i]];
  }
  s.order = o.length === 2 ? [...o, ...o] : o;
  setTurn(s);
  return s;
}
function setTurn(s: S): void {
  s.ph = INTRO;
  s.t = s.n = s.got = s.want = 0;
  s.gap = 99;
  s.lastN = 0;
  s.len = s.left = s.who.length === 3 ? 60 * 14 : Math.floor(60 * 10.6);
  s.r = s.r.map(newRunner);
  runners(s).forEach((i, n, all) => (s.r[i].lane = all.length === 2 ? n * 2 : n));
}
function go(s: S, ph: number): void {
  s.ph = ph;
  s.t = 0;
}
function say(s: S, fx: Fx): void {
  s.n++;
  s.gap = 0;
  s.want = 0;
  fx('daruma_say', ONI_X, ONI_Y, oniOf(s), s.n);
}
function oni(s: S, p: Pad, fx: Fx): void {
  const o = oniOf(s);
  s.gap++;
  switch (s.ph) {
    case CHANT:
      if (p.pressed & BTN.B) s.want = 1;
      if (s.n < FULL && ((s.want && s.gap >= SAY_TAP) || (p.held & BTN.B && s.gap >= SAY_HOLD))) say(s, fx);
      if (p.pressed & BTN.A && s.n < NEED) fx('daruma_yet', ONI_X, ONI_Y, o, NEED - s.n);
      else if (p.pressed & BTN.A || (s.n === FULL && s.gap >= 8)) {
        s.lastN = s.n;
        go(s, TWITCH);
        fx('daruma_twitch', ONI_X, ONI_Y, o);
      }
      break;
    case TWITCH:
      if (s.t >= T_TWITCH) {
        go(s, TURN);
        fx('daruma_turn', ONI_X, ONI_Y, o);
      }
      break;
    case TURN:
      if (s.t >= T_TURN) {
        go(s, STARE);
        fx('daruma_see', ONI_X, ONI_Y, o);
        const base = rndInt(s, POSES);
        runners(s).forEach((i, n) => {
          const r = s.r[i];
          r.hold = 0;
          r.pose = (base + n * 3) % POSES;
          if (r.st === RUN && (p2(r) || Math.abs(r.vx) > 0.7)) caught(s, i, fx);
        });
      }
      break;
    case STARE: {
      // 捕まえた人が転がっていくのを、見届けてから
      const wait = runners(s).some((i) => s.r[i].st === CAUGHT || (s.r[i].st === ROLL && s.r[i].t < 30));
      if (!wait && s.t >= STARE_MIN && (!(p.held & BTN.A) || s.left <= 0 || s.t >= STARE_MAX)) {
        go(s, BACK);
        s.n = 0;
        s.want = 0;
        s.dStop = 12 + rndInt(s, 15) + (rnd(s) < 0.2 ? 16 : 0);
        fx('daruma_back', ONI_X, ONI_Y, o, FULL - s.lastN);
      }
      break;
    }
    case BACK:
      if (p.pressed & BTN.B) s.want = 1;
      if (s.t >= backLen(s)) go(s, CHANT);
      break;
  }
}
/** 変なかっこうの数(絵は stone.ts) */
export const POSES = 9;
/** 押されてすべっている・どついている最中か */
const p2 = (r: Runner): boolean => r.slide > 0 || r.lunge > 0;

function caught(s: S, i: number, fx: Fx): void {
  const r = s.r[i];
  if (r.slide <= 0) r.by = -1;
  r.vx = r.slide > 0 ? 3.3 : 2.1;
  r.st = CAUGHT;
  r.t = r.slide = r.lunge = r.hold = 0;
  fx('daruma_slip', r.x, LANE[r.lane], i, r.by);
}
function runner(s: S, i: number, p: Pad, all: readonly number[], fx: Fx): void {
  const r = s.r[i];
  r.t++;
  if (r.cool > 0) r.cool--;
  switch (r.st) {
    case RUN: {
      const held = (p.held & BTN.B) !== 0;
      if (s.ph === STARE) {
        r.vx = 0;
        r.hold = held ? r.hold + 1 : 0;
        if (p.pressed & BTN.A && r.cool === 0) punch(s, i, fx);
        if (r.hold >= 4 || p2(r)) caught(s, i, fx);
        return;
      }
      if (!free(s)) {
        r.vx = r.slide = r.lunge = 0;
        return;
      }
      if (p.pressed & BTN.A && r.cool === 0 && r.slide === 0) punch(s, i, fx);
      if (r.slide > 0) {
        r.vx = 0;
        r.x += (4 * r.slide) / SLIDE;
        r.slide--;
      } else if (r.lunge > 0) {
        r.lunge--;
        r.vx = 0;
        if (r.lunge > 5) r.x += 1.2;
        if (r.lunge === 7) land(s, i, all, fx);
      } else {
        r.vx = held ? approach(r.vx, SPEED, 0.28) : approach(r.vx, 0, 0.42);
        r.x += r.vx;
      }
      r.x = clamp(r.x, START, GOAL);
      r.near = r.x >= GOAL - 1 ? r.near + 1 : 0;
      if (r.near >= 3) {
        r.st = TOUCH;
        r.t = r.slide = r.lunge = r.near = 0;
      }
      return;
    }
    case CAUGHT: {
      r.vx *= 0.945;
      r.x = Math.min(GOAL - 4, r.x + r.vx);
      if (r.t < T_CAUGHT) return;
      r.st = ROLL;
      r.t = 0;
      r.from = r.x;
      s.nOut[i]++;
      const o = oniOf(s);
      let pt = 0;
      if (i !== DOLL && s.got < 4) {
        s.got++;
        s.nGot[o]++;
        s.score[o]++;
        pt = 1;
      }
      if (r.by >= 0) s.nBy[r.by]++;
      fx('daruma_out', r.x, LANE[r.lane], i, pt);
      return;
    }
    case ROLL: {
      const T = rollLen(r);
      const u = clamp(r.t / T, 0, 1);
      r.x = r.from + (START - r.from) * (1 - (1 - u) * (1 - u));
      if (r.t >= T) {
        r.st = DIZZY;
        r.t = 0;
        r.x = START;
        fx('daruma_home', r.x, LANE[r.lane], i, 0);
      }
      return;
    }
    case DIZZY:
      // にらまれている間に立ち上がって、押しっぱなしの指で、また捕まることが無いように
      if (r.t >= 16 && s.ph !== STARE) back(r);
      return;
    case TOUCH:
      r.x = GOAL;
      if (r.t < T_TOUCH) return;
      r.st = HOME;
      r.t = 0;
      if (i !== DOLL) {
        s.score[i] += 3;
        s.nTouch[i]++;
      }
      fx('daruma_touch', r.x, LANE[r.lane], i, i === DOLL ? 0 : 3);
      return;
    case HOME:
      r.x = GOAL + (START - GOAL) * clamp(r.t / T_HOME, 0, 1);
      if (r.t >= T_HOME && s.ph !== STARE) back(r);
  }
}
export const rollLen = (r: Runner): number => 26 + Math.floor((r.from - START) * 0.07);
function back(r: Runner): void {
  r.st = RUN;
  r.x = START;
  r.t = r.vx = r.slide = r.lunge = r.hold = r.near = 0;
  r.by = -1;
}
function punch(s: S, i: number, fx: Fx): void {
  const r = s.r[i];
  r.lunge = LUNGE;
  r.cool = COOL;
  fx('daruma_punch', r.x, LANE[r.lane], i);
}
/** どつきが当たる。すぐ前の、いちばん近い人 */
function land(s: S, i: number, all: readonly number[], fx: Fx): void {
  const j = ahead(s, i, all);
  if (j < 0) return;
  const q = s.r[j];
  q.slide = SLIDE;
  q.lunge = 0;
  q.vx = 0;
  q.by = i;
  s.nPush[i]++;
  fx('daruma_hit', q.x, LANE[q.lane], j, i);
}
/** どつける相手。居なければ -1 */
export function ahead(s: S, i: number, all: readonly number[]): number {
  let best = -1;
  let d = REACH;
  for (const j of all) {
    const q = s.r[j];
    if (j === i || q.st !== RUN || q.slide > 12) continue;
    const dx = q.x - s.r[i].x;
    if (dx > -10 && dx < d) (d = dx), (best = j);
  }
  return best;
}
const padOf = (held: number, pressed: number): Pad => ({ held, pressed, released: 0, x: 0, y: 0, touch: false, tap: false, lift: false, tx: 0, ty: 0, pick: null });
/** からくりのだるま。人と同じ決まりで走る */
function doll(s: S, all: readonly number[]): Pad {
  const r = s.r[DOLL];
  if (r.st !== RUN) return padOf(0, 0);
  const since = s.ph === TWITCH ? s.t : s.ph === TURN ? s.t + T_TWITCH : s.ph === STARE ? s.t + T_TWITCH + T_TURN : -1;
  if (since >= s.dStop) return padOf(0, 0);
  if (s.ph === CHANT && s.n >= 3 && s.k % 24 === 0 && r.cool === 0 && ahead(s, DOLL, all) >= 0 && rnd(s) < 0.3) return padOf(BTN.A, BTN.A);
  // 6文字目からは、足をゆるめる
  return padOf(s.n >= 6 && s.k % 20 < 11 ? 0 : BTN.B, 0);
}

export function step(s: S, pads: Pads, fx: Fx): void {
  s.k++;
  s.t++;
  const all = runners(s);
  if (s.ph === FIN) return;
  if (s.ph === INTRO) {
    if (s.t === 2) fx('daruma_ban', 270, 230, oniOf(s), s.turn);
    if (s.t >= T_INTRO) {
      go(s, CHANT);
      fx('daruma_go', 270, 230);
    }
    return;
  }
  if (s.ph !== CLOSE) {
    oni(s, pads[oniOf(s)], fx);
    if (s.left > 0) s.left--;
    // 振り向いている途中なら、にらみ終わるまで待ってから番を終える
    if (s.left <= 0 && (s.ph === CHANT || s.ph === BACK)) {
      go(s, CLOSE);
      fx('daruma_close', 270, 230);
    }
  }
  // 計算の順番で得をしないように、番ごとに入れ替える
  for (let n = 0; n < all.length; n++) {
    const i = all[(n + s.k) % all.length];
    runner(s, i, i === DOLL ? doll(s, all) : pads[i], all, fx);
  }
  if (s.ph !== CLOSE) return;
  if (s.t === 14)
    for (const i of all) {
      const r = s.r[i];
      if (r.st !== RUN || r.x < FLAG || i === DOLL) continue;
      s.score[i]++;
      fx('daruma_flag', r.x, LANE[r.lane], i, 1);
    }
  if (s.t >= T_CLOSE) {
    if (s.turn + 1 >= s.order.length) go(s, FIN);
    else {
      s.turn++;
      setTurn(s);
    }
  }
}
export function result(s: S): Outcome | null {
  if (s.ph !== FIN || s.t < T_FIN) return null;
  const score = [0, 1, 2, 3].map((i) => (s.who.includes(i) ? s.score[i] : 0));
  return { rank: rankBy(s.who, score), score };
}
export function awards(s: S): Award[] {
  const out: Award[] = [];
  const used: number[] = [];
  const give = (list: readonly number[], lo: number, name: string, why: (n: number) => string): void => {
    let b = -1;
    for (const i of s.who) if (!used.includes(i) && list[i] >= lo && (b < 0 || list[i] > list[b])) b = i;
    if (b < 0) return;
    used.push(b);
    out.push({ who: b, name, why: why(list[b]) });
  };
  give(s.nBy, 1, 'おまえのせい', (n) => `どついて ${n}人を 線まで転がした`);
  give(s.nGot, 3, '千里眼', (n) => `鬼の番で ${n}人 見つけた`);
  give(s.nOut, 4, 'だるま本人', (n) => `${n}回 ころんだ`);
  give(s.nTouch, 2, '鬼なかせ', (n) => `鬼の背中に ${n}回 さわった`);
  give(s.nPush, 3, '張り手の達人', (n) => `${n}回 どついた`);
  give(s.nOut.map((n, i) => (i < 4 && s.k > 600 && n === 0 ? 1 : 0)), 1, '石あたま', () => '1回も 動くところを見られなかった');
  return out;
}
