// 福笑い: 場面の絵。置いている間の顔は、本人(v.me)の画面にだけ描く
import { drawFace } from '../../art/hero.ts';
import type { Seat } from '../../art/hero.ts';
import { bubble, stamp, text } from '../../art/ui.ts';
import { clamp, lerp, smooth } from '../../core/dmath.ts';
import type { View } from '../../core/types.ts';
import { PAL, drawPops, fade, hudScores, hudTime, seatCol } from '../kit.ts';
import { KIND, NAME, blank, cloth, model, part, putHead, putPaper, putSheet, table, title, tray, zabuton } from './art.ts';
import type { C2D, Live } from './art.ts';
import { ABOVE, ALIVE, BEAT, BEAT_OF, BLIND, CELL_W, CX, CY, EACH, KINDS, LOOK, OPEN, R_BEST, R_PT, R_SIM, R_ZAB, SCAT, SHEET, SHOWN, TICKLE, TRAY, VOTE, ZAB_FLY, ZAB_GAP, cellX, cellY, homeOf, nearPt, off, throws } from './board.ts';
import type { S } from './board.ts';

const TAU = Math.PI * 2;
/** 4枚並べるときの、紙の縮み */
const Z = 0.6;
/** 枠の中での、顔の中心の高さ */
const FACE_Y = 134;
const ease = (t: number): number => smooth(clamp(t, 0, 1));
/** 行きすぎて戻る。ぽん、とはまる動き */
const back = (t: number): number => {
  const u = clamp(t, 0, 1) - 1;
  return 1 + 2.7 * u * u * u + 1.7 * u * u;
};
const pxOf = (v: View): number => Math.min(2.6, Math.max(1, Math.ceil(v.px * 4) / 4));

/** 紙のすぐ上に出す、1行の案内 */
function guide(c: C2D, s: string, o: { color?: string; size?: number; y?: number; z?: number } = {}): void {
  c.save();
  c.translate(270, o.y ?? 68);
  const z = o.z ?? 1;
  c.scale(z, z);
  text(c, s, 0, 0, { size: o.size ?? 27, font: 'head', align: 'center', base: 'middle', color: o.color ?? PAL.paperL, stroke: PAL.ink, strokeW: 4, max: 520 });
  c.restore();
}
/** 上の帯の、場面の題 */
function head(c: C2D, s: string, t: number, sub = 0): void {
  const a = ease(t / 9);
  c.save();
  c.globalAlpha *= a;
  c.translate(sub ? sub : 270, 29);
  c.scale(0.8 + 0.2 * back(t / 12), 0.8 + 0.2 * back(t / 12));
  text(c, s, 0, 0, { size: 33, font: 'head', align: 'center', base: 'middle', color: PAL.goldL, stroke: PAL.ink, strokeW: 5, max: sub === 262 ? 376 : sub ? 440 : 510 });
  c.restore();
}

// ======== お手本 ========
function lookScene(v: View, s: S, t: number): void {
  const c = v.c;
  const px = pxOf(v);
  putSheet(c, px, s.star);
  title(c, s.star);
  const open = ease((t - 2) / (OPEN - 2));
  const go = (t - LOOK) / (SCAT - LOOK);
  c.save();
  c.translate(CX, CY);
  if (go <= 0) model(c, s.star, { t: v.time, k: 0.35 * open, id: s.star });
  else
    for (let k = 0; k < KINDS; k++) {
      // 目鼻が、くるくる回って飛んでいく
      const o = homeOf(s.star, k);
      const u = clamp(go * 1.25 - k * 0.05, 0, 1);
      const a = k * 1.05 + 0.4;
      c.save();
      c.translate(o.x + Math.cos(a) * u * 330, o.y + Math.sin(a) * u * 120 - Math.sin(u * 3.1) * 120 + u * u * 420);
      c.rotate(u * (k % 2 ? 7 : -6));
      part(c, s.star, k, undefined, 3 + u * 10);
      c.restore();
    }
  c.restore();
  if (open < 1) {
    // 始まる前は、手ぬぐいをかけておく
    c.save();
    c.translate(CX, CY - open * 470);
    c.rotate(open * -0.12);
    c.scale(1.16, 1.4 - open * 0.3);
    cloth(c, px, 'お手本');
    c.restore();
  }
  if (go > 0) {
    guide(c, 'ばらばら〜!', { color: PAL.goldL, size: 32, y: 62 });
    return;
  }
  const left = Math.ceil((LOOK - t) / 60);
  guide(c, t < 3 ? `${NAME[s.star]}の顔が、出てくるよ` : 'この顔を、おぼえろ!', { color: PAL.goldL, size: 32, y: 40 });
  // 残りの棒
  const w = 300;
  c.fillStyle = fade(PAL.nightX, 0.55);
  c.beginPath();
  c.roundRect(270 - w / 2 - 4, 545, w + 8, 26, 13);
  c.fill();
  c.fillStyle = left <= 1 ? PAL.michi : PAL.gold;
  c.beginPath();
  c.roundRect(270 - w / 2, 549, Math.max(18, w * clamp(1 - (t - OPEN) / (LOOK - OPEN), 0, 1)), 18, 9);
  c.fill();
}

// ======== 置く ========
/** 貼った部品が、すうっと消えるまで */
const FADE = 30;
function placeScene(v: View, s: S, prev: S, me: number): void {
  const c = v.c;
  const px = pxOf(v);
  const h = s.h[me];
  const p = prev.ph === 1 ? prev.h[me] : h;
  const same = p.n === h.n;
  putSheet(c, px, s.star);
  title(c, s.star);
  // いま貼ったばかりの部品だけ、少しの間見える
  const last = h.n > 0 ? s.ord[h.n - 1] : -1;
  const age = h.t + v.a;
  const drop = h.n > BLIND || h.n === KINDS ? 1 : h.n === BLIND ? ease((age - 16) / 18) : 0;
  const paste = (): void => {
    if (last < 0 || age >= FADE) return;
    const q = s.put[me][last];
    const z = age < 7 ? 1.25 - 0.32 * (age / 7) : lerp(0.93, 1, clamp((age - 7) / 5, 0, 1));
    c.save();
    c.globalAlpha *= 1 - ease((age - 13) / (FADE - 13));
    c.translate(CX + q.x, CY + q.y);
    c.rotate(q.a);
    c.scale(z, z);
    part(c, s.star, last, undefined, 2);
    c.restore();
  };
  const cover = (): void => {
    if (drop <= 0) return;
    c.save();
    c.translate(CX, CY + 24 - (1 - drop) * 330);
    c.globalAlpha *= clamp(drop * 4, 0, 1);
    c.rotate((1 - drop) * 0.15 + Math.sin(v.time * 1.6) * 0.006);
    cloth(c, px, h.n < KINDS ? '目かくし' : h.sn >= 0 && h.sn < TICKLE + 60 ? '' : 'できた!', h.n >= KINDS ? 0.9 : 0.9 - 0.6 * ease((age - 60) / 40) * (h.n === BLIND ? 1 : 0) - (h.n > BLIND ? 0.6 : 0));
    c.restore();
  };
  if (h.n > BLIND) (cover(), paste());
  else (paste(), cover());

  const rest = s.who.filter((j) => s.h[j].n < KINDS);
  if (h.n >= KINDS) waitScene(v, s, me, rest);
  else {
    tray(c, TRAY.x, TRAY.y);
    const kind = s.ord[h.n];
    // 次に来る部品の名前と、残りの数
    text(c, KIND[kind], 92, 540, { size: 27, font: 'head', align: 'center', base: 'middle', color: PAL.paperL, stroke: PAL.ink, strokeW: 4, max: 150 });
    if (kind < 4) arrow(c, 92, 568, kind % 2 ? -1 : 1);
    for (let n = 0; n < KINDS; n++) {
      c.fillStyle = n < h.n ? PAL.gold : fade(PAL.nightX, 0.6);
      c.strokeStyle = PAL.paperL;
      c.lineWidth = n === h.n ? 3 : 1.5;
      c.beginPath();
      c.arc(400 + n * 23, 552, n === h.n ? 9 : 7, 0, TAU);
      c.fill();
      c.stroke();
    }
    const x = same ? lerp(p.x, h.x, v.a) : h.x;
    const y = same ? lerp(p.y, h.y, v.a) : h.y;
    const a = same ? lerp(p.a, h.a, v.a) : h.a;
    const left = clamp(1 - age / EACH, 0, 1);
    const hot = left < 0.3;
    const held = h.hold > 0;
    // 残り時間の輪
    const R = held ? 70 : 58;
    c.lineWidth = 7;
    c.strokeStyle = fade(PAL.ink, 0.3);
    c.beginPath();
    c.arc(x, y, R, 0, TAU);
    c.stroke();
    c.strokeStyle = hot ? PAL.michi : PAL.gold;
    c.beginPath();
    c.arc(x, y, R, -Math.PI / 2, -Math.PI / 2 + TAU * left);
    c.stroke();
    if (held) {
      // 指と部品をつなぐ糸
      c.strokeStyle = fade(PAL.paperL, 0.7);
      c.lineWidth = 3;
      c.setLineDash([3, 7]);
      c.beginPath();
      c.moveTo(x, y + 72);
      c.lineTo(x, y + ABOVE + 40);
      c.stroke();
      c.setLineDash([]);
    }
    const shiver = h.gust > 0 ? Math.sin(v.time * 90) * 5 : hot ? Math.sin(v.time * 60) * 1.6 : 0;
    const z = back(age / 12) * (held ? 1.06 : 0.86 + 0.04 * Math.sin(v.time * 6));
    c.save();
    c.translate(x + shiver, y);
    c.rotate(a);
    c.scale(z, z);
    part(c, s.star, kind, undefined, held ? 13 : 5);
    c.restore();
    if (!held && age > 14 && h.y > 496 && h.n < 2) beckon(c, v.time, x, y);
    sneezes(v, s, me);
    if (h.n === BLIND && age < 80 && drop > 0) guide(c, '目かくし! ここから勘だけ', { color: PAL.goldL, size: 31, z: 0.8 + 0.2 * back((age - 16) / 12) });
    else if (h.n < 2) guide(c, held ? '向きも合わせて、はなす!' : '指でつかんで、顔へ!');
    else if (h.n < BLIND) guide(c, '貼ると、消える。おぼえておけ');
    else guide(c, '勘で貼れ!');
  }
  hudScores(v, s.who, s.h.map((q) => q.n), { fmt: (n) => `${n}/6`, mood: (i) => (s.h[i].n >= KINDS ? 'happy' : 'normal') });
}
/** 見ているだけの人には、だれの貼った物も見せない */
function watchScene(v: View, s: S): void {
  const c = v.c;
  putSheet(c, pxOf(v), s.star);
  title(c, s.star);
  c.save();
  c.translate(CX, CY + 24);
  cloth(c, pxOf(v), '目かくし');
  c.restore();
  guide(c, 'みんな、勘で貼っているところ');
  hudScores(v, s.who, s.h.map((q) => q.n), { fmt: (n) => `${n}/6` });
}
function arrow(c: C2D, x: number, y: number, d: number): void {
  c.save();
  c.translate(x, y);
  c.scale(d, 1);
  c.lineJoin = 'round';
  c.fillStyle = PAL.gold;
  c.strokeStyle = PAL.ink;
  c.lineWidth = 4;
  c.beginPath();
  c.moveTo(-26, -4);
  c.lineTo(6, -4);
  c.lineTo(6, -12);
  c.lineTo(28, 0);
  c.lineTo(6, 12);
  c.lineTo(6, 4);
  c.lineTo(-26, 4);
  c.closePath();
  c.stroke();
  c.fill();
  c.restore();
}
/** 「上へ運ぶ」の合図 */
function beckon(c: C2D, t: number, x: number, y: number): void {
  for (let n = 0; n < 3; n++) {
    const u = (t * 1.1 + n / 3) % 1;
    c.strokeStyle = fade(PAL.gold, Math.sin(u * Math.PI));
    c.lineWidth = 8;
    c.lineCap = c.lineJoin = 'round';
    c.beginPath();
    c.moveTo(x - 20, y - 84 - u * 90);
    c.lineTo(x, y - 102 - u * 90);
    c.lineTo(x + 20, y - 84 - u * 90);
    c.stroke();
  }
}
/** 置き終えた人の画面。待つ間に、1回だけ くしゃみができる */
function waitScene(v: View, s: S, me: number, rest: number[]): void {
  const c = v.c;
  const h = s.h[me];
  const can = !v.demo && h.sn < 0 && rest.length > 0;
  if (!can && !(h.sn >= 0 && h.sn < TICKLE + 60)) {
    guide(c, rest.length ? 'ほかの人を、待っているよ' : '全員 できた!', { color: PAL.goldL });
    return;
  }
  const k = ease((h.t - 14) / 12);
  const y = 372;
  c.save();
  c.globalAlpha *= k;
  if (can) {
    const z = 1 + 0.03 * Math.sin(v.time * 7);
    c.translate(270, y);
    c.scale(z, z);
    c.fillStyle = PAL.ink;
    c.beginPath();
    c.roundRect(-154, -104, 308, 236, 34);
    c.fill();
    c.fillStyle = PAL.michi;
    c.beginPath();
    c.roundRect(-148, -98, 296, 224, 29);
    c.fill();
    c.fillStyle = PAL.michiL;
    c.beginPath();
    c.roundRect(-140, -92, 280, 14, 7);
    c.fill();
    drawFace(c, me as Seat, 0, 2 + Math.sin(v.time * 9) * 2, 50, 'smug');
    text(c, 'くしゃみで じゃま!', 0, 84, { size: 30, font: 'head', align: 'center', base: 'middle', color: PAL.paperL, stroke: PAL.michiX, strokeW: 4, max: 280 });
    text(c, '1回だけ', 0, 111, { size: 20, font: 'head', align: 'center', base: 'middle', color: PAL.goldL });
    c.restore();
    guide(c, 'まだの人の部品を、ぐるぐる回せる');
    return;
  }
  c.translate(270, y - 20);
  const t = h.sn;
  const pre = clamp(t / TICKLE, 0, 1);
  if (t < TICKLE) {
    c.rotate(-0.22 * pre);
    c.translate(Math.sin(v.time * 80) * 3 * pre, -14 * pre);
  } else c.rotate(0.3 * Math.exp(-(t - TICKLE) / 14));
  drawFace(c, me as Seat, 0, 0, 74 + (t < TICKLE ? pre * 8 : 0), t < TICKLE ? 'scared' : 'dizzy');
  c.restore();
  guide(c, t < TICKLE ? 'は… は…' : 'はっくしょん!!', { color: PAL.goldL, size: t < TICKLE ? 28 : 38, z: t < TICKLE ? 1 : 0.6 + 0.4 * back((t - TICKLE) / 10) });
  if (t >= TICKLE && t < TICKLE + 40) gale(c, (t - TICKLE + v.a) / 40, 1);
}
/** くしゃみの風 */
function gale(c: C2D, k: number, d: number): void {
  c.save();
  c.lineCap = 'round';
  for (let n = 0; n < 9; n++) {
    const u = clamp(k * 1.7 - (n % 4) * 0.16, 0, 1);
    if (u <= 0 || u >= 1) continue;
    const x = d > 0 ? -140 + u * 760 : 680 - u * 760;
    const y = 120 + n * 47 + (n % 2) * 14;
    c.strokeStyle = fade(PAL.paperL, 0.75 * Math.sin(u * Math.PI));
    c.lineWidth = 5 + (n % 3) * 2;
    c.beginPath();
    c.moveTo(x - 80 * d, y);
    c.quadraticCurveTo(x, y - 16, x + 60 * d, y);
    c.stroke();
  }
  c.restore();
}
/** ほかの人のくしゃみが、横から来る */
function sneezes(v: View, s: S, me: number): void {
  const c = v.c;
  for (const j of s.who) {
    const t = s.h[j].sn;
    if (j === me || t < 0 || t > TICKLE + 46) continue;
    const d = j % 2 ? -1 : 1;
    const inn = ease(t / 9) * (1 - ease((t - TICKLE - 34) / 12));
    const x = d > 0 ? lerp(-60, 62, inn) : lerp(600, 478, inn);
    const y = 200 + j * 62;
    const pre = clamp(t / TICKLE, 0, 1);
    if (t >= TICKLE) gale(c, (t - TICKLE + v.a) / 40, d);
    c.save();
    c.translate(x, y);
    c.rotate(t < TICKLE ? -0.3 * pre * d : 0.35 * d * Math.exp(-(t - TICKLE) / 12));
    drawFace(c, j as Seat, 0, 0, 42 + 6 * (t < TICKLE ? pre : 0), t < TICKLE ? 'scared' : 'dizzy');
    c.restore();
    text(c, t < TICKLE ? 'は…は…' : 'くしょん!!', clamp(x + d * 20, 108, 432), y - 86, { size: t < TICKLE ? 26 : 36, font: 'head', align: 'center', base: 'middle', color: t < TICKLE ? PAL.paperL : PAL.goldL, stroke: seatCol(j).deep, strokeW: 5 });
  }
}

// ======== 4枚の顔 ========
const live = (v: View, i: number, k: number): Live => ({ t: v.time + i * 3.1, k, id: i });
const nameOf = (v: View, s: S, i: number): string => (s.who.includes(i) ? v.names[i] || NAME[i] : `お客の${NAME[i]}`);
/** 1枚を、いまの原点(顔の中心)に描く。show は部品ごとの出てからのフレーム */
function oneFace(v: View, s: S, i: number, show: (kind: number) => number, k: number): void {
  const c = v.c;
  putHead(c, pxOf(v), s.star);
  for (const kind of [2, 3, 0, 1, 4, 5]) {
    const t = show(kind);
    if (t < 0) continue;
    const q = s.put[i][kind];
    if (!q.ok) continue;
    // 上から、ぺたんと はまる
    const z = t < 6 ? 2.3 - 1.42 * (t / 6) : t < 12 ? 0.88 + 0.2 * ((t - 6) / 6) : 1 + 0.08 * clamp((18 - t) / 6, 0, 1);
    c.save();
    c.globalAlpha *= clamp(t / 4, 0, 1);
    c.translate(q.x, q.y);
    c.rotate(q.a);
    c.scale(z, z);
    part(c, s.star, kind, live(v, i, k), t < 6 ? 16 : 3);
    c.restore();
  }
}
/** 1枚の枠と名札。原点は枠の左上 */
function frame(v: View, s: S, i: number, strip: () => void): void {
  const c = v.c;
  const mine = v.me === i;
  const col = seatCol(i);
  const guest = !s.who.includes(i);
  c.fillStyle = guest ? PAL.stoneD : col.dark;
  c.beginPath();
  c.roundRect(1, 230, CELL_W - 2, 30, 9);
  c.fill();
  if (mine) {
    c.strokeStyle = PAL.goldL;
    c.lineWidth = 3;
    c.stroke();
  }
  strip();
}
function tag(v: View, s: S, i: number, note = ''): void {
  const c = v.c;
  const mine = v.me === i;
  const label = mine ? 'あなた' : nameOf(v, s, i);
  text(c, label + note, CELL_W / 2, 245, { size: 22, font: 'head', align: 'center', base: 'middle', color: mine ? PAL.goldL : PAL.paperL, stroke: PAL.ink, strokeW: 3, max: CELL_W - 20 });
}
/** ばらばらの顔が、自分でぼやく */
function grumble(s: S, i: number): string {
  const q = s.put[i];
  if (q.filter((p) => p.ok === 2).length > 2) return '部品、どこ?';
  if (q[4].y < Math.min(q[2].y, q[3].y) - 16) return '鼻が たかい!';
  if (off(s, i, 5).a > 2) return 'しゃべりにくい';
  if (Math.max(q[2].y, q[3].y) > q[5].y) return 'あごが まぶしい';
  if (q[2].x < q[3].x + 20) return '目が まわる';
  if (off(s, i, 4).d > 70) return '鼻が まいご';
  if (off(s, i, 5).d > 70) return '口が まいご';
  if (off(s, i, 2).d > 70 || off(s, i, 3).d > 70) return 'どこ見てる?';
  if (off(s, i, 0).d > 70 || off(s, i, 1).d > 70) return 'まゆが 旅に出た';
  if (off(s, i, 4).a > 1.6) return '鼻に 雨が入る';
  return ['ぼくだれ?', 'これ おれ?', 'まあまあ…', 'にてる?'][i];
}
const CAP = ['まゆ!', '右の目!', '左の目!', 'はな!', 'くち!!'];

/** 左上に、小さなお手本。見くらべると、もっと笑える */
function sample(v: View, s: S, z: number): void {
  const c = v.c;
  c.save();
  c.translate(37, 29);
  c.scale(z, z);
  c.fillStyle = PAL.paperL;
  c.strokeStyle = PAL.gold;
  c.lineWidth = 3;
  c.beginPath();
  c.roundRect(-31, -27, 62, 52, 9);
  c.fill();
  c.stroke();
  c.save();
  c.translate(0, 6);
  c.scale(0.125, 0.125);
  putHead(c, pxOf(v), s.star);
  model(c, s.star);
  c.restore();
  text(c, 'お手本', 0, 20, { size: 15, font: 'head', align: 'center', base: 'middle', color: PAL.goldL, stroke: PAL.ink, strokeW: 3 });
  c.restore();
}

function wall(v: View, s: S): void {
  const c = v.c;
  const t = s.t + v.a;
  const reveal = s.ph === 2;
  const k = reveal ? ease((t - ALIVE) / 20) : 1;
  const show = (kind: number): number => (reveal ? t - BEAT[BEAT_OF[kind]] + 5 : 99);
  // 次が出る直前に、紙がふくらんで息をのむ
  let breath = 0;
  if (reveal) for (const b of BEAT) if (t > b - 16 && t < b - 5) breath = Math.sin(((t - b + 16) / 11) * Math.PI) * 0.02;
  if (reveal && t > BEAT[3] + 26 && t < BEAT[4] - 5) breath = Math.sin(v.time * 40) * 0.006;
  for (let i = 0; i < 4; i++) {
    const inn = reveal ? back((t - 4 - i * 4) / 20) : 1;
    const x = cellX(i);
    const y = cellY(i) + (1 - inn) * (i > 1 ? 420 : -420);
    c.save();
    c.translate(x, y);
    let z = 1 + breath;
    let r = 0;
    if (s.ph === 3 && v.me >= 0 && s.vote[v.me] === i) z += 0.02;
    if (k > 0) r = Math.sin(v.time * 3 + i * 2) * 0.012 * k;
    // 顔の紙。跳ねながら笑う
    c.fillStyle = fade(PAL.nightX, 0.35);
    c.fillRect(7, 6, CELL_W - 8, 228);
    c.save();
    c.beginPath();
    c.rect(2, 0, CELL_W - 4, 230);
    c.clip();
    c.translate(CELL_W / 2, 115);
    c.scale(0.64, 0.64);
    c.translate(-CX, -(SHEET.y + SHEET.h / 2));
    putPaper(c, pxOf(v));
    c.restore();
    // 頭の飾りだけは、枠の上へ少しはみ出してよい
    c.save();
    c.beginPath();
    c.rect(2, -22, CELL_W - 4, 252);
    c.clip();
    c.translate(CELL_W / 2, FACE_Y - k * Math.abs(Math.sin(v.time * 4 + i)) * 3);
    c.rotate(r);
    c.scale(Z * z, Z * z);
    oneFace(v, s, i, show, k);
    c.restore();
    frame(v, s, i, () => {
      if (s.ph < 4) {
        tag(v, s, i, s.ph !== 3 ? '' : s.vote[i] >= 0 ? '・投票ずみ' : v.me === i ? 'の顔(入れられない)' : '');
        return;
      }
      scoreStrip(v, s, i, t);
    });
    if (s.ph === 3) voteMarks(v, s, i);
    c.restore();
  }
  if (!reveal || t >= ALIVE) sample(v, s, reveal ? back((t - ALIVE) / 14) : 1);
  if (s.ph === 4) results(v, s, t);
  else {
    // ばらばらの顔の、ひとりごと。1枚ずつ順に
    const at = reveal ? t - ALIVE - 14 : t + SHOWN - ALIVE - 14;
    if (at >= 0) {
      const n = Math.floor(at / 58);
      const i = [0, 3, 1, 2][n % 4];
      const u = at % 58;
      if (n < 8) bubble(c, cellX(i) + CELL_W / 2 + (i % 2 ? -34 : 34), cellY(i) + 54, grumble(s, i), { who: s.star as Seat, size: 21, max: 210, k: back(u / 8) * (1 - ease((u - 50) / 8)) });
    }
  }
  if (reveal) {
    let n = -1;
    for (let q = 0; q < BEAT.length; q++) if (t >= BEAT[q] - 5) n = q;
    if (n < 0) head(c, '種明かし! 部品が もどるよ', t);
    else if (t >= ALIVE) head(c, 'しゃべった!', t - ALIVE, 290);
    else if (n === 3 && t > BEAT[3] + 26) head(c, '最後は…', t - BEAT[3] - 26);
    else head(c, CAP[n], t - BEAT[n] + 5);
  } else if (s.ph === 3) {
    head(c, s.all > 12 ? 'しめきり!' : v.me >= 0 && s.vote[v.me] >= 0 ? '変えてもいいよ' : v.me < 0 ? 'みんなが 投票中' : 'いちばん笑える顔を 押せ!', s.all > 12 ? s.all - 12 : 20, 262);
    if (s.all <= 12) hudTime(v, VOTE - s.t, 3);
  }
}
function voteMarks(v: View, s: S, i: number): void {
  const c = v.c;
  if (v.me < 0) return;
  const my = s.vote[v.me];
  if (my === i) {
    c.strokeStyle = PAL.gold;
    c.lineWidth = 8;
    c.beginPath();
    c.roundRect(5, 3, CELL_W - 10, 226, 10);
    c.stroke();
    stamp(c, '笑', 224, 34, 46, { color: PAL.red, angle: -0.16 });
  } else if (my < 0 && v.me !== i) {
    // 押せる所を、そっと光らせる
    c.strokeStyle = fade(PAL.goldL, 0.35 + 0.35 * Math.sin(v.time * 6));
    c.lineWidth = 5;
    c.beginPath();
    c.roundRect(5, 3, CELL_W - 10, 226, 10);
    c.stroke();
  }
}

// ======== 結果 ========
/** 点の足し算を、いま どこまで見せたか */
function shown(s: S, i: number, t: number): { zab: number; pt: number } {
  let z = 0;
  throws(s).forEach(([, to], n) => {
    if (to === i && t >= R_ZAB + n * ZAB_GAP + ZAB_FLY) z++;
  });
  return { zab: z, pt: (t >= R_PT ? nearPt(s, i) : 0) + z * 2 };
}
function scoreStrip(v: View, s: S, i: number, t: number): void {
  const c = v.c;
  if (t < R_SIM) return tag(v, s, i);
  const k = ease((t - R_SIM) / 40);
  const guest = !s.who.includes(i);
  const got = guest ? 0 : nearPt(s, i);
  text(c, '似ている度', 12, 245, { size: 20, font: 'head', base: 'middle', color: PAL.paperL, stroke: PAL.ink, strokeW: 3 });
  text(c, `${Math.round(s.sim[i] * k)}点`, 176, 245, { size: 25, font: 'head', align: 'right', base: 'middle', color: PAL.goldL, stroke: PAL.ink, strokeW: 3 });
  if (t < R_PT) return;
  const z = back((t - R_PT) / 12);
  c.save();
  c.translate(217, 246);
  c.scale(z, z);
  text(c, guest ? 'お客' : `+${got}`, 0, 0, { size: guest ? 20 : 27, font: 'head', align: 'center', base: 'middle', color: got ? PAL.paperL : PAL.stoneL, stroke: got ? PAL.michiD : PAL.ink, strokeW: 4 });
  c.restore();
}
function results(v: View, s: S, t: number): void {
  const c = v.c;
  // 積まれた座布団と、合計の点
  const list = throws(s);
  const pile = [0, 0, 0, 0];
  list.forEach(([from, to], n) => {
    const t0 = R_ZAB + n * ZAB_GAP;
    const x1 = cellX(to) + 50;
    const y1 = cellY(to) + 212 - pile[to] * 15;
    pile[to]++;
    if (t < t0) return;
    const u = clamp((t - t0) / ZAB_FLY, 0, 1);
    const x = lerp(cellX(from) + CELL_W / 2, x1, u);
    const y = lerp(cellY(from) + 120, y1, u) - Math.sin(u * Math.PI) * 90;
    const land = clamp((t - t0 - ZAB_FLY) / 8, 0, 1);
    zabuton(c, x, y, u < 1 ? 38 : 36 + 5 * Math.sin(land * Math.PI), from, (1 - u) * 9);
  });
  if (t >= R_PT)
    for (const i of s.who) {
      const q = shown(s, i, t);
      const x = cellX(i) + 222;
      const y = cellY(i) + 194;
      c.fillStyle = PAL.ink;
      c.beginPath();
      c.arc(x, y, 31, 0, TAU);
      c.fill();
      c.fillStyle = PAL.gold;
      c.beginPath();
      c.arc(x, y, 27, 0, TAU);
      c.fill();
      text(c, String(q.pt), x, y - 3, { size: 34, font: 'head', align: 'center', base: 'middle', color: PAL.ink });
      text(c, '点', x + 1, y + 19, { size: 13, font: 'head', align: 'center', base: 'middle', color: PAL.ink });
    }
  if (t < R_SIM) head(c, 'しめきり!', 20, 290);
  else if (t < R_ZAB - 8) head(c, 'お手本に 似ているのは?', t - R_SIM, 300);
  else if (t < R_BEST) head(c, '笑いの座布団! 1枚 +2点', t - R_ZAB + 8, 300);
  else bestScene(v, s, t - R_BEST);
}
/** 見せ場: いちばん笑った顔を、大写しにする */
function bestScene(v: View, s: S, t: number): void {
  const c = v.c;
  const i = s.best;
  const k = back(t / 16);
  c.fillStyle = fade(PAL.nightX, 0.72 * ease(t / 12));
  c.fillRect(0, 0, 540, 600);
  // 後光
  c.save();
  c.translate(270, 322);
  c.rotate(v.time * 0.25);
  c.fillStyle = fade(PAL.gold, 0.2 * ease(t / 20));
  for (let n = 0; n < 12; n++) {
    c.beginPath();
    c.moveTo(0, 0);
    c.arc(0, 0, 420, (n * TAU) / 12, ((n + 0.5) * TAU) / 12);
    c.closePath();
    c.fill();
  }
  c.restore();
  c.save();
  const z = lerp(Z, 1.08, k);
  c.translate(lerp(cellX(i) + CELL_W / 2, 270, k), lerp(cellY(i) + FACE_Y, 352, k) - Math.abs(Math.sin(v.time * 5)) * 5);
  c.rotate(Math.sin(v.time * 4) * 0.03);
  c.scale(z, z);
  oneFace(v, s, i, () => 99, 1);
  c.restore();
  for (let n = 0; n < s.zab[i]; n++) zabuton(c, 270, 566 - n * 18, 58, s.vote.reduce((a, q, j) => (q === i && a.length <= n ? [...a, j] : a), [] as number[])[n] ?? i);
  head(c, s.zab[i] ? 'いちばん笑った顔' : 'いちばん変な顔', t);
  guide(c, `${v.me === i ? 'あなた' : nameOf(v, s, i)}の作品`, { y: 76, size: 26, color: seatCol(i).light });
  if (t > 14) bubble(c, 372, 196, grumble(s, i), { who: s.star as Seat, size: 26, max: 260, k: back((t - 14) / 10) });
}

export function draw(v: View, s: S, prev: S): void {
  const c = v.c;
  table(c, pxOf(v));
  v.parts.draw(c, 'back');
  if (s.ph === 0) lookScene(v, s, s.t + (s.t > 0 ? v.a : 0));
  else if (s.ph === 1) {
    if (s.who.includes(v.me)) placeScene(v, s, prev, v.me);
    else watchScene(v, s);
  }
  else wall(v, s);
  v.parts.draw(c, 'front');
  drawPops(v);
}

/** 一覧の札の絵: ずれた目鼻の顔 */
export function icon(c: C2D, r: number, t: number): void {
  c.save();
  c.scale(r / 178, r / 178);
  c.translate(12, 4);
  blank(c, 1);
  const l: Live = { t, k: 0, id: 1 };
  for (const [k, x, y, a] of [[2, 74, 14, 0.5], [3, -66, -34, -0.35], [0, 70, -78, 0.8], [1, -62, -102, -0.2], [4, 4, 22, 0.75], [5, -26, 96, -0.4]]) {
    c.save();
    c.translate(x, y);
    c.rotate(a);
    c.scale(1.12, 1.12);
    part(c, 1, k, l);
    c.restore();
  }
  c.restore();
}
