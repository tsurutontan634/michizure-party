// まわし太鼓の絵と音のまとめ。決まりは rule.ts、巻物は scroll.ts、舞台は stage.ts
import { panel, text } from '../../art/ui.ts';
import { registerSfx } from '../../audio/index.ts';
import { clamp, smooth } from '../../core/dmath.ts';
import { BW } from '../../core/types.ts';
import type { View } from '../../core/types.ts';
import { PAL, drawPops, fade, fair, hudScores, seatCol, snd } from '../kit.ts';
import { BEAT, CALL, CELL, DEMO, ELEAD, LEAD, PON, READY, TAIL, YOO, demoWho, inEns, owner } from './rule.ts';
import type { S } from './rule.ts';
import { ROW, makimono, note } from './scroll.ts';
import { BIG, FEET, bachi, bigDrum, drummer, gagT, lastNote, rebuke, seatX, tomoe } from './stage.ts';

type C2D = CanvasRenderingContext2D;
const TAU = Math.PI * 2;

/** 下の端: ボタンと印の対応。左=カッ 右=ドン */
function legend(v: View, s: S): void {
  const c = v.c;
  const age = v.me >= 0 ? s.k + v.a - s.at[v.me] : 99;
  for (const kd of [1, 0]) {
    const x = kd ? 140 : 400;
    const on = s.at[Math.max(0, v.me)] > 0 && age < 8 && s.kind[Math.max(0, v.me)] === kd ? 1 - age / 8 : 0;
    c.fillStyle = fade(PAL.ink, 0.72);
    c.beginPath();
    c.roundRect(x - 60, 568, 120, 40, 10);
    c.fill();
    note(c, kd, x - 24, 585, 14, { z: 1 + on * 0.4 });
    c.fillStyle = PAL.paperL;
    text(c, '▼', x + 22, 585 + on * 4, { size: 20, align: 'center', base: 'middle', color: PAL.paperL });
  }
}
function big(v: View, s: string, k: number, len: number, y: number, size: number, color: string): void {
  if (k < 0 || k >= len) return;
  const c = v.c;
  const z = (k < 5 ? 0.5 + (k / 5) * 0.65 : k < 9 ? 1.15 - ((k - 5) / 4) * 0.15 : 1) * clamp((len - k) / 5, 0.05, 1); // 縁の重なりが透けるので、消えるときは縮める
  c.save();
  c.translate(270, y);
  c.scale(z, z);
  text(c, s, 0, 0, { size, font: 'head', align: 'center', base: 'middle', color: PAL.paperL, stroke: color, strokeW: size * 0.13, edge: PAL.paperL, edgeW: 3, max: 500 });
  c.restore();
}

// 見出しに使う珍しい字を、最初に描いたときに頼んでおく(後から字の形が変わって見えないように)
let asked = false;
export function draw(v: View, s: S): void {
  const c = v.c;
  if (!asked) {
    asked = true;
    void document.fonts?.load('20px "Dela Gothic One"', '答合奏番打全滅自囃子方代本手節来良度小').catch(() => {});
  }
  const o = owner(s);
  fair(v, 0.38);
  // 舞台の板
  c.fillStyle = PAL.woodD;
  c.fillRect(0, 470, BW, 130);
  c.fillStyle = PAL.wood;
  c.fillRect(0, 470, BW, 7);
  c.fillStyle = fade(PAL.woodX, 0.55);
  for (const y of [500, 534, 570]) c.fillRect(0, y, BW, 3);
  bigDrum(v, s);
  // お手本の音が回ってきたら、その人のスマホだけ下が光る
  const sp = s.ph === DEMO ? lastNote(s) : -1;
  const who = sp >= 0 ? demoWho(s, sp) : -1;
  if (who >= 0) {
    const k = clamp(1 - (s.t + v.a - sp * CELL) / 15, 0, 1);
    const x = seatX(s, who);
    c.fillStyle = fade(PAL.glow, 0.32 * k);
    c.beginPath();
    c.moveTo(x - 20, 300);
    c.lineTo(x + 20, 300);
    c.lineTo(x + 66, 556);
    c.lineTo(x - 66, 556);
    c.fill();
    if (who === v.me && k > 0) {
      const g = c.createLinearGradient(0, 430, 0, 600);
      g.addColorStop(0, fade(seatCol(who).light, 0));
      g.addColorStop(1, fade(seatCol(who).light, 0.95 * k));
      c.fillStyle = g;
      c.fillRect(0, 430, BW, 170);
    }
  } else if (s.ph <= CALL && gagT(s) < 0) {
    const x = seatX(s, o);
    c.fillStyle = fade(PAL.glow, 0.24);
    c.beginPath();
    c.moveTo(x - 20, 210);
    c.lineTo(x + 20, 210);
    c.lineTo(x + 66, 556);
    c.lineTo(x - 66, 556);
    c.fill();
  }
  v.parts.draw(c, 'back');
  for (const i of s.who) drummer(v, s, i);
  legend(v, s);
  makimono(v, s);
  rebuke(v, s);
  v.parts.draw(c, 'front');
  const t = s.t + v.a;
  if (s.ph === LEAD) {
    // 打つ人には、始まる1拍前に合図を出す
    if (v.me === o && t >= 60) big(v, 'さあ!', t - 60, 34, 262, 56, seatCol(o).deep);
    else big(v, v.me === o ? 'あなたの番!' : `${v.names[o] ?? ''}の番!`, s.rd ? t - 12 : t + 30, s.rd ? 48 : 90, 258, 46, seatCol(o).deep);
  }
  const cue = s.ph === READY ? t : s.ph === ELEAD ? t - BEAT : -1;
  if (cue >= 0) big(v, cue < BEAT ? 'せー' : 'の!', cue % BEAT, BEAT, s.ph === READY ? 262 : 312, 60, PAL.michiD);
  // もらった点は、本人の頭の上にも出す
  const g = gagT(s);
  if (g >= 0) for (const i of s.who) if (s.gain[i]) text(c, `+${s.gain[i]}`, seatX(s, i), FEET - 118 - smooth(clamp(g / 14, 0, 1)) * 14, { size: 34, font: 'head', align: 'center', base: 'middle', color: PAL.goldL, stroke: seatCol(i).deep, strokeW: 5 });
  if (s.ph === TAIL) {
    big(v, 'いよーっ', t - YOO, PON - YOO, 342, 54, PAL.michiD);
    big(v, 'ポン!', t - PON, 50, 342, 76, PAL.michiD);
  }
  drawPops(v);
  hudScores(v, s.who, s.score, { mood: (i) => (gagT(s) < 0 ? 'normal' : s.ok[i] ? 'happy' : 'dizzy') });
  panel(c, BW - 78, 8, 68, 42, { kind: 'dark', r: 12 });
  text(c, inEns(s) ? '合奏' : `${s.rd + 1}/${s.order.length}`, BW - 44, 30, { size: 23, font: 'head', align: 'center', base: 'middle', color: PAL.goldL });
}

// ───────── 音 ─────────
// ドンとカッ。太鼓の低い音はスマホの小さなスピーカーでは聞こえにくいので、皮の鳴る高さを足す
registerSfx('taiko_don', (k, o) => {
  const r = o.rate ?? 1;
  k.taiko({ kind: 'oo', rate: r, vol: 0.26 });
  k.taiko({ kind: 'shime_soft', rate: 0.62 * r, vol: 0.45 });
  k.tone({ type: 'triangle', f: [[0, 620 * r], [0.035, 360 * r], [0.2, 310 * r]], dur: 0.2, vol: 1 });
}, { lv: 2, pri: 3, vary: 0.01, gap: 0.02 });
registerSfx('taiko_ka', (k) => {
  k.taiko({ kind: 'ka', vol: 1 });
  k.wood({ kind: 'hyoshi', rate: 1.25, vol: 0.35 });
}, { lv: 2, pri: 3, vary: 0.01, gap: 0.02 });
// 拍の音。小さく、低い木の音。頭の拍だけ少し高い
registerSfx('taiko_beat', (k, o) => k.wood({ kind: 'moku', rate: 0.72 * (o.rate ?? 1), vol: 0.8 }), { lv: -13, vary: 0, pri: 0 });
// せーの: カッと間違えないように、鉦の音
registerSfx('taiko_seno', (k, o) => {
  k.bell({ kind: 'kane', rate: o.rate ?? 1, vol: 0.9 });
  k.taiko({ kind: 'shime_soft', vol: 0.4 });
}, { lv: -5, vary: 0 });
registerSfx('taiko_gone', (k) => k.noise({ kind: 'bp', f: [[0, 900], [0.16, 300]], q: 1.2, dur: 0.2, a: 0.02, vol: 0.9 }), { lv: -2 });
registerSfx('taiko_page', (k) => {
  k.noise({ kind: 'hp', f: 2600, dur: 0.05, a: 0.01, vol: 0.6 });
  k.wood({ kind: 'knock', rate: 1.7, vol: 0.5 });
}, { lv: -6, gap: 0.04 });
registerSfx('taiko_rip', (k) => {
  // ビリッ → ズボッ
  k.noise({ kind: 'bp', f: [[0, 1400], [0.13, 4200]], q: 0.9, dur: 0.16, vol: 1, am: [60, 0.8] });
  k.taiko({ kind: 'oo', rate: 0.7, at: 0.12, vol: 0.9 });
  k.tone({ f: [[0, 320], [0.12, 110]], dur: 0.16, at: 0.13, vol: 0.8 });
}, { pri: 2 });
registerSfx('taiko_tanuki', (k) => {
  // 「コラーッ」
  k.taiko({ kind: 'pon', rate: 0.8, vol: 0.8 });
  k.voice({ say: [{ v: 'o', ms: 90 }, { v: 'a', ms: 420 }], pitch: [[0, 190], [0.3, 260], [1, 150]], size: 1.15, growl: 0.5, at: 0.05, vol: 1 });
}, { pri: 2, vary: 0 });

export function onFx(v: View, name: string, x: number, y: number, a: number, b: number): void {
  const own = a === v.me;
  switch (name) {
    case 'taiko_beat': return snd(v, name, 270, { rate: a ? 1.35 : 1 });
    case 'taiko_turn':
      if (own) snd(v, 'bell', 270, { who: a, vol: 0.8 });
      return;
    case 'taiko_hit': {
      const s = b ? 'taiko_ka' : 'taiko_don';
      // 出題は親のスマホから。返しと手なぐさみは、自分の音だけが自分のスマホで鳴る
      if (y === 1) snd(v, s, 270, { who: a });
      else if (own) snd(v, s, 270, { who: a, vol: y ? 1 : 0.28 });
      return;
    }
    case 'taiko_demo': return snd(v, y ? 'taiko_ka' : 'taiko_don', 270, { who: a });
    case 'taiko_aut': return snd(v, 'taiko_seno', 270);
    case 'taiko_gone':
      snd(v, name, 270);
      for (const q of [120, 220, 320, 420]) v.parts.emit('smoke', q, ROW, 0.5);
      return;
    case 'taiko_seno': return snd(v, name, 270, { rate: a ? 1.12 : 1 });
    case 'taiko_song': return snd(v, 'whistle', 270, { vol: 0.6 });
    case 'taiko_sweep': return snd(v, 'taiko_page', 60 + a * 50);
    case 'taiko_ok':
      if (own) snd(v, 'medal', 270, { who: a, vol: 0.8 });
      return;
    case 'taiko_bonk':
      if (own) (snd(v, 'bonk', 270, { who: a }), v.shake(5));
      return;
    case 'taiko_rip':
      snd(v, name, 270, { who: a });
      if (own) v.shake(7);
      return;
    case 'taiko_tanuki':
      snd(v, name, 270);
      for (const q of [-62, 62]) v.parts.emit('dust', BIG.x + q, BIG.y + 20, 1);
      return v.shake(6);
    case 'taiko_bar': return snd(v, v.me >= 0 && b & (1 << v.me) ? 'medal' : 'taiko_page', 270, { who: v.me, vol: 0.7, rate: 1 + a * 0.06 });
    case 'taiko_yoo': return snd(v, 'voice_yay0', 270);
    case 'taiko_pon':
      snd(v, 'taiko_don', 270);
      snd(v, 'taiko_ka', 270);
      v.parts.emit('confetti', 270, 330);
      return;
  }
}

/** 一覧の札: 三つ巴の大太鼓に、ばち2本 */
export function icon(c: C2D, r: number, t: number): void {
  const b = Math.max(0, Math.sin(t * 5)) * 0.03;
  c.save();
  c.scale(1 + b, 1 + b);
  const disc = (q: number, col: string, dx = 0, dy = 0): void => {
    c.beginPath();
    c.arc(dx, dy, q, 0, TAU);
    c.fillStyle = col;
    c.fill();
  };
  disc(r * 0.8, PAL.paperL, 0, r * 0.08);
  disc(r * 0.75, PAL.redD, 0, r * 0.08);
  disc(r * 0.68, PAL.red, 0, r * 0.08);
  c.fillStyle = PAL.gold;
  for (let k = 0; k < 14; k++) {
    c.beginPath();
    c.arc(Math.cos((k / 14) * TAU) * r * 0.68, r * 0.08 + Math.sin((k / 14) * TAU) * r * 0.68, r * 0.04, 0, TAU);
    c.fill();
  }
  disc(r * 0.6, PAL.paperD, 0, r * 0.08);
  disc(r * 0.56, PAL.paper, -r * 0.02, r * 0.05);
  c.save();
  c.translate(0, r * 0.08);
  tomoe(c, r * 0.4, PAL.ink);
  c.restore();
  c.save();
  c.scale(r / 60, r / 60);
  bachi(c, -45, -42, 0.72, 62);
  bachi(c, 45, -42, Math.PI - 0.72, 62);
  c.restore();
  c.restore();
}
