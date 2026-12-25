// 金魚すくいの盤面。ここは決定論(絵と音は art.ts、機械の相手は bot.ts)
import { clamp, datan2, dcos, dsin, len } from '../../core/dmath.ts';
import { rnd, rndRange } from '../../core/state.ts';
import type { Fx, Pads } from '../../core/types.ts';
import type { StallArg } from '../reg.ts';

/** 遊ぶ長さ */
export const LIMIT = 60 * 45;
/** 水の広さ。下に 80 ほど余白があるので、指が下にあっても池の下の端まで届く */
export const POOL = { l: 18, r: 522, t: 62, b: 514, c: 72 };
/** ポイの半径と、指からの高さ */
export const RP = 40;
export const UP = 60;
/** 赤・黒・出目金の 点、紙の減り、巡航の速さ、逃げる速さ、体の長さ */
export const PTS = [1, 2, 4];
export const COST = [8, 12, 26];
const CRUISE = [1.15, 1.35, 0.8];
const FLEE = [3.6, 4.4, 2.6];
export const SIZE = [50, 56, 74];
/** ポイが水に入りきるまで、同時とみなす幅、新しいポイが来るまで */
export const DIP = 11;
/** ポイを入れたしぶきに、魚が驚く広さ */
export const SPLASH = 58;
export const TWIN = 10;
export const NEW = 150;
/** 大ごい: 現れる時刻、合わせる幅、決まるまで、重ねる輪の半径、点、乗って回る長さ、びんたの長さ */
export const KOI_AT = LIMIT - 60 * 14;
export const KOI_WIN = 40;
export const KOI_SET = 50;
export const KOI_R = 80;
export const KOI_PT = 5;
export const RIDE = 168;
export const SLAP = 96;
/** 「せーの!」の周期と、「の!」の時刻 */
export const SE = 104;
export const SENO = 62;

export interface Fish {
  x: number;
  y: number;
  vx: number;
  vy: number;
  /** 0=赤 1=黒 2=出目金 */
  t: number;
  ph: number;
  /** おどろいている残り / 疲れ */
  sc: number;
  ti: number;
  /** すくわれたフレーム(-1=泳いでいる)と、すくった人(ビット) */
  gk: number;
  by: number;
  /** 椀へ飛んでいって、次の魚が来るまで。w0=その始めの数 */
  w: number;
  w0: number;
  /** 池に入ってからのフレーム(ふわっと現れる) */
  age: number;
}
export interface Poi {
  x: number;
  y: number;
  /** 0=宙で待つ 1=水の中 2=上げた 3=破れて待つ */
  st: number;
  t: number;
  paper: number;
  spd: number;
  /** 沈みきる前に放した(沈みきったら上げる) */
  q: number;
  /** 上げてからのフレーム、そのときの匹数、鯉に使ったか */
  lt: number;
  n: number;
  koi: number;
  /** 波: 場所と、立ってからのフレーム(99=無し) */
  wx: number;
  wy: number;
  wt: number;
  /** 顔に出す気持ちの残り(正=うれしい 負=がっかり) */
  mood: number;
  /** 椀の中身: 赤 黒 出目金 鯉。best=一度にすくった最多、rip=破れた回数、slap=びんた、trick=裏切り */
  bag: number[];
  best: number;
  rip: number;
  slap: number;
  trick: number;
}
export interface Koi {
  /** 0=いない 1=泳ぐ 2=だれかが上げた(ため) 3=背中に乗せて回る 4=びんた 5=もぐる */
  st: number;
  t: number;
  /** 何匹目か */
  n: number;
  x: number;
  y: number;
  a: number;
  q: number;
  /** 輪に重ねている人、2人以上そろってからのフレーム、上げた人、だれかが上げた時に重ねていた人 */
  on: number;
  se: number;
  by: number;
  wit: number;
  gone: number;
}
export interface S {
  rng: number;
  k: number;
  who: number[];
  score: number[];
  f: Fish[];
  p: Poi[];
  koi: Koi;
  end: number;
}
export const bits = (b: number): number => (b & 1) + ((b >> 1) & 1) + ((b >> 2) & 1) + ((b >> 3) & 1);
const CX = (POOL.l + POOL.r) / 2;
const CY = (POOL.t + POOL.b) / 2;

function spawn(s: S, f: Fish, t: number, first: boolean): void {
  f.t = t;
  // ポイから遠い所へ
  let best = -1;
  for (let n = 0; n < 4; n++) {
    const x = rndRange(s, POOL.l + 50, POOL.r - 50);
    const y = rndRange(s, POOL.t + 50, POOL.b - (first ? 130 : 50));
    let d = 999;
    for (const i of s.who) d = Math.min(d, len(x - s.p[i].x, y - s.p[i].y));
    if (s.koi.st) d = Math.min(d, len(x - s.koi.x, y - s.koi.y) - 60);
    if (d > best) (best = d), (f.x = x), (f.y = y);
  }
  const a = rnd(s) * 6.28;
  f.vx = dcos(a) * CRUISE[t];
  f.vy = dsin(a) * CRUISE[t];
  f.sc = f.ti = f.by = f.w = f.w0 = 0;
  f.gk = -1;
  f.age = first ? 60 : 0;
}
export function init(a: StallArg): S {
  const n = a.who.length >= 4 ? 14 : a.who.length === 3 ? 12 : 10;
  const s: S = {
    rng: a.seed, k: 0, who: a.who, score: [0, 0, 0, 0], f: [], p: [], end: 0,
    koi: { st: 0, t: 0, n: 0, x: CX, y: CY, a: 0, q: 0, on: 0, se: 0, by: 0, wit: 0, gone: 0 },
  };
  for (let i = 0; i < 4; i++) {
    const at = a.who.indexOf(i);
    s.p.push({ x: at < 0 ? -200 : ((at + 0.5) * 540) / a.who.length, y: 440, st: 0, t: 0, paper: 100, spd: 0, q: 0, lt: 99, n: 0, koi: 0, wx: 0, wy: 0, wt: 99, mood: 0, bag: [0, 0, 0, 0], best: 0, rip: 0, slap: 0, trick: 0 });
  }
  for (let i = 0; i < n; i++) {
    const f: Fish = { x: 0, y: 0, vx: 1, vy: 0, t: 0, ph: rnd(s) * 6.28, sc: 0, ti: 0, gk: -1, by: 0, w: 0, w0: 0, age: 60 };
    spawn(s, f, i === 0 ? 2 : i % 7 === 3 || i % 5 === 1 ? 1 : 0, true);
    // 始めは、池ぜんたいに散らしておく
    f.x = POOL.l + 70 + (((i * 3 + 2) % 5) * 0.96 + rnd(s) * 0.5) * 84;
    f.y = POOL.t + 60 + ((i / n) * 0.94 + rnd(s) * 0.06) * 250;
    s.f.push(f);
  }
  return s;
}
/** 次に来る魚の種類。出目金は同時に2匹まで */
function nextKind(s: S): number {
  const r = rnd(s);
  let big = 0;
  for (const f of s.f) if (f.t === 2 && f.w === 0) big++;
  return r < 0.16 && big < 2 ? 2 : r < 0.44 ? 1 : 0;
}

function scare(f: Fish, n: number): void {
  if (f.sc < n) f.sc = n;
}
function rip(s: S, i: number, fx: Fx, big: number): void {
  const p = s.p[i];
  p.st = 3;
  p.t = 0;
  p.q = 0;
  p.paper = 0;
  p.mood = -70;
  p.rip++;
  fx('kingyo_rip', p.x, p.y, i, big);
}
const koiNear = (s: S, p: Poi): boolean => len(p.x - s.koi.x, p.y - s.koi.y) < KOI_R;

/** すくう。auto=時間切れで勝手に上がった */
function lift(s: S, i: number, fx: Fx, auto: boolean): void {
  const p = s.p[i];
  const c = s.koi;
  p.st = 2;
  p.t = 0;
  p.q = 0;
  p.lt = 0;
  p.n = 0;
  p.koi = 0;
  if (!auto && koiNear(s, p) && ((c.st === 1 && c.t > 40) || (c.st === 2 && c.t <= KOI_WIN))) {
    if (c.st === 1) {
      c.wit = c.on;
      c.st = 2;
      c.t = 0;
      c.by = 0;
    }
    c.by |= 1 << i;
    p.koi = 1;
    fx('kingyo_heave', p.x, p.y, i, bits(c.by));
    return;
  }
  // 軽い魚から順に、紙が持つだけすくう
  let torn = false;
  for (let t = 0; t < 3 && !torn; t++)
    for (const f of s.f) {
      if (f.t !== t || f.w > 0 || f.age < 8 || (f.by >> i) & 1) continue;
      const late = f.gk >= 0;
      if (late && s.k - f.gk > TWIN) continue;
      if (len(f.x - p.x, f.y - p.y) > RP + (late ? 14 : 4)) continue;
      if (p.paper < COST[t]) {
        // 重さに負けて破れ、魚は落ちて逃げる
        if (!late) scare(f, 40);
        torn = true;
        break;
      }
      p.paper -= COST[t];
      if (!late) f.gk = s.k;
      f.by |= 1 << i;
      p.n++;
    }
  if (p.n > p.best) p.best = p.n;
  fx('kingyo_lift', p.x, p.y, i, p.n);
  if (!p.n && !torn) p.paper -= 10;
  if (torn || p.paper <= 0) rip(s, i, fx, torn ? 1 : 0);
}

function stepPoi(s: S, i: number, pads: Pads, fx: Fx, live: boolean): void {
  const p = s.p[i];
  const pad = pads[i];
  p.t++;
  if (p.lt < 99) p.lt++;
  if (p.wt < 99) p.wt++;
  p.mood += p.mood > 0 ? -1 : p.mood < 0 ? 1 : 0;
  // まとめてすくったごほうび(取り合いが決まる時刻に合わせる)
  if (p.lt === TWIN && p.n > 1) {
    s.score[i] += p.n - 1;
    fx('kingyo_multi', p.x, p.y, i, p.n);
  }
  const tx = clamp(pad.tx, POOL.l + 26, POOL.r - 26);
  const ty = clamp(pad.ty - UP, POOL.t + 26, POOL.b - 20);
  if (p.st === 0) {
    p.spd = 0;
    if (live && pad.touch) {
      p.st = 1;
      p.t = 0;
      p.q = 0;
      p.x = tx;
      p.y = ty;
      // 真上からいきなり入れると、しぶきに驚いて、ぱっと散る(少し離して入れて、そっと寄せるのがこつ)
      let fled = 0;
      for (const f of s.f) {
        const d = len(f.x - p.x, f.y - p.y);
        if (f.w > 0 || f.gk >= 0 || d >= SPLASH) continue;
        if (d < RP) fled++;
        const z = 4 / (d + 1);
        f.vx += (f.x - p.x) * z;
        f.vy += (f.y - p.y) * z;
        scare(f, 34);
      }
      fx('kingyo_dip', p.x, p.y, i, fled);
    }
  } else if (p.st === 1) {
    if (pad.touch || p.q === 0) {
      // 水の重さで、指に少しだけ遅れてついてくる
      const dx = (tx - p.x) * 0.5;
      const dy = (ty - p.y) * 0.5;
      const d = len(dx, dy);
      const z = d > 17 ? 17 / d : 1;
      p.x += dx * z;
      p.y += dy * z;
      p.spd += (d * z - p.spd) * 0.3;
    } else p.spd *= 0.8;
    // 大ごいの輪で相手を待つ間は、ほとんど弱らない
    p.paper -= (s.koi.on >> i) & 1 ? 0.03 : 0.07 + Math.max(0, p.spd - 3.2) * 0.03;
    if (!pad.touch) p.q = 1;
    if (p.paper <= 0) rip(s, i, fx, 0);
    else if (!live) lift(s, i, fx, true);
    else if (p.q && p.t >= DIP) lift(s, i, fx, false);
  } else if (p.st === 2) {
    // 鯉を持ち上げている間は、決まるまで待つ
    if (!p.koi && p.t >= 14) (p.st = 0), (p.t = 0);
  } else {
    if (live && pad.tap && p.wt > 14 && pad.ty > POOL.t && pad.ty < POOL.b + 10 && p.t < NEW - 8) {
      p.wx = clamp(pad.tx, POOL.l, POOL.r);
      p.wy = clamp(pad.ty, POOL.t, POOL.b);
      p.wt = 0;
      fx('kingyo_wave', p.wx, p.wy, i);
      for (const f of s.f) {
        const d = len(f.x - p.wx, f.y - p.wy);
        if (f.w > 0 || f.gk >= 0 || d > 105) continue;
        const z = 7 / (d + 1);
        f.vx += (f.x - p.wx) * z;
        f.vy += (f.y - p.wy) * z;
        scare(f, 34);
      }
    }
    if (p.t >= NEW && !(s.koi.st === 3 && (s.koi.by >> i) & 1) && !(s.koi.st === 4 && (s.koi.by >> i) & 1)) {
      p.st = 0;
      p.t = 0;
      p.paper = 100;
      p.koi = 0;
      if (live) fx('kingyo_new', p.x, p.y, i);
    }
  }
}

function stepFish(s: S, n: number, fx: Fx): void {
  const f = s.f[n];
  if (f.w > 0) {
    if (--f.w === 0) spawn(s, f, nextKind(s), false);
    return;
  }
  if (f.gk >= 0) {
    if (s.k - f.gk < TWIN) return;
    // ここで決まる。同じころに2人がすくったら、ふたごだったことにして両方に入る
    let m = 0;
    for (const i of s.who)
      if ((f.by >> i) & 1) {
        m++;
        s.score[i] += PTS[f.t];
        s.p[i].bag[f.t]++;
        s.p[i].mood = 45;
        fx('kingyo_get', f.x, f.y, i, PTS[f.t]);
      }
    if (m > 1) fx('kingyo_twin', f.x, f.y, f.by);
    f.w = f.w0 = 55 + Math.floor(rnd(s) * 45);
    return;
  }
  f.age++;
  let ax = 0;
  let ay = 0;
  const calm = f.sc === 0;
  // 仲間とそろって泳ぐ
  for (let j = 0; j < s.f.length; j++) {
    const g = s.f[j];
    if (j === n || g.w > 0 || g.gk >= 0) continue;
    const dx = g.x - f.x;
    const dy = g.y - f.y;
    const d2 = dx * dx + dy * dy;
    if (d2 > 8100) continue;
    if (d2 < 1300) {
      const z = 0.0016 * (calm ? 1 : 0.5);
      ax -= dx * z;
      ay -= dy * z;
    } else if (calm && g.sc === 0) {
      ax += g.vx * 0.006 + dx * 0.00012;
      ay += g.vy * 0.006 + dy * 0.00012;
    }
  }
  // ふらふら曲がる
  const wa = dsin(s.k * 0.021 + f.ph) * 0.03 + dsin(s.k * 0.0137 + f.ph * 3) * 0.02;
  ax += -f.vy * wa;
  ay += f.vx * wa;
  // ポイから逃げる。速く動くポイほど遠くから気づき、じっとしたポイには気づかない
  for (const i of s.who) {
    const p = s.p[i];
    if (p.st !== 1) continue;
    const r = p.t < 5 ? 58 : 26 + clamp(p.spd - 2, 0, 7) * 8.5;
    const dx = f.x - p.x;
    const dy = f.y - p.y;
    const d = len(dx, dy);
    if (d >= r) continue;
    const z = (0.85 * (f.t === 2 ? 0.6 : 1)) / (d + 1);
    const side = f.ph > 3.14 ? 0.5 : -0.5; // まっすぐでなく、斜めへ逃げる
    ax += (dx - dy * side) * z;
    ay += (dy + dx * side) * z;
    scare(f, 24);
  }
  const c = s.koi;
  if (c.st > 0 && c.st < 5) {
    const dx = f.x - c.x;
    const dy = f.y - c.y;
    const d = len(dx, dy);
    if (d < 128) {
      const z = (c.st === 3 ? 0.8 : 0.26) / (d + 1);
      ax += dx * z;
      ay += dy * z;
      if (c.st === 3) scare(f, 20);
    }
  }
  // 端で曲がる
  const M = calm ? 52 : 34;
  const W = calm ? 0.1 : 0.32;
  if (f.x < POOL.l + M) ax += W * (1 - (f.x - POOL.l) / M);
  if (f.x > POOL.r - M) ax -= W * (1 - (POOL.r - f.x) / M);
  if (f.y < POOL.t + M) ay += W * (1 - (f.y - POOL.t) / M);
  if (f.y > POOL.b - M) ay -= W * (1 - (POOL.b - f.y) / M);
  f.vx += ax;
  f.vy += ay;
  if (f.sc > 0) f.sc--, (f.ti = Math.min(150, f.ti + 1));
  else if (f.ti > 0) f.ti--;
  // 逃げ続けると疲れて遅くなる
  const want = f.sc > 0 ? FLEE[f.t] * (f.ti > 95 ? 0.6 : 1) : CRUISE[f.t] * (f.ti > 95 ? 0.7 : 1);
  const v = len(f.vx, f.vy) + 0.0001;
  const nv = v + (want - v) * (f.sc > 0 ? 0.16 : 0.06);
  f.vx = (f.vx / v) * nv;
  f.vy = (f.vy / v) * nv;
  f.x += f.vx;
  f.y += f.vy;
  // 水そうの内側へ収める(角は丸い)
  const e = f.t === 2 ? 30 : 22;
  f.x = clamp(f.x, POOL.l + e, POOL.r - e);
  f.y = clamp(f.y, POOL.t + e, POOL.b - e);
  const kx = f.x < CX ? POOL.l + POOL.c : POOL.r - POOL.c;
  const ky = f.y < CY ? POOL.t + POOL.c : POOL.b - POOL.c;
  if ((f.x - kx) * (f.x < CX ? -1 : 1) > 0 && (f.y - ky) * (f.y < CY ? -1 : 1) > 0) {
    const d = len(f.x - kx, f.y - ky);
    const m = POOL.c - e + 4;
    if (d > m) {
      f.x = kx + ((f.x - kx) / d) * m;
      f.y = ky + ((f.y - ky) / d) * m;
    }
  }
}

function stepKoi(s: S, fx: Fx): void {
  const c = s.koi;
  if (c.st === 0) {
    if (s.k >= KOI_AT && c.n < 2 && s.k >= c.gone + 50 && s.k < LIMIT - 200) {
      c.st = 1;
      c.t = 0;
      c.n++;
      c.q = c.n === 1 ? 0.4 : 3.5;
      c.by = c.on = c.wit = c.se = 0;
      c.x = CX + dsin(c.q) * 90;
      c.y = CY + dsin(c.q * 2) * 40;
      c.a = c.n === 1 ? 0 : 3.1;
      fx('kingyo_koi', c.x, c.y, c.n);
    }
    return;
  }
  c.t++;
  if (c.st === 1) {
    const two = bits(c.on) >= 2;
    const z = two ? 0.15 : 1; // 2人がそろうと、ほとんど止まる
    c.q += 0.0105 * z;
    const nx = CX + dsin(c.q) * 96;
    const ny = CY + dsin(c.q * 2) * 42;
    const want = datan2(dcos(c.q * 2) * 84, dcos(c.q) * 96);
    let d = want - c.a;
    d -= Math.floor((d + 3.14159265) / 6.2831853) * 6.2831853;
    c.a += clamp(d, -0.03, 0.03) * z;
    c.x = nx;
    c.y = ny;
    c.on = 0;
    if (c.t > 40) for (const i of s.who) if (s.p[i].st === 1 && koiNear(s, s.p[i])) c.on |= 1 << i;
    if (bits(c.on) >= 2) {
      c.se++;
      const q = c.se % SE;
      if (q === 22) fx('kingyo_se', c.x, c.y, 0);
      if (q === SENO) fx('kingyo_se', c.x, c.y, 1);
    } else c.se = 0;
    if (c.t > 460 || s.k > LIMIT - 62) koiLeave(s, fx);
  } else if (c.st === 2) {
    if (c.t < KOI_SET) return;
    const n = bits(c.by);
    if (n >= 2) {
      for (const i of s.who)
        if ((c.by >> i) & 1) {
          s.score[i] += KOI_PT;
          s.p[i].bag[3]++;
          s.p[i].mood = RIDE;
          s.p[i].st = 3;
          s.p[i].t = NEW - RIDE;
          s.p[i].paper = 0;
        }
      c.st = 3;
      c.t = 0;
      c.q = datan2((c.y - CY) / 0.86, c.x - CX);
      c.wit = Math.floor(len(c.x - CX, (c.y - CY) / 0.86));
      fx('kingyo_ride', c.x, c.y, c.by, n);
    } else {
      for (const i of s.who) {
        if (!((c.by >> i) & 1)) continue;
        // 2人のとき、輪に重ねておいて上げなかった相手は「裏切り」
        const j = s.who.length === 2 ? s.who[s.who[0] === i ? 1 : 0] : -1;
        const trick = j >= 0 && (c.wit >> j) & 1;
        s.score[i] -= trick ? 1 : 2;
        const p = s.p[i];
        p.slap++;
        p.st = 3;
        p.t = 0;
        p.paper = 0;
        p.mood = -NEW;
        fx('kingyo_eat', c.x, c.y, i, trick ? -1 : -2);
        if (trick) {
          s.score[j] += 2;
          s.p[j].trick++;
          s.p[j].mood = 100;
          fx('kingyo_trick', ((s.who.indexOf(j) + 0.5) * 540) / s.who.length, 500, j, 2);
        }
      }
      c.st = 4;
      c.t = 0;
    }
  } else if (c.st === 3) {
    // 池を1周
    const u = c.t / RIDE;
    const a = c.q + 6.2831853 * u * (2 - u) * 0.98;
    const r = c.wit + (152 - c.wit) * Math.min(1, c.t / 26);
    const x = CX + dcos(a) * r;
    const y = CY + dsin(a) * r * 0.86;
    if (c.t > 1) {
      const want = datan2(y - c.y, x - c.x);
      let d = want - c.a;
      d -= Math.floor((d + 3.14159265) / 6.2831853) * 6.2831853;
      c.a += clamp(d, -0.16, 0.16);
    }
    c.x = x;
    c.y = y;
    if (c.t >= RIDE) koiLeave(s, fx);
  } else if (c.st === 4) {
    if (c.t < 72 && c.t % 15 === 10) fx('kingyo_slap', c.x, c.y - 30, bitOf(c.by), Math.floor(c.t / 15));
    if (c.t >= SLAP) koiLeave(s, fx);
  } else if (c.t > 40) {
    c.st = 0;
    c.gone = s.k;
  }
}
export const bitOf = (b: number): number => (b & 1 ? 0 : b & 2 ? 1 : b & 4 ? 2 : 3);
function koiLeave(s: S, fx: Fx): void {
  s.koi.st = 5;
  s.koi.t = 0;
  s.koi.on = 0;
  s.koi.se = 0;
  fx('kingyo_dive', s.koi.x, s.koi.y);
}

export function step(s: S, pads: Pads, fx: Fx): void {
  s.k++;
  const live = s.k < LIMIT;
  if (!live) s.end++;
  for (const i of s.who) stepPoi(s, i, pads, fx, live);
  stepKoi(s, fx);
  for (let n = 0; n < s.f.length; n++) stepFish(s, n, fx);
}
export const over = (s: S): boolean => s.end >= 100 && s.koi.st !== 3 && s.koi.st !== 4;
