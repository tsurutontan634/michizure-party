// にょっきの決まりと、機械の相手。絵と音は scene.ts figure.ts sound.ts
import { rnd } from '../../core/state.ts';
import { BTN, BW } from '../../core/types.ts';
import type { Fx, Pads } from '../../core/types.ts';
import { ago, byLv } from '../brain.ts';
import { rankBy } from '../reg.ts';
import type { Outcome, StallArg } from '../reg.ts';

// ---- 決まりの数(フレーム) ----
export const ROUNDS = 6;
export const LIMIT = 360; // 1回の長さ
const WIN = 20; // この間に押した人どうしは、ごっつん
const JUDGE = 24; // 押してから、飛び出すまで
export const FURI = 30; // これだけ押し続けると「ふり」
const EARLY = 10; // 「はじめ!」より少し早く押したのは、始まった瞬間に押したことにする
export const SHOW = 9; // 飛び出してから、札が上がる(ぶつかる)まで
export const READY0 = 92;
export const READY = 62;
const REST = 122;
export const DIG = 46; // 結果になってから、くわが当たるまで(ごっつんが落ち着くのを待つ)
export const FINALE = 130;
// 絵の高さ
export const GY = 350;
export const TALL = 162;
export const PEEK = 28; // 土から出ている先の長さ

/** たけのこの様子: 土の中・出た・ごっつん・残った */
export const [SOIL, OUT, BONK, LAST] = [0, 1, 2, 3];
export interface Shoot {
  /** 席。-1 は、2人のときに混ざる助っ人のもぐら */
  seat: number;
  x: number;
  st: number;
  /** 押した時刻(回の時計)。-1=押していない */
  at: number;
  rel: number;
  furi: number;
  /** 土から出た時刻(全体の時計) */
  out: number;
  no: number;
  gain: number;
  /** 出たあとに押すと、その場で跳ねる(遊びの点には関係ない) */
  hop: number;
}
export interface S {
  rng: number;
  k: number;
  who: number[];
  /** 0=せーの 1=本番 2=結果 3=しめくくり 4=おわり */
  ph: number;
  /** その場面になってからのフレーム。せーの の間は負の数で、0 が「はじめ!」 */
  t: number;
  round: number;
  no: number;
  p: Shoot[];
  score: number[];
  /** もぐらの考え */
  np: { m: any; was: number }[];
  /** 一言のための数え: ごっつん、残り、ふり、1番、3番 */
  cnt: number[][];
}
export const mul = (s: S): number => (s.round === ROUNDS - 1 ? 2 : 1);
export const inSoil = (s: S): number => {
  let n = 0;
  for (const p of s.p) if (p.st === SOIL) n++;
  return n;
};

export function init(a: StallArg): S {
  // 2人のときは、もぐらを2匹はさんで4本にする
  const slot = a.who.length === 2 ? [a.who[0], -1, a.who[1], -1] : [...a.who];
  const gap = slot.length === 3 ? 160 : 130;
  return {
    rng: a.seed, k: 0, who: [...a.who], ph: 0, t: -READY0, round: 0, no: 0,
    p: slot.map((seat, i) => ({ seat, x: BW / 2 + (i - (slot.length - 1) / 2) * gap, st: SOIL, at: -1, rel: 0, furi: 0, out: -1, no: 0, gain: 0, hop: 0 })),
    score: [0, 0, 0, 0],
    np: slot.map(() => ({ m: {}, was: 0 })),
    cnt: [0, 1, 2, 3].map(() => [0, 0, 0, 0, 0]),
  };
}

export function step(s: S, pads: Pads, fx: Fx): void {
  s.k++;
  s.t++;
  if (s.ph === 0) {
    if (s.t === (s.round ? 1 - READY : -76)) fx('nyokki_seno', BW / 2, 200, -1, s.round);
    press(s, pads, fx);
    if (s.t >= 0) {
      s.ph = 1;
      s.t = 0;
      fx('nyokki_go', BW / 2, 200);
    }
  } else if (s.ph === 1) {
    press(s, pads, fx);
    if (s.t >= LIMIT - 120 && s.t < LIMIT && (LIMIT - s.t) % 60 === 0) fx('nyokki_tick', BW / 2, 60, -1, (LIMIT - s.t) / 60);
    judge(s, fx);
  }
  // 札が上がる時・ぶつかる時は、出てから少し後。通信で直されても、大きな絵が巻き戻らない
  let bonkX = 0;
  let bonkN = 0;
  for (const p of s.p) {
    if (p.out < 0 || s.k - p.out !== SHOW) continue;
    if (p.seat >= 0) s.score[p.seat] += p.gain;
    if (p.st === OUT) fx('nyokki_num', p.x, GY - TALL, p.seat, p.no);
    if (p.st === BONK) {
      bonkX += p.x;
      bonkN++;
      fx('nyokki_peel', p.x, GY - 60, p.seat);
    }
  }
  if (bonkN) fx('nyokki_bonk', bonkX / bonkN, GY - 190, -1, bonkN);
  if (s.ph === 2) {
    if (s.t === DIG) for (const p of s.p) if (p.st === LAST) fx('nyokki_dig', p.x, GY, p.seat);
    if (s.t === DIG && s.p.every((p) => p.st === BONK)) for (const p of s.p) fx('nyokki_cook', p.x, GY - 6, p.seat);
    if (s.t >= REST) {
      if (s.round === ROUNDS - 1) {
        s.ph = 3;
        s.t = 0;
        fx('nyokki_grow', BW / 2, GY);
      } else {
        s.round++;
        s.ph = 0;
        s.t = -READY;
        s.no = 0;
        for (const p of s.p) (p.st = SOIL), (p.at = p.out = -1), (p.rel = p.furi = p.no = p.gain = p.hop = 0);
      }
    }
  } else if (s.ph === 3 && s.t >= FINALE) s.ph = 4;
}
/** 押した・離したを、それぞれのたけのこに伝える */
function press(s: S, pads: Pads, fx: Fx): void {
  for (let i = 0; i < s.p.length; i++) {
    const p = s.p[i];
    let held: boolean;
    let hit: boolean;
    if (p.seat >= 0) {
      held = (pads[p.seat].held & BTN.A) !== 0;
      hit = (pads[p.seat].pressed & BTN.A) !== 0;
    } else {
      const w = brain(s, i, s.np[i].m, () => rnd(s), 1);
      held = w !== 0;
      hit = held && !s.np[i].was;
      s.np[i].was = w;
    }
    if (p.st === OUT && hit && s.k - p.out > 24 && s.k - p.hop > 16) {
      p.hop = s.k;
      fx('nyokki_hop', p.x, GY, p.seat);
    }
    if (p.st !== SOIL) continue;
    if (p.at < 0 && hit && s.t >= -EARLY && s.t < LIMIT) {
      p.at = Math.max(0, s.t);
      p.rel = p.furi = 0;
      fx('nyokki_mozo', p.x, GY, p.seat);
    } else if (p.at >= 0 && !held) {
      if (p.furi) (p.at = -1), (p.furi = 0);
      else p.rel = 1;
    } else if (p.at >= 0 && !p.rel && !p.furi && s.t - p.at >= FURI) {
      p.furi = 1;
      if (p.seat >= 0) s.cnt[p.seat][2]++;
      fx('nyokki_furi', p.x, GY, p.seat);
    }
  }
}
/** いちばん早く押した人から WIN フレームの間に押した人を、まとめて判定する */
function judge(s: S, fx: Fx): void {
  let first = -1;
  for (const p of s.p) if (p.st === SOIL && p.at >= 0 && !p.furi && (first < 0 || p.at < first)) first = p.at;
  if (first >= 0 && s.t - first >= JUDGE) {
    const g = s.p.filter((p) => p.st === SOIL && p.at >= 0 && !p.furi && p.at - first <= WIN);
    if (g.every((p) => p.rel)) {
      const one = g.length === 1;
      if (one) s.no++;
      for (const p of g) {
        p.st = one ? OUT : BONK;
        p.out = s.k;
        p.no = one ? s.no : 0;
        p.gain = (one ? s.no : -1) * mul(s);
        if (p.seat >= 0) {
          if (!one) s.cnt[p.seat][0]++;
          else if (s.no === 1) s.cnt[p.seat][3]++;
          else if (s.no === s.p.length - 1) s.cnt[p.seat][4]++;
        }
        fx('nyokki_out', p.x, GY, p.seat, p.no);
      }
    }
    first = 1;
  }
  const left = inSoil(s);
  if (left > 1 && (s.t < LIMIT || first >= 0)) return;
  for (const p of s.p)
    if (p.st === SOIL) {
      p.st = LAST;
      if (p.seat >= 0) s.cnt[p.seat][1]++;
    }
  s.ph = 2;
  s.t = 0;
}
export function result(s: S): Outcome | null {
  return s.ph < 4 ? null : { rank: rankBy(s.who, s.score), score: [...s.score] };
}

// ---- 機械の相手 ----
/** 性格。[出たがる時刻の幅, ふりをする割合] 席0=せっかち 1=気まぐれ 2=ねぼすけ 3=ふり好き */
const CHAR = [
  [14, 170, 0.12],
  [40, 320, 0.25],
  [170, 335, 0.15],
  [70, 300, 0.6],
] as const;
/** 押すなら 1。i は並びの番号(人の数え方ではない) */
function brain(s: S, i: number, m: any, r: () => number, lv: number): number {
  const me = s.p[i];
  if (s.ph !== 1 || me.st !== SOIL) {
    m.r = -1;
    m.hold = 0;
    m.q_o = [];
    m.q_w = [];
    return 0;
  }
  const t = s.t;
  const [lo, hi, fake] = CHAR[(me.seat < 0 ? i : me.seat) & 3];
  if (m.r !== s.round) {
    m.r = s.round;
    m.hold = 0;
    m.go = t + lo + (hi - lo) * r() + (r() < byLv(lv, [0.3, 0.06, 0]) ? 130 : 0); // 下手な人は、ときどき寝すごす
    m.fu = r() < fake ? t + 20 + r() * 110 : -1;
    m.out = 0;
    m.wig = 0;
  }
  let w = 0;
  for (let j = 0; j < s.p.length; j++) if (j !== i && s.p[j].st === SOIL && s.p[j].at >= 0) w++;
  const lag = byLv(lv, [24, 18, 14]);
  const out = ago<number>(m, 'o', s.p.length - inSoil(s), lag);
  const wig = ago<number>(m, 'w', w, byLv(lv, [11, 16, 14]));
  if (m.hold > 0) {
    m.hold--;
    return 1;
  }
  if (out > m.out) {
    // だれかが出た。間をずらす。残りが2人なら、あわてて出る
    m.out = out;
    if (s.p.length - out <= 2) m.go = t + byLv(lv, [50, 14, 2]) + r() * byLv(lv, [200, 170, 60]);
    else if (m.go - t < 34) m.go = t + byLv(lv, [6, 26, 34]) + r() * byLv(lv, [30, 100, 120]);
  }
  if (wig > m.wig) {
    // だれかの土が動いた。下手な人はつられて出る。上手な人は、出かけていても待つ
    if (r() < byLv(lv, [0.22, 0.05, 0])) m.go = t + r() * 6;
    else if (m.go - t < 26 && r() < byLv(lv, [0.1, 0.6, 0.95])) m.go = t + 26 + r() * 70;
  }
  m.wig = wig;
  if (t > 290 && m.go > 345) m.go = 300 + r() * byLv(lv, [90, 44, 36]);
  if (m.fu >= 0 && t >= m.fu) {
    m.fu = -1;
    if (m.go - t > 80) {
      m.hold = FURI + 8 + Math.floor(r() * 34);
      return 1;
    }
  }
  if (t >= m.go) {
    m.hold = 4 + Math.floor(r() * 6);
    m.go = t + 70;
    return 1;
  }
  return 0;
}
export const bot = (s: S, seat: number, m: any, r: () => number, lv: number): number => (brain(s, s.p.findIndex((p) => p.seat === seat), m, r, lv) ? BTN.A : 0);
