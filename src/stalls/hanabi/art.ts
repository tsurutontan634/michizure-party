// 花火おに: 絵と音。残り秒は、玉を持っている本人(v.me)の画面と端末でだけ見せる
import { drawBackdrop } from '../../art/bg.ts';
import { drawHero, lastFace } from '../../art/hero.ts';
import type { HeroPose, Seat } from '../../art/hero.ts';
import { bake, hash, pattern, whenLost } from '../../art/ink.ts';
import { registerPart } from '../../art/parts.ts';
import { getTheme } from '../../art/theme.ts';
import { panel, text } from '../../art/ui.ts';
import { registerSfx } from '../../audio/index.ts';
import { clamp, lerp, smooth } from '../../core/dmath.ts';
import type { View } from '../../core/types.ts';
import { PAL, SCALE, drawPops, fade, hudScores, mark, pop, shade, snd } from '../kit.ts';
import type { Body } from '../phys.ts';
import { AFTER, FLOOR, GAP, HIGH, LOW, READY, SWELL, W, bombOf, gapX, isLast } from './board.ts';
import type { S } from './board.ts';

type C2D = CanvasRenderingContext2D;
const TAU = Math.PI * 2;
/** 1回だけ描いて使い回す絵 */
const baked = new Map<string, HTMLCanvasElement>();
whenLost(() => baked.clear());
function keep(key: string, w: number, h: number, px: number, d: (c: C2D) => void): HTMLCanvasElement {
  let cv = baked.get(key);
  if (!cv) {
    if (baked.size > 24) baked.clear();
    baked.set(key, (cv = bake(w, h, px, d)));
  }
  return cv;
}
/** 瓦屋根を1枚。上の線が、足のつく所 */
function roof(c: C2D, x: number, y: number, w: number): void {
  c.fillStyle = fade(PAL.nightX, 0.4);
  c.fillRect(x + 7, y + 10, w - 6, 26);
  c.fillStyle = PAL.woodD;
  c.fillRect(x + 10, y + 16, w - 20, 13);
  c.fillStyle = PAL.woodL;
  c.fillRect(x + 10, y + 16, w - 20, 3);
  const n = Math.round((w + 8) / 17);
  const u = (w + 8) / n;
  for (let k = 0; k < n; k++) {
    const cx = x - 4 + u * (k + 0.5);
    c.fillStyle = k % 2 ? '#7780a0' : '#6b7494';
    c.fillRect(cx - u / 2, y + 5, u + 0.5, 11);
    c.beginPath();
    c.arc(cx, y + 16, u / 2 - 0.4, 0, TAU);
    c.fillStyle = '#4d5474';
    c.fill();
    c.beginPath();
    c.arc(cx, y + 16, u / 2 - 3.4, 0, TAU);
    c.fillStyle = '#9aa3bf';
    c.fill();
  }
  c.fillStyle = PAL.paperL;
  c.beginPath();
  c.roundRect(x - 6, y, w + 12, 7, 3.5);
  c.fill();
  c.fillStyle = '#aab2cc';
  c.fillRect(x - 2, y + 4, w + 4, 3);
}
/** 動かない舞台ぜんぶ: 夜空、大のれん、地面、屋根 */
function stage(v: View, two: boolean): void {
  const px = Math.min(3, Math.max(1, v.px));
  const cv = keep(`stage${two}${px}`, W, 600, px, (c) => {
    drawBackdrop(c, getTheme('ennichi'), 0, { w: W, h: 600 });
    c.fillStyle = fade(PAL.nightX, 0.35);
    c.fillRect(0, 0, W, 600);
    // 大のれん
    const top = 124;
    const cols = 5;
    const u = (W - 12) / cols;
    for (let k = 0; k < cols; k++) {
      const x = 6 + k * u;
      const pt = (): void => {
        c.beginPath();
        c.moveTo(x, top);
        c.lineTo(x + u, top);
        c.lineTo(x + u - 3, 528);
        c.quadraticCurveTo(x + u * 0.75, 540, x + u * 0.5, 530);
        c.quadraticCurveTo(x + u * 0.25, 520, x + 3, 532);
        c.closePath();
      };
      c.save();
      c.translate(4, 6);
      pt();
      c.fillStyle = fade(PAL.nightX, 0.5);
      c.fill();
      c.restore();
      pt();
      c.fillStyle = k % 2 ? '#2b3f7d' : '#30468a';
      c.fill();
      c.save();
      c.clip();
      c.fillStyle = pattern(c, 'seigaiha', fade('#8fa4e6', 0.13), 1.5);
      c.fillRect(x, top, u, 420);
      c.fillStyle = fade(PAL.nightX, 0.2);
      c.fillRect(x + u - 9, top, 9, 420);
      text(c, '花火おに★'[k], x + u / 2, k % 2 ? 300 : 330, { size: 74, font: 'head', align: 'center', base: 'middle', color: fade('#a9baf2', 0.2) });
      c.restore();
    }
    // 竿と、ひっかけ
    c.fillStyle = PAL.woodX;
    c.fillRect(0, top - 9, W, 13);
    c.fillStyle = PAL.woodL;
    c.fillRect(0, top - 9, W, 4);
    c.fillStyle = PAL.gold;
    for (let k = 0; k <= cols; k++) c.fillRect(clamp(6 + k * u - 5, 0, W - 10), top - 12, 10, 19);
    // 地面
    c.fillStyle = '#4a3350';
    c.fillRect(0, FLOOR, W, 40);
    c.fillStyle = '#5d4262';
    for (let k = 0; k < 8; k++) c.fillRect(k * 70 + (k % 2) * 12, FLOOR + 14, 48, 5);
    c.fillStyle = PAL.paperL;
    c.fillRect(0, FLOOR, W, 4);
    c.fillStyle = '#c9a7b8';
    c.fillRect(0, FLOOR + 4, W, 3);
    for (const q of two ? LOW : HIGH) roof(c, q.x, q.y, q.w);
    // 書体は、使った字から順に届く。遊びの途中で出す字を、ここで先に呼んでおく(見えない)
    text(c, '赤玉花火逃押数字渡回戦点倍導線短', 0, 20, { font: 'head', size: 20, alpha: 0.004 });
  });
  v.c.drawImage(cv, 0, 0, W, 600);
}

/** もじゃもじゃ頭。(x,y) は頭のてっぺん。n は爆発した回数 */
const PUFF = [0, 23, 32, 41, 49, 56];
const puffR = (n: number): number => PUFF[Math.min(5, n)];
/** 髪のぶん、頭の上の物を持ち上げる高さ */
const lift = (n: number): number => (n ? puffR(n) * 1.25 : 0);
function afro(c: C2D, x: number, y: number, r: number, fresh = 0): void {
  const n = 9 + Math.round(r / 9);
  const lump = (grow: number, col: string): void => {
    c.fillStyle = col;
    c.beginPath();
    c.arc(x, y, r * 0.86 + grow, 0, TAU);
    for (let k = 0; k < n; k++) {
      const a = (k / n) * TAU + 0.3;
      const q = r * (0.24 + 0.09 * hash(k, 3));
      const X = x + Math.cos(a) * r * 0.86;
      const Y = y + Math.sin(a) * r * 0.8;
      c.moveTo(X + q + grow, Y);
      c.arc(X, Y, q + grow, 0, TAU);
    }
    c.fill();
  };
  lump(3, PAL.paperL);
  lump(0, '#3b2420');
  // ちりちりの巻き
  c.strokeStyle = fresh ? '#8a4a30' : '#6b4537';
  c.lineWidth = Math.max(2, r * 0.065);
  c.lineCap = 'round';
  c.beginPath();
  for (let k = 0; k < n + 4; k++) {
    const a = k * 2.4;
    const d = r * 0.84 * Math.sqrt((k + 0.6) / (n + 4));
    const X = x + Math.cos(a) * d;
    const Y = y + Math.sin(a) * d;
    const q = r * 0.13;
    c.moveTo(X + q, Y);
    c.arc(X, Y, q, 0, 4.4);
  }
  c.stroke();
}
const FW = 200;
const FY = 176; // 足の裏の y
/** 黒こげの目の位置(体の座標)。主役ごとに、描いたときの顔から取る */
const eyes: { x: number; y: number }[] = [];
/** まっ黒こげの1枚。目は、後から上に描く */
function burnt(v: View, who: number, hair: number, face: number): HTMLCanvasElement {
  const px = Math.min(3.4, Math.max(1.5, v.px * 1.5));
  const o = v.looks[who];
  return keep(`burnt${who}/${hair}/${face}/${o?.hat}/${o?.color}/${px}`, FW, FW, px, (c) => {
    const layer = (col: string, a: number): HTMLCanvasElement =>
      bake(FW, FW, px, (g) => {
        afro(g, FW / 2, FY - 58 - puffR(hair) * 0.3, puffR(hair));
        drawHero(g, { who: who as Seat, x: FW / 2, y: FY, face: face < 0 ? -1 : 1, act: 'idle', t: 0.42, vx: 0, vy: 0, scale: SCALE, mood: 'normal', outfit: o });
        eyes[who] = lastFace();
        g.globalCompositeOperation = 'source-atop';
        g.fillStyle = fade(col, a);
        g.fillRect(0, 0, FW, FW);
      });
    const edge = layer(PAL.paperL, 1);
    for (let k = 0; k < 12; k++) c.drawImage(edge, Math.cos((k / 12) * TAU) * 2, Math.sin((k / 12) * TAU) * 2, FW, FW);
    c.drawImage(layer('#211820', 0.93), 0, 0, FW, FW);
  });
}
/** 両手両足を広げた、人の形。(0,0) は足もと。grow ぶん太らせる。頭の形で、だれの穴か分かる */
function person(c: C2D, who: number, hair: number, grow: number, col: string): void {
  c.fillStyle = c.strokeStyle = col;
  c.lineCap = c.lineJoin = 'round';
  c.lineWidth = 17 + grow * 2;
  c.beginPath();
  for (const k of [-1, 1]) {
    c.moveTo(k * 14, -44);
    c.quadraticCurveTo(k * 34, -48, k * 42, -72);
    c.moveTo(k * 10, -24);
    c.lineTo(k * 25, -4);
    c.lineTo(k * 33, -5);
  }
  c.stroke();
  c.beginPath();
  c.ellipse(0, -38, 23 + grow, 25 + grow, 0, 0, TAU);
  c.fill();
  c.beginPath();
  c.arc(0, -72, 20 + grow, 0, TAU);
  c.fill();
  const g = grow * 1.2;
  c.lineWidth = grow * 2 + 1;
  c.beginPath();
  if (hair) {
    const r = puffR(hair);
    for (let k = 0; k < 11; k++) {
      const a = (k / 11) * TAU;
      const X = Math.cos(a) * r * 0.8;
      const Y = -80 - r * 0.3 + Math.sin(a) * r * 0.74;
      c.moveTo(X + r * 0.34 + grow, Y);
      c.arc(X, Y, r * 0.34 + grow, 0, TAU);
    }
    c.fill();
    c.beginPath();
    c.arc(0, -80 - r * 0.3, r * 0.8, 0, TAU);
    c.fill();
  } else if (who === 0) {
    c.moveTo(-34 - g, -80 + g);
    c.lineTo(0, -106 - g);
    c.lineTo(34 + g, -80 + g);
    c.closePath();
    c.fill();
  } else if (who === 1) {
    c.moveTo(14, -84);
    c.lineTo(36 + g, -96 - g);
    c.lineTo(38 + g, -78);
    c.lineTo(24, -76);
    c.closePath();
    c.fill();
    c.stroke();
  } else if (who === 2) {
    c.ellipse(2, -97, 6 + grow, 12 + grow, 0.4, 0, TAU);
    c.fill();
  } else {
    for (const k of [-1, 1]) {
      c.moveTo(0, -92);
      c.lineTo(k * (25 + g), -108 - g);
      c.lineTo(k * (25 + g), -82 + g);
      c.closePath();
    }
    c.fill();
    c.stroke();
  }
}
/** のれんにあいた穴。向こうに縁日の灯りが見える */
function hole(v: View, who: number, hair: number): HTMLCanvasElement {
  const px = Math.min(3, Math.max(1, v.px));
  return keep(`hole${who}/${hair}/${px}`, FW, FW, px, (c) => {
    c.translate(FW / 2, FY);
    // やぶれた布の毛羽と、まだ赤い焼けこげ
    person(c, who, hair, 4.5, '#8fa3e2');
    person(c, who, hair, 2.2, '#c8552e');
    const lit = bake(FW, FW, px, (g) => {
      g.translate(FW / 2, FY);
      person(g, who, hair, 0, PAL.ink);
      g.globalCompositeOperation = 'source-atop';
      const q = g.createLinearGradient(0, -130, 0, 0);
      q.addColorStop(0, '#100d26');
      q.addColorStop(0.6, '#2a1c44');
      q.addColorStop(1, '#6a3550');
      g.fillStyle = q;
      g.fillRect(-100, -FY, 200, 200);
      // 向こうの星と、縁日の提灯
      g.fillStyle = PAL.paperL;
      for (let k = 0; k < 26; k++) {
        g.beginPath();
        g.arc(-60 + hash(k, 1) * 120, -120 + hash(k, 2) * 80, 0.8 + hash(k, 3) * 1.1, 0, TAU);
        g.fill();
      }
      for (const [X, Y] of [[-40, -74], [-15, -48], [16, -58], [38, -66], [-26, -10], [6, -22], [27, -8]]) {
        g.fillStyle = fade(PAL.lantern, 0.35);
        g.beginPath();
        g.arc(X, Y, 8, 0, TAU);
        g.fill();
        g.fillStyle = PAL.lantern;
        g.beginPath();
        g.ellipse(X, Y, 4, 5, 0, 0, TAU);
        g.fill();
      }
    });
    c.drawImage(lit, -FW / 2, -FY, FW, FW);
  });
}
/** 花火玉。s は中の字("7" や "?")。hot=自分の玉で、残りわずか */
function fireball(c: C2D, t: number, x: number, y: number, r: number, s: string, hot: boolean): void {
  c.save();
  c.translate(x, y);
  c.scale(r / 24, r / 24);
  // 角(鬼の玉)
  c.lineJoin = 'round';
  for (const k of [-1, 1]) {
    c.beginPath();
    c.moveTo(k * 8, -19);
    c.quadraticCurveTo(k * 15, -26, k * 17, -35);
    c.quadraticCurveTo(k * 24, -25, k * 20, -12);
    c.closePath();
    c.strokeStyle = PAL.paperL;
    c.lineWidth = 6;
    c.stroke();
    c.fillStyle = PAL.gold;
    c.fill();
  }
  c.beginPath();
  c.arc(0, 0, 24, 0, TAU);
  c.lineWidth = 7;
  c.stroke();
  c.fillStyle = hot && Math.sin(t * 14) > 0 ? '#ff5a4a' : PAL.red;
  c.fill();
  c.save();
  c.clip();
  c.fillStyle = PAL.redD;
  c.beginPath();
  c.arc(-5, -6, 27, 0, TAU);
  c.rect(30, -30, -60, 60);
  c.fill('evenodd');
  c.fillStyle = PAL.gold;
  c.fillRect(-26, 11, 52, 4);
  c.fillStyle = fade(PAL.paperL, 0.75);
  c.beginPath();
  c.ellipse(-12, -13, 6, 3.4, -0.7, 0, TAU);
  c.fill();
  c.restore();
  text(c, s, 0, 0, { size: 33, font: 'head', align: 'center', base: 'middle', color: PAL.paperL, stroke: PAL.redD, strokeW: 4 });
  // 導火線と火花
  c.strokeStyle = PAL.paperL;
  c.lineWidth = 7;
  c.lineCap = 'round';
  c.beginPath();
  c.moveTo(0, -24);
  c.quadraticCurveTo(-2, -32, 4, -37);
  c.stroke();
  c.strokeStyle = PAL.strawD;
  c.lineWidth = 3.4;
  c.stroke();
  c.translate(5, -39);
  const z = 1 + 0.18 * Math.sin(t * 31);
  for (const [n, rr, col] of [[8, 17, PAL.orange], [7, 12, PAL.goldL], [6, 6, PAL.white]] as const) {
    c.fillStyle = col;
    c.beginPath();
    for (let k = 0; k < n * 2; k++) {
      const a = (k / (n * 2)) * TAU + Math.floor(t * 14) * 0.7;
      const q = (k % 2 ? rr * 0.45 : rr) * z;
      if (k) c.lineTo(Math.cos(a) * q, Math.sin(a) * q);
      else c.moveTo(Math.cos(a) * q, Math.sin(a) * q);
    }
    c.closePath();
    c.fill();
  }
  // こぼれる火の粉
  c.fillStyle = PAL.goldL;
  for (let k = 0; k < 5; k++) {
    const q = (t * 1.7 + k / 5) % 1;
    const n = Math.floor(t * 1.7 + k / 5) * 7 + k;
    c.beginPath();
    c.arc((hash(n, 1) - 0.5) * 60 * q, -14 * q + 46 * q * q, 3 * (1 - q), 0, TAU);
    c.fill();
  }
  c.restore();
}
/** 棒つきの、うずまき飴 */
function lolly(c: C2D, x: number, y: number, t: number, age: number, big: boolean): void {
  const z = (big ? 1.22 : 1) * clamp(age / 8, 0.2, 1);
  c.save();
  c.translate(x, y - 28 + Math.sin(t * 3 + x) * 3);
  c.scale(z, z);
  c.rotate(Math.sin(t * 2.2 + x) * 0.12);
  c.lineCap = 'round';
  for (const [w, col] of [[10, PAL.paperL], [5, PAL.straw]] as const) {
    c.strokeStyle = col;
    c.lineWidth = w;
    c.beginPath();
    c.moveTo(0, 12);
    c.lineTo(0, 27);
    c.stroke();
  }
  c.fillStyle = PAL.paperL;
  c.beginPath();
  c.arc(0, 0, 20, 0, TAU);
  c.fill();
  c.fillStyle = big ? PAL.gold : PAL.pink;
  c.beginPath();
  c.arc(0, 0, 16.5, 0, TAU);
  c.fill();
  c.strokeStyle = PAL.paperL;
  c.lineWidth = 4;
  c.beginPath();
  for (let k = 0; k <= 26; k++) {
    const a = k * 0.42;
    const r = 1 + k * 0.55;
    if (k) c.lineTo(Math.cos(a) * r, Math.sin(a) * r);
    else c.moveTo(1, 0);
  }
  c.stroke();
  c.restore();
}

/** 端をまたぐ動きを、つないだ位置にする */
const at = (v: View, p: Body, b: Body): [number, number] => [lerp(b.x - gapX(p.x, b.x), b.x, v.a), lerp(p.y, b.y, v.a)];
/** 端の近くにいる人は、反対側にも描く */
function both(x: number, d: (x: number) => void): void {
  d(x);
  if (x < 60) d(x + W);
  if (x > W - 60) d(x - W);
}
const headTop = (s: S, i: number, y: number): number => y - 84 - lift(s.hair[i]);

export function draw(v: View, s: S, prev: S): void {
  const c = v.c;
  const f = s.t + v.a - 1;
  stage(v, s.who.length === 2);
  for (const h of s.holes) both(h.x, (x) => c.drawImage(hole(v, h.who, h.hair - 1), x - FW / 2, h.y - FY - 6, FW, FW));
  v.parts.draw(c, 'back');
  for (const q of s.candy) lolly(c, q.x, q.y, v.time, q.t + v.a, isLast(s));

  const order = s.who.slice().sort((p, q) => s.soot[p] - s.soot[q] || +(p === v.me) - +(q === v.me));
  const pos = s.b.map((b, i) => at(v, prev.b[i], b));
  // 髪は、いちばん後ろ(ほかの人を隠さないように)
  for (const i of order) {
    if (!s.hair[i] || s.soot[i]) continue;
    const b = s.b[i];
    const [x, y] = pos[i];
    const r = puffR(s.hair[i]);
    both(x, (q) => afro(c, q - b.vx * 1.6, y - 58 - r * 0.3 - (b.on ? 0 : b.vy * 0.7), r));
  }
  for (const i of order) {
    const b = s.b[i];
    const [x, y] = pos[i];
    if (b.on) both(x, (q) => shade(c, q, y + 3, 22));
    if (s.soot[i]) {
      charred(v, s, i, x, y);
      continue;
    }
    const mine = bombOf(s, i);
    const o: Partial<HeroPose> = {};
    if (b.stun > 0) (o.act = 'panic'), (o.mood = 'scared');
    else if (mine) (o.act = 'carry'), (o.mood = 'scared');
    else if (s.ph === 3 && s.t > 20) {
      o.mood = 'happy';
      if (b.on && Math.abs(b.vx) < 0.6) o.act = 'cheer';
    } else if (s.bombs.some((q) => q.at >= 0 && !q.gone && Math.abs(gapX(b.x, s.b[q.at].x)) < 120 && Math.abs(b.y - s.b[q.at].y) < 70)) o.mood = 'scared';
    if (mine && s.ph === 2) o.act = 'panic';
    // 渡したばかりの人は、しばらく返されない。光の輪で見せる
    if (s.ph === 1 && s.bombs.some((q) => q.from === i && q.cool > 0)) o.aura = PAL.zureL;
    const act = o.act ?? (!b.on ? (b.vy < 0 ? 'jump' : 'fall') : Math.abs(b.vx) > 0.6 ? 'run' : 'idle');
    both(x, (q) => {
      drawHero(c, { who: i as Seat, x: q, y, face: b.face < 0 ? -1 : 1, t: v.time, vx: b.vx, vy: b.on ? 0 : b.vy, scale: SCALE, mood: 'normal', outfit: v.looks[i], ...o, act });
      // 前髪(おでこにかぶる分だけ)
      if (s.hair[i]) bangs(c, q, y, b.face < 0 ? -1 : 1, s.hair[i]);
    });
  }
  // 爆発で使う絵は、ふくらんでいる間に焼いておく(その瞬間に引っかからないように)
  if (s.ph === 2 && s.t > 6) {
    for (const q of s.bombs) {
      if (q.gone) continue;
      burnt(v, q.at, s.hair[q.at] + 1, s.b[q.at].face < 0 ? -1 : 1);
      hole(v, q.at, s.hair[q.at]);
    }
  }
  // 玉は、だれよりも手前に
  s.bombs.forEach((q, n) => {
    if (q.gone) return;
    const own = q.at >= 0 && q.at === v.me;
    const hot = own && s.fuse < 180;
    if (q.at < 0) {
      // 舞台の真ん中で待ち、持つ人の頭へ飛ぶ
      const k = smooth(clamp((f - (READY - 26)) / 26, 0, 1));
      const x0 = W / 2 + (s.bombs.length > 1 ? (n ? 52 : -52) : 0);
      const [hx, hy] = pos[q.to];
      const x = x0 + (hx - x0) * k;
      const y = lerp(196 + Math.sin(v.time * 4 + n) * 4, headTop(s, q.to, hy), k) - Math.sin(k * Math.PI) * 60;
      const z = s.r || s.k > 1 ? clamp(f / 10, 0.3, 1) : 1;
      fireball(c, v.time, x, y, lerp(34, 24, k) * z, '?', false);
      return;
    }
    const [hx, hy] = pos[q.at];
    let x = hx;
    let y = headTop(s, q.at, hy);
    let r = 24;
    if (q.from >= 0 && q.mv < 10) {
      const k = (q.mv + v.a) / 10;
      const [ox, oy] = pos[q.from];
      x = hx - gapX(ox, hx) * (1 - k);
      y = lerp(headTop(s, q.from, oy), y, k) - Math.sin(k * Math.PI) * 34;
      r = 24 + Math.sin(k * Math.PI) * 7;
    }
    if (s.ph === 2) {
      const k = clamp(f / SWELL, 0, 1.5);
      r = 24 + 20 * k + Math.sin(v.time * 60) * 1.5;
      y -= 14 * k;
      x += Math.sin(v.time * 90) * 2 * k;
    }
    const label = s.ph === 2 ? '!' : own ? String(Math.ceil(s.fuse / 60)) : '?';
    both(x, (p) => fireball(c, v.time, p, y, r, label, hot));
  });
  if (v.me >= 0 && s.who.includes(v.me)) {
    const i = v.me;
    if (!s.soot[i]) mark(v, i, pos[i][0], pos[i][1], 78 + lift(s.hair[i]) + (bombOf(s, i) ? 62 : 0), s.k);
  }
  v.parts.draw(c, 'front');
  drawPops(v);
  hud(v, s, f);
}
/** 前にたれた髪 */
function bangs(c: C2D, x: number, y: number, face: number, n: number): void {
  const r = 6 + n * 0.8;
  c.fillStyle = '#3b2420';
  c.beginPath();
  for (let k = -2; k <= 2; k++) {
    const X = x + k * 9 + face * 2;
    const Y = y - 59 + Math.abs(k) * 2.4;
    c.moveTo(X + r, Y);
    c.arc(X, Y, r, 0, TAU);
  }
  c.fill();
}
/** 見せ場: まっ黒こげ。白い目だけが、ぱちくりする */
function charred(v: View, s: S, i: number, x: number, y: number): void {
  const c = v.c;
  const b = s.b[i];
  const q = s.bombs.findIndex((o) => o.at === i);
  const f = (s.ph === 3 ? s.t + (s.bombs.length - 1 - q) * GAP : s.t - SWELL - q * GAP) + v.a;
  const z = 1 + 0.42 * smooth(clamp((f - 8) / 12, 0, 1)) + 0.12 * Math.sin(clamp((f - 8) / 16, 0, 1) * Math.PI);
  const face = b.face < 0 ? -1 : 1;
  const cough = f > 74 && f < 92 ? Math.sin(((f - 74) / 18) * Math.PI) * 0.09 : 0;
  c.save();
  c.translate(clamp(x, 70, W - 70), y);
  c.scale(z * (1 + cough), z * (1 - cough));
  c.drawImage(burnt(v, i, s.hair[i], face), -FW / 2, -FY, FW, FW);
  // 目。はじめは点、それから、ぱち、ぱち
  const shut = (f > 44 && f < 49) || (f > 56 && f < 61) || (f > 100 && f < 105);
  const open = shut ? 0.12 : clamp((f - 18) / 5, 0.1, 1);
  const g = eyes[i];
  for (const k of [-1, 1]) {
    const ex = face * g.x * SCALE + k * 9.5;
    const ey = g.y * SCALE;
    c.fillStyle = PAL.white;
    c.beginPath();
    c.ellipse(ex, ey, 7.6, 9 * open, 0, 0, TAU);
    c.fill();
    if (open > 0.5) {
      c.fillStyle = PAL.ink;
      c.beginPath();
      c.arc(ex + face * 1.2, ey + 0.6, 3, 0, TAU);
      c.fill();
    }
  }
  c.restore();
}
function hud(v: View, s: S, f: number): void {
  const c = v.c;
  hudScores(v, s.who, s.score.map((p, i) => p + s.bag[i]), { mood: (i) => (s.soot[i] ? 'dizzy' : bombOf(s, i) ? 'scared' : s.ph === 3 ? 'happy' : 'normal') });
  // 点の札にも、玉の印
  for (const q of s.bombs) {
    const n = s.who.indexOf(q.at);
    if (n < 0 || q.gone) continue;
    c.fillStyle = PAL.paperL;
    c.beginPath();
    c.arc(48 + n * 110, 17, 9, 0, TAU);
    c.fill();
    c.fillStyle = PAL.red;
    c.beginPath();
    c.arc(48 + n * 110, 17, 6.5, 0, TAU);
    c.fill();
  }
  panel(c, W - 78, 8, 68, 42, { kind: 'dark', r: 12 });
  text(c, `${s.r + 1}/${s.rounds}`, W - 44, 30, { size: 25, font: 'head', align: 'center', base: 'middle', color: isLast(s) ? PAL.goldL : PAL.paperL, max: 58 });
  const mine = v.me >= 0 ? bombOf(s, v.me) : undefined;
  const y = 88;
  const edge = { font: 'head', align: 'center', base: 'middle', stroke: PAL.ink } as const;
  if (s.ph === 1) {
    if (mine) {
      const sec = Math.ceil(s.fuse / 60);
      const hot = s.fuse < 180;
      const beat = hot ? 0.24 * Math.max(0, 1 - (60 - (s.fuse % 60)) / 18) : 0;
      const z = 1 + beat + 0.5 * Math.max(0, 1 - mine.mv / 14);
      text(c, 'あと', W / 2 - 66, y + 8, { ...edge, size: 28, color: PAL.paperL, strokeW: 5 });
      text(c, '秒', W / 2 + 58, y + 8, { ...edge, size: 28, color: PAL.paperL, strokeW: 5 });
      c.save();
      c.translate(W / 2, y);
      c.scale(z, z);
      text(c, String(sec), 0, 0, { ...edge, size: 58, color: hot ? PAL.redL : PAL.goldL, strokeW: 7 });
      c.restore();
      const first = s.r === 0 && mine.mv < 130;
      if (first || mine.mv < 220) text(c, first ? 'さわって押しつけろ!' : s.r === 1 ? 'うそをついてもいい' : 'この数字は、あなただけ', W / 2, y + 42, { ...edge, size: first ? 26 : 21, color: PAL.paperL, strokeW: 4.5 });
      if (hot) rim(v, 0.42 + 0.34 * Math.sin((s.fuse / 60) * TAU));
    } else {
      text(c, 'あと ? 秒', W / 2, y, { ...edge, size: 30, color: PAL.stoneL, strokeW: 5 });
      if (s.r === 0 && s.t < 130) text(c, '赤い玉から逃げろ!', W / 2, y + 36, { ...edge, size: 26, color: PAL.paperL, strokeW: 4.5 });
    }
  }
  if (s.ph === 2 && mine) rim(v, 0.8);
  if (s.ph === 0 && s.r > 0) {
    const a = smooth(clamp(f / 7, 0, 1)) * smooth(clamp((READY - f) / 7, 0, 1));
    const last = isLast(s);
    const two = s.bombs.length > 1;
    text(c, last ? 'さいごは点が2倍!' : `${s.r + 1}回戦`, W / 2, y, { ...edge, size: last ? 42 : 36, color: last ? PAL.goldL : PAL.paperL, strokeW: 7, alpha: a });
    if (last && two) text(c, '花火玉も2つ!', W / 2, y + 42, { ...edge, size: 28, color: PAL.paperL, strokeW: 5, alpha: a });
    if (last && s.who.length === 3) text(c, '導火線は短い!', W / 2, y + 42, { ...edge, size: 28, color: PAL.paperL, strokeW: 5, alpha: a });
  }
}
/** 自分の画面のふちを赤くする */
function rim(v: View, a: number): void {
  const c = v.c;
  c.lineWidth = 14;
  c.strokeStyle = fade(PAL.red, clamp(a, 0, 1));
  c.strokeRect(7, 7, W - 14, 586);
}

export function onFx(v: View, name: string, x: number, y: number, a: number, b: number): void {
  const me = v.me === a;
  switch (name) {
    case 'hanabi_hop':
      snd(v, a % 2 ? 'jump0' : 'jump1', x, { who: a, vol: 0.7 });
      break;
    case 'hanabi_get':
    case 'hanabi_pass': {
      const by = name === 'hanabi_pass' && v.me === b;
      snd(v, 'hanabi_pass', x, { who: by ? b : a });
      v.parts.emit('spark', x, y);
      if (me) {
        v.shake(5);
        snd(v, a % 2 ? 'voice_wow0' : 'voice_wow1', x, { who: a, vol: 0.8 });
      }
      // 玉の数字を隠さないように、横へ出す。自分に関わるときだけ
      if (name === 'hanabi_pass' && (by || me)) pop(v, by ? 'はい、どうぞ!' : 'げっ!', x + (x < W / 2 ? 1 : -1) * (by ? 112 : 78), y + 6, { size: by ? 28 : 34, color: me ? PAL.redL : PAL.goldL, life: 0.6 });
      break;
    }
    case 'hanabi_tick':
      // 残り秒は秘密なので、持っている人の端末でしか鳴らさない
      if (me) snd(v, b <= 180 ? 'hanabi_hot' : 'hanabi_tick', x, { who: a });
      break;
    case 'hanabi_swell':
      snd(v, 'hanabi_swell', x);
      pop(v, 'もう渡せない!', clamp(x, 125, W - 125), y - 74, { size: 28, color: PAL.goldL, life: 0.7 });
      break;
    case 'hanabi_boom':
      snd(v, 'boom', x);
      v.parts.emit('boom', x, y - 10, 92);
      pop(v, 'どかーん!', clamp(x, 140, W - 140), y - 110, { size: 50, color: PAL.goldL, edge: PAL.redD, life: 1, tilt: -0.08 });
      if (me) v.shake(8);
      if (b) {
        for (let k = 0; k < Math.min(b, 5); k++) v.parts.emit('hanabi_ame', x, y);
        pop(v, `あめ -${b}`, clamp(x, 80, W - 80), y + 6, { size: 28, color: PAL.pink, life: 1.4 });
      }
      break;
    case 'hanabi_blow':
      pop(v, 'うわっ', x, y + 24, { size: 24 });
      break;
    case 'hanabi_candy':
      snd(v, 'hanabi_candy', x, { who: a });
      v.parts.emit('sparkle', x, y);
      pop(v, `+${b}`, x, y - 26, { size: 28, color: PAL.pink });
      break;
    case 'hanabi_pay': {
      const by = b >= 100;
      snd(v, 'hanabi_pay', x, { who: a });
      pop(v, `+${b % 100}`, x, y - 26, { size: 40, color: PAL.goldL, life: 1.1 });
      if (by) pop(v, '押しつけた!', clamp(x, 85, W - 85), y - 62, { size: 24, color: PAL.paperL, life: 1.1 });
      break;
    }
    case 'hanabi_keho':
      snd(v, 'hanabi_keho', x);
      v.parts.emit('smoke', x + (x < 440 ? 34 : -34), y - 20, 0.7, 1);
      pop(v, 'けほっ', x + (x < 440 ? 74 : -74), y - 44, { size: 28 });
      break;
    case 'hanabi_clean':
      v.parts.emit('smoke', x, y, 1.1, 1);
      break;
    case 'hanabi_next':
      snd(v, 'drum_don');
      break;
  }
}
registerSfx('hanabi_tick', (k) => {
  k.bell({ kind: 'chiki', rate: 0.8, vol: 0.85 });
  k.noise({ kind: 'hp', f: 4200, dur: 0.4, am: [40, 0.8], vol: 0.75 });
}, { lv: -5, vary: 0 });
registerSfx('hanabi_hot', (k) => {
  k.bell({ kind: 'chiki', rate: 1.1, vol: 1.1 });
  k.tone({ type: 'pulse', f: 1320, dur: 0.07, vol: 1.1 });
  k.noise({ kind: 'hp', f: 4600, dur: 0.2, am: [52, 0.8], vol: 0.6 });
}, { lv: -3, vary: 0, pri: 2 });
registerSfx('hanabi_pass', (k) => {
  k.noise({ f: [[0, 700], [0.09, 2600]], dur: 0.11, env: 'swell', vol: 0.6 });
  k.taiko({ kind: 'pon', rate: 1.2, at: 0.08, vol: 1 });
  k.wood({ kind: 'clap', at: 0.08, vol: 0.6 });
}, { pri: 2 });
registerSfx('hanabi_swell', (k) => k.tone({ f: [[0, 320], [0.45, 1500]], dur: 0.5, env: 'swell', type: 'triangle', vol: 1.3, rev: 0.2 }), { pri: 2, vary: 0 });
registerSfx('hanabi_candy', (k) => {
  k.mallet({ kind: 'mokkin', f: k.deg(5), vol: 0.8 });
  k.mallet({ kind: 'mokkin', f: k.deg(9), at: 0.06, vol: 0.8 });
}, { vary: 0 });
registerSfx('hanabi_pay', (k) => [0, 2, 4].forEach((d, n) => k.pluck({ kind: 'koto', f: k.deg(d + 5), at: n * 0.06, vol: 0.7 })), { vary: 0 });
registerSfx('hanabi_keho', (k) => {
  k.voice({ say: 'eo', dur: 0.2, pitch: [[0, 300], [1, 190]], breath: 0.6, vol: 1 });
  k.noise({ kind: 'lp', f: 900, dur: 0.14, vol: 0.6 });
}, { pri: 2 });
registerPart('hanabi_ame', (k, x, y) => {
  const p = k.draw((c) => lolly(c, 0, 26, 0, 99, false), x, y, 1.1);
  k.shoot(p, -Math.PI / 2 + k.r(-0.9, 0.9), k.r(330, 480));
  p.g = 900;
  p.vr = k.r(-9, 9);
  p.out = 0.2;
});
/** 札の絵: 角の生えた花火玉 */
export function icon(c: C2D, r: number, t: number): void {
  c.save();
  c.translate(0, r * 0.2);
  fireball(c, t, 0, 0, r * 0.62, '?', false);
  c.restore();
}
