// 主役4人の絵(席の順に タビ・ミチ・ヅレ・ナサケ)。骨組み(からだの中心・手・足)を動作ごとに計算し、色紙を重ねるように描く。
// 骨組みの動きは「きびきび」(ミチ・タビ)と「ゆったり」(ヅレ・ナサケ)の2つだけで、そこへ1人ずつのくせ(habit)を足す。
// 体の形・顔の置き方・帽子の合わせ方は KIN の表、頭の飾りと足と服は、それぞれの描く関数で差し替える。
// 状態は持たない。揺れや遅れは、経過秒と速度と位置だけから作る(同じ引数なら必ず同じ絵になる)。
import type { Look } from '../core/types.ts';
import { PAL, SEAT_COL, bake, begin, deco, fade, flat, inlay, limb, line, mix, oval, paint, pattern, pen, shape, solid, stamp, tube, whenLost } from './ink.ts';
import type { PatternKind, Seat } from './ink.ts';
import { musubiPass } from './musubi.ts';
import { text } from './ui.ts';
import type { MusubiMood } from './musubi.ts';
export { SEATS, SEAT_COL, SEAT_NAME } from './ink.ts';
export type { Seat, SeatCol } from './ink.ts';

const TABI = 0;
const MICHI = 1;
const ZURE = 2;
const NASAKE = 3;

export type HeroAct =
  | 'idle' | 'run' | 'jump' | 'fall' | 'duck' | 'push' | 'wall' | 'brace' | 'hang' | 'carry' | 'throw' | 'cheer' | 'sad' | 'panic' | 'dead' | 'sit';
export type HeroMood = 'normal' | 'happy' | 'angry' | 'scared' | 'smug' | 'dizzy' | 'sleepy';

export interface HeroPose {
  /** 席の番号。0=タビ 1=ミチ 2=ヅレ 3=ナサケ */
  who: Seat;
  /** 足の裏の中央。天井に立つとき(flipY)は天井側の足 */
  x: number;
  y: number;
  /** 向き。壁つかまり(wall)では壁のある側 */
  face: 1 | -1;
  flipY?: boolean;
  scale?: number;
  /** 体の中心で回す角度(ラジアン、時計回り) */
  angle?: number;
  act: HeroAct;
  /** その動作の経過秒 */
  t: number;
  /** 速度。px/フレーム(盤面の値のまま) */
  vx: number;
  vy: number;
  look?: [number, number];
  /** -1 つぶれ 〜 1 のび */
  squash?: number;
  mood?: HeroMood;
  outfit?: Look;
  /** 体のまわりを光らせる色 */
  aura?: string | null;
  alpha?: number;
}

type C2 = CanvasRenderingContext2D;
const TAU = Math.PI * 2;
const sin = Math.sin;
const cos = Math.cos;
const abs = Math.abs;
const clamp = (v: number, lo: number, hi: number): number => (v < lo ? lo : v > hi ? hi : v);
const smooth = (t: number): number => ((t = clamp(t, 0, 1)), t * t * (3 - 2 * t));

// ---- 描く先 ----
let c: C2;
let who: Seat = MICHI;
let fine = true; // 細かい柄まで描く大きさか
let spin = 0; // 渦巻き目の回り
let den = 2; // 1単位が画面の何画素か

const sizes = new Map<string, number[]>();
/** 絵のある範囲 [左, 上, 幅, 高さ]。小さく1回だけ描いて調べる */
function extent(key: string, draw: () => void): number[] {
  let b = sizes.get(key);
  if (b) return b;
  const N = 110;
  const cv = document.createElement('canvas');
  cv.width = cv.height = N;
  const k = cv.getContext('2d', { willReadFrequently: true })!;
  k.lineCap = k.lineJoin = 'round';
  k.translate(N / 2, N / 2);
  onto(k, 0, draw);
  const d = k.getImageData(0, 0, N, N).data;
  let [x0, y0, x1, y1] = [N, N, 0, 0];
  for (let i = 3; i < d.length; i += 4) {
    if (!d[i]) continue;
    const x = (i >> 2) % N;
    const y = (i >> 2) / N | 0;
    x0 = Math.min(x0, x);
    x1 = Math.max(x1, x);
    y0 = Math.min(y0, y);
    y1 = Math.max(y1, y);
  }
  b = [x0 - 1 - N / 2, y0 - 1 - N / 2, x1 - x0 + 3, y1 - y0 + 3];
  sizes.set(key, b);
  return b;
}
/** 描く先を一時的に k へ替えて描く */
function onto(k: C2, edge: number, draw: () => void): void {
  const old = c;
  const { c: pc, edge: pe } = pen;
  c = pen.c = k;
  pen.edge = edge;
  draw();
  c = old;
  pen.c = pc;
  pen.edge = pe;
}
/**
 * 動かない部品。形が多くて重いので、1回だけ焼いて貼る。縁と中身は描く順が違うので別々に焼く。
 * key には、色や形が変わる値を全部入れること。
 */
function still(key: string, draw: () => void): void {
  const { edge, edgeCol, lx, ly } = pen;
  if (edge > 0 && edgeCol !== PAL.paperL) {
    draw(); // 光の輪は太さが毎フレーム変わる
    return;
  }
  const b = extent(key, draw);
  const e = Math.round(edge * 4) / 4;
  const g = e / 2 + 0.5;
  // 光の向きは15度刻み。縁は1色なので関係ない
  const dir = Math.round((Math.atan2(ly, lx) / TAU) * 24);
  stamp(c, e > 0 ? `縁${key},${e}` : `${key},${dir}`, b[0] - g, b[1] - g, b[2] + g * 2, b[3] + g * 2, den, (k) => {
    pen.lx = lx;
    pen.ly = ly;
    onto(k, e, draw);
  });
}

// ---- からだの形 ----
interface Build {
  w: number; // 半分の幅
  h: number;
  vr: number; // いちばん太い高さ(0=下 1=頭のてっぺん)
  hb: number; // 底の平たさ
  ht: number; // 頭の平たさ
  hd: number;
  hu: number;
  wa: number[]; // 高さごとの幅
}
function build(w: number, h: number, vr: number, hb: number, ht: number, hd: number, hu: number): Build {
  const wa: number[] = [];
  const pts: [number, number][] = [];
  const bez = (a: number, b: number, d: number, e: number, t: number): number => {
    const s = 1 - t;
    return s * s * s * a + 3 * s * s * t * b + 3 * s * t * t * d + t * t * t * e;
  };
  for (let i = 0; i <= 40; i++) pts.push([bez(0, 0, vr - hd, vr, i / 40), bez(0, hb, 1, 1, i / 40)]);
  for (let i = 1; i <= 40; i++) pts.push([bez(vr, vr + hu, 1, 1, i / 40), bez(1, 1, ht, 0, i / 40)]);
  let j = 0;
  for (let i = 0; i <= 50; i++) {
    const v = i / 50;
    while (j < pts.length - 2 && pts[j + 1][0] < v) j++;
    const a = pts[j];
    const b = pts[j + 1];
    wa.push(a[1] + ((b[1] - a[1]) * clamp((v - a[0]) / Math.max(1e-6, b[0] - a[0]), 0, 1)));
  }
  return { w, h, vr, hb, ht, hd, hu, wa };
}
/** 1人ぶんの作り。どれも「共通の骨組みに、何を足し引きするか」の数 */
interface Kin {
  b: Build;
  by: number; // 体の底の高さ(足の長さ)
  ln: number; // ふだんの傾き
  /** 身のこなし。true=きびきび false=ゆったり */
  quick: boolean;
  fu: number; // 両目の真ん中の、横の位置と高さ
  fv: number;
  /** 両目。[奥への離れ, 手前への離れ, 奥の幅, 手前の幅, 高さ] */
  eye: [number, number, number, number, number];
  droop: number; // たれ目の傾き
  /** 眉。[長さ, 太さ, 持ち上げ, 手前の眉の横ずれ] */
  brow: [number, number, number, number];
  mouth: number;
  /** ほお。[左の横, 左の高さ, 右の横, 右の高さ, 大きさ] */
  cheek: [number, number, number, number, number];
  /** 服の上の端の高さ。hem なら股まで隠れる服、そうでなければ帯 */
  belt: number;
  hem: boolean;
  cloth: [PatternKind, number, number]; // 服の柄と、濃さと、大きさ
  hat: number; // かぶり物の大きさ
  hatY: number;
  fuda: number; // 札を貼る高さ
  arm: [number, number]; // 肩の高さ。手前と奥
}
// 影だけで見分けがつくように、体の形と頭の飾りを、まるで違う物にしてある。
//   タビ = 細長い体に、横へ張り出した笠、背中の包み   ミチ = 頭でっかちの丸、後ろへ流れるはちまき
//   ヅレ = 下ぶくれのしずく、上へ立つちょんまげ、下駄   ナサケ = 四角い餅、体と同じ幅の大きなリボン
const KIN: [Kin, Kin, Kin, Kin] = [
  { b: build(10.4, 32.5, 0.3, 0.9, 0.78, 0.25, 0.52), by: -3.8, ln: 0.7, quick: true, fu: 0.22, fv: 0.55, eye: [-4.4, 4.2, 4.2, 3.9, 5], droop: 0, brow: [2.7, 1.3, -0.5, 0.3], mouth: 1, cheek: [-0.55, 0.35, 0.93, 0.36, 0.9], belt: 0.245, hem: true, cloth: ['shima', 0.9, 0.3], hat: 0.94, hatY: 0.6, fuda: 0.86, arm: [0.36, 0.4] },
  { b: build(12.9, 31, 0.53, 0.62, 0.66, 0.34, 0.31), by: -3.6, ln: 1.6, quick: true, fu: 0.3, fv: 0.585, eye: [-4.6, 4.7, 4.5, 4.05, 5.5], droop: 0, brow: [4, 2.4, 0, 0.4], mouth: 1.05, cheek: [-0.33, 0.375, 0.92, 0.39, 1], belt: 0.255, hem: true, cloth: ['ichimatsu', 0.92, 0.28], hat: 1, hatY: 0, fuda: 0.92, arm: [0.39, 0.43] },
  { b: build(13.1, 28.6, 0.35, 0.86, 0.56, 0.27, 0.36), by: -5, ln: -0.8, quick: false, fu: 0.3, fv: 0.585, eye: [-4.6, 4.7, 4.5, 4.05, 5.5], droop: 0, brow: [2.9, 1.6, -0.8, 0.3], mouth: 1.05, cheek: [-0.33, 0.375, 0.92, 0.39, 1], belt: 0.285, hem: false, cloth: ['seigaiha', 0.7, 0.42], hat: 0.95, hatY: 0, fuda: 0.94, arm: [0.39, 0.43] },
  { b: build(15, 25.4, 0.38, 1.0, 0.93, 0.29, 0.47), by: -4.8, ln: 0, quick: false, fu: 0.2, fv: 0.575, eye: [-5.6, 5.6, 4, 3.7, 4.6], droop: 0.3, brow: [2, 1.3, -0.3, 0.3], mouth: 0.9, cheek: [-0.42, 0.34, 0.86, 0.35, 1.3], belt: 0.19, hem: false, cloth: ['asanoha', 0.75, 0.3], hat: 1.06, hatY: 0.4, fuda: 0.95, arm: [0.3, 0.33] },
];

let K: Kin = KIN[MICHI];
let B: Build = K.b;
let W = 0;
let H = 0;
let BX = 0;
let BY = 0;
let LN = 0; // 頭の横ずれ
let BD = 0; // 上へ行くほど効く曲がり
const X = (u: number, v: number): number => BX + u * W + LN * v + BD * v * v;
const Y = (v: number): number => BY - v * H;
const wide = (v: number): number => {
  const f = clamp(v, 0, 1) * 50;
  const i = Math.min(49, f | 0);
  return B.wa[i] + (B.wa[i + 1] - B.wa[i]) * (f - i);
};
function bodyTo(dx: number, dy: number): void {
  const b = B;
  const a = b.vr - b.hd;
  const d = b.vr + b.hu;
  c.moveTo(X(0, 0) + dx, Y(0) + dy);
  c.bezierCurveTo(X(b.hb, 0) + dx, Y(0) + dy, X(1, a) + dx, Y(a) + dy, X(1, b.vr) + dx, Y(b.vr) + dy);
  c.bezierCurveTo(X(1, d) + dx, Y(d) + dy, X(b.ht, 1) + dx, Y(1) + dy, X(0, 1) + dx, Y(1) + dy);
  c.bezierCurveTo(X(-b.ht, 1) + dx, Y(1) + dy, X(-1, d) + dx, Y(d) + dy, X(-1, b.vr) + dx, Y(b.vr) + dy);
  c.bezierCurveTo(X(-1, a) + dx, Y(a) + dy, X(-b.hb, 0) + dx, Y(0) + dy, X(0, 0) + dx, Y(0) + dy);
  c.closePath();
}

// ---- 骨組み ----
/** 手足の位置。0=手前 1=奥。hand の3つ目は肘の曲がり、foot の3つ目は足首の向き */
const R = {
  foot: [
    [0, 0, 0],
    [0, 0, 0],
  ],
  hand: [
    [0, 0, 0],
    [0, 0, 0],
  ],
  handFront: [1, 0], // 体の前に描くか
  legFront: false,
  sway: 0, // はちまき・ちょんまげの遅れ
  lift: 0, // 頭の飾りの浮き上がり
  tilt: 0, // 頭の飾りの傾き
  mage: 1, // ちょんまげの長さ
  press: 1, // 飾りが上から押されてつぶれる度合い
  belt: 1, // 腹巻きの高さ
  wind: 0, // はちまきが流れる向き
  flow: 1, // はちまきの長さ
  flap: 0, // はちまきの波の強さ
  phase: 0, // はちまきの波の進み
  slung: false, // 笠を背中へ下ろしているか(頭の上に手や荷物があるとき)
  pack: 0, // 背中の包みの上下
  lobe: 0, // リボンの羽の開き(+で上へ)
};

// ---- 顔 ----
type EyeKind = 'open' | 'arc' | 'line' | 'cross' | 'squeeze' | 'spiral';
type MouthKind = 'smile' | 'grin' | 'flat' | 'frown' | 'open' | 'teeth' | 'wave' | 'oh' | 'smirk' | 'tongue' | 'yell';
const F = {
  eye: 'open' as EyeKind,
  open0: 1,
  open1: 1,
  slant: 0, // まぶたの傾き。+ で内側が下がる(怒り)
  low: 0, // 下まぶた
  px: 0,
  py: 0,
  pr: 1,
  browA: 0, // + で外側が上がる
  browY: 0,
  browD: 0, // 奥の眉だけ持ち上げる(したり顔)
  browW: 1,
  mouth: 'smile' as MouthKind,
  mo: 0.5, // 口の開き
  ms: 1, // 口の大きさ
  tear: 0,
  sweat: 0,
  sweatBack: false, // 前に壁や荷物があるので、汗は後ろへだけ飛ばす
  steam: 0,
  gloom: 0, // 額の縦線
  bubble: 0, // 鼻ちょうちん
  vein: 0, // 怒りのしるし
};

function drawEye(x: number, y: number, rx: number, ry: number, open: number, inner: 1 | -1): void {
  if (K.droop) {
    // たれ目。目ごと外側へ傾ける
    c.save();
    c.translate(x, y);
    c.rotate(-K.droop * inner);
    eyeAt(0, 0, rx, ry, open, inner);
    c.restore();
  } else eyeAt(x, y, rx, ry, open, inner);
}
function eyeAt(x: number, y: number, rx: number, ry: number, open: number, inner: 1 | -1): void {
  const lid = mix(S.base, S.dark, 0.35);
  if (F.eye !== 'open') {
    c.lineWidth = 1.7;
    c.strokeStyle = PAL.ink;
    c.beginPath();
    if (F.eye === 'arc') {
      c.moveTo(x - rx * 0.86, y + ry * 0.28);
      c.quadraticCurveTo(x, y - ry * 0.95, x + rx * 0.86, y + ry * 0.28);
    } else if (F.eye === 'line') {
      c.moveTo(x - rx * 0.86, y);
      c.quadraticCurveTo(x, y + ry * 0.55, x + rx * 0.86, y);
    } else if (F.eye === 'cross') {
      const k = Math.min(rx, ry) * 0.66;
      c.lineWidth = 2.1;
      c.moveTo(x - k, y - k);
      c.lineTo(x + k, y + k);
      c.moveTo(x + k, y - k);
      c.lineTo(x - k, y + k);
    } else if (F.eye === 'squeeze') {
      // > <
      c.lineWidth = 1.9;
      c.moveTo(x - inner * rx * 0.72, y - ry * 0.42);
      c.lineTo(x + inner * rx * 0.56, y + ry * 0.04);
      c.lineTo(x - inner * rx * 0.72, y + ry * 0.5);
    } else {
      // 目が回る
      c.fillStyle = PAL.white;
      c.ellipse(x, y, rx, ry, 0, 0, TAU);
      c.fill();
      c.beginPath();
      for (let i = 0; i <= 26; i++) {
        const a = i * 0.52 - spin * inner;
        const r = 0.05 + i / 30;
        c.lineTo(x + cos(a) * r * rx * inner, y + sin(a) * r * ry);
      }
      c.lineWidth = 1.15;
    }
    c.stroke();
    return;
  }
  c.fillStyle = PAL.white;
  oval(x, y, rx, ry);
  c.fill();
  const prx = rx * 0.56 * F.pr;
  const pry = ry * 0.6 * F.pr;
  const px = x + F.px * (rx - prx) * 0.92;
  const py = y + F.py * (ry - pry) * 0.86;
  c.fillStyle = PAL.ink;
  oval(px, py, prx, pry);
  c.fill();
  c.fillStyle = PAL.white;
  oval(px + pen.lx * prx * 0.62, py + pen.ly * pry * 0.5, prx * 0.38, pry * 0.34);
  c.fill();
  if (who === NASAKE) {
    // うるんだ下の光と、目じりのまつげ
    oval(px - pen.lx * prx * 0.3, py + pry * 0.5, prx * 0.42, pry * 0.2);
    c.fill();
    c.strokeStyle = PAL.ink;
    c.lineWidth = 1.3;
    c.beginPath();
    c.ellipse(x, y, rx, ry, 0, inner > 0 ? Math.PI * 0.95 : -Math.PI * 0.36, inner > 0 ? Math.PI * 1.36 : Math.PI * 0.05);
    c.moveTo(x - inner * rx * 0.96, y - 0.4);
    c.lineTo(x - inner * (rx + 1.2), y - 1.1);
    c.stroke();
  }
  if (open < 0.98) {
    // まぶた。楕円の上側を弦で切った形
    const k = clamp(1 - 2 * open, -1, 1);
    const s = F.slant * 0.45 * inner;
    const kl = clamp(k - s, -0.999, 0.999);
    const kr = clamp(k + s, -0.999, 0.999);
    const a0 = Math.PI - Math.asin(kl);
    const a1 = TAU + Math.asin(kr);
    c.beginPath();
    c.ellipse(x, y, rx + 0.35, ry + 0.35, 0, a0, a1);
    c.closePath();
    c.fillStyle = lid;
    c.fill();
    c.beginPath();
    c.moveTo(x + cos(a0) * (rx - 0.25), y + sin(a0) * ry);
    c.lineTo(x + cos(a1) * (rx - 0.25), y + sin(a1) * ry);
    c.lineWidth = 1.4;
    c.strokeStyle = PAL.ink;
    c.stroke();
  }
  if (F.low > 0) {
    const k = clamp(1 - 2 * F.low, -0.999, 0.999);
    const a0 = Math.asin(k);
    c.beginPath();
    c.ellipse(x, y, rx + 0.35, ry + 0.35, 0, a0, Math.PI - a0);
    c.closePath();
    c.fillStyle = lid;
    c.fill();
  }
}

function drawMouth(x: number, y: number, s: number): void {
  c.strokeStyle = PAL.ink;
  c.lineWidth = 1.5;
  const m = F.mo;
  c.beginPath();
  switch (F.mouth) {
    case 'smile':
      c.moveTo(x - 2.6 * s, y - 0.5);
      c.quadraticCurveTo(x, y + 2.2 * s, x + 2.8 * s, y - 0.9);
      c.stroke();
      return;
    case 'flat':
      c.moveTo(x - 2.1 * s, y + 0.2);
      c.quadraticCurveTo(x, y - 0.3, x + 2.1 * s, y + 0.2);
      c.stroke();
      return;
    case 'frown':
      c.moveTo(x - 2.8 * s, y + 1.4);
      c.quadraticCurveTo(x, y - 2.2 * s, x + 2.8 * s, y + 1.4);
      c.stroke();
      return;
    case 'smirk':
      c.moveTo(x - 2.4 * s, y + 0.5);
      c.quadraticCurveTo(x + 0.8 * s, y + 1.8, x + 3.2 * s, y - 1.6);
      c.stroke();
      return;
    case 'wave':
      c.moveTo(x - 3.6 * s, y);
      c.quadraticCurveTo(x - 2.4 * s, y - 2.2, x - 1.2 * s, y);
      c.quadraticCurveTo(x, y + 2.2, x + 1.2 * s, y);
      c.quadraticCurveTo(x + 2.4 * s, y - 2.2, x + 3.6 * s, y);
      c.stroke();
      return;
    case 'teeth': {
      // 食いしばった歯。口の形は少し台形で、角は丸い
      const w = 3.9 * s;
      const h = 2 * s;
      c.moveTo(x - w * 0.86, y - h);
      c.quadraticCurveTo(x, y - h * 0.62, x + w * 0.86, y - h);
      c.quadraticCurveTo(x + w * 1.16, y - h * 0.2, x + w, y + h * 0.8);
      c.quadraticCurveTo(x, y + h * 1.3, x - w, y + h * 0.8);
      c.quadraticCurveTo(x - w * 1.16, y - h * 0.2, x - w * 0.86, y - h);
      c.closePath();
      c.fillStyle = PAL.white;
      c.fill();
      c.lineWidth = 1.35;
      c.stroke();
      c.lineWidth = 0.6;
      c.strokeStyle = PAL.inkL;
      c.beginPath();
      c.moveTo(x - w, y + 0.05);
      c.quadraticCurveTo(x, y + h * 0.32, x + w, y + 0.05);
      for (let i = -1; i <= 1; i++) {
        c.moveTo(x + i * w * 0.5, y - h * 0.8);
        c.lineTo(x + i * w * 0.52, y + h * 0.95);
      }
      c.stroke();
      return;
    }
    case 'oh':
      c.ellipse(x, y, (1.4 + m * 0.7) * s, (1.3 + m * 1.9) * s, 0, 0, TAU);
      c.fillStyle = PAL.michiX;
      c.fill();
      c.lineWidth = 1;
      c.stroke();
      return;
    default: {
      // 開いた口。上は平ら、下は丸い
      const w = (F.mouth === 'yell' ? 3.2 : 3.6) * s;
      const h = (1.2 + m * 3.6) * s;
      c.moveTo(x - w, y - 1.1 * s);
      c.quadraticCurveTo(x, y - 0.4 * s, x + w, y - 1.3 * s);
      c.bezierCurveTo(x + w * 0.95, y + h * 0.9, x + w * 0.35, y + h, x, y + h);
      c.bezierCurveTo(x - w * 0.45, y + h, x - w * 0.95, y + h * 0.8, x - w, y - 1.1 * s);
      c.closePath();
      c.fillStyle = '#5a1024';
      c.fill();
      c.lineWidth = 0.9;
      c.stroke();
      // 舌
      c.beginPath();
      c.ellipse(x + 0.1 * s, y + h * 0.78, w * 0.56, h * 0.3, 0, 0, TAU);
      c.fillStyle = PAL.redL;
      c.fill();
      if (F.mouth === 'tongue') {
        c.beginPath();
        c.ellipse(x + 1.6 * s, y + h * 0.95, w * 0.42, h * 0.55, -0.3, 0, TAU);
        c.fillStyle = PAL.pink;
        c.fill();
      }
      return;
    }
  }
}

function drawBrow(x: number, y: number, len: number, a: number, w: number, inner: 1 | -1): void {
  // 内側が太く、外へ細くなる筆の形
  c.save();
  c.translate(x, y);
  c.rotate(a * inner);
  const h = w + 0.7;
  const l = (len + 0.35) * inner;
  c.beginPath();
  c.moveTo(l, -h * 0.34);
  c.quadraticCurveTo(l * 0.94, -h * 0.58, l * 0.74, -h * 0.66);
  c.quadraticCurveTo(-l * 0.1, -h * 0.86, -l, -0.42);
  c.quadraticCurveTo(-l * 1.06, 0.1, -l * 0.96, 0.28);
  c.quadraticCurveTo(0, h * 0.34, l * 0.86, h * 0.64);
  c.quadraticCurveTo(l * 1.02, h * 0.6, l, -h * 0.34);
  c.closePath();
  c.fillStyle = PAL.ink;
  c.fill();
  c.restore();
}

// ---- 1人分 ----
interface Skin {
  base: string;
  dark: string;
  light: string;
  deep: string;
  cloth: string; // はちまき・元結
  clothD: string;
  belt: string; // 腹巻き
  beltD: string;
  beltP: string;
}
// ほお。透かすと体の色と混ざって濁るので、影の上から塗り切る
const CHEEK = ['#ff9a4a', '#ff9470', '#f39a88', '#ff8fbe'];
// cloth は頭の飾り(タビは背中の包み)、belt は服
const SKINS: [Skin, Skin, Skin, Skin] = [
  { ...SEAT_COL[0], cloth: '#2f8a5c', clothD: '#17553f', belt: '#80492f', beltD: '#4f2a22', beltP: PAL.straw },
  { ...SEAT_COL[1], cloth: PAL.paperL, clothD: '#e6c9bd', belt: PAL.indigo, beltD: PAL.indigoD, beltP: PAL.paper },
  { ...SEAT_COL[2], cloth: PAL.gold, clothD: PAL.goldD, belt: PAL.gold, beltD: PAL.goldD, beltP: PAL.paperL },
  { ...SEAT_COL[3], cloth: '#e23a6e', clothD: '#9e1f50', belt: '#e23a6e', beltD: '#9e1f50', beltP: PAL.paperL },
];
/** 衣装の色違い。[はちまき・元結, その影, 腹巻き, その影, 腹巻きの柄]。Look.color の 0 は標準の色 */
const DYES: [string, string, string, string, string][] = [
  ['#ffc4d6', '#e58fae', '#a8305f', '#731f48', PAL.paperL],
  ['#d4ee8e', '#9cc452', '#2f7d4a', '#1c5236', PAL.paperL],
  ['#d9c2f7', '#a98bd6', PAL.purple, PAL.purpleD, PAL.goldL],
  [PAL.gold, PAL.goldD, PAL.redD, '#6d1020', PAL.goldL],
  ['#4a3d52', PAL.ink, PAL.paperL, '#cbb9ae', PAL.ink],
];
const dyed = new Map<number, Skin>();
function skinOf(i: Seat, color: number): Skin {
  if (!color) return SKINS[i];
  const key = i + color * 4;
  let v = dyed.get(key);
  if (!v) {
    const d = DYES[(color - 1) % DYES.length];
    v = { ...SKINS[i], cloth: d[0], clothD: d[1], belt: d[2], beltD: d[3], beltP: d[4] };
    dyed.set(key, v);
  }
  return v;
}
let S: Skin = SKINS[MICHI];

// 足。原点が足の裏の中央。いちばん外の形は台紙の縁に使う
const SOCK = 'M-3.5,-0.9 C-3.8,-4 -2.6,-5.8 -0.4,-5.8 C1,-5.8 1.6,-4.7 3,-4.4 C5,-4 5.9,-2.8 5.6,-0.9Z';
const SOCK_SOLE = 'M-3.5,-1.5 L5.6,-1.5 Q6.1,0 4.8,0 L-3,0 Q-4,0 -3.5,-1.5Z';
const SOCK_ALL = 'M-3.7,-0.7 C-3.8,-4 -2.6,-5.8 -0.4,-5.8 C1,-5.8 1.6,-4.7 3,-4.4 C5,-4 6,-2.8 5.7,-0.7 Q5.5,0 4.8,0 L-3,0 Q-3.6,0 -3.7,-0.7Z';
const BARE = 'M-3.4,-3.2 C-3.8,-6.4 -1.8,-7.6 0.4,-7.2 C2,-6.4 5.2,-6.6 5.4,-4.4 L5.2,-3Z';
const GETA = 'M-4.6,-3.6 L6.4,-3.6 L6.2,-1.9 L-4.4,-1.9Z';
const GETA_TEETH = 'M-2.9,-2.6 h2 v2.6 h-2Z M2.5,-2.6 h2 v2.6 h-2Z';
const GETA_ALL = 'M-4.6,-3.6 L-3.5,-3.6 C-3.8,-6.4 -1.8,-7.6 0.4,-7.2 C2,-6.4 5.2,-6.6 5.4,-3.6 L6.4,-3.6 L6.2,-1.9 L4.5,-1.9 L4.5,0 L2.5,0 L2.5,-1.9 L-0.9,-1.9 L-0.9,0 L-2.9,0 L-2.9,-1.9 L-4.4,-1.9Z';
// 草鞋(わらじ)。はだしの下に、平たい藁の底
const BARE_LOW = 'M-3.4,-1.4 C-3.8,-4.8 -1.8,-6 0.4,-5.6 C2,-4.8 5.2,-5 5.4,-2.8 L5.2,-1.2Z';
const WARAJI = 'M-4.1,-2 L5.8,-2 Q6.8,-1 5.6,0 L-3.8,0 Q-4.9,-1 -4.1,-2Z';
const WARAJI_ALL = 'M-4.1,-2 L-3.5,-2 C-3.6,-4.8 -1.8,-6 0.4,-5.6 C2,-4.8 5.2,-5 5.4,-2.2 L5.8,-2 Q6.8,-1 5.6,0 L-3.8,0 Q-4.9,-1 -4.1,-2Z';
// ぽっくり。白い足袋に、厚い塗りの底
const PUFF_SOCK = 'M-3.7,-2.6 C-4.2,-6 -2.2,-7.2 0.4,-7 C3.2,-6.8 5.5,-5.6 5.3,-2.6Z';
const POKKURI = 'M-4.4,-3.2 L6,-3.2 L5,0 L-3.2,0Z';
const POKKURI_ALL = 'M-4.4,-3.2 L-3.8,-3.2 C-4.2,-6 -2.2,-7.2 0.4,-7 C3.2,-6.8 5.5,-5.6 5.4,-3.2 L6,-3.2 L5,0 L-3.2,0Z';
const FOOT_ALL = [WARAJI_ALL, SOCK_ALL, GETA_ALL, POKKURI_ALL];
function drawFoot(i: 0 | 1): void {
  const f = R.foot[i];
  const back = i === 1;
  c.save();
  c.translate(f[0], f[1]);
  c.rotate(f[2]);
  if (pen.edge > 0) flat(FOOT_ALL[who], '');
  else if (who === TABI) {
    flat(BARE_LOW, back ? S.dark : S.base);
    flat(WARAJI, back ? PAL.woodD : PAL.wood);
    line('M-2.6,-4.9 Q-0.4,-3.2 2.6,-1.8 M1.4,-5 Q1.8,-3 0.4,-1.8', back ? PAL.woodX : PAL.woodD, 1);
  } else if (who === NASAKE) {
    flat(PUFF_SOCK, back ? '#cdb6dc' : PAL.paperL);
    flat(POKKURI, back ? PAL.redD : PAL.red);
    line('M0.6,-6.8 Q2,-5.6 3.2,-3.4', S.clothD, 1.1);
  } else if (who === MICHI) {
    // 地下足袋。白い底
    flat(SOCK, back ? S.beltD : S.belt);
    flat(SOCK_SOLE, back ? mix(S.clothD, S.dark, 0.35) : S.clothD);
    if (fine) line('M3.4,-3.9 L3.7,-1.9', back ? PAL.nightX : S.beltD, 0.6); // 指の割れ目
  } else {
    // はだしに下駄
    flat(BARE, back ? S.dark : S.base);
    flat(GETA_TEETH, back ? PAL.woodX : PAL.woodD);
    flat(GETA, back ? PAL.woodD : PAL.wood);
    line('M0.4,-6.6 Q1.6,-5.8 2.6,-3.7', PAL.red, 1.1);
  }
  c.restore();
}
function drawLeg(i: 0 | 1): void {
  const f = R.foot[i];
  const hx = X(i ? 0.42 : -0.34, 0.12);
  const hy = Y(0.12);
  const ax = f[0] + sin(f[2]) * 4.6;
  const ay = f[1] - cos(f[2]) * 4.6;
  // ミチは股引き、タビは白い脚絆、あとの2人は素足
  const col = who === MICHI ? (i ? S.beltD : S.belt) : who === TABI ? (i ? '#c9a98c' : '#fff0d2') : i ? S.dark : S.base;
  const dk = who === MICHI ? S.beltD : who === TABI ? '#b98d63' : S.dark;
  limb(hx, hy, (hx + ax) / 2 + 1.2, (hy + ay) / 2, ax, ay, 6, col, dk);
  drawFoot(i);
}
/** 肩の位置。手前の腕を前へ伸ばすときは、口を隠さないように肩を前下へ回す */
const shoulder = [0, 0];
function setShoulder(i: 0 | 1): void {
  if (i) {
    shoulder[0] = X(0.8, K.arm[1]);
    shoulder[1] = Y(K.arm[1]);
    return;
  }
  const k = smooth((R.hand[0][0] - BX + 2) / 13) * smooth((R.hand[0][1] + 24) / 8);
  const v = K.arm[0] - 0.13 * k;
  shoulder[0] = X(-0.6 + 0.62 * k, v);
  shoulder[1] = Y(v);
}
function drawArm(i: 0 | 1): void {
  const h = R.hand[i];
  setShoulder(i);
  const sx = shoulder[0];
  const sy = shoulder[1];
  const dx = h[0] - sx;
  const dy = h[1] - sy;
  const d = Math.sqrt(dx * dx + dy * dy) || 1;
  const cx = (sx + h[0]) / 2 - (dy / d) * h[2];
  const cy = (sy + h[1]) / 2 + (dx / d) * h[2];
  const col = i ? mix(S.base, S.dark, 0.35) : mix(S.base, S.light, 0.35);
  const dk = i ? S.dark : mix(S.base, S.dark, 0.55);
  limb(sx, sy, cx, cy, h[0], h[1], 4.9, col, dk);
  // 手。腕の向きに合わせた親指つきのミトン
  let ux = h[0] - cx;
  let uy = h[1] - cy;
  const ul = Math.sqrt(ux * ux + uy * uy) || 1;
  ux /= ul;
  uy /= ul;
  const side = i ? 1 : -1; // 親指は体の内側・上へ向ける
  const tx = h[0] + ux * 0.6 + uy * side * -2.9;
  const ty = h[1] + uy * 0.6 - ux * side * -2.9;
  const hx = h[0] + ux * 0.7;
  const hy = h[1] + uy * 0.7;
  const ha = Math.atan2(uy, ux);
  if (pen.edge === 0) {
    c.fillStyle = dk;
    oval(tx, ty, 1.75, 1.55);
    c.fill();
    oval(hx, hy, 3.7, 3.35, ha);
    c.fill();
    c.fillStyle = col;
    oval(tx + pen.lx * 0.35, ty + pen.ly * 0.35, 1.3, 1.15);
    c.fill();
    oval(hx + pen.lx * 0.55, hy + pen.ly * 0.55, 3, 2.7, ha);
    c.fill();
  } else {
    oval(tx, ty, 1.75, 1.55);
    paint(col);
    oval(hx, hy, 3.7, 3.35, ha);
    paint(col);
  }
}

function armShadow(i: 0 | 1, col: string): void {
  const h = R.hand[i];
  setShoulder(i);
  const sx = shoulder[0] - pen.lx * 1.7;
  const sy = shoulder[1] - pen.ly * 1.7;
  const x1 = h[0] - pen.lx * 1.7;
  const y1 = h[1] - pen.ly * 1.7;
  const dx = x1 - sx;
  const dy = y1 - sy;
  const d = Math.sqrt(dx * dx + dy * dy) || 1;
  c.beginPath();
  tube(sx, sy, (sx + x1) / 2 - (dy / d) * h[2], (sy + y1) / 2 + (dx / d) * h[2], x1, y1, 2.7);
  c.fillStyle = col;
  c.fill();
}

/** はちまきの垂れ。速度の逆へ流れ、先へ行くほど遅れて波打つ */
function drawRibbon(x: number, y: number, a0: number, len: number, wave: number, spd: number, ph: number, col: string, dark: string): void {
  const n = 5;
  const pts: number[] = [x, y];
  let px = x;
  let py = y;
  for (let i = 1; i <= n; i++) {
    const a = a0 + wave * sin(ph - i * 0.95) * (0.35 + i * 0.22) + (spd * i) / n;
    px += (cos(a) * len) / n;
    py += (sin(a) * len) / n;
    pts.push(px, py);
  }
  const side = (i: number, s: number): [number, number] => {
    const a = Math.max(0, i - 1);
    const b = Math.min(n, i + 1);
    const dx = pts[b * 2] - pts[a * 2];
    const dy = pts[b * 2 + 1] - pts[a * 2 + 1];
    const d = Math.sqrt(dx * dx + dy * dy) || 1;
    const w = (1.3 + (i / n) * 1.25) * s;
    return [pts[i * 2] - (dy / d) * w, pts[i * 2 + 1] + (dx / d) * w];
  };
  const trace = (k0: number, k1: number): void => {
    begin();
    let q = side(0, k0);
    c.moveTo(q[0], q[1]);
    for (let i = 1; i < n; i++) {
      const a = side(i, k0);
      const b = side(i + 1, k0);
      c.quadraticCurveTo(a[0], a[1], (a[0] + b[0]) / 2, (a[1] + b[1]) / 2);
    }
    q = side(n, k0);
    c.lineTo(q[0], q[1]);
    // 先は燕の尾の形に切る
    const m = side(n - 1, (k0 + k1) / 2);
    c.lineTo((pts[n * 2] * 2 + m[0]) / 3, (pts[n * 2 + 1] * 2 + m[1]) / 3);
    q = side(n, k1);
    c.lineTo(q[0], q[1]);
    for (let i = n - 1; i > 0; i--) {
      const a = side(i, k1);
      const b = side(i - 1, k1);
      c.quadraticCurveTo(a[0], a[1], (a[0] + b[0]) / 2, (a[1] + b[1]) / 2);
    }
    q = side(0, k1);
    c.lineTo(q[0], q[1]);
    c.closePath();
  };
  trace(-1, 1);
  paint(col);
  if (pen.edge === 0) {
    trace(0.1, 1);
    c.fillStyle = dark;
    c.fill();
  }
}

/** ちょんまげ。根元→元結→先 の3つの節で、先ほど遅れて倒れる */
function drawMage(x: number, y: number, rot: number, sway: number, len: number, poke: boolean): void {
  c.save();
  c.translate(x, y);
  c.rotate(rot);
  if (poke) {
    oval(-0.6, 0, 3.4, 1.1);
    paint(PAL.nightX);
    c.translate(0, 2);
  } else flat('M-6.6,1.6 C-6,-2.4 -2.4,-3.2 0,-3.2 C2.6,-3.2 5,-1.6 5.6,1.4 Q0,-0.6 -6.6,1.6Z', PAL.ink); // 根元の髪
  c.translate(-0.8, -2.2);
  c.rotate(-0.25 + sway * 0.4);
  flat('M-2.3,0.6 L-1.7,-3.4 L1.7,-3.4 L2.3,0.6Z', PAL.ink);
  c.translate(0, -3.6);
  // 先。イチョウの葉のように広がって前へ倒れる
  c.save();
  c.rotate(0.95 + sway);
  c.scale(1, len);
  flat('M-1.5,0.4 C-2.4,-2.4 -3.7,-5 -3.2,-7.8 Q0.2,-9.6 3.2,-7.2 C3,-4.6 2.2,-2.2 1.6,0.4Z', PAL.ink);
  line('M-1.9,-2.6 Q-2.4,-5.2 -1.9,-7.2', PAL.inkL, 0.9);
  c.restore();
  deco('M-2.2,-1 h4.4 v2 h-4.4Z', S.cloth); // 元結
  c.restore();
}

/** タビの笠。頭にのせるときも、背中へ下ろすときも同じ絵。原点は頭のてっぺん */
const KASA = 'M-17.4,4.4 C-12.6,-1.4 -7.4,-6.8 -3.4,-9.4 Q0,-11.2 3.4,-9.4 C7.4,-6.8 12.6,-1.4 17.4,4.4 C11,7.2 5,7.2 0,7.2 C-5,7.2 -11,7.2 -17.4,4.4Z';
function kasa(): void {
  still('旅笠' + S.cloth, () => {
    solid(KASA, '#c58a4e', '#84502c', '#ecbf80', 2.8, 1.3);
    line('M-2.6,-8.6 Q-7.4,-2 -11,5.6 M-0.8,-9.4 Q-2.4,-2 -3.8,6.4 M1.2,-9.4 Q3,-2 4.4,6.4 M2.8,-8.6 Q7.6,-2 11.4,5.4', fade('#84502c', 0.8), 0.8);
    line('M-9.8,-3 Q0,0.6 9.8,-3', S.cloth, 2.2);
    line('M-16.6,4.5 Q0,9.2 16.6,4.5', PAL.woodX, 1.5);
    deco('M-3.6,-9 Q0,-11.6 3.6,-9 Q0,-7 -3.6,-9Z', PAL.woodD);
  });
}
function drawKasa(rot: number): void {
  c.save();
  if (R.slung) {
    c.translate(X(-1.25, 0.66), Y(0.66));
    c.rotate(rot - 1.12 + R.sway * 0.3);
    c.scale(0.86, 0.86);
  } else {
    c.translate(X(0.02, 1), Y(1) + 1.6 - R.lift);
    c.rotate(rot + R.tilt + R.sway * 0.35);
  }
  kasa();
  c.restore();
}
/** タビの包み。唐草の風呂敷で、結び目が2つの耳のように立つ */
function drawPack(rot: number): void {
  c.save();
  c.translate(X(-1.08, 0.34) - 2.4, Y(0.34) + R.pack);
  c.rotate(rot * 0.5 + R.sway * 0.5);
  still('包み' + S.cloth, () => {
    solid('M-0.6,-5.4 C-4,-6.4 -6.8,-9.8 -5.6,-11.4 C-3.8,-12.4 -0.8,-9.6 0.4,-6.8 C1.6,-9.4 4,-11.4 5.6,-10.2 C6.4,-8.6 4,-5.8 1.4,-5.2Z', S.cloth, S.clothD, '', 1.2);
    solid('M-7.6,0.4 C-8,-4.4 -4,-6.6 0,-6.6 C4.4,-6.6 7.6,-4.2 7.4,0.4 C7.2,5.4 3.8,7 0,7 C-4.4,7 -7.4,5.2 -7.6,0.4Z', S.cloth, S.clothD, mix(S.cloth, PAL.white, 0.35), 2.2, 1);
    line('M-5.6,1.6 q-0.4,-3.2 2,-3 q1.6,0.6 0.6,1.8 M-0.6,4.8 q2.8,0.4 2.8,-2 q-0.6,-1.6 -1.8,-0.6 M1,-3 q2.8,-0.8 3.4,1.2 q0,1.6 -1.4,1', fade(PAL.paperL, 0.85), 0.9);
  });
  c.restore();
}

/** ナサケのリボン。羽は1枚ずつ、動きに遅れて開いたり閉じたりする */
const LOBE = 'M-0.6,1.4 C1,-5 5.8,-12.4 11,-13.4 C15.4,-13.8 17.2,-7.4 15.8,-1 C14.8,3.8 7,4 -0.6,1.4Z';
const flipped = (d: string): string => d.replace(/(-?[\d.]+),/g, (_, n) => `${-n},`);
const LOBE_L = flipped(LOBE);
function drawBow(x: number, y: number, rot: number, k: number): void {
  c.save();
  c.translate(x, y);
  c.rotate(rot);
  c.scale(k, k);
  for (const sd of [-1, 1]) {
    c.save();
    c.rotate(sd * (-R.lobe * 0.3 + 0.04) + R.sway * 0.3);
    still((sd > 0 ? '羽右' : '羽左') + S.cloth, () => {
      solid(sd > 0 ? LOBE : LOBE_L, S.cloth, S.clothD, mix(S.cloth, PAL.white, 0.45), 2.4, 1.3);
      line(sd > 0 ? 'M2.4,-0.6 Q6,-3.6 9.4,-4.4 M2.6,0.4 Q6.4,0 9,0.6' : 'M-2.4,-0.6 Q-6,-3.6 -9.4,-4.4 M-2.6,0.4 Q-6.4,0 -9,0.6', S.clothD, 1);
      deco(sd > 0 ? 'M9.4,-10.6 a1.2,1.2 0 1 0 0.01,0Z M13.4,-7.4 a1.2,1.2 0 1 0 0.01,0Z M12.4,-2.8 a1.2,1.2 0 1 0 0.01,0Z' : 'M-9.4,-10.6 a1.2,1.2 0 1 0 0.01,0Z M-13.4,-7.4 a1.2,1.2 0 1 0 0.01,0Z M-12.4,-2.8 a1.2,1.2 0 1 0 0.01,0Z', PAL.paperL);
    });
    c.restore();
  }
  still('結び' + S.cloth, () => {
    solid('M-3.6,-1.6 C-3.6,-4.6 -1.8,-5 0,-5 C2,-5 3.6,-4.4 3.6,-1.4 C3.6,1.8 2,2.6 0,2.6 C-2,2.6 -3.6,1.6 -3.6,-1.6Z', S.cloth, S.clothD, mix(S.cloth, PAL.white, 0.45), 1.4, 0.9);
    line('M-1,-3.8 Q-1.6,-1.2 -1,1.4', S.clothD, 0.8);
  });
  c.restore();
}

/** 光の面と影の面。体の形をずらして、はみ出した所だけを塗る */
function shadeTorso(dark: string, light: string): void {
  const mx = X(0, 0.5) - 45;
  const my = Y(0.5) - 45;
  c.beginPath();
  c.rect(mx, my, 90, 90);
  bodyTo(pen.lx * 6, pen.ly * 4.6);
  c.fillStyle = dark;
  c.fill('evenodd');
  c.beginPath();
  c.rect(mx, my, 90, 90);
  bodyTo(-pen.lx * 2.5, -pen.ly * 1.15);
  c.fillStyle = light;
  c.fill('evenodd');
}
/** 服。丸い腹に沿って下へたわむ。ミチとタビは股まで、ヅレとナサケは帯 */
function beltPath(): void {
  const v1 = K.belt * R.belt;
  const v0 = (who === NASAKE ? 0.02 : 0.055) * R.belt;
  c.beginPath();
  c.moveTo(X(-1.15, v1), Y(v1) - 0.6);
  c.quadraticCurveTo(X(0.1, v1), Y(v1) + 3.6, X(1.15, v1), Y(v1) - 1);
  if (K.hem) {
    c.lineTo(X(1.15, -0.1), Y(-0.1));
    c.lineTo(X(-1.15, -0.1), Y(-0.1));
  } else {
    c.lineTo(X(1.15, v0), Y(v0) - 1);
    c.quadraticCurveTo(X(0.1, v0), Y(v0) + 3.4, X(-1.15, v0), Y(v0) - 0.6);
  }
  c.closePath();
}
/** 頭と体の中身(体の形で切り抜いて塗る) */
function drawTorso(rot: number): void {
  if (pen.edge > 0) {
    // 台紙は、ひとまわり大きい体を塗るだけでよい
    const g = pen.edge / 2;
    W += g;
    H += g * 2;
    BY += g;
    c.beginPath();
    bodyTo(0, 0);
    c.fillStyle = pen.edgeCol;
    c.fill();
    W -= g;
    H -= g * 2;
    BY -= g;
    return;
  }
  c.beginPath();
  bodyTo(0, 0);
  c.save();
  c.fillStyle = S.base;
  c.fill();
  c.clip();
  const shade = fade(S.deep, 0.34);
  shadeTorso(shade, fade(S.light, 0.85));
  c.save();
  beltPath();
  c.fillStyle = S.belt;
  c.fill();
  if (fine) {
    c.save();
    c.translate(BX + LN * 0.2, BY);
    c.fillStyle = pattern(c, K.cloth[0], fade(S.beltP, K.cloth[1]), K.cloth[2]);
    c.fill();
    c.restore();
  }
  c.clip();
  shadeTorso(fade(S.beltD, 0.52), fade(PAL.white, 0.3)); // 体の影の色を重ねると濁るので、布の色で影をつける
  c.restore();
  const v1 = K.belt * R.belt;
  c.lineWidth = 1.3;
  c.strokeStyle = S.beltD;
  c.beginPath();
  c.moveTo(X(-1.15, v1), Y(v1) - 0.6);
  c.quadraticCurveTo(X(0.1, v1), Y(v1) + 3.6, X(1.15, v1), Y(v1) - 1);
  c.stroke();
  if (who === TABI) {
    // 包みをしばる、たすき。口の下を通る
    for (const [w, col] of [[3.8, S.clothD], [2.4, S.cloth]] as const) {
      c.lineWidth = w;
      c.strokeStyle = col;
      c.beginPath();
      c.moveTo(X(-1.1, 0.33), Y(0.33));
      c.quadraticCurveTo(X(0.2, 0.2), Y(0.2) + 1, X(1.1, 0.05), Y(0.05));
      c.stroke();
    }
  }
  // 目玉と手前の腕が体に落とす影
  c.fillStyle = shade;
  if (F.eye === 'open') {
    c.save();
    c.translate(X(K.fu, K.fv), Y(K.fv));
    c.rotate(rot * 0.8);
    const sy = eyeTall();
    const [e0, e1, r0, r1, ry] = K.eye;
    oval(e0 - pen.lx * 1.2, -pen.ly * 1.1, r0, ry * sy, -K.droop);
    c.fill();
    oval(e1 - pen.lx * 1.2, -pen.ly * 1.1, r1, ry * sy, K.droop);
    c.fill();
    c.restore();
  }
  if (!F.gloom) {
    c.fillStyle = CHEEK[who];
    const [u0, v0, u1, w1, k] = K.cheek;
    oval(X(u0, v0), Y(v0), 2.2 * k, 1.36 * k);
    c.fill();
    oval(X(u1, w1), Y(w1), 1.7 * k, 1.2 * k);
    c.fill();
  }
  if (R.handFront[0]) armShadow(0, shade);
  if (R.handFront[1]) armShadow(1, shade);
  if (F.gloom) {
    // 青ざめ。額から垂れる縦じまの影
    c.fillStyle = fade(PAL.indigoD, 0.42);
    c.beginPath();
    c.moveTo(X(-1.1, 1.1), Y(1.1));
    c.lineTo(X(-1.1, 0.84), Y(0.84));
    for (let i = 0; i < 7; i++) {
      const u = -1 + i * 0.31;
      const v = 0.7 - (i % 2) * 0.07 - (i % 3) * 0.03;
      c.lineTo(X(u, 0.84), Y(0.84));
      c.lineTo(X(u, v), Y(v));
      c.lineTo(X(u + 0.15, v), Y(v));
      c.lineTo(X(u + 0.15, 0.84), Y(0.84));
    }
    c.lineTo(X(1.1, 0.84), Y(0.84));
    c.lineTo(X(1.1, 1.1), Y(1.1));
    c.closePath();
    c.fill();
  }
  c.restore();
}
const eyeTall = (): number => clamp(H / B.h, 0.72, 1.2);

function drawHachimaki(): void {
  const v0 = 0.775;
  const v1 = 0.895;
  const l0 = X(-wide(v0) - 0.035, v0);
  const r0 = X(wide(v0) + 0.035, v0);
  const l1 = X(-wide(v1) - 0.035, v1);
  const r1 = X(wide(v1) + 0.035, v1);
  const mid = (l0 + r0) / 2;
  if (pen.edge === 0) {
    c.beginPath();
    c.moveTo(l1, Y(v1) + 0.6);
    c.quadraticCurveTo(mid, Y(v1) + 2.6, r1 - 1.6, Y(v1) + 0.2);
    c.quadraticCurveTo(r1 + 0.4, Y(v1) - 0.1, r1 + 0.9, Y(v1) + 1.6);
    c.quadraticCurveTo(r0 + 0.5, Y((v0 + v1) / 2) + 0.4, r0, Y(v0) - 0.4);
    c.quadraticCurveTo(mid, Y(v0) + 3.4, l0, Y(v0) + 0.6);
    c.quadraticCurveTo(l1 - 1.2, Y((v0 + v1) / 2), l1, Y(v1) + 0.6);
    c.closePath();
    paint(S.cloth);
    // 下の折り返しの影
    c.beginPath();
    c.moveTo(l0, Y(v0) - 0.9);
    c.quadraticCurveTo(mid, Y(v0) + 2, r0, Y(v0) - 1.9);
    c.lineTo(r0, Y(v0) - 0.4);
    c.quadraticCurveTo(mid, Y(v0) + 3.4, l0, Y(v0) + 0.6);
    c.closePath();
    c.fillStyle = S.clothD;
    c.fill();
  } // 台紙の縁は、体の縁とほぼ重なるので結び目だけでよい
  // 結び目
  oval(l0 + 0.1, Y(0.83), 2, 2.6, 0.3);
  paint(S.cloth);
  if (pen.edge === 0) {
    oval(l0 + 0.1 - pen.lx * 0.7, Y(0.83) - pen.ly * 0.7, 1.2, 1.7, 0.3);
    c.fillStyle = S.clothD;
    c.fill();
  }
}

function drawFaceParts(rot: number): void {
  c.save();
  c.translate(X(K.fu, K.fv), Y(K.fv));
  c.rotate(rot * 0.8);
  const sy = eyeTall();
  const [e0, e1, r0, r1, er] = K.eye;
  const ry = er * sy;
  drawEye(e0, 0, r0, ry, F.open0, 1);
  drawEye(e1, 0, r1, ry, F.open1, -1);
  const [bl, bw, bup, bx] = K.brow;
  const by = -ry - 0.4 + bup + F.browY;
  drawBrow(e0 - 0.3, by, bl, F.browA, bw * F.browW, 1);
  drawBrow(e1 + bx, by - F.browD, Math.round(bl * 9) / 10, F.browA - F.browD * 0.12, bw * F.browW, -1);
  drawMouth(0.9, ry + 2.6 * sy, K.mouth * F.ms);
  c.restore();
}

// ---- 頭の飾り ----
// 座標は頭のてっぺんが原点、x が前、y が下。おでこの線は y=+3〜+7、目の上は y=+7 あたり
let glowCv: HTMLCanvasElement | null = null;
whenLost(() => (glowCv = null));
/** 提灯の明かり。ぼかしは重いので1回だけ焼く */
function glow(): HTMLCanvasElement {
  glowCv ??= bake(64, 64, 2, (k) => {
    const g = k.createRadialGradient(32, 32, 8, 32, 32, 32);
    g.addColorStop(0, fade(PAL.glow, 0.7));
    g.addColorStop(0.45, fade(PAL.glow, 0.32));
    g.addColorStop(1, fade(PAL.glow, 0));
    k.fillStyle = g;
    k.fillRect(0, 0, 64, 64);
  });
  return glowCv;
}
/** 飾りごとの描き方。mage はヅレのちょんまげの扱い(back=後ろへ寝る poke=突き抜ける hide=隠れる) */
interface HatArt {
  mage: 'back' | 'poke' | 'hide';
  px?: number;
  py?: number;
  /** 全身より奥に描くもの(提灯の明かりなど) */
  pre?(t: number): void;
  draw(t: number, sway: number, p: HeroPose): void;
}
const MINI_MOOD: Partial<Record<HeroAct, MusubiMood>> = {
  jump: 'smug', fall: 'shock', push: 'angry', wall: 'shock', brace: 'angry', throw: 'laugh', cheer: 'laugh', sad: 'sad', panic: 'shock', dead: 'shock',
};
const HAT_ART: (HatArt | null)[] = [
  null,
  // 1 きつね面。頭の横にずらしてかぶる
  {
    mage: 'back',
    draw() {
      still('面', () => {
        line('M-10,3.5 Q0,-3 10.5,4', PAL.red, 1.3);
        c.save();
        c.translate(-3.4, -3.4);
        c.rotate(-0.3);
        solid('M-9,-3.4 C-9.6,-8 -9.2,-12 -8,-14.6 C-5.6,-13 -4,-10.8 -3,-8.4 Q0,-9.4 3,-8.4 C4,-10.8 5.6,-13 8,-14.6 C9.2,-12 9.6,-8 9,-3.4 C8.8,1 5.6,4 3.4,6.2 C2.2,8 1.2,9 0,9 C-1.2,9 -2.2,8 -3.4,6.2 C-5.6,4 -8.8,1 -9,-3.4Z', PAL.paperL, '#e3cfc4', PAL.white, 2, 0.7);
        deco('M-7.6,-12.4 C-6,-11 -5,-9.6 -4.4,-7.8 L-7.6,-5.8 C-8.2,-8 -8.2,-10.4 -7.6,-12.4Z M7.6,-12.4 C6,-11 5,-9.6 4.4,-7.8 L7.6,-5.8 C8.2,-8 8.2,-10.4 7.6,-12.4Z', PAL.red);
        line('M-6.4,-1.6 Q-4,-4.4 -1.8,-1 M6.4,-1.6 Q4,-4.4 1.8,-1', PAL.ink, 1.5);
        line('M-7.4,-3.4 Q-5,-6 -2.4,-4 M7.4,-3.4 Q5,-6 2.4,-4', PAL.red, 0.9);
        deco('M0,-7.4 Q1.5,-5.2 0,-3.2 Q-1.5,-5.2 0,-7.4Z', PAL.gold);
        deco('M-1.7,5.4 Q0,4.4 1.7,5.4 Q0.9,7.6 0,7.6 Q-0.9,7.6 -1.7,5.4Z', PAL.ink);
        line('M-7.2,1 L-4.4,1.9 M-6.2,3.4 L-3.8,3.5 M7.2,1 L4.4,1.9 M6.2,3.4 L3.8,3.5', PAL.red, 0.8);
        c.restore();
      });
    },
  },
  // 2 うめぼし。白いごはんを敷いて、頭ごとおむすびにする
  {
    mage: 'back',
    draw() {
      still('梅', () => {
        solid('M-13,3.4 C-14.6,1.6 -13.8,-0.8 -12,-1.2 C-12.4,-3.8 -9.8,-5.4 -8,-4.6 C-7,-6.8 -3.6,-7 -2.4,-5.4 L3,-5.4 C4.4,-7 7.6,-6.6 8.4,-4.6 C10.4,-5.2 12.6,-3.6 12.2,-1.2 C14.2,-0.8 15,1.8 13.2,3.4 C11.6,5.2 9.2,4.6 8.4,3.4 C6.8,5.4 3.8,5.2 2.8,3.6 C1.2,5.4 -1.8,5.4 -3,3.6 C-4.4,5.4 -7.4,5.2 -8.4,3.4 C-9.6,4.8 -11.8,4.8 -13,3.4Z', PAL.rice, '#d3bfb6', PAL.white, 2, 0.9);
        line('M-10.4,0.2 l1.8,1 M-6.4,1.6 l2,-0.4 M8.6,0.4 l1.8,-0.8 M4.6,1.8 l2,0.2', '#d3bfb6', 1);
        solid('M-9.8,-5 C-10.8,-11.4 -6,-15.8 -0.6,-14.8 C5,-16.2 10.6,-11.4 9.8,-5.2 C9.8,-1.2 5.4,0.8 0.2,0.4 C-5,0.8 -9.8,-1 -9.8,-5Z', PAL.ume, PAL.umeD, PAL.umeL, 3.2, 1.5);
        line('M-0.4,-13.2 C-1.6,-10.6 -0.8,-9 -1.8,-6.6 M2.6,-12.8 C5,-11.2 4.4,-8.4 6.2,-6 M-4,-12.2 C-6.6,-10.2 -5.4,-7.2 -7.2,-4.8 M-3.4,-4.4 C-1.6,-2.8 -2.2,-1.8 -3,-0.8 M2.6,-5.6 C4.2,-4 3.4,-2.4 4.2,-1.2', PAL.umeD, 1);
        deco('M-7.2,-10 C-6.6,-12.2 -5,-13.2 -3.6,-13.2 C-4.8,-12 -5.2,-10.8 -5.6,-9Z', fade(PAL.white, 0.8));
      });
    },
  },
  // 3 三度笠。前を下げて目深に
  {
    mage: 'poke',
    px: 0,
    py: -9.6,
    draw() {
      still('笠', () => {
        c.save();
        c.rotate(0.05);
        line('M-10,5 Q-10.4,12 -7.4,17.4', PAL.purpleD, 1.3);
        solid('M-21.5,5.6 C-17,-0.6 -11,-6.6 -4.6,-10 Q0,-11.8 4.6,-10 C11,-6.6 17,-0.6 21.5,5.6 C15,8.4 7,8.2 0,8.2 C-7,8.2 -15,8.4 -21.5,5.6Z', PAL.straw, PAL.strawD, PAL.strawL, 3.4, 1.4);
        line('M-3.4,-9 Q-9,-2 -14,6.4 M-1.4,-9.8 Q-4,-2 -6.2,7.2 M1.4,-9.8 Q3.4,-2 4.8,7.4 M3.4,-9 Q9,-2 13.4,6.6', fade(PAL.strawD, 0.9), 0.8);
        line('M-10.4,-4.8 Q0,-1.4 10.4,-4.8 M-15.6,0.4 Q0,4.4 15.6,0.4', fade(PAL.strawD, 0.75), 0.8);
        line('M-20.6,5.4 Q0,9.4 20.6,5.4', PAL.woodD, 1.3);
        deco('M-4.6,-9.6 Q0,-12.4 4.6,-9.6 Q0,-7.6 -4.6,-9.6Z', PAL.woodD);
        c.restore();
      });
    },
  },
  // 4 おなべ。行平鍋を逆さにかぶる
  {
    mage: 'poke',
    px: 0.4,
    py: -12.6,
    draw() {
      still('鍋', () => {
        solid('M-12,0 L-27,-4 Q-29.6,-4.4 -29.4,-1.8 Q-29.2,0.2 -27.4,0.6 L-12,4.2Z', PAL.wood, PAL.woodD, PAL.woodL, 1.5, 0.8);
        solid('M-16.6,-1.2 L-10,0.4 L-10,4.6 L-16.6,3Z', '#e8d9c0', '#a08c78', '', 1.1);
        solid('M-12.6,4 C-12.8,-2.6 -12.4,-6.4 -10.8,-9.2 C-9,-12.4 -5,-13.2 0,-13.2 C5,-13.2 9,-12.4 10.8,-9.2 C12.4,-6.4 12.8,-2.6 12.6,4Z', '#c3c9d6', '#7b84a0', PAL.white, 3.4, 1.7);
        deco('M-8.6,-1.4 a1.5,1.2 0 1 0 0.01,0Z M-3.4,-0.6 a1.5,1.2 0 1 0 0.01,0Z M2.2,-0.6 a1.5,1.2 0 1 0 0.01,0Z M-6,-5 a1.4,1.1 0 1 0 0.01,0Z M-0.6,-4.6 a1.4,1.1 0 1 0 0.01,0Z M5,-4.8 a1.4,1.1 0 1 0 0.01,0Z M2.4,-8.4 a1.2,0.9 0 1 0 0.01,0Z', '#aab2c4');
        deco('M-9.4,-5.4 C-9,-9 -6.6,-11.2 -3,-11.6 C-5.6,-9.8 -7,-7.6 -7.4,-4.8 C-8,-4.2 -9.2,-4.4 -9.4,-5.4Z', PAL.white);
        solid('M-13.8,1.6 L13.8,1.6 Q15,3.4 13.8,5.2 L-13.8,5.2 Q-15,3.4 -13.8,1.6Z', '#dfe4ec', '#8790a8', PAL.white, 1.4, 0.8);
      });
    },
  },
  // 5 ふろおけ。湯気と手ぬぐいとアヒル
  {
    mage: 'back',
    draw(t, sway) {
      const bob = sin(t * 2.6) * 0.6;
      if (pen.edge === 0) {
        for (let i = 0; i < 3; i++) {
          const q = (t * 0.45 + i / 3) % 1;
          c.strokeStyle = fade(PAL.white, 0.75 * sin(q * Math.PI));
          c.lineWidth = 1.5;
          c.beginPath();
          const x = -7 + i * 6.4;
          const y = -13 - q * 9;
          c.moveTo(x, y);
          c.quadraticCurveTo(x + 2.4, y - 2, x, y - 4);
          c.quadraticCurveTo(x - 2.4, y - 6, x, y - 8);
          c.stroke();
        }
      }
      // アヒル
      c.save();
      c.translate(3.4 - sway * 2, -13 + bob);
      c.rotate(sway * 0.3);
      still('家鴨', () => {
        solid('M-4.6,2.6 C-6.4,1 -6,-1.6 -4.6,-2.2 C-3.6,-1 -2,-0.8 -0.6,-1.2 C-1.4,-4.4 0.2,-6.6 2.6,-6.4 C5.2,-6.2 5.8,-3.4 4.6,-1.6 C5.4,1 4,3 1.6,3.2Z', '#ffd94a', '#e59a1f', '#fff0a0', 1.4, 0.7);
        deco('M4.8,-4.4 Q7.6,-4.6 7.4,-3.2 Q6.4,-2.4 4.8,-2.8Z', PAL.orange);
        deco('M3,-4.6 a0.8,0.8 0 1 0 0.01,0Z', PAL.ink);
      });
      c.restore();
      if (pen.edge === 0) {
        c.fillStyle = PAL.waterL;
        c.beginPath();
        c.ellipse(0, -11.6, 10.6, 2.2, sway * 0.06, 0, TAU);
        c.fill();
      }
      still('桶', () => {
        solid('M-12,-11.8 Q0,-8.4 12,-11.8 L10.2,2.6 Q0,5.6 -10.2,2.6Z', PAL.woodL, PAL.wood, '#f3c690', 3, 1.2);
        line('M-7.4,-10.4 L-6.4,3.6 M-2.6,-9.8 L-2.2,4.4 M2.6,-9.8 L2.2,4.4 M7.4,-10.4 L6.4,3.6', fade(PAL.woodD, 0.55), 0.7);
        line('M-11.6,-7.4 Q0,-3.8 11.6,-7.4 M-10.8,-0.8 Q0,2.4 10.8,-0.8', PAL.woodD, 1.5);
        line('M-11.6,-7.8 Q0,-4.2 11.6,-7.8 M-10.8,-1.2 Q0,2 10.8,-1.2', PAL.gold, 0.7);
        // 手ぬぐい
        solid('M-11.6,-12.6 L-4.6,-10.6 L-4.8,-1.6 Q-8,-1.2 -10.8,-3Z', PAL.paperL, '#d9cdd6', PAL.white, 1.3, 0.6);
        line('M-11,-5.6 L-5,-4 M-10.8,-4.2 L-5,-2.7', PAL.indigoL, 0.8);
      });
    },
  },
  // 6 いか焼き。足が顔のまわりに垂れる
  {
    mage: 'back',
    draw(t, sway) {
      const base = '#d98443';
      const dark = '#9c4a2c';
      const light = '#f7b878';
      const legs = [-11, -8, 12.4, 10, -4.6, 5.4];
      for (let i = 0; i < 6; i++) {
        const x = legs[i];
        const l = i < 2 ? 11.5 - i * 2.6 : i < 4 ? 10 - (i & 1) * 4 : 4.6;
        const w = sin(t * 3.2 + i * 1.3) * 1.3 - sway * 4;
        limb(x * 0.86, 0, x * 1.16, l * 0.55, x + w + (x < 0 ? -1.4 : 1.4), 1 + l, 2.7, base, dark);
        if (pen.edge === 0) {
          c.fillStyle = light;
          oval(x + w + (x < 0 ? -1.2 : 1.2), 0.4 + l, 0.8, 0.8);
          c.fill();
        }
      }
      c.save();
      c.rotate(-0.08 - sway * 0.12);
      still('烏賊', () => {
        line('M2,-24 L-1,-31', PAL.woodL, 1.8, true); // 串
        solid('M-1.4,-25.4 C2,-22.6 8,-19 11.6,-13.4 C12.2,-11.4 9.4,-10.6 7,-11.4 C8.8,-6 9.6,-1.6 9.6,3.4 Q0,7 -9.6,3.4 C-9.6,-1.6 -9,-6 -7.4,-11.4 C-10,-10.4 -12.6,-11.4 -12,-13.4 C-9,-19 -5,-22.6 -1.4,-25.4Z', base, dark, light, 2.8, 1.3);
        line('M-7,-8.6 Q0,-5.8 7.4,-8.8 M-8.2,-4 Q0,-1 8.6,-4.2 M-8.8,0.6 Q0,3.8 9,0.4', dark, 1.5);
        line('M-5,-13.6 L-7.4,-15.2 M5,-13.8 L7.4,-15.4 M-0.6,-20.4 L-0.4,-13', fade(dark, 0.8), 0.9);
        deco('M-5.4,-11.2 C-5.8,-7 -6.6,-3 -7,0 C-6,-3 -4.6,-8 -4.4,-11.4Z', fade(PAL.white, 0.55));
      });
      c.restore();
    },
  },
  // 7 だるま。片目だけ入っている
  {
    mage: 'back',
    draw(t, sway) {
      c.save();
      c.rotate(sin(t * 2.3) * 0.07 - sway * 0.35);
      still('達磨', () => {
        solid('M0,-19.6 C6.8,-19.6 11,-15 11,-8.6 C11,-2 7.4,3 0,3 C-7.4,3 -11,-2 -11,-8.6 C-11,-15 -6.8,-19.6 0,-19.6Z', PAL.red, PAL.redD, PAL.redL, 3.2, 1.5);
        deco('M0.4,-16.4 C6,-16.6 8.6,-13 8,-9.4 C7.4,-5.6 4,-5 0.4,-5 C-3.2,-5 -6.6,-5.6 -7.2,-9.4 C-7.8,-13 -5.2,-16.6 0.4,-16.4Z', '#ffe3c4');
        deco('M-6.4,-12.6 C-5.4,-15.4 -2.6,-15.6 -0.6,-13.6 C-2.6,-13.8 -4.6,-13.4 -6.4,-12.6Z M7.2,-12.6 C6.2,-15.4 3.4,-15.6 1.4,-13.6 C3.4,-13.8 5.4,-13.4 7.2,-12.6Z', PAL.ink);
        deco('M-3,-12.9 a2.2,2.2 0 1 0 0.01,0Z M3.8,-12.9 a2.2,2.2 0 1 0 0.01,0Z', PAL.white);
        deco('M-2.8,-12 a1.35,1.35 0 1 0 0.01,0Z', PAL.ink);
        line('M-5.6,-6.6 Q-3,-8.4 -0.4,-7.2 M6.4,-6.6 Q3.8,-8.4 1.2,-7.2', PAL.ink, 1);
        line('M-1.2,-6.1 Q0.4,-6.9 2,-6.1', PAL.redD, 0.9);
        line('M-6.8,-2.6 Q-4.4,-0.6 -2.4,-2.4 M7.2,-2.6 Q4.8,-0.6 2.8,-2.4 M-1.4,-2.2 L1.8,-2.2 M0.2,-3.6 L0.2,0.6', PAL.goldL, 1);
      });
      c.restore();
    },
  },
  // 8 たこ焼き。かつお節がおどる
  {
    mage: 'back',
    draw(t) {
      limb(-9, -3, -14, -5, -14.4, -9.6 + sin(t * 3) * 0.8, 3.2, PAL.redL, PAL.redD);
      still('蛸玉', () => {
        solid('M-11.4,-4.4 C-11.4,-11.4 -6.4,-15.6 0,-15.6 C6.4,-15.6 11.4,-11.4 11.4,-4.4 C11.4,1.4 6.6,4 0,4 C-6.6,4 -11.4,1.4 -11.4,-4.4Z', '#e8a24c', '#b2602a', '#ffd38a', 3, 1.3);
        solid('M-10.6,-7 C-9.6,-12.8 -5.4,-16 0.2,-16 C5.8,-16 10,-12.6 10.8,-7 C10.6,-4.2 8.8,-4.6 8.2,-6.6 C7.4,-3 5,-2.4 4.4,-5.6 C3.4,-1.6 0.4,-1.4 -0.2,-5 C-1.6,-2.4 -4,-2.6 -4.4,-6 C-5.4,-3.2 -7.6,-3.4 -8,-6 C-9,-4.4 -10.6,-4.8 -10.6,-7Z', '#6e2f1f', '#451a1a', '#a85a35', 1.6, 0.8);
        line('M-7.4,-9.4 L-3.6,-13 L-1.2,-8.2 L2.4,-13.4 L4.6,-8 L7.6,-11.4', '#fff3d2', 1.5);
        deco('M-5.4,-7.4 h1.3 v1.3 h-1.3Z M-1.8,-11.6 h1.2 v1.2 h-1.2Z M3,-9.6 h1.3 v1.3 h-1.3Z M6.2,-7.8 h1.2 v1.2 h-1.2Z M0.6,-6.6 h1.2 v1.2 h-1.2Z', PAL.leafL);
        line('M6,-11 L11,-21', PAL.woodL, 1.3, true); // 楊枝
      });
      for (let i = 0; i < 3; i++) {
        const a = sin(t * 5 + i * 2.1) * 0.35;
        c.save();
        c.translate(-5 + i * 4.6, -14.6 + abs(i - 1) * 1.2);
        c.rotate(-0.5 + i * 0.5 + a);
        still('節', () => {
          solid('M-1.4,0 C-2.6,-2.6 0.6,-3.6 -0.8,-6.6 C1.4,-6 2.6,-4.4 1.6,-2.6 C1.2,-1.6 1.8,-0.8 1.4,0Z', '#e9b48c', '#b9764f', '', 0.8);
        });
        c.restore();
      }
    },
  },
  // 9 かっぱの皿
  {
    mage: 'poke',
    px: 0,
    py: -3.4,
    draw(t, sway) {
      const w = sin(t * 2) * 0.25 - sway * 0.8;
      c.save();
      c.transform(1, 0, w * 0.12, 1, 0, 0);
      still('草', () => {
        solid('M-10.6,-3.4 Q0,-6.6 10.8,-3.4 C12.8,-0.6 14,2.4 14.8,6 L11.4,4.6 L11,8.4 L8,4.8 L6.6,8 L4,4.6 L1.6,7.2 L-0.8,4.4 L-3.6,7.4 L-5.6,4.6 L-8,8.6 L-10,4.8 L-13.8,7.4 C-13.4,3 -12.4,-0.4 -10.6,-3.4Z', '#3f8f3c', '#22603a', '#86c94a', 2, 0.9);
        line('M-8,-1.6 L-10.4,3.6 M-3.6,-1 L-4.6,3.4 M1,-0.8 L1,3.2 M5.6,-1.2 L7.4,3.6 M9,-1.8 L12,3', '#22603a', 0.8);
      });
      c.restore();
      still('皿', () => {
        solid('M-9,-4.4 C-9,-7 9.2,-7 9.2,-4.4 C9.2,-1.2 5,0.4 0,0.4 C-5,0.4 -9,-1.2 -9,-4.4Z', '#ffe9a8', '#e0b05a', PAL.paperL, 1.6, 0.7);
        deco('M-6.8,-4.6 C-6.8,-6.2 7,-6.2 7,-4.6 C7,-3 3.8,-2.4 0,-2.4 C-3.8,-2.4 -6.8,-3 -6.8,-4.6Z', PAL.water);
        deco('M-5.2,-4.9 C-4.6,-5.8 -1,-6 0.6,-5.7 C-0.4,-5 -3.8,-4.6 -5.2,-4.9Z', PAL.white);
      });
    },
  },
  // 10 かぶと。ちょんまげは昔どおり、てっぺんの穴から出す
  {
    mage: 'poke',
    px: 0,
    py: -13.6,
    draw() {
      still('兜', () => {
        solid('M-10,-2 L-13,-2.4 C-15,2 -18,6 -20.6,9.6 C-17,12.4 -13,13 -9.6,12 L-8,3Z', PAL.indigo, PAL.indigoD, PAL.indigoL, 1.8, 0.9);
        line('M-14,1.4 L-8.6,4 M-16.4,4.8 L-9,8 M-18.6,8 L-9.4,11', PAL.redL, 1.2);
        solid('M-12.4,4.4 C-13,-7 -7.6,-14 0,-14 C7.6,-14 13,-7 12.8,4.4Z', PAL.indigoD, PAL.nightX, PAL.indigo, 3, 1.4);
        line('M-3.4,-13 C-6.6,-8 -7.6,-3 -7.6,3 M0,-13.6 L0,3 M3.4,-13 C6.6,-8 7.8,-3 7.8,3', PAL.gold, 0.8);
        solid('M-13.2,2 Q0,-2 13.6,2 Q15.6,3.8 15.8,6.4 Q0,2.4 -13.6,5.8Z', PAL.gold, PAL.goldD, PAL.goldL, 1.5, 0.8);
        // 三日月の前立て
        c.save();
        c.translate(1.4, -1.6);
        solid('M-14.6,-15.6 C-13.4,-6.4 -7,-1 0,-1 C7,-1 13.4,-6.4 14.6,-15.6 C16.4,-5.6 10,3.4 0,3.4 C-10,3.4 -16.4,-5.6 -14.6,-15.6Z', '#ffcf4a', PAL.goldD, '#fff2b0', 1.6, 0.9);
        inlay('M0,-3.4 a3,3 0 1 0 0.01,0Z', PAL.red, PAL.redD, PAL.redL, 1, 0.6);
        c.restore();
      });
    },
  },
  // 11 ざぶとん。5枚重ねが遅れて揺れる
  {
    mage: 'back',
    draw(t, sway) {
      const cols = [PAL.purple, PAL.red, PAL.leaf, PAL.gold, PAL.indigoL];
      const dk = [PAL.purpleD, PAL.redD, PAL.leafD, PAL.goldD, PAL.indigoD];
      const lt = [PAL.purpleL, PAL.redL, PAL.leafL, PAL.goldL, PAL.sky];
      for (let i = 0; i < 5; i++) {
        c.save();
        const lag = -sway * i * 1.3 + sin(t * 2.4 - i * 0.5) * i * 0.32;
        c.translate(lag, 2 - i * 4.5);
        c.rotate((i & 1 ? 0.03 : -0.03) - sway * 0.05 * i);
        still('座' + i, () => {
          solid('M-12.4,1.2 Q-14.4,-1.6 -12.4,-4.4 Q0,-6.2 12.4,-4.4 Q14.4,-1.6 12.4,1.2 Q0,2.6 -12.4,1.2Z', cols[i], dk[i], lt[i], 1.7, 0.9);
          if (i === 4) line('M-1.6,-5.4 L1.6,-3 M1.6,-5.4 L-1.6,-3', PAL.paperL, 1);
        });
        c.restore();
      }
    },
  },
  // 12 かき氷。頭がキーンとする
  {
    mage: 'back',
    draw(t) {
      still('氷', () => {
        solid('M3.8,-12.61 L10.4,-25.61 L12.8,-24.39 L6.2,-11.39Z', PAL.paperL, '#d8c3bd', '', 0.9);
        deco('M5.15,-15.29 L5.92,-16.8 L8.78,-16.47 L8.01,-14.96Z M6.74,-18.41 L7.51,-19.92 L10.37,-19.59 L9.6,-18.08Z M8.32,-21.53 L9.09,-23.04 L11.95,-22.71 L11.18,-21.2Z', PAL.red);
        solid('M-12.4,2 C-14,-1.6 -11.6,-4.4 -10.4,-5.4 C-10.8,-9 -8,-11 -6.4,-11.4 C-6,-15.4 -2.6,-17.8 0.4,-17.6 C3.8,-17.6 6.4,-15 6.8,-11.6 C9.4,-10.6 10.8,-8 10.4,-5.4 C12.6,-4 13.8,-1.2 12.4,2 Q0,6.4 -12.4,2Z', '#eefaff', '#a9cfe8', PAL.white, 3, 1.4);
        deco('M-6.8,-10.8 C-6,-15.2 -2.8,-17.4 0.4,-17.4 C3.6,-17.4 6.2,-15 6.7,-11.4 C8.8,-9.6 8.4,-6.6 6.6,-6.8 C5.6,-5 4.2,-5.6 3.8,-7.4 C2.8,-3 -0.2,-3.4 -0.6,-7 C-2,-4.6 -4.4,-5 -4.4,-7.8 C-6.6,-6.4 -8.2,-8.4 -6.8,-10.8Z', PAL.redL);
        deco('M-5.4,-11.4 C-4.6,-14.6 -2.4,-16 -0.4,-16 C-2,-14.6 -3.4,-12.8 -3.6,-10.6Z', fade(PAL.white, 0.7));
        line('M-9.4,-2.4 l1.6,1.2 M-4.6,-1 l1.4,1.4 M2.4,-0.6 l1.8,-0.8 M7.4,-2.6 l1.4,0.8', '#a9cfe8', 1);
      });
      if (pen.edge === 0) {
        // きらっ
        const q = (t * 0.9) % 1;
        const k = Math.max(0, sin(q * Math.PI * 2)) * 2.4;
        c.fillStyle = PAL.white;
        c.beginPath();
        c.moveTo(-9, -14 - k * 1.4);
        c.quadraticCurveTo(-9, -14, -9 + k, -14);
        c.quadraticCurveTo(-9, -14, -9, -14 + k * 1.4);
        c.quadraticCurveTo(-9, -14, -9 - k, -14);
        c.quadraticCurveTo(-9, -14, -9, -14 - k * 1.4);
        c.fill();
      }
    },
  },
  // 13 まねきねこ
  {
    mage: 'back',
    draw(t, sway) {
      c.save();
      c.rotate(-sway * 0.18);
      still('猫', () => {
        solid('M-7.4,3 C-9.8,-1.6 -8.6,-7 -6,-9 L6,-9 C8.6,-7 9.8,-1.6 7.4,3Z', PAL.paperL, '#d7c6c2', PAL.white, 2.4, 0.9);
        solid('M-9,-13 C-9.6,-16.4 -9.2,-20 -8,-22.4 C-6,-21.6 -4.2,-20.4 -3,-19 Q0,-19.8 3,-19 C4.2,-20.4 6,-21.6 8,-22.4 C9.2,-20 9.6,-16.4 9,-13 C8.4,-8.8 4.6,-7.4 0,-7.4 C-4.6,-7.4 -8.4,-8.8 -9,-13Z', PAL.paperL, '#d7c6c2', PAL.white, 2.4, 0.9);
        deco('M-7.6,-20.4 C-6.4,-19.8 -5.4,-19 -4.8,-18.2 L-7.6,-16.4Z M7.6,-20.4 C6.4,-19.8 5.4,-19 4.8,-18.2 L7.6,-16.4Z', PAL.redL);
        deco('M-9,-13 C-9.4,-15.4 -9.2,-17 -8.8,-19 C-6.4,-18.6 -4.8,-16 -5.6,-13.6 C-6.6,-12.4 -8,-12.4 -9,-13Z', PAL.orange);
        line('M-5.4,-13.4 Q-3.8,-15.4 -2.2,-13.4 M2.4,-13.4 Q4,-15.4 5.6,-13.4', PAL.ink, 1.1);
        line('M-1.4,-11.2 Q-0.6,-10 0.1,-11.2 Q0.8,-10 1.6,-11.2', PAL.ink, 0.8);
        deco('M-0.8,-12.4 L1,-12.4 L0.1,-11.4Z', PAL.redL);
        line('M-6.6,-7.6 Q0,-4.8 6.6,-7.6', PAL.red, 1.9);
        inlay('M0,-7.4 a2.2,2.2 0 1 0 0.01,0Z', PAL.gold, PAL.goldD, PAL.goldL, 0.8, 0.5);
        inlay('M-6.4,-3.6 C-3,-4.8 0.4,-3.6 0.6,-0.6 C0.8,2.6 -3,3.6 -6,2.6Z', PAL.gold, PAL.goldD, PAL.goldL, 1.1, 0.6);
      });
      // 右手で招く
      c.translate(7.2, -1.4);
      c.rotate(0.12 + sin(t * 6) * 0.17);
      still('招', () => {
        solid('M-2.2,2.4 C-0.6,-2.4 0.4,-6.4 0.4,-10.6 C-0.2,-15.8 7.4,-16.6 7.6,-11.6 C7.6,-6.6 5.6,-0.4 2.4,3Z', PAL.paperL, '#d7c6c2', PAL.white, 1.8, 0.8);
        line('M2.6,-13.6 L2.8,-11.8 M5,-13.6 L4.9,-11.8', PAL.redL, 0.9);
      });
      c.restore();
    },
  },
  // 14 鏡もち
  {
    mage: 'back',
    draw(t, sway) {
      still('餅下', () => {
        flat('M-13,2 L13,2 L9.4,8.4 L5.6,3.6 L0,9.4 L-5.6,3.6 L-9.4,8.4Z', PAL.white);
        line('M-13,2 L-9.4,8.4 L-5.6,3.6 L0,9.4 L5.6,3.6 L9.4,8.4 L13,2', PAL.red, 1);
        solid('M-13,-1 C-13,-5.6 -7,-7 0,-7 C7,-7 13,-5.6 13,-1 C13,2.6 8,3.8 0,3.8 C-8,3.8 -13,2.6 -13,-1Z', PAL.paperL, '#dccbc4', PAL.white, 2.6, 1);
      });
      c.save();
      c.translate(-sway * 1.4, 0);
      still('餅上', () => {
        solid('M-9.8,-9.4 C-9.8,-13 -5.4,-14 0,-14 C5.4,-14 9.8,-13 9.8,-9.4 C9.8,-6.4 6,-5.4 0,-5.4 C-6,-5.4 -9.8,-6.4 -9.8,-9.4Z', PAL.paperL, '#dccbc4', PAL.white, 2.2, 0.9);
      });
      c.translate(-sway * 1.6, 0);
      c.rotate(sin(t * 2.2) * 0.05 - sway * 0.2);
      still('橙', () => {
        solid('M0,-21.4 C3.6,-21.4 5.6,-19.4 5.6,-16.8 C5.6,-14 3.4,-12.6 0,-12.6 C-3.4,-12.6 -5.6,-14 -5.6,-16.8 C-5.6,-19.4 -3.6,-21.4 0,-21.4Z', PAL.orange, '#c65a1c', '#ffc46b', 1.8, 1);
        solid('M0.4,-20.8 C2.4,-24.6 6.4,-25 9.2,-23.4 C7.2,-20.8 3.6,-19.6 0.4,-20.8Z', PAL.leaf, PAL.leafD, PAL.leafL, 1, 0.6);
      });
      c.restore();
    },
  },
  // 15 ちょうちん
  {
    mage: 'back',
    pre(t) {
      const r = 34 + 2.4 * sin(t * 3.4) * sin(t * 1.3);
      c.drawImage(glow(), -r, -10 - r, r * 2, r * 2);
    },
    draw(t, sway) {
      c.save();
      c.rotate(-sway * 0.3 + sin(t * 1.9) * 0.05);
      still('灯', () => {
        solid('M-5.6,-22 L5.6,-22 L5.6,-19 L-5.6,-19Z', PAL.ink, PAL.nightX, PAL.inkL, 1, 0.6);
        solid('M-6,0 L6,0 L6,3.4 L-6,3.4Z', PAL.ink, PAL.nightX, PAL.inkL, 1, 0.6);
        solid('M-5.4,-20 C-13.4,-17.6 -13.4,-2.4 -5.6,1 L5.6,1 C13.4,-2.4 13.4,-17.6 5.4,-20Z', PAL.redL, PAL.red, '#ff9f7c', 3.6, 1.4);
        deco('M0,-17.6 C5.8,-17.6 8.6,-13.8 8.6,-9.6 C8.6,-5.2 5.8,-1.4 0,-1.4 C-5.8,-1.4 -8.6,-5.2 -8.6,-9.6 C-8.6,-13.8 -5.8,-17.6 0,-17.6Z', fade(PAL.glow, 0.55));
        line('M-8.4,-17 Q0,-15.2 8.4,-17 M-10.6,-13.4 Q0,-11.2 10.6,-13.4 M-11.2,-9.4 Q0,-7 11.2,-9.4 M-10.4,-5.4 Q0,-3.2 10.4,-5.4 M-8,-1.6 Q0,0.2 8,-1.6', fade(PAL.redD, 0.55), 0.8);
        // おむすびの印
        deco('M0,-15.4 C1.6,-15.4 2.6,-14.2 3.6,-12.2 L6,-7.6 C7,-5.4 6,-4 3.8,-4 L-3.8,-4 C-6,-4 -7,-5.4 -6,-7.6 L-3.6,-12.2 C-2.6,-14.2 -1.6,-15.4 0,-15.4Z', PAL.ink);
        deco('M-2.2,-8.4 L2.2,-8.4 L2.2,-4 L-2.2,-4Z', PAL.redL);
      });
      c.restore();
    },
  },
  // 16 ししまい。頭をがぶり
  {
    mage: 'hide',
    draw(t, sway) {
      const bite = Math.max(0, sin(t * 3.1)) ** 6 * 3.2;
      // 緑の胴幕
      const w = sin(t * 3.4) * 1.4;
      c.save();
      c.transform(1, 0, 0.06 * w, 1, 0, 0);
      still('幕', () => {
        solid('M-10,-13 C-17,-13 -21,-6 -21.4,2 C-21.6,7 -23,10 -24.6,13 L-19.4,12 L-17.4,15.4 L-14.4,12.4 L-10.6,14 L-8,2Z', PAL.leafD, '#184a3a', PAL.leaf, 2.4, 1.1);
        line('M-17.6,-3 q2.6,-2.4 3.6,0.2 q0,2.2 -2,1.6 M-19,5 q2.6,-2.4 3.6,0.2 q0,2.2 -2,1.6 M-13.4,7.4 q2.4,-2 3,0.4', PAL.paperL, 1);
      });
      c.restore();
      c.save();
      c.translate(0, 2.6 - bite);
      c.rotate(-0.04 - bite * 0.03 - sway * 0.1);
      still('獅子', () => {
        // 耳
        solid('M-12.4,-13 C-17,-17 -17.4,-21 -15.6,-23 C-12.4,-22 -10,-19 -9,-15Z', PAL.redD, '#6d1020', PAL.red, 1.3, 0.8);
        solid('M12.4,-13 C17,-17 17.4,-21 15.6,-23 C12.4,-22 10,-19 9,-15Z', PAL.redD, '#6d1020', PAL.red, 1.3, 0.8);
        // 顔
        solid('M-13.4,3 C-15.4,-2 -15,-10 -12,-14.4 C-9,-18.6 -4,-19.8 0,-19.8 C4,-19.8 9,-18.6 12,-14.4 C15,-10 15.8,-2 14.4,3 Q0,-1 -13.4,3Z', PAL.red, PAL.redD, PAL.redL, 3.2, 1.5);
        // たてがみ
        solid('M-9,-16.4 C-9.6,-21 -5.6,-22 -4.4,-20.6 C-4,-24.4 0.4,-24.6 1,-21.4 C3,-24 6.6,-22.4 6,-19.6 C9,-20.6 10.4,-17.6 9,-15.6 Q0,-18.6 -9,-16.4Z', PAL.paperL, '#cfc3cf', PAL.white, 1.6, 0.8);
        // 目
        inlay('M-6.6,-14.4 C-2.6,-14.6 -1.6,-11.4 -2.6,-8.8 C-4.6,-6.8 -8.6,-6.8 -10,-9 C-10.6,-11.8 -9.4,-14.2 -6.6,-14.4Z M7,-14.4 C3,-14.6 2,-11.4 3,-8.8 C5,-6.8 9,-6.8 10.4,-9 C11,-11.8 9.8,-14.2 7,-14.4Z', PAL.gold, PAL.goldD, PAL.goldL, 1.2, 0.7);
        deco('M-5.8,-12.4 a2.1,2.1 0 1 0 0.01,0Z M6.4,-12.4 a2.1,2.1 0 1 0 0.01,0Z', PAL.ink);
        line('M-11,-13.6 Q-6.6,-17 -2,-13.4 M11.4,-13.6 Q7,-17 2.4,-13.4', PAL.ink, 1.8);
        // 鼻
        inlay('M-5,-3.6 C-5.4,-7.4 -2.4,-8.2 0.2,-8.2 C2.8,-8.2 5.8,-7.4 5.4,-3.6Z', PAL.redD, '#6d1020', PAL.red, 1.1, 0.7);
        deco('M-2.4,-5.8 a1,1 0 1 0 0.01,0Z M2.8,-5.8 a1,1 0 1 0 0.01,0Z', PAL.goldL);
        // 歯
        solid('M-12.8,-1.4 Q0,-5 13.8,-1.4 L14,4.2 Q0,0.6 -13,4.2Z', PAL.gold, PAL.goldD, PAL.goldL, 1.3, 0.8);
        line('M-8.8,-2.4 L-8.8,3 M-4.4,-3.1 L-4.4,2.3 M0.2,-3.2 L0.2,2 M4.8,-3.1 L4.8,2.3 M9.4,-2.4 L9.4,3', PAL.goldD, 0.9);
      });
      c.restore();
    },
  },
  // 17 金魚ばち。揺れると水面が傾く
  {
    mage: 'back',
    draw(t, sway) {
      const bowl = 'M-6.6,-21 C-14.6,-18 -15.4,-4 -8.4,1.6 Q0,5.4 8.4,1.6 C15.4,-4 14.6,-18 6.6,-21Z';
      if (pen.edge > 0) flat(bowl, '');
      else {
        c.save();
        c.clip(shape(bowl).p);
        c.fillStyle = '#d9f4fb';
        c.fillRect(-16, -24, 32, 30);
        const sl = clamp(sway * 5 + sin(t * 2.2) * 0.8, -5, 5);
        c.fillStyle = PAL.water;
        c.beginPath();
        c.moveTo(-16, -14 - sl);
        c.quadraticCurveTo(0, -14 + sin(t * 3) * 1.2, 16, -14 + sl);
        c.lineTo(16, 8);
        c.lineTo(-16, 8);
        c.fill();
        c.fillStyle = PAL.waterD;
        c.beginPath();
        c.moveTo(16, -10 + sl);
        c.quadraticCurveTo(10, 0, -8, 5);
        c.lineTo(16, 8);
        c.fill();
        // 水草と小石
        c.strokeStyle = PAL.leaf;
        c.lineWidth = 1.7;
        c.beginPath();
        c.moveTo(-7, 3);
        c.quadraticCurveTo(-10 + sin(t * 1.7) * 1.4, -3, -7 + sin(t * 1.7) * 2, -9);
        c.moveTo(-5, 3);
        c.quadraticCurveTo(-3 + sin(t * 1.7 + 1), 0, -5 + sin(t * 1.7 + 1) * 1.4, -4);
        c.stroke();
        c.fillStyle = PAL.paperD;
        for (let i = 0; i < 6; i++) {
          oval(-7.5 + i * 3, 3 + (i & 1) * 0.6, 1.7, 1.2);
          c.fill();
        }
        // 金魚
        const a = t * 1.5;
        const fx = sin(a) * 5.2;
        const fd = cos(a) >= 0 ? 1 : -1;
        c.translate(fx, -6.6 + sin(a * 2.3) * 1.6);
        c.scale(fd * Math.max(0.35, Math.min(1, abs(cos(a)) * 2.4)), 1);
        const tl = sin(t * 13) * 0.9;
        c.fillStyle = PAL.redL;
        c.beginPath();
        c.moveTo(-2.4, 0);
        c.quadraticCurveTo(-6.4, -4 + tl, -7.6, -2.6 + tl);
        c.quadraticCurveTo(-6, 0, -7.6, 3.2 + tl);
        c.quadraticCurveTo(-5.6, 3 + tl, -2.4, 0);
        c.fill();
        c.fillStyle = PAL.red;
        oval(0.4, 0, 4, 2.9);
        c.fill();
        c.fillStyle = PAL.white;
        oval(2.6, -0.8, 1.2, 1.2);
        c.fill();
        c.fillStyle = PAL.ink;
        oval(2.9, -0.8, 0.65, 0.65);
        c.fill();
        c.restore();
        c.lineWidth = 1;
        c.strokeStyle = PAL.waterL;
        c.stroke(shape(bowl).p);
        deco('M-10.4,-13 C-9.6,-16 -7.6,-18 -5.6,-18.8 C-7.6,-16 -8.4,-12 -8.2,-8.4 C-9.6,-8.6 -10.6,-10.6 -10.4,-13Z', fade(PAL.white, 0.8));
      }
      // ひらひらの口
      still('鉢口', () => solid('M-8.4,-19.6 C-10.4,-21.4 -9.4,-24 -7,-23.2 C-6,-25.4 -3,-25 -2.2,-23.6 C-1,-25.4 1.6,-25.4 2.6,-23.6 C3.8,-25.2 6.6,-25 7.2,-23.2 C9.6,-23.8 10.4,-21.2 8.4,-19.6 Q0,-17.8 -8.4,-19.6Z', '#8fd4f0', PAL.water, PAL.white, 1.2, 0.8));
    },
  },
  // 18 めで鯛。頭にかぶりついて離れない
  {
    mage: 'hide',
    draw(t, sway) {
      const fl = sin(t * 9) * (0.6 + 0.4 * sin(t * 1.3));
      c.save();
      c.rotate(-0.1 - sway * 0.2);
      // 尾
      c.save();
      c.translate(-1.6, -20);
      c.rotate(-0.25 + fl * 0.3);
      still('尾', () => {
        solid('M-2.6,2 C-3.6,-2.4 -8.4,-5 -11.4,-9.4 C-7,-10.4 -2.4,-9.4 0,-6 C2,-10 6,-12 10.6,-11.8 C8.6,-6.8 4,-3 2.8,2Z', PAL.redL, PAL.red, '#ffb09a', 1.8, 0.9);
        line('M-1.4,-1 L-6.6,-7.4 M1.4,-1 L6,-8.6', PAL.red, 0.8);
      });
      c.restore();
      // 背びれ・腹びれ
      still('背', () => solid('M-9.6,-2 C-14.6,-5 -15.6,-11 -12.6,-16.4 C-10.6,-16 -8,-17 -5.6,-18.6Z', PAL.red, PAL.redD, PAL.redL, 1.4, 0.8));
      c.save();
      c.translate(9.4, -6);
      c.rotate(fl * 0.22);
      still('腹', () => {
        solid('M-1,2 C3,1 6.4,-2.6 6.8,-6.6 C3.6,-6.4 0.4,-5 -1.6,-3Z', PAL.redL, PAL.red, '#ffb09a', 1, 0.6);
      });
      c.restore();
      // 体。大きく開けた口で、頭にかぶりつく
      still('鯛', () => {
        solid('M-12.4,5.4 C-14.6,-3 -12,-13.6 -3.8,-20 Q-1.4,-21.6 1,-20 C9.6,-14 14.4,-4 13,4.6 Q0.6,-4.6 -12.4,5.4Z', '#f0605a', PAL.red, '#ffab95', 3, 1.4);
        deco('M3,-18 C9,-13 12.8,-5 12.4,2.6 C9.4,0.4 7.4,-3 6.8,-7.4 C6.2,-12 4.8,-15.4 3,-18Z', fade('#ffe3d0', 0.8));
        line('M-9.4,-3.6 Q-1,-9.4 7.4,-4.6', PAL.redD, 1.1);
        line('M-5,-11 q1.6,1.6 3.2,0 q1.6,1.6 3.2,0 M-3.8,-14 q1.4,1.4 2.8,0 q1.4,1.4 2.8,0 M-2.6,-16.8 q1,1 2,0 q1,1 2,0', fade(PAL.redD, 0.7), 0.8);
        deco('M-6.4,-7 a3,3 0 1 0 0.01,0Z', PAL.white);
        deco('M-5.8,-5.8 a1.8,1.8 0 1 0 0.01,0Z', PAL.ink);
        deco('M-6.5,-5.6 a0.7,0.7 0 1 0 0.01,0Z', PAL.white);
        line('M-10,-8 Q-6.8,-10.8 -3.4,-8.4', PAL.redD, 1.2);
        solid('M-14.2,6.6 C-15.4,3.6 -13.6,1.8 -11.6,1.8 Q0.6,-6 12.4,1.2 C14.6,1.4 15.8,3.6 14.6,6 C13.4,7.8 11.4,7.2 10.6,5.6 Q0.4,-1.4 -10.2,6.2 C-11.2,8 -13.4,8.2 -14.2,6.6Z', '#ffc9b4', '#e98573', '#fff0e2', 1.5, 0.8);
      });
      c.restore();
    },
  },
  // 19 ちびムスビさま。乗っている人の気持ちにいちいち反応する
  {
    mage: 'back',
    draw(t, sway, p) {
      const mood = MINI_MOOD[p.act] ?? (t > 7 ? 'sleep' : 'normal');
      musubiPass(c, { x: 0, y: 3.4, size: 25, t, mood, tilt: -sway * 0.22, arms: p.act === 'fall' ? 1 : 0, talk: p.act === 'run' ? 0.5 : 0 }, pen.edge > 0 ? 'edge' : 'fill');
    },
  },
];

/** 頭の飾りの一覧。id 0 は素の姿 */
export const HATS: { id: number; name: string }[] = [
  '素の姿', 'きつね面', 'うめぼし', '三度笠', 'おなべ', 'ふろおけ', 'いか焼き', 'だるま', 'たこ焼き', 'かっぱの皿',
  'かぶと', 'ざぶとん五枚', 'かき氷', 'まねきねこ', '鏡もち', 'ちょうちん', 'ししまい', '金魚ばち', 'めで鯛', 'ちびムスビさま',
].map((name, id) => ({ id, name }));

const headRot = (): number => Math.atan2(LN + BD * 2, H);
function toHat(rot: number): void {
  const k = K.hat;
  c.translate(X(0, 1), Y(1) + 1 + K.hatY - R.lift);
  c.rotate(rot + R.tilt);
  if (R.press < 1) c.scale(1 + (1 - R.press) * 0.25, R.press);
  c.scale(k, k);
}
function drawHat(p: HeroPose, rot: number, art: HatArt): void {
  c.save();
  toHat(rot);
  art.draw(p.t, R.sway * (K.quick ? 0.6 : 0.8), p);
  c.restore();
  if (who === ZURE && art.mage === 'poke') drawMage(X(0, 1) + (art.px ?? 0), Y(1) + 1 - R.lift + (art.py ?? 0) * R.press, rot + R.tilt, R.sway, R.mage * 0.9, true);
}

const FUDA = ['', '反省中', '負け犬'];
/** おでこの札。前の回で足を引っ張った方が、次の結果まで貼られたままになる */
function drawFuda(n: number, rot: number, face: number): void {
  const v = K.fuda;
  c.save();
  c.translate(X(0.34, v), Y(v) - R.lift);
  c.rotate(rot * 0.5 + R.tilt + R.sway * 1.1 + 0.06);
  solid('M-4.9,-1 L4.7,-1.5 L5.2,15.6 Q0.2,16.6 -4.6,15.8Z', '#fff1c6', '#dcbf88', PAL.white, 1.8, 0.7);
  if (pen.edge === 0) {
    line('M-3.3,0.7 L3.3,0.4 M-3.1,14.1 L3.6,13.9', PAL.red, 0.8);
    c.scale(face, 1); // 左を向いても、字は読める向きに
    [...FUDA[n]].forEach((s, i) => text(c, s, 0.1, 3.4 + i * 4.1, { size: 4.6, align: 'center', base: 'middle', weight: 800, color: PAL.redD }));
  }
  c.restore();
}

function figure(p: HeroPose): void {
  const rot = headRot();
  const hat = p.outfit ? HAT_ART[p.outfit.hat] ?? null : null;
  if (who === TABI) {
    // 別の物をかぶるときは、笠を背中へ下ろす(三度笠なら、かぶり替えたことにして出さない)
    if (hat) R.slung = true;
    drawPack(rot);
    if (R.slung && p.outfit?.hat !== 3) drawKasa(rot);
  } else if (who === MICHI) {
    const kx = X(-wide(0.83) - 0.02, 0.83);
    const ky = Y(0.83);
    drawRibbon(kx, ky, R.wind + 0.2, 13.5 * R.flow, 0.14 + R.flap * 0.13, 0.12 + R.sway, R.phase + 1.7, S.clothD, mix(S.clothD, S.dark, 0.3));
    drawRibbon(kx, ky, R.wind - 0.1, 17 * R.flow, 0.12 + R.flap * 0.13, -0.12 + R.sway, R.phase, S.cloth, S.clothD);
  }
  if (!R.handFront[1]) drawArm(1);
  if (!R.handFront[0]) drawArm(0);
  if (!R.legFront) {
    drawLeg(1);
    drawLeg(0);
  }
  if (who === ZURE) {
    if (!hat) drawMage(X(0, 1) - 1.2, Y(1) + 1.6 - R.lift, rot + R.tilt, R.sway, R.mage, false);
    else if (hat.mage === 'back') drawMage(X(-0.55, 0.96), Y(0.96) + 1, rot - 0.95, R.sway * 0.5, R.mage, false);
  }
  // かぶり物があるときのリボンは、頭の後ろの角へずらす
  if (who === NASAKE && hat) drawBow(X(-0.92, 0.84), Y(0.84), rot - 0.62, 0.72);
  drawTorso(rot);
  if (who === MICHI) drawHachimaki();
  if (pen.edge === 0) drawFaceParts(rot);
  if (!hat) {
    if (who === TABI && !R.slung) drawKasa(rot);
    else if (who === NASAKE) {
      const q = 1 - (1 - R.press) * 0.7;
      drawBow(X(-0.06, 1), Y(1) + 0.6 - R.lift, rot + R.tilt, q);
    }
  }
  if (hat) drawHat(p, rot, hat);
  if (p.outfit?.fuda) drawFuda(p.outfit.fuda, rot, p.face);
  if (R.legFront) {
    drawLeg(1);
    drawLeg(0);
  }
  if (R.handFront[1]) drawArm(1);
  if (R.handFront[0]) drawArm(0);
  drawSigns(p.t);
}

// ---- 動作ごとの骨組み ----
const f0 = R.foot[0];
const f1 = R.foot[1];
const h0 = R.hand[0];
const h1 = R.hand[1];
function put(a: number[], x: number, y: number, r: number): void {
  a[0] = x;
  a[1] = y;
  a[2] = r;
}
/** 縦に k 倍のばす(横は体積が変わらないように縮める) */
function stretch(k: number): void {
  H *= k;
  W *= Math.pow(k, -0.62);
}

/** 走る・歩く足。ph は一周で2歩。amp は歩幅 */
function stride(ph: number, amp: number, cx: number): void {
  for (let i = 0; i < 2; i++) {
    const p = ph + i * Math.PI;
    const k = Math.max(0, -sin(p)); // 足が浮いている度合い
    const co = cos(p);
    put(R.foot[i], cx + co * 9.6 * amp, -k * 7.4 * amp, (co < 0 ? -co * 1.15 : -co * 0.5) * k * amp + (co > 0.75 ? -0.18 * amp : 0));
  }
}

/** 気分に合わせた顔。動作の顔より優先する */
function setMood(mood: HeroMood): void {
  baseMood(mood, K.quick);
  if (who === TABI) tabiMood(mood);
  else if (who === NASAKE) nasakeMood(mood);
}
/** タビの顔。細い眉が高い所にあって、いつも少しおどろいている */
function tabiMood(mood: HeroMood): void {
  switch (mood) {
    case 'normal':
      F.pr = 0.82;
      F.browA = -0.12;
      F.browY = -0.6;
      F.mouth = 'smile';
      break;
    case 'happy':
      F.browA = -0.15;
      F.browY = -0.6;
      break;
    case 'angry':
      // むくれる。歯は見せない
      F.open0 = F.open1 = 0.72;
      F.slant = 0.7;
      F.browA = 0.42;
      F.browY = 1.6;
      F.browW = 1.4;
      F.mouth = 'frown';
      F.ms = 0.9;
      break;
    case 'scared':
      F.browA = -0.35;
      F.browY = -0.6;
      break;
    case 'smug':
      F.browA = 0;
      break;
  }
}
/** ナサケの顔。八の字の眉とうるんだ目。怒っていても泣く */
function nasakeMood(mood: HeroMood): void {
  switch (mood) {
    case 'normal':
      F.open0 = F.open1 = 0.94;
      F.slant = 0;
      F.pr = 1.12;
      F.browA = -0.34;
      F.browY = 0;
      F.mouth = 'smile';
      F.ms = 0.85;
      break;
    case 'happy':
      F.browA = -0.36;
      F.browY = 0.2;
      break;
    case 'angry':
      F.open0 = F.open1 = 0.78;
      F.slant = 0.7;
      F.browA = 0.4;
      F.browY = 1;
      F.browW = 1.25;
      F.mouth = 'wave';
      F.ms = 0.8;
      F.tear = 1;
      break;
    case 'scared':
      F.tear = 1;
      F.browA = -0.55;
      F.browY = -0.2;
      break;
    case 'smug':
      F.browA = -0.1;
      F.browD = 1.4;
      break;
    default:
      F.browY = 0;
  }
}
function baseMood(mood: HeroMood, m: boolean): void {
  F.eye = 'open';
  F.slant = 0;
  F.low = 0;
  F.pr = 1;
  F.browY = 0;
  F.browD = 0;
  F.browW = 1;
  F.ms = 1;
  F.mo = 0.5;
  F.tear = F.sweat = F.steam = F.gloom = F.bubble = F.vein = 0;
  F.sweatBack = false;
  F.px = 0.4;
  F.py = 0.1;
  switch (mood) {
    case 'happy':
      F.eye = 'arc';
      F.mouth = 'open';
      F.mo = m ? 0.95 : 0.6;
      F.browA = m ? 0.05 : -0.2;
      F.browY = m ? 0.7 : 0.2;
      break;
    case 'angry':
      F.open0 = F.open1 = m ? 0.8 : 0.62;
      F.slant = 1;
      F.browA = m ? 0.52 : 0.42;
      F.browY = m ? 1.5 : 1.9;
      F.browW = m ? 1.1 : 1.35;
      F.mouth = m ? 'teeth' : 'frown';
      F.pr = 0.86;
      F.vein = 1;
      break;
    case 'scared':
      F.open0 = F.open1 = m ? 1 : 0.94;
      F.pr = 0.46;
      F.browA = m ? -0.42 : -0.5;
      F.browY = -1.5;
      F.mouth = 'wave';
      F.sweat = 1;
      F.gloom = 1;
      break;
    case 'smug':
      F.open0 = F.open1 = m ? 0.55 : 0.46;
      F.low = 0.14;
      F.browA = m ? 0.12 : -0.05;
      F.browD = 2;
      F.browY = m ? 0.4 : -0.4;
      F.mouth = 'smirk';
      F.ms = 1.25;
      F.px = 0.6;
      break;
    case 'dizzy':
      F.eye = 'spiral';
      F.browA = -0.3;
      F.browY = -1.4;
      F.mouth = 'wave';
      break;
    case 'sleepy':
      F.eye = 'line';
      F.browA = m ? 0 : -0.25;
      F.browY = m ? 0.2 : -0.6;
      F.mouth = 'oh';
      F.mo = 0.25;
      F.bubble = 1;
      break;
    default:
      // ミチは眉が上がったせっかち顔、ヅレは眠そうな半目
      F.open0 = F.open1 = m ? 1 : 0.55;
      F.slant = m ? 0 : -0.24;
      F.browA = m ? 0.3 : -0.14;
      F.browY = m ? 0 : -0.7;
      F.mouth = m ? 'smirk' : 'flat';
  }
}

/** 空中の足と腕。跳んでいる間も荷物を持つ間も使う */
function airLegs(m: boolean, up: boolean, k: number): void {
  if (up) {
    if (m) {
      put(f0, -7.2, 1.2, 0.95);
      put(f1, 5.6, -4.2, 0.1);
    } else {
      // ヅレは引っぱり上げられたように足が伸びきる
      put(f0, -4.8, 2.4 + k, 0.8);
      put(f1, 4.2, 1.4 + k, 0.62);
    }
  } else if (m) {
    put(f0, -8, -2.2 - k, 0.35);
    put(f1, 8, -3.4 - k, -0.45);
  } else {
    put(f0, -6.4, -2.6 - k, 0.45);
    put(f1, 6.4, -3 - k, -0.3);
  }
}

function setPose(p: HeroPose): void {
  B = K.b;
  W = B.w;
  H = B.h;
  BX = 0;
  BY = K.by;
  LN = K.ln;
  BD = 0;
  const m = K.quick;
  const t = p.t;
  const vx = p.vx * p.face; // 前へ + 後ろへ -
  const vy = p.flipY ? -p.vy : p.vy; // 足の向きへ +
  const sp = clamp(abs(vx) / 3.3, 0, 1.25);
  const act = p.act;
  R.sway = 0;
  R.tilt = 0;
  R.lift = 0;
  R.mage = 1;
  R.press = 1;
  R.belt = 1;
  R.flow = 1;
  R.handFront[0] = 1;
  R.handFront[1] = 0;
  R.legFront = false;
  R.slung = false;
  R.pack = 0;
  R.lobe = 0;
  put(f0, -5.4, 0, 0);
  put(f1, 5.4, 0, 0);
  if (m) {
    put(h0, -13, -11, 2.6);
    put(h1, 13.8, -12, -2.6);
  } else {
    put(h0, -13.2, -8.5, 1.4);
    put(h1, 13.6, -9, -1.4);
  }
  setMood('normal');
  spin = t * 5;

  const air = abs(vy) > 0.7;
  const up = clamp(-vy / 10, 0, 1);
  const down = clamp(vy / 9.5, 0, 1);
  const ph = (t * (m ? 0.75 : 0.55) + (p.x * p.face) / ((p.scale ?? 1) * (m ? 62 : 80))) * TAU;

  switch (act) {
    case 'idle': {
      const br = sin(t * (m ? 2.9 : 1.7));
      stretch(1 + br * 0.016);
      h0[1] -= br * 0.5;
      h1[1] -= br * 0.5;
      // 止まった直後、飾りだけ行きすぎて戻る
      const settle = Math.exp(-t * (m ? 6 : 4)) * sin(t * (m ? 15 : 11));
      R.sway = m ? -settle * 0.7 : settle * 0.75 + 0.08 * sin(t * 1.7 - 1.2);
      LN += settle * (m ? 1.2 : 2);
      if (who === MICHI) {
        const q = t % 5.6;
        if (q > 2.1 && q < 4.6) {
          // せっかち: つま先をパタパタ
          const k = abs(sin((q - 2.1) * 10.05));
          put(f1, 5.4, -1.3 * k, -0.42 * k);
          put(h0, -12.6, -12.4, 4.4);
          put(h1, 13.4, -13, -4.4);
          F.mouth = 'frown';
          F.ms = 0.8;
          F.browY = 0.8;
          F.px = q < 3.3 ? -0.7 : 0.85;
          F.py = 0;
        }
      } else if (who === ZURE && t > 5) {
        // 居眠り: ゆっくり前へ倒れて、はっと起きる
        const q = (t - 5) % 4.4;
        const k = smooth(q / 3.1) - smooth((q - 3.4) / 0.16);
        LN += 7 * k;
        BD += 2.5 * k;
        if (q < 3.4) {
          setMood('sleepy');
          F.bubble = q < 3.3 ? 0.35 + 0.65 * smooth(q / 1.2) * (0.72 + 0.28 * sin(t * 2.6)) : 0;
        } else {
          F.open0 = F.open1 = 0.95;
          F.pr = 0.7;
          F.browY = -2;
          F.mouth = 'oh';
          F.mo = 0.2;
          R.lift = 1.6 * (1 - smooth((q - 3.4) / 0.4));
        }
      }
      break;
    }
    case 'run': {
      const amp = clamp(0.45 + sp * 0.55, 0.45, 1.12);
      stride(ph, amp, m ? 0.5 : 0);
      const hi = abs(cos(ph)); // 両足が開いた瞬間がいちばん高い
      BY -= (m ? 2.6 : 3.4) * hi * amp;
      stretch(1 + (hi - 0.55) * (m ? 0.07 : 0.11) * amp);
      if (m) {
        LN = 6.4 * amp;
        BD = 1.2;
        const s = cos(ph);
        put(h0, -5 - s * 10.5 * amp, -15 + 3.6 * s * s - Math.max(0, -s) * 4.5, 3.4);
        put(h1, 8 + s * 9.5 * amp, -16 + 3 * s * s - Math.max(0, s) * 4.5, -3.2);
        F.mouth = 'yell';
        F.mo = 0.35;
        F.px = 0.75;
      } else {
        // 体が遅れてついてくる。腕は後ろへなびく
        LN = -2.4 * amp + 1.4 * sin(ph * 2 - 1.1);
        BD = 2.6 * amp;
        put(h0, -15.5 * (0.7 + amp * 0.3), -13 + 2.6 * sin(ph * 2 - 1.6), 2.6);
        put(h1, 3, -13 + 2.6 * sin(ph * 2 - 2.6), -2.4);
        F.px = 0.6;
        R.sway = -0.35 * sp + 0.42 * sin(ph * 2 - 2.2) * sp;
      }
      if (vx < -0.6) {
        // 急に向きを変えた直後: 前へつんのめって足が流れる
        const k = clamp(-vx / 3, 0, 1);
        LN += 5 * k;
        BX -= 1.5 * k;
        put(f0, -10, 0, 0.1);
        put(f1, 1, 0, -0.1);
      }
      break;
    }
    case 'jump': {
      const pop = Math.exp(-t * 16);
      stretch(1 + 0.07 * up + 0.05 * pop);
      BY -= 1.6;
      airLegs(m, true, up);
      if (m) {
        LN += 1.6 + abs(vx) * 0.7;
        put(h1, 16.4, -34.5 - up * 2.5, 3);
        put(h0, -13.4, -9.5, 3);
        F.mouth = 'open';
        F.mo = 0.45;
        F.py = -0.6;
      } else {
        LN += -1.4 - vx * 0.3;
        BD = 1.6;
        put(h0, -13.6, -6.5 + up * 2.5, 1.2);
        put(h1, 13, -7 + up * 2.5, -1.2);
        F.mouth = 'oh';
        F.mo = 0.25;
        F.py = -0.4;
        F.browY -= 0.6;
        R.sway = 0.5 * up - 0.25 * pop;
        R.mage = 1 - 0.1 * up;
      }
      break;
    }
    case 'fall': {
      const wob = sin(t * 27) * 1.1 * down;
      stretch(1 + 0.05 * down);
      BY -= 1;
      airLegs(m, false, down);
      if (m) {
        LN += 1 + abs(vx) * 0.4;
        put(h0, -15.4, -25 - down * 3 + wob, -2.6);
        put(h1, 16, -26 - down * 3 - wob, 2.6);
        F.mouth = 'oh';
        F.mo = 0.35 + 0.4 * down;
        F.browY = -1;
        F.browA = 0.12;
        F.py = 0.7;
      } else {
        // 手足が風に負けて上へ流れる
        put(h0, -13.4, -28 - down * 5 + wob, -3);
        put(h1, 13.8, -29 - down * 5 - wob, 3);
        F.open0 = F.open1 = 0.6 + 0.22 * down;
        F.slant = -0.24;
        F.mouth = down > 0.6 ? 'wave' : 'flat';
        F.py = 0.65;
        R.sway = -0.8 * down;
        R.mage = 1 + 0.16 * down;
      }
      R.lift = 2.6 * down;
      break;
    }
    case 'duck': {
      const k = smooth(t / 0.08);
      H *= 1 - (m ? 0.43 : 0.42) * k;
      W *= 1 + 0.14 * k;
      BY += 1 * k;
      LN *= 1 - k * 0.6;
      R.belt = 1 - 0.55 * k;
      put(f0, -7.4, 0, 0);
      put(f1, 7.4, 0, 0);
      if (m) {
        // 頭をかばう
        put(h0, -9.5, -5 - 14.5 * k, -5);
        put(h1, 11, -5 - 15 * k, 5);
        F.py = -0.7;
        F.mouth = 'flat';
        F.browA = 0.05;
        F.browY = -0.2;
      } else {
        // もちのようにだらしなく伸びる
        put(h0, -15.6, -2.6, 2.4);
        put(h1, 16, -2.8, -2.4);
        F.py = -0.3;
        F.mouth = 'wave';
        F.ms = 0.7;
        R.sway = 0.35 * Math.exp(-t * 5) * cos(t * 14);
      }
      break;
    }
    case 'push': {
      const q = abs(vx) > 0.15 ? ph * 1.25 : t * 7.5;
      stride(q, 0.62, -3.5);
      const b = sin(q * 2);
      stretch(0.96 + 0.02 * b);
      LN = 8.5 + b * 0.7;
      BX = -3.6 + b * 0.5;
      put(h0, 13.2, -7.8, -1);
      put(h1, 13.8, -20.5, -1.5);
      if (m) {
        F.open0 = F.open1 = 0.72;
        F.slant = 0.9;
        F.browA = 0.42;
        F.browY = 1.2;
        F.mouth = 'teeth';
      } else {
        F.eye = 'squeeze';
        F.browA = 0.25;
        F.browY = -0.6;
        F.mouth = 'wave';
      }
      F.px = 0.7;
      F.sweat = 1;
      F.sweatBack = true;
      break;
    }
    case 'wall': {
      // 壁は前(x=+13)にある。体を少し離して、手足の裏を壁につける
      const slip = clamp(vy / 3, 0, 1);
      const br = sin(t * 2.4) * 0.5;
      BX = -2.4;
      LN = m ? 1.4 : 0.2;
      BD = 1.6;
      BY -= 2.4;
      stretch(0.97 + 0.07 * slip);
      put(h1, 13, -31.5 - slip * 3 + br, 1.5);
      put(h0, 12.4, -10.5 - slip * 4 + br, -2.6);
      put(f1, 12.8, -9.5 + slip * 2, -1.5);
      put(f0, 12.6, 0.8 + br * 0.4, -1.32);
      F.px = -0.75;
      F.py = 0.25;
      if (slip > 0.2) {
        F.mouth = 'wave';
        F.sweat = 1;
        F.sweatBack = true;
        F.browA = m ? 0 : -0.3;
      } else F.mouth = m ? 'smirk' : 'flat';
      R.sway = m ? 0 : -0.25;
      break;
    }
    case 'brace': {
      // 足を開いて歯を食いしばる
      const k = smooth(t / 0.07);
      const tr = sin(t * 70) * 0.42;
      H *= 1 - 0.13 * k;
      W *= 1 + 0.07 * k;
      BX = tr;
      LN = m ? -1.5 : -2;
      put(f0, -5.4 - 5.6 * k, 0, 0.0);
      put(f1, 5.4 + 5.8 * k, 0, 0);
      put(h0, -13.2 + tr, -9 - tr, 5);
      put(h1, 14.4 + tr, -9.5 + tr, -5);
      if (m) {
        F.open0 = F.open1 = 0.66;
        F.slant = 1;
        F.browA = 0.5;
        F.browY = 1.8;
        F.browW = 1.15;
        F.pr = 0.8;
      } else {
        F.eye = 'squeeze';
        F.browA = 0.36;
        F.browY = -0.2;
        F.browW = 1.2;
      }
      F.mouth = 'teeth';
      F.ms = 1.15;
      F.steam = 1;
      break;
    }
    case 'hang': {
      // 手は当たり判定の上の端(y=-34)をつかむ
      const sw = sin(t * 2.7);
      BY = m ? 0.6 : 0;
      H *= 0.94;
      LN = -sw * 1.4;
      BX = sw * 0.9;
      put(h0, -9.6, -34.6, -2);
      put(h1, 11.4, -34.8, 2);
      R.mage = 0.55;
      R.press = 0.5;
      R.tilt = m ? 0 : -0.25;
      put(f0, -4 + sw * 2.4, 4.6, 0.7);
      put(f1, 4.6 + sizeSwing(t), 4, 0.55);
      F.py = m ? -0.5 : 0.1;
      if (m) {
        F.mouth = 'teeth';
        F.ms = 0.75;
        F.browY = -0.3;
      } else F.mouth = 'flat';
      R.sway = m ? -0.3 * sw : -2.1 + 0.15 * sw; // 天井に押されて寝る
      break;
    }
    case 'carry': {
      const moving = sp > 0.12;
      if (air) {
        airLegs(m, vy < 0, vy < 0 ? up : down);
        stretch(1 + 0.05 * (up - down * 0.5));
        BY -= 1.2;
      } else if (moving) {
        const amp = 0.4 + sp * 0.4;
        stride(ph, amp, 0);
        BY -= 1.8 * abs(cos(ph)) * amp;
        LN = m ? 2.6 : -1;
      } else {
        put(f0, -6.6, 0, 0);
        put(f1, 6.6, 0, 0);
        stretch(0.985 + 0.012 * sin(t * 3));
      }
      put(h0, -10.4, -35.4, -4.2);
      put(h1, 12.2, -35.6, 3.4);
      F.py = -0.35;
      if (m) F.mouth = 'grin';
      else {
        F.browA = 0.2;
        F.mouth = 'wave';
        F.ms = 0.7;
      }
      R.press = 0.5;
      R.mage = 0.55; // 荷物に押されて寝る
      R.sway = -2.1;
      break;
    }
    case 'throw': {
      const q = smooth((t - 0.015) / 0.075);
      const back = smooth((t - 0.16) / 0.16);
      LN = -4 + 12 * q - 5 * back;
      BX = -1 + 3 * q - 2 * back;
      stretch(1.06 - 0.1 * q + 0.04 * back);
      put(h0, -9 + 23 * q - 4 * back, -36 + 27.5 * q + 1 * back, -4 + 2 * q);
      put(h1, 8 + 12.5 * q - 4 * back, -38 + 15 * q + 6 * back, 4 - 6 * q);
      put(f0, -7.5 - 2 * q, -3.4 * q * (1 - back), 0.7 * q * (1 - back));
      put(f1, 6 + 2 * q, 0, 0);
      F.mouth = 'yell';
      F.mo = 0.75;
      F.px = 0.85;
      if (!m) F.open0 = F.open1 = 0.72;
      R.sway = -0.7 * q + 0.7 * back;
      break;
    }
    case 'cheer': {
      setMood('happy');
      if (m) {
        const hop = abs(sin(t * 8.2));
        const s = sin(t * 16.4);
        stretch(0.93 + 0.13 * hop);
        BY -= 7.5 * hop;
        LN = 1.6 + 1.5 * sin(t * 8.2);
        put(f0, -5.6 - hop, -7 * hop, 0.6 * hop);
        put(f1, 5.8 + hop, -7.4 * hop, -0.1 * hop);
        put(h0, -13, -31 - 6.5 * hop - 2.6 * s, -3);
        put(h1, 14, -32 - 6.5 * hop + 2.6 * s, 3);
        R.lift = 2.2 * (1 - hop) * hop * 2;
      } else {
        // 半拍遅れて、ゆらゆら
        const s = sin(t * 5.2 - 0.8);
        LN = 5 * s;
        BD = 1.5 * sin(t * 5.2 - 1.8);
        const hop = Math.max(0, sin(t * 10.4 - 1.6));
        BY -= 2.6 * hop;
        f0[1] = s > 0 ? -2.4 * hop : 0;
        f1[1] = s > 0 ? 0 : -2.4 * hop;
        put(h0, -12 + LN * 0.7, -32 - 2.4 * hop, -3.4);
        put(h1, 13 + LN * 0.7, -32.6 - 2.4 * hop, 3.4);
        R.sway = -0.5 * sin(t * 5.2 - 2.4);
      }
      break;
    }
    case 'sad': {
      const k = smooth(t / 0.35);
      H *= 1 - 0.14 * k;
      W *= 1 + 0.04 * k;
      LN = 2.4 * k + 0.4 * sin(t * 2);
      BD = 2.6 * k;
      put(h0, -10.5, -4, 0.6);
      put(h1, 14.6, -4.4, 0.6);
      F.open0 = F.open1 = 0.6;
      F.slant = -0.9;
      F.browA = -0.5;
      F.browY = -0.6;
      F.py = 0.95;
      F.px = 0.5;
      F.mouth = 'frown';
      F.ms = 0.9;
      F.tear = 1;
      F.gloom = 1;
      R.sway = m ? 0 : 0.9 * k;
      R.flow = 0.9;
      break;
    }
    case 'panic': {
      const w = t * 23;
      stride(t * 25, 0.72, 0);
      f0[1] -= 1.6;
      f1[1] -= 1.6;
      BY -= 2 + 1.2 * sin(t * 25 * 2);
      LN = 2.6 * sin(t * 13);
      stretch(1.02 + 0.03 * sin(t * 26));
      put(h0, -13 + cos(w) * 5.5, -21 + sin(w) * 11.5, -2 * sin(w));
      put(h1, 14 - cos(w + 2) * 5.5, -21 + sin(w + 2) * 11.5, 2 * sin(w + 2));
      setMood('scared');
      F.gloom = 0;
      F.mouth = 'yell';
      F.mo = 0.6 + 0.3 * sin(t * 30);
      F.sweat = 2;
      F.px = 0.6 * sin(t * 9);
      F.py = -0.1;
      R.sway = 0.5 * sin(t * 26 - 1);
      break;
    }
    case 'dead': {
      const w = sin(t * 11);
      stretch(1.04);
      BY -= 2;
      LN = 2 * w;
      put(f0, -9.6, -1.4, 0.75);
      put(f1, 9.8, -2, -0.75);
      put(h0, -16.5, -24 + w, -1.6);
      put(h1, 17, -25 - w, 1.6);
      R.handFront[1] = 1;
      F.eye = 'cross';
      F.browA = -0.3;
      F.browY = -1.6;
      F.mouth = 'tongue';
      F.mo = 0.7;
      R.sway = 0.6 * w;
      break;
    }
    case 'sit': {
      const br = sin(t * 2);
      BY = -1;
      stretch(0.97 + 0.012 * br);
      const kick = m ? 0.2 * sin(t * 7) : 0.07 * sin(t * 1.9);
      R.legFront = true;
      if (m) {
        put(f1, 15, -5.8, -1.3 - kick);
        put(f0, 9.8, -0.6, -1.12 + kick);
        LN = 1.2;
        put(h0, -11.6, -2.6, 1.8);
        put(h1, 13.6, -9.6, -2.4);
      } else {
        put(f1, 15.4, -7, -1.35 - kick);
        put(f0, 10.6, -0.8, -1.15 + kick);
        LN = -4;
        put(h0, -14.6, -2, 0.6);
        put(h1, 13, -9, -1.6);
        R.sway = 0.1 * sin(t * 1.4);
      }
      break;
    }
  }
  if (who === TABI) tabiHabit(act, t, ph, sp, up, down);
  else if (who === NASAKE) nasakeHabit(act, t, ph, sp, up, down);
  // 気分の顔は動作の顔より優先する。ただし「普通」と、動作がもともと同じ気持ちのときは、動作の顔のまま
  const same = (act === 'panic' && p.mood === 'scared') || (act === 'cheer' && p.mood === 'happy');
  if (p.mood && p.mood !== 'normal' && act !== 'dead' && !same) setMood(p.mood);

  // 荷重によるつぶれとのび
  if (p.squash) stretch(1 + clamp(p.squash, -1, 1) * (p.squash < 0 ? 0.36 : 0.3));

  // はちまきは速度の逆へ流れる。速いほど細かく波打つ
  R.wind = Math.atan2(1.05 - vy * 0.42, -0.5 + Math.min(0.35, -vx * 0.95));
  R.flap = clamp(Math.sqrt(vx * vx + vy * vy) / 4, 0, 1.6);
  if (act === 'panic') R.flap = 1.1;
  R.phase = t * (5 + R.flap * 9);
  if (p.look) {
    F.px = p.look[0] * p.face;
    F.py = p.look[1] * (p.flipY ? -1 : 1);
  }
  // まばたき。ヅレは左右の目もズレる
  if (F.eye === 'open') {
    const per = m ? 2.9 : 4.3;
    const dur = m ? 0.13 : 0.3;
    const q = (t + (m ? 1.1 : 2.4)) % per;
    F.open0 *= 1 - Math.max(0, 1 - abs(q / dur - 0.5) * 2);
    F.open1 *= 1 - Math.max(0, 1 - abs((q - (m ? 0 : 0.14)) / dur - 0.5) * 2);
  }
}
/** 手を体の幅に合わせて、内や外へ寄せる(物をつかむ動作では使わない) */
function spread(d: number): void {
  h0[0] -= d;
  h1[0] += d;
}
/** タビのくせ。笠を気にして、よそ見をする */
function tabiHabit(act: HeroAct, t: number, ph: number, sp: number, up: number, down: number): void {
  R.sway *= 0.4;
  switch (act) {
    case 'idle': {
      spread(-2);
      // きょろきょろ。右、左、上と見て、ときどき手をかざして遠くを見る
      const q = t % 7.2;
      const k = smooth((q - 3.6) / 0.25) - smooth((q - 6.2) / 0.3);
      const at = q < 0.9 ? 0.4 : q < 1.8 ? 0.95 : q < 2.7 ? -0.95 : q < 3.6 ? 0.5 : 0.9;
      F.px = at;
      F.py = q > 2.7 && q < 3.6 ? -0.7 : 0.05;
      R.pack = 0.5 * sin(t * 2.9);
      if (k > 0) {
        h1[0] += (12.4 - h1[0]) * k;
        h1[1] += (-27.6 - h1[1]) * k;
        h1[2] = -2.6 - 2 * k;
        R.handFront[1] = k > 0.5 ? 1 : 0;
        LN += 2.6 * k + 0.6 * sin(t * 2.2) * k;
        F.mouth = 'oh';
        F.mo = 0.3;
      }
      break;
    }
    case 'run':
      // 片手で笠を押さえて走る
      LN *= 0.7;
      put(h1, 12.2, -33.6 + 0.8 * sin(ph * 2), 3.4);
      R.pack = 1.8 * sin(ph * 2 - 0.9) * sp;
      R.tilt = -0.05 * sp;
      F.mouth = 'open';
      F.mo = 0.25;
      F.ms = 0.85;
      break;
    case 'jump':
      put(h1, 12.6, -37.4 - up, 3);
      spread(-1);
      R.pack = 2 * up;
      F.mouth = 'smile';
      break;
    case 'fall':
      // 笠が落下傘のように浮いて、両手でふちにぶら下がる
      R.lift = 5.4 * down;
      put(h0, -11, -34 - 5 * down, -3);
      put(h1, 12.4, -34.6 - 5 * down, 3);
      R.pack = -3 * down;
      F.mouth = 'open';
      F.mo = 0.2 + 0.3 * down;
      break;
    case 'duck':
      put(h0, h0[0] - 1.4, h0[1] + 4, -5);
      put(h1, h1[0] + 1.4, h1[1] + 4, 5);
      F.browY = -0.4;
      F.browA = -0.2;
      break;
    case 'push':
      F.slant = 0.4;
      F.browA = 0.25;
      F.browY = 0.8;
      F.mouth = 'wave';
      break;
    case 'wall':
      BX += 1.2;
      break;
    case 'brace':
      F.browY = 1.2;
      F.browA = 0.36;
      break;
    case 'hang':
    case 'carry':
      R.slung = true;
      F.mouth = act === 'carry' ? 'smile' : 'oh';
      F.mo = 0.2;
      F.ms = 1;
      F.browA = -0.1;
      F.browY = -0.8;
      break;
    case 'throw':
      F.mo = 0.5;
      break;
    case 'cheer':
      R.pack = -2.4 * sin(t * 16.4);
      R.lift *= 1.8;
      break;
    case 'sad':
      // 笠を目深に下げる
      spread(-1.6);
      R.lift = -1.8;
      R.tilt = 0.1;
      break;
    case 'panic':
      R.tilt = 0.16 * sin(t * 26);
      R.lift = 1.4;
      R.pack = 2 * sin(t * 25 * 2);
      break;
    case 'dead':
      R.lift = 4.6;
      R.tilt = -0.26 + 0.08 * sin(t * 11);
      break;
    case 'sit':
      F.px = 0.9 * sin(t * 0.9) > 0 ? 0.8 : -0.8;
      F.py = -0.2;
      break;
  }
}
/** ナサケのくせ。手をもじもじさせて、すぐ泣いて、すぐ笑う */
function nasakeHabit(act: HeroAct, t: number, ph: number, sp: number, up: number, down: number): void {
  const beat = R.sway;
  R.sway *= 0.45;
  if (act !== 'wall' && act !== 'push') {
    f0[0] -= 1;
    f1[0] += 1;
  }
  switch (act) {
    case 'idle': {
      // 袖をつまむように、手を軽く開いてもじもじ
      const w = 0.5 * sin(t * 2.2);
      put(h0, -16 - w, -7.6 + w, 1.8);
      put(h1, 16.6 + w, -8 + w, -1.8);
      R.lobe = beat * 1.2 + 0.08 * sin(t * 1.7);
      const q = t % 8;
      if (q > 3.4 && q < 5.6) {
        F.tear = 1;
        F.browA = -0.55;
        F.mouth = 'wave';
        F.ms = 0.7;
        F.py = 0.5;
        LN += 1.4;
        // 片手で目をこする
        put(h1, 13.4 + 0.8 * sin(t * 9), -13.6, 3);
        R.handFront[1] = 1;
      } else if (q >= 5.6 && q < 7.4) setMood('happy');
      break;
    }
    case 'run': {
      // ひじを張って、ぱたぱた
      const k = sin(ph * 2 - 0.9) * sp;
      LN = -0.6 + 1.2 * sin(ph);
      put(h0, -17.4, -13.6 + 3.4 * k, 2.6);
      put(h1, 17.2, -14 + 3.4 * k, -2.6);
      R.lobe = 0.75 * sin(ph * 2 - 1.7) * sp;
      F.mouth = 'open';
      F.mo = 0.2;
      F.ms = 0.8;
      break;
    }
    case 'jump':
      put(h0, -15.6, -17 - up * 3, -2);
      put(h1, 16, -17.6 - up * 3, 2);
      R.lobe = -0.7 * up;
      F.mouth = 'open';
      F.mo = 0.25;
      F.ms = 0.8;
      break;
    case 'fall':
      spread(1.4);
      R.lobe = 1.1 * down;
      F.open0 = F.open1 = 1;
      F.browA = -0.5;
      F.tear = down > 0.55 ? 1 : 0;
      break;
    case 'duck':
      spread(1);
      R.lobe = -0.5 * Math.exp(-t * 5) * cos(t * 14) - 0.3;
      F.browA = -0.45;
      break;
    case 'push':
      R.lobe = 0.15 * sin(t * 15);
      break;
    case 'wall':
      BX -= 1.2;
      F.mouth = 'wave';
      F.ms = 0.8;
      F.browA = -0.45;
      break;
    case 'brace':
      spread(1.4);
      R.lobe = 0.12 * sin(t * 70);
      break;
    case 'hang':
    case 'carry':
      R.sway = 0;
      R.tilt = 0;
      R.lobe = -0.9;
      F.browA = -0.4;
      if (act === 'hang') F.mouth = 'wave';
      F.ms = 0.75;
      break;
    case 'throw':
      h0[1] += 2.6;
      R.lobe = beat * 1.2;
      break;
    case 'cheer':
      R.lobe = 0.7 * sin(t * 10.4 - 2.6);
      spread(1.4);
      break;
    case 'sad': {
      // 両手で目をこする
      const k = sin(t * 9) * 0.8;
      put(h0, -6.4 + k, -13.2, -4);
      put(h1, 12.4 - k, -13.4, 4);
      F.gloom = 0;
      R.handFront[1] = 1;
      R.lobe = -0.8 * smooth(t / 0.35);
      F.eye = 'line';
      F.mouth = 'wave';
      F.tear = 2;
      break;
    }
    case 'panic':
      R.lobe = sin(t * 26 - 1);
      spread(1.4);
      F.tear = 1;
      break;
    case 'dead':
      R.lobe = 0.7 + 0.4 * sin(t * 11);
      spread(1);
      break;
    case 'sit':
      LN = -1.6;
      put(h0, -16, -3.4, 1.2);
      put(h1, 13.6, -8, -1.8);
      R.lobe = 0.08 * sin(t * 1.7);
      break;
  }
}
const sizeSwing = (t: number): number => sin(t * 2.7 - 0.7) * 2.4;

// ---- 汗・涙・湯気など、気持ちのしるし ----
function drop(x: number, y: number, r: number, a: number, col: string): void {
  c.save();
  c.translate(x, y);
  c.rotate(a);
  begin();
  c.moveTo(0, -r * 1.9);
  c.bezierCurveTo(r * 0.5, -r * 0.9, r, -r * 0.4, r, r * 0.15);
  c.arc(0, r * 0.15, r, 0, Math.PI);
  c.bezierCurveTo(-r, -r * 0.4, -r * 0.5, -r * 0.9, 0, -r * 1.9);
  c.closePath();
  paint(col);
  if (pen.edge === 0) {
    c.fillStyle = PAL.white;
    oval(pen.lx * r * 0.45, r * 0.1 + pen.ly * r * 0.35, r * 0.3, r * 0.3);
    c.fill();
  }
  c.restore();
}
function drawSigns(t: number): void {
  if (F.sweat) {
    const n = F.sweat > 1 ? 4 : 2;
    for (let i = 0; i < n; i++) {
      const q = (t * (n > 2 ? 2.1 : 1.3) + i / n) % 1;
      const sd = i & 1 && !F.sweatBack ? 1 : -1;
      const r = 1.9 * sin(Math.min(1, q * 1.25) * Math.PI * 0.8 + 0.25);
      if (r < 0.4) continue;
      const far = i > 1 || (i === 1 && F.sweatBack) ? 5 : 0; // 同じ側に2粒出るときは、ずらして並ばせない
      drop(X(sd * 0.75, 0.93) + sd * (3 + far * 0.4 + q * 9), Y(0.93) - 2 - q * 7 + q * q * 9 - far, r * (far ? 0.8 : 1), sd * (0.9 - far * 0.06), PAL.waterL);
    }
  }
  if (F.tear) {
    // 目じりからこぼれる。2 なら大泣き(ナサケ)
    const big = F.tear > 1 ? 1.3 : 1;
    const u0 = who === MICHI || who === ZURE ? -0.3 : K.fu + (K.eye[0] - 1.6) / B.w;
    const u1 = who === MICHI || who === ZURE ? 0.72 : K.fu + (K.eye[1] + 1.6) / B.w;
    for (let i = 0; i < 2; i++) {
      const q = (t * 0.75 * big + i * 0.5) % 1;
      drop(X(i ? u1 : u0, K.fv - 0.085), Y(K.fv - 0.085) + q * q * 14, 1.7 * big * Math.min(1, q * 5) * (1 - smooth((q - 0.8) * 5)), 0, PAL.waterL);
    }
  }
  if (F.steam) {
    for (let i = 0; i < 2; i++) {
      const q = (t * 1.9 + i * 0.5) % 1;
      const sd = i ? 1 : -1;
      const x = X(sd * 0.9, 0.88) + sd * (3 + q * 7);
      const y = Y(0.88) - 1 - q * 5;
      const r = 1.2 + q * 1.9;
      if (pen.edge > 0) continue;
      c.beginPath();
      c.arc(x, y, r, 0, TAU);
      c.arc(x + sd * r * 1.1, y + r * 0.3, r * 0.75, 0, TAU);
      c.fillStyle = fade(PAL.stoneD, 0.35 * (1 - q));
      c.fill();
      c.beginPath();
      c.arc(x + pen.lx * 0.4, y + pen.ly * 0.4, r * 0.86, 0, TAU);
      c.arc(x + sd * r * 1.1 + pen.lx * 0.4, y + r * 0.3 + pen.ly * 0.4, r * 0.62, 0, TAU);
      c.fillStyle = fade(PAL.white, 1 - q * q);
      c.fill();
    }
  }
  if (F.vein) {
    const k = 1 + 0.12 * sin(t * 14);
    c.save();
    c.translate(X(-0.52, 0.99), Y(0.99) - 1.5);
    c.scale(k, k);
    line('M3.08,2.39 Q0.42,0.79 0.28,3.89 M-2.39,3.08 Q-0.79,0.42 -3.89,0.28 M-3.08,-2.39 Q-0.42,-0.79 -0.28,-3.89 M2.39,-3.08 Q0.79,-0.42 3.89,-0.28', PAL.red, 1.5, true);
    c.restore();
  }
  if (F.bubble > 0) {
    // 鼻ちょうちん
    const r = 4.6 * F.bubble;
    const x = X(0.62, 0.47) + r * 0.8;
    const y = Y(0.47) - r * 0.55;
    if (pen.edge === 0) {
      c.fillStyle = fade(PAL.waterL, 0.72);
      oval(x, y, r, r);
      c.fill();
      c.lineWidth = 0.7;
      c.strokeStyle = fade(PAL.white, 0.95);
      c.stroke();
      c.fillStyle = PAL.white;
      oval(x + pen.lx * r * 0.5, y + pen.ly * r * 0.5, r * 0.22, r * 0.22);
      c.fill();
    }
  }
}

/** 全身の外側に縁を敷く */
function rim(p: HeroPose, w: number, col: string): void {
  pen.edge = w;
  pen.edgeCol = col;
  figure(p);
  pen.edge = 0;
}
// 半透明のときは、重なりが透けて見えないように、一度別の canvas に描いてから貼る
let ghost: HTMLCanvasElement | null = null;
function drawFaded(ctx: C2, p: HeroPose, alpha: number): void {
  const m = ctx.getTransform();
  const s = (p.scale ?? 1) * Math.sqrt(m.a * m.a + m.b * m.b);
  const y = p.y - (p.flipY ? -17 : 17) * (p.scale ?? 1);
  const r = Math.ceil(64 * s) + 4; // 飾りやはちまきまで入る広さ
  const ox = Math.round(m.a * p.x + m.c * y + m.e) - r;
  const oy = Math.round(m.b * p.x + m.d * y + m.f) - r;
  ghost ??= document.createElement('canvas');
  if (ghost.width < r * 2) ghost.width = ghost.height = r * 2;
  const g = ghost.getContext('2d')!;
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.clearRect(0, 0, r * 2, r * 2);
  g.setTransform(m.a, m.b, m.c, m.d, m.e - ox, m.f - oy);
  drawHero(g, { ...p, alpha: 1 });
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.globalAlpha *= alpha;
  ctx.drawImage(ghost, 0, 0, r * 2, r * 2, ox, oy, r * 2, r * 2);
  ctx.restore();
}

export function drawHero(ctx: C2, p: HeroPose): void {
  const alpha = p.alpha ?? 1;
  if (alpha <= 0.01) return;
  if (alpha < 0.99) {
    drawFaded(ctx, p, alpha);
    return;
  }
  c = pen.c = ctx;
  who = p.who;
  K = KIN[who];
  S = skinOf(who, p.outfit?.color ?? 0);
  const s = p.scale ?? 1;
  const f = p.face;
  const fy = p.flipY ? -1 : 1;
  const m = c.getTransform();
  den = Math.sqrt(m.a * m.a + m.b * m.b) * s;
  fine = den > 1.25;
  c.save();
  c.lineCap = 'round';
  c.lineJoin = 'round';
  c.translate(p.x, p.y - 17 * s * fy);
  const a = p.angle ?? 0;
  if (a) c.rotate(a);
  c.scale(f * s, fy * s);
  c.translate(0, 17);
  // 光は画面の左上から。体の向きや回転を打ち消して、体の座標に直す
  const gx = -0.55;
  const gy = -0.83;
  pen.lx = (gx * cos(a) + gy * sin(a)) * f;
  pen.ly = (-gx * sin(a) + gy * cos(a)) * fy;
  setPose(p);
  const pre = p.outfit ? HAT_ART[p.outfit.hat]?.pre : null;
  if (pre) {
    c.save();
    toHat(headRot());
    pre(p.t);
    c.restore();
  }
  const edge = clamp(3 - 0.24 * s, 2, 3); // 大きく描くときは台紙の縁を少し細くする
  if (p.aura) {
    const k = 1.2 * sin(p.t * 6);
    rim(p, edge + 7 + k, p.aura);
    rim(p, edge + 3.4 + k * 0.5, mix(p.aura, PAL.white, 0.6));
  }
  rim(p, edge, PAL.paperL);
  figure(p);
  c.restore();
}

/** 直前に drawHero で描いた主役の、顔の中心(両目の間)と傾き、両手の先。体の座標(足もとが原点)。落書きや持ち物を重ねるのに使う */
export const lastFace = (): { x: number; y: number; rot: number; hands: [number, number][] } => ({ x: X(K.fu, K.fv), y: Y(K.fv), rot: headRot() * 0.8, hands: [[h0[0], h0[1]], [h1[0], h1[1]]] });

// ---- 丸い顔 ----
const HEAD: [string, string, string, string] = [
  'M0,-12.6 C7,-12.6 10.8,-8.6 11.2,-1 C11.6,7.6 8.2,13 0,13 C-8.2,13 -11.6,7.6 -11.2,-1 C-10.8,-8.6 -7,-12.6 0,-12.6Z',
  'M0,-13 C7.6,-13 12.4,-8.4 13,-1 C13.6,7.4 8.6,13 0,13 C-8.6,13 -13.6,7.4 -13,-1 C-12.4,-8.4 -7.6,-13 0,-13Z',
  'M0,-12.4 C6.4,-12.4 10.8,-8 12.4,-1.4 C14.6,7 9.6,13 0,13 C-9.6,13 -14.6,7 -12.4,-1.4 C-10.8,-8 -6.4,-12.4 0,-12.4Z',
  'M0,-10.8 C10.4,-10.8 13.4,-9.4 13.8,1 C14.2,11.6 11.4,13 0,13 C-11.4,13 -14.2,11.6 -13.8,1 C-13.4,-9.4 -10.4,-10.8 0,-10.8Z',
];
interface IconFace {
  /** [奥の目x, 手前の目x, 目y, 奥の幅, 手前の幅, 高さ] */
  eye: [number, number, number, number, number, number];
  brow: [number, number]; // 長さと太さ
  mouth: number; // 口の高さ
  cheek: [number, number, number]; // 奥x 手前x y
}
const ICON: [IconFace, IconFace, IconFace, IconFace] = [
  { eye: [-3.8, 5, 2.2, 4.6, 4.3, 5.2], brow: [3, 1.7], mouth: 9.4, cheek: [-8.2, 10.4, 7.2] },
  { eye: [-4.1, 6, 0.6, 5, 4.6, 6], brow: [4.4, 2.9], mouth: 9.2, cheek: [-9.2, 12, 6.3] },
  { eye: [-4.1, 6, 0.6, 5, 4.6, 6], brow: [3.4, 2.1], mouth: 9.2, cheek: [-9.2, 12, 6.3] },
  { eye: [-5, 6.4, 1, 4.6, 4.3, 5.4], brow: [2.8, 2.2], mouth: 9, cheek: [-10, 12, 7] },
];
function faceIcon(): void {
  const m = who === MICHI;
  if (m) {
    solid('M-11,-7.4 C-14,-10.6 -17,-11.6 -19.4,-11 L-17,-7.6 L-19.8,-3.4 C-16.6,-3 -13.6,-3.8 -11,-5.4Z', S.cloth, S.clothD, '', 1.6);
  } else if (who === ZURE) drawMage(-1, -10.6, -0.1, 0.05, 0.86, false);
  solid(HEAD[who], S.base, mix(S.base, S.deep, 0.34), S.light, 3.6, 1.6);
  if (pen.edge > 0) {
    iconTop();
    return;
  }
  const q = ICON[who];
  c.save();
  c.clip(shape(HEAD[who]).p);
  if (F.gloom) {
    c.fillStyle = fade(PAL.indigoD, 0.4);
    c.beginPath();
    c.rect(-14, -14, 28, 7.6);
    for (let i = 0; i < 5; i++) c.rect(-11 + i * 5, -7, 2.4, 2 + (i % 2) * 2);
    c.fill();
  }
  else {
    c.fillStyle = CHEEK[who];
    oval(q.cheek[0], q.cheek[2], 2.8, 1.8);
    c.fill();
    oval(q.cheek[1], q.cheek[2] - 0.2, 2.4, 1.8);
    c.fill();
  }
  if (m) {
    c.fillStyle = S.clothD;
    c.fill(shape('M-14,-6.4 Q1,-2.4 14,-7.2 L14,-5.4 Q1,-0.4 -14,-4.4Z').p);
    c.fillStyle = S.cloth;
    c.fill(shape('M-14,-10.8 Q1,-6.6 14,-11.6 L14,-6.6 Q1,-1.8 -14,-5.8Z').p);
  }
  c.restore();
  const [e0, e1, ey, r0, r1, ry] = q.eye;
  drawEye(e0, ey, r0, ry, F.open0, 1);
  drawEye(e1, ey, r1, ry, F.open1, -1);
  const by = ey - 0.4 - ry + F.browY;
  const [bl, bw] = q.brow;
  drawBrow(e0 - 0.3, by, bl, F.browA, bw * F.browW, 1);
  drawBrow(e1 + 0.4, by - F.browD, bl * 0.91, F.browA - F.browD * 0.12, bw * F.browW, -1);
  if (F.mouth === 'open') F.mo = 0.55; // あごからはみ出さない開き方
  drawMouth(1.4, F.mouth === 'open' ? q.mouth - 1.2 : q.mouth, 1.12 * F.ms);
  iconTop();
  if (F.sweat) drop(-11.4, -5.6, 2.5, -0.35, PAL.waterL);
  if (F.tear) drop(e1 + 3.6, ey + 6.4, 2.1, 0, PAL.waterL);
  if (F.bubble > 0) {
    c.fillStyle = fade(PAL.waterL, 0.8);
    oval(8.6, 5.4, 4.4, 4.4);
    c.fill();
    c.lineWidth = 0.8;
    c.strokeStyle = PAL.white;
    c.stroke();
  }
}
/** 顔の手前にかぶさる飾り */
function iconTop(): void {
  R.sway = R.lobe = 0;
  c.save();
  if (who === TABI) {
    c.translate(0, -10.4);
    c.rotate(-0.04);
    c.scale(1.08, 1.08);
    kasa();
  } else if (who === NASAKE) drawBow(-1, -10.4, -0.05, 1.04);
  c.restore();
}
/** 丸い顔のアイコン。(x,y) が中心、r が顔の半径。結び目・髷・笠・リボンだけ少しはみ出す(上へ 0.75r まで) */
export function drawFace(ctx: C2, w: Seat, x: number, y: number, r: number, mood: HeroMood = 'normal'): void {
  const m = ctx.getTransform();
  const s = r / 14;
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(s, s);
  den = Math.sqrt(m.a * m.a + m.b * m.b) * s;
  stamp(ctx, `顔${w}${mood}`, -24, -32, 48, 52, den, (k) => {
    c = k;
    who = w;
    K = KIN[w];
    S = SKINS[w];
    fine = true;
    spin = 0.9;
    pen.lx = -0.55;
    pen.ly = -0.83;
    setMood(mood);
    pen.edge = 3.2;
    pen.edgeCol = PAL.paperL;
    faceIcon();
    pen.edge = 0;
    faceIcon();
  });
  ctx.restore();
}
