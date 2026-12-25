// しらんぷり(わさびたこ焼き)の盤面と機械の相手。絵と音は draw.ts。
// 秘密(わさびの有無・たこ焼きの動き・投票)は盤面に入っているが、見せてよいのは本人の画面だけ
import { clamp, dcos, dsin, datan2, angDiff, len } from '../../core/dmath.ts';
import { touchBits } from '../../core/pad.ts';
import { rnd, rndInt, rndRange } from '../../core/state.ts';
import type { Fx, Pads } from '../../core/types.ts';
import { ago, byLv } from '../brain.ts';
import { rankBy } from '../reg.ts';
import type { Outcome, StallArg } from '../reg.ts';

/** 場面。0=配る 1=もぐもぐ 2=当てる 3=種明かし */
export const DEAL = 0;
export const EAT = 1;
export const VOTE = 2;
export const SHOW = 3;
export const ROUNDS = 3;
/** 配る長さ。1回目は約束、3回目は予告のぶん長い */
export const DEAL_LEN = [165, 105, 175];
/** 配る場面の終わりから、このフレーム前に、ふたが開く */
export const OPEN = 78;
export const EAT_LEN = 360;
export const VOTE_LEN = 312;
/** 種明かし: 矢印・太鼓・火・点・終わり */
export const T_ARROW = 16;
export const T_DRUM = 84;
export const T_FIRE = 126;
export const T_POINT = 166;
export const T_END = 266;
/** ばれてから、火を見せるまでの「ため」 */
export const WAIT = 12;
/** 指が外れていてよい合計(フレーム) */
export const PATIENCE = 60;
/** 食べ始めてから、これだけは大目に見る */
const GRACE = 50;
/** たこ焼きの半径と、指が乗っているとみなす距離 */
export const BALL = 74;
const HIT = 94;
/** 自分のたこ焼きが動ける所(中心の範囲) */
export const PIT = { l: 102, r: 438, t: 318, b: 508, x: 270, y: 418 };
/** 投票の「いない」 */
export const NONE = 4;

export interface Ball {
  x: number;
  y: number;
  dir: number;
  /** 曲がる速さと、次に変えるまで */
  turn: number;
  tw: number;
  /** 次に跳ねるまで。0以下は跳ねている途中(-HOP_A まで縮む、そのあと飛ぶ) */
  hop: number;
}
const HOP_A = 15;
const HOP_B = 30;
export interface S {
  rng: number;
  k: number;
  who: number[];
  rd: number;
  ph: number;
  t: number;
  /** わさびを食べたか */
  w: number[];
  ball: Ball[];
  /** 指が外れている合計 */
  off: number[];
  /** 火を吹いて自滅した時刻・こぼした時刻(もぐもぐの場面の t)。-1=まだ */
  burn: number[];
  drop: number[];
  /** 指が触れているか(顔がもぐもぐするか) */
  on: number[];
  /** 汗の粒 0〜3、そのもと、最後に出た時刻 */
  sw: number[];
  heat: number[];
  swAt: number[];
  /** 指の速さ(ならした物)と、前の位置 */
  vx: number[];
  vy: number[];
  lx: number[];
  ly: number[];
  /** だれに入れたか。-1=まだ 0〜3=席 4=いない */
  vote: number[];
  /** この回の点。当てた・だました・ぬれぎぬ */
  hit: number[];
  fool: number[];
  blame: number[];
  score: number[];
  /** わさびを食べた回数・当てた数・だました数・ぬれぎぬの票・自滅・こぼした・汗(結果の一言に使う) */
  ate: number[];
  nHit: number[];
  nFool: number[];
  nBlame: number[];
  nBurn: number[];
  nDrop: number[];
  nSweat: number[];
  over: number;
}
const zero = (): number[] => [0, 0, 0, 0];
const none = (): number[] => [-1, -1, -1, -1];
const has = (a: readonly number[], v: number): boolean => a.indexOf(v) >= 0;

export function init(a: StallArg): S {
  const s: S = {
    rng: a.seed, k: 0, who: a.who, rd: 0, ph: DEAL, t: 0, w: zero(), ball: [], off: zero(), burn: none(), drop: none(), on: zero(), sw: zero(), heat: zero(), swAt: none(),
    vx: zero(), vy: zero(), lx: zero(), ly: zero(), vote: none(), hit: zero(), fool: zero(), blame: zero(), score: zero(),
    ate: zero(), nHit: zero(), nFool: zero(), nBlame: zero(), nBurn: zero(), nDrop: zero(), nSweat: zero(), over: 0,
  };
  deal(s);
  return s;
}
/** わさびを配る。あまり食べていない人に、少しだけ当たりやすい */
function deal(s: S): void {
  const n = s.who.length;
  s.w = zero();
  if (n === 2) for (const i of s.who) s.w[i] = rnd(s) < 0.5 ? 1 : 0;
  else {
    let c = s.rd === ROUNDS - 1 ? [0, 1, 2, n][rndInt(s, 4)] : n === 4 ? 1 + rndInt(s, 2) : 1;
    while (c-- > 0) {
      const wt = s.who.map((i) => (s.w[i] ? 0 : 3 - Math.min(2, s.ate[i])));
      let q = rnd(s) * wt.reduce((x, y) => x + y, 0);
      let k = 0;
      while (k < n - 1 && (q -= wt[k]) >= 0) k++;
      while (s.w[s.who[k]]) k = (k + 1) % n;
      s.w[s.who[k]] = 1;
    }
  }
  for (const i of s.who) s.ate[i] += s.w[i];
  s.ball = [0, 1, 2, 3].map((i) => ({ x: PIT.x, y: PIT.y, dir: rnd(s) * 6.28, turn: 0, tw: 0, hop: 55 + rndInt(s, 30)}));
  s.off = zero();
  s.burn = none();
  s.drop = none();
  s.on = zero();
  s.sw = zero();
  s.heat = zero();
  s.swAt = none();
  s.vote = none();
  s.hit = zero();
  s.fool = zero();
  s.blame = zero();
}
/** まだ正体の分からない人(火も吹かず、こぼしてもいない) */
export const hidden = (s: S, i: number): boolean => has(s.who, i) && s.burn[i] < 0 && s.drop[i] < 0;
/** 「いない」を選べるか。何個か分からない回と、だれかが先に火を吹いた回 */
export const canNone = (s: S): boolean => s.rd === ROUNDS - 1 || s.who.length === 2 || s.who.some((i) => s.burn[i] >= 0);
/** i が選べる物か */
export const canPick = (s: S, i: number, v: number): boolean => (v === NONE ? canNone(s) && s.who.some((j) => j !== i && hidden(s, j)) : v !== i && hidden(s, v));
/** 当てる物が、もう無い(わさびの人が全員ばれた、と全員に分かる) */
function solved(s: S): boolean {
  if (!s.who.some((i) => hidden(s, i))) return true;
  const n = s.who.filter((i) => s.burn[i] >= 0).length;
  return s.rd < ROUNDS - 1 && s.who.length > 2 && n >= s.who.length - 2;
}
export const colX = (s: Pick<S, 'who'>, i: number): number => {
  const n = s.who.indexOf(i);
  return s.who.length === 4 ? 69 + n * 134 : s.who.length === 3 ? 100 + n * 170 : 150 + n * 240;
};
/** 投票で押す所 [左, 上, 幅, 高さ]。だれの画面でも同じ配置 */
export function cell(s: Pick<S, 'who'>, v: number): [number, number, number, number] {
  if (s.who.length === 2) return v === NONE ? [282, 424, 226, 130] : [32, 424, 226, 130];
  if (v === NONE) return [130, 450, 280, 92];
  const w = s.who.length === 4 ? 126 : 156;
  return [colX(s, v) - w / 2, 188, w, 232];
}

function roll(s: S, b: Ball): void {
  if (--b.tw <= 0) {
    b.turn = rndRange(s, -0.075, 0.075);
    b.tw = 16 + rndInt(s, 22);
  }
  b.dir += b.turn;
  let sp = 1.7 + (1.7 * s.t) / EAT_LEN;
  b.hop--;
  if (b.hop <= 0 && b.hop > -HOP_A) sp = 0.35; // ぐっと縮む(飛ぶ合図)
  else if (b.hop <= -HOP_A) sp = 9.4;
  if (b.hop === 0) b.dir = datan2(PIT.y - b.y + rndRange(s, -90, 90), PIT.x - b.x + rndRange(s, -120, 120));
  if (b.hop <= -HOP_B) b.hop = 58 + rndInt(s, 44);
  b.x += dcos(b.dir) * sp;
  b.y += dsin(b.dir) * sp;
  if (b.x < PIT.l || b.x > PIT.r || b.y < PIT.t || b.y > PIT.b) {
    b.x = clamp(b.x, PIT.l, PIT.r);
    b.y = clamp(b.y, PIT.t, PIT.b);
    b.dir += clamp(angDiff(datan2(PIT.y - b.y, PIT.x - b.x), b.dir), -0.5, 0.5);
  }
}
function eat(s: S, pads: Pads, fx: Fx): void {
  for (const i of s.who) {
    const p = pads[i];
    s.on[i] = p.touch && hidden(s, i) ? 1 : 0;
    // ばれて(こぼして)から、少しためて見せる
    if (s.burn[i] >= 0 && s.t === s.burn[i] + WAIT) {
      fx('wasabi_burn', colX(s, i), 130, i);
      for (const j of s.who) if (j !== i) s.score[j]++;
    }
    if (s.drop[i] >= 0 && s.t === s.drop[i] + WAIT) fx('wasabi_drop', colX(s, i), 130, i);
    if (!hidden(s, i) || s.t >= EAT_LEN) continue;
    const b = s.ball[i];
    if (s.w[i]) roll(s, b);
    else if (p.touch && len(p.tx - b.x, p.ty - b.y) < HIT * 1.6) {
      // ふつうのたこ焼きは、指におとなしくついて来る(だから、わざと動かして見せられる)
      const x = clamp(p.tx, PIT.l, PIT.r);
      const y = clamp(p.ty, PIT.t, PIT.b);
      b.x += clamp((x - b.x) * 0.34, -20, 20);
      b.y += clamp((y - b.y) * 0.34, -20, 20);
    }
    const ok = p.touch && len(p.tx - b.x, p.ty - b.y) < HIT;
    if (ok) s.off[i] = Math.max(0, s.off[i] - 0.25);
    else if (s.t > GRACE) s.off[i]++;
    if (s.off[i] >= PATIENCE) {
      if (s.w[i]) (s.burn[i] = s.t), s.nBurn[i]++;
      else (s.drop[i] = s.t), s.nDrop[i]++;
      continue;
    }
    // 汗: 指がぶれる(速さが急に変わる)と、だれでも同じようにかく。なめらかに追えば、かかない
    if (!p.touch || p.tap) s.vx[i] = s.vy[i] = 0;
    else {
      const ax = (p.tx - s.lx[i] - s.vx[i]) * 0.35;
      const ay = (p.ty - s.ly[i] - s.vy[i]) * 0.35;
      s.vx[i] += ax;
      s.vy[i] += ay;
      s.heat[i] = Math.max(0, s.heat[i] - 0.25 + Math.min(5, Math.max(0, len(ax, ay) - 1.4)));
      if (s.heat[i] > 40 && s.sw[i] < 3) {
        s.heat[i] = 0;
        s.sw[i]++;
        s.nSweat[i]++;
        s.swAt[i] = s.t;
        fx('wasabi_sweat', colX(s, i), 110, i, s.sw[i]);
      }
    }
    s.lx[i] = p.tx;
    s.ly[i] = p.ty;
  }
  if (s.t < EAT_LEN && s.t % 26 === 6) fx('wasabi_munch', 270, 120);
}
/** 締め切った後の点 */
function judge(s: S): void {
  for (const i of s.who) {
    const v = s.vote[i];
    if (v === NONE ? !s.who.some((j) => j !== i && hidden(s, j) && s.w[j]) : v >= 0 && s.w[v]) s.hit[i] = 2;
    const n = s.who.filter((j) => s.vote[j] === i).length;
    if (!hidden(s, i)) continue;
    if (s.w[i]) s.fool[i] = n ? 0 : 3;
    else s.blame[i] = Math.min(2, n);
    s.nBlame[i] += s.w[i] ? 0 : n;
  }
}
const go = (s: S, ph: number, t = 0): void => void ((s.ph = ph), (s.t = t));
export function step(s: S, pads: Pads, fx: Fx): void {
  s.k++;
  s.t++;
  const last = s.rd === ROUNDS - 1;
  switch (s.ph) {
    case DEAL:
      if (last && s.t === 8) fx('wasabi_last');
      if (s.t === DEAL_LEN[s.rd] - OPEN) fx('wasabi_open', 270, PIT.y);
      if (s.t >= DEAL_LEN[s.rd]) go(s, EAT), fx('wasabi_eat');
      break;
    case EAT: {
      eat(s, pads, fx);
      const open = s.who.some((i) => hidden(s, i));
      // 締め切りの直前にばれた人の「ため」は、最後まで見せる
      const busy = s.who.some((i) => (s.burn[i] >= 0 && s.t < s.burn[i] + 60) || (s.drop[i] >= 0 && s.t < s.drop[i] + 40));
      if (s.t >= EAT_LEN) for (const i of s.who) s.on[i] = 0;
      if (s.t >= EAT_LEN || !open) {
        if (busy) break;
        if (solved(s)) go(s, SHOW, T_POINT + 14), fx('wasabi_done');
        else go(s, VOTE), fx('wasabi_ask');
      }
      break;
    }
    case VOTE:
      if (s.t > 6)
        for (const i of s.who) {
          const p = pads[i];
          if (!p.tap) continue;
          for (const v of [0, 1, 2, 3, NONE]) {
            if (!canPick(s, i, v)) continue;
            const [x, y, w, h] = cell(s, v);
            if (p.tx < x - 4 || p.tx > x + w + 4 || p.ty < y - 14 || p.ty > y + h + 14) continue;
            if (s.vote[i] !== v) fx('wasabi_pick', p.tx, p.ty, i, v);
            s.vote[i] = v;
          }
        }
      if (s.t >= VOTE_LEN - 180 && (VOTE_LEN - s.t) % 60 === 0 && s.t < VOTE_LEN) fx('wasabi_tick', 270, 100, (VOTE_LEN - s.t) / 60);
      if (s.t >= VOTE_LEN) go(s, SHOW), fx('wasabi_lock');
      break;
    default: {
      if (s.t === 2) judge(s);
      if (s.t === T_ARROW) fx('wasabi_arrow', 270, 200);
      if (s.t === T_DRUM) fx('wasabi_drum', 270, 200);
      if (s.t === T_FIRE) {
        let n = 0;
        for (const i of s.who) if (s.w[i] && s.burn[i] < 0) fx('wasabi_fire', colX(s, i), 250, i, n++);
        if (!n) fx('wasabi_calm', 270, 250);
      }
      if (s.t === T_POINT)
        for (const i of s.who) {
          const g = s.hit[i] + s.fool[i] + s.blame[i];
          s.score[i] += g;
          s.nHit[i] += s.hit[i] ? 1 : 0;
          s.nFool[i] += s.fool[i] ? 1 : 0;
          if (g) fx('wasabi_point', colX(s, i), 200, i, g);
        }
      if (s.t < T_END + (last ? 40 : 0)) break;
      if (last) s.over = 1;
      else {
        s.rd++;
        deal(s);
        go(s, DEAL);
      }
    }
  }
}
export const result = (s: S): Outcome | null => (s.over ? { rank: rankBy(s.who, s.score), score: [...s.score] } : null);

// ───────── 機械の相手 ─────────
// 顔が無いので、くせは「指のぶれ」で出す(盤面は、だれの指でも同じ決まりで汗を描く)。
// 自分のわさびは知っていてよい。ほかの人は、全員に見えている汗だけで見る
export function bot(s: S, i: number, m: any, r: () => number, lv: number): number {
  const key = s.rd * 10 + s.ph;
  if (m.key !== key) {
    m.key = key;
    m.x = PIT.x;
    m.y = PIT.y;
    m.q_b = [];
    m.nx = m.ny = 0;
    m.go = 6 + Math.floor(r() * byLv(lv, [34, 26, 18]));
    // ぶれる時間帯。わさびの人はつい、ふつうの人はときどきわざと
    m.sh = [];
    const p = s.w[i] ? byLv(lv, [0.9, 0.7, 0.5]) : byLv(lv, [0.12, 0.25, 0.36]);
    for (let n = 0; n < 2; n++) if (r() < (n ? p * 0.4 : p)) m.sh.push(70 + Math.floor(r() * 210), 26 + Math.floor(r() * 30));
    m.lost = -99;
    m.pick = -2;
  }
  const b = s.ball[i];
  if (s.ph === DEAL) return s.t > DEAL_LEN[s.rd] - 30 + m.go ? touchBits(PIT.x, PIT.y) : 0;
  if (s.ph === EAT) {
    if (!hidden(s, i) || s.t < m.go - 24) return 0;
    const [ox, oy] = ago<[number, number]>(m, 'b', [b.x, b.y], byLv(lv, [19, 14, 10]));
    if (s.t % 24 === 0) {
      m.nx = (r() - 0.5) * byLv(lv, [130, 80, 44]);
      m.ny = (r() - 0.5) * byLv(lv, [130, 80, 44]);
    }
    // よそ見して、しばらく置いていかれる
    if (s.w[i] && s.t - m.lost > 90 && r() < byLv(lv, [0.0085, 0.0075, 0.0025])) m.lost = s.t;
    if (s.w[i]) {
      if (s.t - m.lost > byLv(lv, [30, 30, 18])) {
        m.x += clamp((ox + m.nx * 0.5 - m.x) * 0.16, -13, 13);
        m.y += clamp((oy + m.ny * 0.5 - m.y) * 0.16, -13, 13);
      }
    } else {
      m.x += (PIT.x + m.nx - m.x) * 0.05;
      m.y += (PIT.y + m.ny * 0.6 - m.y) * 0.05;
    }
    let sh = 0;
    for (let n = 0; n < m.sh.length; n += 2) if (s.t >= m.sh[n] && s.t < m.sh[n] + m.sh[n + 1]) sh = dsin(s.t * 0.8) * 13;
    return touchBits(clamp(m.x + sh, 0, 538), clamp(m.y + sh * 0.3, 0, 598));
  }
  if (s.ph === VOTE) {
    if (m.pick === -2) {
      m.pick = think(s, i, r, lv);
      m.at = Math.max(60 + Math.floor(r() * 170), s.t + 15); // 途中から代わったときも、押しそびれない
    }
    if (m.pick < 0 || s.t < m.at || s.t > m.at + 7) return 0;
    const [x, y, w, h] = cell(s, m.pick);
    return touchBits(x + w / 2, y + h / 2);
  }
  return 0;
}
/** だれに入れるか */
function think(s: S, i: number, r: () => number, lv: number): number {
  const men = s.who.filter((j) => canPick(s, i, j));
  const no = canPick(s, i, NONE);
  if (!men.length) return -1;
  const hi = Math.max(...men.map((j) => s.sw[j]));
  if (r() < byLv(lv, [0.2, 0.5, 0.75])) {
    // 汗をかいた人をうたがう。だれもかいていなければ「いない」に寄る
    if (hi === 0 && no) return NONE;
    const top = men.filter((j) => s.sw[j] === hi);
    return top[Math.floor(r() * top.length)];
  }
  if (no && r() < (men.length === 1 ? 0.5 : 0.25)) return NONE;
  return men[Math.floor(r() * men.length)];
}
