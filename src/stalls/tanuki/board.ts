// 狸はだれだ: 盤面。お題を配る → 描く → 1枚ずつ見せる → 当てる → 種明かし。
// 秘密(お題・描いている途中の絵・投票)は盤面に入っているが、見せてよいのは本人の画面だけ。
// 狸かどうかは、種明かしまで本人にも見せない
import { rnd, rndInt } from '../../core/state.ts';
import type { Fx, Pad, Pads } from '../../core/types.ts';
import { rankBy } from '../reg.ts';
import type { Outcome, StallArg } from '../reg.ts';
import { PAIRS, dotsOf, handAt, newHand, onPaper } from './words.ts';
import type { Word } from './words.ts';

/** 場面 */
export const DEAL = 0;
export const DRAW = 1;
export const GAP = 2;
export const SHOW = 3;
export const VOTE = 4;
export const TELL = 5;

/** 長さと、種明かしの時刻(フレーム)。見本では、全部を9秒に縮めて見せる */
export const SLOW = {
  deal: 240, draw: 840, gap: 56, per: 108, rest: 16, vote: 960, least: 330, hurry: 300,
  tok: 24, tokGap: 24, roll: 128, find: 208, poof: 238, judge: 292, back: 356, leaf: 384, word: 400, point: 505, end: 640,
};
export type Times = typeof SLOW;
const FAST: Times = {
  deal: 54, draw: 150, gap: 6, per: 14, rest: 8, vote: 86, least: 80, hurry: 80,
  tok: 4, tokGap: 6, roll: 28, find: 44, poof: 58, judge: 84, back: 140, leaf: 150, word: 154, point: 200, end: 300,
};
/** この種のときだけ、見本用の早回しになる */
export const DEMO_SEED = 770029;
export const tm = (s: Pick<S, 'fast'>): Times => (s.fast ? FAST : SLOW);

/** 1人が打てる点の数。使い切ると墨が切れる(ふつうに描けば届かない) */
export const INK = 300;
/** これより点が少ない絵は、白紙とみなす */
export const BLANK = 10;
/** 描き直しのボタン [左, 上, 幅, 高さ] */
export const REDO = [346, 522, 184, 68] as const;

export interface S {
  rng: number;
  k: number;
  ph: number;
  t: number;
  fast: number;
  who: number[];
  /** お題の組・狸の側(0か1)・狸の席(席を持たない飾りの絵のこともある)・ひやかしの種 */
  pair: number;
  side: number;
  fox: number;
  salt: number;
  /** 筆が紙に付いているか */
  pen: number[];
  /** 筆の先。[x0,y0,x1,y1…](絵にだけ使う) */
  tip: number[];
  /** いま描いている線の、まだ移していない点 */
  cur: number[][];
  /** 席ごとの、描いた線。書き換えず、足すたびに新しい配列にする。最後の線は、筆が付いている間は途中 */
  $ink: (readonly (readonly number[])[])[];
  /** 点の数・線の数・照合用の合計($ink は照合されないので) */
  n: number[];
  m: number[];
  sum: number[];
  redo: number[];
  /** だれに入れたか。-1=まだ */
  vote: number[];
  left: number;
  /** 狸でない人から集まった票 */
  got: number[];
  caught: number;
  /** 点の内わけ: 当てた・潔白・狸 */
  hit: number[];
  clean: number[];
  sly: number[];
  score: number[];
  over: number;
}
const zero = (): number[] => [0, 0, 0, 0];
export const seated = (s: Pick<S, 'who'>, i: number): boolean => s.who.indexOf(i) >= 0;
/** その席がもらったお題。画面に出してよいのは、本人だけ */
export const wordOf = (s: Pick<S, 'pair' | 'side' | 'fox'>, i: number): Word => PAIRS[s.pair][i === s.fox ? s.side : 1 - s.side];
export const blank = (s: S, i: number): boolean => s.n[i] < BLANK;

/** 見せ合いの、席 i のうちわの中心と、紙に対する大きさ */
export const GRID_K = 0.46;
export const slotX = (i: number): number => (i % 2 ? 403 : 137);
export const slotY = (i: number): number => (i < 2 ? 206 : 432);
/** 押せる範囲に入っているか */
const inSlot = (i: number, x: number, y: number): boolean => Math.abs(x - slotX(i)) < 130 && y > slotY(i) - 108 && y < slotY(i) + 116;

export function init(a: StallArg): S {
  const s: S = {
    rng: a.seed, k: 0, ph: DEAL, t: 0, fast: a.demo ? 1 : 0, who: a.who, pair: 0, side: 0, fox: 0, salt: 0,
    pen: zero(), tip: [...zero(), ...zero()], cur: [[], [], [], []], $ink: [[], [], [], []], n: zero(), m: zero(), sum: zero(), redo: [1, 1, 1, 1],
    vote: [-1, -1, -1, -1], left: 0, got: zero(), caught: 0, hit: zero(), clean: zero(), sly: zero(), score: zero(), over: 0,
  };
  for (let i = 0; i < 3; i++) rnd(s);
  s.pair = s.fast ? 0 : rndInt(s, PAIRS.length);
  s.side = s.fast ? 1 : rndInt(s, 2);
  s.fox = rndInt(s, 4);
  s.salt = rndInt(s, 9999);
  // 足りない席は、飾りの絵(かかし・こけし)が埋める。人と同じ決まりで、先に描き終えておく
  for (let i = 0; i < 4; i++) {
    if (seated(s, i)) continue;
    const w = wordOf(s, i);
    const h = newHand(() => rnd(s), w, 1);
    for (let q = 0; q < w.ink.length; q++) {
      if (h[8] & (1 << q)) continue;
      const n = dotsOf(w, q);
      for (let d = 0; d < n; d += 2) {
        const [x, y] = handAt(w, h, q, d);
        dab(s, i, Math.round(x / 2) * 2, Math.round(y / 2) * 2);
      }
      lift(s, i);
    }
  }
  return s;
}

/** 途中の点を、書き換えない配列へ移す。end なら線を終える */
function flush(s: S, i: number): void {
  const c = s.cur[i];
  if (!c.length) return;
  const old = s.$ink[i];
  // 線の数より多く入っていれば、最後の1本は描いている途中
  const open = old.length === s.m[i];
  const next = open ? [...old.slice(0, -1), [...old[old.length - 1], ...c]] : [...old, c.slice()];
  s.$ink = s.$ink.map((v, j) => (j === i ? next : v));
  s.cur[i] = [];
}
/** 筆が (x,y) にある。遠ければ点を足し、まっすぐ続くなら最後の点を動かすだけにする */
function dab(s: S, i: number, x: number, y: number): void {
  if (!s.pen[i]) {
    if (s.n[i] >= INK) return;
    s.pen[i] = 1;
    s.m[i]++;
    s.cur[i] = [x, y];
    s.n[i]++;
    return;
  }
  const c = s.cur[i];
  const e = c.length;
  let far = 6;
  if (e >= 2) {
    const lx = c[e - 2];
    const ly = c[e - 1];
    const d = (x - lx) * (x - lx) + (y - ly) * (y - ly);
    // 残りが少なくなったら、間を広げて長持ちさせる
    if (s.n[i] > 120) far = 9;
    if (s.n[i] > 190) far = 15;
    if (s.n[i] > 245) far = 30;
    if (d < far * far) return;
    if (e >= 4) {
      const ax = c[e - 4];
      const ay = c[e - 3];
      const vx = x - ax;
      const vy = y - ay;
      const L = vx * vx + vy * vy;
      const off = (lx - ax) * vy - (ly - ay) * vx;
      if (L < 2500 && off * off < L * 1.7 && vx * (lx - ax) + vy * (ly - ay) > 0) {
        c[e - 2] = x;
        c[e - 1] = y;
        return;
      }
    }
  }
  if (s.n[i] >= INK) return;
  c.push(x, y);
  s.n[i]++;
  s.sum[i] = (s.sum[i] * 31 + x * 601 + y) >>> 0;
  // 最後の2点は手元に残す(まだ動かすことがある)
  if (c.length >= 52) {
    const keep = c.splice(c.length - 4, 4);
    flush(s, i);
    s.cur[i] = keep;
  }
}
function lift(s: S, i: number): void {
  if (!s.pen[i]) return;
  flush(s, i);
  s.pen[i] = 0;
}
function wipe(s: S, i: number): void {
  s.pen[i] = 0;
  s.cur[i] = [];
  s.$ink = s.$ink.map((v, j) => (j === i ? [] : v));
  s.n[i] = s.m[i] = 0;
}
const onRedo = (p: Pad): boolean => p.tx >= REDO[0] - 4 && p.tx <= REDO[0] + REDO[2] + 6 && p.ty >= REDO[1] - 6;

function draw(s: S, pads: Pads, fx: Fx): void {
  for (const i of s.who) {
    const p = pads[i];
    if (p.tap && onRedo(p)) {
      if (s.redo[i] && s.n[i]) {
        s.redo[i] = 0;
        wipe(s, i);
        fx('tanuki_redo', 270, 280, i);
      }
      continue;
    }
    // 紙の外へ出たら筆が離れ、戻ればまた描ける
    if (!p.touch || !onPaper(p.tx, p.ty)) {
      lift(s, i);
      continue;
    }
    const was = s.pen[i];
    const n = s.n[i];
    s.tip[i * 2] = p.tx;
    s.tip[i * 2 + 1] = p.ty;
    dab(s, i, p.tx, p.ty);
    if (!was && s.pen[i]) fx('tanuki_pen', p.tx, p.ty, i);
    if (n < INK && s.n[i] >= INK) fx('tanuki_dry', p.tx, p.ty, i);
  }
}
function vote(s: S, pads: Pads, fx: Fx): void {
  const T = tm(s);
  if (s.t > 6)
    for (const i of s.who) {
      const p = pads[i];
      if (!p.tap) continue;
      for (let v = 0; v < 4; v++) {
        if (!inSlot(v, p.tx, p.ty)) continue;
        if (v === i) fx('tanuki_own', slotX(v), slotY(v), i);
        else if (s.vote[i] !== v) {
          s.vote[i] = v;
          fx('tanuki_pick', slotX(v), slotY(v), i, v);
        }
      }
    }
  s.left--;
  // 全員が入れたら、残りは5秒(その間も替えられる)
  if (s.t > T.least && s.left > T.hurry && s.who.every((i) => s.vote[i] >= 0)) {
    s.left = T.hurry;
    fx('tanuki_all');
  }
  if (s.left > 0 && s.left <= 300 && s.left % 60 === 0 && !s.fast) fx('tanuki_tick', 270, 100, s.left / 60);
}
/** 締め切った後の勘定。狸の票は葉っぱなので、数えない */
function judge(s: S): void {
  const men = s.who.filter((i) => i !== s.fox);
  for (const i of men) if (s.vote[i] >= 0) s.got[s.vote[i]]++;
  let top = 0;
  for (let j = 0; j < 4; j++) if (j !== s.fox) top = Math.max(top, s.got[j]);
  s.caught = s.got[s.fox] > top ? 1 : 0;
  for (const i of men) {
    s.hit[i] = s.vote[i] === s.fox ? 2 : 0;
    s.clean[i] = s.got[i] === 0 && !blank(s, i) ? 1 : 0;
  }
  if (seated(s, s.fox) && !blank(s, s.fox)) s.sly[s.fox] = s.caught ? men.length - s.got[s.fox] : 4;
}
function tell(s: S, fx: Fx): void {
  const T = tm(s);
  const x = slotX(s.fox);
  const y = slotY(s.fox);
  if (s.t === 2) judge(s);
  s.who.forEach((i, n) => {
    if (s.vote[i] >= 0 && s.t === T.tok + n * T.tokGap) fx('tanuki_tok', slotX(s.vote[i]), slotY(s.vote[i]) - 80, i, n);
  });
  if (s.t === T.roll) fx('tanuki_roll');
  if (s.t === T.find) fx('tanuki_find', x, y, s.fox);
  if (s.t === T.poof) fx('tanuki_poof', 270, 300, s.fox);
  if (s.t === T.judge) fx('tanuki_judge', 270, 300, s.fox, s.caught);
  if (s.t === T.leaf && seated(s, s.fox) && s.vote[s.fox] >= 0) fx('tanuki_leaf', slotX(s.vote[s.fox]), slotY(s.vote[s.fox]) - 80, s.fox);
  if (s.t === T.word) fx('tanuki_word');
  s.who.forEach((i, n) => {
    if (s.t !== T.point + n * 9) return;
    const g = s.hit[i] + s.clean[i] + s.sly[i];
    s.score[i] = g;
    if (g) fx('tanuki_point', slotX(i), slotY(i), i, g);
  });
  if (s.t >= T.end) s.over = 1;
}
const go = (s: S, ph: number): void => void ((s.ph = ph), (s.t = 0));
export function step(s: S, pads: Pads, fx: Fx): void {
  const T = tm(s);
  s.k++;
  s.t++;
  switch (s.ph) {
    case DEAL:
      if (s.t === 2) fx('tanuki_open', 270, 280);
      if (s.t >= T.deal) go(s, DRAW), fx('tanuki_start');
      break;
    case DRAW:
      draw(s, pads, fx);
      if (T.draw - s.t <= 300 && (T.draw - s.t) % 60 === 0 && s.t < T.draw && !s.fast) fx('tanuki_tick', 270, 100, (T.draw - s.t) / 60);
      if (s.t >= T.draw) {
        for (const i of s.who) lift(s, i);
        go(s, GAP);
        fx('tanuki_stop');
      }
      break;
    case GAP:
      if (s.t >= T.gap) go(s, SHOW);
      break;
    case SHOW: {
      const n = Math.floor((s.t - 1) / T.per);
      if (n < 4 && (s.t - 1) % T.per === (s.fast ? 0 : 14)) fx('tanuki_flip', 270, 300, n);
      if (s.t >= T.per * 4 + T.rest) {
        go(s, VOTE);
        s.left = T.vote;
        fx('tanuki_ask');
      }
      break;
    }
    case VOTE:
      vote(s, pads, fx);
      if (s.left <= 0) go(s, TELL), fx('tanuki_lock');
      break;
    default:
      tell(s, fx);
  }
}
export const result = (s: S): Outcome | null => (s.over ? { rank: rankBy(s.who, s.score), score: [...s.score] } : null);
