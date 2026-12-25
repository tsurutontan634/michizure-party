// おさき行列: 1列で走る。門と同じ顔の人が先頭でさわれば開く。違う人が先頭だと、その人が「ゴン!」
// 手本は Joggernauts(跳ぶ・先頭に出る の2ボタン)。協力しないと全員損、でも抜けがけは得。
import { clamp } from '../core/dmath.ts';
import { word } from '../core/pad.ts';
import { rnd, rndInt } from '../core/state.ts';
import { BTN } from '../core/types.ts';
import type { Fx, Pads } from '../core/types.ts';
import { awards, draw, icon, onFx } from './gyoretsu/art.ts';
import { BIRD, BIRDT, DOUBLE, FALL, FENCE_H, FLIP, FLIPT, FLOOR, HOLD, HX, JUDGE, KNOCK, KNOCKT, RUN, SHOW, TOUCH, BREATH, SELF, SPILL, WAIT, coinHere, gain, slotX, speedAt } from './gyoretsu/road.ts';
import type { Coin, Gate, Obst, P, S } from './gyoretsu/road.ts';
import { ago, byLv } from './brain.ts';
import { drive, move, newBody } from './phys.ts';
import { rankBy, registerStall } from './reg.ts';
import type { Outcome, StallArg } from './reg.ts';

/** 門と門の間(秒)。12個。2人なら1人6回、3人なら4回、4人なら3回ずつ */
const GAPS = [5.4, 4.8, 4.5, 4.3, 4.1, 3.9, 3.7, 3.5, 3.7, 1.55, 1.45, 1.4];
const DASH = 3.7; // 最後の門から、着くまで
const START = 5; // 初めに持っている小判
const ENDT = 130;

function init(a: StallArg): S {
  const s = { rng: a.seed } as S;
  const n = a.who.length;
  // 門の順番。1まわりに1回ずつ。続けて同じ人にしない(2人のときは、たまに続く)
  const own: number[] = [];
  while (own.length < GAPS.length) {
    const bag = a.who.slice();
    for (let i = n - 1; i > 0; i--) {
      const j = rndInt(s, i + 1);
      const t = bag[i];
      bag[i] = bag[j];
      bag[j] = t;
    }
    if (n > 2 && own.length && bag[0] === own[own.length - 1]) (bag[0] = bag[n - 1]), (bag[n - 1] = own[own.length - 1]);
    own.push(...bag);
  }
  // 初めの並びも、毎回変える
  const ord = a.who.slice();
  for (let i = n - 1; i > 0; i--) ord.push(ord.splice(rndInt(s, i + 1), 1)[0]);
  const gates: Gate[] = [];
  const obs: Obst[] = [];
  const coins: Coin[] = [];
  const line = (x: number, m: number, h = 0): void => {
    for (let i = 0; i < m; i++) coins.push({ x: Math.round(x + i * 42), h });
  };
  const arch = (x: number): void => void coins.push({ x: Math.round(x - 40), h: 84 }, { x: Math.round(x), h: 108 }, { x: Math.round(x + 40), h: 84 });
  const far = (x: number, sec: number): number => {
    for (let f = 0; f < sec * 60; f++) x += speedAt(x);
    return Math.round(x);
  };
  let x = HX + TOUCH; // 先頭の足もとから数えた道のり
  GAPS.forEach((sec, g) => {
    const from = x;
    x = far(x, sec);
    gates.push({ x, o: own[g] });
    if (sec < 2) return line(from + 180, 2); // 続けて来る門の間
    // 穴と柵。列の最後の人が越え終わってから門に着くように、門の手前 290 は空ける
    const l = from + (g ? 210 : 420);
    const r = x - 290;
    const m = r - l > 300 && g ? 2 : 1;
    let at = m > 1 ? l + rnd(s) * (r - l - 270) * 0.6 : l + (r - l) * (0.2 + rnd(s) * 0.6);
    for (let i = 0; i < m; i++) {
      // 2つ目は、着地してから跳び直せるだけ空ける
      if (i) at += 270 + rnd(s) * (r - at - 270);
      const pit = g === 0 ? false : rnd(s) < 0.62;
      const w = pit ? 78 + rndInt(s, 3) * 9 : 24;
      obs.push({ x: Math.round(at - w / 2), w, pit: pit ? 1 : 0 });
      if (rnd(s) < 0.35) arch(at);
    }
    // 門の直前の小判は、わな。つられて前へ出ると、門に顔から当たる
    if (g === 0) line(from + 130, 3);
    if (g > 0 && rnd(s) < 0.3) line(from + 170, 2);
    if (g === 0 || rnd(s) < 0.75) line(x - 190, 2);
  });
  line(x + 190, 4);
  line(x + 520, 4);
  const end = far(x, DASH);
  coins.sort((p, q) => p.x - q.x);
  // 門では必ず決まった長さだけ止まるので、終わる時刻は初めから決まっている
  let T = 0;
  for (let c = 0; c < end - HX - TOUCH; T++) c += speedAt(c + HX + TOUCH);
  return {
    rng: s.rng, k: 0, T: T + HOLD * gates.length, who: a.who.slice(), cam: 0, v: speedAt(0),
    $road: { gates, obs, coins, end },
    g: 0, hold: 0, ok: 0, hit: -1, show: 0, sk: -30, res: gates.map(() => 0), rt: gates.map(() => 0),
    ord, p: [0, 1, 2, 3].map((i) => ({ ...newBody(slotX(Math.max(0, ord.indexOf(i))), FLOOR), st: RUN, t: 0, x0: 0, y0: 0, cd: 0, br: 0, bb: 0, safe: 0, tc: 0, dz: 0 })),
    ci: 0, oi: 0, got: coins.map(() => 0), drop: [], c: [0, 1, 2, 3].map((i) => (a.who.includes(i) ? START : 0)),
    cn: [0, 0, 0, 0], cf: [-99, -99, -99, -99], nSaki: [0, 0, 0, 0], nGon: [0, 0, 0, 0], nFall: [0, 0, 0, 0], nOpen: [0, 0, 0, 0], nMiss: [0, 0, 0, 0], end: 0,
  };
}
/** 列のいちばん後ろへ */
function toBack(s: S, i: number): void {
  const n = s.ord.indexOf(i);
  s.ord.splice(n, 1);
  s.ord.push(i);
}
/** 小判をばらまく。x から先へ、32 おき。後ろの人が拾える */
function spill(s: S, i: number, n: number, x: number, x0: number, y0: number): void {
  const m = Math.min(n, s.c[i]);
  s.c[i] -= m;
  for (let j = 0; j < m; j++) s.drop.push({ x: x + j * 32, x0, y0, t: 0 });
}
function knock(s: S, p: P): void {
  p.st = KNOCK;
  p.t = p.on = p.bb = p.buf = 0;
  p.x0 = p.x;
  p.y0 = p.y;
}
/** 穴の上か */
const overPit = (s: S, wx: number, pad = 8): boolean => {
  const o = s.$road.obs;
  for (let j = s.oi; j < o.length && o[j].x < wx + 60; j++) if (o[j].pit && wx > o[j].x + pad && wx < o[j].x + o[j].w - pad) return true;
  return false;
};
/** 宙返りや吹っ飛びから下りた所。足もとやすぐ先に穴や柵があれば、ひとりでに小さく跳ねる(自分ではどうにもできない失敗を無くす) */
function landRun(s: S, p: P): void {
  p.st = RUN;
  p.y = FLOOR;
  p.vy = 0;
  p.on = 1;
  p.coy = 6;
  p.safe = 16;
  const wx = s.cam + p.x;
  const o = s.$road.obs;
  for (let j = s.oi; j < o.length && o[j].x < wx + 50; j++) {
    if (o[j].x + o[j].w < wx - 6) continue;
    p.vy = -8;
    p.on = p.coy = 0;
    p.cut = 1;
    p.safe = 34;
  }
}
function step(s: S, pads: Pads, fx: Fx): void {
  s.k++;
  const R = s.$road;
  const { ord, who } = s;
  if (s.k >= s.T) {
    finish(s, fx);
    return;
  }
  if (s.k === 1) fx('gyoretsu_next', 270, 100, R.gates[0].o);
  if (s.k === s.T - DOUBLE) fx('gyoretsu_double', 270, 200);
  // ---- 門 ----
  const gate = s.g < R.gates.length ? R.gates[s.g] : null;
  s.v = speedAt(s.cam + HX + TOUCH);
  if (gate) {
    const rem = gate.x - TOUCH - HX - s.cam;
    if (s.show < s.g && rem < s.v * SHOW && s.k - s.rt[s.g - 1] > 10) {
      s.show = s.g;
      s.sk = s.k;
      fx('gyoretsu_next', 270, 100, gate.o);
    }
    if (s.hold) s.v = 0;
    else if (rem <= s.v) {
      s.v = Math.max(0, rem);
      s.hold = 1;
      s.ok = 0;
      fx('gyoretsu_touch', gate.x - s.cam - s.v, FLOOR - 40, ord[0]);
    }
  }
  s.cam += s.v;
  const front = s.p[ord[0]];
  const alive = front.st !== FALL;
  if (s.hold && gate) {
    // さわってから少しの間は、まだ入れかわれる(通信の遅れと、あわてた人のため)
    if (s.hold <= JUDGE) {
      if (alive && ord[0] === gate.o) s.ok = 1;
      s.hit = alive ? ord[0] : -1;
    }
    if (++s.hold > HOLD) {
      const sx = gate.x - s.cam;
      s.hold = 0;
      s.rt[s.g] = s.k;
      if (s.ok || s.hit < 0) {
        s.res[s.g] = 1;
        if (s.ok) for (const i of who) gain(s, i, i === gate.o ? 3 : 1);
        if (s.ok) s.nOpen[gate.o]++;
        fx('gyoretsu_open', sx, FLOOR - 120, gate.o, s.ok);
      } else {
        s.res[s.g] = -1;
        const p = s.p[s.hit];
        s.nGon[s.hit]++;
        s.nMiss[gate.o]++;
        spill(s, s.hit, SPILL, gate.x + 80, gate.x - 10, FLOOR - 90);
        toBack(s, s.hit);
        knock(s, p);
        p.dz = 80;
        fx('gyoretsu_gon', sx, FLOOR - 110, s.hit, gate.o);
      }
      s.g++;
    }
  }
  // ---- 人 ----
  // 決まってから見せるまでと、ぶつかった直後は、前へ出るのを少し待たせる(だれに何が起きたかを見せる。押した事は覚えておく)
  const late = s.hold > JUDGE || (s.g > 0 && s.res[s.g - 1] < 0 && s.k - s.rt[s.g - 1] < 16);
  for (let q = 0; q < who.length; q++) {
    const i = who[(q + s.k) % who.length];
    const p = s.p[i];
    const pad = pads[i];
    if (p.cd > 0) p.cd--;
    if (p.dz > 0) p.dz--;
    // 押した事は、出られるようになるまで覚えておく(押したのに何も起きない、を無くす)
    if (pad.pressed & BTN.B) p.bb = Math.max(9, p.cd + 2);
    else if (p.bb > 0 && !late && (p.st === RUN || p.st === BIRD)) p.bb--;
    if (p.br > 0) p.br--;
    const own = !!gate && gate.o === i && s.show === s.g;
    if (p.bb && !late && (p.cd === 0 || (own && p.cd <= WAIT - SELF)) && (p.st === RUN || p.st === BIRD)) {
      p.bb = 0;
      if (ord[0] === i) {
        p.cd = 14;
        fx('gyoretsu_first', p.x, p.y - 84, i);
      } else {
        ord.splice(ord.indexOf(i), 1);
        ord.unshift(i);
        p.st = FLIP;
        p.t = p.on = p.buf = 0;
        p.x0 = p.x;
        p.y0 = p.y;
        p.cd = WAIT;
        if (p.br > 0 && !own && s.c[i] > 0) {
          // 息が整う前に出た。小判を2枚ポロッ。後ろの人が拾える(1枚だと、連打して先頭に居座る方が得になる)
          const had = s.c[i];
          spill(s, i, 2, s.cam + p.x + 40, s.cam + p.x, p.y - 40);
          fx('gyoretsu_drop', p.x, p.y - 60, i, had - s.c[i]);
        }
        p.br = BREATH;
        s.nSaki[i]++;
        fx('gyoretsu_osaki', p.x, p.y - 80, i, gate && gate.o === i && s.show === s.g ? 1 : 0);
      }
    }
  }
  while (s.oi < R.obs.length && R.obs[s.oi].x + R.obs[s.oi].w < s.cam - 40) s.oi++;
  for (const i of who) moveOne(s, i, slotX(ord.indexOf(i)), pads, fx);
  takeCoins(s, fx);
}
function moveOne(s: S, i: number, sx: number, pads: Pads, fx: Fx): void {
  const p = s.p[i];
  const slide = (): void => {
    // 跳んでいる間は、列がずれてもまっすぐ跳び切る(人に割りこまれて穴へ落ちる、を無くす)
    if (p.st === RUN && !p.on) return;
    // 後ろへ下がるときも、道の上では必ず前へ進む速さ(越えた穴へ、引き戻されない)
    const d = sx - p.x;
    p.x += d > 0 ? Math.min(d, 1.7) : Math.max(d, -3);
  };
  if (p.st === FLIP) {
    p.t++;
    const u = p.t / FLIPT;
    p.x = p.x0 + (HX - p.x0) * u;
    p.y = p.y0 + (FLOOR - p.y0) * u - 4 * 116 * u * (1 - u);
    if (p.t >= FLIPT) landRun(s, p);
    return;
  }
  if (p.st === KNOCK) {
    p.t++;
    const u = p.t / KNOCKT;
    p.x = p.x0 + (sx - p.x0) * u;
    p.y = p.y0 + (FLOOR - p.y0) * u - 4 * 128 * u * (1 - u);
    if (p.t >= KNOCKT) {
      landRun(s, p);
      p.cd = 8;
      fx('gyoretsu_flop', p.x, FLOOR, i);
    }
    return;
  }
  if (p.st === FALL) {
    p.t++;
    p.vy = Math.min(11, p.vy + 0.62);
    p.y += p.vy;
    p.x -= s.v * 0.9; // 穴といっしょに、後ろへ流れる
    if (p.t === 10) {
      spill(s, i, 2, s.cam + p.x + 120, s.cam + p.x, FLOOR);
      s.nFall[i]++;
      fx('gyoretsu_fall', p.x, FLOOR + 46, i);
    }
    if (p.t >= 40) {
      p.st = BIRD;
      p.t = 0;
      p.x = sx - 30;
      p.y = FLOOR - 250;
      p.vy = 0;
      fx('gyoretsu_bird', p.x, 200, i);
    }
    return;
  }
  slide();
  if (p.st === BIRD) {
    p.t++;
    if (p.y < FLOOR) p.y += 250 / BIRDT;
    if (p.y >= FLOOR) {
      p.y = FLOOR;
      landRun(s, p);
    }
    return;
  }
  if (p.safe > 0) p.safe--;
  if (drive(p, pads[i])) fx('gyoretsu_jump', p.x, p.y, i);
  p.vx = 0;
  p.face = 1;
  const wx = s.cam + p.x;
  if (move(p, overPit(s, wx) ? 2000 : p.y > FLOOR + 13 ? 2000 : FLOOR)) fx('gyoretsu_land', p.x, FLOOR, i);
  if (p.y > FLOOR + 13) {
    p.st = FALL;
    p.t = p.bb = p.buf = 0;
    toBack(s, i);
    return;
  }
  // 低い柵。4フレーム続けて重なったら、つまずく
  let on = false;
  const o = s.$road.obs;
  if (!p.safe && p.y > FLOOR - FENCE_H + 8) for (let j = s.oi; j < o.length && o[j].x < wx + 30; j++) if (!o[j].pit && wx > o[j].x - 9 && wx < o[j].x + o[j].w + 9) on = true;
  p.tc = on ? p.tc + 1 : 0;
  if (p.tc >= 4) {
    p.tc = 0;
    s.nFall[i]++;
    fx('gyoretsu_trip', p.x, p.y - 30, i);
    spill(s, i, 1, wx + 90, wx, FLOOR - 60);
    toBack(s, i);
    knock(s, p);
    p.dz = 60;
  }
}
/** 小判は、先に触れた人(=たいてい先頭)が取る */
function takeCoins(s: S, fx: Fx): void {
  const C = s.$road.coins;
  while (s.ci < C.length && C[s.ci].x < s.cam - 30) s.ci++;
  const val = s.T - s.k <= DOUBLE ? 2 : 1;
  for (const i of s.ord) {
    const p = s.p[i];
    if (p.st === FALL || p.st === KNOCK) continue;
    const wx = s.cam + p.x;
    for (let j = s.ci; j < C.length && C[j].x < wx + 26; j++) {
      if (s.got[j] || !coinHere(p, wx, C[j].x, FLOOR - 24 - C[j].h)) continue;
      s.got[j] = i + 1;
      gain(s, i, val);
      fx('gyoretsu_coin', C[j].x - s.cam, FLOOR - 24 - C[j].h, i, val);
    }
    for (const d of s.drop)
      if (d.t > 22 && coinHere(p, wx, d.x, FLOOR - 24)) {
        d.t = -999;
        gain(s, i, 1);
        fx('gyoretsu_coin', d.x - s.cam, FLOOR - 24, i, 1);
      }
  }
  for (let j = s.drop.length - 1; j >= 0; j--) {
    const d = s.drop[j];
    if (d.t < 0 || d.x < s.cam - 40) s.drop.splice(j, 1);
    else if (d.t < 90) d.t++;
  }
}
/** 着いた。大きな関所の前に、横一列に並ぶ */
function finish(s: S, fx: Fx): void {
  if (s.end++ === 0) fx('gyoretsu_goal', 270, 200);
  s.v = s.end < 40 ? s.v * 0.93 : 0;
  s.cam += s.v;
  s.hold = 0;
  s.ord.forEach((i, n) => {
    const p = s.p[i];
    p.st = RUN;
    p.cd = p.dz = 0;
    const tx = 270 + ((s.ord.length - 1) / 2 - n) * 104;
    p.x += clamp(tx - p.x, -5, 5);
    p.vy = p.y < FLOOR ? p.vy + 0.5 : 0;
    p.y = p.y > FLOOR + 2 ? p.y - 9 : Math.min(FLOOR, p.y + p.vy);
    p.on = p.y >= FLOOR ? 1 : 0;
  });
}
function result(s: S): Outcome | null {
  return s.end < ENDT ? null : { rank: rankBy(s.who, s.c), score: s.c.slice() };
}

/** 自分の門が近づいたら前へ。小判が続く所では、ときどき抜けがけ */
function bot(s: S, i: number, m: any, r: () => number, lv: number): number {
  const R = s.$road;
  const p = s.p[i];
  const wx = s.cam + p.x;
  const v = speedAt(s.cam + HX);
  let w = 0;
  if (m.h > 0) m.h--, (w |= word('A'));
  if (m.b > 0) m.b--, (w |= word('B'));
  const head = ago<number>(m, 'head', s.ord[0], byLv(lv, [24, 16, 10]));
  // ---- 跳ぶ ----
  if (p.st === RUN && p.on && !m.h) {
    let j = s.oi;
    while (j < R.obs.length && R.obs[j].x + R.obs[j].w < wx) j++;
    if (j < R.obs.length) {
      const o = R.obs[j];
      if (m.j !== j) {
        m.j = j;
        m.miss = r() < byLv(lv, [0.24, 0.09, 0.03]) ? 1 : 0;
        m.off = (r() - 0.5) * byLv(lv, [54, 30, 14]);
      }
      const d = o.x - wx;
      if (d < v * 19 - o.w / 2 + m.off && d > -14 && !m.miss) m.h = 10 + Math.floor(r() * 8);
    }
    // 高い小判
    for (let q = s.ci; q < R.coins.length && R.coins[q].x < wx + 120 && !m.h; q++) {
      const c = R.coins[q];
      if (c.h < 100 || s.got[q] || c.x < wx || m.hq === q) continue;
      if (c.x - wx < v * 20) {
        m.hq = q;
        if (r() < byLv(lv, [0.25, 0.55, 0.8])) m.h = 16;
      }
    }
  }
  // ---- 前へ ----
  if (m.b || (p.br > 12 && !(s.$road.gates[s.g]?.o === i && s.show === s.g)) || s.ord[0] === i) {
    if (s.ord[0] === i) m.go = 0;
    return w;
  }
  const g = R.gates[s.g];
  const see = !!g && s.show === s.g;
  const rem = see ? (g.x - TOUCH - HX - s.cam) / v : 999;
  if (see && m.g !== s.g) {
    m.g = s.g;
    m.go = 0;
    m.no = r() < byLv(lv, [0.32, 0.17, 0.06]) ? 1 : 0;
    m.from = 95 + r() * 75;
  }
  if (see && g.o === i) {
    if (m.no || head === i || rem > m.from) return w;
    if (!m.go) m.go = s.k + byLv(lv, [34, 24, 14]) + Math.floor(r() * byLv(lv, [44, 34, 20]));
    if (s.k >= m.go) (m.b = 3), (m.go = 0);
    return w;
  }
  // 抜けがけ。門が近いと、ふつうは出て行かない
  if (m.ph === undefined) m.ph = Math.floor(r() * 24);
  if (s.k % 24 === m.ph && rem > byLv(lv, [50, 105, 135])) {
    let n = 0;
    for (let q = s.ci; q < R.coins.length && R.coins[q].x < s.cam + 520; q++) if (!s.got[q] && R.coins[q].x > s.cam + HX + 40) n++;
    if (n >= 2 && r() < byLv(lv, [0.14, 0.3, 0.5])) m.b = 3;
  }
  return w;
}

registerStall<S>({
  id: 'gyoretsu', name: 'おさき行列', how: '門と同じ顔の人が、先頭へ出る!', ctl: 'two', btn: { B: '前へ!' }, unit: '枚',
  demo: { seed: 133, from: 890, len: 380 },
  init, step, result, bot, draw, onFx, awards, icon,
  // 次が自分の門なのに先頭にいないときは、「前へ!」を光らせる
  hot: (s, me) => (!s.end && s.show >= s.g && s.$road.gates[s.g]?.o === me && s.ord[0] !== me ? BTN.B : 0),
});
