// 5章 磁。たたら場とからくり工場。炉の明かりを受けて、大歯車がゆっくり噛み合う。流れ落ちる湯(溶けた鉄)、ふいご、打ち続ける槌、鎖。
// 奥は炉に照らされた赤茶、手前は冷えた鉄の青。溶けた鉄は、足もとの溶岩と見間違えないよう、くすませて高い所にだけ置く。
import { fade, mix, pattern } from '../ink.ts';
import { clamp, dice, halo, kiri, lerp, loopX, poly, smooth, strata, suyari, TAU, wrap } from './kit.ts';
import type { Pt } from './kit.ts';
import type { Scene } from './types.ts';

type C2D = CanvasRenderingContext2D;
const PI = Math.PI;
const SKY = ['#251a28', '#30202c', '#3e2831', '#4f3237', '#643f40', '#784d48'];
const HAZE = ['#7d514b', '#6f484a', '#5c3e47'] as const;
const SHADOW = 'rgba(20,8,18,0.24)';
/** 溶けた鉄。縁・中・芯 */
const HOT = ['#b5653f', '#d18d57', '#e8bf86'] as const;

function sky(c: C2D, w: number, h: number): void {
  strata(c, w, h, SKY, [58, 122, 184, 240, 296], 61, 12, 'rgba(20,8,18,0.16)');
  // 奥の炉の明かり。ぼかさず、丸い紙を重ねる
  for (const [x, y, r] of [[300, 330, 250], [760, 350, 200]] as const) {
    for (let i = 0; i < 4; i++) {
      c.fillStyle = 'rgba(214,124,72,0.075)';
      c.beginPath();
      c.arc(x, y, r * (1 - i * 0.22), 0, TAU);
      c.fill();
    }
  }
}

/** いちばん奥の建屋。柱と梁の影絵と、遠くの炉の口 */
function hall(c: C2D, w: number, h: number): void {
  const o = h - 540;
  const p = new Path2D();
  const box = (x: number, y: number, a: number, b: number): void => p.rect(x, y, a, b);
  const cols = [70, 330, 610, 850, 1130];
  for (const x of cols) box(x - 11, -10, 22, h);
  for (const y of [o + 72, o + 232]) box(-20, y, w + 40, 13);
  // 筋交いと、梁の上の束
  cols.forEach((x, i) => {
    const n = i + 1 < cols.length ? cols[i + 1] : cols[0] + w;
    const m = (x + n) / 2;
    for (const d of [0, -w]) {
      p.addPath(poly([[m + d - 5, o - 20], [m + d + 5, o - 20], [m + d + 5, o + 74], [m + d - 5, o + 74]]));
      p.addPath(poly([[x + d + 8, o + 150], [x + d + 60, o + 82], [x + d + 72, o + 82], [x + d + 8, o + 166]]));
      p.addPath(poly([[n + d - 8, o + 150], [n + d - 60, o + 82], [n + d - 72, o + 82], [n + d - 8, o + 166]]));
      p.addPath(poly([[m + d, o - 4], [x + d + 8, o + 74], [x + d + 26, o + 74], [m + d, o + 8]]));
      p.addPath(poly([[m + d, o - 4], [n + d - 8, o + 74], [n + d - 26, o + 74], [m + d, o + 8]]));
    }
  });
  c.fillStyle = 'rgba(28,14,26,0.34)';
  c.fill(p);
  c.fillStyle = 'rgba(255,190,130,0.09)';
  for (const x of cols) c.fillRect(x - 11, -10, 4, h);
  for (const y of [o + 72, o + 232]) c.fillRect(-20, y, w + 40, 3);
  // 遠くの炉
  for (const [x, s] of [[200, 1], [470, 0.82], [728, 0.94], [1000, 1.06], [1200, 0.76]] as const)
    loopX(c, w, x, 80, () => {
      c.translate(0, o + 338);
      c.scale(s, s);
      kiri(c, new Path2D('M-46 0 L-36 -74 Q0 -88 36 -74 L46 0 Z'), { base: '#6b4340', shade: '#593839', light: '#80524a', k: 12, kl: 4, drop: 6, dropCol: SHADOW });
      c.fillStyle = '#4c2f34';
      c.fill(new Path2D('M-21 0 L-21 -24 C-21 -46 21 -46 21 -24 L21 0 Z'));
      c.fillStyle = HOT[0];
      c.fill(new Path2D('M-16 0 L-16 -22 C-16 -39 16 -39 16 -22 L16 0 Z'));
      c.fillStyle = HOT[1];
      c.fill(new Path2D('M-10 0 L-10 -14 C-10 -27 10 -27 10 -14 L10 0 Z'));
      kiri(c, poly([[-15, -78], [15, -78], [12, -200], [-12, -200]], 1), { base: '#5c3a3c', shade: '#4d3036', k: 9 });
    });
  c.fillStyle = HAZE[0];
  c.fill(suyari([[w * 0.1, w * 0.26], [w * 0.04, w * 0.34]], o + 306, 12));
  c.fill(suyari([[w * 0.5, w * 0.62], [w * 0.44, w * 0.7], [w * 0.4, w * 0.64]], o + 298, 12));
  c.fill(suyari([[w * 0.82, w * 0.94], [w * 0.76, w * 0.9]], o + 308, 12));
  c.fillRect(0, o + 330, w, h);
}

// ---- 歯車 ----
interface Gear {
  x: number;
  y: number;
  /** 歯の数 */
  z: number;
  /** 時刻 0 の向き */
  a: number;
  /** 回る速さと向き(親を1とする) */
  s: number;
}
/** 親 p の phi の向きに、ぴったり噛み合う歯車を置く */
function mesh(p: Gear, m: number, z: number, phi: number): Gear {
  const d = ((p.z + z) * m) / 2;
  const u = ((phi - p.a) * p.z) / TAU;
  return { x: p.x + Math.cos(phi) * d, y: p.y + Math.sin(phi) * d, z, a: phi + PI - (TAU / z) * (0.5 - u), s: (-p.s * p.z) / z };
}
/** 親から順につないだ歯車の列。next は [歯の数, 向き, 親の番号] */
function train(m: number, x: number, y: number, z: number, next: readonly (readonly [number, number, number])[]): Gear[] {
  const g: Gear[] = [{ x, y, z, a: 0, s: 1 }];
  for (const [n, phi, i] of next) g.push(mesh(g[i], m, n, phi));
  return g;
}
const shapes = new Map<string, Path2D>();
function gearPath(z: number, m: number): Path2D {
  const key = `${z}/${m}`;
  let p = shapes.get(key);
  if (p) return p;
  p = new Path2D();
  const rp = (z * m) / 2;
  const tip = rp + m * 0.86;
  const root = rp - m;
  const q = TAU / z;
  for (let i = 0; i < z; i++) {
    for (const [k, r] of [[-0.31, root], [-0.19, tip], [0.19, tip], [0.31, root]] as const) p.lineTo(Math.cos((i + k) * q) * r, Math.sin((i + k) * q) * r);
  }
  p.closePath();
  if (z >= 14) {
    // 腕を残して、間を切り抜く
    const n = z >= 26 ? 8 : z >= 18 ? 6 : 5;
    const r1 = rp * 0.36;
    const r2 = root - m * 1.5;
    const g = m * 0.85;
    for (let i = 0; i < n; i++) {
      const a0 = (i / n) * TAU;
      const a1 = ((i + 1) / n) * TAU;
      const e1 = Math.asin(g / r1);
      const e2 = Math.asin(g / r2);
      p.moveTo(Math.cos(a0 + e2) * r2, Math.sin(a0 + e2) * r2);
      p.arc(0, 0, r2, a0 + e2, a1 - e2);
      p.lineTo(Math.cos(a1 - e1) * r1, Math.sin(a1 - e1) * r1);
      p.arc(0, 0, r1, a1 - e1, a0 + e1, true);
      p.closePath();
    }
  } else {
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * TAU + 0.4;
      p.moveTo(Math.cos(a) * rp * 0.52 + rp * 0.15, Math.sin(a) * rp * 0.52);
      p.arc(Math.cos(a) * rp * 0.52, Math.sin(a) * rp * 0.52, rp * 0.15, 0, TAU);
    }
  }
  shapes.set(key, p);
  return p;
}
interface Metal {
  base: string;
  dark: string;
  hi: string;
  pin: string;
}
/** 歯車1つ。光と影は回さず、いつも左上から */
function gear(c: C2D, g: Gear, m: number, a: number, o: Metal): void {
  const p = gearPath(g.z, m);
  const rp = (g.z * m) / 2;
  const rim = rp - m * 1.7;
  c.save();
  c.translate(g.x, g.y);
  c.save();
  c.rotate(a);
  c.fillStyle = o.base;
  c.fill(p, 'evenodd');
  if (g.z >= 14) {
    c.fillStyle = o.dark;
    c.beginPath();
    for (let i = 0; i < 8; i++) {
      const b = (i / 8) * TAU + 0.2;
      c.moveTo(Math.cos(b) * rim + m * 0.24, Math.sin(b) * rim);
      c.arc(Math.cos(b) * rim, Math.sin(b) * rim, m * 0.24, 0, TAU);
    }
    c.fill();
  }
  c.restore();
  c.lineCap = 'round';
  c.lineWidth = m * 0.42;
  c.strokeStyle = o.hi;
  c.beginPath();
  c.arc(0, 0, rp - m * 1.12, PI * 1.02, PI * 1.5);
  c.stroke();
  c.strokeStyle = o.dark;
  c.beginPath();
  c.arc(0, 0, rp - m * 1.12, PI * 0.02, PI * 0.5);
  c.stroke();
  const h = Math.max(m * 1.2, rp * 0.2);
  for (const [r, dx, col] of [[h, 0, o.dark], [h * 0.92, -m * 0.12, o.hi], [h * 0.8, m * 0.06, o.base], [h * 0.36, 0, o.pin]] as const) {
    c.fillStyle = col;
    c.beginPath();
    c.arc(dx, dx * 1.5, r, 0, TAU);
    c.fill();
  }
  c.restore();
}
function gears(c: C2D, list: readonly Gear[], m: number, t: number, o: Metal): void {
  for (const g of list) gear(c, g, m, g.a + g.s * t, o);
}
/** 歯車の落ち影。回しても形がほとんど変わらないので、輪だけを焼いておく */
function gearShadow(c: C2D, g: Gear, m: number): void {
  const rp = (g.z * m) / 2;
  const p = new Path2D();
  const x = g.x + m * 0.7;
  const y = g.y + m;
  p.arc(x, y, rp + m * 0.1, 0, TAU);
  if (g.z >= 14) p.arc(x, y, rp - m * 2.6, 0, TAU, true);
  p.moveTo(x + rp * 0.34, y);
  p.arc(x, y, rp * 0.34, 0, TAU);
  c.fillStyle = SHADOW;
  c.fill(p);
}

const FAR: Metal = { base: '#5d3b3e', dark: '#4a2f35', hi: '#7a5049', pin: '#3b2630' };
const FAR_M = 9;
const FAR_G = [
  ...train(FAR_M, 236, 470, 34, [[14, -0.62, 0], [20, 0.5, 1]]),
  ...train(FAR_M, 1080, 430, 26, [[16, 2.72, 0], [12, -0.9, 0]]),
];
/** 歯車を支える腕木と、からくりの櫓時計 */
const CLOCK: Pt = [794, 590];
function stands(c: C2D, w: number, h: number): void {
  const wood = { base: '#573739', shade: '#482e34', light: '#6c4542', k: 7, kl: 3, drop: 6, dropCol: SHADOW };
  for (const g of FAR_G) {
    loopX(c, w, g.x, 200, () => gearShadow(c, { ...g, x: 0 }, FAR_M));
    loopX(c, w, g.x, 60, () => {
      kiri(c, poly([[-9, g.y], [9, g.y], [13, h], [-13, h]]), wood);
      kiri(c, poly([[-22, g.y - 14], [22, g.y - 14], [16, g.y + 16], [-16, g.y + 16]], 3), wood);
    });
  }
  // 櫓時計
  c.save();
  c.translate(CLOCK[0], CLOCK[1]);
  kiri(c, poly([[-46, -122], [46, -122], [74, 70], [-74, 70]], 2), { base: '#6b4641', shade: '#573839', light: '#825850', k: 18, kl: 4, drop: 9, dropCol: SHADOW });
  c.fillStyle = 'rgba(30,14,24,0.22)';
  for (const y of [-92, -40, 14]) c.fillRect(-72 + (y + 122) * -0.146 + 26, y, 92 + (y + 122) * 0.292 - 0, 3);
  kiri(c, poly([[-54, -214], [54, -214], [54, -122], [-54, -122]], 3), { base: '#785049', shade: '#61403f', light: '#926259', k: 12, kl: 4, drop: 7, dropCol: SHADOW });
  const d = new Path2D();
  d.arc(0, -168, 35, 0, TAU);
  kiri(c, d, { base: '#b48d68', shade: '#997355', light: '#cba67c', k: 7, kl: 3 });
  c.fillStyle = '#6a4540';
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * TAU;
    c.save();
    c.translate(Math.cos(a) * 28, -168 + Math.sin(a) * 28);
    c.rotate(a);
    c.fillRect(-3, -1.1, i % 3 ? 5 : 8, i % 3 ? 2.2 : 3);
    c.restore();
  }
  // 鈴と柱
  for (const x of [-40, 40]) c.fillRect(x - 3, -256, 6, 44);
  kiri(c, new Path2D('M-34 -238 C-34 -284 34 -284 34 -238 L40 -232 L-40 -232 Z'), { base: '#8f6a52', shade: '#735244', light: '#ae8565', k: 10, kl: 4, drop: 5, dropCol: SHADOW });
  c.restore();
  c.fillStyle = HAZE[0];
  c.fill(suyari([[w * 0.36, w * 0.5], [w * 0.3, w * 0.58]], h - 230, 13));
  c.fill(suyari([[w * 0.7, w * 0.84], [w * 0.64, w * 0.94], [w * 0.72, w * 0.88]], h - 238, 13));
  c.fill(suyari([[w * 0.03, w * 0.14], [w * 0.06, w * 0.22]], h - 224, 13));
  c.fillRect(0, h - 202, w, h);
}

// ---- 炉のまわり ----
const Y = 660; // 中景の絵の中での、床の高さ
const RO = 470;
const YU: Pt = [1064, Y - 268];
const TSUCHI = 1420;
const wood = { base: '#7a4f42', shade: '#613d38', light: '#946352', k: 8, kl: 3, drop: 7, dropCol: SHADOW };
const iron = { base: '#4d4854', shade: '#3b3742', light: '#686270', k: 8, kl: 3, drop: 7, dropCol: SHADOW };
const clay = { base: '#8d6052', shade: '#714a45', light: '#ab7a66', k: 16, kl: 4, drop: 9, dropCol: SHADOW };

function works(c: C2D, w: number, h: number): void {
  // 奥の煙突。上までのびる
  for (const [x, hw, seed] of [[690, 34, 3], [1240, 44, 5], [1700, 38, 7]] as const) {
    kiri(c, poly([[x - hw * 0.82, -20], [x + hw * 0.82, -20], [x + hw, Y + 20], [x - hw, Y + 20]]), { base: '#6a4442', shade: '#54363a', light: '#7f554e', k: hw * 0.5, kl: 5, drop: 9, dropCol: SHADOW });
    const r = dice(seed);
    c.fillStyle = 'rgba(36,18,28,0.2)';
    for (let y = 30; y < Y; y += 23) for (let i = 0; i < 3; i++) if (r() < 0.5) c.fillRect(x - hw * 0.7 + i * hw * 0.5 + r.in(0, 5), y, hw * r.in(0.24, 0.4), 9);
    for (let y = 120; y < Y; y += 190) kiri(c, poly([[x - hw - 5, y], [x + hw + 5, y], [x + hw + 5, y + 14], [x - hw - 5, y + 14]], 2), iron);
  }
  // 湯の落ちる樋と受け皿
  const [ux, uy] = YU;
  kiri(c, poly([[ux - 250, uy - 46], [ux - 8, uy - 24], [ux + 14, uy - 24], [ux + 14, uy + 6], [ux - 14, uy + 6], [ux - 250, uy - 14]], 3), clay);
  c.fillStyle = HOT[0];
  c.fill(poly([[ux - 250, uy - 46], [ux + 10, uy - 22], [ux + 10, uy - 14], [ux - 250, uy - 37]], 2));
  c.fillStyle = HOT[1];
  c.fill(poly([[ux - 250, uy - 43], [ux + 8, uy - 19], [ux + 8, uy - 16], [ux - 250, uy - 39]], 1));
  for (const dx of [-210, -120]) kiri(c, poly([[ux + dx - 8, uy + dx * 0.1 + 4], [ux + dx + 8, uy + dx * 0.1 + 4], [ux + dx + 11, Y], [ux + dx - 11, Y]], 1), iron);
  kiri(c, new Path2D(`M${ux - 76} ${Y - 56} L${ux + 76} ${Y - 56} C${ux + 70} ${Y - 10} ${ux + 44} ${Y} ${ux + 38} ${Y} L${ux - 38} ${Y} C${ux - 44} ${Y} ${ux - 70} ${Y - 10} ${ux - 76} ${Y - 56} Z`), { ...iron, k: 16 });
  kiri(c, poly([[ux - 84, Y - 64], [ux + 84, Y - 64], [ux + 80, Y - 50], [ux - 80, Y - 50]], 4), iron);
  c.fillStyle = HOT[0];
  c.beginPath();
  c.ellipse(ux, Y - 63, 74, 8, 0, 0, TAU);
  c.fill();
  c.fillStyle = HOT[1];
  c.beginPath();
  c.ellipse(ux, Y - 63, 52, 5, 0, 0, TAU);
  c.fill();

  // 炉。粘土の舟形の釜に、左右のふいごから風を送る
  c.save();
  c.translate(RO, Y);
  for (const s of [-1, 1]) {
    for (let i = 0; i < 3; i++) kiri(c, poly([[s * 108, -26 - i * 13], [s * 178, -44 - i * 9], [s * 178, -36 - i * 9], [s * 108, -17 - i * 13]], 2), { ...wood, drop: 3 });
    // ふいごの箱
    kiri(c, poly([[s * 168, -64], [s * 262, -64], [s * 262, 0], [s * 168, 0]].map(([a, b]) => [a, b] as Pt), 3), wood);
    c.fillStyle = 'rgba(36,18,28,0.22)';
    for (const y of [-46, -28, -12]) c.fillRect(Math.min(s * 168, s * 262), y, 94, 2);
  }
  kiri(c, new Path2D('M-128 0 L-112 -96 Q-110 -104 -100 -104 L100 -104 Q110 -104 112 -96 L128 0 Z'), clay);
  c.save();
  c.beginPath();
  c.rect(-130, -104, 260, 104);
  c.clip();
  c.fillStyle = pattern(c, 'asanoha', fade('#5c3a3c', 0.24), 1.3);
  c.fill(new Path2D('M-124 -20 L-112 -96 L112 -96 L124 -20 Z'));
  c.restore();
  kiri(c, poly([[-134, -22], [134, -22], [140, 0], [-140, 0]], 2), { ...clay, base: '#7a5149', k: 8 });
  // ほど穴(風と炎の見える穴)
  for (let i = 0; i < 7; i++) {
    const x = (i - 3) * 30;
    for (const [r, col] of [[10, '#553539'], [7.4, HOT[0]], [5, HOT[1]], [2.4, HOT[2]]] as const) {
      c.fillStyle = col;
      c.beginPath();
      c.arc(x, -44, r, 0, TAU);
      c.fill();
    }
  }
  c.fillStyle = '#553539';
  c.fill(poly([[-96, -104], [96, -104], [90, -94], [-90, -94]], 2));
  c.restore();

  // 槌の台と金床
  c.save();
  c.translate(TSUCHI, Y);
  for (const x of [92, 124]) kiri(c, poly([[x - 9, -150], [x + 9, -150], [x + 13, 0], [x - 13, 0]], 2), wood);
  kiri(c, poly([[-74, -44], [-14, -44], [-20, -30], [-30, -24], [-26, 0], [-62, 0], [-58, -24], [-84, -32]], 2), { ...iron, k: 10 });
  c.restore();

  // 玉鋼と炭俵
  const r = dice(33);
  for (const x of [846, 1560]) {
    for (let j = 0; j < 3; j++) for (let i = 0; i < 4 - j; i++) {
      const X = x + (i - (3 - j) / 2) * 34 + r.in(-3, 3);
      const y = Y - j * 17;
      kiri(c, poly([[X - 18, y], [X - 14, y - 17], [X + 14, y - 17], [X + 18, y]], 2), { base: mix('#6a6572', '#8d6052', r.in(0, 0.3)), shade: '#4b4651', light: '#8d8794', k: 6, kl: 3, drop: 3, dropCol: SHADOW });
    }
  }
  for (const [x, y] of [[80, 0], [132, 0], [106, -40], [1800, 0]] as const) loopX(c, w, x, 40, () => {
    const p = new Path2D();
    p.ellipse(0, Y - 21 + y, 26, 22, 0, 0, TAU);
    kiri(c, p, { base: '#866049', shade: '#6b4a3e', light: '#a17a5c', k: 8, kl: 3, drop: 5, dropCol: SHADOW });
    c.strokeStyle = '#6b4a3e';
    c.lineWidth = 2;
    for (const q of [15, 8]) {
      c.beginPath();
      c.ellipse(0, Y - 21 + y, q * 1.14, q, 0, 0, TAU);
      c.stroke();
    }
  });

  c.fillStyle = HAZE[1];
  c.fill(suyari([[w * 0.06, w * 0.15], [w * 0.02, w * 0.21]], Y - 26, 13));
  c.fill(suyari([[w * 0.36, w * 0.46], [w * 0.32, w * 0.52]], Y - 22, 13));
  c.fill(suyari([[w * 0.66, w * 0.74], [w * 0.62, w * 0.8]], Y - 24, 13));
  c.fill(suyari([[w * 0.86, w * 0.95], [w * 0.82, w * 0.93]], Y - 26, 13));
  c.fillRect(0, Y - 2, w, h);
}

/** 炎。先のゆれる紙を3枚重ねる */
function flame(c: C2D, x: number, y: number, w: number, h: number, t: number, n: number): void {
  for (const [k, col] of [[1, HOT[0]], [0.7, HOT[1]], [0.4, HOT[2]]] as const) {
    c.fillStyle = col;
    c.beginPath();
    c.moveTo(x - (w / 2) * lerp(1, k, 0.4), y);
    const W = w * lerp(1, k, 0.4);
    for (let i = 0; i < n; i++) {
      const a = x - W / 2 + (i / n) * W;
      const b = a + W / n;
      const hh = h * k * (0.72 + 0.28 * Math.sin(t * 5.3 + i * 2.1 + k * 4)) * (0.72 + 0.28 * Math.sin((i + 0.5) / n * PI));
      const tip = (a + b) / 2 + Math.sin(t * 3.7 + i * 1.7) * (W / n) * 0.24;
      c.quadraticCurveTo(a + (b - a) * 0.05, y - hh * 0.6, tip, y - hh);
      c.quadraticCurveTo(b - (b - a) * 0.05, y - hh * 0.5, b, i < n - 1 ? y - h * k * 0.2 : y);
    }
    c.fill();
  }
}
/** 上から落ちる湯の帯 */
function pour(c: C2D, x: number, y0: number, y1: number, t: number): void {
  for (const [q, col] of [[9, HOT[0]], [6, HOT[1]], [2.4, HOT[2]]] as const) {
    c.fillStyle = col;
    c.beginPath();
    c.moveTo(x - 6 - q, y0);
    const L = y1 - y0;
    for (let i = 0; i <= 12; i++) c.lineTo(x + 2 - q + Math.sin(i * 1.1 - t * 7) * 1.3, y0 + (i / 12) * L);
    for (let i = 12; i >= 0; i--) c.lineTo(x + 2 + q + Math.sin(i * 1.1 - t * 7 + 1.4) * 1.3, y0 + (i / 12) * L);
    c.fill();
  }
  // 受け皿ではねる
  c.fillStyle = HOT[2];
  c.beginPath();
  for (let i = 0; i < 6; i++) {
    const k = wrap(t * 1.7 + i / 6, 1);
    const d = (i % 2 ? 1 : -1) * (6 + i * 4) * k * 1.6;
    const r = 2.2 * (1 - k);
    const y = y1 - Math.sin(k * PI) * (14 + (i % 3) * 7);
    c.moveTo(x + d + r, y);
    c.arc(x + 2 + d, y, r, 0, TAU);
  }
  c.fill();
}
function hammer(c: C2D, x: number, t: number): void {
  // ゆっくり上がって、すとんと落ちる
  const P = 2.4;
  const u = wrap(t, P) / P;
  const lift = u < 0.68 ? smooth(u / 0.68) : u < 0.76 ? 1 : 1 - clamp((u - 0.76) / 0.07, 0, 1) ** 2;
  const since = (u - 0.83) * P;
  c.save();
  c.translate(x, Y);
  if (since > 0 && since < 0.36) {
    c.fillStyle = HOT[2];
    c.globalAlpha = 1 - since / 0.36;
    c.beginPath();
    for (let i = 0; i < 9; i++) {
      const a = -PI * (0.04 + (0.92 * i) / 8);
      const l = 26 + since * 190 * (0.7 + (i % 3) * 0.2);
      c.moveTo(-44 + Math.cos(a) * l, -46 + Math.sin(a) * l + since * 60);
      c.lineTo(-44 + Math.cos(a + 0.05) * (l - 15), -46 + Math.sin(a + 0.05) * (l - 15) + since * 60);
      c.lineTo(-44 + Math.cos(a - 0.05) * (l - 15), -46 + Math.sin(a - 0.05) * (l - 15) + since * 60);
    }
    c.fill();
    c.globalAlpha = 1;
  }
  c.translate(108, -96);
  c.rotate(0.02 + lift * 0.36);
  c.fillStyle = SHADOW;
  c.fillRect(-176, -4, 232, 20);
  c.fillStyle = '#7a4f42';
  c.fillRect(-180, -10, 232, 19);
  c.fillStyle = '#946352';
  c.fillRect(-180, -10, 232, 5);
  c.fillStyle = '#4d4854';
  c.fillRect(-174, -32, 46, 74);
  c.fillStyle = '#686270';
  c.fillRect(-174, -32, 46, 5);
  c.fillRect(-174, -32, 6, 74);
  c.fillStyle = '#3b3742';
  c.fillRect(-138, -27, 10, 69);
  c.fillRect(-174, 34, 46, 8);
  c.fillStyle = '#4d4854';
  c.beginPath();
  c.arc(0, 0, 9, 0, TAU);
  c.fill();
  c.restore();
}
/** ふいごの天秤。左右が交互に沈む */
function bellows(c: C2D, x: number, t: number): void {
  const k = Math.sin(t * 1.5);
  for (const s of [-1, 1]) {
    const h = 26 + s * k * 12;
    const X = x + s * 215;
    c.fillStyle = '#5a393a';
    c.beginPath();
    c.moveTo(X - 40, Y - 64);
    for (let i = 1; i <= 4; i++) c.lineTo(X - 40 + (i % 2 ? 7 : 0), Y - 64 - (h * i) / 4);
    for (let i = 4; i >= 0; i--) c.lineTo(X + 40 - (i % 2 ? 7 : 0), Y - 64 - (h * i) / 4);
    c.fill();
    c.fillStyle = '#7a4f42';
    c.fillRect(X - 45, Y - 72 - h, 90, 9);
    c.fillStyle = '#946352';
    c.fillRect(X - 45, Y - 72 - h, 90, 3);
  }
}

// ---- 手前の鉄 ----
const COLD: Metal = { base: '#3a323e', dark: '#2c2631', hi: '#524754', pin: '#221d28' };
const NEAR_M = 13;
/** 絵の上の余白。高く登ると手前の絵は少し下がるので、鎖の切れ端が見えないだけ足しておく */
const TOP = 130;
const NEAR_G = [...train(NEAR_M, 214, TOP - 34, 24, [[12, 0.5, 0]]), ...train(NEAR_M, 1096, TOP - 52, 28, [[10, 2.5, 0]])];
/** 鎖。表向きと横向きの輪を交互に */
function chain(c: C2D, x: number, y0: number, y1: number, s: number): void {
  const step = 17 * s;
  for (const [dx, dy, col] of [[2.4, 3.6, SHADOW], [0, 0, '#3a323e'], [-0.7 * s, -0.9 * s, '#5a4f5c']] as const) {
    c.strokeStyle = col;
    c.beginPath();
    let i = 0;
    for (let y = y1; y > y0 - step; y -= step, i++) {
      if (i % 2) {
        c.moveTo(x + dx, y + dy - 7 * s);
        c.lineTo(x + dx, y + dy + 7 * s);
      } else {
        c.moveTo(x + dx + 5.4 * s, y + dy);
        c.ellipse(x + dx, y + dy, 5.4 * s, 9.4 * s, 0, 0, TAU);
      }
    }
    c.lineWidth = (col === '#5a4f5c' ? 1.3 : 4) * s;
    c.stroke();
  }
}
function chains(c: C2D, w: number, h: number): void {
  const hook = (x: number, y: number, s: number): void => {
    chain(c, x, -20, y, s);
    kiri(c, new Path2D(`M${x - 5 * s} ${y + 6 * s} L${x + 5 * s} ${y + 6 * s} L${x + 5 * s} ${y + 22 * s} C${x + 26 * s} ${y + 28 * s} ${x + 22 * s} ${y + 60 * s} ${x} ${y + 60 * s} C${x - 17 * s} ${y + 60 * s} ${x - 23 * s} ${y + 46 * s} ${x - 20 * s} ${y + 36 * s} L${x - 11 * s} ${y + 40 * s} C${x - 11 * s} ${y + 49 * s} ${x - 6 * s} ${y + 52 * s} ${x} ${y + 51 * s} C${x + 12 * s} ${y + 50 * s} ${x + 13 * s} ${y + 34 * s} ${x - 5 * s} ${y + 30 * s} Z`), { base: '#40374a', shade: '#2e2835', light: '#5d5262', k: 4, kl: 2, drop: 6, dropCol: SHADOW });
  };
  void h;
  for (const g of NEAR_G) loopX(c, w, g.x, 220, () => gearShadow(c, { ...g, x: 0 }, NEAR_M));
  hook(400, TOP + 214, 1);
  hook(450, TOP + 128, 0.8);
  // 湯を汲む鍋(冷えている)
  const [x, y] = [724, TOP + 250];
  chain(c, x, -20, y - 54, 0.9);
  c.strokeStyle = '#3a323e';
  c.lineWidth = 5;
  c.beginPath();
  c.moveTo(x - 46, y);
  c.quadraticCurveTo(x - 44, y - 52, x, y - 52);
  c.quadraticCurveTo(x + 44, y - 52, x + 46, y);
  c.stroke();
  kiri(c, new Path2D(`M${x - 48} ${y - 8} L${x + 54} ${y - 8} L${x + 46} ${y} C${x + 44} ${y + 46} ${x + 26} ${y + 58} ${x} ${y + 58} C${x - 26} ${y + 58} ${x - 44} ${y + 46} ${x - 48} ${y - 8} Z`), { base: '#40374a', shade: '#2e2835', light: '#5d5262', k: 15, kl: 4, drop: 9, dropCol: SHADOW });
  c.fillStyle = '#2e2835';
  c.fillRect(x - 47, y + 9, 92, 5);
  chain(c, 906, -20, TOP + 170, 0.8);
  hook(1322, TOP + 176, 0.9);
  chain(c, 1366, -20, TOP + 236, 0.8);
}

export const scene: Scene = {
  layers: [
    { depth: 0, w: 960, h: 540, bottom: 540, draw: sky },
    { depth: 0.04, w: 1310, h: 640, bottom: 540, draw: hall },
    {
      depth: 0.09, w: 1480, h: 800, bottom: 540, draw: stands,
      live(c, t, _th, n) {
        gears(c, FAR_G, FAR_M, t * 0.1 + n, FAR);
        // 櫓時計の棒てんぷが、行きつ戻りつ
        const k = Math.sin(t * 2.6 + n) * 40;
        c.fillStyle = '#b48d68';
        c.fillRect(CLOCK[0] - Math.abs(k), CLOCK[1] - 224, Math.abs(k) * 2, 5);
        c.fillRect(CLOCK[0] - k - 4, CLOCK[1] - 228, 8, 13);
        c.fillRect(CLOCK[0] + k - 4, CLOCK[1] - 228, 8, 13);
      },
    },
    {
      depth: 0.18, w: 1860, h: 830, bottom: 540, draw: works,
      live(c, t, _th, n) {
        const p = t + n * 3.1;
        const g = 0.045 + 0.012 * Math.sin(p * 6.3) + 0.008 * Math.sin(p * 10.7);
        halo(c, RO, Y - 120, 190, '#f0a05c', g, 3);
        halo(c, YU[0], Y - 90, 150, '#f0a05c', g, 3);
        flame(c, RO, Y - 96, 176, 62, p, 6);
        bellows(c, RO, p);
        pour(c, YU[0], YU[1] - 22, Y - 62, p);
        hammer(c, TSUCHI, p);
      },
    },
    {
      depth: 0.3, depthY: 0.05, w: 1560, h: 560, bottom: 560 - TOP, draw: chains,
      live: (c, t, _th, n) => gears(c, NEAR_G, NEAR_M, -t * 0.13 + n, COLD),
    },
  ],
  air(c, cam, t) {
    // 火の粉
    for (let i = 0; i < 15; i++) {
      const v = 26 + (i % 5) * 9;
      const x = wrap(i * 137.3 + Math.sin(t * 0.8 + i * 1.7) * 26 + t * 7 - cam.x * 1.05, 1010) - 25;
      const y = 560 - wrap(i * 83.1 + t * v + cam.y * 0, 600);
      const k = clamp((y + 20) / 400, 0, 1);
      const r = (1 + (i % 3) * 0.55) * (0.6 + 0.4 * k);
      c.globalAlpha = k * (0.55 + 0.4 * Math.sin(t * 7 + i * 2.3));
      c.fillStyle = i % 3 ? '#f2b26c' : '#ffd9a0';
      c.beginPath();
      c.ellipse(x, y, r, r * 1.7, Math.sin(t + i) * 0.5, 0, TAU);
      c.fill();
    }
  },
};
