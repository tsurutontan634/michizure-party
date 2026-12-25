// 屋台の絵と音の共通の道具。どの屋台でも、表示の位置と見た目をそろえる。
// 盤面(step・bot)からは使わない。draw と onFx の中だけで使う。
import { drawBackdrop } from '../art/bg.ts';
import { SEAT_COL, drawFace, drawHero } from '../art/hero.ts';
import type { HeroMood, HeroPose } from '../art/hero.ts';
import { PAL, fade } from '../art/ink.ts';
import { getTheme } from '../art/theme.ts';
import { panel, text, textWidth } from '../art/ui.ts';
import { audio } from '../audio/index.ts';
import { clamp, lerp, smooth } from '../core/dmath.ts';
import { BH, BW } from '../core/types.ts';
import type { Seat, View } from '../core/types.ts';
import type { Body } from './phys.ts';

type C2D = CanvasRenderingContext2D;
/** 上の表示(点と残り時間)が使う高さ。遊ぶ所は、この下から */
export const HUD = 56;
/** 主役の大きさ。体の当たり(幅38 高さ50)に合う */
export const SCALE = 1.5;

/** 縁日の夜の背景。dim は 0〜1 で暗くする */
export function fair(v: View, dim = 0, theme = 'ennichi'): void {
  drawBackdrop(v.c, getTheme(theme), v.time, { w: BW, h: BH, air: !v.demo });
  if (dim) {
    v.c.fillStyle = fade(PAL.ink, dim);
    v.c.fillRect(0, 0, BW, BH);
  }
}

/** 主役を描く。足の裏の中央が (x,y)。衣装は自動 */
export function hero(v: View, who: number, x: number, y: number, o: Partial<HeroPose> = {}): void {
  drawHero(v.c, { who: who as Seat, x, y, face: x < BW / 2 ? 1 : -1, act: 'idle', t: v.time, vx: 0, vy: 0, scale: SCALE, mood: 'normal', outfit: v.looks[who], ...o });
}
/** phys.ts の体をそのまま描く。走る・跳ぶ・落ちるの姿は自動で決まる。o で上書きできる */
export function actor(v: View, who: number, b: Body, p: Body, o: Partial<HeroPose> = {}): void {
  const x = lerp(p.x, b.x, v.a);
  const y = lerp(p.y, b.y, v.a);
  const act = b.stun > 0 ? 'dead' : !b.on ? (b.vy < 0 ? 'jump' : 'fall') : Math.abs(b.vx) > 0.6 ? 'run' : 'idle';
  hero(v, who, x, y, { face: b.face < 0 ? -1 : 1, act, vx: b.vx, vy: b.on ? 0 : b.vy, scale: (SCALE * b.h) / 50, ...o });
}
/** 自分の主役の頭の上に出す目印。(x,y) は足の裏、h は頭までの高さ。始めの数秒は「あなた」と添える(k に始まってからのフレームを渡す) */
export function mark(v: View, who: number, x: number, y: number, h = 78, k = 999): void {
  if (v.me !== who) return;
  const c = v.c;
  const top = y - h - 6 + Math.sin(v.time * 6) * 3;
  const col = SEAT_COL[who as Seat];
  c.fillStyle = col.base;
  c.strokeStyle = PAL.paperL;
  c.lineWidth = 3;
  c.lineJoin = 'round';
  c.beginPath();
  c.moveTo(x - 9, top - 11);
  c.lineTo(x + 9, top - 11);
  c.lineTo(x, top + 1);
  c.closePath();
  c.stroke();
  c.fill();
  if (k < 200) text(c, 'あなた', x, top - 24, { size: 21, font: 'head', align: 'center', base: 'middle', color: PAL.paperL, stroke: col.deep, strokeW: 4.5, alpha: clamp((200 - k) / 24, 0, 1) });
}

/** 左上: 4人の点を顔つきで並べる。who は出ている席。lead=true なら1位に王冠の代わりの金の枠 */
export function hudScores(v: View, who: readonly number[], score: readonly number[], o: { fmt?(n: number): string; mood?(i: number): HeroMood; out?(i: number): boolean } = {}): void {
  const c = v.c;
  const w = 104;
  who.forEach((i, n) => {
    const x = 10 + n * (w + 6);
    const off = o.out?.(i) ?? false;
    c.save();
    if (off) c.globalAlpha *= 0.5;
    panel(c, x, 8, w, 42, { kind: 'dark', r: 12 });
    if (i === v.me) {
      c.strokeStyle = SEAT_COL[i as Seat].base;
      c.lineWidth = 3.5;
      c.beginPath();
      c.roundRect(x + 1, 9, w - 2, 40, 11);
      c.stroke();
    }
    drawFace(c, i as Seat, x + 24, 32, 14, off ? 'dizzy' : (o.mood?.(i) ?? 'normal'));
    text(c, o.fmt ? o.fmt(score[i]) : String(score[i]), x + w - 11, 30, { size: 24, font: 'head', align: 'right', base: 'middle', color: PAL.paperL, max: 52 });
    c.restore();
  });
}
/** 右上: 残り時間(フレーム)。最後の10秒(hotAt)は赤く弾む */
export function hudTime(v: View, frames: number, hotAt = 10): void {
  const c = v.c;
  const f = Math.max(0, frames);
  const s = Math.ceil(f / 60);
  const hot = s <= hotAt && f > 0;
  const z = hot ? 1 + 0.22 * Math.max(0, (f % 60) / 60 - 0.6) * 2.5 : 1;
  panel(c, BW - 78, 8, 68, 42, { kind: 'dark', r: 12 });
  c.save();
  c.translate(BW - 44, 30);
  c.scale(z, z);
  text(c, String(s), 0, 0, { size: 27, font: 'head', align: 'center', base: 'middle', color: hot ? PAL.michiL : PAL.paperL });
  c.restore();
}

/** 大きな言葉を帯で出す(「交代!」など)。k は出してからのフレーム、len は出しておく長さ。遊ぶ所を長くふさがない */
export function banner(v: View, s: string, k: number, len: number, o: { sub?: string; color?: string; y?: number } = {}): void {
  if (k < 0 || k >= len) return;
  const c = v.c;
  const t = k + v.a;
  const a = smooth(clamp(t / 9, 0, 1)) * smooth(clamp((len - t) / 9, 0, 1));
  const h = o.sub ? 108 : 78;
  c.save();
  c.globalAlpha *= a;
  c.translate(0, o.y ?? 230);
  c.scale(1, 0.4 + a * 0.6);
  c.fillStyle = fade(PAL.ink, 0.84);
  c.fillRect(0, -h / 2, BW, h);
  c.fillStyle = o.color ?? PAL.michi;
  c.fillRect(0, -h / 2, BW, 5);
  c.fillRect(0, h / 2 - 5, BW, 5);
  text(c, s, BW / 2, o.sub ? -17 : 2, { size: 44, font: 'head', align: 'center', base: 'middle', color: PAL.paperL, max: 500 });
  if (o.sub) text(c, o.sub, BW / 2, 29, { size: 23, align: 'center', base: 'middle', color: PAL.goldL, max: 500 });
  c.restore();
}

// ---- 一瞬だけ出る言葉(「良」「痛っ!」など) ----
interface Pop { s: string; x: number; y: number; t: number; life: number; size: number; color: string; edge: string; tilt: number }
let pops: Pop[] = [];
/** その場に言葉をぽんと出す。onFx から呼ぶ */
export function pop(v: View, s: string, x: number, y: number, o: { color?: string; edge?: string; size?: number; life?: number; tilt?: number } = {}): void {
  if (pops.length > 24) pops.shift();
  pops.push({ s, x, y, t: v.time, life: o.life ?? 0.75, size: o.size ?? 28, color: o.color ?? PAL.paperL, edge: o.edge ?? PAL.ink, tilt: o.tilt ?? 0 });
}
/** pop で出した言葉を描く。draw の最後で呼ぶ */
export function drawPops(v: View): void {
  if (!pops.length) return;
  pops = pops.filter((p) => v.time >= p.t && v.time - p.t < p.life);
  const c = v.c;
  for (const p of pops) {
    const k = (v.time - p.t) / p.life;
    const z = k < 0.16 ? 0.5 + (k / 0.16) * 0.75 : 1 + 0.25 * Math.max(0, 1 - (k - 0.16) / 0.14);
    c.save();
    const half = Math.min(BW / 2 - 8, textWidth(c, p.s, { size: p.size, font: 'head' }) / 2 + p.size * 0.25);
    c.translate(clamp(p.x, half + 6, BW - half - 6), Math.max(74, p.y - smooth(k) * 20));
    c.rotate(p.tilt);
    c.scale(z, z);
    text(c, p.s, 0, 0, { size: p.size, font: 'head', align: 'center', base: 'middle', color: p.color, stroke: p.edge, strokeW: Math.max(3, p.size * 0.18), alpha: clamp((1 - k) * 3.5, 0, 1) });
    c.restore();
  }
}
export const clearPops = (): void => void (pops = []);

/**
 * 効果音。x(盤面の横位置)で左右に振る。同じ部屋で4台が鳴るので、だれの端末で鳴らすかを決める。
 * - who を渡さない … 全員に共通の音。親の端末(v.loud)だけで鳴る
 * - who を渡す … その人の動きの音。本人の端末ではっきり鳴る。機械の席の音は、親の端末で小さく鳴る
 * - own: true も渡す … 本人の端末でだけ鳴る(秘密の合図)
 */
export function snd(v: View, name: string, x = BW / 2, o: { who?: number; vol?: number; rate?: number; own?: boolean } = {}): void {
  if (v.demo) return;
  const mine = o.who !== undefined && o.who === v.me;
  const far = o.who !== undefined && !mine;
  if (!mine && (!v.loud || o.own)) return;
  if (far && v.bots[o.who!] === false) return;
  audio.sfx(name, { vol: (o.vol ?? 1) * (far ? 0.45 : 1), pan: clamp((x - BW / 2) / 420, -0.7, 0.7), ...(o.rate ? { rate: o.rate } : {}) });
}
/** 丸い影。床に立つ物の足元に敷く */
export function shade(c: C2D, x: number, y: number, r: number, a = 0.28): void {
  c.fillStyle = fade(PAL.ink, a);
  c.beginPath();
  c.ellipse(x, y, r, r * 0.26, 0, 0, Math.PI * 2);
  c.fill();
}
/** 席の色 */
export const seatCol = (i: number): (typeof SEAT_COL)[number] => SEAT_COL[i as Seat];
export { PAL, fade };
