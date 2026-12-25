// だるまさんの絵のまとめ役。走る人、鬼の画面の幕、言葉と音
import { pattern } from '../../art/ink.ts';
import { text } from '../../art/ui.ts';
import { clamp, lerp, smooth } from '../../core/dmath.ts';
import { BH, BW } from '../../core/types.ts';
import type { View } from '../../core/types.ts';
import { PAL, banner, drawPops, fade, fair, hero, hudScores, hudTime, mark, pop, seatCol, shade, snd } from '../kit.ts';
import { drawGaze, drawOni } from './oni.ts';
import { drawFlag, drawGround, drawSay, drawTree } from './scene.ts';
import { BACK, CAUGHT, CHANT, CLOSE, DIZZY, DOLL, FIN, FLAG, HOME, INTRO, LANE, ONI_X, ONI_Y, POSES, ROLL, RUN, SLIDE, STARE, T_CAUGHT, T_HOME, T_SPIN, T_TOUCH, TOUCH, TURN, TWITCH, ahead, oniOf, rollLen, runners } from './sim.ts';
import type { Runner, S } from './sim.ts';
import './sound.ts';
import { dollFace, dollRun, stone } from './stone.ts';

type C2D = CanvasRenderingContext2D;
const TAU = Math.PI * 2;
const { sin, abs, max, min, PI } = Math;
/** 鬼の画面で、幕がかかっている所の右端。すぐ後ろまで来た人だけが見える */
export const VEIL = 338;
const Z = 1.2; // 石のだるまの大きさ
const dust = [0, 0, 0, 0, 0];
const outBack = (t: number): number => ((t = clamp(t, 0, 1) - 1), 1 + 2.7 * t * t * t + 1.7 * t * t);

/** 張り手。紙の大きな手 */
function hand(c: C2D, x: number, y: number, z: number, who: number): void {
  const col = who === DOLL ? { base: PAL.red, dark: PAL.redD } : seatCol(who);
  c.save();
  c.translate(x, y);
  c.scale(z, z);
  c.lineCap = c.lineJoin = 'round';
  const fingers: readonly (readonly [number, number, number, number])[] = [[2, -10, 8, -30], [9, -6, 21, -24], [11, 2, 28, -11], [9, 9, 26, 4], [-3, 9, 6, 26]];
  for (const [w, q] of [[17, PAL.paperL], [11, col.base]] as const) {
    c.strokeStyle = c.fillStyle = q;
    c.lineWidth = w;
    c.beginPath();
    for (const [a, b, d, e] of fingers) c.moveTo(a, b), c.lineTo(d, e);
    c.stroke();
    c.beginPath();
    c.arc(0, 0, 14 + (w - 11) / 2, 0, TAU);
    c.fill();
    if (w === 17) {
      // 袖
      c.fillRect(-34, -11, 28, 22);
      continue;
    }
    c.fillStyle = col.dark;
    c.fillRect(-32, -8, 22, 16);
  }
  c.strokeStyle = fade(PAL.ink, 0.35);
  c.lineWidth = 2;
  c.beginPath();
  c.arc(-1, 1, 8, -0.6, 1.6);
  c.stroke();
  c.restore();
}
function streaks(c: C2D, x: number, y: number, k: number, col: string): void {
  c.strokeStyle = col;
  c.lineWidth = 4;
  c.lineCap = 'round';
  c.beginPath();
  for (const [d, h, l] of [[-34, -44, 30], [-40, -28, 44], [-34, -12, 34]] as const) {
    c.moveTo(x + d, y + h);
    c.lineTo(x + d - l * k, y + h);
  }
  c.stroke();
}
function runner(v: View, s: S, i: number, r: Runner, q: Runner): void {
  const c = v.c;
  const y = LANE[r.lane];
  const x = abs(r.x - q.x) > 40 ? r.x : lerp(q.x, r.x, v.a);
  const t = r.t + v.a;
  const isDoll = i === DOLL;
  const act = (o: Parameters<typeof hero>[4], yy: number = y): void => (isDoll ? dollRun(c, x, yy, v.time, abs(r.vx) > 0.5, o?.angle ?? 0) : hero(v, i, x, yy, { face: 1, scale: 1.7, ...o }));
  const me = v.me === i;
  let top = 88;
  switch (r.st) {
    case RUN: {
      if (s.ph === STARE) {
        // 固まる。ぽんっと石に
        const k = 0.45 + 0.55 * outBack((s.t + v.a) / 9);
        shade(c, x, y + 2, 28);
        if (r.hold > 0) c.save(), c.translate(sin(v.time * 80) * 2, 0);
        stone(c, i, x, y, r.pose, { k, z: Z });
        if (r.hold > 0) c.restore();
        top = 104;
        break;
      }
      shade(c, x, y + 2, 24);
      const warn = s.ph === TWITCH || s.ph === TURN;
      if (r.slide > 0) {
        const k = r.slide / SLIDE;
        streaks(c, x, y, k, PAL.paperL);
        act({ act: 'panic', mood: 'scared', angle: 0.42 * smooth(k * 1.6), vx: 3 });
      } else if (r.lunge > 0) {
        act({ act: 'throw', mood: 'angry', vx: 0, angle: 0.16 });
        const u = 1 - (r.lunge - v.a) / 12;
        const e = smooth(clamp(u * 2.6, 0, 1)) - smooth(clamp((u - 0.6) * 2.5, 0, 1)) * 0.8;
        // 手は、どつく相手の道へのびる
        const all = runners(s);
        const j = all.find((n) => s.r[n].by === i && s.r[n].slide > 0) ?? ahead(s, i, all);
        const dy = j >= 0 ? LANE[s.r[j].lane] - y : 0;
        const far = j >= 0 ? clamp(s.r[j].x - x - 34, 0, 60) : 24;
        c.save();
        c.translate(x + 18 + e * (10 + far), y - 36 + e * dy * 0.82);
        c.rotate(Math.atan2(dy, 90) * 0.8);
        hand(c, 0, 0, 0.7 + e * 0.5, i);
        c.restore();
      } else if (s.ph === CLOSE && r.x >= FLAG && s.t > 12) act({ act: 'cheer', mood: 'happy' }, y - abs(sin(v.time * 9)) * 9);
      else if (abs(r.vx) > 0.5) act({ act: 'run', vx: max(2.4, r.vx * 1.6), mood: warn ? 'scared' : r.x > FLAG ? 'smug' : 'normal' });
      else act({ act: s.ph === INTRO ? 'brace' : 'idle', mood: warn ? 'scared' : s.ph === CHANT && r.x > 60 ? 'scared' : 'normal' });
      break;
    }
    case CAUGHT: {
      // 石のまま、つつーーー。止まってから、ふくらむ
      const u = clamp(t / T_CAUGHT, 0, 1);
      const tame = clamp((t - (T_CAUGHT - 11)) / 11, 0, 1);
      shade(c, x, y + 2, 28);
      if (r.vx > 0.5) streaks(c, x - 4, y + 4, min(1, r.vx / 2.4), PAL.paperL);
      stone(c, i, x + (tame > 0 ? sin(v.time * 90) * 2.5 : 0), y, r.pose, { k: 0.45 + 0.55 * outBack(t / 9), z: Z * (1 + tame * 0.14), tilt: 0.16 * (1 - u) + sin(t * 0.5) * 0.03, mood: 'scared' });
      // 冷や汗
      c.fillStyle = PAL.sky;
      c.strokeStyle = PAL.paperL;
      c.lineWidth = 2;
      for (const d of [-1, 1]) {
        const w = ((t * 0.05 + (d > 0 ? 0.5 : 0)) % 1) * 22;
        c.beginPath();
        c.ellipse(x + d * 26 + d * w * 0.5, y - 86 - sin((w / 22) * PI) * 12 + w * 0.5, 4, 6.5, d * 0.4, 0, TAU);
        c.fill();
        c.stroke();
      }
      top = 104;
      break;
    }
    case ROLL: {
      const k = clamp(t / rollLen(r), 0, 1);
      const hop = abs(sin(k * PI * 2.5)) * 74 * (1 - k * 0.8);
      shade(c, x, y + 2, 26 - hop * 0.12);
      stone(c, i, x, y - hop, r.pose, { rolling: true, roll: (x - r.from) / 21, mood: 'dizzy', z: Z });
      break;
    }
    case DIZZY: {
      shade(c, x, y + 2, 26);
      if (isDoll) dollRun(c, x, y, 0, false, sin(v.time * 8) * 0.14);
      else act({ act: 'sit', mood: 'dizzy' });
      for (let n = 0; n < 3; n++) {
        const a = v.time * 6 + (n * TAU) / 3;
        star(c, x + Math.cos(a) * 26, y - 78 + sin(a) * 7, 7);
      }
      top = 92;
      break;
    }
    case TOUCH:
      shade(c, x, y + 2, 26);
      act({ act: 'throw', mood: 'happy', angle: 0.2 });
      hand(c, x + 26 + (t / T_TOUCH) * 8, y - 34, 0.95 + (t / T_TOUCH) * 0.25, i);
      break;
    case HOME: {
      const k = clamp(t / T_HOME, 0, 1);
      const up = sin(k * PI) * 104;
      shade(c, x, y + 2, 26 - up * 0.1);
      if (isDoll) dollRun(c, x, y - up, 0, false, -k * TAU);
      else hero(v, i, x, y - up, { face: -1, scale: 1.7, act: k < 1 ? 'cheer' : 'idle', mood: 'happy', vx: -4 });
      if (k < 1) top += up;
      break;
    }
  }
  if (me) mark(v, i, x, y, top, s.turn === 0 ? s.k : s.ph === INTRO ? s.t : 999);
  // 足もとの土けむり
  if (r.st === RUN && (r.vx > 1 || r.slide > 8) && s.k - dust[i] > 9) {
    dust[i] = s.k;
    if (!hidden(v, s)) v.parts.emit('run', x - 8, y + 2, 1);
  }
  if (dust[i] > s.k) dust[i] = 0;
}
function star(c: C2D, x: number, y: number, r: number): void {
  c.beginPath();
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * TAU - PI / 2;
    const q = i & 1 ? r * 0.45 : r;
    c.lineTo(x + Math.cos(a) * q, y + sin(a) * q);
  }
  c.closePath();
  c.strokeStyle = PAL.paperL;
  c.lineWidth = 4;
  c.lineJoin = 'round';
  c.stroke();
  c.fillStyle = PAL.gold;
  c.fill();
}
/** 鬼の画面では、後ろを向いている間、後ろの人が見えない。見本では隠さない */
const hidden = (v: View, s: S): boolean => v.me === oniOf(s) && !v.demo && (s.ph === CHANT || s.ph === TWITCH || s.ph === BACK);
function veilK(s: S, a: number): number {
  const t = s.t + a;
  if (s.ph === INTRO) return smooth(clamp((t - 74) / 20, 0, 1));
  if (s.ph === CHANT || s.ph === TWITCH) return 1;
  if (s.ph === TURN) return 1 - smooth(clamp((t - 4) / (T_SPIN - 2), 0, 1));
  if (s.ph === BACK) return smooth(clamp(t / 14, 0, 1));
  if (s.ph === CLOSE) return s.t < 10 ? 1 - smooth(t / 10) : 0;
  return 0;
}
function veil(v: View, s: S, k: number): void {
  if (k <= 0.01) return;
  const c = v.c;
  const E = -24 + (VEIL + 24) * k;
  const top = 276;
  const edge = (d: number): void => {
    c.beginPath();
    c.moveTo(-20, top + d * 0.6);
    c.lineTo(E - 14 + d, top + d * 0.6);
    for (let i = 0; i < 7; i++) {
      const y0 = top + (i * (BH + 20 - top)) / 7;
      const y1 = top + ((i + 1) * (BH + 20 - top)) / 7;
      c.quadraticCurveTo(E + 16 + d + sin(v.time * 1.6 + i) * 4, (y0 + y1) / 2, E - 14 + d, y1);
    }
    c.lineTo(-20, BH + 20);
    c.closePath();
  };
  c.save();
  edge(5);
  c.fillStyle = PAL.paperL;
  c.fill();
  edge(0);
  c.fillStyle = PAL.nightL;
  c.fill();
  c.fillStyle = pattern(c, 'seigaiha', fade(PAL.indigoL, 0.3), 4.5);
  c.fill();
  c.clip();
  // 足音だけは分かる
  for (const i of runners(s)) {
    const r = s.r[i];
    if (r.st !== RUN || (r.vx < 0.7 && r.slide <= 0)) continue;
    const y = LANE[r.lane];
    for (let n = 0; n < 3; n++) {
      const u = (s.k * 0.055 + v.a * 0.055 + n / 3 + i * 0.2) % 1;
      c.fillStyle = fade(PAL.paperD, 0.95 * (1 - u));
      c.beginPath();
      c.arc(r.x - 6 - u * 34, y - 8 - u * 18, 8 + u * 13, 0, TAU);
      c.fill();
    }
    text(c, 'ひた', r.x - 8 + sin(s.k * 0.3 + i) * 3, y - 30 - ((s.k + i * 5) % 16 < 8 ? 5 : 0), { size: 22, font: 'head', align: 'center', base: 'middle', color: PAL.paperD, alpha: 0.85 });
  }
  if (k > 0.98) {
    text(c, '声と 文字は、ずれていても いい', 16, BH - 20, { size: 21, font: 'head', base: 'middle', color: PAL.goldL, stroke: PAL.nightX, strokeW: 4 });
    text(c, 'うしろは 見えない…', 16, top + 24, { size: 24, font: 'head', base: 'middle', color: PAL.paperL, stroke: PAL.nightX, strokeW: 5 });
  }
  c.restore();
}
/** 終わり: 勝った人が踊り、ほかの人は石のだるま */
function finale(v: View, s: S): void {
  const c = v.c;
  const best = max(...s.who.map((i) => s.score[i]));
  const n = s.who.length;
  const list = [...s.who].sort((a, b) => s.score[a] - s.score[b]);
  list.forEach((i) => {
    const at = s.who.indexOf(i);
    const x = BW / 2 + (at - (n - 1) / 2) * 122;
    const y = 500;
    const k = clamp((s.t + v.a - at * 3) / 14, 0, 1);
    shade(c, x, y + 3, 34);
    if (s.score[i] === best) hero(v, i, x, y - abs(sin(v.time * 7)) * 22 * k, { act: 'cheer', mood: 'happy', face: 1, scale: 2.5 * (0.4 + 0.6 * outBack(k)) });
    else stone(c, i, x, y, (i * 2 + s.turn + s.order[0]) % POSES, { k: 0.4 + 0.6 * outBack(k), z: 1.3 });
    if (v.me === i) mark(v, i, x, y, s.score[i] === best ? 148 : 116);
    text(c, `${s.score[i]}点`, x, y + 38, { size: 27, font: 'head', align: 'center', base: 'middle', color: PAL.paperL, stroke: seatCol(i).deep, strokeW: 6 });
  });
}
/** いまの鬼(onFx のため。draw で毎回入れる) */
let oniSeat = -1;
let touchAt = -99;
/** 鬼が名前を呼ぶ。「ミチ、うごいた!」 */
function call(v: View, s: S): void {
  const c = v.c;
  const o = oniOf(s);
  if (s.ph === CLOSE && s.t > 9) return; // 「こうたい」の帯に重ねない
  let n = 0;
  let low = 0; // 「〜のせい」の札のぶん、次の行を下げる
  for (const i of runners(s)) {
    const r = s.r[i];
    const t = r.t + v.a + (r.st === DIZZY ? rollLen(r) : 0);
    if ((r.st !== ROLL && r.st !== DIZZY) || t > 56) continue;
    const k = outBack(t / 8) * smooth(clamp((56 - t) / 8, 0, 1));
    const y = 164 + n++ * 48 + low;
    c.save();
    c.translate(196, y);
    c.scale(max(0.01, k), max(0.01, k));
    c.rotate(-0.03);
    const say = i === DOLL ? 'からくり… はずれ!' : `${v.names[i] ?? ''}、うごいた!`;
    c.lineJoin = 'round';
    // 先にふちを全部引いてから、中を塗る(しっぽの境目が出ないように)
    for (const w of [8, 0]) {
      c.beginPath();
      c.roundRect(-172, -22, 344, 44, 22);
      if (n === 1) c.moveTo(164, -8), c.lineTo(208, 42), c.lineTo(130, 10), c.closePath();
      c.strokeStyle = seatCol(o).base;
      c.fillStyle = PAL.paperL;
      c.lineWidth = w || 1;
      if (w) c.stroke();
      else c.fill();
    }
    text(c, say, 0, 1, { size: 30, font: 'head', align: 'center', base: 'middle', color: i === DOLL ? PAL.inkL : seatCol(i).deep, max: 320 });
    // おされて動いた人は、だれのせいかも言いつける
    if (r.by >= 0) {
      const q = r.by === DOLL ? { base: PAL.red, deep: PAL.michiX } : seatCol(r.by);
      c.beginPath();
      c.roundRect(-150, 25, 270, 34, 9);
      c.fillStyle = q.deep;
      c.fill();
      text(c, `${r.by === DOLL ? 'からくり' : (v.names[r.by] ?? '')}が どついた!`, -15, 43, { size: 24, font: 'head', align: 'center', base: 'middle', color: PAL.paperL, max: 250 });
      low += 38;
    }
    c.restore();
  }
}
export function draw(v: View, s: S, prev: S): void {
  const c = v.c;
  fair(v, 0, 'karada');
  drawGround(v);
  const o = (oniSeat = oniOf(s));
  if (s.ph === FIN) {
    drawTree(v);
    finale(v, s);
    v.parts.draw(c, 'back');
    v.parts.draw(c, 'front');
    drawPops(v);
    hudScores(v, s.who, s.score);
    return;
  }
  // 自分の走る道を、自分の色でうすく染める
  if (v.me >= 0 && v.me !== o && s.who.includes(v.me)) {
    c.fillStyle = fade(seatCol(v.me).base, 0.2);
    c.fillRect(0, LANE[s.r[v.me].lane] - 39, BW, 72);
  }
  drawFlag(v, s.ph === CLOSE);
  drawTree(v, s.ph === CHANT ? max(0, 1 - s.gap / 7) * 1.5 : 0);
  v.parts.draw(c, 'back');
  drawGaze(v, s);
  // 奥の道から順に。鬼は、真ん中の道の少し手前
  const same = prev.turn === s.turn && prev.r.length === s.r.length ? prev : s;
  const list = runners(s).sort((a, b) => LANE[s.r[a].lane] - LANE[s.r[b].lane]);
  const tk = touchAt > v.time ? -1 : (v.time - touchAt) * 60;
  const oni = (): void => {
    drawOni(v, s, tk >= 0 && tk < 20 ? 20 - tk : 0);
    if (v.me === o) mark(v, o, ONI_X - 4, ONI_Y, 158, s.ph === INTRO ? 0 : 999);
  };
  let done = false;
  for (const i of list) {
    if (!done && LANE[s.r[i].lane] > ONI_Y) oni(), (done = true);
    runner(v, s, i, s.r[i], same.r[i]);
  }
  if (!done) oni();
  if (v.me === o && !v.demo) veil(v, s, veilK(s, v.a));
  v.parts.draw(c, 'front');
  call(v, s);
  drawPops(v);
  drawSay(v, s, v.me === o);
  hudScores(v, s.who, s.score, { mood: (i) => (i === o ? 'angry' : 'normal') });
  hudTime(v, s.ph === INTRO ? s.len : s.left, 5);
  if (s.ph === INTRO) {
    const mine = v.me === o;
    banner(v, mine ? 'あなたが 鬼!' : `${v.names[o] ?? ''}が 鬼!`, s.t, 92, { sub: mine ? '声に出して となえて、急に ふりむけ!' : 'うしろを向いている すきに、鬼へ タッチ', color: mine ? PAL.red : seatCol(o).base, y: 206 });
  }
  if (s.ph === CLOSE) {
    const last = s.turn + 1 >= s.order.length;
    const nx = last ? -1 : s.order[s.turn + 1];
    banner(v, last ? 'おしまい!' : '鬼を こうたい!', s.t - 8, 62, { color: last ? PAL.red : seatCol(nx).base, y: 186 });
  }
}

export function onFx(v: View, name: string, x: number, y: number, a: number, b: number): void {
  const mine = v.me === a;
  switch (name) {
    case 'daruma_ban':
      snd(v, 'drum_don', x);
      break;
    case 'daruma_go':
      snd(v, 'whistle', x);
      break;
    case 'daruma_say':
      snd(v, 'daruma_moji', x, { rate: 0.86 + b * 0.05 });
      break;
    case 'daruma_yet':
      if (mine) {
        pop(v, `あと ${b}文字!`, x - 30, y - 168, { size: 27, color: PAL.goldL });
        snd(v, 'ui_error', x, { who: a, own: true });
      }
      break;
    case 'daruma_twitch':
      snd(v, 'daruma_piku', x);
      pop(v, 'ぴくっ', x - 76, y - 134, { size: 32, color: PAL.goldL, edge: PAL.michiX, life: 0.5, tilt: -0.12 });
      break;
    case 'daruma_turn':
      snd(v, 'daruma_kuru', x);
      break;
    case 'daruma_see':
      snd(v, 'daruma_ishi', 200);
      v.parts.emit('dust', x - 10, y, 40);
      break;
    case 'daruma_slip':
      snd(v, 'daruma_tsu', x, { who: a });
      pop(v, 'つつーーー', x - 66, y + 14, { size: 24, life: 0.75 });
      break;
    case 'daruma_out':
      snd(v, 'daruma_goro', x, { who: a });
      v.parts.emit('break', x, y - 34, 2, 46);
      if (b) pop(v, '+1', ONI_X, ONI_Y - 168, { size: 36, color: PAL.goldL, edge: PAL.michiX, life: 0.9 });
      if (mine) v.shake(6);
      break;
    case 'daruma_home':
      v.parts.emit('land', x, y, 1);
      break;
    case 'daruma_back':
      if (b > 2) snd(v, 'daruma_fuu', x), pop(v, 'ふぅ…', x - 70, y - 104, { size: 26, life: 0.9 });
      break;
    case 'daruma_punch':
      snd(v, 'throw', x, { who: a });
      break;
    case 'daruma_hit':
      snd(v, 'daruma_harite', x, { who: v.me === a ? a : b });
      if (v.me === oniSeat && !v.demo) break; // 鬼には見えない
      v.parts.emit('star', x - 14, y - 34, 4);
      pop(v, 'どんっ!', x - 6, y - 84, { size: 30, color: PAL.paperL, edge: b === DOLL ? PAL.redD : seatCol(b).deep, life: 0.55, tilt: 0.1 });
      if (mine) v.shake(4);
      break;
    case 'daruma_touch':
      touchAt = v.time;
      snd(v, 'daruma_tatch', x, { who: a });
      v.parts.emit('sparkle', x + 34, y - 40, 34);
      pop(v, b ? 'タッチ! +3' : 'からくり タッチ!', x - 40, y - 104, { size: 36, color: PAL.goldL, edge: a === DOLL ? PAL.redD : seatCol(a).deep, life: 1 });
      break;
    case 'daruma_flag':
      snd(v, 'gu', x, { who: a });
      pop(v, '旗ごえ +1', x, y - 96, { size: 28, color: PAL.goldL, edge: seatCol(a).deep, life: 1 });
      break;
    case 'daruma_close':
      snd(v, 'drum_roll', x);
      break;
  }
}
/** 札の絵: 赤いだるまの大きな目玉が、横を見ている */
export function icon(c: C2D, r: number, t: number): void {
  c.save();
  c.scale(r / 100, r / 100);
  c.fillStyle = '#e9a978';
  c.beginPath();
  c.arc(0, 0, 100, 0, TAU);
  c.fill();
  c.save();
  c.clip();
  c.fillStyle = PAL.pine;
  c.fillRect(-100, 58, 200, 50);
  c.restore();
  c.save();
  c.translate(0, 4 + sin(t * 2) * 1.5);
  c.scale(2.35, 2.35);
  c.translate(0, 2);
  const body = (): void => {
    c.beginPath();
    c.moveTo(0, -33);
    c.bezierCurveTo(19, -33, 32, -14, 33, 5);
    c.bezierCurveTo(33, 21, 19, 31, 0, 31);
    c.bezierCurveTo(-19, 31, -33, 21, -33, 5);
    c.bezierCurveTo(-32, -14, -19, -33, 0, -33);
    c.closePath();
  };
  body();
  c.strokeStyle = PAL.paperL;
  c.lineWidth = 5;
  c.stroke();
  c.fillStyle = PAL.redD;
  c.fill();
  c.save();
  body();
  c.clip();
  c.fillStyle = PAL.red;
  c.beginPath();
  c.arc(-4, -4, 32, 0, TAU);
  c.fill();
  c.strokeStyle = PAL.gold;
  c.lineWidth = 3.4;
  c.beginPath();
  for (const d of [-1, 1]) {
    c.moveTo(d * 4, 32);
    c.quadraticCurveTo(d * 13, 15, d * 28, 21);
  }
  c.stroke();
  c.restore();
  dollFace(c, 0, -5, 23);
  // 横を見る目
  for (const d of [-1, 1]) {
    c.fillStyle = PAL.white;
    c.strokeStyle = PAL.ink;
    c.lineWidth = 2.4;
    c.beginPath();
    c.arc(d * 10, -6, 9.6, 0, TAU);
    c.fill();
    c.stroke();
    c.fillStyle = PAL.ink;
    c.beginPath();
    c.arc(d * 10 - 4.4, -4.6, 4.4, 0, TAU);
    c.fill();
  }
  c.restore();
  c.restore();
}
