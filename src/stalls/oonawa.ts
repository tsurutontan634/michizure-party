// 大なわ: 両端で河童が回す大蛇を、横一列で跳ぶ。引っかかった人は回し手になり、残った人をだます
import { BTN, BW } from '../core/types.ts';
import { clamp, lerp } from '../core/dmath.ts';
import { word } from '../core/pad.ts';
import { rnd, rndInt } from '../core/state.ts';
import type { Fx, Pads } from '../core/types.ts';
import { ago, byLv } from './brain.ts';
import { draw, icon, onFx } from './oonawa/art.ts';
import { drive, move, newBody, push } from './phys.ts';
import { rankBy, registerStall } from './reg.ts';
import type { Award, Outcome, StallArg } from './reg.ts';
import { BOXY, END, FEEL_NAWA, FLOOR, HAYA, HIT, HOP, LAG, LIFT, MID, POST, REACH, SCORE_AT, SET, SPIN, START, T0, T1, T2, TAME, TANGLE, TELL, WIN, footY, knotSide, lapLen, liftX, live, rem } from './oonawa/rope.ts';
import type { S } from './oonawa/rope.ts';

function init(a: StallArg): S {
  const n = a.who.length;
  const s: S = {
    rng: a.seed, k: 0, who: a.who, round: 0, last: 0, lim: 0, mode: SPIN, mk: 0, rk: 0,
    b: [0, 1, 2, 3].map(() => newBody(MID, FLOOR)), st: [2, 2, 2, 2], low: [0, 0, 0, 0], lag: [0, 0, 0, 0], fell: [0, 0, 0, 0], from: [0, 0, 0, 0], fromY: [0, 0, 0, 0],
    side: [-1, -1], cd: [0, 0, 0, 0], call: [0, 0, 0, 0], ph: START, T: T0, lap: 0, rlap: 0, kind: 0, by: -1, q: [0, 0], qb: [-1, -1], tk: 0, tb: -1, win: 0, wait: 26, kcd: 3, got: [],
    order: [], pts: [0, 0, 0, 0], gain: [0, 0, 0, 0], drops: [0, 0, 0, 0], duped: [0, 0, 0, 0], first: [0, 0, 0, 0], tops: [0, 0, 0, 0],
  };
  // 並び順は、くじ引き。2本目は、端と真ん中が入れかわる
  s.order = [...a.who];
  for (let i = n - 1; i > 0; i--) {
    const j = rndInt(s, i + 1);
    const t = s.order[i];
    s.order[i] = s.order[j];
    s.order[j] = t;
  }
  for (const i of a.who) {
    s.st[i] = 0;
    s.b[i].x = slot(s, i);
    s.b[i].face = s.b[i].x < MID ? 1 : -1;
  }
  startRound(s);
  return s;
}
/** 始めに立つ所 */
function slot(s: S, i: number): number {
  const n = s.order.length;
  let q = s.order.indexOf(i);
  if (s.round % 2 === 1) q = n === 4 ? [1, 0, 3, 2][q] : (q + 1) % n;
  return MID + (q - (n - 1) / 2) * (n === 2 ? 84 : 70);
}
/** 4人と3人は、決着が早ければ何本でも。22秒を過ぎて始まる1本が、最後の1本になる。2人は3本勝負 */
function startRound(s: S): void {
  if (s.who.length === 2) {
    s.last = s.round === 2 ? 1 : 0;
    s.lim = 60 * 15;
  } else {
    s.last = s.k >= 60 * 22 ? 1 : 0;
    s.lim = clamp(60 * (s.last ? 45 : 30) - s.k, 60 * (s.last ? 11 : 8), 60 * 20);
  }
  s.rk = s.rlap = s.kind = s.tk = s.win = 0;
  s.by = s.tb = -1;
  s.q = [0, 0];
  s.qb = [-1, -1];
  s.side = [-1, -1];
  s.T = T0;
  s.kcd = s.who.length === 2 ? 1 + rndInt(s, 2) : 1 + rndInt(s, 3);
  s.got = [];
  s.fell = [0, 0, 0, 0];
  spin(s, 26);
}
function spin(s: S, wait: number): void {
  s.mode = SPIN;
  s.mk = 0;
  s.ph = START;
  s.kind = 0;
  s.by = -1;
  s.wait = wait;
}

/** 回し手の仕掛けを、間に合ういちばん近い周に入れる */
function book(s: S, kind: number, by: number): boolean {
  const n = rem(s) >= TELL && !s.q[0] ? 0 : 1;
  if (s.q[n]) return false;
  s.q[n] = kind;
  s.qb[n] = by;
  return true;
}
/** 縄がちょうど足もとに来た。次の周へ */
function nextLap(s: S, fx: Fx): void {
  s.ph -= 1;
  s.lap++;
  s.rlap++;
  s.tk = s.kind;
  s.tb = s.by;
  s.win = 1;
  s.kind = s.q[0];
  s.by = s.qb[0];
  s.q[0] = s.q[1];
  s.qb[0] = s.qb[1];
  s.q[1] = 0;
  s.qb[1] = -1;
  // 終わりの6秒は、蛇がしびれを切らして、もう一段速くなる
  s.T = Math.max(s.rk > s.lim - 360 ? T2 : T1, s.T * (s.who.length === 2 ? 0.93 : 0.945));
  for (const i of s.side) if (i >= 0 && s.cd[i] > 0 && --s.cd[i] === 0) fx('oonawa_ready', s.b[i].x, s.b[i].y - 80, i);
  fx('oonawa_pass', MID, FLOOR, s.tk, s.T);
  if (s.kind) fx('oonawa_go', MID, 240, s.kind, s.by);
  // 人の回し手がいない間は、河童が時々いたずらをする
  if (s.side[0] < 0 && s.side[1] < 0) {
    if (s.kcd > 0) s.kcd--;
    else if (!s.q[0] && rnd(s) < (s.rlap > 9 ? 0.85 : 0.62)) {
      s.q[0] = rnd(s) < 0.55 ? TAME : HAYA;
      s.qb[0] = rnd(s) < 0.5 ? 4 : 5;
      s.kcd = s.rlap > 9 ? 1 : 2; // だれも引っかからないまま長引いたら、いたずらを増やす
    }
  }
}
function turn(s: S, fx: Fx): void {
  const was = rem(s);
  if (s.wait > 0) s.wait--;
  else {
    const p0 = s.ph;
    // 動き出しは、よっこらしょ、とゆっくり
    s.ph += (s.mk < 18 ? 0.35 + s.mk * 0.036 : 1) / (s.kind === TAME && s.ph > 0.42 && s.ph < 0.58 ? s.T + 26 / 0.16 : s.kind === HAYA ? lapLen(s.T, HAYA) : s.T);
    s.mk++;
    if (p0 < 0.74 && s.ph >= 0.74) fx('oonawa_shu', MID, FLOOR, s.kind, s.T);
    if (s.ph >= 1) nextLap(s, fx);
  }
  if (s.q[0] && was > TELL && rem(s) <= TELL) fx('oonawa_tell', s.qb[0] === 5 || s.side[1] === s.qb[0] ? 480 : 60, BOXY - 60, s.q[0], s.qb[0]);
  const hot = s.ph < WIN || s.ph > 1 - WIN;
  if (hot) {
    // 足が縄より低いまま3フレーム重なったら、引っかかり
    for (const i of s.who)
      if (s.st[i] === 0 && s.b[i].y > footY(s.b[i].x) && ++s.low[i] >= HIT) {
        s.st[i] = 1;
        s.b[i].y = FLOOR;
        s.b[i].vx = s.b[i].vy = 0;
        s.b[i].on = 1;
        s.got.push(i);
      }
  } else {
    for (const i of s.who) s.low[i] = 0;
    if (s.win) {
      s.win = 0;
      if (s.got.length) {
        s.mode = TANGLE;
        s.mk = 0;
        for (const i of s.got) s.fell[i] = s.rlap;
      } else if (s.tk && s.tb >= 0 && s.tb < 4) fx('oonawa_miss', s.b[s.tb].x, s.b[s.tb].y - 86, s.tb);
    }
  }
  if (s.mode === SPIN && s.rk >= s.lim && s.ph > 0.12 && s.ph < 0.4) {
    s.mode = END;
    s.mk = SCORE_AT - 14;
  }
}
/** からまった蛇をほどいて、回し手を入れかえる */
function tangle(s: S, fx: Fx): void {
  s.mk++;
  if (s.mk === TELL_HIT) {
    // 言葉は、蛇の頭と反対の側に1つだけ
    const right = knotSide(s) < 0;
    let far = right ? 0 : BW;
    for (const i of s.got) far = right ? Math.max(far, liftX(s, i)) : Math.min(far, liftX(s, i));
    fx('oonawa_why', far + (right ? 92 : -92), FLOOR - 215, s.tk, s.got.length);
    for (const i of s.got) {
      fx('oonawa_guru', s.b[i].x, FLOOR, i, s.tk);
      if (s.tk === TAME) s.duped[i]++;
      if (live(s) + s.got.length === s.who.length) s.first[i]++;
    }
    if (s.tk && s.tb >= 0 && s.tb < 4) {
      s.pts[s.tb] += s.got.length;
      s.drops[s.tb] += s.got.length;
      fx('oonawa_trick', s.b[s.tb].x, s.b[s.tb].y - 86, s.tb, s.got.length);
    }
    if (live(s) <= 1) {
      s.mode = END;
      return;
    }
  }
  if (s.mk === HOP) {
    // 左が空いていれば左、次は右。2人いっしょなら、立っている側へ
    const g = [...s.got].sort((a, b) => s.b[a].x - s.b[b].x || a - b);
    for (const i of g) s.from[i] = liftX(s, i);
    for (const i of g) {
      const at = s.side[0] < 0 ? 0 : 1;
      s.side[at] = i;
      s.fromY[i] = FLOOR - LIFT;
      s.cd[i] = 0;
      s.st[i] = 2;
      s.b[i].stun = 0;
      s.b[i].on = 1;
      fx('oonawa_swap', POST[at], BOXY, i, at);
    }
    s.q = [0, 0];
    s.qb = [-1, -1];
    // 回し手になったのに、何もできずに終わる、を無くす
    s.lim = Math.max(s.lim, s.rk + 170);
  }
  if (s.mk > HOP) for (const i of s.got) hopTo(s, i, POST[s.side[0] === i ? 0 : 1], BOXY, (s.mk - HOP) / 26);
  if (s.mk >= HOP + 26) {
    s.got = [];
    s.T = Math.min(T0, s.T * 1.25);
    spin(s, 4);
  }
}
/** 弧を描いて、ぴょんと移る */
function hopTo(s: S, i: number, x: number, y: number, k: number): void {
  const b = s.b[i];
  const u = clamp(k, 0, 1);
  b.x = lerp(s.from[i], x, u);
  b.y = lerp(s.fromY[i], y, u) - 4 * u * (1 - u) * 90;
  b.vx = b.vy = 0;
  b.on = u >= 1 ? 1 : 0;
  b.face = x < MID ? 1 : -1;
}
const TELL_HIT = 14;
function step(s: S, pads: Pads, fx: Fx): void {
  s.k++;
  s.rk++;
  if (s.mode === SPIN) turn(s, fx);
  else if (s.mode === TANGLE) tangle(s, fx);
  else if (s.mode === END) {
    s.mk++;
    if (s.mk === SCORE_AT) {
      let nth = 0; // 点の字が重ならないように、段を分ける
      for (const i of s.who) {
        const mine = s.fell[i] || 9999;
        let up = 0;
        for (const j of s.who) if ((s.fell[j] || 9999) > mine) up++;
        s.gain[i] = s.who.length - 1 - up;
        s.pts[i] += s.gain[i];
        if (!up) s.tops[i]++;
        const held = s.got.includes(i);
        fx('oonawa_pt', held ? liftX(s, i) : s.b[i].x, held ? FLOOR - LIFT + 30 : s.st[i] === 2 ? BOXY - 118 : FLOOR + 44 + (nth++ % 2) * 32, i, s.gain[i]);
      }
      fx('oonawa_win', MID, 200, live(s));
    }
    if (s.mk >= SCORE_AT + 76 && !s.last) {
      for (const i of s.who) {
        s.from[i] = s.got.includes(i) ? liftX(s, i) : s.b[i].x;
        s.fromY[i] = s.got.includes(i) ? FLOOR - LIFT : s.b[i].y;
      }
      s.round++;
      s.mode = SET;
      s.mk = 0;
      for (const i of s.who) s.st[i] = 2;
      s.got = [];
      fx('oonawa_round', MID, 200, s.round);
    }
  } else {
    s.mk++;
    for (const i of s.who) {
      hopTo(s, i, slot(s, i), FLOOR, (s.mk - 8) / 32);
      if (s.mk === 40) s.st[i] = 0;
    }
    if (s.mk >= 44) startRound(s);
  }

  for (const i of s.who) {
    const b = s.b[i];
    if (s.call[i] > 0) s.call[i]--;
    if (s.st[i] === 2) {
      // 回し手。◀=ため ▶=はや
      if (s.side[0] !== i && s.side[1] !== i) continue;
      const p = pads[i].pressed;
      if (s.mode === SPIN && s.cd[i] === 0 && p & (BTN.LEFT | BTN.RIGHT) && book(s, p & BTN.LEFT ? TAME : HAYA, i)) {
        s.cd[i] = 3;
        fx('oonawa_use', b.x, b.y - 86, i);
      }
      if (p & BTN.A && s.call[i] === 0) {
        s.call[i] = 26;
        fx('oonawa_call', b.x, b.y - 84, i);
      }
      continue;
    }
    if (s.st[i] === 1 || s.mode === SET) continue;
    // 跳ぶ高さは、押す長さで変わらない(軽く触れても、ちゃんと跳ぶ)。着地の後は少しだけ跳べない
    const p = pads[i];
    if (s.lag[i] > 0) s.lag[i]--;
    // 着地の直後に押した分は、預かっておいて、跳べるようになった所で跳ぶ
    const wait = s.lag[i] > 0;
    const buf = p.pressed & BTN.A ? 9 : b.buf;
    b.buf = wait ? 0 : buf;
    const hop = drive(b, { ...p, pressed: !wait && buf > 0 ? BTN.A : 0, held: p.held | BTN.A }, FEEL_NAWA);
    if (wait) b.buf = Math.max(0, buf - 1);
    if (hop) fx('oonawa_hop', b.x, b.y, i);
    if (move(b, FLOOR, [], MID - REACH, MID + REACH)) {
      s.lag[i] = LAG;
      fx('oonawa_land', b.x, b.y, i);
    }
  }
  if (s.mode !== SET)
    for (const i of s.who) for (const j of s.who) if (i < j && s.st[i] !== 2 && s.st[j] !== 2) {
      const a = s.b[i];
      const b = s.b[j];
      if (push(a, b, s.st[i] === 1 ? 0 : s.st[j] === 1 ? 1 : 0.5)) {
        a.x = clamp(a.x, MID - REACH + a.w / 2, MID + REACH - a.w / 2);
        b.x = clamp(b.x, MID - REACH + b.w / 2, MID + REACH - b.w / 2);
      }
    }
}
function result(s: S): Outcome | null {
  if (s.mode !== END || !s.last || s.mk < SCORE_AT + 84) return null;
  return { rank: rankBy(s.who, s.pts), score: [0, 1, 2, 3].map((i) => (s.who.includes(i) ? s.pts[i] : 0)) };
}

/** 縄が足もとに来る時を、周の頭で見積もって跳ぶ。仕掛けにだまされると、いつもの拍で跳んでしまう */
function bot(s: S, i: number, m: any, r: () => number, lv: number): number {
  const b = s.b[i];
  const key = s.lap;
  if (s.st[i] === 2) {
    if (s.mode !== SPIN) m.lap = -1;
    if (s.mode !== SPIN || (s.side[0] !== i && s.side[1] !== i)) return 0;
    if (m.lap !== key) {
      m.lap = key;
      m.at = s.cd[i] === 0 && r() < byLv(lv, [0.35, 0.5, 0.65]) ? s.k + 8 + Math.floor(r() * 26) : 0;
      m.dir = r() < 0.55 ? 'L' : 'R';
      m.yell = r() < 0.2 ? s.k + 10 + Math.floor(r() * 30) : 0;
    }
    if (m.at && s.k >= m.at && s.k < m.at + 5) return word(m.dir);
    return m.yell && s.k >= m.yell && s.k < m.yell + 5 ? word('A') : 0;
  }
  if (s.st[i] === 1 || s.mode === SET) return 0;
  const x = ago<number>(m, 'x', b.x, byLv(lv, [22, 16, 12]));
  if (m.aim === undefined || s.k >= m.next) {
    m.aim = MID + (r() - 0.5) * byLv(lv, [230, 170, 110]);
    m.next = s.k + 50 + Math.floor(r() * 80);
  }
  let w = Math.abs(x - m.aim) < 14 ? '' : x < m.aim ? 'R' : 'L';
  if (s.mode !== SPIN) {
    m.lap = -1;
    return w ? word(w) : 0;
  }
  const left = rem(s) + s.wait;
  if (m.lap !== key) {
    m.lap = key;
    const fast = (T0 - s.T) / (T0 - T1);
    const wide = byLv(lv, [12.8, 11, 9.7]) * (1 + fast * 0.6);
    const fool = s.kind !== 0 && r() < byLv(lv, [0.42, 0.3, 0.2]);
    const want = fool ? (s.kind === TAME ? left - 26 : left + s.T - lapLen(s.T, HAYA)) : left;
    m.jump = s.k + Math.round(want - 16 + (r() + r() - 1) * wide * (s.kind ? 1.15 : 1));
    m.did = 0;
    m.again = fool && r() < byLv(lv, [0.1, 0.3, 0.5]) ? 1 : 0;
  }
  if (left < 16) w = '';
  let hit = false;
  if (!m.did && s.k >= m.jump) {
    m.did = s.k;
    hit = true;
  } else if (m.did && s.k < m.did + 4) hit = true;
  else if (m.again && b.on && s.lag[i] === 0 && left < 14 && s.k > m.did + 12) hit = true; // だまされたと気づいて、あわてて跳び直す
  return (w ? word(w) : 0) | (hit ? word('A') : 0);
}

function awards(s: S): Award[] {
  const out: Award[] = [];
  const give = (who: number, name: string, why: string): void => void (who >= 0 && !out.some((a) => a.who === who || a.name === name) && out.push({ who, name, why }));
  for (const i of s.who) {
    if (s.drops[i] >= 2) give(i, 'なわの鬼', `回し手になって${s.drops[i]}人ひっかけた`);
    else if (s.tops[i] === s.round + 1) give(i, '足にバネ', '全部、最後まで跳びきった');
    else if (s.duped[i] >= 2) give(i, '早とちり', 'ためた縄に、2度もだまされた');
    else if (s.first[i] === s.round + 1) give(i, '蛇のお気に入り', '毎回、まっ先に巻かれた');
    else if (s.duped[i]) give(i, 'フライング', 'ためた縄の、ずっと手前で跳んだ');
  }
  return out;
}

registerStall<S>({
  id: 'oonawa', name: '大なわ', how: '縄を跳ぶ。引っかかったら、回してだます', ctl: 'move', music: 'mini_fast',
  demo: { seed: 283, from: 270, len: 420 },
  // 回し手になると、ジャンプのボタンは、かけ声になる。仕掛けが使えるときは ◀▶ を光らせる
  btnOf: (s, me) => (s.st[me] === 2 && s.side.includes(me) ? { A: 'かけ声' } : {}),
  hot: (s, me) => (s.mode === SPIN && s.st[me] === 2 && s.side.includes(me) && s.cd[me] === 0 ? BTN.LEFT | BTN.RIGHT : 0),
  init, step, result, bot, draw, onFx, awards, icon,
});
