// まわし太鼓の決まりと進行(盤面)と、機械の相手。絵と音は look.ts
import { clamp } from '../../core/dmath.ts';
import { rndInt } from '../../core/state.ts';
import { BTN } from '../../core/types.ts';
import type { Fx, Pads } from '../../core/types.ts';
import { ago, byLv } from '../brain.ts';
import { rankBy } from '../reg.ts';
import type { Award, Outcome, StallArg } from '../reg.ts';

// ───────── 決まりの数(フレーム) ─────────
export const CELL = 15; // 1マス(1分に120拍の、8分音符)
export const BAR = CELL * 8;
export const BEAT = 30;
/** いちばん最初だけ、予告をこれだけ長くする */
export const FIRST = 30;
/** 打った時刻のずれを許す幅と、その人のくせ(全体の早め・遅め)として引く上限 */
export const TOL = 7;
export const BIAS = 6;
const NEAR = TOL + BIAS;
/** 返しが終わってから答え合わせまで。最後の打がほかの端末に届くのを待つ */
const CALC = 14;
/** 判定の場面: 巻物をめくり始める / 1マスの間 / 結果が出る */
export const SWEEP = 24;
export const SW = 5;
export const VERDICT = SWEEP + SW * 8 + 2;
/** 結果が出てから、親の皮が破れる / 狸が出る / ばちが落ちてくる まで */
export const RIP = 12;
export const TANUKI = 14;
export const BONK = 20;
/** 合奏の判定: 1小節ごとにはんこを押す間 */
export const STAMP0 = 26;
export const STAMP = 18;
export const YOO = 6; // しめの「いよーっ」
export const PON = 44; // しめの「ポン」

/** 場面 */
export const LEAD = 0; // 予告「○○の番!」
export const CALL = 1; // 出題
export const DEMO = 2; // お手本
export const READY = 3; // せーの!
export const ECHO = 4; // 返し
export const JUDGE = 5;
export const ELEAD = 6; // 合奏の予告
export const ENS = 7; // 合奏
export const EJUDGE = 8;
export const TAIL = 9; // 一本締め
const LEN = [90, BAR, BAR, 60, BAR, 135, 90, 0, 120, 92] as const;

/** 判定の理由(親の点の決まり方)。0=囃子方の番 1=ねらいどおり 2=全員返せた 3=だれも返せない 4=親の自滅 5=全滅 */
export type Why = 0 | 1 | 2 | 3 | 4 | 5;
export const DON = 0;
export const KA = 1;
/** 囃子方(親が打たなかったとき)の譜面。0=休み 1=ドン 2=カッ */
const SPARE = [
  [1, 0, 1, 1, 1, 0, 2, 0],
  [1, 0, 2, 0, 1, 1, 2, 0],
  [1, 1, 0, 1, 0, 0, 2, 0],
  [2, 0, 1, 0, 2, 2, 1, 0],
  [1, 0, 0, 2, 1, 0, 2, 0],
] as const;

export interface S {
  rng: number;
  k: number;
  who: number[];
  /** 親の順番。合奏の小節の順でもある */
  order: number[];
  rd: number;
  ph: number;
  t: number;
  /** いまの番の譜面。0=休み 1=ドン 2=カッ */
  pat: number[];
  pats: number[][];
  /** 親の打が足りず、囃子方が代わりに打った */
  aut: number;
  /** 返しで打った音。時刻(返しの頭が0)*2+音の種類。席の番号で引く */
  hits: number[][];
  /** 答え合わせ。0=まだ 1=済み */
  calc: number;
  /** お手本の音ごとの結果(0=抜け 1=合った 2=音の種類ちがい) */
  hold: number[][];
  /** 打った音ごとの、当たったお手本の番号。-1=よけいな音 */
  use: number[][];
  /** その人のくせ(引いたずれ) */
  off: number[];
  /** この番で返せたか。合奏では小節ごと */
  ok: number[];
  bars: number[][];
  why: Why;
  gain: number[];
  score: number[];
  /** 最後に打ったフレームと種類(絵のため) */
  at: number[];
  kind: number[];
  /** 記録(一言のため): 落とした回数、自滅、ねらいどおり、よけいな音、早め遅めの合計 */
  miss: number[];
  self: number[];
  aim: number[];
  over: number[];
  lean: number[];
}
const z4 = (v = 0): number[] => [v, v, v, v];
const e4 = (): number[][] => [[], [], [], []];

export function init(a: StallArg): S {
  const s: S = {
    rng: a.seed, k: 0, who: a.who, order: [], rd: 0, ph: LEAD, t: -FIRST - 1, pat: new Array(8).fill(0), pats: [], aut: 0, hits: e4(), calc: 0, hold: e4(), use: e4(),
    off: z4(), ok: z4(), bars: e4(), why: 0, gain: z4(), score: z4(), at: z4(-99), kind: z4(), miss: z4(), self: z4(), aim: z4(), over: z4(), lean: z4(),
  };
  // 2人なら2回ずつ。だれから始めるかは毎回ちがう
  const n = a.who.length;
  const from = rndInt(s, n);
  for (let i = 0; i < (n === 2 ? 4 : n); i++) s.order.push(a.who[(from + i) % n]);
  return s;
}

export const owner = (s: S): number => s.order[Math.min(s.rd, s.order.length - 1)];
export const lenOf = (s: S, ph = s.ph): number => (ph === ENS ? BAR * s.order.length : LEN[ph]);
/** 出題の時刻(出題の頭が0) */
export const callT = (s: S): number => (s.ph === LEAD ? s.t - LEN[LEAD] : s.ph === CALL ? s.t : -999);
/** 返しの時刻(返しの頭が0)。返しと合奏の、前後の構えからも続いている */
export function backT(s: S): number {
  switch (s.ph) {
    case READY:
    case ELEAD: return s.t - LEN[s.ph];
    case ECHO:
    case ENS: return s.t;
    case JUDGE: return s.t + BAR;
    case EJUDGE: return s.t + BAR * s.order.length;
    default: return -999;
  }
}
export const inEns = (s: S): boolean => s.ph >= ELEAD;
/** いま合わせるお手本。時刻*2+種類 */
export function targets(s: S): number[] {
  const out: number[] = [];
  const ps = inEns(s) ? s.pats : [s.pat];
  ps.forEach((p, b) => p.forEach((v, c) => v && out.push((b * BAR + c * CELL) * 2 + v - 1)));
  return out;
}
/** お手本 tg と、打った音 hits を合わせる。くせ(ずれの真ん中の値)を引き、前から順に、まだ使っていない一番近い音に当てる */
export function match(tg: readonly number[], hits: readonly number[]): { off: number; hold: number[]; use: number[] } {
  const d: number[] = [];
  for (const h of hits) {
    let best = NEAR + 1;
    for (const g of tg) {
      const e = (h >> 1) - (g >> 1);
      if (Math.abs(e) < Math.abs(best)) best = e;
    }
    if (Math.abs(best) <= NEAR) d.push(best);
  }
  d.sort((a, b) => a - b);
  const n = d.length;
  const off = n ? clamp((d[(n - 1) >> 1] + d[n >> 1]) / 2, -BIAS, BIAS) : 0;
  const hold = tg.map(() => 0);
  const taken = tg.map(() => false);
  const use = hits.map((h) => {
    let at = -1;
    let best = TOL + 0.6;
    tg.forEach((g, j) => {
      const e = Math.abs((h >> 1) - off - (g >> 1));
      if (!taken[j] && e < best) (best = e), (at = j);
    });
    if (at >= 0) (taken[at] = true), (hold[at] = (h & 1) === (tg[at] & 1) ? 1 : 2);
    return at;
  });
  return { off, hold, use };
}
/** 合った音が75%以上で、よけいな音が1つ以下 */
const pass = (n: number, good: number, extra: number): boolean => n > 0 && good * 4 >= n * 3 && extra <= 1;

function settle(s: S): void {
  s.calc = 1;
  const tg = targets(s);
  const ens = inEns(s);
  for (const i of s.who) {
    const m = match(tg, s.hits[i]);
    s.hold[i] = m.hold;
    s.use[i] = m.use;
    s.off[i] = m.off;
    if (ens) {
      s.bars[i] = s.order.map((_, b) => {
        const inBar = (v: number): boolean => Math.floor(((v >> 1) + (CELL >> 1)) / BAR) === b;
        const mine = m.hold.filter((_h, j) => inBar(tg[j]));
        const ex = s.hits[i].filter((h, j) => m.use[j] < 0 && (inBar(h) || (b === 0 && h < 0))).length;
        return pass(mine.length, mine.filter((h) => h === 1).length, ex) ? 1 : 0;
      });
    } else {
      const ex = m.use.filter((u) => u < 0).length;
      s.ok[i] = pass(tg.length, m.hold.filter((h) => h === 1).length, ex) ? 1 : 0;
      s.over[i] += ex;
      s.lean[i] += m.off;
    }
  }
  if (ens) return;
  // 点を決める(配るのは、結果を見せるとき)
  const o = owner(s);
  const kids = s.who.filter((i) => i !== o);
  const n = kids.filter((i) => s.ok[i]).length;
  s.gain = z4();
  if (s.aut) s.why = n || s.ok[o] ? 0 : 5;
  else if (!s.ok[o]) s.why = n ? 4 : 5;
  else if (n === kids.length) s.why = 2;
  else s.why = n || kids.length === 1 ? 1 : 3;
  for (const i of kids) if (s.ok[i]) s.gain[i] = s.why === 4 ? 3 : 2;
  if (s.why === 1) s.gain[o] = 3;
  if (s.why === 3) s.gain[o] = 1;
  for (const i of s.who) if (!s.ok[i]) s.miss[i]++;
  if (!s.aut && !s.ok[o]) s.self[o]++;
  if (s.why === 1) s.aim[o]++;
}

function next(s: S): void {
  s.t = 0;
  if (s.ph === JUDGE) {
    s.pats.push(s.pat);
    s.rd++;
    s.ph = s.rd < s.order.length ? LEAD : ELEAD;
    s.pat = new Array(8).fill(0);
    s.aut = 0;
  } else s.ph++;
  if (s.ph === LEAD || s.ph === ELEAD) {
    s.hits = e4();
    s.calc = 0;
  }
}
/** 場面の頭と、決まった時刻にすること */
function cue(s: S, fx: Fx): void {
  const { ph, t } = s;
  const tick = ph <= ECHO || ph === ELEAD || ph === ENS;
  if (tick && t % BEAT === 0) fx('taiko_beat', 270, 0, ph !== LEAD && ph !== ELEAD && t % BAR === 0 ? 1 : 0);
  if (ph === LEAD && t === -FIRST + 1) fx('taiko_turn', 270, 0, owner(s));
  if (ph === LEAD && t === 0 && s.rd > 0) fx('taiko_turn', 270, 0, owner(s));
  if (ph === DEMO) {
    if (t === 0 && s.pat.filter((v) => v).length < 3) {
      s.aut = 1;
      s.pat = [...SPARE[rndInt(s, SPARE.length)]];
      fx('taiko_aut', 270, 200);
    }
    const c = t / CELL;
    if (t % CELL === 0 && s.pat[c]) fx('taiko_demo', c, s.pat[c] - 1, demoWho(s, c));
  }
  if (ph === READY) {
    if (t === 0) fx('taiko_gone', 270, 150);
    if (t % BEAT === 0) fx('taiko_seno', 270, 0, t / BEAT);
  }
  if (ph === JUDGE) {
    if (t === CALC) settle(s);
    const w = t - SWEEP;
    if (w >= 0 && w < SW * 8 && w % SW === 0) fx('taiko_sweep', 270, 0, w / SW);
    if (t === VERDICT) for (const i of s.who) (s.score[i] += s.gain[i]), fx(s.ok[i] ? 'taiko_ok' : 'taiko_ng', 0, 0, i, s.gain[i]);
    if (t === VERDICT + RIP && s.why === 4) fx('taiko_rip', 0, 0, owner(s));
    if (t === VERDICT + TANUKI && s.why === 5) fx('taiko_tanuki');
    if (t === VERDICT + BONK) for (const i of s.who) if (!s.ok[i] && !(s.why === 4 && i === owner(s))) fx('taiko_bonk', 0, 0, i);
  }
  if (ph === ELEAD && t % BEAT === 0) fx(t ? 'taiko_seno' : 'taiko_song', 270, 0, t / BEAT - 1);
  if (ph === EJUDGE) {
    if (t === CALC) settle(s);
    const b = (t - STAMP0) / STAMP;
    if (b >= 0 && b < s.order.length && b === Math.floor(b)) {
      for (const i of s.who) s.score[i] += s.bars[i][b];
      fx('taiko_bar', b, 0, b, s.who.reduce((n, i) => n | (s.bars[i][b] << i), 0));
    }
  }
  if (ph === TAIL && t === YOO) fx('taiko_yoo');
  if (ph === TAIL && t === PON) fx('taiko_pon');
}
/** お手本の c マス目の音を鳴らす席。音が出るたびに、となりのスマホへ回る */
export function demoWho(s: S, c: number): number {
  let n = 0;
  for (let j = 0; j < c; j++) if (s.pat[j]) n++;
  return s.who[(s.who.indexOf(owner(s)) + n) % s.who.length];
}

export function step(s: S, pads: Pads, fx: Fx): void {
  s.k++;
  s.t++;
  if (s.t >= lenOf(s) && s.ph < TAIL) next(s);
  cue(s, fx);
  const o = owner(s);
  const ct = callT(s);
  const bt = backT(s);
  for (const i of s.who) {
    const p = pads[i].pressed;
    for (let kd = 0; kd < 2; kd++) {
      if (!(p & (kd ? BTN.B : BTN.A))) continue;
      s.at[i] = s.k;
      s.kind[i] = kd;
      let mode = 0; // 0=ひとりで軽くたたく 1=出題 2=返し
      if (i === o && ct >= -CELL) {
        const c = clamp(Math.floor((ct + 7) / CELL), 0, 7);
        if (!s.pat[c]) (s.pat[c] = kd + 1), (mode = 1);
      } else if (bt >= -NEAR && bt < lenOf(s, inEns(s) ? ENS : ECHO) + 1) {
        mode = 2;
        if (s.hits[i].length < 48) s.hits[i].push(bt * 2 + kd);
      }
      fx('taiko_hit', bt, mode, i, kd);
    }
  }
}
export function result(s: S): Outcome | null {
  if (s.ph !== TAIL || s.t < LEN[TAIL] - 1) return null;
  return { rank: rankBy(s.who, s.score), score: [0, 1, 2, 3].map((i) => (s.who.includes(i) ? s.score[i] : 0)) };
}

// ───────── 機械の相手 ─────────
/** 打つ予定(時刻と種類)から、いま押すボタンを決める。1打は3フレーム押す */
function play(plan: readonly number[], t: number): number {
  let w = 0;
  for (const p of plan) if (t >= p >> 1 && t < (p >> 1) + 3) w |= p & 1 ? BTN.B : BTN.A;
  return w;
}
/** 親: 表の拍を3〜5つと、裏の音を1つまで。上手なほど、少しだけ難しくする */
function compose(r: () => number, lv: number): number[] {
  const beat = [0, 2, 4, 6];
  if (r() < 0.6) beat.splice(1 + Math.floor(r() * 3), 1);
  const cells = [...beat];
  if (r() < 0.72 || cells.length < 4) cells.push([3, 5, 1, 7][Math.floor(r() * 4)]);
  if (lv > 0 && cells.length < 5 && r() < 0.5) cells.push([5, 3][Math.floor(r() * 2)]);
  let ka = 0;
  return [...new Set(cells)].sort((a, b) => a - b).map((c, j) => {
    const kd = j && r() < 0.4 && ka < 3 ? (ka++, 1) : 0;
    return (c * CELL + Math.round((r() - 0.5) * 7)) * 2 + kd;
  });
}
/** 返し: 覚えたお手本(tg)どおりに打とうとして、ずれたり、忘れたり、取りちがえたりする */
function recall(tg: readonly number[], r: () => number, lv: number, easy: number): number[] {
  const wide = byLv(lv, [12.5, 9.4, 6.4]);
  const slip = byLv(lv, [0.17, 0.11, 0.06]) * easy;
  const swap = byLv(lv, [0.12, 0.08, 0.04]) * easy;
  const lean = (r() - 0.45) * byLv(lv, [8, 6, 4]);
  const out: number[] = [];
  for (const g of tg) {
    const off = ((g >> 1) / CELL) & 1; // 裏の音は、むずかしい
    if (r() < slip * (off ? 2.4 : 1)) continue;
    const e = (r() + r() - 1) * wide * (off ? 1.45 : 1);
    out.push(Math.round((g >> 1) + lean + e) * 2 + (r() < swap ? 1 - (g & 1) : g & 1));
  }
  if (r() < slip) out.push((Math.floor(r() * 8) * CELL + 4) * 2); // つられて、よけいに打つ
  return out;
}
export function bot(s: S, i: number, m: any, r: () => number, lv: number): number {
  const ct = callT(s);
  const bt = backT(s);
  if (i === owner(s) && s.ph <= CALL) {
    if (m.c !== s.rd) (m.c = s.rd), (m.plan = compose(r, lv));
    return play(m.plan, ct);
  }
  // 場面が変わったことに気づくのは、少し後
  const ph = ago<number>(m, 'ph', s.ph, byLv(lv, [22, 16, 12]));
  const key = s.rd * 2 + (inEns(s) ? 1 : 0);
  if ((s.ph === READY || s.ph === ECHO || s.ph === ELEAD || s.ph === ENS) && ph === s.ph && m.e !== key) {
    m.e = key;
    m.plan = recall(targets(s), r, lv, inEns(s) ? 0.8 : 1);
  }
  return bt > -60 && m.e === key ? play(m.plan, bt) : 0;
}

export function awards(s: S, o: Outcome): Award[] {
  const out: Award[] = [];
  const put = (i: number, name: string, why: string): void => void (out.some((a) => a.who === i) || out.push({ who: i, name, why }));
  for (const i of s.who) {
    const full = s.bars[i].length > 0 && s.bars[i].every((b) => b);
    const early = s.lean[i] / s.order.length;
    if (s.self[i]) put(i, '自業自得', '自分で出したリズムを、自分で落とした');
    else if (s.aim[i] && o.rank[i] === 0) put(i, '策士', 'ちょうどいい難しさを、みごとに見抜いた');
    else if (s.over[i] >= 4) put(i, 'ひとり祭り', `よけいな音を${s.over[i]}回たたいた`);
    else if (s.miss[i] === 0) put(i, '太鼓の虫', 'どのリズムも、ぜんぶ返した');
    else if (full) put(i, '合奏名人', '合奏だけは、ひとつも落とさない');
    else if (early <= -3.5) put(i, 'せっかち', 'いつも、ひと足早い');
    else if (early >= 3.5) put(i, 'のんびり屋', 'いつも、ひと呼吸遅い');
    else if (s.miss[i] >= s.order.length) put(i, 'わが道', 'お手本は聞いたが、従わなかった');
  }
  return out;
}
