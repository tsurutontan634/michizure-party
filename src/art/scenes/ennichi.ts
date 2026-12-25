// 縁日: 夜の広場。まん中のやぐらから提灯の綱が四方へのび、足もとを盆踊りの輪がゆっくりまわる。
// ミニゲーム全部の背景になるので、賑わいは上と奥だけに集め、画面の中央から下は平らな広場のまま空けておく。
// 7章(ni)の藍と見分けがつくよう、紫に寄せる。
import { fade, hash, mix } from '../ink.ts';
import type { Theme } from '../theme.ts';
import { TAU, halo, lerp, loopX, poly, ridge, stamp, sugi, swell } from './kit.ts';
import { card, chochin, eaves, gable, hanabi, haze, kingyo, kumo, nobori, path, rope, sagAt, shape, umi, yatai } from './matsuri.ts';
import type { C2, Chochin, Roof, Shop, Yatai } from './matsuri.ts';
import type { Scene, SceneLayer } from './types.ts';

const INK = '#100c26'; // この舞台のいちばん暗い色
const GLOW = '#9a5f74'; // 祭りの灯りが空に映った色

/** 提灯の色。k が大きいほど夜に沈む */
const lamp = (th: Theme, deep: string, k: number): Chochin => ({
  body: mix(th.accent, deep, 0.32 + k),
  core: mix(th.light, deep, 0.2 + k),
  rib: mix(th.accent, deep, 0.6 + k * 0.5),
  cap: mix(deep, INK, 0.55),
});
/** 広場の土の色 */
const tsuchi = (th: Theme): string => mix(th.mid, GLOW, 0.26);

// ======== 空 ========
const SKY_W = 1280;
const sky: SceneLayer = {
  depth: 0.02,
  w: SKY_W,
  h: 420,
  bottom: 420,
  draw(c, w, h, th) {
    const [s0, s1, s2] = th.sky;
    const cols = [mix(s2, GLOW, 0.5), mix(s1, s2, 0.78), mix(s1, s2, 0.28), mix(s0, s1, 0.72), mix(s0, s1, 0.24)];
    c.fillStyle = cols[0];
    c.fillRect(0, 0, w, h);
    [286, 228, 158, 80].forEach((y, i) => {
      const f = swell(i + 71, [1, 2, 5]);
      const p = path((q) => {
        q.moveTo(-20, -20);
        for (let x = -20; x <= w + 20; x += 8) q.lineTo(x, y + f(x / w) * 14);
        q.lineTo(w + 20, -20);
        q.closePath();
      });
      card(c, p, cols[i + 1], { drop: fade(INK, 0.1), dk: 6 });
    });
    for (let i = 0; i < 64; i++) {
      const x = hash(i, 61) * w;
      const y = hash(i, 62) ** 1.3 * 230;
      const r = 0.5 + hash(i, 63) ** 2 * 1.2;
      c.fillStyle = fade('#d8c8de', 0.26 + hash(i, 64) * 0.36);
      c.fill(shape(x, y - r * 1.9, x + r * 0.7, y, x, y + r * 1.9, x - r * 0.7, y));
    }
    const smoke = (y: number, hh: number, rows: [number, number][], col: string): void =>
      card(c, path((p) => kumo(p, y, hh, hh * 0.42, rows, 30)), col, { hi: fade('#c8a8c4', 0.2), hk: 1.1 });
    smoke(196, 9, [[36, 170], [86, 270], [20, 214]], mix(s1, s2, 0.52));
    smoke(150, 8, [[930, 1060], [862, 1012]], mix(s1, s2, 0.16));
    smoke(222, 9, [[770, 930], [700, 868], [812, 960]], mix(s2, GLOW, 0.1));
  },
  live: (c, time, _th, n) => hanabi(c, time, n + 0.4, SKY_W, 0.8),
};

// ======== 遠景: 鎮守の森 ========
const far: SceneLayer = {
  depth: 0.07,
  w: 1400,
  h: 400,
  bottom: 400,
  draw(c, w, h, th) {
    const A = mix(th.far, th.sky[2], 0.5);
    const B = mix(th.far, th.sky[2], 0.2);
    umi(c, w, 262, 14, 20, 34, 5, h + 9, A, mix(A, GLOW, 0.4));
    // 杉。やぐらの後ろは空けて、左右を高く
    for (const [x, hh, half] of [[34, 176, 30], [92, 214, 36], [150, 168, 30], [806, 186, 31], [868, 222, 37], [930, 172, 30], [1108, 204, 35], [1164, 168, 29], [1286, 214, 36], [1346, 180, 31]] as const)
      loopX(c, w, x, 60, () => card(c, sugi(0, 372, hh, half, x), B, { hi: mix(B, GLOW, 0.3), hk: 1.4, lo: mix(B, th.mid, 0.4), lk: 4 }));
    umi(c, w, 300, 10, 22, 36, 6, h + 9, mix(B, th.mid, 0.2), mix(B, GLOW, 0.3));
    haze(c, w, h, 190, 350, GLOW, 0, 0.4);
  },
};

// ======== 人 ========
interface Yukata {
  cloth: string;
  dark: string;
  obi: string;
  skin: string;
  hair: string;
}
const NUNO = ['#6a74a8', '#a8647c', '#c8b8c4', '#5f8a94'];
const yukata = (i: number, T: string, k: number): Yukata => {
  const cloth = mix(NUNO[i % 4], T, k);
  return { cloth, dark: mix(cloth, INK, 0.3), obi: mix(['#d8a058', '#d0bcb4', '#84486a', '#d8a058'][i % 4], T, k), skin: mix('#dcae98', T, k), hair: mix(T, INK, 0.6) };
};
/** 手の位置 [左x, 左y, 右x, 右y]。0〜3 は盆踊りの振り、4 は手を下ろして立つ */
const POSE = [[-15, -42, 5, -48], [-16, -29, 16, -29], [-5, -48, 15, -42], [-3, -29, 4, -29], [-9, -18, 9, -18]] as const;
/** 浴衣の人。原点は足もと、背丈はおよそ 48。back は後ろ姿 */
function hito(c: C2, pose: number, k: Yukata, bun: boolean, back: boolean): void {
  const [lx, ly, rx, ry] = POSE[pose];
  c.save();
  c.rotate(pose === 0 ? -0.08 : pose === 2 ? 0.08 : 0);
  c.fillStyle = k.hair;
  c.fillRect(-6.4, -2, 5, 2.2);
  c.fillRect(1.6, -2, 5, 2.2);
  card(c, new Path2D('M-6.4 -34 Q0 -37 6.4 -34 L8.4 -3 Q0 -0.8 -8.4 -3 Z'), k.cloth, { lo: k.dark, lk: 3 });
  c.fillStyle = k.obi;
  c.fill(shape(-7, -26, 7, -26, 7.3, -19.6, -7.3, -19.6));
  if (back) c.fill(shape(-4.6, -28, 0, -25, 4.6, -28, 4, -19, 0, -22, -4, -19)); // 帯の結び目
  // 腕と、下がった袖
  for (const [s, x, y] of [[-1, lx, ly], [1, rx, ry]] as const) {
    const X = (t: number): number => lerp(s * 5, x, t);
    const Y = (t: number): number => lerp(-32, y, t);
    c.strokeStyle = k.skin;
    c.lineWidth = 2.8;
    c.beginPath();
    c.moveTo(X(0.5), Y(0.5));
    c.lineTo(x, y);
    c.stroke();
    c.fillStyle = s > 0 ? k.dark : k.cloth;
    c.fill(shape(X(0), Y(0) - 2.4, X(0.72), Y(0.72) - 2.5, X(0.72) + s * 0.8, Y(0.72) + 9, X(0.34), Y(0.34) + 8.6, X(0), Y(0) + 5));
  }
  if (bun) {
    c.fillStyle = k.hair;
    c.beginPath();
    c.arc(-2.4, -48.6, 3, 0, TAU);
    c.fill();
  }
  c.fillStyle = back ? k.hair : k.skin;
  c.beginPath();
  c.arc(0, -41.2, 5.9, 0, TAU);
  c.fill();
  c.fillStyle = k.hair;
  c.beginPath();
  c.arc(0, -42, 6.4, Math.PI * 0.95, Math.PI * 2.05);
  c.fill();
  c.restore();
}

// ======== やぐらと提灯の綱 ========
const YAGURA_W = 1680;
const YX = 480; // やぐらの中心
const FOOT = 342; // 奥の広場の、手前の足もと
const TANA = 1320; // 献灯の棚の中心
/** 提灯の綱 [x0, y0, x1, y1, たるみ, 提灯の数, はじめの大きさ, 終わりの大きさ, 沈める量]。奥から */
const TSUNA: readonly (readonly [number, number, number, number, number, number, number, number, number])[] = [
  ...[-1, 1].map((s) => [YX, 97, YX + s * 236, 198, 26, 8, 3.2, 4.3, 0.3] as const),
  [1000, 26, 1640, 26, 58, 17, 6, 6, 0.24],
  ...[-1, 1].map((s) => [YX, 97, YX + s * 404, 152, 40, 12, 3.4, 6.8, 0.17] as const),
  ...[-1, 1].map((s) => [TANA + s * 96, 158, TANA + s * 320, 24, 34, 8, 5, 9.6, 0.1] as const),
  ...[-1, 1].map((s) => [YX, 97, YX + s * 520, 24, 44, 13, 3.6, 10.6, 0.06] as const),
];
/** 綱につるす物の位置。いちばん手前の綱だけ、ところどころ金魚の提灯にする */
const TSURI = TSUNA.flatMap(([x0, y0, x1, y1, sag, n, r0, r1, k], i) =>
  Array.from({ length: n }, (_, j) => {
    const u = (j + 0.8) / (n + 0.4);
    const [x, y] = sagAt(x0, y0, x1, y1, sag, u);
    return { x, y, r: lerp(r0, r1, u), k, fish: i >= TSUNA.length - 2 && (j === 6 || j === 10), dir: x1 < x0 ? 1 : -1 };
  }),
);
/** 紅白の幕。下の縁は波の形 */
function maku(c: C2, x0: number, x1: number, y0: number, y1: number, n: number, red: string, white: string): void {
  const w = (x1 - x0) / n;
  for (let i = 0; i < n; i++) {
    const col = i % 2 ? white : red;
    const a = x0 + i * w;
    c.fillStyle = mix(col, INK, 0.04 + (i / n) * 0.2); // 右へ向かって陰る
    c.beginPath();
    c.moveTo(a, y0);
    c.lineTo(a + w + 0.3, y0);
    c.lineTo(a + w + 0.3, y1);
    c.quadraticCurveTo(a + w / 2, y1 + w * 0.34, a, y1);
    c.fill();
  }
  c.fillStyle = fade(INK, 0.2);
  c.fillRect(x0, y0, x1 - x0, (y1 - y0) * 0.12);
}
/** やぐら。下は紅白の幕、上は太鼓の舞台、瓦屋根に千鳥破風 */
function yagura(c: C2, T: string, th: Theme): void {
  const wood = mix('#80545c', T, 0.42);
  const hi = mix(wood, th.light, 0.3);
  const lo = mix(wood, INK, 0.42);
  const red = mix('#a5485a', T, 0.46);
  const white = mix('#dccdd0', T, 0.5);
  const roof: Roof = { base: mix(T, '#5a5684', 0.5), hi: mix(T, '#c8a8c0', 0.42), lo: mix(T, INK, 0.46), rib: mix(T, INK, 0.28) };
  const post = (x: number, y0: number, y1: number, w: number): void => {
    c.fillStyle = wood;
    c.fillRect(x - w / 2, y0, w, y1 - y0);
    c.fillStyle = hi;
    c.fillRect(x - w / 2, y0, w * 0.28, y1 - y0);
    c.fillStyle = lo;
    c.fillRect(x + w * 0.2, y0, w * 0.3, y1 - y0);
  };
  // 土台。幕の下から足と筋交いがのぞく
  c.strokeStyle = lo;
  c.lineWidth = 3;
  c.beginPath();
  c.moveTo(YX - 70, FOOT - 2);
  c.lineTo(YX, 300);
  c.lineTo(YX + 70, FOOT - 2);
  c.stroke();
  for (const s of [-1, 0, 1]) post(YX + s * 72, 240, FOOT, 7);
  // 画面のまん中に来る幕なので、縞は弱く(手前で遊ぶ2人と競わせない)
  maku(c, YX - 77, YX + 77, 246, 318, 13, mix(red, T, 0.3), mix(white, T, 0.42));
  // 舞台の奥の明るみ
  c.fillStyle = mix(th.light, T, 0.66);
  c.fillRect(YX - 62, 150, 124, 84);
  c.fillStyle = mix(th.light, T, 0.52);
  c.fill(shape(YX - 40, 150, YX + 40, 150, YX + 18, 234, YX - 18, 234));
  // 太鼓と、叩き手ふたり(腕は live)
  c.fillStyle = lo;
  c.fill(shape(YX - 15, 234, YX - 9, 214, YX + 9, 214, YX + 15, 234));
  card(c, path((p) => p.arc(YX, 201, 19, 0, TAU)), mix('#8a4a50', T, 0.36), { hi, hk: 1.6, lo, lk: 4 });
  c.fillStyle = white;
  c.beginPath();
  c.arc(YX, 201, 13.6, 0, TAU);
  c.fill();
  c.fillStyle = mix(red, INK, 0.2);
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * TAU - TAU / 4;
    c.beginPath();
    c.arc(YX + Math.cos(a) * 5.4, 201 + Math.sin(a) * 5.4, 3.8, 0, TAU);
    c.fill();
  }
  for (const s of [-1, 1]) {
    const x = YX + s * 40;
    c.fillStyle = mix(['#5a68a0', '#a05a72'][s < 0 ? 0 : 1], T, 0.42);
    c.fill(shape(x - 9, 234, x - 8, 204, x - 4, 199, x + 4, 199, x + 8, 204, x + 9, 234));
    c.fillStyle = mix('#dcae98', T, 0.4);
    c.beginPath();
    c.arc(x, 192, 6.4, 0, TAU);
    c.fill();
    c.fillStyle = mix(T, INK, 0.6);
    c.beginPath();
    c.arc(x, 191.4, 6.8, Math.PI * 0.98, Math.PI * 2.02);
    c.fill();
    c.fillStyle = white;
    c.fillRect(x - 6.8, 189.4, 13.6, 2.4);
  }
  for (const s of [-1, 1]) post(YX + s * 65, 146, 236, 7);
  // 床と高欄
  maku(c, YX - 84, YX + 84, 219, 234, 21, red, white);
  c.fillStyle = wood;
  c.fillRect(YX - 88, 216, 176, 3.4);
  c.fillStyle = hi;
  c.fillRect(YX - 88, 216, 176, 1.2);
  for (const s of [-1, 1]) {
    post(YX + s * 86, 212, 236, 5);
    c.fillStyle = hi;
    c.beginPath();
    c.arc(YX + s * 86, 210.6, 3.2, 0, TAU);
    c.fill();
  }
  card(c, shape(YX - 94, 235, YX + 94, 235, YX + 86, 246, YX - 86, 246), wood, { hi, hk: 1.8, lo, lk: 3, drop: fade(INK, 0.2), dk: 5 });
  // 屋根
  eaves(c, YX - 104, 151, 208, 33, 46, roof, 5.8, 5);
  gable(c, YX, 127, 84, 21, roof, mix(T, '#c0a0b4', 0.3));
  c.fillStyle = mix('#d8a657', T, 0.34);
  c.fillRect(YX - 1.4, 92, 2.8, 13);
  c.beginPath();
  c.arc(YX, 91, 4, 0, TAU);
  c.fill();
  const o = lamp(th, T, 0.08);
  for (let i = 0; i < 9; i++) chochin(c, YX - 88 + i * 22, 150, 6.8, o, 1.22);
}
/** 献灯の棚。屋根の下に、提灯を何段も並べる */
function kento(c: C2, T: string, th: Theme): void {
  const wood = mix('#80545c', T, 0.42);
  const lo = mix(wood, INK, 0.42);
  const roof: Roof = { base: mix(T, '#5a5684', 0.5), hi: mix(T, '#c8a8c0', 0.42), lo: mix(T, INK, 0.46), rib: mix(T, INK, 0.28) };
  c.fillStyle = mix(th.light, T, 0.78);
  c.fillRect(TANA - 101, 166, 202, 136);
  for (const s of [-1, 0, 1]) {
    c.fillStyle = wood;
    c.fillRect(TANA + s * 102 - 3.5, 160, 7, FOOT - 160);
    c.fillStyle = lo;
    c.fillRect(TANA + s * 102 + 0.6, 160, 2.9, FOOT - 160);
  }
  const o = lamp(th, T, 0.14);
  for (let r = 0; r < 4; r++) {
    c.fillStyle = lo;
    c.fillRect(TANA - 102, 170 + r * 33, 204, 2.6);
    for (let i = 0; i < 8; i++) chochin(c, TANA - 89 + i * 25.4, 171 + r * 33, 8.8, { ...o, body: (i + r) % 3 ? o.body : mix('#b8646c', T, 0.42) }, 1.2);
  }
  eaves(c, TANA - 122, 168, 244, 24, 30, roof, 5.8, 4);
}
/** いちばん手前の綱につるす、金魚の提灯。金魚は右向き */
function kinchan(s: C2, T: string, th: Theme): void {
  const red = mix('#c05c58', T, 0.4);
  const white = mix('#ecd8cc', T, 0.34);
  s.fillStyle = mix(T, INK, 0.55);
  s.fillRect(-0.6, 0, 1.2, 15);
  const p = path((q) => kingyo(q, 5, 25, 14));
  card(s, p, red, { hi: mix(red, '#ffd9b0', 0.4), hk: 1.3, lo: mix(red, INK, 0.3), lk: 2.6 });
  s.save();
  s.clip(p);
  s.fillStyle = mix(th.light, T, 0.34);
  s.beginPath();
  s.ellipse(6, 24, 8.4, 6.2, 0, 0, TAU);
  s.fill();
  s.fillStyle = white;
  s.fill(shape(-40, 28, 26, 30, 20, 40, -40, 44));
  s.strokeStyle = fade(mix(red, INK, 0.4), 0.7);
  s.lineWidth = 0.9;
  s.beginPath();
  for (const x of [-1, 4, 9]) {
    s.moveTo(x, 10);
    s.quadraticCurveTo(x + 4, 25, x, 40);
  }
  s.stroke();
  s.restore();
  s.fillStyle = white;
  s.beginPath();
  s.arc(13, 22, 3.7, 0, TAU);
  s.fill();
  s.fillStyle = mix(T, INK, 0.7);
  s.beginPath();
  s.arc(13.8, 22, 2, 0, TAU);
  s.fill();
}
const oku: SceneLayer = {
  depth: 0.14,
  w: YAGURA_W,
  h: 420,
  bottom: 420,
  draw(c, w, h, th) {
    const T = mix(th.far, th.sky[2], 0.34);
    const G = mix(tsuchi(th), GLOW, 0.2);
    const dark = mix(T, INK, 0.5);
    // 奥の広場。やぐらの足もとに灯りがたまる
    c.fillStyle = G;
    c.fillRect(0, FOOT - 8, w, h);
    c.fillStyle = mix(G, GLOW, 0.4);
    c.fillRect(0, FOOT - 8, w, 1.6);
    for (const [x, rx] of [[YX, 330], [TANA, 230]] as const)
      for (const k of [1, 0.7, 0.42]) {
        c.fillStyle = fade(th.light, 0.06);
        c.beginPath();
        c.ellipse(x, 354, rx * k, 21 * k, 0, 0, TAU);
        c.fill();
      }
    // 綱の柱
    for (const [x, y] of [[YX - 236, 188], [YX + 236, 188], [YX - 404, 142], [YX + 404, 142], [1000, 14], [1640, 14]] as const)
      loopX(c, w, x, 6, () => {
        c.fillStyle = dark;
        c.fillRect(-2.6, y, 5.2, FOOT - y);
        c.fillStyle = mix(T, '#b08a94', 0.3);
        c.fillRect(-2.6, y, 1.8, FOOT - y);
        c.beginPath();
        c.arc(0, y - 1, 3.6, 0, TAU);
        c.fill();
      });
    for (const [x, hh, col] of [[1142, 176, '#8c5a7a'], [1180, 154, '#5a66a0'], [1446, 160, '#8c5a66'], [1484, 178, '#6a5a96']] as const)
      nobori(c, x, FOOT, hh, mix(col, T, 0.5), dark, mix('#c8a8c0', T, 0.5), mix('#d8c9c4', T, 0.5));
    yagura(c, T, th);
    kento(c, T, th);
    haze(c, w, h, 150, FOOT, mix(th.sky[2], GLOW, 0.5), 0, 0.2);
    for (const [x0, y0, x1, y1, sag, , , r1] of TSUNA)
      loopX(c, w, (x0 + x1) / 2, Math.abs(x1 - x0) / 2, () => rope(c, (x0 - x1) / 2, y0, (x1 - x0) / 2, y1, sag, dark, 0.7 + r1 * 0.07));
    for (const { x, y, r, k, fish } of TSURI)
      if (!fish)
        loopX(c, w, x, 30, () => {
          if (r > 5) halo(c, 0, y + r * 1.6, r * 2.7, th.accent, 0.045, 2);
          chochin(c, 0, y, r, lamp(th, T, k), 1.2);
        });
  },
  live(c, time, th) {
    const T = mix(th.far, th.sky[2], 0.34);
    // 太鼓の叩き手の腕。左右かわるがわる
    c.lineCap = 'round';
    for (const s of [-1, 1]) {
      const up = Math.max(0, Math.sin(time * 5.2 + (s > 0 ? Math.PI : 0)));
      const x = YX + s * 34;
      const hx = x - s * (8 - 5 * up);
      const hy = 203 - 17 * up;
      c.strokeStyle = mix('#dcae98', T, 0.4);
      c.lineWidth = 3.4;
      c.beginPath();
      c.moveTo(x, 205);
      c.lineTo(hx, hy);
      c.stroke();
      c.strokeStyle = mix('#ecd8b8', T, 0.4);
      c.lineWidth = 2;
      c.beginPath();
      c.moveTo(hx, hy);
      c.lineTo(hx - s * (10 - 3 * up), hy - 1 - 8 * up);
      c.stroke();
    }
    // 盆踊りの輪。奥の半分を先に描き、やぐらの後ろに入る人は描かない
    const N = 18;
    const beat = time * 1.35;
    for (const front of [false, true])
      for (let i = 0; i < N; i++) {
        const a = (i / N) * TAU + time * 0.045;
        const q = Math.sin(a);
        if (q > 0 !== front) continue;
        const x = YX + Math.cos(a) * 268;
        if (!front && Math.abs(x - YX) < 100) continue;
        const b = beat - hash(i, 4) * 0.22;
        const pose = Math.floor(b) & 3;
        const v = i % 4;
        const cv = stamp(`en-h${v}${pose}`, 44, 60, (s) => {
          s.translate(22, 57);
          hito(s, pose, yukata(v, T, 0.42), v !== 0, false);
        });
        const z = 0.72 + q * 0.09;
        const y = 353 + q * 11 - Math.abs(Math.sin(b * Math.PI)) * 1.7;
        c.save();
        c.translate(x, y);
        c.scale(front ? -z : z, z);
        c.drawImage(cv, -22, -57, 44, 60);
        c.restore();
      }
    // 金魚の提灯がゆれる
    const fish = stamp('en-kin', 60, 46, (s) => {
      s.translate(30, 0);
      kinchan(s, T, th);
    });
    TSURI.forEach((t, i) => {
      if (t.fish) {
        const z = 0.66 + t.r * 0.052;
        c.save();
        c.translate(t.x, t.y);
        c.rotate(Math.sin(time * 1.2 + i * 1.7) * 0.1);
        c.scale(t.dir * z, z);
        c.drawImage(fish, -30, 0, 60, 46);
        c.restore();
      } else if (i % 5 === 2 && t.r > 5) {
        // 火のゆらぎ
        const a = Math.sin(time * (1 + hash(i, 5) * 0.9) + i * 2.4);
        if (a < 0.05) return;
        halo(c, t.x, t.y + t.r * 1.6, t.r * 2.2, th.light, 0.07 * a, 2);
      }
    });
  },
};

// ======== 屋台の並びと、手前の広場 ========
const MISE_W = 1560;
const BASE = 388;
/** 風車売りの藁づと。[x, 足もと] */
const WARA = [[610, 390], [1122, 391]] as const;
const HANE = [[0, -112], [-19, -104], [19, -103], [-28, -86], [-5, -90], [15, -85], [32, -81], [-20, -67], [4, -66], [24, -62]] as const;
const mise: SceneLayer = {
  depth: 0.27,
  w: MISE_W,
  h: 540,
  bottom: 540,
  draw(c, w, h, th) {
    const N = mix(th.mid, th.near, 0.3);
    const dark = mix(N, INK, 0.5);
    const G = tsuchi(th);
    c.fillStyle = G;
    c.fillRect(0, 372, w, h);
    c.fillStyle = mix(G, GLOW, 0.36);
    c.fillRect(0, 372, w, 1.6);
    const cloth = ['#8c5062', '#52588e', '#74568a', '#4a6a80', '#8a6450'];
    /** [中央, 幅, 高さ, 店, 布] */
    const shops: readonly (readonly [number, number, number, Shop, number])[] = [[98, 170, 116, 'kingyo', 0], [264, 130, 110, 'men', 1], [712, 134, 112, 'ame', 2], [872, 166, 118, 'kaza', 3], [1036, 134, 110, 'nabe', 4], [1216, 140, 114, 'men', 0], [1384, 162, 118, 'ame', 1]];
    // 店先にこぼれる灯り
    for (const [x, ww] of shops)
      loopX(c, w, x, ww, () => {
        for (const k of [1, 0.66]) {
          c.fillStyle = fade(th.light, 0.07);
          c.beginPath();
          c.ellipse(0, BASE + 5, ww * 0.68 * k, 15 * k, 0, 0, TAU);
          c.fill();
        }
      });
    const o = lamp(th, N, 0.14);
    shops.forEach(([x, ww, hh, shop, i], j) => {
      const lit = mix('#c08456', N, 0.62);
      const set: Yatai = { a: mix(cloth[i], N, 0.46), b: mix('#cfc0c4', N, 0.6), lit, litL: mix('#e2a868', N, 0.57), goods: mix(lit, dark, 0.6), post: mix(N, '#8a6a6a', 0.32), dark };
      loopX(c, w, x, ww / 2 + 18, () => {
        yatai(c, 0, BASE, ww, hh, shop, set, j % 2 > 0);
        for (const s of [-1, 1]) chochin(c, s * (ww / 2 + 3), BASE - hh + 31, 5.8, o, 1.3);
      });
    });
    for (const [x, hh, i] of [[1494, 150, 0], [1300, 138, 2]] as const) nobori(c, x, BASE, hh, mix(cloth[i], N, 0.5), dark, mix('#c8a8c0', N, 0.52), mix('#d8c9c4', N, 0.55));
    // 風車売り。藁づとに棒を刺す
    for (const [x, y] of WARA) {
      c.fillStyle = dark;
      c.fillRect(x - 1.6, y - 60, 3.2, 60);
      c.strokeStyle = mix(N, '#c8b098', 0.4);
      c.lineWidth = 1;
      c.beginPath();
      for (const [a, b] of HANE) {
        c.moveTo(x, y + b * 0.62 - 26);
        c.lineTo(x + a, y + b);
      }
      c.stroke();
      const straw = mix('#b89a78', N, 0.5);
      card(c, poly([[x - 8, y - 104], [x + 8, y - 104], [x + 10, y - 58], [x - 10, y - 58]], 4), straw, { hi: mix(straw, '#e6cfb0', 0.4), hk: 1.6, lo: mix(straw, N, 0.6), lk: 4 });
      c.fillStyle = mix(straw, dark, 0.6);
      for (const q of [-95, -81, -67]) c.fillRect(x - 9.6, y + q, 19.2, 1.8);
    }
    // 店先の客。後ろ姿なので、店のほうを見ている
    for (const [x, y, z, v] of [[54, 398, 0.98, 2], [80, 400, 0.72, 1], [196, 399, 0.94, 0], [318, 398, 1, 3], [664, 399, 0.96, 1], [688, 401, 0.7, 2], [806, 398, 0.98, 0], [924, 400, 0.94, 2], [980, 399, 0.72, 3], [1160, 398, 0.98, 1], [1262, 400, 0.94, 3], [1330, 399, 0.98, 2], [1356, 401, 0.7, 0], [1452, 398, 0.96, 1]] as const) {
      c.save();
      c.translate(x, y);
      c.scale(z, z);
      hito(c, 4, yukata(v, mix(N, INK, 0.12), 0.6), v % 2 > 0, true);
      c.restore();
    }
    haze(c, w, 372, 300, 372, G, 0, 0.12);
    // 手前へ来るほど暗く静かに。主役が動く所なので、模様は置かない
    [[424, 5, 0.32], [472, 6, 0.6], [518, 5, 0.86]].forEach(([y, amp, k], i) => {
      const f = swell(i + 90, [1, 2, 3]);
      const col = mix(G, th.near, k);
      card(c, ridge(w, h + 9, (x) => y + f(x / w) * amp, 8), col, { hi: mix(col, GLOW, 0.2), hk: 1.6 });
    });
  },
  live(c, time, th) {
    const N = mix(th.mid, th.near, 0.3);
    const cols = ['#b4667a', '#6a74a8', '#c9a25a', '#cfc0c4'];
    for (const [k, [x, y]] of WARA.entries())
      HANE.forEach(([a, b], i) => {
        const cv = stamp(`en-kaza${(i + k) % 4}`, 26, 26, (s) => {
          const col = mix(cols[(i + k) % 4], N, 0.42);
          s.translate(13, 13);
          for (let j = 0; j < 4; j++) {
            s.save();
            s.rotate((j / 4) * TAU);
            s.fillStyle = mix(col, INK, 0.34);
            s.fill(new Path2D('M0 0 L0 -11 Q8 -12 9 -5 Z'));
            s.fillStyle = col;
            s.fill(new Path2D('M0 0 L0 -11 Q4.6 -8 5 -3 Z'));
            s.restore();
          }
          s.fillStyle = mix('#e8d4b0', N, 0.3);
          s.beginPath();
          s.arc(0, 0, 1.8, 0, TAU);
          s.fill();
        });
        c.save();
        c.translate(x + a, y + b);
        // 風が来ると、そろって速くまわる
        c.rotate(time * (1.3 + hash(i, 7) * 0.9) + Math.sin(time * 0.6 + a * 0.02) * 2.2 + i);
        c.drawImage(cv, -11, -11, 22, 22);
        c.restore();
      });
  },
};

export const scene: Scene = { layers: [sky, far, oku, mise] };
