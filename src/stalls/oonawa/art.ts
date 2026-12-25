// 大なわの絵と音。大蛇、河童、台、合図
import { bake, hash, mix, roundRect, whenLost } from '../../art/ink.ts';
import { bubble, panel, text } from '../../art/ui.ts';
import { registerSfx } from '../../audio/index.ts';
import { clamp, lerp, smooth } from '../../core/dmath.ts';
import { BH, BW } from '../../core/types.ts';
import type { View } from '../../core/types.ts';
import { drawHero } from '../../art/hero.ts';
import { PAL, actor, banner, drawPops, fade, fair, hero, hudScores, hudTime, mark, pop, seatCol, shade, snd } from '../kit.ts';
import { BOXY, END, FLOOR, HANDY, HAYA, HOP, LIFT, MID, POST, SCORE_AT, SET, SPAN, SPIN, TAME, TANGLE, TELL, knotSide, liftX, live, rem, sag } from './rope.ts';
import type { S } from './rope.ts';

type C2D = CanvasRenderingContext2D;
type P = [number, number];
const TAU = Math.PI * 2;
const HL = MID - SPAN;
const HR = MID + SPAN;
const SKIN = '#fff1d2';
const SKIN_D = '#e0bd88';
const MARK = PAL.michi;
const TAMEC = PAL.indigoL;
const HAYAC = '#ff5a3c';
const colOf = (kind: number): string => (kind === TAME ? TAMEC : HAYAC);

// ---- 地面 ----
let ground: HTMLCanvasElement | null = null;
whenLost(() => (ground = null));
function drawGround(v: View): void {
  const c = v.c;
  const top = FLOOR - 51;
  ground ??= bake(BW, BH - top, Math.min(2, Math.max(1, v.px)), (g) => {
    g.fillStyle = '#7a5a6a';
    g.fillRect(0, 0, BW, 200);
    g.fillStyle = '#6a4c60';
    g.fillRect(0, 0, BW, 12);
    g.fillStyle = '#8b6a72';
    g.fillRect(0, 12, BW, 3);
    for (let i = 0; i < 46; i++) {
      g.fillStyle = fade(i & 1 ? PAL.ink : PAL.paperD, 0.12);
      g.beginPath();
      g.ellipse(hash(i, 3) * BW, 22 + hash(i, 7) * 170, 5 + hash(i, 9) * 12, 2.4, 0, 0, TAU);
      g.fill();
    }
    // むしろ。跳ぶ所。真ん中ほど楽、という目印に、中央だけ色を変える
    const y = FLOOR - top;
    const quad = (x0: number, x1: number, a: number, b: number, col: string): void => {
      const p = (x: number, yy: number): number => MID + (x - MID) * (1 + (yy - y) * 0.0032);
      g.fillStyle = col;
      g.beginPath();
      g.moveTo(p(x0, a), a);
      g.lineTo(p(x1, a), a);
      g.lineTo(p(x1, b), b);
      g.lineTo(p(x0, b), b);
      g.closePath();
      g.fill();
    };
    quad(100, 440, y - 22, y + 38, fade(PAL.ink, 0.35));
    quad(100, 440, y - 24, y + 33, PAL.paperL);
    quad(103, 437, y - 22, y + 30, PAL.strawD);
    for (let i = 0; i < 24; i++) quad(103 + i * 13.9, 103 + i * 13.9 + 12, y - 22, y + 30, i & 1 ? PAL.straw : '#d9ad5a');
    quad(206, 334, y - 22, y + 30, fade(PAL.michi, 0.78));
    quad(212, 328, y - 18, y + 26, fade(PAL.goldL, 0.35));
    quad(103, 437, y - 1.5, y + 1.5, fade(PAL.paperL, 0.8));
  });
  c.drawImage(ground, 0, top, BW, BH - top);
}
// ---- 台 ----
function drawBox(c: C2D, x: number): void {
  const w = 72;
  const h = FLOOR - BOXY + 6;
  c.fillStyle = fade(PAL.ink, 0.35);
  c.beginPath();
  c.ellipse(x, FLOOR + 7, 46, 9, 0, 0, TAU);
  c.fill();
  roundRect(c, x - w / 2 - 3, BOXY - 3, w + 6, h + 6, 6);
  c.fillStyle = PAL.paperL;
  c.fill();
  c.fillStyle = PAL.wood;
  c.fillRect(x - w / 2, BOXY, w, h);
  c.fillStyle = PAL.woodD;
  c.fillRect(x + w / 2 - 12, BOXY, 12, h);
  for (let i = 1; i < 3; i++) c.fillRect(x - w / 2, BOXY + (h * i) / 3 - 1.5, w, 3);
  c.fillStyle = PAL.woodL;
  c.fillRect(x - w / 2, BOXY, w, 7);
  c.fillStyle = PAL.paper;
  c.beginPath();
  c.arc(x - 3, BOXY + h / 2 + 3, 19, 0, TAU);
  c.fill();
  // 蛇の目の紋
  c.strokeStyle = PAL.michiD;
  c.lineWidth = 6;
  c.beginPath();
  c.arc(x - 3, BOXY + h / 2 + 3, 11, 0, TAU);
  c.stroke();
}

// ---- 縄(大蛇) ----
/** 縄の点の列。ph=位置 k=たるみの出具合(0=ぴんと張った1本) */
function ropePts(ph: number, k = 1): P[] {
  const co = Math.cos(ph * TAU);
  const z = -Math.sin(ph * TAU);
  const out: P[] = [];
  for (let i = 0; i <= 26; i++) {
    // 端ほど点を細かくして、角ばらないように
    const u = -Math.cos((i / 26) * Math.PI);
    const x = MID + u * SPAN;
    const g = sag(x) * k;
    out.push([x, HANDY + ((FLOOR - 6 - HANDY) * co + z * (z > 0 ? 40 : 24)) * g]);
  }
  return out;
}
const depth = (ph: number): number => -Math.sin(ph * TAU);
function trace(c: C2D, p: readonly P[]): void {
  c.beginPath();
  c.moveTo(p[0][0], p[0][1]);
  for (let i = 1; i < p.length - 1; i++) c.quadraticCurveTo(p[i][0], p[i][1], (p[i][0] + p[i + 1][0]) / 2, (p[i][1] + p[i + 1][1]) / 2);
  c.lineTo(p[p.length - 1][0], p[p.length - 1][1]);
}
/** 蛇の胴を、点の列に沿って描く。w=太さ */
function body(c: C2D, p: readonly P[], w: number, o: { dim?: number; kind?: number; cap?: CanvasLineCap } = {}): void {
  const dim = o.dim ?? 0;
  const hue = o.kind ? colOf(o.kind) : '';
  const tint = (s: string): string => ((s = hue && s !== hue ? mix(s, hue, 0.42) : s), dim ? mix(s, PAL.purpleD, dim) : s);
  c.lineCap = o.cap ?? 'round';
  c.lineJoin = 'round';
  trace(c, p);
  c.strokeStyle = PAL.ink;
  c.lineWidth = w + 6;
  c.stroke();
  c.strokeStyle = tint(SKIN_D);
  c.lineWidth = w;
  c.stroke();
  c.save();
  c.translate(-w * 0.06, -w * 0.14);
  c.strokeStyle = tint(SKIN);
  c.lineWidth = w * 0.68;
  c.stroke();
  c.restore();
  // 背の模様。間をあけた太い帯
  c.save();
  c.lineCap = 'butt';
  c.setLineDash([w * 0.62, w * 1.05]);
  c.strokeStyle = tint(o.kind === HAYA ? PAL.redD : o.kind ? PAL.indigoD : MARK);
  c.lineWidth = w * 0.62;
  c.stroke();
  c.restore();
}
/** 足もとの影。地面のどこを通るかで、縄が手前か奥かが分かる */
function ropeShadow(c: C2D, ph: number, k = 1): void {
  const z = depth(ph);
  const low = (1 + Math.cos(ph * TAU)) / 2;
  const pts: P[] = [];
  for (let i = 0; i <= 20; i++) {
    const x = MID + (i / 10 - 1) * SPAN;
    const g = sag(x) * k;
    pts.push([MID + (x - MID) * (1 + z * 0.06), FLOOR + 3 + z * g * (z > 0 ? 84 : 34)]);
  }
  c.lineCap = 'round';
  c.lineJoin = 'round';
  trace(c, pts);
  c.strokeStyle = fade(PAL.ink, 0.16 + 0.42 * low * low);
  c.lineWidth = 20 - 8 * low + Math.max(0, z) * 6;
  c.stroke();
}
function eye(c: C2D, x: number, y: number, r: number, lid: number, side: number, glow: string | null): void {
  c.fillStyle = PAL.ink;
  c.beginPath();
  c.arc(x, y, r + 2.4, 0, TAU);
  c.fill();
  c.save();
  c.beginPath();
  c.arc(x, y, r, 0, TAU);
  c.clip();
  c.fillStyle = glow ?? PAL.goldL;
  c.fillRect(x - r, y - r, r * 2, r * 2);
  c.fillStyle = PAL.ink;
  c.beginPath();
  c.ellipse(x + side * 1.2, y + 1.5, 2.6, r * 0.75, 0, 0, TAU);
  c.fill();
  if (lid > 0) {
    // 半分とじたまぶた(迷惑そう)。外側が下がる
    c.fillStyle = SKIN_D;
    c.beginPath();
    c.moveTo(x - r - 2, y - r - 2);
    c.lineTo(x + r + 2, y - r - 2);
    c.lineTo(x + r + 2, y - r + lid * r * 2 + side * 2.6);
    c.lineTo(x - r - 2, y - r + lid * r * 2 - side * 2.6);
    c.closePath();
    c.fill();
    c.strokeStyle = PAL.ink;
    c.lineWidth = 2.4;
    c.stroke();
  }
  c.restore();
}
/** 蛇の頭。正面向き。(x,y)=頭の真ん中 */
function head(v: View, x: number, y: number, s: number, rot: number, o: { glow?: number; bow?: boolean; sweat?: boolean; look?: number } = {}): void {
  const c = v.c;
  c.save();
  c.translate(x, y);
  c.rotate(rot);
  c.scale(s, s);
  const shape = (): void => {
    c.beginPath();
    c.moveTo(0, -19);
    c.bezierCurveTo(15, -21, 26, -9, 25, 3);
    c.bezierCurveTo(24, 16, 12, 21, 0, 21);
    c.bezierCurveTo(-12, 21, -24, 16, -25, 3);
    c.bezierCurveTo(-26, -9, -15, -21, 0, -19);
    c.closePath();
  };
  shape();
  c.lineJoin = 'round';
  c.strokeStyle = PAL.ink;
  c.lineWidth = 6;
  c.stroke();
  c.fillStyle = SKIN_D;
  c.fill();
  c.save();
  c.clip();
  c.translate(-2, -4);
  shape();
  c.fillStyle = SKIN;
  c.fill();
  c.restore();
  // ひたいの紋
  c.fillStyle = o.glow ? colOf(o.glow) : MARK;
  c.beginPath();
  c.moveTo(0, -17);
  c.lineTo(5.5, -10);
  c.lineTo(0, -3);
  c.lineTo(-5.5, -10);
  c.closePath();
  c.fill();
  const k = o.look ?? 0;
  const lid = o.glow ? 0 : o.bow ? 0.62 : 0.42;
  const g = o.glow ? PAL.white : null;
  eye(c, -13 + k, -3, 8, lid, -1, g);
  eye(c, 13 + k, -3, 8, lid, 1, g);
  if (o.glow) {
    // 目が光る前ぶれ。4つの角のある光
    c.fillStyle = colOf(o.glow);
    const q = 22 + 5 * Math.sin(v.time * 26);
    for (const e of [-13, 13]) {
      c.beginPath();
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * TAU + v.time * 3;
        const r = i & 1 ? 6 : q;
        c.lineTo(e + Math.cos(a) * r, -3 + Math.sin(a) * r);
      }
      c.closePath();
      c.fill();
      c.fillStyle = PAL.white;
      c.beginPath();
      c.arc(e, -3, 5, 0, TAU);
      c.fill();
      c.fillStyle = colOf(o.glow);
    }
  }
  // への字の口と、鼻の穴
  c.strokeStyle = PAL.ink;
  c.lineWidth = 2.8;
  c.lineCap = 'round';
  c.beginPath();
  c.moveTo(-8, 14.5);
  c.quadraticCurveTo(0, o.glow ? 16 : 8.5, 8, 14.5);
  c.stroke();
  c.fillStyle = PAL.ink;
  c.beginPath();
  c.arc(-2.6, 6.4, 1.3, 0, TAU);
  c.arc(2.6, 6.4, 1.3, 0, TAU);
  c.fill();
  if (o.sweat) {
    c.fillStyle = PAL.waterL;
    c.strokeStyle = PAL.ink;
    c.lineWidth = 1.8;
    c.beginPath();
    c.moveTo(24, -24);
    c.quadraticCurveTo(32, -13, 25, -11);
    c.quadraticCurveTo(18, -12, 24, -24);
    c.fill();
    c.stroke();
  }
  c.restore();
}

// ---- 河童 ----
/** 足の裏が (x,y)。hand=手の先(絶対の位置)。無ければ万歳 */
function kappa(v: View, x: number, y: number, face: number, o: { lean?: number; hand?: P; mood?: 'normal' | 'sly' | 'wow'; seed?: number } = {}): void {
  const c = v.c;
  const lean = o.lean ?? 0;
  const mood = o.mood ?? 'normal';
  const G = '#6fbf4b';
  const GD = '#3f8a3e';
  const hx = o.hand ? (o.hand[0] - x) * face : 20;
  const hy = o.hand ? o.hand[1] - y : -96;
  c.save();
  c.translate(x, y);
  c.scale(face, 1);
  c.rotate(lean);
  const arm = (dx: number, dy: number, tx: number, ty: number): void => {
    c.beginPath();
    c.moveTo(dx, dy);
    c.quadraticCurveTo((dx + tx) / 2 + 3, Math.max(dy, ty) + 8, tx, ty);
  };
  for (let pass = 0; pass < 2; pass++) {
    const fill = (col: string): void => {
      if (pass) {
        c.fillStyle = col;
        c.fill();
      } else {
        c.strokeStyle = PAL.paperL;
        c.lineWidth = 6;
        c.stroke();
      }
    };
    const pipe = (col: string, w: number): void => {
      c.strokeStyle = pass ? col : PAL.paperL;
      c.lineWidth = pass ? w : w + 6;
      c.stroke();
    };
    c.lineCap = c.lineJoin = 'round';
    // 甲羅
    c.beginPath();
    c.ellipse(-9, -31, 20, 23, 0, 0, TAU);
    fill(PAL.woodD);
    if (pass) {
      c.beginPath();
      c.ellipse(-11, -32, 14, 17, 0, 0, TAU);
      fill(PAL.wood);
    }
    // 足
    for (const q of [-8, 9]) {
      c.beginPath();
      c.moveTo(q, -14);
      c.lineTo(q, -5);
      pipe(GD, 9);
      c.beginPath();
      c.ellipse(q + 3, -3.5, 9, 4, 0, 0, TAU);
      fill(PAL.gold);
    }
    // 胴
    c.beginPath();
    c.ellipse(2, -29, 16, 20, 0, 0, TAU);
    fill(G);
    if (pass) {
      c.beginPath();
      c.ellipse(5, -27, 10, 14, 0, 0, TAU);
      fill(PAL.paperD);
    }
    // 頭
    c.beginPath();
    c.ellipse(2, -61, 23, 20, 0, 0, TAU);
    fill(G);
    // 頭の皿と、まわりの髪
    c.beginPath();
    for (let i = 0; i <= 8; i++) c.lineTo(-22 + i * 6, i & 1 ? -64 : -71);
    c.quadraticCurveTo(16, -83, 2, -83);
    c.quadraticCurveTo(-14, -83, -22, -71);
    c.closePath();
    fill(PAL.nori);
    c.beginPath();
    c.ellipse(2, -80, 15, 5, 0, 0, TAU);
    fill(PAL.waterL);
    if (pass) {
      c.fillStyle = PAL.white;
      c.beginPath();
      c.ellipse(-2, -81, 6, 1.7, 0, 0, TAU);
      c.fill();
      // 目
      for (const e of [-3, 13]) {
        c.fillStyle = PAL.white;
        c.beginPath();
        c.ellipse(e, -59, 5, mood === 'wow' ? 6.5 : 5.4, 0, 0, TAU);
        c.fill();
        c.fillStyle = PAL.ink;
        c.beginPath();
        c.arc(e + 1.4, -58.5, mood === 'wow' ? 1.9 : 2.7, 0, TAU);
        c.fill();
        if (mood === 'sly') {
          c.fillStyle = GD;
          c.fillRect(e - 6, -66, 12, 6);
        }
      }
      c.fillStyle = fade(PAL.umeL, 0.6);
      c.beginPath();
      c.ellipse(-10, -52, 4, 2.6, 0, 0, TAU);
      c.fill();
    }
    // くちばし
    c.beginPath();
    c.ellipse(9, -49.5, 10.5, mood === 'wow' ? 6 : 4.4, 0.06, 0, TAU);
    fill(PAL.gold);
    if (pass) {
      c.strokeStyle = PAL.woodD;
      c.lineWidth = 1.8;
      c.beginPath();
      c.moveTo(-0.5, -49.5);
      c.quadraticCurveTo(9, mood === 'sly' ? -45 : -48, 18.5, -50);
      c.stroke();
    }
    // 腕
    arm(-6, -38, hx - 7, hy + 9);
    pipe(GD, 8);
    arm(12, -38, hx, hy);
    pipe(G, 9);
  }
  c.restore();
}

// ---- 回し手の印 ----
/** 仕掛けの札。本人には大きく「◀ため」「はや▶」、ほかの人には小さな灯り */
function gear(v: View, s: S, side: number): void {
  const i = s.side[side];
  const c = v.c;
  const x = POST[side];
  if (i === v.me) {
    const l = side ? BW - 128 : 8;
    const ready = s.cd[i] === 0;
    const y = 122;
    const near = s.mode === SPIN && s.cd[i] === 0;
    panel(c, l, y, 120, 84, { kind: 'dark', r: 12 });
    if (ready) {
      const w = near ? 0.5 + 0.5 * Math.sin(v.time * 7) : 0;
      for (const [n, str, col] of [[0, '◀ ため', TAMEC], [1, 'はや ▶', HAYAC]] as const) {
        roundRect(c, l + 6, y + 6 + n * 37, 108, 34, 8);
        c.fillStyle = mix(col, PAL.white, 0.12 * w);
        c.fill();
        text(c, str, l + 60, y + 23 + n * 37, { size: 23, font: 'head', align: 'center', base: 'middle', color: PAL.paperL, stroke: PAL.ink, strokeW: 3 });
      }
    } else {
      text(c, 'あと', l + 60, y + 24, { size: 20, font: 'head', align: 'center', base: 'middle', color: PAL.paperD });
      text(c, `${s.cd[i]}周`, l + 60, y + 56, { size: 30, font: 'head', align: 'center', base: 'middle', color: PAL.paperL });
    }
  } else {
    // 3つの玉。全部つくと、いつでも来る
    const on = 3 - s.cd[i];
    const y = 292;
    for (let n = 0; n < 3; n++) {
      c.beginPath();
      c.arc(x + (n - 1) * 17, y, 6.5, 0, TAU);
      c.fillStyle = PAL.ink;
      c.fill();
      c.beginPath();
      c.arc(x + (n - 1) * 17, y, 4.6, 0, TAU);
      c.fillStyle = n < on ? (on === 3 ? PAL.michiL : PAL.gold) : PAL.inkL;
      c.fill();
    }
  }
}

const SORRY = ['すみません…', 'またですか…', 'わざとじゃ ないんです', 'ほんと すみません', 'もう 帰りたい…', 'いたく ないですか'];
/** からまってから、持ち上がるまで 0〜1 */
const rise = (s: S, a: number): number => smooth(clamp((s.mk + a - 20) / 14, 0, 1));
/** ぐるぐる巻き。体の前に、蛇の胴を4段 */
function coil(v: View, x: number, foot: number, k: number, wob: number): void {
  const c = v.c;
  for (let n = 0; n < 3; n++) {
    const u = clamp(k * 3 - n, 0, 1);
    if (u <= 0) continue;
    const y = foot - 5 - n * 13;
    const w = 35 - n * 2;
    const dx = Math.sin(wob + n * 1.4) * 1.6;
    const pts: P[] = [];
    for (let i = 0; i <= 8; i++) {
      const a = Math.PI * (1 - (i / 8) * u);
      pts.push([x + dx + Math.cos(a) * w, y + Math.sin(a) * 7 - (n % 2 ? 1 : -1) * Math.cos(a) * 2]);
    }
    body(c, pts, 12.5);
  }
}

/** いまの縄の位置(絵のつなぎ込み) */
function phase(s: S, p: S, a: number): number {
  let d = s.ph - p.ph;
  if (d < -0.5) d += 1;
  if (d < 0 || d > 0.2) return s.ph;
  return (p.ph + d * a + 1) % 1;
}

export function draw(v: View, s: S, prev: S): void {
  const c = v.c;
  fair(v, 0.34);
  drawGround(v);
  const ph = phase(s, prev, v.a);
  const spinning = s.mode === SPIN;
  const tangled = (s.mode === TANGLE && s.mk >= 14 && s.mk < HOP) || (s.mode === END && s.got.length > 0);
  const lead = spinning ? rem(s) - v.a : 999;
  const tell = spinning && s.q[0] && lead <= TELL ? s.q[0] : 0;
  const teller = tell ? s.qb[0] : -1;
  // からまりから戻るとき・決着のあとは、いったん張ってから、たるむ
  let slack = 1;
  if (s.mode === TANGLE && s.mk >= HOP) slack = smooth((s.mk - HOP) / 20);
  if (s.mode === SET) slack = smooth(clamp((s.mk - 6) / 24, 0, 1));
  const pose = s.mode === TANGLE && s.mk >= HOP || s.mode === SET ? 0.1 : ph + (s.wait > 0 ? 0.012 * Math.sin(v.time * 5) : 0);
  const z = depth(pose);
  const wide = 13.5 * (1 + z * 0.3);
  const front = z > 0 && Math.cos(pose * TAU) > -2;
  if (!tangled) ropeShadow(c, pose, slack);
  v.parts.draw(c, 'back');

  // 台と回し手
  const hands: P[] = [];
  const a0 = pose * TAU;
  for (const d of [0, 1]) {
    const x = POST[d];
    const f = d ? -1 : 1;
    drawBox(c, x);
    const swing: P = [(d ? HR : HL) + Math.sin(a0) * -4 * f, HANDY + Math.cos(a0) * 7];
    hands.push(swing);
    const seat = s.side[d];
    const mine = tell && (teller === seat && seat >= 0 || teller === 4 + d && seat < 0);
    const lean = mine ? (tell === TAME ? -0.3 : 0.24) * smooth(clamp((TELL - lead) / 9, 0, 1)) : Math.sin(a0) * 0.05;
    if (s.mode === SET && seat >= 0) {
      // 次の1本へ。河童が、外から戻ってくる
      const far = 1 - smooth(clamp((s.mk + v.a - 10) / 26, 0, 1));
      kappa(v, x - f * far * 90, BOXY - far * (1 - far) * 200 + far * far * 40, f, { hand: far ? undefined : swing });
    } else if (seat < 0) {
      // 河童。交代で追い出されるときは、外へ跳んでいく
      const out = s.mode === TANGLE && s.mk >= HOP - 18 && s.got.some((_, n) => (s.side[0] < 0 ? n : 1) === d && n + (s.side[0] < 0 ? 0 : 1) <= 1) ? (s.mk - HOP + 18 + v.a) / 26 : 0;
      kappa(v, x - f * out * 90, BOXY - 4 * out * (1 - out) * 60 + out * out * 40, out ? -f : f, { lean: out ? 0 : lean, hand: (tangled && !d) || out ? undefined : swing, mood: mine ? 'sly' : tangled ? 'wow' : 'normal' });
    } else if (!(s.mode === TANGLE && s.got.includes(seat)) && s.mode !== SET) {
      const b = s.b[seat];
      if (mine) hero(v, seat, x, BOXY, { face: f, act: 'cheer', angle: lean * f, mood: 'smug', squash: tell === TAME ? -0.35 : 0.3, aura: colOf(tell) });
      else hero(v, seat, x, b.y - (s.call[seat] > 13 ? (26 - s.call[seat]) * 1.1 : s.call[seat] * 1.1), { face: f, act: s.call[seat] ? 'cheer' : 'hang', angle: lean * f, mood: s.call[seat] ? 'happy' : 'smug' });
    }
  }

  const rope = (): void => {
    if (tangled) return;
    if (spinning && s.wait === 0) {
      // 通ってきた跡。どちらへ回っているかが分かる
      for (let n = 3; n > 0; n--) {
        const q = pose - n * 0.022 * (s.kind === HAYA ? 1.5 : 1);
        trace(c, ropePts((q + 1) % 1));
        c.lineCap = 'round';
        c.strokeStyle = fade(s.kind ? colOf(s.kind) : PAL.paperL, 0.24 - n * 0.055);
        c.lineWidth = 13.5 * (1 + depth(q) * 0.3);
        c.stroke();
      }
    }
    const p = ropePts(pose, slack);
    p[0] = hands[0];
    p[p.length - 1] = hands[1];
    body(c, p, wide, { dim: Math.max(0, -z) * 0.42, kind: spinning ? s.kind : 0 });
  };
  if (!front) rope();
  if (tangled) knot(v, s, false);

  // 跳ぶ人
  for (const i of s.who) {
    if (s.side.includes(i) && !(s.mode === TANGLE && s.got.includes(i)) && s.mode !== SET) continue;
    const b = s.b[i];
    const x = lerp(prev.b[i].x, b.x, v.a);
    const y = lerp(prev.b[i].y, b.y, v.a);
    if (s.mode !== SET && !(tangled && s.got.includes(i))) shade(c, x, FLOOR + 3, 22 - (FLOOR - Math.min(y, FLOOR)) * 0.12, 0.34);
    const caught = s.st[i] === 1 || (s.mode === TANGLE && s.got.includes(i));
    if (caught) {
      const t = s.mk + v.a;
      if (s.mode === TANGLE && s.mk >= HOP) {
        const u = clamp((t - HOP) / 26, 0, 1);
        hero(v, i, x, y, { act: 'dead', mood: 'dizzy', angle: u * TAU * 2 * b.face, face: b.face < 0 ? -1 : 1 });
      } else if (!tangled) hero(v, i, x + Math.sin(v.time * 60) * 2.5, FLOOR, { act: 'panic', mood: 'scared', squash: 0.2 + 0.4 * clamp(t / 14, 0, 1), face: b.face < 0 ? -1 : 1 });
      else hero(v, i, lerp(b.x, liftX(s, i), rise(s, v.a)) + Math.sin(v.time * 5) * 3, FLOOR - LIFT * rise(s, v.a) - 25 * clamp((s.mk - 14) / 10, 0, 1), { act: 'idle', mood: 'dizzy', angle: Math.sin(v.time * 5) * 0.08, face: b.face < 0 ? -1 : 1 });
      continue;
    }
    const won = s.mode === END && s.mk > 20;
    actor(v, i, b, prev.b[i], won ? { act: b.on ? 'cheer' : 'jump', mood: 'happy' } : { squash: s.lag[i] > 0 ? -0.5 * (s.lag[i] / 7) : undefined });
  }
  if (tangled) knot(v, s, true);
  if (front) rope();

  // 蛇の頭は左の持ち手、しっぽは右の持ち手
  if (!tangled) {
    const [hx, hy] = hands[0];
    head(v, hx + 17, hy - 4, 1.16, Math.sin(a0) * 0.1, { glow: tell, look: Math.sin(a0) * 2 });
    const [tx, ty] = hands[1];
    const wag = Math.sin(v.time * 9) * 6;
    c.lineCap = 'round';
    for (const [w, col] of [[15, PAL.ink], [9, SKIN]] as const) {
      c.beginPath();
      c.moveTo(tx, ty);
      c.quadraticCurveTo(tx - 4, ty - 18, tx + 6 + wag * 0.4, ty - 30);
      c.strokeStyle = col;
      c.lineWidth = w;
      c.stroke();
    }
    c.fillStyle = MARK;
    c.beginPath();
    c.arc(tx + 6 + wag * 0.4, ty - 30, 4, 0, TAU);
    c.fill();
  }
  // 始めの2周だけ、跳ぶ時を教える
  if (spinning && s.round === 0 && s.rlap < 2 && lead < 23 && lead > 5) {
    const u = 1 - (lead - 5) / 18;
    text(c, 'とべ!', MID, FLOOR + 82, { size: 40 + 8 * Math.sin(u * Math.PI), font: 'head', align: 'center', base: 'middle', color: PAL.goldL, stroke: PAL.ink, strokeW: 6 });
  }
  v.parts.draw(c, 'front');
  for (const i of s.who) {
    const b = s.b[i];
    if (tangled && s.got.includes(i)) {
      mark(v, i, liftX(s, i), FLOOR - LIFT * rise(s, v.a) - 25, 80);
      continue;
    }
    mark(v, i, lerp(prev.b[i].x, b.x, v.a), lerp(prev.b[i].y, b.y, v.a), 78, s.round === 0 ? s.rk : 999);
  }
  if (s.mode === SPIN || (s.mode === TANGLE && s.mk >= HOP)) for (const d of [0, 1]) if (s.side[d] >= 0 && !(s.mode === TANGLE && s.got.includes(s.side[d]))) gear(v, s, d);
  drawPops(v);
  hudScores(v, s.who, s.pts, { mood: (i) => (s.st[i] === 1 ? 'dizzy' : s.side.includes(i) ? 'smug' : 'normal') });
  if (s.mode !== END && s.mode !== SET) hudTime(v, s.lim - s.rk);
  if (s.mode === SPIN && s.rk < 100) banner(v, s.last ? 'さいごの1本' : `${s.round + 1}本目`, s.rk, 84, { y: 128, color: s.last ? PAL.gold : PAL.michi });
  if (s.mode === END && s.mk >= SCORE_AT) banner(v, live(s) > 1 ? `${live(s)}人 のこった!` : live(s) ? 'のこった!' : s.got.length > 2 ? '全滅!' : '相打ち!', s.mk - SCORE_AT, 74, { y: 150, color: PAL.gold });
}

/** からまった蛇。胴が引っかかった人を巻いて高く持ち上げ、頭がおじぎする */
function knot(v: View, s: S, near: boolean): void {
  const c = v.c;
  const up = rise(s, v.a);
  const sway = Math.sin(v.time * 5) * 3;
  const at = [...s.got].sort((a, b) => s.b[a].x - s.b[b].x || a - b).map((i) => lerp(s.b[i].x, liftX(s, i), up) + sway);
  const t = s.mk - 14 + v.a;
  const k = clamp(t / 10, 0, 1);
  const foot = FLOOR - LIFT * up;
  const y = foot - 10;
  const lastX = at[at.length - 1];
  if (!near) {
    // しっぽ側: 右の持ち手から地面をはって、足もとへ立ち上がる。跳ぶ人の後ろを通す
    body(c, [[HR, HANDY], [HR - 10, HANDY + 80], [HR - 40, FLOOR + 4], [lerp(lastX + 60, HR - 60, 0.4), FLOOR + 12], [lastX + 34, FLOOR + 2], [lastX + 18, lerp(FLOOR, foot, 0.5)], [lastX + 28, y]], 13.5);
    return;
  }
  for (let n = 1; n < at.length; n++) body(c, [[at[n - 1] + 30, y], [(at[n - 1] + at[n]) / 2, y + 10], [at[n] - 30, y]], 13.5);
  for (const x of at) coil(v, x, foot, k, v.time * 5);
  // 頭。広いほうに出て、2回おじぎ
  const d = knotSide(s);
  const base = d < 0 ? at[0] : lastX;
  const u = clamp((t - 8) / 12, 0, 1);
  const bow = t > 24 && t < 62 ? Math.max(0, Math.sin(((t - 24) / 19) * Math.PI * 2 - Math.PI / 2) * 0.5 + 0.5) : 0;
  const hx = base + d * (34 + 48 * u);
  const hy = foot - 24 - 32 * smooth(u) + bow * 24;
  body(c, [[base + d * 32, foot - 28], [base + d * 52, foot - 8], [hx + d * 10, foot - 8], [hx + d * 2, hy + 14]], 14);
  head(v, hx, hy, 1.3, d * (bow * 0.5 - 0.08), { bow: true, sweat: true });
  if (t > 18) bubble(c, clamp(hx, 142, BW - 142), foot - 92, at.length > 1 ? 'まとめて すみません' : SORRY[(s.lap + s.round * 2) % SORRY.length], { size: 22, max: 280, k: clamp((t - 18) / 8, 0, 1) });
}

// ---- 音と言葉 ----
registerSfx('oonawa_shu', (k) => {
  k.noise({ kind: 'bp', f: [[0, 700], [0.1, 2600], [0.2, 1100]], q: 1.6, dur: 0.22, a: 0.06, vol: 1.3 });
}, { lv: -5, gap: 0.1 });
registerSfx('oonawa_pasi', (k) => {
  k.wood({ kind: 'clap', vol: 0.9 });
  k.noise({ kind: 'hp', f: 2400, dur: 0.05, vol: 0.7 });
  k.taiko({ kind: 'ta', rate: 0.9, vol: 0.5 });
}, { lv: -3, gap: 0.1 });
registerSfx('oonawa_tame', (k) => {
  k.pluck({ kind: 'futo', f: k.deg(-5), to: k.deg(-8), dur: 0.4, vol: 0.9 });
  k.tone({ type: 'triangle', f: [[0, k.deg(2)], [0.36, k.deg(-3)]], dur: 0.4, a: 0.03, vol: 0.7 });
}, { vary: 0 });
registerSfx('oonawa_haya', (k) => {
  for (let i = 0; i < 3; i++) k.taiko({ kind: 'shime', rate: 1 + i * 0.12, at: i * 0.055, vol: 0.7 + i * 0.12 });
  k.tone({ type: 'triangle', f: [[0, k.deg(0)], [0.2, k.deg(7)]], dur: 0.22, a: 0.02, vol: 0.7 });
}, { vary: 0 });
registerSfx('oonawa_guru', (k) => {
  k.wood({ kind: 'clap', vol: 0.8 });
  k.tone({ type: 'triangle', f: [[0, 760], [0.42, 260]], shape: (u) => 1 + 0.22 * Math.sin(u * 34), dur: 0.44, vol: 1 });
  k.taiko({ kind: 'oo_soft', rate: 1.25, vol: 0.9 });
  k.wood({ kind: 'moku', at: 0.4, vol: 0.35 });
}, { vary: 0, pri: 2 });

const VOICE = ['voice_hey0', 'voice_hey0', 'voice_hey1', 'voice_hey1'];
const RATE = [1.18, 1, 1, 0.86];
export function onFx(v: View, name: string, x: number, y: number, a: number, b: number): void {
  switch (name) {
    case 'oonawa_hop':
      snd(v, a === 2 || a === 3 ? 'jump1' : 'jump0', x, { who: a, vol: 0.8, rate: RATE[a] });
      break;
    case 'oonawa_land':
      snd(v, 'land', x, { who: a, vol: 0.7 });
      v.parts.emit('land', x, y, 0.4);
      break;
    case 'oonawa_shu':
      snd(v, 'oonawa_shu', x, { rate: clamp(74 / b, 0.8, 1.6) });
      break;
    case 'oonawa_pass':
      snd(v, 'oonawa_pasi', x, { rate: clamp(80 / b, 0.9, 1.5) });
      for (const q of [-104, 0, 104]) v.parts.emit('dust', MID + q, FLOOR + 3, 34);
      break;
    case 'oonawa_tell':
      snd(v, a === TAME ? 'oonawa_tame' : 'oonawa_haya', x);
      break;
    case 'oonawa_go':
      pop(v, a === TAME ? 'た〜め〜' : 'はやっ!', x, 168, { color: a === TAME ? PAL.waterL : PAL.goldL, edge: a === TAME ? PAL.indigoD : PAL.redD, size: 38, life: 0.8 });
      break;
    case 'oonawa_use':
      snd(v, 'drum_ka', x, { who: a });
      if (v.me === a) pop(v, 'しめしめ', x < MID ? 78 : BW - 78, y - 68, { size: 26, color: seatCol(a).light, edge: seatCol(a).deep });
      break;
    case 'oonawa_ready':
      snd(v, 'tick', x, { who: a });
      break;
    case 'oonawa_miss':
      pop(v, 'ちぇっ', x < MID ? 70 : BW - 70, y - 64, { size: 24 });
      break;
    case 'oonawa_call':
      snd(v, VOICE[a], x, { who: a, rate: RATE[a] });
      pop(v, 'はいっ!', x < MID ? 70 : BW - 70, y - 64, { size: 26, color: seatCol(a).light, edge: seatCol(a).deep });
      break;
    case 'oonawa_guru':
      snd(v, 'oonawa_guru', x, v.me === a ? { who: a } : {});
      v.parts.emit('star', x, y - 60, 5);
      if (v.me === a) v.shake(6);
      break;
    case 'oonawa_why':
      pop(v, a === TAME ? '早すぎ!' : a === HAYA ? 'おそい!' : 'あうっ', x, y, { size: 32, life: 1, color: PAL.goldL, edge: PAL.redD });
      break;
    case 'oonawa_trick':
      snd(v, 'gu', x, { who: a });
      pop(v, `だました! +${b}`, x < MID ? 104 : BW - 104, y - 112, { size: 28, life: 1.3, color: PAL.goldL, edge: seatCol(a).deep });
      break;
    case 'oonawa_swap':
      snd(v, 'spring', x, { who: a });
      if (v.me === a) pop(v, 'だましてやれ!', MID, 190, { size: 34, life: 1.4, color: seatCol(a).light, edge: seatCol(a).deep });
      break;
    case 'oonawa_pt':
      if (b > 0) pop(v, `+${b}`, x, y, { size: 34, life: 1.2, color: PAL.goldL, edge: seatCol(a).deep });
      break;
    case 'oonawa_win':
      snd(v, 'fanfare', x, { vol: 0.8 });
      v.parts.emit('confetti', MID, 260, 160);
      break;
    case 'oonawa_round':
      snd(v, 'whistle', x);
      break;
  }
}

/** 札: 迷惑そうな蛇の縄を、ミチが跳ぶ */
export function icon(c: C2D, r: number, t: number): void {
  c.save();
  c.scale(r / 100, r / 100);
  c.fillStyle = PAL.nightL;
  c.beginPath();
  c.arc(0, 0, 96, 0, TAU);
  c.fill();
  c.fillStyle = PAL.straw;
  c.beginPath();
  c.arc(0, 0, 96, 0.32, Math.PI - 0.32);
  c.closePath();
  c.fill();
  const pts: P[] = [];
  for (let i = 0; i <= 20; i++) {
    const u = -Math.cos((i / 20) * Math.PI);
    pts.push([u * 74, -22 + 78 * Math.sqrt(Math.max(0, 1 - Math.abs(u) ** 3))]);
  }
  const v = { c, time: t } as View;
  const up = Math.abs(Math.sin(t * 3.4));
  drawHero(c, { who: 1, x: 14, y: 34 - up * 26, face: 1, act: 'jump', t, vx: 0, vy: -3, scale: 2.5, mood: 'happy' });
  body(c, pts, 19);
  head(v, -62, -30, 1.35, -0.1, {});
  c.restore();
}
