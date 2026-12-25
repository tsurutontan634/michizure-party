// にょっきの場面: 4本の動き、札、合図、しめくくり
import { drawFace } from '../../art/hero.ts';
import type { HeroMood } from '../../art/hero.ts';
import { hash } from '../../art/ink.ts';
import { panel, text } from '../../art/ui.ts';
import { clamp, lerp, smooth } from '../../core/dmath.ts';
import { BW } from '../../core/types.ts';
import type { Seat, View } from '../../core/types.ts';
import { PAL, drawPops, fade, hudScores, mark, seatCol } from '../kit.ts';
import { backdrop, bowl, cone, crack, hoe, lip, shoot, toneOf, towel } from './figure.ts';
import { BONK, DIG, FINALE, FURI, GY, LAST, LIMIT, OUT, PEEK, READY, READY0, ROUNDS, SHOW, SOIL, TALL, mul } from './rule.ts';
import type { S, Shoot } from './rule.ts';

const signed = (n: number): string => (n > 0 ? `+${n}` : n < 0 ? `−${-n}` : '0');
/** 頭の上に上がる札。何番で出たか、何点か */
function tag(v: View, x: number, k: number, seat: number, top: string, gain: number, col: string): void {
  if (k < 0) return;
  const c = v.c;
  const z = k < 5 ? 0.5 + k * 0.13 : 1 + Math.max(0, 9 - k) * 0.03;
  c.save();
  c.translate(clamp(x, 66, BW - 66), 138);
  c.scale(z, z);
  panel(c, -61, -31, 122, 62, { r: 10 });
  if (seat === v.me && seat >= 0) {
    c.strokeStyle = seatCol(seat).base;
    c.lineWidth = 5;
    c.beginPath();
    c.roundRect(-61, -31, 122, 62, 9);
    c.stroke();
  }
  text(c, top, 0, -14, { size: 21, font: 'head', align: 'center', base: 'middle', color: PAL.ink, max: 102 });
  text(c, signed(gain), 0, 13, { size: 29, font: 'head', align: 'center', base: 'middle', color: col });
  c.restore();
}
export function draw(v: View, s: S, prev: S): void {
  const c = v.c;
  backdrop(v);
  void prev;
  const kf = s.k - 1 + v.a; // なめらかな時計
  const tf = s.t - 1 + v.a;
  const mine = s.p.find((p) => p.seat >= 0 && p.seat === v.me);
  // 自分の列は、土の中が明るい
  if (mine && s.ph < 3) {
    c.fillStyle = fade(seatCol(mine.seat).light, 0.3);
    c.beginPath();
    c.roundRect(mine.x - 62, GY + 10, 124, 186, 20);
    c.fill();
  }
  for (const p of s.p) {
    // 抜けたあとに、たけのこ形の穴が残る
    c.save();
    c.translate(p.x, GY - PEEK + TALL + 5);
    c.beginPath();
    c.rect(-70, PEEK - TALL - 6, 140, 200);
    c.clip();
    cone(c, 110, TALL + 8);
    c.fillStyle = PAL.woodX;
    c.fill();
    c.restore();
    label(v, p);
  }
  v.parts.draw(c, 'back');
  if (s.ph >= 3) finale(v, s, s.ph === 3 ? tf : FINALE);
  else {
    const bonk = s.p.filter((p) => p.st === BONK);
    const all4 = s.ph === 2 && bonk.length === s.p.length;
    s.p.forEach((p, i) => p.st !== BONK && plain(v, s, p, i, kf, tf));
    s.p.forEach((p, i) => p.st === BONK && bonked(v, p, i, kf - p.out, bonk.filter((q) => q.out === p.out), all4 && tf > DIG ? (tf - DIG) / 9 : -1));
  }
  v.parts.draw(c, 'front');
  if (s.ph < 3) {
    for (const p of s.p) {
      const k = kf - p.out - SHOW;
      if (p.st === OUT) tag(v, p.x, k, p.seat, `${p.no}にょっき!`, p.gain, PAL.leafD);
      if (p.st === BONK) tag(v, p.x, k - 22, p.seat, 'ごっつん', p.gain, PAL.michiD);
      if (p.st === LAST && s.ph === 2) tag(v, p.x, tf - DIG - 10, p.seat, inLast(s) > 1 ? '時間切れ' : '最後の1人', 0, PAL.inkL);
      if (p.st === SOIL && p.seat >= 0) mark(v, p.seat, p.x, p.at < 0 ? GY : GY - 32, PEEK + 26, s.round ? 999 : s.k);
    }
    board(v, s);
  }
  drawPops(v);
  call(v, s, tf);
  legend(v, s, mine);
  hudScores(v, s.who, s.score, { fmt: signedPlain });
  panel(c, BW - 78, 8, 68, 42, { kind: 'dark', r: 12, ...(mul(s) > 1 ? { color: PAL.redD } : {}) });
  text(c, mul(s) > 1 ? '2倍!' : `${s.round + 1}/${ROUNDS}`, BW - 44, 30, { size: 23, font: 'head', align: 'center', base: 'middle', color: mul(s) > 1 ? PAL.goldL : PAL.paperL, max: 58 });
}
const signedPlain = (n: number): string => (n < 0 ? `−${-n}` : String(n));
const inLast = (s: S): number => s.p.filter((p) => p.st === LAST).length;
/** 土の中の名札。自分は「あなた」 */
function label(v: View, p: Shoot): void {
  const c = v.c;
  const own = p.seat >= 0 && p.seat === v.me;
  const col = toneOf(p.seat);
  c.fillStyle = own ? col.base : fade(PAL.ink, 0.5);
  c.beginPath();
  c.roundRect(p.x - 50, 507, 100, 30, 15);
  c.fill();
  if (own) {
    c.strokeStyle = PAL.paperL;
    c.lineWidth = 3;
    c.stroke();
  }
  text(c, own ? 'あなた' : p.seat < 0 ? 'もぐら' : (v.names[p.seat] ?? ''), p.x, 522, { size: 20, font: 'head', align: 'center', base: 'middle', color: own ? PAL.ink : col.light, max: 90 });
}
/** 土の中・飛び出した・最後の1人 */
function plain(v: View, s: S, p: Shoot, i: number, kf: number, tf: number): void {
  const c = v.c;
  const low = GY - PEEK + TALL;
  const near = s.ph === 1 && s.p.filter((q) => q.st === SOIL).length <= 2;
  if (p.st === OUT) {
    const k = kf - p.out;
    const u = clamp(k / 8, 0, 1);
    const over = k < 8 ? 0 : Math.max(0, 1 - (k - 8) / 9);
    const y = lerp(low, GY + 6, smooth(u)) - 26 * (k < 8 ? smooth(u) : over * over) - (kf - p.hop < 16 ? Math.sin(clamp((kf - p.hop) / 16, 0, 1) * Math.PI) * 24 : 0);
    const st = k < 8 ? 1.14 : 1 - 0.09 * Math.sin(clamp((k - 14) / 12, 0, 1) * Math.PI);
    const bob = k > 26 ? Math.sin(v.time * 4 + i) * 0.03 : 0;
    shoot(v, i, p.seat, p.x, y, { mood: 'happy', sy: st, sx: 2 - st, rot: bob });
    lip(c, p.x);
    return;
  }
  if (p.st === LAST) {
    // くわで掘られて、たけのこご飯になる
    if (tf < DIG) shoot(v, i, p.seat, p.x + Math.sin(v.time * 60) * 2.5, low, { mood: 'scared', look: 1 });
    else bowl(v, i, p.seat, p.x, GY + 4, (tf - DIG) / 9);
    const q = tf - DIG;
    if (q > -24 && q < 14) {
      const a = q < -8 ? smooth((q + 24) / 14) : q < 0 ? 1 - 1.05 * ((q + 8) / 8) * ((q + 8) / 8) : -0.05 + q * 0.03;
      hoe(c, p.x + 4, GY - 2, a);
    }
    return;
  }
  // 土の中。寝たふり・横目
  const beat = Math.floor(v.time / 1.6 + i * 0.37);
  const nap = hash(beat, i) < 0.36;
  let mood: HeroMood = near ? 'scared' : nap ? 'sleepy' : 'normal';
  let look = [-1, 1, 0.3][Math.floor(hash(beat, i + 9) * 3)];
  if (i === 0 && look < 0) look = 1;
  if (i === s.p.length - 1 && look > 0) look = -1;
  let [dx, dy, sx] = [0, 0, 1];
  if (p.at >= 0) {
    const k = s.ph === 1 ? tf - p.at : 1;
    const own = p.seat >= 0 && p.seat === v.me;
    const w = Math.sin(v.time * 46 + i);
    mood = p.furi ? 'smug' : 'angry';
    dx = w * (own ? 4 : 3);
    dy = -5 * clamp(k / 6, 0, 1) - Math.abs(w) * 4;
    sx = 1 + 0.05 * clamp(k / 10, 0, 1);
    shoot(v, i, p.seat, p.x + dx, low + dy, { mood, look, sx });
    lip(c, p.x);
    crack(c, p.x, clamp(0.5 + k / 12, 0, 1), v.time + i, own);
    text(c, 'もぞもぞ', p.x + dx * 0.6, GY - 78, { size: 22, font: 'head', align: 'center', base: 'middle', color: PAL.paperL, stroke: PAL.woodX, strokeW: 4 });
  } else {
    shoot(v, i, p.seat, p.x, low + Math.sin(v.time * 2 + i) * 1.5, { mood, look });
    lip(c, p.x);
  }
}
/** ぶつかった人たち。宙で集まって頭をぶつけ、皮がむけて、自分の穴へ落ちる */
function bonked(v: View, p: Shoot, i: number, k: number, g: Shoot[], cook: number): void {
  if (cook >= 0) return bowl(v, i, p.seat, p.x, GY + 4, cook);
  const n = g.length;
  const mid = g.reduce((a, q) => a + q.x, 0) / n;
  const tx = clamp(mid, 60 + (n - 1) * 36, BW - 60 - (n - 1) * 36) + (g.indexOf(p) - (n - 1) / 2) * 72;
  const low = GY - PEEK + TALL;
  const e = Math.sign(tx - p.x || mid - p.x) || (g.indexOf(p) ? -1 : 1);
  if (k < SHOW) {
    const u = clamp(k / SHOW, 0, 1);
    shoot(v, i, p.seat, lerp(p.x, tx, u * u), lerp(low, GY - 62, smooth(u)), { mood: 'angry', rot: e * 0.3 * u, sy: 1.1, sx: 0.93 });
    return;
  }
  const u = clamp((k - SHOW - 4) / 15, 0, 1);
  const y = lerp(GY - 62, GY + 6, u * u) - Math.sin(u * Math.PI) * 26;
  const down = k - SHOW - 19;
  const sq = down > 0 ? 1 - 0.16 * Math.max(0, 1 - down / 8) : 1;
  const hunt = down > 10 ? Math.sin(v.time * 9 + i * 2) : 0;
  shoot(v, i, p.seat, lerp(tx, p.x, smooth(u)) + hunt * 5, y, { peel: true, mood: down < 26 ? 'dizzy' : 'scared', look: hunt, rot: u < 1 ? -e * 0.5 * Math.sin(u * Math.PI) : hunt * 0.06, sy: sq, sx: 2 - sq });
  if (down > 6) {
    lip(v.c, p.x);
    towel(v.c, p.x - hunt * 26, GY - 16 - Math.abs(Math.cos(v.time * 9 + i * 2)) * 10, v.time + i);
  }
}
/** 上の札: 次に出ると何点か。竹の節が減って、残り時間を見せる */
function board(v: View, s: S): void {
  const c = v.c;
  const left = s.ph === 1 ? LIMIT - s.t : s.ph === 0 ? LIMIT : 0;
  const hot = s.ph === 1 && left <= 120;
  const [x0, w] = [20, BW - 40];
  if (s.ph < 2) {
    c.fillStyle = fade(PAL.ink, 0.55);
    c.beginPath();
    c.roundRect(x0 - 3, 56, w + 6, 16, 8);
    c.fill();
    const k = clamp(left / LIMIT, 0, 1);
    c.fillStyle = hot ? PAL.michi : PAL.leafL;
    c.beginPath();
    c.roundRect(x0, 59, Math.max(2, w * k), 10, 5);
    c.fill();
    c.fillStyle = hot ? PAL.michiD : PAL.leafD;
    for (let i = 1; i < 6; i++) if (i / 6 < k) c.fillRect(x0 + (w * i) / 6 - 1.5, 58, 3, 12);
    const gain = (s.no + 1) * mul(s);
    const two = s.ph === 1 && s.p.filter((p) => p.st === SOIL).length === 2;
    const s1 = `つぎに出ると ${signed(gain)}`;
    // 出た人の札をよけて、土に近い所へ下げない。上の真ん中に小さく
    if (s.ph === 1 && s.t > 24) {
      const pw = two ? 296 : 196;
      panel(c, 270 - pw / 2, 76, pw, 30, { kind: 'dark', r: 10, ...(two ? { color: PAL.redD } : {}) });
      text(c, two ? `${s1}  残ると 0` : s1, 270, 92, { size: 20, font: 'head', align: 'center', base: 'middle', color: PAL.goldL, max: pw - 12 });
    }
  }
}
/** 「せーの、はじめ!」 */
function call(v: View, s: S, tf: number): void {
  const c = v.c;
  if (s.ph === 0) {
    const len = s.round ? READY : READY0;
    const k = tf + len;
    const a = clamp(k / 6, 0, 1);
    c.save();
    c.globalAlpha *= a;
    c.translate(BW / 2, 144);
    const z = 1 + 0.1 * smooth(clamp(-tf / len, 0, 1)) + 0.05 * Math.sin(k * 0.2);
    text(c, s.round === ROUNDS - 1 ? '最後は 点が2倍' : `${s.round + 1}回め`, 0, -52, { size: 25, font: 'head', align: 'center', base: 'middle', color: PAL.goldL, stroke: PAL.ink, strokeW: 5 });
    c.scale(z, z);
    text(c, 'せーの…', 0, 0, { size: 62, font: 'head', align: 'center', base: 'middle', color: PAL.paperL, stroke: PAL.ink, strokeW: 8 });
    c.restore();
    if (s.round < 2) {
      c.save();
      c.globalAlpha *= a;
      panel(c, 92, 190, 356, 46, { r: 14 });
      text(c, '声も出せ!「にょっき!」', 270, 214, { size: 27, font: 'head', align: 'center', base: 'middle', color: PAL.michiD, max: 330 });
      c.restore();
    }
  } else if (s.ph === 1 && tf < 26) {
    const z = tf < 5 ? 0.7 + tf * 0.1 : 1.2;
    c.save();
    c.globalAlpha *= clamp((26 - tf) / 8, 0, 1);
    c.translate(BW / 2, 168);
    c.scale(z, z);
    text(c, 'はじめ!', 0, 0, { size: 70, font: 'head', align: 'center', base: 'middle', color: PAL.goldL, stroke: PAL.michiX, strokeW: 9 });
    c.restore();
  } else if (s.ph === 2 && s.p.every((p) => p.st === BONK) && tf > DIG)
    text(c, '全員 たけのこごはん!', BW / 2, 198, { size: 34, font: 'head', align: 'center', base: 'middle', color: PAL.goldL, stroke: PAL.ink, strokeW: 7 });
}
/** 下の絵とき: ちょん=出る / 押しっぱなし=ふり。いま指がしている方が光る */
function legend(v: View, s: S, p: Shoot | undefined): void {
  const c = v.c;
  if (s.ph > 2) return;
  const on = p && p.st === SOIL ? (p.furi ? 2 : p.at >= 0 && p.rel ? 1 : p.at >= 0 ? 3 : 0) : 0;
  const k = on === 3 && p ? clamp((s.t - p.at) / FURI, 0, 1) : on === 2 ? 1 : 0;
  c.save();
  if (p && p.st !== SOIL) c.globalAlpha *= 0.45;
  for (let i = 0; i < 2; i++) {
    const x = i ? 246 : 14;
    const w = i ? 280 : 222;
    const lit = i ? on === 2 : on === 1;
    c.fillStyle = lit ? PAL.gold : fade(PAL.ink, 0.62);
    c.beginPath();
    c.roundRect(x, 550, w, 42, 14);
    c.fill();
    if (i && k > 0 && !lit) {
      c.save();
      c.clip();
      c.fillStyle = fade(PAL.gold, 0.5);
      c.fillRect(x, 550, w * k, 42);
      c.restore();
    }
    text(c, i ? '押したまま' : 'ちょん', x + 14, 572, { size: 21, font: 'head', base: 'middle', color: lit ? PAL.ink : PAL.goldL });
    text(c, i ? '→ 出るふり' : '→ とび出す', x + (i ? 130 : 86), 572, { size: 23, font: 'head', base: 'middle', color: lit ? PAL.ink : PAL.paperL });
  }
  c.restore();
}
/** しめくくり: 点のぶんだけ、竹になって伸びる */
function finale(v: View, s: S, tf: number): void {
  const c = v.c;
  const hi = Math.max(...s.who.map((i) => s.score[i]));
  const lo = Math.min(0, ...s.who.map((i) => s.score[i]));
  s.p.forEach((p, i) => {
    if (p.seat < 0) return shoot(v, i, -1, p.x, GY - PEEK + TALL, { mood: 'happy' });
    const n = s.score[p.seat];
    const u = smooth(clamp((tf - 6) / 54, 0, 1));
    const h = 34 + 150 * ((n - lo) / Math.max(1, hi - lo)) * u + Math.sin(v.time * 5 + i) * 2;
    const col = seatCol(p.seat);
    c.fillStyle = PAL.paperL;
    c.fillRect(p.x - 24, GY - h, 48, h + 6);
    c.fillStyle = '#6cb04f';
    c.fillRect(p.x - 20, GY - h, 40, h + 6);
    c.fillStyle = '#a5d65c';
    c.fillRect(p.x - 15, GY - h, 8, h + 6);
    c.fillStyle = '#2f7040';
    for (let y = GY - 26; y > GY - h; y -= 34) c.fillRect(p.x - 23, y, 46, 4);
    lip(c, p.x);
    const win = n === hi && tf > 62;
    drawFace(c, p.seat as Seat, p.x, GY - h - 24 - (win ? Math.abs(Math.sin(v.time * 7)) * 10 : 0), 32, tf < 62 ? 'scared' : win ? 'happy' : n < 0 ? 'dizzy' : 'normal');
    if (tf > 58) {
      panel(c, p.x - 45, GY + 40, 90, 44, { r: 10 });
      text(c, `${signedPlain(n)}点`, p.x, GY + 63, { size: 28, font: 'head', align: 'center', base: 'middle', color: win ? PAL.michiD : PAL.ink, max: 78 });
      if (win) text(c, 'いちばん!', p.x, GY + 106, { size: 24, font: 'head', align: 'center', base: 'middle', color: PAL.goldL, stroke: col.deep, strokeW: 5 });
    }
  });
}
