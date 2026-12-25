// 落とし穴の絵と、出来事の音・粒・言葉。盤面は書き換えない。秘密は v.me の人にだけ描く
import { drawFace, drawHero } from '../../art/hero.ts';
import type { HeroMood, HeroPose } from '../../art/hero.ts';
import { bake, hash, pattern, whenLost } from '../../art/ink.ts';
import { panel, text, textWidth } from '../../art/ui.ts';
import { clamp, lerp, smooth } from '../../core/dmath.ts';
import { BH, BW } from '../../core/types.ts';
import type { Seat, View } from '../../core/types.ts';
import { PAL, actor, drawPops, fade, fair, hero, hudScores, hudTime, mark, pop, seatCol, shade, snd } from '../kit.ts';
import { CH, NAME, TONE, card, cracks, fan, koban } from './cards.ts';
import './sound.ts';
import { BACK, FALL, FALL_T, FLOOR, HANG, N, POND, PT_AT, ROUNDS, SAY_T, SHOW, STOP, WALK, badCount, canSay, cx, floorOf, isLast, left } from './rule.ts';
import type { S } from './rule.ts';

type C2D = CanvasRenderingContext2D;
const TAU = Math.PI * 2;
/** 札の上端、池の水ぎわ */
const TOP = FLOOR + 11;
const SHORE = 446;
const GO = '#c22348';
const OK = '#1f7a45';
const out = (k: number): number => 1 + 2.2 * (k - 1) ** 3 + 1.2 * (k - 1) ** 2;

// ---- 池 ----
let pond: HTMLCanvasElement | null = null;
whenLost(() => (pond = null));
function drawPond(v: View): void {
  const c = v.c;
  pond ??= bake(BW, BH - SHORE + 20, Math.min(2, Math.max(1, v.px)), (g) => {
    g.translate(0, 20 - SHORE);
    g.fillStyle = PAL.paperL;
    g.fillRect(0, SHORE - 5, BW, 5);
    g.fillStyle = '#2a79ad';
    g.fillRect(0, SHORE, BW, 200);
    g.fillStyle = '#1f6091';
    g.fillRect(0, SHORE + 62, BW, 200);
    g.fillStyle = pattern(g, 'seigaiha', fade(PAL.waterL, 0.22), 2.2);
    g.fillRect(0, SHORE + 26, BW, 200);
    g.fillStyle = fade(PAL.nightX, 0.42);
    g.fillRect(0, SHORE, BW, 12);
    for (let i = 0; i < 16; i++) {
      g.fillStyle = fade(PAL.waterL, 0.5);
      g.beginPath();
      g.ellipse(hash(i, 2) * BW, SHORE + 20 + hash(i, 5) * 70, 12 + hash(i, 8) * 24, 2, 0, 0, TAU);
      g.fill();
    }
    // はすの葉と花
    const leaf = (x: number, y: number, r: number): void => {
      for (const [d, col] of [[2.5, PAL.paperL], [0, '#3f9a55']] as const) {
        g.fillStyle = col;
        g.beginPath();
        g.moveTo(x, y);
        g.ellipse(x, y, r + d, (r + d) * 0.36, 0, 0.5, TAU + 0.1);
        g.closePath();
        g.fill();
      }
      g.strokeStyle = '#2c7340';
      g.lineWidth = 1.6;
      g.beginPath();
      for (let i = 1; i < 7; i++) {
        const a = 0.5 + (i / 7) * 5.9;
        g.moveTo(x, y);
        g.lineTo(x + Math.cos(a) * r * 0.8, y + Math.sin(a) * r * 0.29);
      }
      g.stroke();
    };
    leaf(36, 566, 34);
    leaf(96, 586, 22);
    leaf(506, 572, 36);
    leaf(446, 590, 20);
    for (const [x, y] of [[62, 556], [476, 562]] as const)
      for (let k = 0; k < 2; k++)
        for (let i = -2; i <= 2; i++) {
          g.save();
          g.translate(x, y);
          g.rotate(i * 0.5);
          g.fillStyle = k ? (i & 1 ? '#ffb4c6' : '#ff93ad') : PAL.paperL;
          g.beginPath();
          g.ellipse(0, -9, 5 + (k ? 0 : 2), 11 + (k ? 0 : 2), 0, 0, TAU);
          g.fill();
          g.restore();
        }
  });
  c.drawImage(pond, 0, SHORE - 20, BW, BH - SHORE + 20);
}
// ---- 床 ----
/** 床と床の間の杭。床が抜けても残る */
function post(c: C2D, x: number): void {
  c.fillStyle = PAL.paperL;
  c.fillRect(x - 6, FLOOR - 6, 12, SHORE - FLOOR + 22);
  c.fillStyle = PAL.woodD;
  c.fillRect(x - 4, FLOOR - 4, 8, SHORE - FLOOR + 19);
  c.fillStyle = PAL.wood;
  c.fillRect(x - 4, FLOOR - 4, 4.5, SHORE - FLOOR + 19);
  c.fillStyle = PAL.waterL;
  c.beginPath();
  c.ellipse(x, SHORE + 16, 12, 3, 0, 0, TAU);
  c.fill();
  c.fillStyle = PAL.michiD;
  c.fillRect(x - 5, FLOOR + 40, 10, 9);
}
/** 1枚の床。w は横の縮み(めくる時) mine は、いま自分が乗っている色 */
function tile(c: C2D, s: S, f: number, dy: number, w: number, back: boolean, mine: string): void {
  c.save();
  c.translate(cx(f), dy);
  c.scale(Math.max(0.03, w), 1);
  c.lineJoin = 'round';
  c.beginPath();
  c.moveTo(-35, FLOOR - 9);
  c.lineTo(35, FLOOR - 9);
  c.lineTo(40, TOP + 2);
  c.lineTo(-40, TOP + 2);
  c.closePath();
  c.strokeStyle = PAL.ink;
  c.lineWidth = 6;
  c.stroke();
  c.strokeStyle = mine || PAL.paperL;
  c.lineWidth = 3.4;
  c.stroke();
  c.fillStyle = back ? PAL.woodD : TONE[s.mark[f]];
  c.fill();
  c.fillStyle = fade(PAL.white, 0.24);
  c.fillRect(-34, FLOOR - 8, 68, 5);
  if (back) {
    c.fillStyle = PAL.ink;
    c.beginPath();
    c.roundRect(-41.5, TOP - 1.5, 83, CH + 3, 9);
    c.fill();
    c.fillStyle = '#7d1f31';
    c.beginPath();
    c.roundRect(-40, TOP, 80, CH, 8);
    c.fill();
    c.strokeStyle = PAL.gold;
    c.lineWidth = 2.5;
    c.strokeRect(-32, TOP + 8, 64, CH - 16);
  } else card(c, s.mark[f], -40, TOP);
  if (mine && !back) {
    c.strokeStyle = mine;
    c.lineWidth = 4.5;
    c.beginPath();
    c.roundRect(-39, TOP + 1, 78, CH - 2, 8);
    c.stroke();
  }
  c.restore();
}
/** 自分だけに見える、落ちる床のしるし */
function doom(c: C2D, f: number, k: number, t: number): void {
  if (k <= 0) return;
  c.save();
  c.translate(cx(f), TOP);
  c.globalAlpha *= clamp(k * 1.6, 0, 1);
  c.fillStyle = fade('#3a0a18', 0.34);
  c.beginPath();
  c.roundRect(-40, 0, 80, 70, 8);
  c.fill();
  cracks(c, -40, 0);
  const z = 1 + 0.05 * Math.sin(t * 6) + (1 - clamp(k, 0, 1)) * 0.8;
  c.translate(0, 36);
  c.rotate(-0.09);
  c.scale(z, z);
  c.fillStyle = PAL.ink;
  c.beginPath();
  c.roundRect(-39, -17, 78, 34, 7);
  c.fill();
  c.fillStyle = PAL.paperL;
  c.beginPath();
  c.roundRect(-37, -15, 74, 30, 6);
  c.fill();
  text(c, '落ちる', 0, 0.5, { size: 23, font: 'head', align: 'center', base: 'middle', color: GO, max: 70 });
  c.restore();
}
/** 抜けた所に出す、種明かし。「この床を知っていた人」の顔と、だまして取った点 */
function hole(v: View, s: S, f: number, k: number): void {
  const c = v.c;
  c.fillStyle = fade(PAL.nightX, 0.74);
  c.beginPath();
  c.roundRect(cx(f) - 39, FLOOR - 4, 78, SHORE - FLOOR + 2, 6);
  c.fill();
  // 割れ残り
  c.fillStyle = TONE[s.mark[f]];
  c.beginPath();
  c.moveTo(cx(f) - 39, FLOOR - 7);
  c.lineTo(cx(f) - 27, FLOOR - 7);
  c.lineTo(cx(f) - 33, FLOOR + 1);
  c.lineTo(cx(f) - 34, FLOOR + 12);
  c.lineTo(cx(f) - 39, FLOOR + 5);
  c.moveTo(cx(f) + 39, FLOOR - 7);
  c.lineTo(cx(f) + 25, FLOOR - 7);
  c.lineTo(cx(f) + 32, FLOOR + 3);
  c.lineTo(cx(f) + 39, FLOOR + 14);
  c.fill();
  if (k <= 0) return;
  const by = s.who.filter((i) => s.know[i].includes(f));
  c.save();
  c.translate(cx(f), TOP + 47);
  const z = Math.max(0.01, out(clamp(k, 0, 1)));
  c.scale(z, z);
  text(c, '知ってた', 0, -30, { size: 20, font: 'head', align: 'center', base: 'middle', color: PAL.goldL, max: 66 });
  by.forEach((i, n) => {
    const x = by.length === 1 ? 0 : (n - 0.5) * 38;
    const own = s.fell[i] === 1 && s.at[i] === f;
    const got = s.who.filter((j) => j !== i && s.at[j] === f).length;
    drawFace(c, i as Seat, x, 5, by.length === 1 ? 19 : 15.5, own ? 'dizzy' : got ? 'smug' : 'normal');
    if (own) text(c, '自分も', x, 38, { size: 20, font: 'head', align: 'center', base: 'middle', color: PAL.waterL, max: by.length === 1 ? 70 : 38 });
    else if (got) text(c, `+${got * (isLast(s) ? 2 : 1)}`, x, 38, { size: 26, font: 'head', align: 'center', base: 'middle', color: PAL.goldL, stroke: seatCol(i).deep, strokeW: 4 });
  });
  c.restore();
}
/** 抜けて落ちていく札 */
function debris(c: C2D, s: S, f: number, t: number): void {
  const y = 0.42 * t * t;
  if (y > 190) return;
  c.save();
  c.beginPath();
  c.rect(0, 0, BW, SHORE + 34);
  c.clip();
  c.translate(cx(f), TOP + CH / 2 + y);
  c.rotate((hash(f, s.round) - 0.5) * 0.05 * t);
  card(c, s.mark[f], -40, -CH / 2);
  cracks(c, -40, -CH / 2);
  c.restore();
}

/** 床の下に吊るした小判。残った人の頭の上へ飛ぶ。床が抜ければ、いっしょに池へ */
function prize(v: View, s: S, f: number, t: number, since: number): void {
  const c = v.c;
  if (s.ph === WALK && t < 18) return;
  const x = cx(f);
  let y = SHORE + 32;
  let z = s.ph === WALK ? out(clamp((t - 18) / 9, 0, 1)) : 1;
  const sunk = s.ph >= HANG && s.bad[f] === 1;
  if (sunk) {
    const u = since - 12;
    if (u > 0) y += 0.3 * u * u;
    if (y > SHORE + 80) return;
    z *= clamp((SHORE + 80 - y) / 30, 0, 1);
  }
  if (s.ph === SHOW && s.who.some((i) => !s.fell[i] && s.at[i] === f)) {
    const u = clamp(t / PT_AT, 0, 1);
    if (u >= 1) return;
    koban(c, x - 30 * u, lerp(y, FLOOR - 122, smooth(u)), 1, t * 0.8);
    return;
  }
  if (!sunk) {
    c.strokeStyle = PAL.ink;
    c.lineWidth = 5;
    c.beginPath();
    c.moveTo(x - 16, TOP + CH);
    c.lineTo(x - 16, y - 12);
    c.stroke();
    c.strokeStyle = PAL.red;
    c.lineWidth = 2.4;
    c.stroke();
  }
  if (z <= 0.02) return;
  koban(c, x - 16, y, z, Math.sin(v.time * 2 + f) * 0.5);
  if (sunk && since > 12) return;
  text(c, `+${isLast(s) ? 4 : 2}`, x + 18, y + 1, { size: 27 * z, font: 'head', align: 'center', base: 'middle', color: PAL.goldL, stroke: PAL.ink, strokeW: 4.5 });
}

// ---- 言葉 ----
function sayBubble(v: View, s: S, i: number, lift: number): void {
  const c = v.c;
  const q = s.say[i];
  const col = seatCol(i);
  const k = clamp((SAY_T - q.k + v.a) / 8, 0, 1);
  const w = 132;
  const h = 54;
  const b = s.b[i];
  c.save();
  c.translate(clamp(b.x, w / 2 + 6, BW - w / 2 - 6), FLOOR - 88 - lift);
  const z = Math.max(0.01, out(k)) * (q.k < 8 ? q.k / 8 : 1);
  c.scale(z, z);
  const tail = clamp(b.x, w / 2 + 6, BW - w / 2 - 6) - b.x;
  c.lineJoin = 'round';
  c.beginPath();
  c.roundRect(-w / 2, -h - 10, w, h, 14);
  c.moveTo(-tail - 10, -11);
  c.lineTo(-tail, 1 + (lift ? 6 : 0));
  c.lineTo(-tail + 10, -11);
  c.closePath();
  c.strokeStyle = PAL.ink;
  c.lineWidth = 8;
  c.stroke();
  c.strokeStyle = col.base;
  c.lineWidth = 5;
  c.stroke();
  c.fillStyle = PAL.paperL;
  c.fill();
  card(c, s.mark[q.f], -w / 2 + 9, -h - 6, 0.44);
  text(c, q.ok ? '平気!' : 'だめ!', 22, -h / 2 - 9, { size: 28, font: 'head', align: 'center', base: 'middle', color: q.ok ? OK : GO, max: 80 });
  c.restore();
}
/** 始めに大きく出る、自分だけの秘密 */
function secret(v: View, s: S, t: number): void {
  const len = s.round === 0 ? 118 : 84;
  if (v.me < 0 || t < 12 || t > len) return;
  const c = v.c;
  const f = s.know[v.me];
  const a = clamp((t - 12) / 9, 0, 1);
  const e = smooth(clamp((t - len + 14) / 14, 0, 1)); // 下の控えの札へ、しまう
  c.save();
  c.translate(270, lerp(136, 566, e));
  const z = Math.max(0.01, out(a)) * lerp(1, 0.4, e);
  c.scale(z, z);
  c.globalAlpha *= 1 - e * 0.5;
  const cw = 78 + (f.length - 1) * 70;
  const w = cw + 290;
  panel(c, -w / 2, -55, w, 110, { kind: 'paper', r: 16 });
  c.strokeStyle = GO;
  c.lineWidth = 5;
  c.beginPath();
  c.roundRect(-w / 2 + 4, -51, w - 8, 102, 13);
  c.stroke();
  f.forEach((g, n) => {
    c.save();
    c.translate(-w / 2 + 52 + n * 70, 0);
    c.rotate((n % 2 ? 1 : -1) * 0.05 + Math.sin(v.time * 9 + n) * 0.03);
    card(c, s.mark[g], -33, -42, 0.81);
    cracks(c, -33, -42, 0.81);
    c.restore();
  });
  const x = -w / 2 + cw + 154;
  text(c, 'ほかの人には 見えない', x, -29, { size: 22, align: 'center', base: 'middle', weight: 800, color: PAL.ink, max: 236 });
  text(c, f.length === 1 ? `「${NAME[s.mark[f[0]]]}」が 落ちる!` : `${f.map((g) => NAME[s.mark[g]]).join('と')}が落ちる!`, x - 3, 15, { size: 40, font: 'head', align: 'center', base: 'middle', color: GO, max: 240 });
  c.restore();
}
/** 下にずっと残る控え。結果では、何点もらったか */
function strip(v: View, s: S, t: number): void {
  if (v.me < 0 || !s.who.includes(v.me)) return;
  const c = v.c;
  const i: number = v.me;
  if (s.ph === SHOW) {
    const mul = isLast(s) ? 2 : 1;
    const got: [string, string][] = [];
    if (!s.fell[i]) got.push([`残った +${2 * mul}`, PAL.paperL]);
    if (!s.fell[i] && s.coin[s.at[i]]) got.push([`小判 +${2 * mul}`, PAL.goldL]);
    if (s.trick[i]) got.push([`だました +${s.trick[i] * mul}`, PAL.michiL]);
    if (!got.length) got.push(['0点…', PAL.waterL]);
    const o = { size: 26, font: 'head' as const, max: 170 };
    const ws = got.map(([q]) => Math.min(170, textWidth(c, q, o)));
    const w = ws.reduce((a, b) => a + b, 0) + got.length * 22 + 70;
    const z = out(clamp(t / 9, 0, 1));
    c.save();
    c.translate(270, 568);
    c.scale(z, z);
    panel(c, -w / 2, -25, w, 50, { kind: 'dark', r: 14 });
    drawFace(c, i as Seat, -w / 2 + 34, 3, 16, s.fell[i] ? 'dizzy' : s.trick[i] ? 'smug' : 'happy');
    let x = -w / 2 + 68;
    got.forEach(([q, col], n) => {
      text(c, q, x, 1, { ...o, base: 'middle', color: col });
      x += ws[n] + 22;
    });
    c.restore();
    return;
  }
  const from = s.ph === WALK ? (s.round === 0 ? 112 : 78) : 0;
  if (s.ph === WALK && t < from) return;
  const f = s.know[i];
  const label = `「${f.map((g) => NAME[s.mark[g]]).join('・')}」が落ちる`;
  const o = { size: 27, font: 'head' as const };
  const w = f.length * 42 + textWidth(c, label, o) + 34;
  c.save();
  c.translate(270, 566);
  const z = s.ph === WALK ? out(clamp((t - from) / 9, 0, 1)) : 1;
  c.scale(z, z);
  panel(c, -w / 2, -27, w, 54, { kind: 'paper', r: 13 });
  c.strokeStyle = GO;
  c.lineWidth = 3.5;
  c.beginPath();
  c.roundRect(-w / 2 + 3, -24, w - 6, 48, 10);
  c.stroke();
  f.forEach((g, n) => {
    card(c, s.mark[g], -w / 2 + 11 + n * 42, -22, 0.42);
    cracks(c, -w / 2 + 11 + n * 42, -22, 0.42);
  });
  text(c, label, -w / 2 + f.length * 42 + 17, 1, { ...o, base: 'middle', color: GO });
  c.restore();
}
/** 「ここ だめ!」「ここ 平気!」のボタンの場所 */
export const TALK = [
  { key: 'ng', x: 12, y: 496, w: 142, h: 40, s: 'ここ だめ!' },
  { key: 'ok', x: 386, y: 496, w: 142, h: 40, s: 'ここ 平気!' },
] as const;
function talk(v: View, s: S): void {
  if (v.demo || v.me < 0 || !s.who.includes(v.me) || s.ph !== WALK || s.pk <= 30 || left(s) <= 40) return;
  const c = v.c;
  const on = canSay(s, v.me);
  c.save();
  c.globalAlpha *= on ? 1 : 0.45;
  for (const b of TALK) {
    c.fillStyle = PAL.ink;
    c.beginPath();
    c.roundRect(b.x - 3, b.y - 3, b.w + 6, b.h + 9, 14);
    c.fill();
    c.fillStyle = b.key === 'ng' ? PAL.michi : PAL.leafD;
    c.beginPath();
    c.roundRect(b.x, b.y, b.w, b.h, 11);
    c.fill();
    text(c, b.s, b.x + b.w / 2, b.y + b.h / 2 + 1, { size: 23, font: 'head', align: 'center', base: 'middle', color: PAL.paperL, stroke: PAL.ink, strokeW: 3.5, max: b.w - 12 });
  }
  c.restore();
}
/** 結果の見出し。だれが知っていたか */
function headline(v: View, s: S, t: number): void {
  if (s.ph !== SHOW || t < 3) return;
  const c = v.c;
  const down = s.who.filter((i) => s.fell[i]);
  const most = Math.max(...s.who.map((i) => s.trick[i]));
  const sly = most > 0 ? s.who.filter((i) => s.trick[i] === most) : [];
  const own = down.filter((i) => s.know[i].includes(s.at[i]));
  let msg = '全員 ぶじ!';
  let face: number[] = [];
  let mood: HeroMood = 'happy';
  if (down.length === s.who.length) msg = '全員 どぼん!';
  else if (sly.length === 1) (msg = `${v.names[sly[0]]}は 知っていた!`), (face = sly), (mood = 'smug');
  else if (sly.length) (msg = 'は 知っていた!'), (face = sly), (mood = 'smug');
  else if (own.length) (msg = `${v.names[own[0]]} 知ってて落ちた!`), (face = [own[0]]), (mood = 'dizzy');
  const o = { size: 36, font: 'head' as const };
  const tw = Math.min(360, textWidth(c, msg, o));
  const fw = face.length * 46;
  const a = clamp((t - 3) / 9, 0, 1);
  c.save();
  c.translate(270, 128);
  c.scale(1, Math.max(0.01, out(a)));
  c.fillStyle = fade(PAL.ink, 0.86);
  c.fillRect(-270, -32, BW, 64);
  c.fillStyle = down.length ? PAL.michi : PAL.gold;
  c.fillRect(-270, -32, BW, 4);
  c.fillRect(-270, 28, BW, 4);
  let x = -(tw + fw) / 2;
  for (const i of face) (drawFace(c, i as Seat, x + 20, 5, 18, mood), (x += 46));
  text(c, msg, x + 4, 1, { ...o, base: 'middle', color: PAL.paperL, max: 360 });
  c.restore();
}

// ---- 主役 ----
/** 池から突き出た両足。水の中の顔は、目が回っている */
function legs(v: View, i: number, x: number, W: number, u: number, sly: boolean): void {
  const c = v.c;
  const col = seatCol(i);
  const ell = (rx: number, ry: number, dy: number, fill: string): void => {
    c.fillStyle = fill;
    c.beginPath();
    c.ellipse(x, W + dy, rx, ry, 0, 0, TAU);
    c.fill();
  };
  c.save();
  c.globalAlpha *= 0.62;
  c.translate(x, W + 19);
  c.rotate(Math.PI);
  drawFace(c, i as Seat, 0, 0, 13, 'dizzy');
  c.restore();
  const w = Math.sin(v.time * 5 + i);
  ell(27 + w * 2, 8, 0, PAL.waterL);
  ell(22, 6, 0.5, '#1b5583');
  c.save();
  c.beginPath();
  c.rect(0, 0, BW, W + 1);
  c.ellipse(x, W + 1, 22, 6, 0, 0, Math.PI);
  c.clip();
  c.lineCap = c.lineJoin = 'round';
  const kick = v.time * 9 + i * 1.7;
  const one = (d: number): void => {
    const bend = Math.sin(kick + (d > 0 ? 0 : 2.4)) * 4;
    const h = 40 * u;
    const kx = x + d * 9 + bend * 0.5;
    const fx = x + d * 12 + bend;
    const pass = (lw: number, s1: string, s2: string): void => {
      c.lineWidth = lw;
      c.strokeStyle = s1;
      c.beginPath();
      c.moveTo(x + d * 5, W + 12);
      c.quadraticCurveTo(kx, W - h * 0.5, fx, W - h);
      c.stroke();
      c.strokeStyle = s2;
      c.beginPath();
      c.moveTo(fx - d * 1.5, W - h - 1);
      c.lineTo(fx + d * 6.5, W - h - 4 + bend * 0.6);
      c.stroke();
    };
    pass(16.5, PAL.paperL, PAL.paperL);
    pass(11.5, col.deep, col.deep);
    pass(9, col.base, PAL.paperD);
    c.lineWidth = 3.2;
    c.strokeStyle = PAL.michiD;
    c.beginPath();
    c.moveTo(fx - 3, W - h + 5);
    c.lineTo(fx + 3, W - h + 5);
    c.stroke();
  };
  one(-1);
  one(1);
  c.restore();
  if (sly) fan(c, x, W - 46 * u, 26, Math.sin(v.time * 13) * 0.5, i === 1 ? PAL.indigoL : PAL.red);
}
function people(v: View, s: S, prev: S, t: number): void {
  const c = v.c;
  // 自分は、いちばん手前
  const seq = [...s.who].sort((a, b) => (a === v.me ? 1 : 0) - (b === v.me ? 1 : 0));
  for (const i of seq) {
    const b = s.b[i];
    if (s.ph === WALK) {
      if (b.y <= FLOOR + 1) shade(c, b.x, FLOOR + 1, 22 - (FLOOR - b.y) * 0.08);
      const hopping = s.back[i] === 1 && s.pk <= BACK;
      const r = left(s);
      const o: Partial<HeroPose> = hopping ? { act: 'jump', mood: 'normal' } : r < 60 && b.on && Math.abs(b.vx) < 0.6 ? { mood: 'scared' } : {};
      actor(v, i, b, prev.b[i], o);
      mark(v, i, b.x, b.y, 78, s.k);
      continue;
    }
    if (s.ph === STOP) {
      // 腰が抜けて、ひざが笑う
      shade(c, b.x, FLOOR + 1, 22);
      hero(v, i, lerp(prev.b[i].x, b.x, v.a) + Math.sin(v.time * 62 + i) * 1.8, lerp(prev.b[i].y, b.y, v.a), { act: 'brace', mood: 'scared', squash: -0.25, face: b.face < 0 ? -1 : 1 });
      mark(v, i, b.x, b.y, 74);
      continue;
    }
    const x = s.sx[i];
    if (!s.fell[i]) {
      const sly = s.trick[i] > 0;
      const back = s.who.filter((j) => s.fell[j]).sort((p, q) => Math.abs(s.sx[p] - x) - Math.abs(s.sx[q] - x))[0];
      const face = back === undefined ? (b.face < 0 ? -1 : 1) : s.sx[back] < x ? -1 : 1;
      shade(c, x, FLOOR + 1, 22);
      if (sly && (s.ph !== HANG || t > 13)) {
        const d = (x > BW - 60 ? -1 : 1) as 1 | -1;
        hero(v, i, x, FLOOR, { act: 'idle', mood: 'smug', face: d });
        fan(c, x + d * 24, FLOOR - 17, 38, d * (0.82 + Math.sin(v.time * 13) * 0.3), i === 1 ? PAL.indigoL : PAL.red);
      } else hero(v, i, x, FLOOR, s.ph === SHOW && s.gain[i] ? { act: 'cheer', mood: 'happy', face } : { act: 'idle', mood: 'scared', face });
      mark(v, i, x, FLOOR, 78);
      continue;
    }
    // 落ちた人
    const knower = s.who.find((j) => j !== i && s.know[j].includes(s.at[i]));
    const dir = knower === undefined ? (x < 270 ? 1 : -1) : s.sx[knower] < x ? -1 : 1;
    if (s.ph === HANG) {
      const up = 12 * smooth(clamp(t / 7, 0, 1));
      hero(v, i, x, FLOOR - up, { act: 'panic', mood: 'scared', face: dir });
      if (s.trick[i] && t > 13) fan(c, x + dir * 24, FLOOR - 28, 34, dir * (0.8 + Math.sin(v.time * 13) * 0.3), i === 1 ? PAL.indigoL : PAL.red);
      mark(v, i, x, FLOOR - up, 78);
    } else if (s.ph === FALL) {
      const u = clamp(t / FALL_T, 0, 1);
      const y = lerp(FLOOR - 12, POND + 34, u * u);
      c.save();
      c.beginPath();
      c.rect(0, 0, BW, POND + 6);
      c.clip();
      hero(v, i, x, y, { act: 'fall', vy: 9, mood: 'scared', face: dir, angle: dir * smooth(clamp((u - 0.1) / 0.75, 0, 1)) * Math.PI, squash: 0.35 });
      c.restore();
    } else {
      // 池から足だけ
      const u = out(clamp((t - 6) / 12, 0, 1));
      const W = POND + (s.who.indexOf(i) % 2) * 9;
      if (t < 6) continue;
      legs(v, i, x, W, u, s.trick[i] > 0);
      if (v.me === i) mark(v, i, x, W, 56);
    }
  }
}

export function draw(v: View, s: S, prev: S): void {
  const c = v.c;
  const t = s.pk + v.a;
  fair(v, 0.3);
  drawPond(v);
  const open = s.ph >= HANG;
  const since = s.ph === HANG ? t : s.ph === FALL ? t + 34 : 99;
  if (open) for (let f = 0; f < N; f++) if (s.bad[f]) hole(v, s, f, s.ph === HANG ? (t - 9) / 9 : 1);
  v.parts.draw(c, 'back');
  if (open) for (let f = 0; f < N; f++) if (s.bad[f]) debris(c, s, f, since);
  const me = v.me >= 0 ? s.b[v.me] : null;
  const r = left(s);
  const shaky = s.ph === STOP ? 1.6 : s.ph === WALK && r < 60 ? 0.8 : 0;
  for (let f = 0; f < N; f++) {
    if (open && s.bad[f]) continue;
    const k = s.ph === WALK ? clamp((t - 2 - f * 1.5) / 16, 0, 1) : 1;
    const mine = me && k >= 1 && (s.ph === WALK ? floorOf(me.x) === f && !(s.back[v.me] && s.pk <= BACK) : s.at[v.me] === f) ? seatCol(v.me).base : '';
    const up = s.ph === WALK && s.was[f] ? 150 * (1 - smooth(clamp(t / 16, 0, 1))) : 0;
    c.save();
    if (up > 1) {
      c.beginPath();
      c.rect(0, 0, BW, SHORE + 18);
      c.clip();
    }
    if (shaky) c.translate(0, Math.sin(v.time * 58 + f * 2) * shaky);
    tile(c, s, f, up, Math.abs(Math.cos(k * Math.PI)), k < 0.5, mine);
    if (v.me >= 0 && s.know[v.me].includes(f) && s.ph !== SHOW) doom(c, f, s.ph === WALK ? (t - 20) / 10 : 1, v.time);
    c.restore();
  }
  for (let f = 0; f <= N; f++) post(c, f * 90);
  for (let f = 0; f < N; f++) if (s.coin[f]) prize(v, s, f, t, since);
  // 残りの数は、人とふきだしの後ろに
  if (s.ph === WALK && r <= 180 && r > 0) {
    const n = Math.ceil(r / 60);
    const u = 1 - (r - v.a - (n - 1) * 60) / 60;
    const z = 1 + 0.5 * (1 - clamp(u / 0.2, 0, 1));
    text(c, String(n), 270, 132, { size: 78 * z, font: 'head', align: 'center', base: 'middle', color: n === 1 ? PAL.michiL : PAL.goldL, stroke: PAL.ink, strokeW: 9, alpha: clamp((1 - u) * 5, 0.25, 1) });
  }
  people(v, s, prev, t);
  v.parts.draw(c, 'front');
  if (s.ph === HANG) for (let f = 0; f < N; f++) if (s.bad[f] && s.who.some((i) => s.fell[i] && s.at[i] === f)) {
    const z = out(clamp((t - 3) / 7, 0, 1));
    if (z > 0) text(c, '!?', cx(f), FLOOR - 118, { size: 44 * z, font: 'head', align: 'center', base: 'middle', color: PAL.goldL, stroke: PAL.ink, strokeW: 7 });
  }
  if (s.ph === WALK) {
    const up: number[] = [];
    for (const i of s.who) if (s.say[i].k > 0) {
      const at = clamp(s.b[i].x, 72, BW - 72);
      sayBubble(v, s, i, up.some((x) => Math.abs(x - at) < 142) ? 62 : 0);
      up.push(at);
    }
  }
  if (s.ph === SHOW && t > PT_AT)
    for (let f = 0; f < N; f++)
      if (!s.bad[f] && s.who.some((i) => s.at[i] === f)) {
        const z = out(clamp((t - PT_AT) / 8, 0, 1));
        const n = (s.coin[f] ? 4 : 2) * (isLast(s) ? 2 : 1);
        const x = clamp(cx(f), 52, 488);
        if (s.coin[f]) koban(c, x - 30, FLOOR - 122, z * 0.9, v.time * 3);
        text(c, `+${n}`, x + (s.coin[f] ? 14 : 0), FLOOR - 122, { size: 40 * z + 1, font: 'head', align: 'center', base: 'middle', color: PAL.goldL, stroke: PAL.ink, strokeW: 6 });
      }
  drawPops(v);
  // 表示
  hudScores(v, s.who, s.pts, { mood: (i) => (s.ph === SHOW ? (s.fell[i] ? 'dizzy' : 'happy') : 'normal') });
  hudTime(v, r, 3);
  text(c, `${s.round + 1}回目/${ROUNDS}`, BW - 10, 66, { size: 20, font: 'head', align: 'right', base: 'middle', color: PAL.paperL, stroke: PAL.ink, strokeW: 4 });
  if (s.ph === WALK) {
    const last = isLast(s);
    text(c, last ? '最後! 無事な床は1枚だけ・点2倍' : `6枚のうち ${badCount(s)}枚 落ちる`, 12, 68, { size: 23, font: 'head', align: 'left', base: 'middle', color: last ? PAL.goldL : PAL.paperL, stroke: PAL.ink, strokeW: 4.5, max: 410 });
  }
  headline(v, s, t);
  strip(v, s, t);
  talk(v, s);
  if (s.ph === WALK) secret(v, s, t);
}

export function onFx(v: View, name: string, x: number, y: number, a: number, b: number): void {
  switch (name) {
    case 'ana_deal':
      snd(v, 'ana_kuru', x);
      break;
    case 'ana_secret':
      snd(v, 'ana_himitsu', x, { who: a, own: true });
      break;
    case 'ana_hop':
      snd(v, a & 1 ? 'jump0' : 'jump1', x, { who: a, vol: 0.8 });
      v.parts.emit('jump', x, y);
      break;
    case 'ana_land':
      snd(v, 'land', x, { who: a, vol: 0.7 });
      v.parts.emit('land', x, y, 0.4);
      break;
    case 'ana_back':
      snd(v, 'spring', x, { who: a, vol: 0.6 });
      v.parts.emit('splash', x, y, 0.5);
      break;
    case 'ana_say':
      snd(v, 'voice_hey' + (b ? 1 : 0), x, { who: a, vol: 0.7 });
      break;
    case 'ana_count':
      snd(v, 'drum_don', x, { vol: a === 1 ? 1 : 0.8, rate: a === 1 ? 1.12 : 1 });
      break;
    case 'ana_stop':
      snd(v, 'ana_pita', x);
      break;
    case 'ana_drop':
      snd(v, 'ana_batan', x);
      v.parts.emit('dust', x, y + 6);
      break;
    case 'ana_ee':
      snd(v, 'ana_ee', x, { who: a, rate: [0.9, 1.1, 0.82, 1.25][a] });
      break;
    case 'ana_fan':
      snd(v, 'ana_hoho', x, { who: a, rate: [0.9, 1.08, 0.8, 1.2][a] });
      break;
    case 'ana_hyu':
      snd(v, 'ana_hyu', x, { who: a });
      break;
    case 'ana_chapu':
      v.parts.emit('splash', x, y, 0.4);
      break;
    case 'ana_bocha':
      snd(v, 'splash', x, { who: a });
      v.parts.emit('splash', x, y, 0.9);
      if (v.me === a) v.shake(6);
      break;
    case 'ana_pt':
      snd(v, 'ana_ten', x, { who: a });
      break;
  }
}

/** 札: 「鶴」の床が抜けて、宙で止まるミチと、知らん顔のヅレ */
export function icon(c: C2D, r: number, t: number): void {
  c.save();
  c.scale(r / 100, r / 100);
  c.beginPath();
  c.arc(0, 0, 96, 0, TAU);
  c.clip();
  c.fillStyle = PAL.nightL;
  c.fillRect(-100, -100, 200, 200);
  c.fillStyle = '#2a79ad';
  c.fillRect(-100, 62, 200, 60);
  c.fillStyle = pattern(c, 'seigaiha', fade(PAL.waterL, 0.4), 2);
  c.fillRect(-100, 66, 200, 60);
  // 抜けていく「鶴」と、残った「月」
  const y = 3 * Math.sin(t * 2.4);
  c.save();
  c.translate(-38, 47 + y);
  c.rotate(-0.15);
  card(c, 4, -33, -40, 0.82);
  cracks(c, -33, -40, 0.82);
  c.restore();
  card(c, 2, 8, 6, 0.82);
  c.fillStyle = PAL.paperL;
  c.fillRect(3, -3, 95, 11);
  c.fillStyle = TONE[2];
  c.fillRect(6, -1, 95, 7);
  drawHero(c, { who: 1, x: -38, y: -15 + 3 * Math.sin(t * 7), face: 1, act: 'panic', t, vx: 0, vy: 0, scale: 1.5, mood: 'scared' });
  drawHero(c, { who: 2, x: 30, y: 0, face: 1, act: 'idle', t, vx: 0, vy: 0, scale: 1.5, mood: 'smug' });
  fan(c, 53, -17, 34, 0.7 + Math.sin(t * 9) * 0.25);
  c.restore();
}
