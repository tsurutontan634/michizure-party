// 化け合戦の盤面(計算だけ)。同じお面の踊り手の群れに人がまぎれ、団子を取り、あやしい頭を踏む。
// 人も人形も同じ go() で動く(速さ・加速・跳び方が同じ。動きのなめらかさで、ばれないように)。
import { clamp } from '../../core/dmath.ts';
import { NO_PAD, word } from '../../core/pad.ts';
import { rnd } from '../../core/state.ts';
import { BTN } from '../../core/types.ts';
import type { Fx, Pad, Pads } from '../../core/types.ts';
import { ago, byLv } from '../brain.ts';
import { drive, move, newBody } from '../phys.ts';
import type { Body, Feel, Plat } from '../phys.ts';
import { rankBy } from '../reg.ts';
import type { Outcome, StallArg } from '../reg.ts';

/** 段の高さ。0=下 1=下の踏み台 2=中 3=中の踏み台 4=上。踏み台を使うと、上の段へ上がれる */
export const LY = [570, 497, 425, 352, 280] as const;
export const FLOOR = LY[0];
/** 段の左右の端 */
export const LX = [[0, 540], [8, 64], [70, 470], [76, 130], [135, 405]] as const;
export const PLATS: readonly Plat[] = [
  { x: 70, y: LY[2], w: 400 }, { x: 135, y: LY[4], w: 270 },
  { x: 8, y: LY[1], w: 56 }, { x: 476, y: LY[1], w: 56 }, { x: 76, y: LY[3], w: 54 }, { x: 410, y: LY[3], w: 54 },
];
/** 跳ぶ高さ: ちょんと押すと約54(団子に届く。頭は踏まない)、長く押すと約100 */
const FEEL: Feel = { run: 1.9, acc: 0.22, air: 0.17, jump: 8.5, up: 0.36, dn: 0.5, max: 6.4 };
/** 押してから跳ぶまでの、しゃがむ間。人の動きが遅れて届いても、しゃがんでいる間に直るので、画面で飛びはねない */
export const WIND = 6;
const MINAIR = 5;
/** 背の高さ(頭の上まで) */
export const TALL = 58;
export const LIMIT = 60 * 45;
export const GOLD = LIMIT - 60 * 10;
/** 4フレーム重なったら成立 → 踏んだまま HOLD フレームためて、当たりか外れかを見せる */
const NEED = 4;
export const HOLD = 12;
export const OUT = 76;
export const BUTT = 48;
export const BARE = BUTT + 180;
export const DOLL = 100;
export const END = 170;
/** 時間切れのとき、見せ場(ポン・人形)をこれだけは見せる */
const SHOWN = 44;
/** 団子がひもで下りてくるまで */
export const FALL = 36;
/** 金の団子は、下・中・上のどれかから順に届く。走り回らせるため */
export const GFALL = [165, 270, 375] as const;

export interface Dancer extends Body {
  rng: number;
  /** 中の人の席。-1=人形 */
  own: number;
  /** 前のフレームの入力 */
  pw: number;
  /** しゃがんでいる残り、宙にいるフレーム、宙でいちばん高かった所、最後に立った段(0〜4) */
  wind: number;
  air: number;
  top: number;
  /** 自分で跳んだ(1)か、端から落ちただけ(0)か */
  hop: number;
  lv: number;
  /** 踏む判定: 重なっている相手と、続いたフレーム */
  ct: number;
  cn: number;
  /** 踏んだ・踏まれたため。hr 1=踏んだ側 2=踏まれた側 */
  ht: number;
  hp: number;
  hr: number;
  /** 素顔が見えている残り / 人形とばれて、へのへのもへじが見えている残り */
  bare: number;
  doll: number;
  /** 人形の考え: 何をしているか、残り、行き先 */
  mode: number;
  t: number;
  tx: number;
  tl: number;
  j: number;
}
export interface Dango {
  x: number;
  lv: number;
  /** 出てきたフレーム。これより前は、まだ無い */
  k: number;
  gold: number;
  /** ひもで下りてくるのにかかる時間。下りきるまでは取れない */
  f: number;
  /** 取られた */
  got: number;
  /** 席ごとの、口が届いているフレーム */
  c: number[];
}
export interface S {
  rng: number;
  k: number;
  who: number[];
  dn: Dancer[];
  /** 席 → 踊り手の番号 */
  at: number[];
  score: number[];
  /** ほかの人に見せる点。すぐ見せると、だれが取ったか分かるので、5秒ごとにまとめて直す */
  pub: number[];
  /** 踏まれてからの残り(0=ふつう)と、うばわれた数 */
  out: number[];
  lost: number[];
  /** 今の踊り手になったフレーム */
  since: number[];
  dg: Dango[];
  /** いちばん新しい「ぱくっ」。全員に見えている */
  bite: { x: number; y: number; k: number; own: number };
  hit: number[];
  miss: number[];
  down: number[];
  gold: number[];
  end: number;
}
export const isMask = (d: Dancer): boolean => d.bare <= 0 && d.doll <= 0;
export const dangoY = (g: Dango): number => LY[g.lv] - 99;

function newDancer(x: number, lv: number, seed: number): Dancer {
  return {
    ...newBody(x, LY[lv], 36, TALL), on: lv ? 2 : 1, face: seed & 1 ? 1 : -1, rng: seed >>> 0, own: -1, pw: 0, wind: 0, air: 0, top: LY[lv], hop: 0, lv,
    ct: -1, cn: 0, ht: 0, hp: -1, hr: 0, bare: 0, doll: 0, mode: 0, t: 10 + (seed % 90), tx: x, tl: lv, j: 0,
  };
}
/** 団子の新しい場所。同じ段の団子から離す */
function place(s: S, g: Dango, k: number): void {
  for (let n = 0; n < 24; n++) {
    const r = rnd(s);
    g.lv = r < 0.38 ? 0 : r < 0.76 ? 2 : 4;
    const [a, b] = g.lv === 0 ? [90, 450] : g.lv === 2 ? [165, 375] : [165, 375];
    g.x = Math.round(a + rnd(s) * (b - a));
    if (s.dg.every((o) => o === g || o.lv !== g.lv || o.got || Math.abs(o.x - g.x) > 90)) break;
  }
  g.k = k;
  g.got = 0;
  g.c[0] = g.c[1] = g.c[2] = g.c[3] = 0;
}
export function init(a: StallArg): S {
  const n = [12, 12, 12, 14, 16][a.who.length];
  const s: S = {
    rng: a.seed >>> 0, k: 0, who: a.who, dn: [], at: [-1, -1, -1, -1], score: [0, 0, 0, 0], pub: [0, 0, 0, 0], out: [0, 0, 0, 0], lost: [0, 0, 0, 0],
    since: [0, 0, 0, 0], dg: [], bite: { x: 0, y: 0, k: -999, own: -1 }, hit: [0, 0, 0, 0], miss: [0, 0, 0, 0], down: [0, 0, 0, 0], gold: [0, 0, 0, 0], end: 0,
  };
  // 3つの段へ、間をあけて並べる
  const cnt = [Math.round(n * 0.38), 0, Math.round(n * 0.37), 0, 0];
  cnt[4] = n - cnt[0] - cnt[2];
  for (const lv of [0, 2, 4]) {
    const [l, r] = [LX[lv][0] + 34, LX[lv][1] - 34];
    for (let i = 0; i < cnt[lv]; i++) s.dn.push(newDancer(Math.round(l + ((r - l) * (i + 0.25 + rnd(s) * 0.5)) / cnt[lv]), lv, Math.floor(rnd(s) * 4e9)));
  }
  for (const i of a.who) {
    let d = 0;
    do d = Math.floor(rnd(s) * n);
    while (s.dn[d].own >= 0);
    s.dn[d].own = i;
    s.at[i] = d;
  }
  for (let i = 0; i < (a.who.length < 3 ? 4 : 5); i++) {
    const g: Dango = { x: 0, lv: 0, k: 0, gold: 0, f: FALL, got: 1, c: [0, 0, 0, 0] };
    s.dg.push(g);
    place(s, g, -99);
  }
  return s;
}

// ---- 動き(人も人形も同じ) ----
const pad: Pad = { ...NO_PAD };
const A = BTN.A;
/** 入力の整数 w で1フレーム動かす。戻り値: 跳んだか */
function go(d: Dancer, w: number): boolean {
  const dir = ((w & BTN.RIGHT ? 1 : 0) - (w & BTN.LEFT ? 1 : 0)) as -1 | 0 | 1;
  const press = (w & A) !== 0 && !(d.pw & A);
  d.pw = w;
  pad.x = dir;
  pad.pressed = 0;
  // しゃがむ → 跳ぶ。短く押しても、いつも同じだけは跳ぶ
  if (d.wind > 0) {
    if (--d.wind === 0) pad.pressed = A;
  } else if (press && d.on && d.stun === 0) d.wind = WIND;
  if (d.stun > 0) d.wind = 0;
  d.air = d.on ? 0 : d.air + 1;
  pad.held = d.air < MINAIR || w & A ? A : 0;
  const hop = drive(d, pad, FEEL);
  if (hop) d.air = d.hop = 1;
  move(d, FLOOR, PLATS);
  if (d.on) {
    d.top = d.y;
    d.hop = 0;
    d.lv = d.y >= FLOOR ? 0 : LY.indexOf(d.y as 570);
  } else if (d.y < d.top) d.top = d.y;
  return hop;
}
/**
 * (tx, 段 tl) へ向かう入力。上がるときは踏み台を使い、下りるときは端から落ちる。人形も機械の人も、これで動く。
 * q.j は押し続ける残り(1以上なら A を押したまま)
 */
export function steer(d: Body & { lv: number }, q: { j: number }, tx: number, tl: number, near = 9): number {
  const lr = (x: number, dz: number): number => (d.x < x - dz ? word('R') : d.x > x + dz ? word('L') : 0);
  if (!d.on) {
    if (q.j > 0) q.j--;
    const a = q.j > 0 ? A : 0;
    if (d.lv < tl) return a | (d.lv & 1 ? word(d.x < 270 ? 'R' : 'L') : lr(sideX(d.x, d.lv), 5)); // 上がる途中
    return a | lr(d.lv > tl ? d.x : tx, near);
  }
  if (q.j > 0) {
    q.j--;
    return A | (d.lv & 1 && d.lv < tl ? word(d.x < 270 ? 'R' : 'L') : 0);
  }
  if (d.lv === tl) return lr(tx, near);
  if (d.lv & 1) {
    if (d.lv < tl) q.j = 18;
    return word(d.x < 270 ? 'R' : 'L') | (d.lv < tl ? A : 0);
  }
  if (d.lv > tl) return word(d.x < 270 ? 'L' : 'R');
  const cx = sideX(d.x, d.lv);
  if (Math.abs(d.x - cx) < 12 && Math.abs(d.vx) < 2) return (q.j = 22), A;
  return lr(cx, 4);
}
/** 上へ行く踏み台の真ん中 */
const sideX = (x: number, lv: number): number => (lv < 2 ? (x < 270 ? 36 : 504) : x < 270 ? 103 : 437);

/** その段の x のまわりが、どれだけ空いているか */
function room(s: S, me: number, lv: number, x: number): number {
  let q = 70;
  for (let o = 0; o < s.dn.length; o++) if (o !== me && s.dn[o].lv === lv) q = Math.min(q, Math.abs(s.dn[o].x - x));
  return q;
}
/** 人形の頭の中。歩く・立って踊る・時々跳ぶ・段を変える・団子のそばで跳んで取りそこねる */
function doll(s: S, i: number): number {
  const d = s.dn[i];
  if (d.t-- <= 0 && d.on && d.j === 0) {
    const r = rnd(d);
    const main = d.lv & 1 ? d.lv + (rnd(d) < 0.5 ? 1 : -1) : d.lv;
    d.tl = main;
    d.mode = 0;
    const [l, h] = LX[main];
    let near: Dango | null = null;
    for (const g of s.dg) if (!g.got && g.lv === d.lv && s.k > g.k && Math.abs(g.x - d.x) < 170 && Math.abs(g.x - d.x) > 34) near = g;
    if (d.lv & 1 || r < 0.4) {
      // 2つ考えて、すいている方へ
      const x1 = clamp(d.x + (rnd(d) < 0.5 ? -1 : 1) * (50 + rnd(d) * 170), l + 24, h - 24);
      const x2 = l + 24 + rnd(d) * (h - l - 48);
      d.tx = room(s, i, main, x1) >= room(s, i, main, x2) ? x1 : x2;
      d.t = 60 + Math.floor(rnd(d) * 90);
    } else if (r < (d.lv === 2 ? 0.58 : 0.49)) {
      d.tl = d.lv === 2 ? (rnd(d) < 0.5 ? 0 : 4) : 2;
      d.tx = LX[d.tl][0] + 40 + rnd(d) * (LX[d.tl][1] - LX[d.tl][0] - 80);
      d.t = 420;
    } else if (r < 0.7 && near) {
      // 団子の近くへ行って跳ぶが、少しずれていて届かない
      d.tx = near.x + (d.x < near.x ? -1 : 1) * (38 + rnd(d) * 14);
      d.t = 130;
      d.mode = 1;
    } else {
      // 立って踊る。だれかと重なっていたら、少しずれる
      d.tx = d.x;
      if (room(s, i, main, d.x) < 34) {
        const x1 = clamp(d.x - 40 - rnd(d) * 40, l + 20, h - 20);
        const x2 = clamp(d.x + 40 + rnd(d) * 40, l + 20, h - 20);
        d.tx = room(s, i, main, x1) >= room(s, i, main, x2) ? x1 : x2;
      }
      d.t = 45 + Math.floor(rnd(d) * 110);
      if (r > 0.93) d.mode = 2;
    }
  }
  if (d.mode && d.on && d.j === 0 && d.lv === d.tl && Math.abs(d.x - d.tx) < 9) {
    // その場でぴょん。取れてしまう所では跳ばない(人形は団子を取れない)
    let ok = true;
    for (const g of s.dg) if (!g.got && g.lv === d.lv && Math.abs(g.x - d.x) < 32) ok = false;
    d.mode = 0;
    d.t = 30 + Math.floor(rnd(d) * 70);
    d.tx = d.x;
    if (ok) return (d.j = 3), A;
  }
  if (d.lv === d.tl && d.tl !== 0 && d.mode === 0 && d.t > 160 && d.on) d.t = 30; // 段に着いた
  return steer(d, d, d.tx, d.tl);
}

// ---- 1フレーム ----
export function step(s: S, pads: Pads, fx: Fx): void {
  s.k++;
  if (s.end > 0) {
    s.end++;
    if (s.end === 15) fx('bake_all', 270, 300);
    return;
  }
  if (s.k >= LIMIT) {
    // 時間切れの瞬間に踏んでいた分は、最後まで決める。見せ場(ポン・人形)も、出し切ってから終わる
    let busy = false;
    s.dn.forEach((d, i) => {
      if (d.doll > 0 && --d.doll > DOLL - SHOWN) busy = true;
      if (d.ht <= 0) return;
      busy = true;
      if (--d.ht === 0 && d.hr === 1) land(s, i, fx);
    });
    for (const i of s.who) if (s.out[i] > 0 && --s.out[i] > OUT - SHOWN) busy = true;
    if (busy) return;
    s.end = 1;
    fx('bake_end', 270, 300);
    return;
  }
  if (s.k === GOLD) {
    const turn = Math.floor(rnd(s) * 6); // 届く順番は6通り
    for (const lv of [0, 2, 4]) {
      const q = (turn + (turn < 3 ? lv / 2 : 5 - lv / 2)) % 3;
      const g: Dango = { x: 0, lv, k: 0, gold: 1, f: GFALL[q], got: 1, c: [0, 0, 0, 0] };
      for (let n = 0; n < 9; n++) {
        g.x = Math.round(lv ? 170 + rnd(s) * 200 : 110 + rnd(s) * 320);
        if (s.dg.every((o) => !o.gold || Math.abs(o.x - g.x) > 55) && s.dg.every((o) => o.lv !== lv || o.got || Math.abs(o.x - g.x) > 70)) break;
      }
      g.k = s.k;
      g.got = 0;
      s.dg.push(g);
    }
    fx('bake_gold', 270, 100);
  }
  if (s.k % 300 === 0) for (const i of s.who) if (s.out[i] === 0) s.pub[i] = s.score[i];
  const dn = s.dn;
  for (let i = 0; i < dn.length; i++) {
    const d = dn[i];
    if (d.bare > 0 && --d.bare === 0) fx('bake_back', d.x, d.y - 48, d.own);
    if (d.doll > 0) d.doll--;
    if (d.ht > 0) continue;
    const w = d.own < 0 ? (d.stun > 0 ? 0 : doll(s, i)) : pads[d.own].held & (BTN.LEFT | BTN.RIGHT | A);
    if (go(d, w) && d.own >= 0) fx('bake_hop', d.x, d.y, d.own);
  }
  for (const i of s.who) stompCheck(s, i, fx);
  for (let i = 0; i < dn.length; i++) if (dn[i].ht > 0 && --dn[i].ht === 0 && dn[i].hr === 1) land(s, i, fx);
  eat(s, fx);
  for (const i of s.who) if (s.out[i] > 0 && --s.out[i] === 0) swap(s, i, fx);
}
/** 人の足が、だれかの頭に上から重なっているか。4フレーム続いたら「踏んだ」 */
function stompCheck(s: S, seat: number, fx: Fx): void {
  const ai = s.at[seat];
  const a = s.dn[ai];
  if (a.ht > 0 || a.on || a.vy < 0.4 || a.stun > 0) {
    a.cn = 0;
    return;
  }
  let best = -1;
  let bd = 21;
  for (let i = 0; i < s.dn.length; i++) {
    const b = s.dn[i];
    if (i === ai || b.ht > 0 || (b.stun > 0 && b.own >= 0)) continue;
    if (!a.hop && b.own < 0) continue; // 端から落ちただけなら、人形には当たらない(うっかりの罰は無し)
    const head = b.y - TALL;
    // 頭の高さより上から落ちてきたときだけ。ちょんと跳んだだけでは踏まない
    if (a.y < head - 5 || a.y > head + 27 || a.top > head - 6) continue;
    const dx = Math.abs(a.x - b.x) - (b.own >= 0 ? 7 : 0); // 重なって立っていたら、人の方を踏みやすく
    if (dx < bd) (bd = dx), (best = i);
  }
  if (best < 0) {
    a.cn = 0;
    return;
  }
  // 重なった相手が入れかわっても、続けて数える
  a.ct = best;
  if (++a.cn < NEED) return;
  const b = s.dn[best];
  a.cn = 0;
  a.hp = best;
  b.hp = ai;
  a.hr = 1;
  b.hr = 2;
  a.ht = b.ht = HOLD;
  a.vx = b.vx = a.vy = b.vy = 0;
  a.wind = b.wind = 0;
  a.y = b.y - TALL + 10;
  fx('bake_press', a.x, a.y, seat);
}
/** ための終わり。当たりか、人形か */
function land(s: S, ai: number, fx: Fx): void {
  const a = s.dn[ai];
  const b = s.dn[a.hp];
  const seat = a.own;
  b.ht = 0;
  a.hr = b.hr = 0;
  a.on = 0;
  a.top = a.y + 200; // はね返りで、もう一度踏まない
  a.hp = b.hp = -1;
  if (b.own >= 0) {
    const v = b.own;
    const n = Math.min(2, s.score[v]);
    s.score[v] -= n;
    s.score[seat] += n + 1; // うばった分に、見破ったごほうびの1本
    s.pub[v] = s.score[v];
    s.lost[v] = n;
    s.hit[seat]++;
    s.down[v]++;
    s.out[v] = OUT;
    b.stun = OUT + 2;
    b.bare = OUT + 2;
    a.vy = -5.4;
    fx('bake_pon', b.x, b.y, v, seat + (n + 1) * 10 + n * 100);
  } else {
    s.miss[seat]++;
    // 当てずっぽうに踏み続けるのが得にならないよう、1本落とす
    const n = Math.min(1, s.score[seat]);
    s.score[seat] -= n;
    a.stun = BUTT;
    a.bare = BARE;
    a.vy = -3.6;
    a.vx = (a.x < b.x ? -1 : 1) * 1.6;
    b.stun = 34;
    b.doll = DOLL;
    fx('bake_miss', b.x, b.y, seat, n);
  }
}
function eat(s: S, fx: Fx): void {
  for (const g of s.dg) {
    if (g.got || s.k < g.k + g.f) continue;
    const y = dangoY(g);
    let ripe = false;
    for (const i of s.who) {
      const d = s.dn[s.at[i]];
      const m = d.y - TALL + 8;
      if (d.ht === 0 && d.stun === 0 && !d.on && Math.abs(d.x - g.x) < 25 && m < y + 27 && m > y - 40) {
        if (++g.c[i] >= 3) ripe = true;
      } else g.c[i] = 0;
    }
    if (!ripe) continue;
    // ほぼ同時に届いた人は、2人とももらえる(早い者勝ちを、通信の遅れで決めない)
    const p = g.gold ? 3 : 1;
    for (const i of s.who)
      if (g.c[i] > 0) {
        s.score[i] += p;
        if (g.gold) s.gold[i]++;
        s.bite.own = i;
        fx('bake_eat', g.x, y, i, g.gold);
      }
    s.bite.x = g.x;
    s.bite.y = LY[g.lv];
    s.bite.k = s.k;
    g.got = s.k;
  }
  for (const g of s.dg) if (g.got && !g.gold && s.k - g.got > 70) place(s, g, s.k + Math.floor(rnd(s) * 60));
}
/** 踏まれた人は、煙に包まれて、離れた所の人形と入れかわる */
function swap(s: S, seat: number, fx: Fx): void {
  const old = s.dn[s.at[seat]];
  let pick = -1;
  for (let n = 0; n < 40 && pick < 0; n++) {
    const i = Math.floor(rnd(s) * s.dn.length);
    const d = s.dn[i];
    if (d.own < 0 && d.on && !(d.lv & 1) && d.ht === 0 && (n > 25 || (isMask(d) && Math.abs(d.x - old.x) + Math.abs(d.y - old.y) > 170))) pick = i;
  }
  if (pick < 0) pick = s.dn.findIndex((d) => d.own < 0);
  fx('bake_smoke', old.x, old.y - 26, seat);
  old.own = -1;
  old.bare = old.stun = old.j = 0;
  old.t = 40;
  old.tl = old.lv;
  old.tx = old.x;
  old.mode = 0;
  const d = s.dn[pick];
  d.own = seat;
  d.j = d.stun = d.doll = 0;
  s.at[seat] = pick;
  s.since[seat] = s.k;
  fx('bake_new', d.x, d.y, seat);
}
export function result(s: S): Outcome | null {
  if (s.end < END) return null;
  return { rank: rankBy(s.who, s.score), score: [0, 1, 2, 3].map((i) => (s.who.includes(i) ? s.score[i] : 0)) };
}

// ---- 機械の人 ----
/**
 * m.g 今していること: 0=人形のふり 1=団子 2=踏みに行く。
 * 見るのは、みんなの画面に出ている物だけ(踊り手の場所、団子、「ぱくっ」の出た所、外れたお面)。だれが人間かは見ない
 */
export function bot(s: S, i: number, m: any, r: () => number, lv: number): number {
  const at = s.at[i];
  const d = s.dn[at];
  if (m.at !== at) {
    // 新しい自分。どれか見つけるまで、少しかかる
    m.at = at;
    m.g = 0;
    m.wait = Math.floor(byLv(lv, [70, 45, 30]) * (0.6 + r()));
    m.sus = -1;
    m.susT = 0;
    m.bk ??= s.bite.k;
    m.j = 0;
    m.wx = d.x;
    m.wt = m.look = 0;
  }
  if (s.end > 0 || s.out[i] > 0 || d.ht > 0 || d.stun > 0) {
    m.g = m.j = 0;
    return 0;
  }
  const slow = byLv(lv, [26, 18, 12]);
  const few = 4 - s.who.length; // 人が少ないほど、よく踏みに行く
  // 「ぱくっ」の出た所の近くに、だれがいたか
  if (s.bite.k !== m.bk && s.k - s.bite.k >= slow) {
    m.bk = s.bite.k;
    if (s.bite.own !== i) {
      const b = suspect(s, at, r, byLv(lv, [75, 42, 22]));
      if (b >= 0 && (m.sus < 0 || r() < 0.4)) {
        m.sus = b;
        m.susT = s.k + byLv(lv, [200, 330, 460]) + few * 90;
      }
    }
  }
  // お面が外れた人は、だれが見ても人間
  if (s.k % 20 === i * 5) for (let n = 0; n < s.dn.length; n++) if (n !== at && s.dn[n].bare > 40 && s.dn[n].bare < BARE - slow && s.dn[n].stun < 20 && Math.abs(s.dn[n].x - d.x) < 260 && r() < 0.7) (m.sus = n), (m.susT = s.k + 150);
  if (m.sus >= 0 && s.k > m.susT) m.sus = -1;
  if (m.g === 2 && (m.sus < 0 || s.k > m.until)) {
    m.g = 0;
    m.sus = -1;
    m.wait = 30 + Math.floor(r() * 50);
  }
  if (m.g === 1) {
    const g = s.dg[m.id];
    if (!g || g.got || s.k > m.until) {
      m.g = 0;
      m.wait = Math.floor(byLv(lv, [230, 105, 40]) * (0.4 + r()));
      if (g?.gold || s.k > GOLD) m.wait = Math.floor(m.wait * 0.4);
    }
  }
  if (m.g === 0) {
    if (m.wait-- <= 0 && d.on) {
      if (m.sus >= 0 && Math.abs(s.dn[m.sus].lv - d.lv) <= 2 && Math.abs(s.dn[m.sus].x - d.x) < byLv(lv, [400, 300, 230]) + few * 90 && r() < byLv(lv, [0.5, 0.62, 0.75]) + few * 0.15) {
        m.g = 2;
        m.until = s.k + byLv(lv, [420, 340, 260]);
        m.off = (r() - 0.5) * byLv(lv, [64, 34, 16]);
      } else if (!choose(s, d, m, r, lv)) m.wait = 40;
    }
    if (m.g === 0) {
      // 人形のふり。歩いたり、止まったり
      if (m.wt-- <= 0) {
        const l = LX[d.lv];
        m.wx = r() < 0.5 ? d.x : clamp(d.x + (r() - 0.5) * 260, l[0] + 24, l[1] - 24);
        m.wt = 40 + Math.floor(r() * 80);
      }
      return steer(d, m, m.wx, d.lv);
    }
  }
  if (m.g === 1) {
    const g = s.dg[m.id];
    const tx = g.x + m.off;
    if (d.on && m.j === 0 && d.lv === g.lv && Math.abs(d.x - tx) < 11 && s.k > g.k + g.f - 14) {
      if (m.look-- > 0) return 0;
      m.look = 14 + Math.floor(r() * 24);
      m.j = 3 + Math.floor(r() * 5);
      m.off = (r() - 0.5) * byLv(lv, [56, 32, 14]);
      return A;
    }
    return steer(d, m, tx, g.lv);
  }
  // 踏みに行く。相手の動きは、少し前に見た物
  const t = s.dn[m.sus];
  const x = ago<number>(m, 'x', t.x, slow);
  const tl = t.lv & 1 ? d.lv : t.lv;
  if (!d.on && d.lv === tl) {
    // 宙で寄せる。長く押して高く跳ぶ
    if (m.j > 0) m.j--;
    const a = m.j > 0 ? A : 0;
    const gx = x + m.off + t.vx * 6;
    return a | (d.x < gx - 7 ? word('R') : d.x > gx + 7 ? word('L') : 0);
  }
  if (d.on && m.j === 0 && d.lv === tl && t.lv === tl && Math.abs(x + t.vx * 26 - d.x) < 46) {
    if (m.look-- > 0) return 0;
    // となりに別の奴が重なっているうちは、待つ
    if (lv > 0 && crowded(s, at, m.sus, lv > 1 ? 26 : 18)) return 0;
    m.look = Math.floor(r() * 22);
    m.j = 30;
    m.off = (r() - 0.5) * byLv(lv, [64, 34, 16]);
    return A;
  }
  return steer(d, m, x, tl, 30);
}
function crowded(s: S, me: number, t: number, w: number): boolean {
  const q = s.dn[t];
  for (let n = 0; n < s.dn.length; n++) if (n !== me && n !== t && s.dn[n].lv === q.lv && Math.abs(s.dn[n].x - q.x) < w) return true;
  return false;
}
/** あやしい踊り手を1人選ぶ。近い順だが、時々となりの奴とまちがえる */
function suspect(s: S, me: number, r: () => number, blur: number): number {
  let best = -1;
  let bd = 95;
  for (let n = 0; n < s.dn.length; n++) {
    if (n === me) continue;
    const t = s.dn[n];
    const q = Math.abs(t.x - s.bite.x) + Math.abs(t.y - s.bite.y) * 0.5 + r() * blur;
    if (q < bd) (bd = q), (best = n);
  }
  return best;
}
/** 次の団子を選ぶ。近い物ほど選びやすい。金の団子には目がくらむ */
function choose(s: S, d: Dancer, m: any, r: () => number, lv: number): boolean {
  let bd = 1e9;
  for (let n = 0; n < s.dg.length; n++) {
    const g = s.dg[n];
    if (g.got || s.k < g.k + 12) continue;
    const q = Math.abs(g.x - d.x) + Math.abs(LY[g.lv] - d.y) * 2 + r() * byLv(lv, [420, 160, 50]) - (g.gold ? Math.max(0, 420 - Math.max(0, g.k + g.f - s.k)) : 0); // もうすぐ届く金ほど、気になる
    if (q < bd) (bd = q), (m.id = n);
  }
  if (bd > 1e8) return false;
  m.g = 1;
  m.until = s.k + 540;
  m.look = Math.floor(r() * byLv(lv, [50, 34, 16]));
  m.off = (r() - 0.5) * byLv(lv, [56, 32, 14]);
  return true;
}
