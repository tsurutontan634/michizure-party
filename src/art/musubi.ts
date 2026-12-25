// 縁結びの神様「ムスビさま」(巨大なおむすび)と、具の見える小さなおむすび。
// 形は 100 四方の設計図の上で描き、最後に size に合わせて拡大する。
import { PAL, deco, fade, hash, inlay, limb, line, oval, paint, pen, shape, solid, stamp } from './ink.ts';

type C2 = CanvasRenderingContext2D;
const TAU = Math.PI * 2;
const sin = Math.sin;
const cos = Math.cos;
const abs = Math.abs;
const clamp = (v: number, lo: number, hi: number): number => (v < lo ? lo : v > hi ? hi : v);
const smooth = (t: number): number => ((t = clamp(t, 0, 1)), t * t * (3 - 2 * t));
const lerp = (a: number, b: number, k: number): number => a + (b - a) * k;

export type MusubiMood = 'normal' | 'angry' | 'laugh' | 'shock' | 'sad' | 'smug' | 'sleep';
export interface MusubiPose {
  /** 底の中央(主役と同じく「足もと」)。体の中心は y - size/2 */
  x: number;
  y: number;
  /** 体の高さ。横幅もほぼ同じ。40〜400 を想定 */
  size: number;
  /** 秒。通しの時刻でよい */
  t: number;
  mood: MusubiMood;
  /** 話している口の開き 0〜1。1 を渡しっぱなしでも口は動く */
  talk?: number;
  /** 目線 -1〜1 */
  look?: [number, number];
  /** 体の傾き(ラジアン) */
  tilt?: number;
  /** 腕の上げ具合。0=その気分のいつもの構え 1=両手を振り上げる */
  arms?: number;
  /** かじられた度合い 0〜1。ふちから順に6口。顔は最後まで残る */
  bitten?: number;
  /** 金の冠 */
  crown?: boolean;
  /** 笏のかわりのしゃもじを持つ(既定は持つ) */
  paddle?: boolean;
  /** 海苔の帯と水引を外した、はだかの姿 */
  bare?: boolean;
}

// ---- 形 ----
const BODY = 'M2,-50 C17,-50 25,-41 32,-28 C41,-11 49,5 53,20 C57.5,40 47,50 31,50 L-31,50 C-47,50 -57.5,40 -53,20 C-49,5 -40,-11 -30,-28 C-23,-41 -14,-50 2,-50Z';
/** BODY と同じ曲線。米粒を並べるために数で持つ */
const SEG: number[][] = [
  [2, -50, 17, -50, 25, -41, 32, -28],
  [32, -28, 41, -11, 49, 5, 53, 20],
  [53, 20, 57.5, 40, 47, 50, 31, 50],
  [31, 50, 10, 50, -10, 50, -31, 50],
  [-31, 50, -47, 50, -57.5, 40, -53, 20],
  [-53, 20, -49, 5, -40, -11, -30, -28],
  [-30, -28, -23, -41, -14, -50, 2, -50],
];
const bez = (a: number, b: number, d: number, e: number, t: number): number => {
  const s = 1 - t;
  return s * s * s * a + 3 * s * s * t * b + 3 * s * t * t * d + t * t * t * e;
};
/** その高さでの体の半分の幅(体の高さを100、中心を0とした数え方) */
export function halfW(y: number): number {
  if (y <= -50 || y >= 50) return 0;
  for (let k = 0; k < 3; k++) {
    const g = SEG[k];
    if (y > g[7]) continue;
    let lo = 0;
    let hi = 1;
    for (let i = 0; i < 14; i++) {
      const m = (lo + hi) / 2;
      if (bez(g[1], g[3], g[5], g[7], m) < y) lo = m;
      else hi = m;
    }
    return bez(g[0], g[2], g[4], g[6], lo);
  }
  return 0;
}

interface Rice {
  skin: Path2D; // 体。ふちの米粒でこぼこしている
  skinInv: Path2D;
  top: Path2D; // 表面の米粒
  low: Path2D; // その影
}
/** 米粒の細かさは3段階。小さく描くときに細かい粒を入れると、ざらついて汚く見える */
const rices: (Rice | null)[] = [null, null, null];
function rice(lod: number): Rice {
  let r = rices[lod];
  if (r) return r;
  const a = [6.6, 4.5, 3.4][lod]; // 粒の長さの半分
  const b = a * 0.52;
  const grain = (p: Path2D, x: number, y: number, rot: number, k = 1): void => {
    p.moveTo(x + cos(rot) * a * k, y + sin(rot) * a * k);
    p.ellipse(x, y, a * k, b * k, rot, 0, TAU);
  };
  const skin = new Path2D(BODY);
  let n = 0;
  for (const g of SEG) {
    const len = Math.hypot(g[6] - g[0], g[7] - g[1]);
    const m = Math.max(1, Math.round(len / (a * 1.72)));
    for (let i = 0; i < m; i++) {
      n++;
      const t = (i + 0.2 + hash(n, 3) * 0.6) / m;
      const x = bez(g[0], g[2], g[4], g[6], t);
      const y = bez(g[1], g[3], g[5], g[7], t);
      const x2 = bez(g[0], g[2], g[4], g[6], Math.min(1, t + 0.05));
      const y2 = bez(g[1], g[3], g[5], g[7], Math.min(1, t + 0.05));
      const rot = Math.atan2(y2 - y, x2 - x) + (hash(n, 5) - 0.5) * 0.9;
      // 底は平らに置けるように、あまり出っぱらせない
      if (y > 48 && lod < 2) continue;
      grain(skin, x, y, rot, 0.9 + hash(n, 9) * 0.25);
    }
  }
  const skinInv = new Path2D();
  skinInv.rect(-200, -200, 400, 400);
  skinInv.addPath(new Path2D(BODY));
  const top = new Path2D();
  const low = new Path2D();
  const at: [number, number][] = [];
  const gap = a * [2.5, 2.35, 2.2][lod];
  for (let i = 0; i < 900; i++) {
    const y = -46 + hash(i, 21) * 92;
    const w = halfW(y) - a * 0.8;
    if (w < 3) continue;
    const x = (hash(i, 22) * 2 - 1) * w;
    // 顔のまわりは空けて、表情を読みやすくする
    if ((x * x) / (33 * 33) + ((y + 2) * (y + 2)) / (21 * 21) < 1) continue;
    let ok = true;
    for (const q of at)
      if ((q[0] - x) ** 2 + (q[1] - y) ** 2 < gap * gap) {
        ok = false;
        break;
      }
    if (!ok) continue;
    at.push([x, y]);
    const rot = hash(i, 23) * Math.PI;
    grain(low, x + a * 0.16, y + a * 0.24, rot);
    grain(top, x, y, rot);
  }
  r = { skin, skinInv, top, low };
  rices[lod] = r;
  return r;
}

// ---- かじり跡 ----
/** 6口ぶんの中心と大きさ。端から順に食べられ、最後は顔のまわりの芯だけが残る */
const BITES: [number, number, number][] = [
  [40, -40, 25],
  [-62, 0, 25],
  [62, 8, 24],
  [-20, -61, 27],
  [56, 55, 29],
  [-57, 56, 29],
];
/** i 口目の大きさ。順番が来ると一気に広がり、そのあとも少しずつ進む */
function biteR(b: number, i: number): number {
  const k = b * BITES.length - i;
  if (k <= 0) return 0;
  return BITES[i][2] * (0.5 + 0.5 * smooth(k * 1.6)) + clamp(k - 1, 0, 5) * 0.9;
}
const cuts = new Map<number, Path2D>();
/**
 * かじられずに残っている範囲。体の中心から放射状に、最初に歯形へぶつかる所までの距離を結んで作る。
 * (残りの形は中心から見て必ず見通せるので、かじり跡どうしが重なっても破綻しない)
 */
function rest(bit: number, shrink: number): Path2D {
  const key = Math.round(bit * 180) * 100 + Math.round(shrink * 8);
  let p = cuts.get(key);
  if (p) return p;
  const teeth: number[] = []; // 歯形の丸 [x, y, r]
  for (let i = 0; i < BITES.length; i++) {
    const r = biteR(bit, i) - shrink;
    if (r < 2) continue;
    const [bx, by] = BITES[i];
    teeth.push(bx, by, r * 0.93);
    const n = Math.max(5, Math.round((r * TAU) / 13));
    for (let j = 0; j < n; j++) {
      const a = i * 1.3 + (j / n) * TAU;
      teeth.push(bx + cos(a) * r * 0.82, by + sin(a) * r * 0.82, (r * 3.3) / n);
    }
  }
  p = new Path2D();
  const N = 260;
  for (let i = 0; i <= N; i++) {
    const a = (i / N) * TAU;
    const dx = cos(a);
    const dy = sin(a);
    let d = 170;
    for (let j = 0; j < teeth.length; j += 3) {
      const m = teeth[j] * dx + teeth[j + 1] * dy;
      if (m <= 0) continue;
      const q = teeth[j + 2] ** 2 - (teeth[j] ** 2 + teeth[j + 1] ** 2 - m * m);
      if (q <= 0) continue;
      const e = m - Math.sqrt(q);
      if (e < d) d = Math.max(4, e);
    }
    if (i === 0) p.moveTo(dx * d, dy * d);
    else p.lineTo(dx * d, dy * d);
  }
  p.closePath();
  if (cuts.size > 60) cuts.clear();
  cuts.set(key, p);
  return p;
}

// ---- 本体 ----
const NORI = 'M-70,20.5 Q0,31.5 70,20.5 L70,42 Q0,52.5 -70,42Z';

interface Face {
  open: number;
  slant: number;
  low: number;
  pr: number;
  browA: number;
  browY: number;
  browD: number;
}
const F: Face = { open: 0.7, slant: 0, low: 0, pr: 1, browA: 0.2, browY: 0, browD: 0 };

export function drawMusubi(ctx: C2, p: MusubiPose): void {
  musubiPass(ctx, p, 'both');
}
/** 台紙の縁だけ・中身だけを描ける版。主役の頭に乗せるとき、縁を全身とつなげるために使う */
export function musubiPass(ctx: C2, p: MusubiPose, pass: 'edge' | 'fill' | 'both'): void {
  const c = ctx;
  const old = { ...pen }; // 主役の頭に乗せて描くこともあるので、筆の設定は戻す
  pen.c = c;
  const t = p.t;
  const mood = p.mood;
  const S = p.size / 100;
  const m = c.getTransform();
  const px = Math.sqrt(m.a * m.a + m.b * m.b) * p.size; // 実際の画素での大きさ
  const lod = px < 110 ? 0 : px < 420 ? 1 : 2;
  const small = px < 130;
  const bit = clamp(p.bitten ?? 0, 0, 1);
  const tilt = p.tilt ?? 0;
  const talk = clamp(p.talk ?? 0, 0, 1) * (0.62 + 0.38 * sin(t * 17));

  // 息づかい。気分ごとに体の弾み方を変える
  let sx = 1;
  let sy = 1 + 0.012 * sin(t * 1.9);
  let ox = 0;
  let oy = 0;
  let rot = tilt;
  if (mood === 'laugh') {
    const h = abs(sin(t * 8.6));
    sy = 0.965 + 0.07 * h;
    oy = -3.2 * h;
    rot += 0.045 * sin(t * 4.3);
  } else if (mood === 'angry') {
    ox = sin(t * 52) * 0.75;
    sy = 1.02 + 0.012 * sin(t * 26);
  } else if (mood === 'shock') {
    const h = Math.exp(-(t % 3) * 5);
    sy = 1.045 + 0.05 * h;
    ox = sin(t * 44) * 0.5;
  } else if (mood === 'sleep') {
    sy = 0.985 + 0.028 * sin(t * 1.5);
    rot += 0.035 + 0.04 * sin(t * 0.75); // 舟をこぐ
  } else if (mood === 'sad') sy = 0.965 + 0.01 * sin(t * 2.4);
  else if (mood === 'smug') rot += 0.03 * sin(t * 1.6);
  sx = 1 / Math.sqrt(sy);

  c.save();
  c.lineCap = 'round';
  c.lineJoin = 'round';
  c.translate(p.x, p.y - 50 * S);
  if (rot) c.rotate(rot);
  c.scale(S, S);
  c.translate(ox, 50 + oy);
  c.scale(sx, sy);
  c.translate(0, -50);
  const gx = pass === 'both' ? -0.55 : old.lx;
  const gy = pass === 'both' ? -0.83 : old.ly;
  pen.lx = gx * cos(rot) + gy * sin(rot);
  pen.ly = gy * cos(rot) - gx * sin(rot);

  setFace(mood);
  const q: Pass = { px: px / 100, lod, small, bit, talk, edge: 0, bare: !!p.bare };
  if (pass === 'edge') {
    pen.edge = old.edge / S; // 主役の縁と同じ太さ・同じ色
    body(c, p, q);
  } else {
    if (pass === 'both') {
      pen.edge = q.edge = clamp(2.4 / S + 2.2, 3, 9); // 台紙の縁。小さく描いても消えない太さ
      pen.edgeCol = PAL.paperL;
      body(c, p, q);
    }
    pen.edge = 0;
    body(c, p, q);
  }
  c.restore();
  Object.assign(pen, old);
}

function setFace(mood: MusubiMood): void {
  F.open = 0.68;
  F.slant = 0.12;
  F.low = 0;
  F.pr = 1;
  F.browA = 0.2;
  F.browY = 0;
  F.browD = 0;
  if (mood === 'angry') {
    F.open = 0.78;
    F.slant = 0.9;
    F.pr = 0.72;
    F.browA = 0.52;
    F.browY = 5;
  } else if (mood === 'laugh') {
    F.browA = 0.02;
    F.browY = -3.5;
  } else if (mood === 'shock') {
    F.open = 1;
    F.slant = 0;
    F.pr = 0.42;
    F.browA = -0.18;
    F.browY = -8;
  } else if (mood === 'sad') {
    F.open = 0.72;
    F.slant = -0.8;
    F.browA = -0.46;
    F.browY = -1;
  } else if (mood === 'smug') {
    F.open = 0.5;
    F.slant = 0;
    F.low = 0.16;
    F.browA = 0.1;
    F.browY = -0.5;
    F.browD = 6;
  } else if (mood === 'sleep') {
    F.browA = -0.08;
    F.browY = 2;
  }
}

interface Pass {
  px: number; // 1単位が画面の何画素か
  lod: number;
  small: boolean;
  bit: number;
  talk: number;
  edge: number; // 体の絵に焼き込む縁の太さ
  bare: boolean;
}
function body(c: C2, p: MusubiPose, q: Pass): void {
  arms(c, p, false); // 二の腕は体の後ろ
  if (pen.edge === 0) torso(c, p.mood, q);
  else if (q.edge === 0) {
    c.lineWidth = pen.edge;
    c.strokeStyle = pen.edgeCol;
    c.stroke(rice(q.lod).skin);
  }
  if (p.crown) crown(c, p.t);
  if (pen.edge === 0) face(c, p, q.small, q.talk);
  arms(c, p, true);
  if (pen.edge === 0) signs(c, p);
}

const LIGHT = Math.atan2(-0.83, -0.55);
/** ご飯・海苔・水引・かじり跡。粒が多くて重いので、見た目が変わったときだけ焼く */
function torso(c: C2, mood: MusubiMood, q: Pass): void {
  const { lx, ly } = pen;
  const tint = mood === 'angry' ? 1 : mood === 'shock' ? 2 : mood === 'laugh' || mood === 'smug' ? 3 : 0;
  // 光の向き。まっすぐ立つ向きを 0 として15度刻みに丸める(体の小さな揺れでは焼き直さない)
  const dir = (Math.round(((Math.atan2(ly, lx) - LIGHT) / TAU) * 24) + 24) % 24;
  const bit = Math.round(q.bit * 90) / 90;
  stamp(c, `ムスビ${tint},${bit},${dir},${q.lod},${q.small},${Math.round(q.edge * 2)}${q.bare ? 'は' : ''}`, -64, -60, 128, 120, q.px, (k) => {
    const r = rice(q.lod);
    pen.lx = cos(LIGHT + (dir / 24) * TAU);
    pen.ly = sin(LIGHT + (dir / 24) * TAU);
    if (q.edge > 0) {
      pen.edge = q.edge;
      pen.edgeCol = PAL.paperL;
      k.save();
      if (bit > 0) k.clip(rest(bit, CUT + q.edge * 0.5));
      k.fillStyle = pen.edgeCol;
      k.strokeStyle = pen.edgeCol;
      k.lineWidth = q.edge;
      k.stroke(r.skin);
      k.fill(r.skin); // かじり跡のふちにも台紙を見せる
      k.restore();
      if (bit > 0) peek(k, bit);
      pen.edge = 0;
    }
    if (bit > 0) {
      inside(k, r, bit);
      peek(k, bit);
      k.clip(rest(bit, 0));
    }
    skin(k, tint, r, q.lod, q.small, q.bare);
  });
}

const CUT = 7; // かじり跡の断面の幅
/** かじり跡の断面。少し暗いご飯 */
function inside(c: C2, r: Rice, bit: number): void {
  c.save();
  c.clip(rest(bit, CUT));
  c.clip(r.skin);
  c.fillStyle = '#e2c4b4';
  c.fill(r.skin);
  c.translate(3, 2);
  c.fillStyle = '#c9a497';
  c.fill(r.low);
  c.fillStyle = '#f4e2d3';
  c.fill(r.top);
  c.restore();
}
/** のぞいた梅干し。かじり跡の縁から半分だけ顔を出す */
function peek(c: C2, bit: number): void {
  for (const [i, k] of [[0, 0.62], [2, 0.46], [5, 0.5]]) {
    const R = biteR(bit, i);
    if (R < 12) continue;
    const b = BITES[i];
    const d = Math.sqrt(b[0] * b[0] + b[1] * b[1]);
    const q = (d - R + 1) / d;
    c.save();
    c.translate(b[0] * q, b[1] * q);
    c.rotate(i * 0.7);
    c.scale(k, k);
    solid(UME, PAL.ume, PAL.umeD, PAL.umeL, 6, 3);
    if (pen.edge === 0) line('M2,-16 C-2,-10 2,-5 -2,1 M10,-13 C14,-8 11,-2 15,3 M-7,-14 C-12,-9 -9,-3 -13,3', PAL.umeD, 2.6);
    c.restore();
  }
}
const UME = 'M-19,2 C-21,-12 -11,-20 0,-19 C12,-21 21,-11 19.6,1 C20,13 11,20 0,19 C-11,20.4 -19,13 -19,2Z';

/** 表面。ご飯・米粒・ほお・海苔の帯・水引 */
function skin(c: C2, tint: number, r: Rice, lod: number, small: boolean, bare = false): void {
  c.lineWidth = 1.6;
  c.strokeStyle = '#d9c6bd';
  c.stroke(r.skin); // 明るい背景でも白い体の形が分かるように、ごく細い影の縁
  c.fillStyle = PAL.rice;
  c.fill(r.skin);
  c.fillStyle = lod === 0 ? '#eee0d3' : '#e3d2c6';
  c.fill(r.low);
  c.fillStyle = PAL.white;
  c.fill(r.top);
  c.save();
  c.clip(r.skin);
  if (tint === 1) {
    // 頭に血がのぼる
    c.fillStyle = fade(PAL.umeL, 0.4);
    c.beginPath();
    c.moveTo(-70, -60);
    c.lineTo(70, -60);
    c.lineTo(70, -20);
    c.quadraticCurveTo(0, -10, -70, -20);
    c.fill();
  } else if (tint === 2) {
    c.fillStyle = fade(PAL.indigoL, 0.3);
    c.beginPath();
    c.moveTo(-70, -60);
    c.lineTo(70, -60);
    c.lineTo(70, -34);
    for (let i = 0; i < 9; i++) {
      const x = 44 - i * 11;
      c.lineTo(x + 3.4, -34);
      c.lineTo(x + 3.4, -26 + (i % 3) * 5);
      c.lineTo(x - 2, -26 + (i % 3) * 5);
      c.lineTo(x - 2, -34);
    }
    c.lineTo(-70, -34);
    c.fill();
  }
  // ほお紅
  c.fillStyle = fade('#ff9f9a', tint === 3 ? 0.85 : 0.6);
  oval(-32, 6.5, 7, 4.4);
  c.fill();
  oval(33, 6.5, 7, 4.4);
  c.fill();
  if (!bare) belt(c, small);
  // 影の面と光の面
  c.save();
  c.translate(pen.lx * 13, pen.ly * 9);
  c.fillStyle = 'rgba(112,62,120,0.2)';
  c.fill(r.skinInv, 'evenodd');
  c.restore();
  c.restore();
  if (!bare) mizuhiki(c, small);
}
/** 海苔の帯 */
function belt(c: C2, small: boolean): void {
  const n = shape(NORI).p;
  c.fillStyle = '#c9b2ac';
  c.save();
  c.translate(-pen.lx * 2.4, -pen.ly * 2.4);
  c.fill(n);
  c.restore();
  c.fillStyle = PAL.nori;
  c.fill(n);
  if (!small) {
    // 海苔のすじ目
    c.save();
    c.clip(n);
    c.fillStyle = PAL.noriL;
    c.beginPath();
    for (let i = 0; i < 46; i++) {
      const x = -56 + hash(i, 41) * 112;
      const y = 21 + hash(i, 42) * 30;
      const w = 1.6 + hash(i, 43) * 4.6;
      c.moveTo(x, y);
      c.lineTo(x + w, y + 0.7);
      c.lineTo(x + w * 0.8, y + 1.7);
      c.lineTo(x - 0.6, y + 1.1);
    }
    c.globalAlpha = 0.6;
    c.fill();
    c.globalAlpha = 1;
    c.restore();
  }
  c.lineWidth = 1.5;
  c.strokeStyle = PAL.noriL;
  c.beginPath();
  c.moveTo(-70, 21.4);
  c.quadraticCurveTo(0, 32.4, 70, 21.4);
  c.stroke();
}

/** 帯の結び目。縁結びの水引 */
function mizuhiki(c: C2, small: boolean): void {
  c.save();
  c.translate(0, 37.2);
  const tails = 'M0,1 Q-5,8 -14,9.6 M0,1 Q5,8 14,9.6';
  const loops = 'M0,0 C-7,-12 -25,-11 -23,-0.5 C-21,8.4 -7,7 0,0 C7,-12 25,-11 23,-0.5 C21,8.4 7,7 0,0';
  c.save();
  c.translate(0.9, 1.4);
  line(tails, PAL.noriX, 5);
  line(loops, PAL.noriX, 5);
  c.restore();
  line(tails, PAL.paperL, 4.6);
  line(loops, PAL.red, 5);
  if (!small) {
    line(tails, PAL.red, 1.2);
    line(loops, PAL.paperL, 1.5);
  }
  solid('M-4.6,-4.4 L4.6,-4.4 Q6,0 4.6,4.8 L-4.6,4.8 Q-6,0 -4.6,-4.4Z', PAL.gold, PAL.goldD, PAL.goldL, 1.8, 1);
  c.restore();
}

// ---- 顔 ----
function eye(c: C2, x: number, y: number, inner: 1 | -1, k: number, lx: number, ly: number, blink: number): void {
  c.save();
  c.translate(x, y);
  c.scale(k, k);
  const rx = 9.6;
  const ry = 11;
  const open = F.open * blink;
  c.fillStyle = PAL.nori;
  oval(0, 0, rx + 2, ry + 2);
  c.fill();
  c.fillStyle = PAL.white;
  oval(0, 0, rx, ry);
  c.fill();
  c.fillStyle = PAL.ink;
  const pr = 5.4 * F.pr;
  const pr2 = 6.4 * F.pr;
  const px = lx * (rx - pr) * 0.86;
  const py = ly * (ry - pr2) * 0.84;
  oval(px, py, pr, pr2);
  c.fill();
  c.fillStyle = PAL.white;
  oval(px + pen.lx * pr * 0.6, py + pen.ly * pr2 * 0.46, pr * 0.36, pr2 * 0.32);
  c.fill();
  if (open < 0.98) {
    const q = clamp(1 - 2 * open, -1, 1);
    const s = F.slant * 0.42 * inner;
    const a0 = Math.PI - Math.asin(clamp(q - s, -0.999, 0.999));
    const a1 = TAU + Math.asin(clamp(q + s, -0.999, 0.999));
    c.beginPath();
    c.ellipse(0, 0, rx + 2.1, ry + 2.1, 0, a0, a1);
    c.closePath();
    c.fillStyle = '#efe0d2';
    c.fill();
    c.lineWidth = 3;
    c.strokeStyle = PAL.nori;
    c.beginPath();
    c.moveTo(cos(a0) * (rx + 1.2), sin(a0) * (ry + 1.2));
    c.lineTo(cos(a1) * (rx + 1.2), sin(a1) * (ry + 1.2));
    c.stroke();
  }
  if (F.low > 0) {
    const a0 = Math.asin(1 - 2 * F.low);
    c.beginPath();
    c.ellipse(0, 0, rx + 0.3, ry + 0.3, 0, a0, Math.PI - a0);
    c.closePath();
    c.fillStyle = '#efe0d2';
    c.fill();
    c.lineWidth = 1.8;
    c.strokeStyle = PAL.nori;
    c.beginPath();
    c.moveTo(cos(a0) * rx, sin(a0) * ry);
    c.lineTo(-cos(a0) * rx, sin(a0) * ry);
    c.stroke();
  }
  c.restore();
}

function face(c: C2, p: MusubiPose, small: boolean, talk: number): void {
  const t = p.t;
  const mood = p.mood;
  const k = small ? 1.16 : 1; // 小さく描くときは目と眉を大きめに
  const lx = p.look ? clamp(p.look[0], -1, 1) : 0.12 * sin(t * 0.7);
  const ly = p.look ? clamp(p.look[1], -1, 1) : 0.15;
  c.save();
  c.translate(lx * 1.6, ly * 1.2 - 5);
  // 目
  if (mood === 'laugh' || mood === 'sleep') {
    c.lineWidth = 3.6 * k;
    c.strokeStyle = PAL.nori;
    c.beginPath();
    for (const s of [-1, 1]) {
      const x = s * 17.5;
      if (mood === 'laugh') {
        c.moveTo(x - 9 * k, 3);
        c.quadraticCurveTo(x, -12 * k, x + 9 * k, 3);
      } else {
        c.moveTo(x - 9 * k, 0);
        c.quadraticCurveTo(x, 8 * k, x + 9 * k, 0);
      }
    }
    c.stroke();
  } else {
    const q = t % 4.1;
    const blink = mood === 'shock' ? 1 : 1 - Math.max(0, 1 - abs(q / 0.16 - 0.5) * 2);
    eye(c, -17.5, 0, 1, k, lx, ly, blink);
    eye(c, 17.5, 0, -1, k, lx, ly, blink);
  }
  // 眉。海苔を切って貼ったような太い板
  for (const s of [-1, 1]) {
    c.save();
    c.translate(s * 18, -18.5 * k + F.browY - (s > 0 ? F.browD : 0) + (mood === 'laugh' ? sin(t * 17) * 0.6 : 0));
    c.scale(-s * k, k);
    c.rotate(F.browA + (s > 0 ? F.browD * 0.03 : 0));
    c.fillStyle = '#d5c0b8';
    c.save();
    c.translate(pen.lx * s * 1.4, -pen.ly * 1.4);
    c.fill(shape(BROW).p);
    c.restore();
    c.fillStyle = PAL.nori;
    c.fill(shape(BROW).p);
    if (!small) {
      c.lineWidth = 1.1;
      c.strokeStyle = PAL.noriL;
      c.stroke(shape('M-9,-2.6 L6,-3 M-4,0.6 L8,0 M-8,2.2 L0,2.4').p);
    }
    c.restore();
  }
  c.translate(lx * 0.8, 0);
  mouth(c, mood, talk, k, t);
  c.restore();
}
const BROW = 'M-12.6,-3.4 L-7,-5 L10.6,-4.4 L13.4,-1 L12.4,3.6 L-2,4.6 L-12,3.6 L-13.6,0.4Z';

function mouth(c: C2, mood: MusubiMood, talk: number, k: number, t: number): void {
  const y = 17;
  c.lineWidth = 3.2 * k;
  c.strokeStyle = PAL.nori;
  let open = talk;
  let w = 9 + 3 * talk;
  if (mood === 'laugh') {
    open = 0.78 + 0.22 * abs(sin(t * 8.6)) + talk * 0.15;
    w = 15;
  } else if (mood === 'shock') {
    open = 1;
    w = 8.5;
  } else if (mood === 'angry') {
    open = Math.max(0.42, talk);
    w = 15;
  } else if (mood === 'sleep') {
    open = 0.2 + 0.1 * sin(t * 1.5);
    w = 5;
  }
  if (open > 0.1) {
    const h = (mood === 'shock' ? 17 : mood === 'angry' ? 13 : 15) * open;
    const top = mood === 'angry' ? 2.4 : mood === 'laugh' ? -1.6 : 0;
    const lips = (): void => {
      c.beginPath();
      if (mood === 'shock' || mood === 'sleep') c.ellipse(0, y - 1 + h * 0.42, w, h * 0.72, 0, 0, TAU);
      else {
        c.moveTo(-w, y - 3 + top);
        c.quadraticCurveTo(0, y - 3 - top, w, y - 3 + top);
        c.bezierCurveTo(w * 1.12, y - 3 + h * 0.7, w * 0.6, y - 2 + h, 0, y - 2 + h);
        c.bezierCurveTo(-w * 0.6, y - 2 + h, -w * 1.12, y - 3 + h * 0.7, -w, y - 3 + top);
      }
      c.closePath();
    };
    lips();
    c.save();
    c.fillStyle = '#5a1230';
    c.fill();
    c.clip();
    c.fillStyle = PAL.umeL;
    oval(0, y + h * 0.98, w * 0.72, h * 0.42);
    c.fill();
    c.fillStyle = PAL.white;
    if (mood === 'laugh' || (talk > 0 && open > 0.45 && mood !== 'angry' && mood !== 'shock')) {
      c.beginPath();
      c.moveTo(-w - 2, y - 9);
      c.lineTo(w + 2, y - 9);
      c.lineTo(w + 2, y - 0.4);
      c.quadraticCurveTo(0, y + 0.8 - top, -w - 2, y - 0.4);
      c.fill();
    } else if (mood === 'angry') {
      // 歯をむく。開くと上下に分かれる
      const g = Math.max(0, open - 0.42) * 9;
      c.beginPath();
      c.rect(-w - 2, y - 9, w * 2 + 4, 9 + h * 0.36 - g);
      c.rect(-w - 2, y + h * 0.42 + g, w * 2 + 4, 20);
      c.fill();
      c.lineWidth = 1;
      c.strokeStyle = '#bda6b0';
      c.beginPath();
      for (let i = -2; i <= 2; i++) {
        c.moveTo(i * 5.6, y - 8);
        c.lineTo(i * 5.6, y + h);
      }
      c.stroke();
    }
    c.restore();
    lips();
    c.lineWidth = 2.6 * k;
    c.strokeStyle = PAL.nori;
    c.stroke();
    return;
  }
  c.beginPath();
  if (mood === 'smug') {
    c.moveTo(-8, y);
    c.quadraticCurveTo(3, y + 5, 11, y - 4.4);
    c.moveTo(8.6, y - 5.6);
    c.lineTo(12.6, y - 3.2);
  } else if (mood === 'sad') {
    c.moveTo(-10, y + 2);
    c.quadraticCurveTo(-6.6, y - 4, -3.4, y);
    c.quadraticCurveTo(0, y + 4, 3.4, y);
    c.quadraticCurveTo(6.6, y - 4, 10, y + 2);
  } else {
    // への字
    c.moveTo(-9.4, y + 2.4);
    c.quadraticCurveTo(0, y - 6.4, 9.4, y + 2.4);
  }
  c.stroke();
}

// ---- 腕 ----
/** 気分ごとの構え。[手x, 手y, 肘x, 肘y] を左・右の順に。右手はしゃもじを持つ */
const REST: Record<MusubiMood, { l: number[]; r: number[]; paddle: number | null }> = {
  normal: { l: [-41, 27, -65, 25], r: [55, 16, 64, 33], paddle: 0.16 },
  angry: { l: [-66, -16, -63, 14], r: [66, -18, 63, 13], paddle: 0.42 },
  laugh: { l: [-26, 25, -64, 27], r: [65, -4, 64, 24], paddle: 0.34 },
  shock: { l: [-36, 15, -62, 32], r: [37, 15, 62, 32], paddle: null },
  sad: { l: [-55, 37, -60, 24], r: [56, 38, 60, 25], paddle: 2.7 },
  smug: { l: [-41, 27, -65, 25], r: [63, 2, 64, 27], paddle: 0.3 },
  sleep: { l: [-38, 30, -64, 28], r: [38, 12, 63, 32], paddle: null }, // 片手をほおに当てる。仏像の居眠り
};
const HAND_D = '#dccbc6';
function arms(c: C2, p: MusubiPose, front: boolean): void {
  const t = p.t;
  const rest = REST[p.mood];
  const up = smooth(clamp(p.arms ?? 0, 0, 1));
  const wag = p.mood === 'laugh' ? sin(t * 17) * 1.4 : p.mood === 'angry' ? sin(t * 26) * 1.6 : sin(t * 1.9) * 0.8;
  for (let i = 0; i < 2; i++) {
    const s = i ? 1 : -1;
    const q = i ? rest.r : rest.l;
    const hx = lerp(q[0], s * 69, up);
    const hy = lerp(q[1], -47, up) + wag;
    const ex = lerp(q[2], s * 70, up);
    const ey = lerp(q[3], -12, up) + wag * 0.4;
    if (!front) {
      limb(s * 28, 12, s * 50, 11, ex, ey, 11.5, PAL.paperL, HAND_D);
      continue;
    }
    const mx = (ex + hx) / 2 + (hy - ey) * 0.12 * s;
    const my = (ey + hy) / 2 + 2;
    if (i === 1 && p.paddle !== false && (rest.paddle !== null || up > 0.5)) {
      const sway = p.mood === 'smug' || p.mood === 'laugh' ? sin(t * 5) * 0.16 : sin(t * 2.3) * 0.05;
      shamoji(c, hx + 1, hy, lerp(rest.paddle ?? 0, 0.12, up) + sway);
    }
    if (pen.edge === 0) {
      // 腕が体に落とす影
      c.save();
      c.clip(shape(BODY).p);
      c.beginPath();
      c.moveTo(ex - pen.lx * 3, ey - pen.ly * 3);
      c.quadraticCurveTo(mx - pen.lx * 3, my - pen.ly * 3, hx - pen.lx * 3, hy - pen.ly * 3);
      c.lineWidth = 13;
      c.strokeStyle = 'rgba(112,62,120,0.2)';
      c.stroke();
      c.restore();
    }
    limb(ex, ey, mx, my, hx, hy, 11.5, PAL.paperL, HAND_D);
    const ha = Math.atan2(hy - my, hx - mx);
    c.save();
    c.translate(hx, hy);
    c.rotate(ha);
    // 手。親指だけ分かれたミトン
    oval(1.4, -s * 6.4, 4, 3.6);
    paint(HAND_D);
    oval(2, 0, 8.4, 7.6);
    paint(HAND_D);
    if (pen.edge === 0) {
      c.rotate(-ha);
      c.translate(pen.lx * 1.4, pen.ly * 1.4);
      c.rotate(ha);
      c.fillStyle = PAL.paperL;
      oval(1.4, -s * 6.2, 3, 2.7);
      c.fill();
      oval(2, 0, 6.8, 6.1);
      c.fill();
    }
    c.restore();
  }
}
/** しゃもじ。笏のつもりで持っている */
function shamoji(c: C2, x: number, y: number, a: number): void {
  c.save();
  c.translate(x, y);
  c.rotate(a);
  solid('M-3.4,12 L-3.2,-12 C-4,-17 -13,-19 -14,-31 C-14.6,-42 -8,-49 0,-49 C8,-49 14.6,-42 14,-31 C13,-19 4,-17 3.2,-12 L3.4,12 Q0,15 -3.4,12Z', PAL.woodL, PAL.wood, '#f8d6a4', 3.2, 1.6);
  // ついたままのご飯
  if (pen.edge === 0) {
    c.fillStyle = fade(PAL.woodD, 0.35);
    c.beginPath();
    for (const [gx, gy, gr] of GRAINS) {
      c.moveTo(gx + 4.4, gy + 1);
      c.ellipse(gx + 0.6, gy + 1, 3.9, 2.2, gr, 0, TAU);
    }
    c.fill();
    c.fillStyle = PAL.white;
    c.beginPath();
    for (const [gx, gy, gr] of GRAINS) {
      c.moveTo(gx + 3.6, gy);
      c.ellipse(gx, gy, 3.6, 2, gr, 0, TAU);
    }
    c.fill();
  }
  c.restore();
}
const GRAINS: [number, number, number][] = [[-4, -38, 0.5], [2.6, -39.6, -0.6], [-0.6, -34.4, 0], [5.6, -34.6, 0.9], [-6, -32, 1.2], [2, -30, -0.3]];

// ---- 冠 ----
function crown(c: C2, t: number): void {
  c.save();
  c.translate(1, -45);
  c.rotate(-0.05);
  solid('M-23,3 L-26,-20 L-13.4,-9.6 L0,-27 L13.4,-9.6 L26,-20 L23,3 Q0,9.6 -23,3Z', PAL.gold, PAL.goldD, PAL.goldL, 4, 2);
  solid('M-23.4,-1.6 Q0,5.6 23.4,-1.6 L23,4.6 Q0,11.4 -23,4.6Z', '#ffd460', PAL.goldD, '#fff1b8', 1.8, 1);
  for (const [x, y, r] of [[-26, -21, 3.2], [0, -28.4, 4], [26, -21, 3.2]]) {
    oval(x, y, r, r);
    paint(PAL.goldD);
    if (pen.edge === 0) {
      c.fillStyle = PAL.goldL;
      oval(x + pen.lx * 0.8, y + pen.ly * 0.8, r * 0.68, r * 0.68);
      c.fill();
    }
  }
  // 宝石の代わりに梅干し
  c.save();
  c.translate(0, -6.4);
  c.scale(0.33, 0.33);
  inlay(UME, PAL.ume, PAL.umeD, PAL.umeL, 6, 4);
  deco('M-10,-9 C-7,-14 -2,-15 1,-13 C-4,-12 -7,-9 -8,-5Z', fade(PAL.white, 0.85));
  c.restore();
  if (pen.edge === 0) {
    const q = (t * 0.55) % 1;
    const k = Math.max(0, sin(q * Math.PI * 3)) * 5 * (q < 0.34 ? 1 : 0);
    if (k > 0.2) {
      c.fillStyle = PAL.white;
      c.beginPath();
      c.moveTo(-14, -12 - k);
      c.quadraticCurveTo(-14, -12, -14 + k, -12);
      c.quadraticCurveTo(-14, -12, -14, -12 + k);
      c.quadraticCurveTo(-14, -12, -14 - k, -12);
      c.quadraticCurveTo(-14, -12, -14, -12 - k);
      c.fill();
    }
  }
  c.restore();
}

// ---- 気持ちのしるし ----
function signs(c: C2, p: MusubiPose): void {
  const t = p.t;
  if (p.mood === 'angry') {
    const k = 1 + 0.14 * sin(t * 15);
    c.save();
    c.translate(-26, -40);
    c.scale(k, k);
    c.lineWidth = 3.6;
    c.strokeStyle = PAL.red;
    c.beginPath();
    for (let i = 0; i < 4; i++) {
      const a = (i * Math.PI) / 2 + 0.3;
      c.moveTo(cos(a + 0.36) * 8.6, sin(a + 0.36) * 8.6);
      c.quadraticCurveTo(cos(a + 0.78) * 2, sin(a + 0.78) * 2, cos(a + 1.2) * 8.6, sin(a + 1.2) * 8.6);
    }
    c.stroke();
    c.restore();
    for (let i = 0; i < 2; i++) {
      const q = (t * 1.5 + i * 0.5) % 1;
      const s = i ? 1 : -1;
      const x = s * (34 + q * 20);
      const y = -44 - q * 12;
      const r = 3.6 + q * 5;
      c.fillStyle = fade(PAL.white, 1 - q);
      c.beginPath();
      c.arc(x, y, r, 0, TAU);
      c.arc(x + s * r * 1.1, y + r * 0.3, r * 0.72, 0, TAU);
      c.fill();
    }
  } else if (p.mood === 'sad') {
    for (let i = 0; i < 2; i++) {
      const q = (t * 0.6 + i * 0.5) % 1;
      const s = i ? 1 : -1;
      const r = 3.6 * Math.min(1, q * 5) * (1 - smooth((q - 0.82) * 6));
      if (r < 0.3) continue;
      c.save();
      c.translate(s * 21, 4 + q * q * 30);
      c.beginPath();
      c.moveTo(0, -r * 1.9);
      c.bezierCurveTo(r * 0.5, -r * 0.9, r, -r * 0.4, r, r * 0.15);
      c.arc(0, r * 0.15, r, 0, Math.PI);
      c.bezierCurveTo(-r, -r * 0.4, -r * 0.5, -r * 0.9, 0, -r * 1.9);
      c.fillStyle = PAL.water;
      c.fill();
      c.fillStyle = PAL.white;
      oval(-r * 0.3, -r * 0.05, r * 0.28, r * 0.34);
      c.fill();
      c.restore();
    }
  } else if (p.mood === 'sleep') {
    const r = 6 + 3 * sin(t * 1.5);
    c.fillStyle = fade(PAL.waterL, 0.75);
    oval(9 + r * 0.7, 9 - r * 0.5, r, r);
    c.fill();
    c.lineWidth = 1.3;
    c.strokeStyle = PAL.white;
    c.stroke();
    c.fillStyle = PAL.white;
    oval(9 + r * 0.35, 9 - r * 0.95, r * 0.22, r * 0.22);
    c.fill();
  } else if (p.mood === 'smug') {
    // 歯がきらり
    const q = (t * 0.5) % 1;
    const k = q < 0.16 ? sin((q / 0.16) * Math.PI) * 8 : 0;
    if (k > 0.3) {
      c.fillStyle = PAL.white;
      c.strokeStyle = PAL.gold;
      c.lineWidth = 0.9;
      c.beginPath();
      c.moveTo(12, 9 - k);
      c.quadraticCurveTo(12, 9, 12 + k, 9);
      c.quadraticCurveTo(12, 9, 12, 9 + k);
      c.quadraticCurveTo(12, 9, 12 - k, 9);
      c.quadraticCurveTo(12, 9, 12, 9 - k);
      c.fill();
      c.stroke();
    }
  }
}

// ---- 具 ----
/**
 * 具16種。合言葉は電話口で読み上げるので、似た音の名前を入れない。
 * どの2つを取っても「たらこ/たかな」より遠い音になるように選んだ(卵は、ツナマヨと音が近い「たまご」を避けて「はんじゅく」)
 */
export const FILLINGS: { name: string; color: string; accent: string }[] = [
  { name: 'うめ', color: PAL.ume, accent: PAL.umeL },
  { name: 'しゃけ', color: '#ff8560', accent: '#ffe0cf' },
  { name: 'こんぶ', color: '#3b4a24', accent: '#8d9c46' },
  { name: 'ツナマヨ', color: '#e9c594', accent: '#fff3bd' },
  { name: 'おかか', color: '#dd9a78', accent: '#ffdcc2' },
  { name: 'めんたいこ', color: '#ee4d69', accent: '#ffb5bb' },
  { name: 'いくら', color: '#ff7417', accent: '#ffd18c' },
  { name: 'えびてん', color: '#f3b448', accent: '#e63c2e' },
  { name: 'からあげ', color: '#b3642b', accent: '#ffe14d' },
  { name: 'えだまめ', color: '#79bd3d', accent: '#d2f08a' },
  { name: 'チーズ', color: '#ffcd38', accent: '#e8981c' },
  { name: 'うなぎ', color: '#7b3a20', accent: '#d58a44' },
  { name: 'はんじゅく', color: '#ffab1c', accent: '#fffdf6' },
  { name: 'なす', color: '#64348f', accent: '#ab7fdb' },
  { name: 'カニ', color: '#e2382f', accent: '#ffd9cf' },
  { name: 'さんま', color: '#4f86c0', accent: '#dbeaf5' },
];

const RICE = 'M0,-43 C10.5,-43 17,-36 23,-26 L45,13 C54.5,31 46,46 28,46 L-28,46 C-46,46 -54.5,31 -45,13 L-23,-26 C-17,-36 -10.5,-43 0,-43Z';

/** 具ごとの絵。中心は (0,-14)。遠目でも分かるよう、色だけでなく外形も変える */
const FILL: (() => void)[] = [
  // うめ
  () => {
    solid('M-24,-13 C-26,-30 -13,-40 0,-38 C14,-40 26,-29 24.6,-13 C25,3 13,11 0,10 C-13,11.6 -24.4,3 -24,-13Z', PAL.ume, PAL.umeD, PAL.umeL, 7, 3.4);
    line('M0,-34 C-3,-27 0,-22 -4,-15 M7,-33 C13,-28 11,-21 16,-15 M-9,-32 C-16,-26 -13,-19 -18,-12 M-6,-8 C-3,-4 -5,-1 -7,3 M7,-10 C11,-6 9,-2 11,2', PAL.umeD, 2.3);
    deco('M-18,-24 C-16,-31 -11,-34 -7,-34 C-11,-30 -12,-27 -13,-21Z', fade(PAL.white, 0.85));
  },
  // しゃけ
  () => {
    solid('M-31,1 C-34,-14 -22,-31 0,-33 C20,-35 33,-27 34,-19 C35,-11 27,-9 21,-3 C14,5 -28,12 -31,1Z', '#ff8560', '#d9503e', '#ffb391', 5, 2.6);
    line('M-20,1 C-22,-11 -14,-22 -4,-25 M-7,2 C-9,-9 0,-20 10,-23 M7,0 C6,-9 14,-17 24,-19', '#ffe9dd', 4);
    line('M-30,3 C-26,11 13,5 21,-3 C27,-9 35,-11 34,-19', '#7c8794', 4.6);
  },
  // こんぶ(結び昆布)
  () => {
    solid('M-6,-18 C-16,-36 -34,-36 -38,-26 C-38,-14 -36,2 -32,8 C-24,10 -10,0 -4,-9Z', '#4c5d2b', '#2a3619', '#8d9c46', 5, 2.8);
    solid('M6,-18 C16,-36 34,-36 38,-26 C38,-14 36,2 32,8 C24,10 10,0 4,-9Z', '#4c5d2b', '#2a3619', '#8d9c46', 5, 2.8);
    solid('M-9,-25 C-3,-28 3,-28 9,-25 C12,-18 12,-10 9,-3 C3,0 -3,0 -9,-3 C-12,-10 -12,-18 -9,-25Z', '#5e7033', '#34421d', '#a6b552', 4, 2.4);
    deco('M-28,-20 a3,1.9 30 1 0 0.03,0.01Z M-22,-6 a3,1.9 -20 1 0 0.03,0.01Z M25,-22 a3,1.9 -30 1 0 0.03,0.01Z M31,-8 a3,1.9 60 1 0 0.03,0.01Z M3,-16 a3,1.9 10 1 0 0.03,0.01Z', '#fff0c4');
  },
  // ツナマヨ
  () => {
    solid('M-32,3 C-36,-6 -30,-14 -26,-15 C-26,-26 -14,-31 -8,-29 C-3,-36 10,-36 14,-28 C24,-30 31,-20 29,-12 C36,-6 33,5 27,7 C12,12 -16,12 -32,3Z', '#dfb27c', '#b27e4d', '#f6d9ad', 5.5, 2.8);
    line('M-25,-3 L-15,-20 L-6,-1 L4,-24 L12,-2 L22,-19 L27,-4', '#d9a13c', 9);
    line('M-25,-4 L-15,-21 L-6,-2 L4,-25 L12,-3 L22,-20 L27,-5', '#fff6cf', 6.4);
  },
  // おかか(けずり節)。波うつ薄切りを重ねる
  () => {
    for (const [x, y, a, k, tone] of FLAKES) {
      const { lx, ly } = pen;
      pen.c.save();
      pen.c.translate(x, y);
      pen.c.rotate(a);
      pen.c.scale(k, k);
      pen.lx = lx * cos(a) + ly * sin(a);
      pen.ly = ly * cos(a) - lx * sin(a);
      if (tone) solid(FLAKE, '#ffd9bd', '#d99476', '#fff3e6', 3.4, 2.4);
      else solid(FLAKE, '#dc9674', '#a65c47', '#ffd0b0', 3.4, 2.4);
      pen.lx = lx;
      pen.ly = ly;
      pen.c.restore();
    }
  },
  // めんたいこ(ふた腹)
  () => {
    solid('M-37,-20 C-34,-33 -18,-37 -4,-33 C14,-28 32,-24 35,-13 C37,-3 24,1 10,-2 C-8,-6 -28,-4 -34,-10 C-37,-13 -38,-17 -37,-20Z', '#f47a8b', '#c93a5e', '#ffc3c6', 5.5, 3);
    solid('M-36,0 C-37,-11 -22,-14 -8,-11 C10,-7 30,-10 37,-1 C42,9 29,15 14,14 C-6,13 -35,13 -36,0Z', '#ee4d69', '#b3244c', '#ff9fab', 5.5, 3);
    line('M-26,-24 C-16,-28 -8,-22 2,-22 M-8,-23 C-2,-29 6,-27 10,-24 M-24,-2 C-12,-6 -4,2 8,1 M0,-1 C6,-6 14,-5 20,-3', '#c22f57', 2.4);
    deco('M-29,-15 a2,2 0 1 0 0.03,0Z M-14,-14 a2,2 0 1 0 0.03,0Z M16,-12 a2,2 0 1 0 0.03,0Z M24,-15 a2,2 0 1 0 0.03,0Z M-18,6 a2,2 0 1 0 0.03,0Z M-4,8 a2,2 0 1 0 0.03,0Z M12,7 a2,2 0 1 0 0.03,0Z M26,5 a2,2 0 1 0 0.03,0Z', '#ffd9d6');
  },
  // いくら
  () => {
    for (const [x, y] of IKURA) {
      pen.c.save();
      pen.c.translate(x, y);
      solid('M0,-10.4 A10.4,10.4 0 1 1 -0.02,-10.4Z', '#ff7a1c', '#d8430f', '#ffb35c', 4, 2);
      deco('M-3.6,-6.6 a3,2.5 -30 1 0 0.03,0.01Z', '#fff3da');
      deco('M2.6,-0.4 a2.5,2.5 0 1 0 0.03,0Z', '#c93a0c');
      pen.c.restore();
    }
  },
  // えびてん
  () => {
    solid('M-3,-35 C-18,-43 -23,-53 -19.6,-62.4 C-11,-60 -4,-55.6 0,-48.6 C3.4,-57.4 11,-62.8 21.4,-63.4 C23.4,-53 18,-42 6,-35Z', '#ee4a38', '#b3212c', '#ff9280', 4, 2.4);
    solid('M-18,2 C-28,0 -29,-10 -22,-14 C-27,-22 -20,-30 -14,-30 C-13,-38 -3,-42 3,-38 C11,-41 18,-34 16,-27 C25,-25 27,-15 21,-11 C28,-6 25,4 17,5 C12,13 -13,13 -18,2Z', '#f6bb50', '#c9782a', '#ffe39a', 5.5, 3.2);
    deco('M-17,-22 C-13,-27 -7,-26 -5,-22 C-9,-20 -13,-19 -17,-22Z M2,-30 C6,-33 11,-31 12,-27 C8,-26 4,-26 2,-30Z M-19,-7 C-15,-12 -8,-11 -6,-6 C-10,-4 -15,-3 -19,-7Z M3,-14 C8,-18 14,-16 16,-11 C11,-9 6,-9 3,-14Z M-4,3 C0,-1 7,0 9,4 C5,7 -1,7 -4,3Z', '#fff0bd');
  },
  // からあげ
  () => {
    solid('M12,3 C16,-14 31,-23 44,-18 C45,-4 34,10 18,12Z', '#ffe34f', '#d9a81a', '#fff7a8', 3.4, 2);
    line('M21,4 L37,-13 M26,6 L40,-6', '#fff9c8', 2.4);
    solid('M-32,-2 C-39,-13 -30,-21 -28,-24 C-27,-36 -14,-39 -8,-35 C0,-43 14,-38 15,-30 C26,-29 27,-18 22,-13 C28,-4 20,6 12,6 C4,14 -8,11 -12,8 C-22,13 -31,7 -32,-2Z', '#b9692c', '#7a3a1c', '#eaa95a', 6, 3.4);
    deco('M-24,-20 C-22,-28 -13,-30 -9,-26 C-13,-24 -17,-19 -24,-20Z M0,-30 C5,-34 11,-31 11,-26 C6,-25 3,-26 0,-30Z M-24,-3 C-21,-9 -14,-9 -11,-5 C-15,-1 -20,0 -24,-3Z M4,-12 C8,-17 15,-16 17,-12 C13,-8 8,-8 4,-12Z', '#e39d50');
    deco('M-14,-12 C-9,-17 -3,-16 0,-12 C-5,-11 -9,-10 -14,-12Z M-6,2 C-2,-3 5,-3 9,0 C4,3 -1,4 -6,2Z', '#8a4520');
  },
  // えだまめ
  () => {
    pen.c.save();
    pen.c.translate(0, -15);
    pen.c.rotate(-0.42);
    line('M34,3 Q42,2 45,-5', '#4c8c2c', 4.4, true);
    solid('M-41,4 C-37,-8 -30,-14 -22,-14 C-16,-14 -13,-11 -10,-11 C-6,-14 6,-14 10,-11 C13,-11 16,-13 22,-13 C31,-13 36,-6 38,2 C34,13 26,16 20,15 C15,15 12,13 9,13 C4,16 -5,16 -10,13 C-13,13 -17,15 -22,15 C-31,15 -37,11 -41,4Z', '#79bd3d', '#458329', '#b9e36a', 5, 2.8);
    for (const x of [-21, 0, 20]) {
      pen.c.save();
      pen.c.translate(x, 0.6);
      solid('M-8.4,0 C-8.4,-6 -4,-8.6 0,-8.6 C4,-8.6 8.4,-6 8.4,0 C8.4,6 4,8.6 0,8.6 C-4,8.6 -8.4,6 -8.4,0Z', '#c4ec78', '#8fca4c', '#eeffc0', 3, 1.8);
      pen.c.restore();
    }
    pen.c.restore();
  },
  // チーズ
  () => {
    solid('M-38,-8 L22,-43 C32,-38 38,-27 38,-16 L-38,-8Z', '#ffe06a', '#f0b22a', '#fff3ae', 2.4, 1.6);
    solid('M-38,-9 L38,-17 L37,7 L-36,11Z', '#ffc72e', '#dd9319', '#ffe383', 4, 2);
    deco('M-20,-3 a5.4,4.6 0 1 0 0.04,0Z M2,-9 a4.2,3.6 0 1 0 0.04,0Z M22,-10 a5.6,5 0 1 0 0.04,0Z M8,2 a3.4,3 0 1 0 0.04,0Z', '#d3861a');
    deco('M12,-32 a5,3.6 -20 1 0 0.04,0.01Z M-4,-21 a4,2.6 -20 1 0 0.04,0.01Z', '#e9a524');
  },
  // うなぎ(かば焼き)
  () => {
    pen.c.save();
    pen.c.translate(0, -14);
    pen.c.rotate(-0.16);
    line('M-49,-7 L49,-7 M-49,8 L49,8', '#e8c890', 4.4, true);
    solid('M-37,-17 C-30,-22 -24,-19 -18,-21 C-10,-24 -4,-20 2,-22 C10,-24 16,-20 22,-21 C30,-22 36,-20 38,-14 C36,-4 36,6 38,14 C34,21 26,18 20,21 C12,23 6,19 0,21 C-8,23 -14,19 -20,21 C-28,22 -34,20 -38,16 C-36,6 -36,-6 -37,-17Z', '#95441f', '#551f14', '#dc8a44', 6, 3.4);
    line('M-36,0.6 L36,0.6', '#5b2616', 3);
    line('M-26,-13 L-21,-4 M-13,-14 L-8,-4 M0,-14 L5,-4 M13,-14 L18,-4 M-26,14 L-21,5 M-13,15 L-8,5 M0,15 L5,5 M13,15 L18,5', '#6d2f18', 3);
    deco('M-31,-15 C-20,-19 -6,-18 4,-18 C-8,-15 -20,-14 -30,-9Z', fade('#ffe2b0', 0.8));
    // 山椒の葉
    solid('M20,-15 C16,-26 23,-33 32,-35 C35,-27 31,-18 22,-14Z', '#6cb33f', '#3c7a2c', '#b5e06c', 2.6, 1.6);
    solid('M23,-12 C27,-21 37,-22 44,-18 C41,-10 33,-7 24,-10Z', '#6cb33f', '#3c7a2c', '#b5e06c', 2.6, 1.6);
    pen.c.restore();
  },
  // はんじゅく(煮卵を半分に切ったもの)
  () => {
    solid('M0,-41 C18,-41 32,-26 32,-11 C32,4 18,13 0,13 C-18,13 -32,4 -32,-11 C-32,-26 -18,-41 0,-41Z', '#c58a4e', '#8d5a30', '#e8b981', 4, 2);
    solid('M0,-36 C15,-36 27,-23.6 27,-11 C27,1 15,8.6 0,8.6 C-15,8.6 -27,1 -27,-11 C-27,-23.6 -15,-36 0,-36Z', '#fffdf6', '#e4d3c4', '', 4);
    solid('M0,-27 C10,-27 17,-19 17,-11 C17,-3 10,2 0,2 C-10,2 -17,-3 -17,-11 C-17,-19 -10,-27 0,-27Z', '#ffa51a', '#ea7410', '#ffd256', 4, 2.4);
    deco('M-9,-19 a4.4,3 -30 1 0 0.04,0.01Z', '#fff0b0');
  },
  // なす
  () => {
    pen.c.save();
    pen.c.translate(0, -15);
    pen.c.rotate(0.62);
    solid('M-31,3 C-32,-10 -20,-18 -6,-17 C8,-16 18,-10 30,-9 L30,9 C18,10 8,17 -6,18 C-20,19 -30,14 -31,3Z', '#6d3a9c', '#40205f', '#ab7fdb', 6, 3);
    deco('M-22,-5 C-19,-11 -10,-12 0,-11 C-8,-8 -14,-6 -19,0Z', fade(PAL.white, 0.7));
    solid('M25,-12 C31,-13 36,-9 38,-4 L48,-7 L49,2 L38,4 C36,9 31,13 25,12 L28,5 L20,3 L27,-1 L20,-5 L28,-6Z', '#5a9b3c', '#33652f', '#94cf59', 3, 1.8);
    pen.c.restore();
  },
  // カニ
  () => {
    line('M-20,4 C-32,4 -38,8 -40,15 M-22,-4 C-34,-5 -42,-2 -46,5 M20,4 C32,4 38,8 40,15 M22,-4 C34,-5 42,-2 46,5', '#c42a2c', 5, true);
    line('M-20,-14 C-30,-16 -34,-22 -33,-29 M20,-14 C30,-16 34,-22 33,-29', '#c42a2c', 6.5, true);
    line('M-8,-20 L-9,-33 M8,-20 L9,-33', '#c42a2c', 4, true);
    for (const s of [-1, 1]) {
      pen.c.save();
      pen.c.translate(s * 33, -40);
      pen.c.scale(s, 1);
      const lx = pen.lx;
      pen.lx *= s;
      solid('M-4,13 C-14,8 -17,-6 -9,-17 C-6,-11 -3,-7 0,-5 C1,-10 5,-16 12,-19 C18,-8 14,8 5,13Z', '#ee4a3c', '#a81f2d', '#ff9782', 4.4, 2.6);
      pen.lx = lx;
      pen.c.restore();
    }
    solid('M-28,-6 C-28,-18 -16,-23 0,-23 C16,-23 28,-18 28,-6 C28,6 16,13 0,13 C-16,13 -28,6 -28,-6Z', '#ee4a3c', '#a81f2d', '#ff9782', 5.5, 3);
    for (const s of [-1, 1]) {
      oval(s * 9.4, -35, 5.6, 6);
      paint(PAL.white);
      if (pen.edge === 0) {
        pen.c.fillStyle = PAL.ink;
        oval(s * 9.4 + 0.6, -34, 3, 3.5);
        pen.c.fill();
      }
    }
    line('M-8,0 Q0,7 8,0', '#7d1522', 3);
    deco('M-18,-13 a2.6,2 0 1 0 0.04,0Z M18,-14 a2.6,2 0 1 0 0.04,0Z M0,-17 a2.6,2 0 1 0 0.04,0Z', '#ffc2b4');
  },
  // さんま
  () => {
    pen.c.save();
    pen.c.translate(0, -15);
    pen.c.rotate(-0.5);
    solid('M31,-2 C38,-6 43,-14 52,-17 C51,-9 48,-4 44,0 C49,5 51,11 51,18 C43,15 37,8 31,4Z', '#5e93c9', '#345f96', '#a9d0ee', 3.4, 2);
    solid('M-52,3 C-46,-6 -32,-13 -14,-13 C6,-13 24,-8 34,-2 L34,3 C24,9 6,15 -14,14 C-32,14 -46,11 -52,3Z', '#4f86c0', '#2c5488', '#8fc2ea', 3, 2.6);
    deco('M-51,3.6 C-40,2 -20,4 0,3 C14,2.4 26,1.6 34,1.4 L34,3 C24,9 6,14.6 -14,13.6 C-32,13.6 -46,11 -51,3.6Z', '#e6f1f8');
    deco('M-36,-5 a4.6,4.6 0 1 0 0.04,0Z', PAL.white);
    deco('M-36.4,-3 a2.6,2.6 0 1 0 0.04,0Z', PAL.ink);
    line('M-26,-9 Q-20,0 -26,9', '#2c5488', 2.4);
    solid('M-10,-12 C-4,-20 6,-21 14,-20 C12,-15 10,-12 8,-11Z', '#3f73ab', '#2c5488', '#8fc2ea', 2.4, 1.4);
    pen.c.restore();
  },
];
const FLAKE = 'M-25,-1 C-20,-12 -12,-12 -5,-5 C1,1 7,-1 11,-8 C15,-14 22,-14 27,-9 C23,-7 20,-3 17,3 C12,12 3,13 -4,6 C-10,1 -14,1 -17,8 C-21,7 -25,4 -25,-1Z';
/** けずり節1枚ごとの [x, y, 向き, 大きさ, 明るい方か] */
const FLAKES: [number, number, number, number, number][] = [
  [-19, -23, -2.2, 0.9, 0],
  [18, -25, -0.95, 0.95, 0],
  [-1, -32, -1.5, 0.95, 1],
  [-24, -8, 0.35, 0.85, 1],
  [25, -9, -0.45, 0.85, 1],
  [8, -15, 0.5, 0.9, 0],
  [-7, -16, -0.75, 0.9, 1],
  [-13, 1, 0.12, 0.86, 0],
  [13, 2, -0.1, 0.86, 1],
];
const IKURA: [number, number][] = [[-22, -3], [-8, 2], [8, 2], [22, -3], [-28, -17], [-13, -14], [2, -13], [17, -15], [29, -17], [-18, -29], [-3, -27], [12, -29], [-7, -40], [6, -41]];

export function drawOnigiri(ctx: C2, x: number, y: number, r: number, filling: number, o: { ghost?: boolean; t?: number } = {}): void {
  const c = ctx;
  const n = ((Math.floor(filling) % FILL.length) + FILL.length) % FILL.length;
  const m = c.getTransform();
  c.save();
  c.translate(x, y);
  if (o.t !== undefined) {
    // ふわふわ浮いて、左右に揺れる
    c.translate(0, sin(o.t * 2.6) * r * 0.09);
    c.rotate(sin(o.t * 1.9) * 0.07);
  }
  const s = r / 50;
  c.scale(s, s);
  const edge = Math.round(clamp(110 / r, 6, 11));
  // 傾けて貼るので、画面より少し細かく焼く
  stamp(c, `具${n},${o.ghost ? 'g' : edge}`, -62, -78, 124, 132, Math.sqrt(m.a * m.a + m.b * m.b) * s * 1.3, (k) => {
    pen.lx = -0.55;
    pen.ly = -0.83;
    if (o.ghost) {
      // まだ持っていない印。点線の形と、うすい具
      k.fillStyle = fade(PAL.paperL, 0.16);
      k.fill(shape(RICE).p);
      k.save();
      k.globalAlpha = 0.3;
      FILL[n]();
      k.restore();
      k.setLineDash([9, 8]);
      k.lineWidth = 3.4;
      k.strokeStyle = fade(PAL.paperL, 0.7);
      k.stroke(shape(RICE).p);
      return;
    }
    pen.edge = edge;
    pen.edgeCol = PAL.paperL;
    onigiri(k, n);
    pen.edge = 0;
    onigiri(k, n);
  });
  c.restore();
}
function onigiri(c: C2, n: number): void {
  solid(RICE, PAL.rice, '#dccabf', PAL.white, 8, 2);
  if (pen.edge === 0) {
    line('M-31,10 l6,-4 M-36,26 l7,2 M32,8 l-5,-5 M35,27 l-7,1 M-29,38 l7,-2 M28,39 l-6,-3', '#d2beb4', 3);
    // 具のくぼみ
    c.fillStyle = '#e4d3c8';
    oval(0, -9, 33, 19);
    c.fill();
  }
  solid('M-19,13 L19,13 Q21,30 19.6,46 L-19.6,46 Q-21,30 -19,13Z', PAL.nori, PAL.noriX, PAL.noriL, 5, 2.4);
  FILL[n]();
}
