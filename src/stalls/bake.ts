// 化け合戦: 同じお面の踊り手の群れにまぎれて団子を食べ、あやしい頭を踏む。盤面は bake/board.ts、紙人形とやぐらの絵は bake/art.ts
//
// 秘密の守り方: 踊り手は、人も人形も同じ部品・同じ順番(踊り手の番号の順)・同じ計算で描く。
// だれがどれかは、自分の足もとの輪(v.me だけ)と、お面が外れたとき(全員に見せてよい)にしか出さない。
// ほかの人の点は5秒ごとにまとめて直し、最後の10秒は伏せる。跳んだ音も、自分の分しか鳴らさない。
import { drawFace } from '../art/hero.ts';
import { registerPart } from '../art/parts.ts';
import { text } from '../art/ui.ts';
import { registerSfx } from '../audio/index.ts';
import { clamp, lerp, smooth } from '../core/dmath.ts';
import type { Seat, View } from '../core/types.ts';
import { POSE, bodyCell, dango, headCell, leanOf, neckOf, stage, stuffed } from './bake/art.ts';
import { BARE, DOLL, GOLD, HOLD, LIMIT, LY, OUT, TALL, bot, dangoY, init, isMask, result, step } from './bake/board.ts';
import type { Dancer, S } from './bake/board.ts';
import { PAL, banner, drawPops, fade, fair, hudScores, hudTime, mark, pop, seatCol, shade, snd } from './kit.ts';
import { registerStall } from './reg.ts';
import type { Award } from './reg.ts';

type C2D = CanvasRenderingContext2D;

// ---- 見える位置 ----
// ほかの人の入力は遅れて届くので、届いた瞬間に少しだけ位置が直る。そこで「直ったのが人間」とばれないように、
// 踊り手全員の小さなずれを、同じやり方でなめらかに直す(見た目だけ。自分の踊り手はすぐ動かす)
interface Soft { x: number; y: number; ex: number; ey: number }
let soft: Soft[] = [];
let softT = -1;
let softK = -1;
function place(v: View, s: S, prev: S): Soft[] {
  const dt = clamp((v.time - softT) * 60, 0, 6);
  const go = s.k > LIMIT ? 0 : dt; // 時間切れの後は、だれも進まない
  if (soft.length !== s.dn.length || s.k < softK - 30 || s.k > softK + 90 || v.time < softT) soft = [];
  softT = v.time;
  softK = s.k;
  s.dn.forEach((d, i) => {
    const p = prev.dn[i] ?? d;
    const x = lerp(p.x, d.x, v.a);
    const y = lerp(p.y, d.y, v.a);
    const q = (soft[i] ??= { x, y, ex: 0, ey: 0 });
    // 前に描いた所から、いまの速さで進んだはずの所。そこから離れすぎていたら、ずれとして持つ
    const self = d.own >= 0 && d.own === v.me;
    const jx = x - (q.x + d.vx * go);
    const jy = y - (q.y + (d.on ? 0 : d.vy * go));
    const keep = 0.8 ** dt;
    q.ex *= keep;
    q.ey *= keep;
    if (!self && Math.abs(jx) > 3.5 && Math.abs(jx) < 60) q.ex -= jx;
    if (!self && !d.on && Math.abs(jy) > 7 && Math.abs(jy) < 60) q.ey -= jy;
    q.x = x;
    q.y = y;
  });
  return soft;
}

// ---- 踊り手 ----
function poseOf(s: S, d: Dancer): number {
  if (d.stun > 0) return POSE.sit;
  if (d.ht > 0) return d.hr === 1 ? POSE.down : POSE.crouch;
  if (d.wind > 0) return POSE.crouch;
  if (!d.on) return d.vy < 0 ? POSE.up : POSE.down;
  if (Math.abs(d.vx) > 0.5) return POSE.walk + ((Math.floor(d.x / 11) % 4) + 4) % 4;
  return POSE.dance + (Math.floor(s.k / 26) % 4); // 立てば、全員がそろって踊る
}
/** 1人描く。head: 何も言わなければ、お面。素顔の人だけ、その人の顔 */
function dancer(v: View, s: S, d: Dancer, x: number, y: number): void {
  const c = v.c;
  const n = poseOf(s, d);
  const all = s.end >= 15;
  const t = v.time;
  let sx = 1;
  let sy = 1;
  if (d.ht > 0) {
    // ためている間: 踏まれた方がつぶれ、2人ともぷるぷる
    const k = 1 - (d.ht - v.a) / HOLD;
    if (d.hr === 2) (sy = 1 - 0.26 * smooth(Math.min(1, k * 2))), (sx = 1 / sy);
    else y += 8 * smooth(Math.min(1, k * 2));
    x += Math.sin(s.k * 2.4) * 1.4;
  } else if (!d.on && d.vy < -3) (sy = 1.07), (sx = 0.95);
  c.save();
  c.translate(x, y);
  c.scale(d.face < 0 ? -sx : sx, sy);
  if (d.doll > DOLL - 34 && d.own < 0) c.rotate(Math.sin((DOLL - d.doll) * 0.55) * 0.16 * ((d.doll - DOLL + 34) / 34));
  bodyCell(c, v.px, n);
  c.rotate(leanOf(n));
  const bob = d.on && !d.stun && !d.ht && n < 4 ? (n & 1 ? 1.5 : 0) : 0;
  c.translate(n === POSE.sit ? 0 : 1, neckOf(n) - 9 + bob);
  const seat = d.own;
  const bare = seat >= 0 && (d.bare > 0 || all);
  if (bare) {
    const age = all ? s.end - 15 : Math.max(0, BARE - d.bare);
    const z = 1 + 0.35 * Math.max(0, 1 - age / 12);
    drawFace(c, seat as Seat, 0, -1, (d.bare > 0 ? 19 : 17) * z, all ? endMood(s, seat) : d.stun > 0 ? 'dizzy' : 'scared');
  } else if (d.doll > 0 || (all && seat < 0)) {
    const age = all ? s.end - 15 : DOLL - d.doll;
    headCell(c, v.px, 'doll', 1.12 + 0.4 * Math.max(0, 1 - age / 14));
  } else {
    c.rotate(Math.sin(t * 3 + x * 0.02) * 0.03);
    headCell(c, v.px, 'mask');
  }
  c.restore();
}
const endMood = (s: S, i: number): 'happy' | 'normal' | 'scared' => (s.who.every((j) => s.score[j] <= s.score[i]) ? 'happy' : s.score[i] ? 'normal' : 'scared');

// ---- 自分の印(自分の画面にだけ) ----
function ring(v: View, x: number, y: number, k: number, front: boolean): void {
  const c = v.c;
  const col = seatCol(v.me);
  const a0 = front ? 0 : Math.PI;
  const beat = Math.sin(v.time * 5) * 1.2;
  const arc = (r: number, w: number, st: string): void => {
    c.strokeStyle = st;
    c.lineWidth = w;
    c.beginPath();
    c.ellipse(x, y + 1, r, r * 0.34, 0, a0, a0 + Math.PI);
    c.stroke();
  };
  arc(25 + beat, 8.5, PAL.ink);
  arc(25 + beat, 6, PAL.paperL);
  arc(25 + beat, 3.4, col.base);
  // 始めと、入れかわった直後: 大きな輪がきゅっと縮んで、場所を教える
  if (k < 46) {
    const r = 25 + 150 * (1 - smooth(k / 46));
    c.globalAlpha = 0.9;
    c.strokeStyle = PAL.paperL;
    c.lineWidth = 7;
    c.beginPath();
    c.arc(x, y - 30, r + 14, 0, 7);
    c.stroke();
    c.strokeStyle = col.base;
    c.lineWidth = 4;
    c.stroke();
    c.globalAlpha = 1;
  }
}

// ---- 団子 ----
function drawDango(v: View, s: S): void {
  const c = v.c;
  for (const g of s.dg) {
    const k = s.k + v.a - g.k;
    if (k < 0 || (g.got && s.k - g.got > 16)) continue;
    const y1 = dangoY(g);
    const top = g.gold ? 56 : g.lv === 0 ? LY[2] + 12 : g.lv === 2 ? LY[4] + 12 : 134;
    const u = clamp(k / (g.f), 0, 1);
    const from = g.gold ? 40 : top - 36;
    let y = lerp(from, y1, g.gold ? u : smooth(u));
    const sw = Math.sin(v.time * 2 + g.x) * (g.gold ? 0.05 : 0.035);
    c.save();
    if (!g.gold) {
      c.beginPath();
      c.rect(0, top, 540, 400);
      c.clip();
    }
    if (g.got) y = y1 - (s.k - g.got) * 3; // ひもだけ、するすると戻る
    c.translate(g.x, top);
    c.rotate(sw);
    c.strokeStyle = PAL.ink;
    c.lineWidth = 4.5;
    c.beginPath();
    c.moveTo(0, 0);
    c.lineTo(0, y - top - 26);
    c.stroke();
    c.strokeStyle = g.gold ? PAL.goldL : PAL.strawL;
    c.lineWidth = 2.2;
    c.stroke();
    if (!g.got) {
      c.translate(0, y - top);
      if (g.gold) {
        c.fillStyle = fade(PAL.goldL, 0.78 + 0.1 * Math.sin(v.time * 7));
        c.beginPath();
        for (let i = 0; i < 16; i++) {
          const r = i & 1 ? 24 : 42;
          const q = (i / 16) * Math.PI * 2 + v.time * 0.6;
          c.lineTo(Math.cos(q) * r, Math.sin(q) * r);
        }
        c.fill();
      }
      dango(c, g.gold ? 11 : 8.6, !!g.gold);
    }
    c.restore();
  }
}

// ---- 見せ場: 口いっぱいの本人 ----
function burst(v: View, s: S, i: number): void {
  const k = OUT - s.out[i] + v.a;
  if (s.out[i] <= 0 || k > 66) return;
  const c = v.c;
  const d = s.dn[s.at[i]];
  const col = seatCol(i);
  const z = (k < 9 ? 0.3 + (k / 9) * 0.86 : 1 + 0.16 * Math.max(0, 1 - (k - 9) / 7)) * (k > 58 ? (66 - k) / 8 : 1) * clamp((12 - s.end) / 10, 0, 1); // 終わりの種明かしの前に、しまう
  if (z <= 0) return;
  const x = clamp(d.x, 62, 478);
  const y = Math.max(132, d.y - 96);
  c.save();
  c.translate(x, y);
  c.scale(z, z);
  c.rotate(Math.sin(k * 0.5) * 0.07);
  spiky(c, 62, col.light);
  stuffed(c, i as Seat, 29, col, v.time * 14);
  c.restore();
  text(c, `${v.names[i] ?? ''}!`, x, y + 56, { size: 24, font: 'head', align: 'center', base: 'middle', color: PAL.paperL, stroke: col.deep, strokeW: 5, max: 170, alpha: clamp(k / 8, 0, 1) * clamp((66 - k) / 8, 0, 1) * clamp((12 - s.end) / 10, 0, 1) });
}

/** 踏んだ相手が人形だったとき: へのへのもへじを大きく見せる */
function dollBurst(v: View, d: Dancer, x0: number, s: S): void {
  const k = DOLL - d.doll + v.a;
  if (k > 58) return;
  const c = v.c;
  const z = (k < 9 ? 0.3 + (k / 9) * 0.8 : 1 + 0.1 * Math.max(0, 1 - (k - 9) / 7)) * (k > 50 ? (58 - k) / 8 : 1);
  // しりもちをついた人の顔をかくさないよう、反対側へ寄せる
  let side = 0;
  for (const o of s.dn) if (o.stun > 0 && o.bare > 0 && Math.abs(o.x - d.x) < 60) side = o.x < d.x ? 1 : -1;
  const x = clamp(x0 + side * 56, 56, 484);
  const y = Math.max(126, d.y - 98);
  c.save();
  c.translate(x, y);
  c.scale(z, z);
  spiky(c, 50, PAL.stoneL);
  c.rotate(Math.sin(k * 0.35) * 0.14);
  headCell(c, v.px, 'doll', 1.75);
  c.restore();
  text(c, '人形!', x, y + 46, { size: 27, font: 'head', align: 'center', base: 'middle', color: PAL.paperL, stroke: PAL.ink, strokeW: 5, alpha: clamp(k / 6, 0, 1) * clamp((58 - k) / 8, 0, 1) });
}
/** ぎざぎざの紙(びっくりの吹き出し) */
function spiky(c: C2D, r: number, col: string): void {
  for (const [w, f] of [[r, PAL.paperL], [r * 0.89, col]] as const) {
    c.fillStyle = f;
    c.beginPath();
    for (let n = 0; n < 24; n++) {
      const q = (n / 24) * Math.PI * 2;
      const u = n & 1 ? w * 0.8 : w;
      c.lineTo(Math.cos(q) * u, Math.sin(q) * u);
    }
    c.fill();
  }
}

function draw(v: View, s: S, prev: S): void {
  const c = v.c;
  fair(v, 0.42);
  stage(c, v.px);
  v.parts.draw(c, 'back');
  drawDango(v, s);
  const at = place(v, s, prev);
  const live = s.end === 0;
  const mine = v.me >= 0 && s.who.includes(v.me) && s.at[v.me] >= 0 ? s.at[v.me] : -1;
  const age = mine >= 0 ? s.k - s.since[v.me] : 999;
  const here = mine >= 0 && live && s.out[v.me] === 0;
  s.dn.forEach((d, i) => (d.on || d.ht) && shade(c, at[i].x + at[i].ex, d.y + 2, 19, 0.35));
  const gx = here ? at[mine].x : 0;
  const gy = here ? at[mine].y : 0;
  // 3・2・1 の間は、輪がくり返し縮んで場所を教える
  if (here) ring(v, gx, gy, s.k === 0 ? (v.time % 1.1) * 60 : s.since[v.me] ? age : 999, false);
  // ばれた後の人と人形(もう全員が知っている)だけは、埋もれないように手前へ
  for (const front of [false, true]) s.dn.forEach((d, i) => isMask(d) !== front && dancer(v, s, d, at[i].x + at[i].ex, at[i].y + at[i].ey));
  if (here) {
    ring(v, gx, gy, 999, true);
    mark(v, v.me, gx, gy, TALL + 10, v.demo ? 0 : s.since[v.me] ? age + 60 : age - 40);
  }
  v.parts.draw(c, 'front');
  s.dn.forEach((d, i) => d.doll > 0 && live && dollBurst(v, d, at[i].x, s));
  for (const i of s.who) burst(v, s, i);
  // 人形を踏んで、お面が無い間
  if (here && s.dn[mine].bare > 0) text(c, '丸見え!', gx, gy - TALL - 34, { size: 24, font: 'head', align: 'center', base: 'middle', color: PAL.michiL, stroke: PAL.ink, strokeW: 5 });
  if (!live) ending(v, s, at);
  drawPops(v);
  const hide = s.k > GOLD && live;
  hudScores(v, s.who, [0, 1, 2, 3].map((i) => (i === v.me || !live ? s.score[i] : hide ? -1 : s.pub[i])), { fmt: (n) => (n < 0 ? '?' : String(n)), mood: (i) => (s.out[i] > 0 ? 'dizzy' : 'normal') });
  hudTime(v, LIMIT - s.k);
  banner(v, '金の団子!', s.k - GOLD, 90, { color: PAL.gold, y: 104 });
}
/** 終わり: 全員のお面が外れ、だれがどこにいたかが分かる */
function ending(v: View, s: S, at: Soft[]): void {
  const c = v.c;
  const k = s.end - 15 + v.a;
  if (k < 0) return;
  const a = clamp(k / 16, 0, 1);
  c.fillStyle = fade(PAL.nightX, 0.34 * a);
  c.fillRect(0, 56, 540, 544);
  const seats = [...s.who].sort((i, j) => at[s.at[i]].y - at[s.at[j]].y);
  const used: { x: number; y: number }[] = [];
  // 重なっている人は、横へ1歩ずれて並ぶ
  const xs = seats.map((i) => at[s.at[i]].x);
  for (let n = 0; n < 6; n++)
    for (let i = 0; i < seats.length; i++) for (let j = 0; j < i; j++) {
      const g = 88 - Math.abs(xs[i] - xs[j]);
      if (g <= 0 || Math.abs(at[s.at[seats[i]]].y - at[s.at[seats[j]]].y) > 70) continue;
      const w = (xs[i] >= xs[j] ? 1 : -1) * g * 0.5;
      xs[i] = clamp(xs[i] + w, 46, 494);
      xs[j] = clamp(xs[j] - w, 46, 494);
    }
  seats.forEach((i, n) => {
    const d = s.dn[s.at[i]];
    const p = at[s.at[i]];
    const px = lerp(p.x, xs[n], smooth(a));
    const col = seatCol(i);
    c.fillStyle = fade(col.light, 0.42 * a);
    c.beginPath();
    c.ellipse(px, p.y - 32, 46 * a, 52 * a, 0, 0, 7);
    c.fill();
    c.strokeStyle = col.base;
    c.lineWidth = 4;
    c.stroke();
    dancer(v, s, d, px, p.y);
    // 名札。重なりそうなら上へ
    const x = clamp(px, 62, 478);
    let y = p.y - 98;
    for (const u of used) if (Math.abs(u.x - x) < 120 && Math.abs(u.y - y) < 28) y = u.y - 28;
    used.push({ x, y });
    text(c, v.names[i] ?? '', x, Math.max(76, y), { size: 24, font: 'head', align: 'center', base: 'middle', color: PAL.paperL, stroke: col.deep, strokeW: 5, max: 150, alpha: a });
  });
}

// ---- 粒と音 ----
registerPart('bake_mask', (k, x, y, a = 0) => {
  const p = k.draw((c) => headCell(c, 1.5, 'loose', 1.6), x, y, 1.15);
  p.vx = (a & 1 ? -1 : 1) * k.r(90, 150);
  p.vy = -k.r(400, 470);
  p.g = 900;
  p.vr = (a & 1 ? -1 : 1) * 15;
  p.top = true;
  p.out = 0.2;
});
registerSfx('bake_eat', (k) => {
  for (let i = 0; i < 3; i++) k.voice({ say: 'a', dur: 0.06, pitch: 300 + i * 40, vol: 0.5, at: i * 0.075 });
  k.taiko({ kind: 'pon', rate: 1.5, vol: 0.8 });
});
registerSfx('bake_pon', (k) => {
  k.taiko({ kind: 'pon', rate: 0.9, vol: 1.1 });
  k.wood({ kind: 'clap', vol: 0.8 });
  k.taiko({ kind: 'oo', rate: 1.3, vol: 0.4 });
  k.boing({ f: 420, to: 840, dur: 0.42, vol: 0.7, at: 0.04 });
});
registerSfx('bake_miss', (k) => {
  k.wood({ kind: 'moku', rate: 0.8, vol: 1.1 });
  k.wood({ kind: 'moku', rate: 0.66, vol: 0.8, at: 0.11 });
  k.tone({ type: 'triangle', f: [[0, 340], [0.3, 150]], dur: 0.32, vol: 0.5, at: 0.1 });
});
function onFx(v: View, name: string, x: number, y: number, a: number, b: number): void {
  const me = v.me;
  switch (name) {
    case 'bake_hop': // 跳んだ音は、本人にだけ
      if (a === me) snd(v, 'jump1', x, { who: a, vol: 0.7 });
      break;
    case 'bake_eat': // どこで食べたかは全員に。だれが食べたかは、本人にだけ
      snd(v, 'bake_eat', x, a === me ? { who: a } : {});
      pop(v, 'ぱくっ', x, y - 6, { size: b ? 34 : 28, color: b ? PAL.goldL : PAL.paperL });
      if (a === me) pop(v, b ? '+3' : '+1', x, y - 42, { size: 34, color: PAL.goldL, edge: seatCol(a).deep, life: 0.95 });
      v.parts.emit('rice', x, y);
      break;
    case 'bake_press':
      snd(v, 'headstep', x, a === me ? { who: a } : {});
      break;
    case 'bake_pon': {
      const by = b % 10;
      snd(v, 'bake_pon', x, a === me || by === me ? { who: me } : {});
      v.parts.emit('bake_mask', x, y - 50, x > 270 ? 1 : 0);
      v.parts.emit('poof', x, y - 40, a);
      pop(v, 'ポン!', clamp(x, 62, 478) + (x > 270 ? -104 : 104), Math.max(132, y - 96), { size: 40, color: PAL.goldL, life: 0.9, tilt: x > 270 ? 0.12 : -0.12 });
      if (by === me) pop(v, `+${Math.floor(b / 10) % 10}`, clamp(x, 62, 478) + (x > 270 ? -104 : 104), Math.max(132, y - 96) + 46, { size: 38, color: PAL.goldL, edge: seatCol(by).deep, life: 1 });
      if (a === me && b >= 100) pop(v, `-${Math.floor(b / 100)}`, clamp(x, 62, 478) + (x > 270 ? -104 : 104), Math.max(132, y - 96) + 46, { size: 38, color: PAL.michiL, life: 1 });
      if (a === me || by === me) v.shake(a === me ? 8 : 5);
      break;
    }
    case 'bake_miss':
      snd(v, 'bake_miss', x, a === me ? { who: a } : {});
      v.parts.emit('star', x, y - 60);
      if (a === me) {
        v.shake(5);
        if (b) pop(v, `-${b}`, x, y - 176, { size: 34, color: PAL.michiL, life: 1 });
      }
      break;
    case 'bake_smoke':
      snd(v, 'shrink', x);
      v.parts.emit('smoke', x, y, 1.5);
      break;
    case 'bake_back':
      v.parts.emit('smoke', x, y, 0.6);
      break;
    case 'bake_new': // 新しい自分の場所は、本人にだけ
      if (a === me) snd(v, 'respawn', x, { who: a });
      break;
    case 'bake_gold':
      snd(v, 'bell');
      snd(v, 'drum_roll');
      break;
    case 'bake_end':
      snd(v, 'drum_don');
      break;
    case 'bake_all':
      snd(v, 'drum_ka');
      snd(v, 'voice_wow0');
      break;
  }
}
function awards(s: S): Award[] {
  const out: Award[] = [];
  for (const i of s.who) {
    const [h, m, d, g] = [s.hit[i], s.miss[i], s.down[i], s.gold[i]];
    if (m >= 3) out.push({ who: i, name: '人形の天敵', why: `人形ばかり${m}回も踏んだ` });
    else if (d >= 3) out.push({ who: i, name: 'いい踏み心地', why: `頭を${d}回踏まれた` });
    else if (h >= 3) out.push({ who: i, name: '化けの皮はがし', why: `${h}人のお面を飛ばした` });
    else if (g >= 2) out.push({ who: i, name: 'がまん知らず', why: `金の団子を${g}本ほおばった` });
    else if (d === 0 && s.score[i] >= 5 && !out.some((o) => o.name === '名人形')) out.push({ who: i, name: '名人形', why: '最後まで、人間とばれなかった' });
    else if (s.score[i] <= 1) out.push({ who: i, name: '踊りに来た人', why: '団子より、盆踊り' });
  }
  return out;
}
function icon(c: C2D, r: number, t: number): void {
  // 3つ並んだ同じお面。まん中だけ、ずれて中身がのぞく
  const q = r / 60;
  c.save();
  c.fillStyle = PAL.nightL;
  c.beginPath();
  c.arc(0, 0, r, 0, 7);
  c.fill();
  c.clip();
  c.scale(q, q);
  for (const x of [-36, 36]) (c.save(), c.translate(x, -14), headCell(c, 2, 'mask', 1.25), c.restore());
  c.translate(0, 14);
  drawFace(c, 1, 0, 2, 32, 'scared');
  c.translate(22, -30 + Math.sin(t * 2.4) * 1.5);
  c.rotate(0.42);
  headCell(c, 2, 'loose', 1.95);
  c.restore();
}
registerStall<S>({
  id: 'bake', name: '化け合戦', how: '人形のふりで団子を食べ、あやしい頭を踏む', ctl: 'move', unit: '本', music: 'mini_groove',
  demo: { seed: 47, from: 290, len: 340 },
  init, step, result, bot, draw, onFx, awards, icon,
});
