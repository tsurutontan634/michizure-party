// 狸はだれだ: 絵と、出来事の音。
// お題(wordOf)・描いている途中の絵・だれに入れたかは、v.me の人の分だけを描く。種明かし(TELL)からは全部見せてよい
import { drawBackdrop } from '../../art/bg.ts';
import { pattern } from '../../art/ink.ts';
import { getTheme } from '../../art/theme.ts';
import { panel, stamp, text, textWidth } from '../../art/ui.ts';
import { clamp, lerp, smooth } from '../../core/dmath.ts';
import type { View } from '../../core/types.ts';
import { PAL, drawPops, fade, hudTime, pop, snd } from '../kit.ts';
import { DEAL, DRAW, GAP, GRID_K, REDO, SHOW, TELL, VOTE, blank, seated, slotX, slotY, tm, wordOf } from './board.ts';
import type { S } from './board.ts';
import { drawInk, fan, inkOn, keep, leaf } from './brush.ts';
import type { C2D } from './brush.ts';
import { colorOf, face, nameOf, tanuki } from './who.ts';
import { heckle } from './talk.ts';
import { PAPER } from './words.ts';
import type { Word } from './words.ts';
import './sound.ts';

const ALL = [0, 1, 2, 3];
const HEAD = { font: 'head', align: 'center', base: 'middle' } as const;
const between = (t: number, a: number, b: number): number => smooth(clamp((t - a) / (b - a), 0, 1));
const spring = (t: number): number => (t <= 0 ? 0 : t >= 1 ? 1 : 1 + 2.7 * (t - 1) ** 3 + 1.7 * (t - 1) ** 2);
/** 大きなうちわの場所(見せるとき・狸が出るとき) */
const BIG = { x: 270, y: 322, k: 0.9 };

// ───────── 背景 ─────────
function backdrop(v: View): void {
  const px = Math.min(3, Math.max(1, v.px));
  const cv = keep(`bg${px}`, 540, 600, px, (c) => {
    drawBackdrop(c, getTheme('ennichi'), 0, { w: 540, h: 600 });
    // 緋毛せんではなく、藍の敷物。うちわの白と朱が映える
    c.fillStyle = '#22386b';
    c.beginPath();
    c.roundRect(-20, 58, 580, 600, 26);
    c.fill();
    c.fillStyle = pattern(c, 'seigaiha', fade('#8fb0ec', 0.15), 2.6);
    c.fill();
    c.strokeStyle = PAL.gold;
    c.lineWidth = 3;
    c.beginPath();
    c.moveTo(0, 64);
    c.lineTo(540, 64);
    c.stroke();
    c.strokeStyle = fade(PAL.goldL, 0.4);
    c.lineWidth = 1.5;
    c.beginPath();
    c.moveTo(0, 70);
    c.lineTo(540, 70);
    c.stroke();
    for (const [x, y, r, a] of [[24, 118, 17, -0.7], [518, 300, 19, 0.8], [22, 356, 15, 2.2], [520, 566, 16, 1.2]]) {
      c.globalAlpha = 0.5;
      leaf(c, x, y, r, a);
    }
    c.globalAlpha = 1;
  });
  v.c.drawImage(cv, 0, 0, 540, 600);
}
/** まだ使っていない字を、先に呼んでおく(書体は、使った字から順に届く) */
function warm(c: C2D): void {
  const s = '狸はだれだあやしい絵をさわれ仲間はずれ投票結果御用逃げ切りみんなのお題当てたうたがわれず白紙筆置見せて言い合全員入あと秒葉っぱ描直済替自分物説明';
  text(c, s, 0, 20, { ...HEAD, size: 20, alpha: 0.004 });
}

// ───────── 部品 ─────────
/** 上の札。顔と、いまの様子(描いている・入れた・点) */
function chips(v: View, s: S): void {
  const c = v.c;
  const T = tm(s);
  s.who.forEach((i, n) => {
    const x = 10 + n * 110;
    const col = colorOf(s, i);
    const paid = s.ph === TELL && s.t > T.point + n * 9;
    panel(c, x, 8, 104, 42, { kind: 'dark', r: 12 });
    if (i === v.me) {
      c.strokeStyle = col.base;
      c.lineWidth = 3.5;
      c.beginPath();
      c.roundRect(x + 1, 9, 102, 40, 11);
      c.stroke();
    }
    const bad = s.ph === TELL && s.t >= T.judge && i === s.fox && !!s.caught;
    face(c, s, i, x + 24, 32, 14, bad ? 'dizzy' : paid && s.score[i] ? 'happy' : 'normal');
    const X = x + 70;
    if (s.ph === DRAW && !(v.me < 0 && v.demo)) {
      // 筆を動かしているかどうかだけ見せる(何を描いているかは見せない)
      const on = s.pen[i] > 0;
      const w = on ? Math.sin(v.time * 17 + i * 2) : 0;
      brushPen(c, X - 6 + w * 7, 42 + Math.cos(v.time * 11 + i) * (on ? 2 : 0), 0.34, on ? 1 : 0.4);
    } else if (s.ph === VOTE) {
      if (s.vote[i] >= 0) text(c, '済', X, 30, { ...HEAD, size: 24, color: PAL.goldL });
      else for (let k = 0; k < 3; k++) (c.fillStyle = fade(PAL.paperL, 0.3 + 0.5 * Math.max(0, Math.sin(v.time * 5 - k * 0.8)))), c.beginPath(), c.arc(X - 14 + k * 14, 31, 4, 0, 7), c.fill();
    } else if (paid) text(c, `+${s.score[i]}`, X, 30, { ...HEAD, size: 26, color: s.score[i] ? PAL.goldL : fade(PAL.paperL, 0.5) });
    else text(c, nameOf(v, s, i), X, 30, { size: 20, align: 'center', base: 'middle', color: PAL.paperL, max: 54 });
  });
}
/** 筆。(x,y) が穂先 */
function brushPen(c: C2D, x: number, y: number, k: number, a = 1): void {
  c.save();
  c.globalAlpha *= a;
  c.translate(x, y);
  c.rotate(0.62);
  c.scale(k, k);
  c.fillStyle = PAL.paperL;
  c.beginPath();
  c.roundRect(-11, -142, 22, 110, 9);
  c.moveTo(-14, -34);
  c.quadraticCurveTo(-16, -12, 0, 4);
  c.quadraticCurveTo(16, -12, 14, -34);
  c.fill();
  c.fillStyle = '#c9384a';
  c.beginPath();
  c.roundRect(-7, -138, 14, 104, 6);
  c.fill();
  c.fillStyle = PAL.gold;
  c.fillRect(-9, -44, 18, 11);
  c.fillStyle = '#211a26';
  c.beginPath();
  c.moveTo(-10, -33);
  c.quadraticCurveTo(-12, -13, 0, 0);
  c.quadraticCurveTo(12, -13, 10, -33);
  c.fill();
  c.restore();
}
/** 名前の札。word を渡すと、お題の札になる */
function plate(v: View, s: S, i: number, x: number, y: number, k: number, word?: string): void {
  const c = v.c;
  const col = colorOf(s, i);
  const label = word ?? nameOf(v, s, i);
  const size = word ? 27 : 22;
  const w = Math.min(228, 54 + textWidth(c, label, { size, font: 'head' }));
  const fox = word !== undefined && i === s.fox;
  c.save();
  c.translate(x, y);
  c.scale(k, k);
  c.fillStyle = fade(PAL.nightX, 0.4);
  c.beginPath();
  c.roundRect(-w / 2 + 3, -15, w, 36, 12);
  c.fill();
  c.fillStyle = PAL.paperL;
  c.beginPath();
  c.roundRect(-w / 2 - 3, -21, w + 6, 40, 14);
  c.fill();
  c.fillStyle = word === undefined ? col.deep : fox ? PAL.red : PAL.indigo;
  c.beginPath();
  c.roundRect(-w / 2, -18, w, 34, 11);
  c.fill();
  face(c, s, i, -w / 2 + 21, 1, 12.5, fox && s.caught ? 'dizzy' : 'normal');
  text(c, label, 17, 0, { ...HEAD, size, color: PAL.paperL, max: w - 46 });
  c.restore();
}
/** 並んだうちわ1枚。open=表の割合(-1 裏 〜 1 表) */
function card(v: View, s: S, i: number, x: number, y: number, k: number, open: number, ink = true): void {
  fan(v.c, x, y, k, open < 0, v.px, open);
  if (open > 0 && ink) inkOn(v.c, i, s.$ink[i], x, y, k, v.px, open);
  if (open > 0.6 && ink && blank(s, i)) text(v.c, '白紙', x, y, { ...HEAD, size: 88 * k, color: fade(PAL.inkL, 0.35) });
}
function shade2(c: C2D, a: number): void {
  if (a <= 0) return;
  c.fillStyle = fade(PAL.nightX, a);
  c.fillRect(0, 52, 540, 548);
}
/** お題の小さな札(左下)。本人の画面にだけ出す */
function myWord(v: View, w: Word, x: number, y: number, k = 1): void {
  const c = v.c;
  c.save();
  c.translate(x, y);
  c.scale(k, k);
  c.fillStyle = PAL.paperL;
  c.beginPath();
  c.roundRect(-84, -21, 168, 42, 12);
  c.fill();
  c.fillStyle = PAL.indigo;
  c.beginPath();
  c.roundRect(-80, -17, 34, 34, 9);
  c.fill();
  text(c, '題', -63, 0, { ...HEAD, size: 22, color: PAL.paperL });
  text(c, w.name, 18, 0, { ...HEAD, size: 24, color: PAL.ink, max: 118 });
  c.restore();
}
function headline(c: C2D, str: string, y = 86, size = 30, color: string = PAL.paperL, edge: string = PAL.nightX, x = 270): void {
  text(c, str, x, y, { ...HEAD, size, color, stroke: edge, strokeW: Math.max(4, size * 0.16), max: 524 });
}

// ───────── 場面 ─────────
function deal(v: View, s: S, t: number): void {
  const c = v.c;
  const T = tm(s);
  const me = v.me;
  const open = me < 0 || s.k === 0 ? -1 : s.fast ? 1 : Math.sin((between(t, 2, 20) - 0.5) * Math.PI);
  const zoom = 1 + 0.03 * Math.sin(v.time * 2);
  const { x, y } = PAPER;
  fan(c, x, y, 0.98 * (open > 0.99 || open < -0.99 ? 1 : 1 + 0.06 * (1 - Math.abs(open))), open < 0, v.px, open);
  if (open > 0) {
    const w = wordOf(s, me);
    c.save();
    c.translate(x, 0);
    c.scale(open, 1);
    text(c, 'あなたの お題', 0, 134, { ...HEAD, size: 28, color: PAL.inkL });
    c.save();
    c.translate(0, 240);
    c.scale(zoom, zoom);
    if (w.yomi) text(c, w.yomi, 0, -58, { size: 27, align: 'center', base: 'middle', color: PAL.inkL });
    text(c, w.name, 0, 4, { ...HEAD, size: 92, color: PAL.ink, max: 420 });
    c.restore();
    c.fillStyle = fade(PAL.red, 0.75);
    c.fillRect(-150, 312, 300, 4);
    if (!s.fast) {
      const a = between(t, 50, 66);
      text(c, '1人だけ ちがうお題', 0, 354, { ...HEAD, size: 32, color: PAL.red, alpha: a });
      text(c, 'それは 自分かも…', 0, 396, { ...HEAD, size: 26, color: PAL.ink, alpha: between(t, 90, 106) });
    }
    c.restore();
  } else text(c, 'お題は…', x, y + 154, { ...HEAD, size: 30, color: PAL.paperL, alpha: Math.abs(open) });
  if (me >= 0 && !s.fast) {
    // のぞき見よけ
    const w = Math.sin(v.time * 9) * 3;
    c.fillStyle = PAL.red;
    c.beginPath();
    c.roundRect(82 + w, 520, 376, 62, 16);
    c.fill();
    c.strokeStyle = PAL.paperL;
    c.lineWidth = 4;
    c.stroke();
    text(c, '画面を かくせ!', 270 + w, 552, { ...HEAD, size: 38, color: PAL.paperL });
    c.fillStyle = fade(PAL.nightX, 0.45);
    c.fillRect(0, 594, 540, 6);
    c.fillStyle = PAL.gold;
    c.fillRect(0, 594, 540 * clamp(1 - t / T.deal, 0, 1), 6);
  }
}
/** 人の描く画面。自分の絵だけ */
function drawing(v: View, s: S, t: number): void {
  const c = v.c;
  const me = v.me;
  if (me < 0 || !seated(s, me)) {
    for (const i of ALL) card(v, s, i, slotX(i), slotY(i) + (s.pen[i] ? Math.sin(v.time * 20 + i) * 2 : 0), GRID_K, -1);
    return;
  }
  fan(c, PAPER.x, PAPER.y, 1, false, v.px);
  const w = wordOf(s, me);
  const u = between(t, 0, 18);
  if (u < 1) {
    c.save();
    c.globalAlpha *= 1 - u;
    text(c, w.name, lerp(270, 96, u), lerp(244, 565, u), { ...HEAD, size: lerp(92, 26, u), color: PAL.ink, max: 420 });
    c.restore();
  }
  const on = s.pen[me] > 0;
  const tip: [number, number] = [s.tip[me * 2], s.tip[me * 2 + 1]];
  const ink = s.$ink[me];
  drawInk(c, ink, { cur: s.cur[me], open: ink.length === s.m[me] && on, ...(on ? { tip } : {}) });
  if (!s.n[me] && !on) {
    // さそい: 筆が、紙の上で輪をかく
    const a = v.time * 2.6;
    c.save();
    c.globalAlpha *= between(t, 12, 30);
    c.strokeStyle = fade(PAL.ink, 0.2);
    c.lineWidth = 10;
    c.lineCap = 'round';
    c.beginPath();
    c.arc(270, 270, 74, a - 3.4, a);
    c.stroke();
    brushPen(c, 270 + Math.cos(a) * 74, 270 + Math.sin(a) * 74, 1);
    text(c, '指で 描け!', 270, 402, { ...HEAD, size: 38, color: PAL.red });
    c.restore();
  }
  if (on) brushPen(c, tip[0], tip[1], 0.95, 0.9);
  myWord(v, w, 98, 566, u);
  // 描き直し
  const [rx, ry, rw, rh] = REDO;
  const off = !s.redo[me];
  c.save();
  if (off) c.globalAlpha *= 0.4;
  c.fillStyle = PAL.woodX;
  c.beginPath();
  c.roundRect(rx, ry + 5, rw, rh, 16);
  c.fill();
  c.fillStyle = off ? PAL.stoneD : PAL.wood;
  c.beginPath();
  c.roundRect(rx, ry, rw, rh - 2, 16);
  c.fill();
  c.strokeStyle = PAL.paperL;
  c.lineWidth = 3;
  c.stroke();
  text(c, '描き直し', rx + rw / 2, ry + 24, { ...HEAD, size: 28, color: PAL.paperL });
  text(c, off ? 'もう できない' : '1回だけ', rx + rw / 2, ry + 50, { size: 20, align: 'center', base: 'middle', color: PAL.goldL });
  c.restore();
}
function gap(v: View, s: S, t: number): void {
  const c = v.c;
  const T = tm(s);
  const me = v.me >= 0 && seated(s, v.me) ? v.me : -1;
  const u = s.fast || me < 0 ? 1 : between(t, 26, T.gap);
  c.save();
  c.globalAlpha *= u;
  for (const i of ALL) if (i !== me) card(v, s, i, slotX(i), slotY(i), GRID_K, -1);
  c.restore();
  if (me < 0) return;
  const open = Math.cos(u * Math.PI);
  card(v, s, me, lerp(PAPER.x, slotX(me), u), lerp(PAPER.y, slotY(me), u), lerp(1, GRID_K, u), Math.abs(open) < 0.02 ? 0.02 : open);
  if (!s.fast) {
    const a = between(t, 2, 8) * (1 - between(t, 30, 42));
    text(c, '筆を おけ!', 270, 290, { ...HEAD, size: 64 * (1.3 - 0.3 * a), color: PAL.paperL, stroke: PAL.red, strokeW: 11, alpha: a });
  }
}
function show(v: View, s: S, t: number): void {
  const c = v.c;
  const T = tm(s);
  if (s.fast) {
    for (const i of ALL) card(v, s, i, slotX(i), slotY(i), GRID_K, Math.sin((between(t, i * T.per, i * T.per + 12) - 0.5) * Math.PI));
    for (const i of ALL) if (t > i * T.per + 6) plate(v, s, i, slotX(i), slotY(i) + 104, 1);
    return;
  }
  const n = Math.min(4, Math.floor(t / T.per));
  const p = t - n * T.per;
  for (const i of ALL) {
    if (i === n) continue;
    card(v, s, i, slotX(i), slotY(i), GRID_K, i < n ? 1 : -1);
    if (i < n) plate(v, s, i, slotX(i), slotY(i) + 104, 1);
  }
  if (n > 3) return;
  const u = between(p, 0, 13) * (1 - between(p, 94, 107));
  shade2(c, 0.55 * u);
  const open = Math.sin((between(p, 9, 21) - 0.5) * Math.PI);
  const x = lerp(slotX(n), BIG.x, u);
  const y = lerp(slotY(n), BIG.y, u);
  const k = lerp(GRID_K, BIG.k, u) * (1 + 0.05 * Math.sin(clamp((p - 14) / 14, 0, 1) * Math.PI));
  fan(c, x, y, k, open < 0, v.px, open);
  if (open > 0) {
    // 描いた順に、早回しで見せる
    c.save();
    c.translate(x, y);
    c.scale(k * open, k);
    c.translate(-PAPER.x, -PAPER.y);
    drawInk(c, s.$ink[n], { k: clamp((p - 16) / 40, 0, 1) });
    c.restore();
    if (blank(s, n) && p > 34) text(c, '白紙!?', x, y, { ...HEAD, size: 90 * u, color: fade(PAL.red, 0.8) });
  }
  if (u > 0.05) {
    const col = colorOf(s, n);
    const z = spring((p - 12) / 12) * u;
    if (z > 0.02) {
      const name = `${nameOf(v, s, n)}の 絵!`;
      const w = Math.min(420, textWidth(c, name, { size: 40, font: 'head' }) + 100);
      c.save();
      c.translate(270, 88);
      c.scale(z, z);
      c.fillStyle = PAL.paperL;
      c.beginPath();
      c.roundRect(-w / 2 - 4, -30, w + 8, 60, 18);
      c.fill();
      c.fillStyle = col.deep;
      c.beginPath();
      c.roundRect(-w / 2, -26, w, 52, 15);
      c.fill();
      face(c, s, n, -w / 2 + 34, 2, 19);
      text(c, name, 26, 1, { ...HEAD, size: 38, color: PAL.paperL, max: w - 84 });
      c.restore();
    }
  }
}
/** 4枚を並べる。lit=押せる・選んだ所の印 */
function grid(v: View, s: S, o: { words?: number; hide?: number; mark?(): void } = {}): void {
  for (const i of ALL) if (i !== o.hide) card(v, s, i, slotX(i), slotY(i), GRID_K, 1);
  o.mark?.();
  for (const i of ALL) {
    const z = o.words ?? 0;
    const flip = Math.abs(Math.cos(z * Math.PI));
    v.c.save();
    v.c.translate(slotX(i), slotY(i) + 104);
    v.c.scale(1, Math.max(0.05, flip));
    plate(v, s, i, 0, 0, 1, z > 0.5 ? wordOf(s, i).name : undefined);
    v.c.restore();
  }
}
function voting(v: View, s: S, t: number): void {
  const c = v.c;
  const T = tm(s);
  const me = v.me;
  const mine = me >= 0 ? s.vote[me] : -1;
  const marks = (): void => {
    if (me < 0 || !seated(s, me)) return;
    if (mine >= 0) {
      const x = slotX(mine);
      const y = slotY(mine);
      c.save();
      c.translate(x, y);
      c.strokeStyle = PAL.red;
      c.lineWidth = 8 + Math.sin(v.time * 7) * 1.6;
      c.beginPath();
      c.roundRect(-116, -103, 232, 206, 62);
      c.stroke();
      c.restore();
      stamp(c, '狸?', x + 78, y - 66, 66, { angle: 0.16, k: 1 });
    } else
      // まだ選んでいない: 押せる3枚が、順に息をする
      for (const i of ALL) {
        if (i === me) continue;
        c.strokeStyle = fade(PAL.goldL, 0.35 + 0.65 * Math.max(0, Math.sin(v.time * 4 - i * 1.2)));
        c.lineWidth = 6;
        c.beginPath();
        c.roundRect(slotX(i) - 117, slotY(i) - 104, 234, 208, 62);
        c.stroke();
      }
  };
  grid(v, s, { mark: marks });
  const all = s.who.every((i) => s.vote[i] >= 0) && s.left <= T.hurry;
  const beat = s.left < 300 ? 1 + 0.06 * Math.max(0, Math.sin(v.time * 9)) : 1;
  c.save();
  c.translate(270, 82);
  c.scale(beat, beat);
  headline(c, all && !s.fast ? 'もうすぐ しめきり!' : mine >= 0 ? '言い合え! まだ 替えられる' : '狸は だれだ? 絵を さわれ!', 0, 30, all ? PAL.goldL : PAL.paperL, PAL.nightX, 0);
  c.restore();
  if (me >= 0 && seated(s, me)) myWord(v, wordOf(s, me), 88, 577, 0.94);
  heckle(v, s, t);
}
/** 票(顔の札)。種明かしの始めに、描いた人から飛んでいく */
function tokens(v: View, s: S, t: number): void {
  const c = v.c;
  const T = tm(s);
  const at = [0, 0, 0, 0];
  s.who.forEach((i, n) => {
    const to = s.vote[i];
    if (to < 0) return;
    const q = at[to]++;
    const p = (t - T.tok - n * T.tokGap + 18) / 18;
    if (p <= 0) return;
    const u = smooth(clamp(p, 0, 1));
    const x1 = slotX(to) - 74 + q * 46;
    const y1 = slotY(to) - 88;
    const x0 = slotX(i) - 60;
    const y0 = slotY(i) + 100;
    const x = lerp(x0, x1, u);
    const y = lerp(y0, y1, u) - Math.sin(u * Math.PI) * 40;
    const col = colorOf(s, i);
    const fadeOut = 1 - between(t, T.tok + n * T.tokGap + 22, T.tok + n * T.tokGap + 50);
    if (fadeOut > 0) {
      c.save();
      c.globalAlpha *= fadeOut * 0.85;
      c.strokeStyle = col.base;
      c.lineWidth = 6;
      c.lineCap = 'round';
      c.setLineDash([2, 12]);
      c.beginPath();
      c.moveTo(x0, y0);
      c.quadraticCurveTo((x0 + x1) / 2, (y0 + y1) / 2 - 60, x, y);
      c.stroke();
      c.restore();
    }
    const hit = clamp((p - 1) * 2.2, 0, 1);
    const z = 1 + (p > 1 ? 0.35 * (1 - hit) : 0.1);
    const lf = i === s.fox ? between(t, T.leaf, T.leaf + 14) : 0;
    c.save();
    c.translate(x, y);
    c.scale(z, z);
    if (lf > 0.5) leaf(c, 0, 0, 27, 0.4 + Math.sin(v.time * 4) * 0.2, PAL.paperL);
    else {
      c.scale(Math.max(0.05, 1 - lf * 2), 1);
      c.fillStyle = PAL.paperL;
      c.beginPath();
      c.arc(0, 0, 21, 0, 7);
      c.fill();
      c.fillStyle = col.base;
      c.beginPath();
      c.arc(0, 0, 18, 0, 7);
      c.fill();
      face(c, s, i, 0, 2, 12);
    }
    c.restore();
  });
}
/** 点の内わけを、うちわの上に札で出す */
function gains(v: View, s: S, t: number): void {
  const c = v.c;
  const T = tm(s);
  s.who.forEach((i, n) => {
    const p = t - T.point - n * 9;
    if (p <= 0) return;
    const list: [string, number, string][] = [];
    if (s.hit[i]) list.push(['狸を 当てた', s.hit[i], PAL.red]);
    if (s.clean[i]) list.push(['うたがわれず', s.clean[i], PAL.indigo]);
    if (s.sly[i]) list.push([s.caught ? '人を だませた' : '逃げ切った', s.sly[i], PAL.woodD]);
    if (!list.length) list.push([blank(s, i) ? '白紙は 0点' : i === s.fox ? '見やぶられた' : 'はずれ…', 0, PAL.stoneD]);
    list.forEach(([a, g, col], j) => {
      const z = spring((p - j * 10) / 13);
      if (z <= 0) return;
      c.save();
      c.translate(slotX(i), slotY(i) + 62 - (list.length - 1 - j) * 43);
      c.scale(z, z);
      c.fillStyle = PAL.paperL;
      c.beginPath();
      c.roundRect(-108, -21, 216, 41, 13);
      c.fill();
      c.fillStyle = col;
      c.beginPath();
      c.roundRect(-104, -17, 208, 33, 10);
      c.fill();
      text(c, a, g ? -94 : 0, 0, { size: 22, font: 'head', align: g ? 'left' : 'center', base: 'middle', color: PAL.paperL, max: 146 });
      if (g) text(c, `+${g}`, 95, 0, { size: 27, font: 'head', align: 'right', base: 'middle', color: PAL.goldL });
      c.restore();
    });
  });
}
/** どろんの煙。紙を切った雲が、外へふくらんで消える */
function cloud(c: C2D, x: number, y: number, t: number): void {
  if (t > 34) return;
  const u = 1 - (1 - t / 34) ** 2;
  for (const [n, r0, col] of [[11, 168, '#cfc6dc'], [11, 160, PAL.paperL], [6, 62, PAL.paperL]] as const)
    for (let k = 0; k < n; k++) {
      const a = (k / n) * Math.PI * 2 + n;
      const d = r0 * (0.75 + 0.75 * u);
      const r = Math.max(0, (n > 6 ? 78 : 92) * (1 + 0.4 * u) * (1 - u ** 3) * (0.8 + 0.3 * Math.sin(k * 2.4)));
      if (r < 16) continue;
      c.fillStyle = col;
      c.beginPath();
      c.arc(x + Math.cos(a) * d * 1.12 + (col === '#cfc6dc' ? 5 : 0), y + Math.sin(a) * d * 0.86 + (col === '#cfc6dc' ? 9 : 0), r, 0, 7);
      c.fill();
    }
}
/** 「狸は」を探して回る灯り。止まる所は、狸の席 */
function lamp(s: S, t: number): number {
  const T = tm(s);
  const u = clamp((t - T.roll) / (T.find - T.roll), 0, 1);
  const total = s.fast ? 4 : 13;
  const left = Math.floor(total * (1 - u) * (1 - u) + 0.001);
  return [0, 1, 3, 2][(([0, 1, 3, 2].indexOf(s.fox) - left) % 4 + 4) % 4];
}
function telling(v: View, s: S, t: number): void {
  const c = v.c;
  const T = tm(s);
  const f = s.fox;
  const fx = slotX(f);
  const fy = slotY(f);
  const back = between(t, T.back, T.back + 18);
  const zoom = between(t, T.find + 6, T.find + 22) * (1 - back);
  const words = clamp((t - T.word) / 18, 0, 1);
  grid(v, s, { words, ...(zoom > 0 ? { hide: f } : {}) });
  tokens(v, s, t);
  if (t < T.roll) headline(c, s.who.some((i) => s.vote[i] >= 0) ? 'あやしまれたのは…' : 'だれも 入れなかった!', 84, 34);
  if (t >= T.roll && t < T.find + 6) {
    // 暗くして、灯りの当たった1枚だけを見せる
    const l = lamp(s, t);
    c.save();
    c.beginPath();
    c.rect(0, 52, 540, 548);
    c.roundRect(slotX(l) - 122, slotY(l) - 109, 244, 236, 60);
    c.fillStyle = fade(PAL.nightX, 0.72 * between(t, T.roll, T.roll + 10));
    c.fill('evenodd');
    c.strokeStyle = PAL.goldL;
    c.lineWidth = 7;
    c.beginPath();
    c.roundRect(slotX(l) - 122, slotY(l) - 109, 244, 236, 60);
    c.stroke();
    c.restore();
    headline(c, '狸は…', 86, 46, PAL.goldL);
  }
  if (zoom > 0) {
    shade2(c, 0.72 * zoom);
    const wait = clamp((t - T.find - 14) / (T.poof - T.find - 14), 0, 1);
    const out = t >= T.poof;
    const sh = out ? 0 : Math.sin(t * 2.1) * 9 * wait;
    const x = lerp(fx, BIG.x, zoom) + sh;
    const y = lerp(fy, BIG.y, zoom);
    const k = lerp(GRID_K, BIG.k, zoom) * (out ? 1 : 1 + 0.1 * wait * wait);
    card(v, s, f, x, y, k, 1, !out || back > 0.3);
    if (out) {
      const p = (t - T.poof) / 16;
      const judged = t >= T.judge;
      const mood = !judged ? 'pop' : s.caught ? 'cry' : 'smug';
      const tilt = !judged ? 0 : Math.sin(clamp((t - T.judge) / 12, 0, 1) * Math.PI) * 0.09;
      c.save();
      c.translate(x, y + 205 * k + 14);
      c.rotate(tilt);
      c.scale(1, 0.5 + 0.5 * spring(p));
      tanuki(c, 0, 0, 356 * k, mood, v.time);
      c.restore();
      cloud(c, x, y - 10, t - T.poof);
      const inked = t - T.judge - 13;
      if (judged && inked > 0 && back < 0.4) {
        // 朱が沈まないように、はんこの下に紙を敷く
        c.save();
        c.translate(430, 470);
        c.rotate(s.caught ? -0.16 : 0.14);
        c.fillStyle = PAL.paperL;
        c.beginPath();
        c.roundRect(-72, -72, 144, 144, 26);
        c.fill();
        c.restore();
      }
      if (judged && back < 0.4) stamp(c, s.caught ? '御用' : '逃げ切り', 430, 470, 128, { angle: s.caught ? -0.16 : 0.14, color: s.caught ? PAL.red : PAL.leafD, k: clamp((t - T.judge) / 30, 0, 1) });
    }
    if (t >= T.poof + 4 && back < 0.5) {
      const z = spring((t - T.poof - 4) / 14);
      c.save();
      c.translate(270, 88);
      c.scale(z, z);
      headline(c, `狸は ${nameOf(v, s, f)}!`, 0, 54, PAL.goldL, PAL.redD, 0);
      c.restore();
    } else if (t < T.poof) headline(c, '狸は…', 86, 46, PAL.goldL);
  }
  if (back > 0.9) {
    // 元の場所へ戻り、絵の角に小さな狸が座る
    tanuki(c, fx + (f % 2 ? 72 : 88), fy + 38, 100, s.caught ? 'cry' : 'smug', v.time);
    if (words > 0) {
      const a = wordOf(s, f).name;
      const b = wordOf(s, f === 0 ? 1 : 0).name;
      const z = spring((t - T.word) / 14);
      c.save();
      c.translate(270, 82);
      c.scale(z, z);
      for (const [q, label, w, col] of [[-1, 'みんな', b, PAL.indigo], [1, '狸', a, PAL.red]] as const) {
        c.fillStyle = PAL.paperL;
        c.beginPath();
        c.roundRect(q * 133 - 131, -25, 262, 50, 14);
        c.fill();
        c.fillStyle = col;
        c.beginPath();
        c.roundRect(q * 133 - 128, -22, q < 0 ? 84 : 52, 44, 12);
        c.fill();
        const cut = q < 0 ? 84 : 52;
        text(c, label, q * 133 - 128 + cut / 2, 0, { ...HEAD, size: 22, color: PAL.paperL });
        text(c, w, q * 133 - 128 + cut + (256 - cut) / 2, 0, { ...HEAD, size: 30, color: PAL.ink, max: 246 - cut });
      }
      c.restore();
    }
  }
  if (t >= T.point) gains(v, s, t);
}

export function draw(v: View, s: S, prev: S): void {
  const c = v.c;
  const T = tm(s);
  const t = s.ph === prev.ph ? s.t - 1 + v.a : Math.max(0, s.t - 1 + v.a);
  backdrop(v);
  if (s.k < 2) warm(c);
  v.parts.draw(c, 'back');
  if (s.ph === DEAL) deal(v, s, t);
  else if (s.ph === DRAW) drawing(v, s, t);
  else if (s.ph === GAP) gap(v, s, t);
  else if (s.ph === SHOW) show(v, s, t);
  else if (s.ph === VOTE) voting(v, s, t);
  else telling(v, s, t);
  v.parts.draw(c, 'front');
  drawPops(v);
  chips(v, s);
  if (s.ph === DRAW && !s.fast) hudTime(v, T.draw - s.t, 5);
  if (s.ph === VOTE && !s.fast) hudTime(v, s.left, 5);
}

// ───────── 出来事 ─────────
export function onFx(v: View, name: string, x: number, y: number, a: number, b: number): void {
  const mine = v.me === a;
  switch (name) {
    case 'tanuki_open': return snd(v, 'tanuki_mekuri');
    case 'tanuki_start': return snd(v, 'count_go');
    case 'tanuki_pen': return snd(v, 'tanuki_fude', x, { who: a, own: true });
    case 'tanuki_redo':
      if (mine) v.parts.emit('dust', x, y), pop(v, 'まっしろ!', x, y, { size: 40, color: PAL.red, edge: PAL.paperL });
      return snd(v, 'tanuki_mekuri', x, { who: a, own: true });
    case 'tanuki_dry':
      if (mine) pop(v, '墨が 切れた!', x, y - 40, { size: 32, life: 1.4 });
      return snd(v, 'ui_error', x, { who: a, own: true });
    case 'tanuki_tick': return snd(v, 'tick');
    case 'tanuki_stop': return snd(v, 'whistle');
    case 'tanuki_flip':
      snd(v, 'tanuki_mekuri', 270, { rate: 1 + a * 0.06 });
      return snd(v, 'drum_don', 270, { vol: 0.8 });
    case 'tanuki_ask': return snd(v, 'count');
    case 'tanuki_own':
      if (mine) pop(v, '自分の絵だ!', x, y, { size: 32 });
      return snd(v, 'ui_error', x, { who: a, own: true });
    case 'tanuki_pick': return snd(v, 'tanuki_han', x, { who: a });
    case 'tanuki_all': return snd(v, 'bell');
    case 'tanuki_lock': return snd(v, 'drum_ka');
    case 'tanuki_tok': return snd(v, 'drum_don', x, { rate: 0.9 + b * 0.1 });
    case 'tanuki_roll': return snd(v, 'drum_roll');
    case 'tanuki_find': return snd(v, 'drum_ka');
    case 'tanuki_poof':
      if (mine) v.shake(7);
      return snd(v, 'tanuki_doron');
    case 'tanuki_judge':
      if (b) v.parts.emit('sweat', x, y - 120);
      else v.parts.emit('confetti', x, y - 100);
      return snd(v, b ? 'tanuki_goyo' : 'tanuki_ponpoko');
    case 'tanuki_leaf':
      v.parts.emit('leaf', x, y);
      pop(v, '狸の票は 葉っぱ!', x, y + 34, { size: 26, life: 1.5, color: PAL.leafL });
      return snd(v, 'swap', x);
    case 'tanuki_word': return snd(v, 'tanuki_mekuri');
    case 'tanuki_point':
      if (mine) v.parts.emit('coin', x, y);
      return snd(v, 'medal', x, { who: a });
  }
}

export function icon(c: C2D, r: number, t: number): void {
  c.save();
  c.scale(r / 100, r / 100);
  c.translate(0, -12);
  c.scale(0.38, 0.38);
  fan(c, 0, 0, 0.98, false, 1);
  c.restore();
  void t;
  c.save();
  tanuki(c, 0, r * 0.68, r * 1.3, 'smug', 0.2);
  c.restore();
}
