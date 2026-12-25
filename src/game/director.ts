// 進行役。1フレームに1回、全員の入力を受け取って、盤面を進める。決定論
import { clamp, dsin } from '../core/dmath.ts';
import { NO_PAD, makePad } from '../core/pad.ts';
import { rnd, rndInt } from '../core/state.ts';
import { BTN, BW, SEATS } from '../core/types.ts';
import type { Cue, Fx, Look, Pad, Sim } from '../core/types.ts';
import { STALLS, stallOf } from '../stalls/index.ts';
import { drive, move, newBody, push, stomp } from '../stalls/phys.ts';
import { NAMES, PICK, POINTS, awake, cleanName, seated } from './world.ts';
import type { Cup, LobbyScene, PlayScene, Req, ResultScene, Scene, World } from './world.ts';

export const WIPE_MID = 16;
export const WIPE_END = 34;
export const COUNT = 34; // 3・2・1 の1つぶん
export const HOW_MAX = 60 * 11;
export const RESULT_MAX = 60 * 11;
export const CHOOSE_MAX = 60 * 12;
export const TIE_MAX = 60 * 18;
/** 道連れ札を伏せたあと、次へ進むまで */
export const TIE_OPEN = 80;
/** 結果の画面: 順位の発表が済む所。道連れの札があれば、そのあとに開いて見せる */
export const TIE_AT = 150;
export const readyAt = (s: ResultScene): number => (s.tie.some((x) => x > 0) || s.sel ? TIE_AT + 170 : 110);
export const LENS = [3, 5, 7];
/** 待合室の床と板 */
export const YARD = { floor: 574, plats: [{ x: 40, y: 486, w: 120 }, { x: 380, y: 486, w: 120 }, { x: 205, y: 412, w: 130 }] };

/** 遊び始めの盤面。親が作る */
export function newWorld(seed: number, name = '', look: Look = { hat: 0, color: 0 }): World {
  const w: World = {
    f: 0, rng: seed >>> 0 || 1, p: [0, 0, 0, 0], at: [-1, -1, -1, -1],
    seats: NAMES.map((n) => ({ on: 0, name: n, look: { hat: 0, color: 0 }, away: 0, lv: 1 })),
    cpu: 3, len: 5, scene: lobby(), n: 0, wipe: null, cup: null, last: [],
  };
  sit(w, 0, name, look);
  return w;
}
function lobby(): LobbyScene {
  return { t: 'lobby', k: 0, b: [0, 1, 2, 3].map((i) => newBody(105 + i * 110, YARD.floor)), ball: { x: 270, y: 380, vx: 0.6, vy: 0 } };
}

// ───────── 席 ─────────
/** 人の居ない席に、決めた数だけ機械を入れる */
function fill(w: World): void {
  const men = w.seats.filter((s) => s.on === 1).length;
  let n = Math.max(men < 2 ? 2 - men : 0, Math.min(SEATS - men, w.cpu));
  w.seats.forEach((s, i) => {
    if (s.on === 1) return;
    s.on = n-- > 0 ? 2 : 0;
    s.name = NAMES[i];
    s.look = { hat: 0, color: 0 };
    s.away = 0;
    s.lv = ([1, 2, 0, 1] as const)[i];
  });
}
function sit(w: World, net: number, name: string | undefined, look?: Look): void {
  let i = w.at[net];
  if (i < 0) {
    // 大会の途中なら、機械の席を引きつぐ
    const free = (j: number): boolean => w.seats[j].on !== 1 && !w.at.includes(j);
    const order = [net, 0, 1, 2, 3];
    i = order.find((j) => free(j) && w.seats[j].on === 2) ?? order.find(free) ?? -1;
    if (i < 0) return;
    w.at[net] = i;
  }
  const s = w.seats[i];
  s.on = 1;
  s.away = 0;
  s.name = cleanName(name, NAMES[i]);
  s.look = tidyLook(look);
  if (w.scene.t === 'lobby' || w.scene.t === 'list') fill(w);
}
const tidyLook = (l: Look | undefined): Look => ({ hat: Math.max(0, Math.min(HATS_N - 1, Math.floor(Number(l?.hat) || 0))), color: 0 });
function order(w: World, c: Cue, fx: Fx): void {
  const i = w.at[c.seat];
  if (c.kind === 'join' || (c.kind === 'back' && i < 0)) {
    const back = i >= 0 && w.seats[i].away;
    sit(w, c.seat, c.name, c.look);
    if (w.at[c.seat] >= 0) fx(back ? 'sys_back' : 'sys_join', 0, 0, w.at[c.seat]);
  } else if (i < 0) return;
  else if (c.kind === 'back') {
    if (w.seats[i].away) fx('sys_back', 0, 0, i);
    w.seats[i].away = 0;
  } else if (c.kind === 'name') {
    w.seats[i].name = cleanName(c.name, w.seats[i].name);
    if (c.look) w.seats[i].look = tidyLook(c.look);
  } else if (c.kind === 'leave' && (w.scene.t === 'lobby' || w.scene.t === 'list')) {
    // 待合室なら、席を空ける
    w.seats[i].on = 0;
    w.at[c.seat] = -1;
    fill(w);
    fx('sys_leave', 0, 0, i);
  } else if (c.kind === 'leave' || c.kind === 'away') {
    if (!w.seats[i].away) fx(c.kind === 'leave' ? 'sys_leave' : 'sys_away', 0, 0, i);
    w.seats[i].away = c.kind === 'leave' ? 2 : 1; // 遊んでいる途中は、機械が代わる。戻れば続きから
  }
}
/** 待合室へ戻ったとき、いない人の席を片付ける */
function tidy(w: World): void {
  w.at.forEach((i, net) => {
    if (i < 0 || w.seats[i].away !== 2) return;
    w.seats[i].on = 0;
    w.at[net] = -1;
  });
  fill(w);
}

// ───────── 場面 ─────────
export function go(w: World, to: Req): void {
  if (!w.wipe) w.wipe = { k: 0, to };
}
function make(w: World, r: Req): Scene {
  switch (r.t) {
    case 'lobby':
      w.cup = null;
      tidy(w);
      return lobby();
    case 'list':
      tidy(w);
      return { t: 'list', k: 0 };
    case 'how':
      if (r.cup) {
        // 前の大会の点は、幕が閉じきるまで表彰に出ている。ここで新しくする
        w.cup = { n: Math.min(w.len, Math.max(1, STALLS.length)), no: 0, done: [], pt: [0, 0, 0, 0], tie: [-1, -1, -1, -1], hist: [] };
        tidy(w);
      }
      return { t: 'how', id: r.id, k: 0, ready: [0, 0, 0, 0] };
    case 'play': {
      const d = stallOf(r.id)!;
      const who = seated(w);
      return { t: 'play', id: r.id, k: 0, ph: 'count', who, m: d.init({ who: [...who], seed: rndInt(w, 1 << 30), last: isLast(w.cup) }), res: null, mem: [{}, {}, {}, {}] };
    }
    case 'choose': return { t: 'choose', k: 0, who: lowest(w), cards: deal(w, 3), got: -1 };
    case 'tie': return { t: 'tie', id: r.id, k: 0, sel: [-1, -1, -1, -1], open: 0 };
    default: return { t: 'final', k: 0, rank: rankPt(w), ready: [0, 0, 0, 0] };
  }
}
export const isLast = (c: Cup | null): boolean => !!c && c.no === c.n - 1;
/** 大会の順位 */
export function rankPt(w: World): number[] {
  const pt = w.cup?.pt ?? [0, 0, 0, 0];
  const who = seated(w);
  return pt.map((p, i) => (who.includes(i) ? who.filter((j) => pt[j] > p).length : -1));
}
/** 次の屋台を選ぶ人。いちばん点の低い人(人がいれば、人の中から) */
function lowest(w: World): number {
  const pt = w.cup!.pt;
  const men = seated(w).filter((i) => awake(w, i));
  const from = men.length ? men : seated(w);
  const lo = Math.min(...from.map((i) => pt[i]));
  const tie = from.filter((i) => pt[i] === lo); // 同点なら、くじ
  return tie[rndInt(w, tie.length)];
}
/** 屋台の札を n 枚配る。まだ遊んでいない物から、操作の種類が偏らないように */
function deal(w: World, n: number): string[] {
  const done = w.cup?.done ?? [];
  const tag = (id: string): number => (stallOf(id)!.ctl === 'touch' ? 1 : 0);
  const pool = STALLS.filter((d) => !done.includes(d.id)).map((d) => ({ id: d.id, k: rnd(w) + (w.last.includes(d.id) ? 0.6 : 0) }));
  if (pool.length < n) for (const d of STALLS) if (!pool.some((q) => q.id === d.id) && done.at(-1) !== d.id) pool.push({ id: d.id, k: 1 + rnd(w) });
  pool.sort((a, b) => a.k - b.k || (a.id < b.id ? -1 : 1));
  const out = pool.slice(0, n).map((q) => q.id);
  // 3枚とも同じ種類なら、1枚は別の種類にする
  if (n > 1 && out.every((id) => tag(id) === tag(out[0]))) {
    const other = pool.slice(n).find((q) => tag(q.id) !== tag(out[0]));
    if (other) out[n - 1] = other.id;
  }
  return out;
}
function startCup(w: World): void {
  // 1軒目は、すぐに声が出る物から。いま遊んだばかりの屋台は続けない
  const warm = STALLS.filter((d) => WARM.includes(d.id) && d.id !== w.last[0]);
  const from = warm.length ? warm : STALLS;
  go(w, { t: 'how', id: from[rndInt(w, from.length)].id, cup: true });
}
/** 1軒目に向く屋台 */
const WARM = ['oonawa', 'taiko', 'hanabi'];

// ───────── 1フレーム ─────────
const FROZEN: Pad[] = [NO_PAD, NO_PAD, NO_PAD, NO_PAD];
function step(w: World, raw: readonly number[], fx: Fx, cues: readonly Cue[]): void {
  w.f++;
  for (const c of cues) order(w, c, fx);
  // 通信の席 → 主役の席
  const now = [0, 0, 0, 0];
  w.at.forEach((i, net) => {
    if (i >= 0 && awake(w, i)) now[i] = raw[net] | 0;
  });
  const s = w.scene;
  if (s.t === 'play' && s.ph === 'play') {
    const d = stallOf(s.id)!;
    for (const i of s.who) if (!awake(w, i)) now[i] = d.bot(s.m, i, s.mem[i], () => rnd(w), w.seats[i].on === 2 ? w.seats[i].lv : 1) | 0;
  }
  let pads = now.map((x, i) => makePad(x, w.p[i]));
  w.p = now;
  if (w.at[0] >= 0 && pads[w.at[0]].pick === PICK.ABORT && s.t !== 'lobby') {
    // 幕の途中で押しても、取り消さない。閉じる前なら行き先を替え、開くところなら、開いてからもう一度閉じる
    if (w.wipe) w.wipe.to = { t: 'lobby' };
    else go(w, { t: 'lobby' });
  }
  if (w.wipe) {
    const k = ++w.wipe.k;
    if (k === WIPE_MID) {
      w.scene = make(w, w.wipe.to);
      w.n++;
    }
    if (k >= WIPE_END) w.wipe = w.wipe.to.t === 'lobby' && w.scene.t !== 'lobby' ? { k: 0, to: w.wipe.to } : null;
    if (k < WIPE_MID + 6) return;
    if (k < WIPE_MID + 10) pads = FROZEN;
  }
  const q = w.scene;
  q.k++;
  switch (q.t) {
    case 'lobby': stepLobby(w, q, pads, fx); break;
    case 'list':
      for (const i of seated(w)) {
        const n = pads[i].pick;
        if (n === null || w.wipe) continue;
        if (n === PICK.BACK) go(w, { t: 'lobby' }), fx('ui_back');
        else if (STALLS[n - PICK.ITEM]) go(w, { t: 'how', id: STALLS[n - PICK.ITEM].id }), fx('ui_ok');
      }
      break;
    case 'how': {
      const n = answer(w, q.ready, pads, true, fx);
      if (!w.wipe && (n || q.k > HOW_MAX)) go(w, { t: 'play', id: q.id });
      break;
    }
    case 'play': stepPlay(w, q, pads, fx); break;
    case 'result': {
      if (q.k === 24) fx('sys_rank');
      if (q.sel && q.k === TIE_AT) fx('sys_tie');
      const n = answer(w, q.ready, pads, q.k > readyAt(q), fx);
      if (!w.wipe && (n || q.k > RESULT_MAX + readyAt(q))) next(w);
      break;
    }
    case 'choose': {
      const p = pads[q.who];
      if (q.got < 0) {
        const n = p.pick === null ? -1 : p.pick - PICK.ITEM;
        if (n >= 0 && n < q.cards.length) q.got = n;
        else if ((!awake(w, q.who) && q.k > 110) || q.k > CHOOSE_MAX) q.got = rndInt(w, q.cards.length);
        if (q.got >= 0) (q.k = 0), fx('sys_card');
      } else if (q.k === 50) {
        const id = q.cards[q.got];
        go(w, isLast(w.cup) && leaders(w).length < seated(w).length ? { t: 'tie', id } : { t: 'how', id });
      }
      break;
    }
    case 'tie': {
      const top = leaders(w);
      const men = seated(w).filter((i) => !top.includes(i));
      if (!q.open) {
        for (const i of men) {
          const n = pads[i].pick === null ? -1 : pads[i].pick! - PICK.ITEM;
          if (n >= 0 && n < SEATS && n !== i && w.seats[n].on) q.sel[i] = n;
          else if (q.sel[i] < 0 && ((!awake(w, i) && q.k > 60 + i * 40) || q.k > TIE_MAX)) q.sel[i] = guess(w, i);
        }
        if (men.every((i) => q.sel[i] >= 0) && q.k > 60) {
          q.open = 1;
          q.k = 0;
          w.cup!.tie = [...q.sel];
          fx('sys_card');
        }
      } else if (q.k > TIE_OPEN) go(w, { t: 'how', id: q.id });
      break;
    }
    default: {
      if (q.k === 60) fx('sys_final');
      // もう一回・部屋へ。最初に押した人で決まる
      for (const i of seated(w)) {
        const n = pads[i].pick;
        if (n === null || w.wipe || q.k < 300) continue;
        if (n === PICK.START) startCup(w), fx('ui_ok');
        else if (n === PICK.BACK) go(w, { t: 'lobby' }), fx('ui_back');
      }
    }
  }
}
/** 1位の人たち */
export function leaders(w: World): number[] {
  const pt = w.cup!.pt;
  const who = seated(w);
  const hi = Math.max(...who.map((i) => pt[i]));
  return who.filter((i) => pt[i] === hi);
}
/** 機械が、だれの道連れになるか。いま強い人に乗りやすい */
function guess(w: World, me: number): number {
  const pt = w.cup!.pt;
  const list = seated(w).filter((i) => i !== me).map((i) => ({ i, k: pt[i] + rnd(w) * 5 }));
  return list.sort((a, b) => b.k - a.k)[0].i;
}
/** 人が全員「いいよ」を押したか */
function answer(w: World, ready: number[], pads: readonly Pad[], open: boolean, fx: Fx): boolean {
  let men = 0;
  let ok = 0;
  for (const i of seated(w)) {
    if (!awake(w, i)) {
      ready[i] = 1;
      continue;
    }
    men++;
    const p = pads[i];
    if (open && !ready[i] && (p.tap || p.pick !== null || p.pressed & BTN.A)) {
      ready[i] = 1;
      fx('ui_ok', 0, 0, i);
    }
    ok += ready[i];
  }
  return men > 0 && ok === men;
}
function stepPlay(w: World, s: PlayScene, pads: Pad[], fx: Fx): void {
  const d = stallOf(s.id)!;
  if (s.ph === 'count') {
    if (s.k % COUNT === 1 && s.k < COUNT * 3) fx('sys_count', 0, 0, 3 - Math.floor(s.k / COUNT));
    if (s.k >= COUNT * 3) {
      s.ph = 'play';
      s.k = 0;
      fx('sys_go');
    }
  } else if (s.ph === 'play') {
    // 出ていない席の入力は渡さない
    d.step(s.m, pads.map((p, i) => (s.who.includes(i) ? p : NO_PAD)), fx);
    const r = d.result(s.m);
    if (r) {
      s.res = r;
      s.ph = 'end';
      s.k = 0;
      fx('sys_stop');
    }
  } else if (s.k === 46) finish(w, s);
}
/** 屋台の結果を、大会の点に替える */
function finish(w: World, s: PlayScene): void {
  const d = stallOf(s.id)!;
  const r = s.res!;
  const pts = POINTS[s.who.length] ?? POINTS[4];
  const c = w.cup;
  const mul = isLast(c) ? 2 : 1;
  const gain = r.rank.map((k) => (k >= 0 ? (pts[k] ?? 0) * mul : 0));
  const tie = [0, 0, 0, 0];
  let sel: number[] | null = null;
  if (c) {
    if (isLast(c) && c.tie.some((j) => j >= 0)) {
      sel = [...c.tie];
      sel.forEach((j, i) => (tie[i] = j >= 0 ? gain[j] : 0));
    }
    for (let i = 0; i < SEATS; i++) c.pt[i] += gain[i] + tie[i];
    c.done.push(s.id);
    c.hist.push({ id: s.id, rank: [...r.rank], gain: gain.map((g, i) => g + tie[i]) });
  }
  w.last = [s.id, ...w.last].slice(0, 3);
  const aw = (d.awards?.(s.m, r) ?? []).filter((a, n, l) => l.findIndex((b) => b.who === a.who) === n);
  const res: ResultScene = { t: 'result', id: s.id, k: 0, who: s.who, rank: r.rank, score: r.score, gain, tie, sel, awards: aw, ready: [0, 0, 0, 0] };
  w.scene = res;
  w.n++;
}
function next(w: World): void {
  const c = w.cup;
  if (!c) return go(w, { t: 'list' });
  if (++c.no >= c.n) return go(w, { t: 'final' });
  go(w, { t: 'choose' });
}

// ───────── 待合室 ─────────
function stepLobby(w: World, s: LobbyScene, pads: Pad[], fx: Fx): void {
  const host = w.at[0];
  for (const i of seated(w)) {
    const n = pads[i].pick;
    if (n === null || w.wipe) continue;
    if (n >= PICK.SEAT && n < PICK.SEAT + SEATS) change(w, i, n - PICK.SEAT, fx);
    else if (i !== host) continue;
    else if (n === PICK.START) startCup(w), fx('sys_start');
    else if (n === PICK.LIST) go(w, { t: 'list' }), fx('ui_ok');
    else if (n === PICK.LEN) (w.len = LENS[(LENS.indexOf(w.len) + 1) % LENS.length]), fx('ui_move');
    else if (n === PICK.CPU) {
      const men = w.seats.filter((q) => q.on === 1).length;
      const lo = men < 2 ? 2 - men : 0;
      const cur = w.seats.filter((q) => q.on === 2).length;
      w.cpu = cur >= SEATS - men ? lo : cur + 1;
      fill(w);
      fx('ui_move');
    }
  }
  // 遊び場。跳ねて、乗って、まりを蹴る
  const who = seated(w);
  for (const i of who) {
    const b = s.b[i];
    let p = pads[i];
    if (!awake(w, i)) {
      // 機械は、気ままに歩く
      const t = w.f + i * 97;
      const go = dsin(t * 0.011) + dsin(t * 0.027 + i);
      const hop = t % (150 + i * 31) < 8;
      p = { ...NO_PAD, x: go > 0.7 ? 1 : go < -0.7 ? -1 : 0, held: hop ? BTN.A : 0, pressed: t % (150 + i * 31) === 0 ? BTN.A : 0 };
    }
    if (drive(b, p)) fx('yard_hop', b.x, b.y, i);
  }
  for (const i of who) {
    const b = s.b[i];
    for (const j of who)
      if (i !== j && stomp(b, s.b[j])) {
        b.vy = pads[i].held & BTN.A ? -10.6 : -7;
        b.y = s.b[j].y - s.b[j].h;
        fx('yard_step', b.x, b.y, i, j);
      }
    if (move(b, YARD.floor, YARD.plats)) fx('yard_land', b.x, b.y, i);
  }
  for (const i of who) for (const j of who) if (i < j) push(s.b[i], s.b[j]);
  const q = s.ball;
  q.vy = Math.min(9, q.vy + 0.28);
  q.x += q.vx;
  q.y += q.vy;
  q.vx *= 0.995;
  if (q.x < 16 || q.x > BW - 16) (q.x = clamp(q.x, 16, BW - 16)), (q.vx = -q.vx * 0.8);
  if (q.y > YARD.floor - 16) {
    q.y = YARD.floor - 16;
    if (q.vy > 1.2) fx('yard_ball', q.x, q.y);
    q.vy = q.vy > 1 ? -q.vy * 0.72 : 0;
  }
  if (q.y < 330) (q.y = 330), (q.vy = Math.abs(q.vy) * 0.5);
  for (const i of who) {
    const b = s.b[i];
    if (Math.abs(q.x - b.x) < 32 && q.y > b.y - b.h - 14 && q.y < b.y + 8) {
      q.vx = clamp((q.x - b.x) * 0.16 + b.vx * 1.1, -8, 8);
      q.vy = Math.min(q.vy, -5.5 - Math.abs(b.vx) * 0.5);
      fx('yard_kick', q.x, q.y, i);
    }
  }
}
/** 札を押した: 空きか機械なら、その主役に替わる(自分の札は、画面の側で名前とかぶり物の紙を開く) */
function change(w: World, me: number, to: number, fx: Fx): void {
  if (to === me || w.seats[to].on === 1) return;
  const a = w.seats[me];
  const plain = a.name === NAMES[me];
  w.seats[to] = { ...a, name: plain ? NAMES[to] : a.name };
  w.seats[me] = { on: 0, name: NAMES[me], look: { hat: 0, color: 0 }, away: 0, lv: 1 };
  w.at = w.at.map((i) => (i === me ? to : i));
  // 押している指もついていく。残すと、次のフレームで「自分の札を押した」と数えて、かぶり物まで替わる
  w.p[to] = w.p[me];
  w.p[me] = 0;
  fill(w);
  fx('ui_ok', 0, 0, to);
}
/** かぶり物の数(art/hero.ts の HATS と同じ) */
export const HATS_N = 20;

export const director: Sim<World> = { step };
