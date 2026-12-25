// かたむき盆: だるまの頭に乗った大きなお盆の上で、最後まで残る。人が寄った側へかたむく。
// 決まりと計算はここ。絵は bon/draw.ts、音は bon/sound.ts
import { approach, clamp, dcos, dsin, lerp } from '../core/dmath.ts';
import { NO_PAD, word } from '../core/pad.ts';
import { rnd, rndInt } from '../core/state.ts';
import { BTN } from '../core/types.ts';
import type { Fx, Pad, Pads } from '../core/types.ts';
import { ago, byLv } from './brain.ts';
import { draw, icon, onFx } from './bon/draw.ts';
import { BIRD_AT, MAX_TILT, PX, PY, ROUND, SHRINK, SPLASH_AT, birdY, deg, slotX } from './bon/state.ts';
import type { Mochi, S } from './bon/state.ts';
import { drive, newBody } from './phys.ts';
import type { Body, Feel } from './phys.ts';
import { rankBy, registerStall } from './reg.ts';
import type { Award, Outcome, StallArg } from './reg.ts';

// お盆の上の足。ふつうの屋台より少しゆっくり。跳ぶ高さは約95
const FEET: Feel = { run: 3, acc: 0.42, air: 0.26, jump: 9, up: 0.42, dn: 0.6, max: 12 };
// すべらない傾き
const GRIP = deg(4.5);
// いちばん傾いたときに、すべる速さ。走る速さより速いので、走っては登れない(跳べば、少し登れる)
const SLIDE = 4;
// 坂に着地した瞬間の、すべる速さの割合
const SKID = 0.9;
// 高く跳んだ後、着地で踏んばって動けない長さ
const LAG = 18;
const DRIFT = 0.7;
// 着地の「どん」の強さ
const THUD = 0.00012;
// 決着してから、同時かどうかを待つ長さ
const TIE_WAIT = 14;
const TIE = 6;
const PAY_AT = 34;
const HEAVY = 1.8;
// 重さでかたむく速さの上限。1秒に18度くらい。これより急に動くのは、着地のときだけ
const PACE = 0.00085;
// 1人が端に立ったときの、かたむきの目安(度)。始めは鈍く、10秒かけて敏感になる。2人のときは軽いので強める
const LEVER = [7.5, 18];
const LEVER2 = [6.5, 21];
// 縮みきったときの幅(始めの何倍か)。4人は 440→240
const SMALL = 0.5455;
const SMALL2 = 0.45;
const MOCHI_LIFE = 240;

function init(a: StallArg): S {
  const n = a.who.length;
  const s: S = {
    rng: a.seed, k: 0, who: a.who, rd: 0, ph: 0, t: 0, h0: n === 4 ? 220 : n === 3 ? 190 : 150, half: 0, th: 0, om: 0,
    b: [0, 1, 2, 3].map(() => newBody(PX, PY, 44)), sl: [0, 0, 0, 0], out: [-1, -1, -1, -1], ox: [0, 0, 0, 0], oy: [0, 0, 0, 0], sd: [1, 1, 1, 1], slot: [0, 0, 0, 0],
    kb: [-1, -1, -1, -1], hb: [-1, -1, -1, -1], ha: [-999, -999, -999, -999], bx: [PX, PX, PX, PX, PX], bv: [0, 0, 0, 0, 0], cd: [0, 0, 0, 0, 0], bp: 0, order: [],
    m: [], sc: [0, 0, 0, 0], pay: [0, 0, 0, 0], mass: -999, last: -1, groan: 0, first: [0, 0, 0, 0], kill: [0, 0, 0, 0], thud: [0, 0, 0, 0], stay: [0, 0, 0, 0], end: 0,
  };
  const o = [...a.who];
  for (let i = o.length - 1; i > 0; i--) {
    const j = rndInt(s, i + 1);
    const x = o[i];
    o[i] = o[j];
    o[j] = x;
  }
  s.order = o;
  place(s);
  return s;
}
// 1本の始まりの形。立つ場所は毎回入れかえて、不公平をなくす
function place(s: S): void {
  const n = s.who.length;
  s.half = s.h0;
  s.th = s.om = s.t = s.groan = 0;
  s.m = [];
  s.mass = -999;
  s.last = -1;
  s.bp = rnd(s) * 6;
  s.cd[4] = 150;
  s.order.forEach((i, q) => {
    // 4人は 外・内・内・外。2本目は内と外を入れかえ、3本目は左右も入れかえる。3人は順に真ん中
    const p = n === 4 ? [q, [1, 0, 3, 2][q], [2, 3, 0, 1][q]][s.rd % 3] : (q + s.rd) % n;
    const gap = n === 4 ? 86 : n === 3 ? 104 : 130;
    const b = newBody(PX + (p - (n - 1) / 2) * gap, PY, 44);
    s.b[i] = b;
    s.sl[i] = 0;
    s.out[i] = s.kb[i] = s.hb[i] = -1;
    s.ha[i] = -999;
    s.pay[i] = 0;
    s.cd[i] = 0;
  });
}
const spot = (s: S, x: number): number => (x - PX) / dcos(s.th);
const surf = (s: S, x: number): number => PY + ((x - PX) * dsin(s.th)) / dcos(s.th);
const slope = (th: number): number => {
  const a = Math.abs(th);
  return a < GRIP ? 0 : (th < 0 ? -1 : 1) * ((a - GRIP) / (MAX_TILT - GRIP)) * SLIDE;
};
// お盆を下へたたく。反対側に立つ人は、てこで跳ね上がる
function bang(s: S, d: number, imp: number, me: number): void {
  s.om += d * THUD * imp;
  for (const j of s.who) {
    const b = s.b[j];
    if (j === me || s.out[j] >= 0 || !b.on) continue;
    const e = spot(s, b.x);
    if (e * d >= 0) continue;
    const u = Math.min(1, Math.abs(d) / 150) * Math.min(1, Math.abs(e) / 150) * imp;
    if (u < 0.22) continue;
    b.vy = -(1.8 + 4.6 * u);
    b.on = b.coy = 0;
    b.cut = 1;
  }
}
function body(s: S, i: number, p: Pad, fx: Fx): void {
  const b = s.b[i];
  const safe = s.ph === 1 && s.t > TIE_WAIT;
  const hop = drive(b, p, FEET);
  if (hop) fx('bon_hop', b.x, b.y, i);
  if (b.on) s.sl[i] = approach(s.sl[i], slope(s.th), 0.12);
  else s.sl[i] = approach(s.sl[i], slope(s.th) * DRIFT, 0.1);
  b.x += b.vx + s.sl[i];
  let d = spot(s, b.x);
  if (safe && b.y <= surf(s, b.x) + 2 && Math.abs(d) > s.half - 12) {
    d = clamp(d, 12 - s.half, s.half - 12);
    b.x = PX + d * dcos(s.th);
  }
  const over = Math.abs(d) <= s.half + 10;
  const f = surf(s, b.x);
  if (b.on) {
    b.vy = 0;
    if (over) b.y = f;
    else {
      b.on = 0;
      b.vy = 1;
    }
  } else {
    b.y += b.vy;
    if (b.vy >= 0 && over && b.y >= f && b.y < f + 26) {
      const imp = clamp((b.vy - 4) / 7, 0, 1);
      b.y = f;
      b.vy = 0;
      b.on = 1;
      // 坂に着地すると、足がとられる(跳び続けても、ずっとは助からない)
      const g = slope(s.th) * SKID;
      if (Math.abs(g) > Math.abs(s.sl[i]) || g * s.sl[i] < 0) s.sl[i] = g;
      if (imp > 0.4) b.stun = LAG;
      if (imp > 0.12 && s.ph === 0) {
        bang(s, d, imp, i);
        s.thud[i] += imp * Math.abs(d);
      }
      fx(imp > 0.5 ? 'bon_don' : 'bon_ton', b.x, b.y, i, s.ph === 0 ? Math.abs(d) : 0);
    } else if (b.y > f + 4) {
      // お盆より下。もう戻れないので、外へ落ちていく
      const q = d < 0 ? -1 : 1;
      b.vx = 0;
      s.sl[i] = q * Math.max(1.4, Math.abs(s.sl[i]));
    }
  }
  b.x = clamp(b.x, 32, 508);
  const q = b.x < PX ? -1 : 1;
  if (!b.on && b.y > f + 4 && b.y > PY + q * s.half * dsin(s.th) + 60) fall(s, i, q, fx);
}
function fall(s: S, i: number, q: number, fx: Fx): void {
  const b = s.b[i];
  s.out[i] = s.k;
  s.sd[i] = q;
  s.ox[i] = b.x;
  s.oy[i] = b.y;
  // 水がめの中の、空いている所
  let n = 0;
  for (const j of s.who) if (j !== i && s.out[j] >= 0 && s.sd[j] === q) n++;
  s.slot[i] = n;
  if (s.last >= 0 && s.k - s.last < 45) s.mass = s.k;
  s.last = s.k;
  // 大福のせいで落ちたか: 同じ側に乗っている大福か、さっき当たった大福
  let by = s.k - s.ha[i] < 120 ? s.hb[i] : -1;
  for (const m of s.m) if (by < 0 && m.on && m.d * q > 0 && m.by !== 4) by = m.by;
  s.kb[i] = by;
  s.cd[i] = 0;
  s.bx[i] = clamp(b.x, 60, 480);
  s.bv[i] = 0;
  fx('bon_aa', b.x, b.y, i);
}
// 体どうしの押し合い。じわじわ離すので、押し合いは1秒に90ほどしか動かない
function shove(a: Body, b: Body): void {
  const dx = b.x - a.x;
  const ox = (a.w + b.w) / 2 - Math.abs(dx);
  const oy = Math.min(a.y, b.y) - Math.max(a.y - a.h, b.y - b.h);
  if (ox <= 0 || oy <= 6) return;
  const q = (dx > 0 || (dx === 0 && a.face > 0) ? 1 : -1) * Math.min(ox / 2, 2.6);
  a.x -= q;
  b.x += q;
}
function toss(s: S, i: number, x: number, y: number, fx: Fx): void {
  s.m.push({ x, y, d: 0, vy: 1, by: i, on: 0, t: 0, hit: 0 });
  fx('bon_drop', x, y, i);
}
function mochi(s: S, m: Mochi, fx: Fx): boolean {
  m.t++;
  if (m.on) {
    if (Math.abs(m.d) > s.half) return false; // お盆が縮んで、乗る所が無くなった
    m.x = PX + m.d * dcos(s.th);
    m.y = PY + m.d * dsin(s.th);
    return m.t < MOCHI_LIFE;
  }
  m.vy = Math.min(9.5, m.vy + 0.32);
  m.y += m.vy;
  for (const i of s.who) {
    const b = s.b[i];
    if (s.out[i] >= 0 || (m.hit >> i) & 1 || Math.abs(b.x - m.x) > 32 || m.y < b.y - b.h - 8 || m.y > b.y) continue;
    m.hit |= 1 << i;
    s.sl[i] += (b.x < m.x ? -1 : 1) * 1.5;
    s.hb[i] = m.by === 4 ? -1 : m.by;
    s.ha[i] = s.k;
    fx('bon_hit', m.x, b.y - 46, i);
  }
  const d = spot(s, m.x);
  if (Math.abs(d) <= s.half && m.y >= surf(s, m.x) && m.y < surf(s, m.x) + 24) {
    m.on = 1;
    m.t = 0;
    m.d = d;
    bang(s, d, 0.75, -1);
    fx('bon_mochi', m.x, m.y, m.by);
  }
  if (m.y > 545) {
    fx('bon_pocha', m.x, 545, m.by);
    return false;
  }
  return true;
}
function step(s: S, pads: Pads, fx: Fx): void {
  s.k++;
  s.t++;
  const play = s.ph === 0;
  const two = s.who.length === 2;
  if (s.ph === 2 && s.t >= 50) s.ph = s.t = 0;
  if (play) {
    if (s.t === SHRINK) fx('bon_small', PX, PY);
    s.half = s.h0 * (1 - (1 - (two ? SMALL2 : SMALL)) * clamp((s.t - SHRINK) / 300, 0, 1));
    if (s.t > SHRINK && s.t < SHRINK + 300 && s.t % 24 === 0) for (const q of [-1, 1]) fx('bon_kuzu', PX + q * s.half * dcos(s.th), PY + q * s.half * dsin(s.th));
  }
  // お盆のかたむき。乗っている物の重さで行き先が決まり、ゆっくり近づく
  let w = 0;
  if (play || (s.ph === 1 && s.t <= TIE_WAIT)) {
    for (const i of s.who) if (s.out[i] < 0 && s.b[i].on) w += spot(s, s.b[i].x);
    for (const m of s.m) if (m.on) w += m.d * HEAVY;
  }
  const lv = two ? LEVER2 : LEVER;
  const to = clamp((w * deg(lerp(lv[0], lv[1], clamp(s.t / 600, 0, 1)))) / s.h0, -MAX_TILT, MAX_TILT);
  s.om += clamp((to - s.th) * 0.0065, -PACE, PACE) - s.om * 0.16;
  s.th += s.om;
  if (Math.abs(s.th) > MAX_TILT) {
    s.th = clamp(s.th, -MAX_TILT, MAX_TILT);
    s.om = 0;
  }
  const lean = Math.abs(s.th);
  if (!s.groan && lean > deg(12)) {
    s.groan = 1;
    fx('bon_giri', PX, 470, s.th < 0 ? 0 : 1);
  } else if (s.groan && lean < deg(6)) s.groan = 0;

  for (const i of s.who) {
    const p = s.ph === 2 ? NO_PAD : pads[i];
    if (s.out[i] < 0) {
      body(s, i, p, fx);
      if (play) s.stay[i]++;
      continue;
    }
    const t = s.k - s.out[i];
    if (t === SPLASH_AT) {
      fx('bon_bocha', slotX(s, i), 528, i, s.slot[i]);
      const by = s.kb[i];
      if (by >= 0) {
        s.sc[by]++;
        s.kill[by]++;
        fx('bon_kill', s.bx[by], birdY(s, by) + 50, by, i);
      }
      if (s.mass === s.out[i]) fx('bon_mass', PX, 440);
    }
    if (t === BIRD_AT && s.ph < 2) {
      fx('bon_tori', slotX(s, i), 500, i);
      s.cd[i] = 40;
    }
    if (t <= BIRD_AT + 20) continue;
    s.bv[i] = approach(s.bv[i], p.x * 4.4, 0.4);
    s.bx[i] = clamp(s.bx[i] + s.bv[i], 34, 506);
    if (s.cd[i] > 0) s.cd[i]--;
    else if (play && p.held & BTN.A) {
      // 押しっぱなしでも、用意ができしだい落とす
      s.cd[i] = 180;
      toss(s, i, s.bx[i], birdY(s, i) + 30, fx);
    }
  }
  const n = s.who.length;
  // 機械の鳥。だれも鳥になっていない間だけ来て、行ったり来たりしながら大福を落とす(全員が真ん中で固まって終わらないように)
  if (play && !s.who.some((i) => s.out[i] >= 0)) {
    s.bx[4] = PX + dsin(s.bp + s.t * 0.021) * s.h0 * 0.95;
    if (--s.cd[4] <= 0) {
      s.cd[4] = two ? 300 : 210;
      toss(s, 4, s.bx[4], birdY(s, 4) + 30, fx);
    }
  }
  for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) if (s.out[s.who[i]] < 0 && s.out[s.who[j]] < 0) shove(s.b[s.who[i]], s.b[s.who[j]]);
  if (s.m.length) s.m = s.m.filter((m) => mochi(s, m, fx));

  let live = 0;
  for (const i of s.who) if (s.out[i] < 0) live++;
  if (s.ph === 0 && play && (live <= 1 || s.t >= ROUND)) {
    if (s.t >= ROUND && live > 1) fx('bon_time', PX, 200);
    s.ph = 1;
    s.t = 0;
  }
  if (s.ph !== 1) return;
  if (s.t === PAY_AT) pay(s, fx);
  if (s.rd < 2 && s.t >= 104) {
    s.rd++;
    s.ph = 2;
    place(s);
    fx('bon_next', PX, 230, s.rd);
  } else if (s.t >= 150) s.end = 1;
}
// 残った順に点を付ける。6フレーム以内に続けて落ちた人は同じ順位
function pay(s: S, fx: Fx): void {
  const far = 1e9;
  const o = [...s.who].sort((a, b) => (s.out[b] < 0 ? far : s.out[b]) - (s.out[a] < 0 ? far : s.out[a]) || a - b);
  let at = 0;
  const n = o.length;
  for (let q = 0; q < n; q++) {
    const i = o[q];
    if (q > 0) {
      const a = s.out[o[q - 1]];
      if (a < 0 ? s.out[i] >= 0 : a - s.out[i] > TIE) at = q;
    }
    s.pay[i] = n - 1 - at;
    s.sc[i] += s.pay[i];
    if (q === n - 1 && at === q) s.first[i]++;
    const b = s.b[i];
    const old = s.k - s.out[i] > PAY_AT + BIRD_AT;
    if (s.out[i] < 0) fx('bon_pt', b.x, b.y - 116, i, s.pay[i]);
    else if (s.pay[i]) fx('bon_pt', old ? s.bx[i] : slotX(s, i), old ? birdY(s, i) + 58 : 450, i, s.pay[i]);
  }
  fx('bon_kati', PX, 200, s.out[o[0]] < 0 ? o[0] : -1, s.out[o[1]] < 0 ? 2 : 1);
}
function result(s: S): Outcome | null {
  return s.end ? { rank: rankBy(s.who, s.sc), score: [...s.sc] } : null;
}

// 機械。少し先のかたむきを読んで、高い側へ歩く。端に人がいれば、跳んでゆさぶる
function bot(s: S, i: number, m: any, r: () => number, lv: number): number {
  const slow = byLv(lv, [26, 16, 10]);
  const th = ago<number>(m, 'th', s.th, slow);
  const om = ago<number>(m, 'om', s.om, slow);
  const xs = ago<number[]>(m, 'xs', s.b.map((q) => Math.round(q.x)), slow); // みんなの位置も、少し前に見た物
  if (s.ph !== 0) {
    m.hop = 0;
    return s.ph === 1 && s.out[i] < 0 && s.t > 40 && s.t % 40 < 8 ? word('A') : 0;
  }
  if (s.out[i] >= 0) return crow(s, i, m, r, lv);
  const b = s.b[i];
  const d = b.x - PX;
  if (m.hop > 0) m.hop--;
  if (!m.next || s.k >= m.next || s.k < m.next - 60) {
    m.next = s.k + byLv(lv, [28, 15, 10]) + Math.floor(r() * 8);
    const ahead = th + om * 18; // 0.3秒先
    const tilt = Math.abs(ahead) * 57.3;
    const up = ahead > 0 ? -1 : 1;
    m.aim = up * clamp((tilt - 2) * byLv(lv, [5, 7, 5]), 0, s.half * byLv(lv, [0.5, 0.4, 0.28])) + (r() - 0.5) * byLv(lv, [210, 90, 24]);
    // いたずら: 端にいる人のそばへ寄って、どんと跳ぶか、外へ押す
    if (tilt < 11 && Math.abs(d) < s.half - 50) {
      for (const j of s.who) {
        if (j === i || s.out[j] >= 0) continue;
        const e = xs[j] - PX;
        if (s.half - Math.abs(e) > 60) continue;
        if (r() < 0.4) m.hop = 9;
        else if (e * d > 0 && r() < byLv(lv, [0.2, 0.5, 0.6])) m.aim = e;
        break;
      }
    }
    // 走っても登れない坂は、跳んで登る
    if (tilt > 13 && d * ahead > 0 && s.half - Math.abs(d) < 70 && r() < byLv(lv, [0.12, 0.4, 0.4])) m.hop = 14;
    if (r() < byLv(lv, [0.05, 0.02, 0.008])) m.hop = 9; // なんとなく跳ぶ
    // 裏切り: 何秒かおきに気が変わって、少し外へ出て、どんと跳ぶ。上手な人は、その側に自分より外の人がいるときだけ
    if (!m.bad || s.k > m.bad + 90 || s.k < m.bad - 600) {
      m.bad = s.k + byLv(lv, [30, 90, 180]) + Math.floor(r() * byLv(lv, [160, 210, 240]));
      m.side = r() < 0.5 ? -1 : 1;
    }
    if (s.k > m.bad && tilt < 9) {
      if (lv === 2 && !s.who.some((j) => j !== i && s.out[j] < 0 && (xs[j] - PX) * m.side > s.half * 0.45)) m.side = -m.side;
      else {
        m.aim = m.side * s.half * byLv(lv, [0.65, 0.5, 0.3]);
        if (d * m.side > s.half * byLv(lv, [0.5, 0.38, 0.2])) {
          m.hop = 14;
          m.bad = 0;
        }
      }
    }
    // 端に追いつめられて、内側に人がいるなら、跳びこえる
    if (s.half - Math.abs(d) < 60 && b.on) {
      for (const j of s.who) if (j !== i && s.out[j] < 0 && Math.abs(xs[j] - b.x) < 50 && (xs[j] - b.x) * d < 0 && r() < byLv(lv, [0.15, 0.4, 0.6])) m.hop = 16;
      m.aim = 0;
    }
  }
  const go = Math.abs(d - m.aim) < 12 ? '' : d < m.aim ? 'R' : 'L';
  return word(go, m.hop > 0 ? 'A' : '');
}
// 鳥になった機械。いちばん端の人の、少し外側をねらう
function crow(s: S, i: number, m: any, r: () => number, lv: number): number {
  const xs = ago<number[]>(m, 'xs', s.b.map((q) => Math.round(q.x)), byLv(lv, [26, 16, 10]));
  if (!m.next || s.k >= m.next || s.k < m.next - 60) {
    m.next = s.k + byLv(lv, [40, 26, 16]);
    let far = -1;
    m.aim = 0;
    for (const j of s.who) {
      const e = xs[j] - PX;
      if (s.out[j] < 0 && Math.abs(e) > far) (far = Math.abs(e)), (m.aim = e);
    }
    m.aim += (m.aim < 0 ? -1 : 1) * 16 + (r() - 0.5) * byLv(lv, [210, 90, 24]);
    m.aim = clamp(m.aim, -s.half + 14, s.half - 14);
  }
  const d = s.bx[i] - PX;
  const near = Math.abs(d - m.aim) < 14;
  return word(near ? '' : d < m.aim ? 'R' : 'L', near && !s.cd[i] && r() < 0.15 ? 'A' : '');
}
function awards(s: S): Award[] {
  const out: Award[] = [];
  const top = (v: number[], min: number, name: string, why: (n: number) => string): void => {
    let w = -1;
    for (const i of s.who) if (v[i] >= min && !out.some((a) => a.who === i) && (w < 0 || v[i] > v[w])) w = i;
    if (w >= 0) out.push({ who: w, name, why: why(v[w]) });
  };
  top(s.kill, 1, '大福の恨み', (n) => `鳥になって、${n}人落とした`);
  top(s.first, 2, '水がめの主', (n) => `${n}回、まっ先に飛びこんだ`);
  top(s.thud, 760, '歩く地震', () => 'お盆をいちばんゆらした');
  top(s.stay, 2000, 'すごい足腰', (n) => `合わせて${Math.round(n / 60)}秒ふんばった`);
  return out;
}
registerStall<S>({
  id: 'bon', name: 'かたむき盆', how: 'かたむくお盆の上で、最後まで残れ', ctl: 'move', demo: { seed: 20, from: 330, len: 330 },
  // 鳥になると、ジャンプのボタンは大福を落とすボタンになる
  btnOf: (s, me) => (s.out[me] >= 0 && s.k - s.out[me] > BIRD_AT ? { A: '大福' } : {}),
  hot: (s, me) => (s.ph === 0 && s.out[me] >= 0 && s.k - s.out[me] > BIRD_AT + 20 && s.cd[me] === 0 ? BTN.A : 0),
  init, step, result, bot, draw, onFx, awards, icon,
});
