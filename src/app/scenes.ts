// 屋台の外の画面(待合室・一覧・遊び方・結果・次の屋台えらび・道連れ札・表彰)を描く。盤面は書き換えない。
// 押せる物は ui.button が登録する。押した結果は、番号(PICK)としてゲームへ送るか、この端末だけの用事(App の関数)になる。
import { SEAT_COL, drawFace } from '../art/hero.ts';
import type { HeroAct, HeroMood } from '../art/hero.ts';
import { PAL, bake, fade, pattern, whenLost } from '../art/ink.ts';
import { bow, medal, panel, stamp, text, textWidth, wrapText } from '../art/ui.ts';
import { clamp, lerp, smooth } from '../core/dmath.ts';
import { BH, BW } from '../core/types.ts';
import type { Seat, View } from '../core/types.ts';
import { HOW_MAX, RESULT_MAX, TIE_AT, YARD, isLast, leaders, rankPt, readyAt } from '../game/director.ts';
import { PICK, awake, seated } from '../game/world.ts';
import type { ChooseScene, FinalScene, HowScene, ListScene, LobbyScene, ResultScene, TieScene, World } from '../game/world.ts';
import { STALLS, fmtScore, stallOf } from '../stalls/index.ts';
import { actor, drawPops, fair, hero, mark, shade } from '../stalls/kit.ts';
import type { Demo } from './demo.ts';
import { chip, head, tick } from './ui.ts';
import type { C2D, Ui } from './ui.ts';

export interface App {
  ui: Ui;
  v: View;
  w: World;
  prev: World;
  /** 自分の主役の席 */
  me: Seat | -1;
  /** 自分が親か */
  host: boolean;
  /** 通信なしの1人用か */
  solo: boolean;
  digits: string;
  demo: Demo | null;
  /** 横持ちか */
  wide: boolean;
  /** 親が、ほかの人の札を押した */
  seat(i: number): void;
  pick(n: number): void;
  open(what: 'qr' | 'menu' | 'me'): void;
}

// ───────── 共通 ─────────
const INK = PAL.paperL;
let mat: HTMLCanvasElement | null = null;
let matPx = 0;
whenLost(() => (mat = null));
/** 静かな地。藍に麻の葉、上に幕 */
export function ground(v: View): void {
  const px = Math.min(2.5, Math.max(1, v.px));
  if (!mat || Math.abs(matPx - px) > 0.01) {
    matPx = px;
    mat = bake(BW, BH, px, (c) => {
      const g = c.createLinearGradient(0, 0, 0, BH);
      g.addColorStop(0, '#2a2552');
      g.addColorStop(1, '#1a1838');
      c.fillStyle = g;
      c.fillRect(0, 0, BW, BH);
      c.fillStyle = pattern(c, 'asanoha', fade(PAL.paperL, 0.06), 1.5);
      c.fillRect(0, 0, BW, BH);
      for (let i = 0; i < 9; i++) {
        c.fillStyle = i % 2 ? PAL.paper : PAL.michi;
        c.beginPath();
        c.moveTo(i * 60, 0);
        c.lineTo(i * 60 + 60, 0);
        c.lineTo(i * 60 + 60, 7);
        c.quadraticCurveTo(i * 60 + 30, 17, i * 60, 7);
        c.fill();
      }
    });
  }
  v.c.drawImage(mat, 0, 0, BW, BH);
}
const nameOf = (w: World, i: number): string => w.seats[i].name;
const label = (c: C2D, s: string, x: number, y: number, size: number, o: { color?: string; align?: 'left' | 'center' | 'right'; max?: number; alpha?: number; font?: 'head' | 'body'; stroke?: string } = {}): number =>
  text(c, s, x, y, { size, base: 'middle', align: o.align ?? 'center', color: o.color ?? INK, max: o.max, alpha: o.alpha, font: o.font, weight: 800, stroke: o.stroke, strokeW: o.stroke ? size * 0.16 : undefined });
/** 残り時間の細い帯 */
function timeBar(c: C2D, k: number, y: number): void {
  c.fillStyle = fade(PAL.paperL, 0.16);
  c.fillRect(40, y, 460, 6);
  c.fillStyle = PAL.gold;
  c.fillRect(40, y, 460 * clamp(k, 0, 1), 6);
}

// ───────── 待合室 ─────────
export function lobby(a: App, s: LobbyScene, ps: LobbyScene): void {
  const { v, w, ui } = a;
  const c = v.c;
  fair(v, 0.2);
  yard(a, s, ps);
  // 部屋の番号・招く・設定
  panel(c, 10, 10, 236, 50, { kind: 'dark', r: 14 });
  if (a.solo) label(c, '1人でためす', 128, 36, 24, { font: 'head', max: 210 });
  else {
    label(c, '部屋', 26, 36, 18, { align: 'left', color: PAL.goldL });
    label(c, a.digits.split('').join(' ') || '…', 150, 36, 34, { font: 'head', max: 150 });
  }
  if (!a.solo) ui.button(c, 'qr', 'QRで招く', 262, 10, 164, 46, () => a.open('qr'), { color: PAL.michi, dark: PAL.michiD, size: 23, hot: a.host && w.seats.filter((q) => q.on === 1).length < 2 });
  ui.button(c, 'menu', '設定', 440, 10, 90, 46, () => a.open('menu'), { size: 21 });
  // 席
  for (let i = 0; i < 4; i++) {
    const q = w.seats[i];
    const x = 10 + i * 131;
    const mine = i === a.me;
    const free = !mine && q.on !== 1;
    const go = mine ? () => a.open('me') : free ? () => a.pick(PICK.SEAT + i) : a.host ? () => a.seat(i) : null;
    const down = go && ui.down('seat' + i) ? 3 : 0;
    if (go) ui.hit('seat' + i, x, 72, 127, 126, go);
    c.save();
    c.translate(0, down);
    panel(c, x + 2, 74, 123, 122, { kind: 'paper', r: 14, alpha: q.on ? 1 : 0.55 });
    if (mine) {
      c.strokeStyle = SEAT_COL[i].base;
      c.lineWidth = 5;
      c.beginPath();
      c.roundRect(x + 4, 76, 119, 118, 12);
      c.stroke();
    }
    chip(c, i, x + 63, 112, 27, { mood: q.away ? 'sleepy' : q.on ? 'happy' : 'normal', off: !q.on });
    label(c, q.on === 1 ? nameOf(w, i) : ['タビ', 'ミチ', 'ヅレ', 'ナサケ'][i], x + 63, 158, 20, { color: PAL.ink, max: 112 });
    label(c, mine ? 'あなた' : q.away ? '席をはずし中' : q.on === 1 ? '参加中' : q.on === 2 ? '機械' : 'あき', x + 63, 181, 15, { color: mine ? PAL.michiD : fade(PAL.ink, 0.65), max: 112 });
    c.restore();
  }
  // 始める
  const men = w.seats.filter((q) => q.on === 1).length;
  const bots = w.seats.filter((q) => q.on === 2).length;
  if (a.host) {
    ui.button(c, 'start', '大会をはじめる', 92, 214, 356, 60, () => a.pick(PICK.START), { color: PAL.michi, dark: PAL.michiD, size: 30, hot: men > 1 || a.solo });
    ui.button(c, 'len', `${Math.min(w.len, STALLS.length)}軒まわる`, 20, 290, 156, 44, () => a.pick(PICK.LEN), { size: 21 });
    ui.button(c, 'cpu', men >= 4 ? '満員' : `機械 ${bots}人`, 192, 290, 156, 44, men >= 4 ? null : () => a.pick(PICK.CPU), { size: 21, off: men >= 4 });
    ui.button(c, 'list', '1軒だけ遊ぶ', 364, 290, 156, 44, () => a.pick(PICK.LIST), { size: 21 });
  } else {
    const h = w.at[0];
    panel(c, 60, 216, 420, 84, { kind: 'dark', r: 14 });
    label(c, `${h >= 0 ? nameOf(w, h) : '親'}が始めるのを待っています`, 270, 244, 22, { max: 396 });
    label(c, `${Math.min(w.len, STALLS.length)}軒まわる${bots ? ` ・ 機械 ${bots}人` : ''} ・ 顔を押すと主役を替えられる`, 270, 276, 16, { color: PAL.goldL, max: 396 });
  }
}
function yard(a: App, s: LobbyScene, ps: LobbyScene): void {
  const { v, w } = a;
  const c = v.c;
  c.fillStyle = '#3a2b45';
  c.fillRect(0, YARD.floor, BW, BH - YARD.floor);
  c.fillStyle = PAL.woodD;
  c.fillRect(0, YARD.floor, BW, 6);
  for (const q of YARD.plats) {
    // 緋もうせんの縁台
    c.fillStyle = PAL.ink;
    c.fillRect(q.x + 10, q.y + 10, 8, Math.min(30, YARD.floor - q.y - 10));
    c.fillRect(q.x + q.w - 18, q.y + 10, 8, Math.min(30, YARD.floor - q.y - 10));
    c.fillStyle = PAL.wood;
    c.fillRect(q.x, q.y + 4, q.w, 10);
    c.fillStyle = PAL.red;
    c.fillRect(q.x - 2, q.y, q.w + 4, 8);
    c.fillStyle = PAL.redD;
    c.fillRect(q.x + 14, q.y + 8, q.w - 28, 12);
  }
  v.parts.draw(c, 'back');
  const list = seated(w);
  for (const i of list) shade(c, s.b[i].x, YARD.floor + 3, 20, 0.22);
  for (const i of list) {
    const b = s.b[i];
    const p = ps.b[i] ?? b;
    actor(v, i, b, p, { mood: w.seats[i].away ? 'sleepy' : 'happy' });
    mark(v, i, lerp(p.x, b.x, v.a), lerp(p.y, b.y, v.a), 80, s.k);
  }
  const x = lerp(ps.ball.x, s.ball.x, v.a);
  const y = lerp(ps.ball.y, s.ball.y, v.a);
  temari(c, x, y, 16, x * 0.05);
  v.parts.draw(c, 'front');
  drawPops(v);
}
function temari(c: C2D, x: number, y: number, r: number, rot: number): void {
  c.save();
  c.translate(x, y);
  c.rotate(rot);
  c.fillStyle = PAL.paperL;
  c.beginPath();
  c.arc(0, 0, r + 2, 0, 7);
  c.fill();
  c.fillStyle = PAL.michi;
  c.beginPath();
  c.arc(0, 0, r, 0, 7);
  c.fill();
  c.lineWidth = 3;
  for (let i = 0; i < 3; i++) {
    c.strokeStyle = [PAL.gold, PAL.zureL, PAL.paperL][i];
    c.beginPath();
    c.ellipse(0, 0, r, r * 0.38, (i * Math.PI) / 3, 0, 7);
    c.stroke();
  }
  c.restore();
}

// ───────── 屋台の一覧 ─────────
export function list(a: App, _s: ListScene): void {
  const { v, ui } = a;
  const c = v.c;
  ground(v);
  head(c, '屋台をえらぶ', 14, { size: 29, w: 330 });
  ui.button(c, 'back', '戻る', 14, 20, 82, 42, () => a.pick(PICK.BACK), { size: 21 });
  const cols = STALLS.length > 9 ? 4 : 3;
  const rows = Math.max(3, Math.ceil(STALLS.length / cols));
  const cw = 520 / cols;
  const ch = Math.min(168, 510 / rows);
  STALLS.forEach((d, i) => {
    const x = 10 + (i % cols) * cw;
    const y = 84 + Math.floor(i / cols) * ch;
    const key = 'st' + i;
    const down = ui.down(key) ? 3 : 0;
    ui.hit(key, x + 4, y + 4, cw - 8, ch - 8, () => a.pick(PICK.ITEM + i));
    panel(c, x + 5, y + 4 + down, cw - 10, ch - 12, { kind: 'paper', r: 14 });
    // 絵の丸と、下の名前が重ならない大きさに
    const r = Math.min(cw * 0.3, (ch - 62) / 2);
    disc(c, x + cw / 2, y + 15 + r + down, r, d.id, v.time);
    label(c, d.name, x + cw / 2, y + ch - 25 + down, cols > 3 ? 18 : 21, { color: PAL.ink, max: cw - 24 });
  });
}
/** 屋台の丸い絵 */
export function disc(c: C2D, x: number, y: number, r: number, id: string, t: number): void {
  c.save();
  c.translate(x, y);
  c.fillStyle = PAL.ink;
  c.beginPath();
  c.arc(0, 0, r + 3, 0, 7);
  c.fill();
  c.fillStyle = PAL.goldL;
  c.beginPath();
  c.arc(0, 0, r, 0, 7);
  c.fill();
  c.save();
  c.clip();
  stallOf(id)?.icon(c, r, t);
  c.restore();
  c.restore();
}

// ───────── 遊び方 ─────────
export function how(a: App, s: HowScene): void {
  const { v, w, ui } = a;
  const c = v.c;
  const d = stallOf(s.id)!;
  ground(v);
  const cup = w.cup;
  head(c, d.name, 12, { size: 32, w: 330 });
  if (cup) {
    label(c, `${cup.no + 1}軒目`, 52, 40, 20, { color: PAL.goldL, max: 84 });
    label(c, isLast(cup) ? '点が2倍!' : `${cup.n}軒中`, 488, 40, isLast(cup) ? 20 : 17, { color: isLast(cup) ? PAL.michiL : fade(INK, 0.7), max: 88 });
  }
  const W = 360;
  const x = 270 - W / 2;
  const y = 76;
  const h = (W * BH) / BW;
  c.fillStyle = PAL.ink;
  c.beginPath();
  c.roundRect(x - 9, y - 9, W + 18, h + 18, 12);
  c.fill();
  c.fillStyle = PAL.paper;
  c.beginPath();
  c.roundRect(x - 6, y - 6, W + 12, h + 12, 10);
  c.fill();
  c.fillStyle = PAL.nightX;
  c.fillRect(x, y, W, h);
  a.demo?.draw(c, x, y, W, v.px);
  // 「見本」の札
  c.save();
  c.translate(x + 2, y + h - 8);
  c.rotate(-0.12);
  c.fillStyle = PAL.michi;
  c.strokeStyle = PAL.paperL;
  c.lineWidth = 3;
  c.beginPath();
  c.roundRect(-34, -17, 68, 34, 6);
  c.fill();
  c.stroke();
  label(c, '見本', 0, 1, 20, { font: 'head' });
  c.restore();
  label(c, d.how, 270, 505, 25, { color: PAL.goldL, max: 516 });
  // いくぞ! と、返事の済んだ人
  const who = seated(w);
  const me = a.me;
  const did = me >= 0 && s.ready[me];
  ui.button(c, 'ready', did ? 'みんなを待つ' : 'いくぞ!', 175, 530, 190, 52, did || me < 0 ? null : () => a.pick(PICK.START), { color: PAL.michi, dark: PAL.michiD, size: did ? 21 : 28, hot: !did, done: !!did });
  const px = [48, 118, 422, 492];
  who.forEach((i, n) => chip(c, i, px[who.length < 3 ? n * 3 : n], 556, 22, { mood: s.ready[i] ? 'happy' : 'normal', off: !s.ready[i], check: !!s.ready[i] }));
  timeBar(c, 1 - s.k / HOW_MAX, 593); // 押さなくても、これが尽きると始まる
}

// ───────── 結果 ─────────
const STEP = [190, 146, 106, 72];
export function result(a: App, s: ResultScene): void {
  const { v, w } = a;
  const c = v.c;
  const d = stallOf(s.id)!;
  ground(v);
  head(c, d.name + ' けっか', 12, { size: 28, w: 380 });
  const base = 420;
  const t = s.k + v.a;
  const n = s.who.length;
  const order = [...s.who];
  order.forEach((i, m) => {
    const x = 270 + (m - (n - 1) / 2) * 128;
    const rk = s.rank[i];
    const up = smooth(clamp((t - 14) / 34, 0, 1));
    const h = 30 + STEP[rk] * up;
    const top = base - h;
    const col = SEAT_COL[i as Seat];
    c.fillStyle = PAL.ink;
    c.fillRect(x - 57, top - 3, 114, h + 6);
    c.fillStyle = rk === 0 ? PAL.gold : PAL.paperD;
    c.fillRect(x - 54, top, 108, h);
    c.fillStyle = rk === 0 ? PAL.goldL : PAL.paperL;
    c.fillRect(x - 54, top, 108, 10);
    if (t > 40) {
      if (rk < 3) medal(c, x, top + 40, 17, (3 - rk) as 1 | 2 | 3);
      else label(c, '4位', x, top + 40, 24, { color: PAL.inkL, font: 'head' });
    }
    label(c, fmtScore(d, s.score[i]), x, base - 14, 19, { color: PAL.ink, max: 100 });
    const act: HeroAct = t < 48 ? 'idle' : rk === 0 ? 'cheer' : rk === n - 1 && n > 1 ? 'sad' : 'idle';
    const mood: HeroMood = t < 48 ? 'normal' : rk === 0 ? 'happy' : rk === n - 1 && n > 1 ? 'scared' : 'normal';
    hero(v, i, x, top, { act, mood, t: v.time + i, scale: 1.7, face: 1 });
    mark(v, i, x, top, 88, 999);
    // もらった点
    if (w.cup && t > 62) {
      const k = clamp((t - 62) / 10, 0, 1);
      c.save();
      c.translate(x, top - 122 + (1 - k) * 14); // 自分の目印(▼)に重ねない
      const z = 0.6 + 0.4 * smooth(k);
      c.scale(z, z);
      label(c, `+${s.gain[i]}`, 0, 0, 30, { font: 'head', color: PAL.goldL, stroke: col.deep });
      c.restore();
    }
    // 「つぎへ」を押した人。まだの人を待っていると分かるように
    if (s.k > readyAt(s) && s.ready[i]) tick(c, x + 40, top + 26, 11);
  });
  if (s.k > readyAt(s)) timeBar(c, 1 - (s.k - readyAt(s)) / RESULT_MAX, 548);
  if (s.sel && t > TIE_AT) ties(a, s, t - TIE_AT);
  else if (t > 90) awards(a, s, t - 90);
  if (w.cup && t > readyAt(s) - 20) standing(a, clamp((t - readyAt(s) + 20) / 16, 0, 1));
}
function awards(a: App, s: ResultScene, t: number): void {
  const c = a.v.c;
  s.awards.slice(0, 3).forEach((q, i) => {
    const k = smooth(clamp((t - i * 12) / 12, 0, 1));
    if (k <= 0) return;
    const y = 434 + i * 38;
    c.save();
    c.globalAlpha *= k;
    c.translate((1 - k) * 30, 0);
    panel(c, 14, y, 512, 34, { kind: 'paper', r: 9 });
    drawFace(c, q.who as Seat, 36, y + 20, 11, 'smug');
    const tw = label(c, `「${q.name}」`, 54, y + 18, 20, { align: 'left', color: PAL.michiD, max: 210 });
    label(c, q.why, 60 + Math.min(210, tw), y + 18, 18, { align: 'left', color: PAL.ink, max: 456 - Math.min(210, tw) });
    c.restore();
  });
}
/** 道連れ札を開く */
function ties(a: App, s: ResultScene, t: number): void {
  const { v, w } = a;
  const c = v.c;
  const list = s.who.filter((i) => s.sel![i] >= 0);
  panel(c, 14, 430, 512, 118, { kind: 'dark', r: 14 });
  label(c, '道連れ札、いっせいに開く!', 270, 450, 20, { color: PAL.goldL });
  list.forEach((i, n) => {
    const x = 270 + (n - (list.length - 1) / 2) * 166;
    const k = smooth(clamp((t - 24 - n * 26) / 14, 0, 1));
    const j = s.sel![i];
    chip(c, i, x - 44, 498, 21);
    c.strokeStyle = PAL.michi;
    c.lineWidth = 5;
    c.beginPath();
    c.moveTo(x - 20, 498);
    c.quadraticCurveTo(x, 498 + Math.sin(v.time * 4) * 4, x - 20 + 40 * k, 498);
    c.stroke();
    if (k > 0.4) {
      chip(c, j, x + 44, 498, 21, { ring: PAL.goldL });
      label(c, `+${s.tie[i]}`, x, 530, 22, { font: 'head', color: PAL.goldL, stroke: PAL.ink });
    } else label(c, '?', x + 44, 498, 30, { font: 'head' });
  });
  void w;
}
/** 大会の点の合計。下に細く出す */
function standing(a: App, k: number): void {
  const { v, w } = a;
  const c = v.c;
  const rk = rankPt(w);
  const who = seated(w).sort((i, j) => rk[i] - rk[j] || i - j);
  c.save();
  c.globalAlpha *= k;
  panel(c, 14, 554, 512, 40, { kind: 'dark', r: 12 });
  label(c, '合計', 48, 575, 17, { color: fade(INK, 0.75) });
  who.forEach((i, n) => {
    const x = 104 + n * 106;
    drawFace(c, i as Seat, x, 578, 12, rk[i] === 0 ? 'happy' : 'normal');
    label(c, String(w.cup!.pt[i]), x + 22, 575, 23, { font: 'head', align: 'left', color: rk[i] === 0 ? PAL.goldL : INK });
  });
  c.restore();
}

// ───────── 次の屋台えらび ─────────
export function choose(a: App, s: ChooseScene, max: number): void {
  const { v, w, ui } = a;
  const c = v.c;
  ground(v);
  const mine = s.who === a.me && awake(w, s.who);
  // 機械の方が点が低いこともある。そのときは「最下位」と言わない
  const pt = w.cup?.pt ?? [0, 0, 0, 0];
  const low = seated(w).every((i) => pt[i] >= pt[s.who]) && seated(w).some((i) => pt[i] > pt[s.who]);
  head(c, 'つぎの屋台', 12, { size: 30, w: 300 });
  chip(c, s.who, 60, 108, 26, { mood: 'smug' });
  label(c, mine ? (low ? 'いま最下位のあなたが、えらべる!' : 'あなたが、えらぶ番!') : `${nameOf(w, s.who)}がえらんでいます`, 100, 98, 23, { align: 'left', max: 430, color: mine ? PAL.goldL : INK });
  label(c, mine ? (low ? '得意な屋台で追いつけ' : 'つぎに遊びたい屋台を1つ押す') : 'やりたい屋台があれば、声で頼みこめ', 100, 126, 18, { align: 'left', max: 430, color: fade(INK, 0.75) });
  const n = s.cards.length;
  s.cards.forEach((id, i) => {
    const d = stallOf(id)!;
    const cw = 166;
    const x = 270 + (i - (n - 1) / 2) * 176 - cw / 2;
    const on = s.got === i;
    const off = s.got >= 0 && !on;
    const key = 'card' + i;
    const down = ui.down(key) ? 4 : 0;
    const y = 160 + (on ? -6 : 0) + down;
    if (mine && s.got < 0) ui.hit(key, x, 160, cw, 330, () => a.pick(PICK.ITEM + i));
    c.save();
    if (off) c.globalAlpha *= 0.3;
    panel(c, x, y, cw, 330, { kind: 'paper', r: 18 });
    if (on || (mine && s.got < 0)) {
      c.strokeStyle = on ? PAL.gold : fade(PAL.gold, 0.5 + 0.5 * Math.sin(v.time * 5));
      c.lineWidth = 6;
      c.beginPath();
      c.roundRect(x + 3, y + 3, cw - 6, 324, 15);
      c.stroke();
    }
    disc(c, x + cw / 2, y + 84, 58, id, v.time);
    label(c, d.name, x + cw / 2, y + 172, 24, { color: PAL.ink, font: 'head', max: cw - 20 });
    wrapText(c, d.how, cw - 24, 18, { weight: 800 }).slice(0, 4).forEach((t, j) => label(c, t, x + cw / 2, y + 208 + j * 25, 18, { color: PAL.inkL, max: cw - 18 }));
    label(c, d.ctl === 'touch' ? '指でさわる' : d.ctl === 'move' || d.ctl === 'xy' ? '動く・跳ぶ' : 'ボタン', x + cw / 2, y + 312, 15, { color: fade(PAL.ink, 0.55) });
    c.restore();
  });
  if (s.got < 0) timeBar(c, 1 - s.k / max, 514);
  if (w.cup) standing(a, 1);
}

// ───────── 道連れ札 ─────────
export function tie(a: App, s: TieScene, max: number): void {
  const { v, w, ui } = a;
  const c = v.c;
  ground(v);
  const top = leaders(w);
  const me = a.me;
  const who = seated(w);
  head(c, '最後の屋台 点が2倍', 12, { size: 28, w: 400 });
  const lead = me >= 0 && top.includes(me);
  if (lead || me < 0) {
    stamp(c, '一位', 270, 190, 92, { k: 1, angle: -0.1 });
    label(c, me < 0 ? '道連れ札をえらんでいます' : '1位のあなたには、札が無い', 270, 300, 27, { max: 500 });
    label(c, 'ほかの人は、こっそり1人にのっかる。', 270, 346, 21, { color: PAL.goldL, max: 500 });
    label(c, 'その人が次に取る点が、自分にも入る。', 270, 376, 21, { color: PAL.goldL, max: 500 });
    label(c, 'だれがだれにのったかは、最後にばれる', 270, 418, 19, { color: fade(INK, 0.75), max: 500 });
  } else {
    label(c, 'だれの道連れになる?', 270, 96, 30, { font: 'head', max: 500 });
    label(c, 'その人が次に取る点が、あなたにも入る', 270, 134, 21, { color: PAL.goldL, max: 510 });
    const ch = who.filter((i) => i !== me);
    ch.forEach((i, n) => {
      const x = 270 + (n - (ch.length - 1) / 2) * 172;
      const on = s.sel[me] === i;
      const key = 'tie' + i;
      const down = ui.down(key) ? 4 : 0;
      if (!s.open) ui.hit(key, x - 78, 170, 156, 214, () => a.pick(PICK.ITEM + i));
      panel(c, x - 78, 170 + down, 156, 214, { kind: 'paper', r: 18 });
      if (on) {
        c.strokeStyle = PAL.michi;
        c.lineWidth = 7;
        c.beginPath();
        c.roundRect(x - 74, 174 + down, 148, 206, 14);
        c.stroke();
        bow(c, x, 172 + down, 64);
      }
      chip(c, i, x, 246 + down, 46, { mood: on ? 'happy' : 'normal' });
      label(c, nameOf(w, i), x, 320 + down, 24, { color: PAL.ink, max: 140 });
      label(c, `いま ${w.cup!.pt[i]}点`, x, 352 + down, 19, { color: PAL.inkL, max: 140 });
    });
    label(c, s.sel[me] >= 0 ? '札は伏せた。口では何と言ってもよい' : '1位の人には札が無い。顔を1つ押す', 270, 420, 20, { color: fade(INK, 0.8), max: 510 });
  }
  const wait = who.filter((i) => !top.includes(i));
  wait.forEach((i, n) => chip(c, i, 270 + (n - (wait.length - 1) / 2) * 74, 476, 23, { off: s.sel[i] < 0, check: s.sel[i] >= 0 }));
  if (!s.open) timeBar(c, 1 - s.k / max, 516);
  standing(a, 1);
}

// ───────── 表彰 ─────────
export function final(a: App, s: FinalScene): void {
  const { v, w, ui } = a;
  const c = v.c;
  const who = seated(w).filter((i) => s.rank[i] >= 0); // 表彰の途中で入った人には、順位が無い
  const t = s.k + v.a;
  fair(v, t < 60 ? 0.55 : 0.12);
  const order = [...who].sort((i, j) => s.rank[i] - s.rank[j] || i - j);
  const win = order.filter((i) => s.rank[i] === 0);
  if (t < 60) {
    label(c, '優勝は…', 270, 250, 46, { font: 'head', stroke: PAL.ink });
    return;
  }
  v.parts.draw(c, 'back');
  // 看板
  const k = smooth(clamp((t - 60) / 14, 0, 1));
  c.save();
  c.translate(270, 62);
  c.scale(k, k);
  panel(c, -220, -46, 440, 92, { kind: 'paper', r: 18 });
  label(c, '優勝', -164, 0, 34, { font: 'head', color: PAL.michi });
  const names = win.map((i) => nameOf(w, i)).join('・');
  label(c, names, 44, 1, 38, { font: 'head', color: PAL.ink, max: 320 });
  c.restore();
  // 主役たち
  win.forEach((i, n) => {
    const x = 270 + (n - (win.length - 1) / 2) * (win.length > 3 ? 120 : 130);
    const hop = Math.abs(Math.sin(v.time * 5 + n)) * 16;
    shade(c, x, 304, 44);
    hero(v, i, x, 300 - hop, { act: 'cheer', mood: 'happy', scale: [3.1, 3.1, 2.3, 1.9][win.length - 1], face: 1 });
  });
  // 順位。下を神輿が通るので、2列に詰める
  order.forEach((i, n) => {
    const x = order.length < 3 ? 145 : 14 + (n % 2) * 262;
    const y = 318 + (order.length < 3 ? n : n >> 1) * 36;
    const p = smooth(clamp((t - 100 - n * 10) / 12, 0, 1));
    c.save();
    c.globalAlpha *= p;
    panel(c, x, y, 250, 33, { kind: 'dark', r: 9 });
    if (i === a.me) {
      c.strokeStyle = SEAT_COL[i as Seat].base;
      c.lineWidth = 3;
      c.beginPath();
      c.roundRect(x + 1, y + 1, 248, 31, 9);
      c.stroke();
    }
    label(c, `${s.rank[i] + 1}位`, x + 28, y + 17, 19, { font: 'head', color: s.rank[i] ? INK : PAL.goldL });
    drawFace(c, i as Seat, x + 64, y + 20, 11, s.rank[i] ? 'normal' : 'happy');
    label(c, nameOf(w, i), x + 82, y + 17, 19, { align: 'left', max: 106 });
    label(c, `${w.cup?.pt[i] ?? 0}点`, x + 240, y + 17, 20, { align: 'right', font: 'head', color: PAL.goldL, max: 50 });
    c.restore();
  });
  parade(a, s, win[0] ?? 0, t);
  v.parts.draw(c, 'front');
  if (t > 300) {
    // 続け方。だれが押してもよい
    ui.button(c, 'again', 'もう1回', 96, 394, 166, 42, () => a.pick(PICK.START), { color: PAL.michi, dark: PAL.michiD, size: 23, hot: true });
    ui.button(c, 'room', '部屋へ戻る', 278, 394, 166, 42, () => a.pick(PICK.BACK), { size: 22 });
  }
}
/** スマホを横に並べると1本につながる道を、優勝した人の神輿が渡っていく */
function parade(a: App, s: FinalScene, win: number, t: number): void {
  const { v, w } = a;
  const c = v.c;
  const men = w.seats.flatMap((q, i) => (q.on === 1 && q.away !== 2 ? [i] : [])); // 出て行った人のスマホは、もう無い
  const at = Math.max(0, men.indexOf(a.me));
  const all = Math.max(1, men.length);
  const y = 596;
  c.save();
  c.beginPath();
  c.rect(0, 0, BW, BH);
  c.clip();
  c.fillStyle = fade(PAL.ink, 0.6);
  c.fillRect(0, y - 12, BW, 16);
  const span = all * BW + 360;
  const x = ((t - 200) * 2.6) % span;
  if (t > 200 && t % 100000 > 0) mikoshi(v, x - 180 - at * BW, y - 8, win);
  c.restore();
  if (all > 1 && t > 220) {
    c.save();
    c.globalAlpha *= clamp((t - 220) / 20, 0, 1);
    panel(c, 12, 122, 92, 66, { kind: 'dark', r: 12 });
    label(c, '左から', 58, 140, 15, { color: PAL.goldL });
    label(c, `${at + 1}番目`, 58, 166, 22, { font: 'head', max: 84 });
    panel(c, 436, 122, 92, 66, { kind: 'dark', r: 12 });
    // 横持ちだと、盤面の両脇で道が切れる
    label(c, a.wide ? '縦に持って' : 'スマホを', 482, 142, a.wide ? 14 : 15, { color: PAL.goldL });
    label(c, '並べて!', 482, 166, 19, { font: 'head', max: 84 });
    c.restore();
  }
}
function mikoshi(v: View, x: number, y: number, win: number): void {
  if (x < -170 || x > BW + 170) return;
  const c = v.c;
  const bob = Math.abs(Math.sin(v.time * 7)) * 5;
  c.save();
  c.translate(x, y);
  // 担ぎ手は、ほかの主役たち
  [0, 1, 2, 3].filter((i) => i !== win).forEach((i, n) => hero(v, i, -62 + n * 62, 0, { act: 'carry', vx: 2, scale: 1.05, face: 1, mood: 'happy' }));
  c.translate(0, -40 - bob);
  c.fillStyle = PAL.woodD;
  c.fillRect(-112, -8, 224, 9);
  c.fillStyle = PAL.michi;
  c.fillRect(-42, -30, 84, 24);
  c.fillStyle = PAL.gold;
  c.fillRect(-46, -34, 92, 6);
  hero(v, win, 0, -34, { act: 'cheer', mood: 'happy', scale: 1.1, face: 1 });
  c.restore();
}
export { tick, textWidth };
