// 2章 縄。雲海から突き出た岩の柱に、大きな注連縄。岩から岩へ古い縄が渡り、紙垂が風に揺れる。奥に雪の峰。
import { mix } from '../ink.ts';
import { curve, dice, kiri, lerp, loopX, poly, puffs, stamp, strata, suyari, swell, TAU, wrap } from './kit.ts';
import type { Pt } from './kit.ts';
import type { Scene } from './types.ts';

type C2D = CanvasRenderingContext2D;
const SKY = ['#8eb2cb', '#a5c4d6', '#bcd4df', '#d2e2e6', '#e5ecea', '#f3f1e8'];
const SHADOW = 'rgba(50,80,120,0.12)';

function sky(c: C2D, w: number, h: number): void {
  strata(c, w, h, SKY, [64, 116, 170, 222, 272], 20, 13, 'rgba(60,90,130,0.07)');
  // 薄い日
  c.fillStyle = 'rgba(255,252,236,0.3)';
  for (const r of [62, 43]) {
    c.beginPath();
    c.arc(262, 118, r, 0, TAU);
    c.fill();
  }
  c.fillStyle = '#fbf8ea';
  c.beginPath();
  c.arc(262, 118, 25, 0, TAU);
  c.fill();
}

/** 雪の峰。稜線で光の面と影の面に折り分ける */
function peak(c: C2D, x: number, top: number, hw: number, base: number, seed: number, snow: string, shade: string, rock: string): void {
  const r = dice(seed);
  const H = base - top;
  const edge = (s: 1 | -1): Pt[] => [0.14, 0.3, 0.47, 0.66, 0.84, 1].map((t, i) => [x + s * hw * (t ** 1.12) + (i < 5 ? r.in(-0.05, 0.05) * hw : 0), top + H * t + (i < 5 ? r.in(-0.045, 0.045) * H : 0)] as Pt);
  const L = edge(-1);
  const R = edge(1);
  const spine: Pt[] = [0.16, 0.31, 0.48, 0.66, 0.85, 1].map((t, i) => [x + (i % 2 ? -1 : 1) * hw * r.in(0.03, 0.12) * (0.6 + t), top + H * t] as Pt);
  const all = poly([[x, top], ...R, ...[...L].reverse()], 2);
  kiri(c, all, { base: snow, drop: 7, dropCol: SHADOW });
  c.save();
  c.clip(all);
  c.fillStyle = shade;
  c.fill(poly([[x, top - 4], ...R.map(([a, b]) => [a + 9, b] as Pt), ...[...spine].reverse()], 1));
  // 枝尾根。左の面には影の三角、右の面には光の三角
  for (let i = 1; i < 5; i++) {
    const [sx, sy] = spine[i];
    const l = hw * r.in(0.24, 0.42);
    c.fillStyle = mix(snow, shade, 0.62);
    c.fill(poly([[sx, sy], [sx - l * 0.52, sy + H * 0.13], [sx - l, sy + H * 0.34], [sx - l * 0.3, sy + H * 0.24]], 1));
    c.fillStyle = mix(shade, snow, 0.3);
    c.fill(poly([[sx + 4, sy + H * 0.02], [sx + l * 0.44, sy + H * 0.12], [sx + l * 1.02, sy + H * 0.36], [sx + l * 0.2, sy + H * 0.2]], 1));
  }
  // 雪のつかない岩肌
  for (let i = 0; i < 9; i++) {
    const t = r.in(0.48, 0.95);
    const u = r.in(-0.86, 0.86);
    const s = hw * r.in(0.05, 0.11);
    c.fillStyle = u > 0 ? rock : mix(rock, snow, 0.36);
    c.fill(poly([[x + u * hw * t, top + H * t - s * 0.9], [x + u * hw * t + s, top + H * t + s * 0.8], [x + u * hw * t - s * 0.2, top + H * t + s * 0.3], [x + u * hw * t - s, top + H * t + s]], 1));
  }
  c.restore();
}

function peaks(c: C2D, w: number, h: number): void {
  for (const [x, top, hw, seed] of [[130, 104, 210, 1], [1130, 92, 230, 2], [650, 96, 200, 3]] as const) loopX(c, w, x, hw + 30, () => peak(c, 0, top, hw, 330, seed, '#f0f5f6', '#cfdee7', '#bccfdc'));
  for (const [x, top, hw, seed] of [[420, 40, 250, 5], [900, 74, 220, 6], [1390, 60, 240, 8]] as const) loopX(c, w, x, hw + 30, () => peak(c, 0, top, hw, 340, seed, '#f8faf9', '#c6d8e3', '#aec4d3'));
  c.fillStyle = '#e9f0f0';
  c.fill(suyari([[w * 0.06, w * 0.18], [w * 0.02, w * 0.3], [w * 0.1, w * 0.34]], 218, 14));
  c.fill(suyari([[w * 0.5, w * 0.64], [w * 0.44, w * 0.7]], 232, 14));
  c.fill(suyari([[w * 0.8, w * 0.92], [w * 0.74, w * 0.98]], 212, 14));
  c.fillRect(0, 290, w, h);
}

/** 雲海の1段。もくもくの頭がそろった、低い雲の波 */
function sea(c: C2D, w: number, floor: number, y: number, size: number, seed: number, base: string, shade: string, light: string): void {
  const r = dice(seed);
  const f = swell(seed, [1, 2, 3]);
  const n = Math.round(w / (size * 1.05));
  const one: [number, number, number][] = [];
  for (let i = 0; i < n; i++) {
    const u = i / n;
    const q = size * r.in(0.62, 1.2) * (1 + f(u) * 0.22);
    one.push([u * w + r.in(-0.14, 0.14) * size, y - f(u) * size * 0.8 + (i % 2) * size * 0.26, q]);
  }
  const cs = [-w, 0, w].flatMap((d) => one.map(([a, b, q]) => [a + d, b, q] as [number, number, number])).filter(([a, , q]) => a > -q - 60 && a < w + q + 60);
  const p = puffs(cs, floor);
  kiri(c, p, { base, shade, light, k: size * 0.13, kl: size * 0.07, drop: size * 0.16, dropCol: SHADOW });
  // 巻いた雲の筋
  c.save();
  c.clip(p);
  c.strokeStyle = shade;
  c.lineWidth = Math.max(1.4, size * 0.06);
  for (const [a, b, q] of cs) {
    if (Math.round(a * 7) % 3 === 0) continue;
    c.beginPath();
    c.arc(a + q * 0.06, b + q * 0.2, q * 0.66, Math.PI * 1.06, Math.PI * 1.74);
    c.stroke();
  }
  c.restore();
}

/** ねじれた縄。at(t) が中心の線 */
function rope(c: C2D, at: (t: number) => Pt, len: number, wide: (t: number) => number, base: string, dark: string, light: string): void {
  const n = Math.max(8, Math.round(len / 4));
  const up: Pt[] = [];
  const dn: Pt[] = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    const [x, y] = at(t);
    const [x1, y1] = at(Math.min(1, t + 0.01));
    const [x0, y0] = at(Math.max(0, t - 0.01));
    const g = Math.atan2(y1 - y0, x1 - x0);
    const q = wide(t) / 2;
    up.push([x + Math.sin(g) * q, y - Math.cos(g) * q]);
    dn.push([x - Math.sin(g) * q, y + Math.cos(g) * q]);
  }
  const p = curve([...up, ...dn.reverse()], true);
  kiri(c, p, { base: dark, drop: wide(0.5) * 0.3, dropCol: 'rgba(40,60,100,0.16)' });
  c.save();
  c.clip(p);
  const w0 = wide(0.5);
  const m = Math.round(len / (w0 * 0.62));
  for (let i = 0; i <= m; i++) {
    const t = i / m;
    const [x, y] = at(t);
    const [x1, y1] = at(Math.min(1, t + 0.01));
    const [x0, y0] = at(Math.max(0, t - 0.01));
    const q = wide(t);
    c.save();
    c.translate(x, y);
    c.rotate(Math.atan2(y1 - y0, x1 - x0) - 0.62);
    c.fillStyle = base;
    c.beginPath();
    c.ellipse(0, 0, q * 0.7, q * 0.2, 0, 0, TAU);
    c.fill();
    c.fillStyle = light;
    c.beginPath();
    c.ellipse(-q * 0.06, -q * 0.06, q * 0.5, q * 0.08, 0, 0, TAU);
    c.fill();
    c.restore();
  }
  c.restore();
}
const sagOf = (x0: number, y0: number, x1: number, y1: number, sag: number) => (t: number): Pt => [lerp(x0, x1, t), lerp(y0, y1, t) + sag * 4 * t * (1 - t)];

/** 紙垂。折れた紙を、少しずつずらしてつなげる */
function shide(c: C2D, x: number, y: number, s: number, a: string, b: string): void {
  c.save();
  c.translate(x, y);
  c.scale(s, s);
  for (let i = 0; i < 4; i++) {
    c.fillStyle = i % 2 ? b : a;
    const ox = i * 3.4 - 6;
    const oy = i * 8.4;
    c.beginPath();
    c.moveTo(ox, oy);
    c.lineTo(ox + 9, oy + 1.6);
    c.lineTo(ox + 9, oy + 11);
    c.lineTo(ox, oy + 9.6);
    c.fill();
  }
  c.restore();
}
const shideStamp = (): HTMLCanvasElement => stamp('shide', 22, 40, (c) => shide(c, 9, 2, 1, '#fcfdfb', '#d6e2ea'));

function pine(c: C2D, x: number, y: number, s: number, dir: number, base: string, shade: string, light: string, trunk: string): void {
  c.save();
  c.translate(x, y);
  c.scale(s * dir, s);
  c.strokeStyle = trunk;
  c.lineWidth = 4;
  c.beginPath();
  c.moveTo(0, 3);
  c.bezierCurveTo(3, -10, -8, -18, 2, -30);
  c.moveTo(-1, -14);
  c.quadraticCurveTo(10, -18, 17, -20);
  c.stroke();
  for (const [a, b, q] of [[17, -21, 9], [-7, -27, 9], [4, -38, 11]] as const) kiri(c, puffs([[a - q, b, q * 0.55], [a, b - q * 0.3, q * 0.75], [a + q, b, q * 0.55]], b + q * 0.3), { base, shade, light, k: 3, kl: 1.6 });
  c.restore();
}

interface Rock {
  x: number;
  top: number;
  hw: number;
  seed: number;
  /** 注連縄の高さ(上端から)。0 なら巻かない */
  tie: number;
  pines: number;
}
interface Tone {
  base: string;
  shade: string;
  light: string;
  dark: string;
  snow: string;
  snowD: string;
  pine: string;
  pineD: string;
  pineL: string;
  rope: string;
  ropeD: string;
  ropeL: string;
}
const FAR: Tone = { base: '#b4c7d4', shade: '#a3b9c9', light: '#c5d5de', dark: '#95adc0', snow: '#f5f8f7', snowD: '#d8e4ea', pine: '#9dbab8', pineD: '#8aaaad', pineL: '#b1c9c4', rope: '#dccfa8', ropeD: '#c2b48e', ropeL: '#ebe1c2' };
const NEAR: Tone = { base: '#9fb5c5', shade: '#8ba4b7', light: '#b3c6d2', dark: '#7a95aa', snow: '#fafbf9', snowD: '#d3e0e8', pine: '#86a8a5', pineD: '#72969a', pineL: '#9cbab3', rope: '#d8c795', ropeD: '#b7a474', ropeL: '#eadcb3' };

/** 岩の柱。縦に折った3つの面と、雪の帽子 */
function pillar(c: C2D, k: Rock, floor: number, o: Tone): void {
  const { x, top, hw, seed } = k;
  const r = dice(seed);
  const n = Math.round((floor - top) / 34);
  const L: Pt[] = [];
  const R: Pt[] = [];
  const A: Pt[] = [];
  const B: Pt[] = [];
  const lean = r.in(-0.1, 0.1);
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    const y = top + (floor - top) * t + (i && i < n ? r.in(-8, 8) : 0);
    const f = 0.72 + 0.1 * Math.sin(t * 7 + seed) + 0.42 * t;
    const cx = x + lean * (y - top) * 0.3;
    L.push([cx - hw * f + (i % 2 ? r.in(0, 0.12) : r.in(-0.1, 0)) * hw, y]);
    R.push([cx + hw * f + (i % 2 ? r.in(-0.12, 0) : r.in(0, 0.1)) * hw, y + r.in(-6, 6)]);
    A.push([cx - hw * (0.34 + (i % 2 ? 0.1 : -0.06)) * f, y]);
    B.push([cx + hw * (0.3 + (i % 2 ? -0.1 : 0.1)) * f, y]);
  }
  const p = poly([...L, ...[...R].reverse()], 5);
  kiri(c, p, { base: o.base, drop: 9, dropCol: SHADOW });
  c.save();
  c.clip(p);
  c.fillStyle = o.light;
  c.fill(poly([[x - hw * 3, top - 20], [A[0][0], top - 20], ...A, [x - hw * 3, floor]], 2));
  c.fillStyle = o.shade;
  c.fill(poly([[B[0][0], top - 20], ...B, [x + hw * 4, floor], [x + hw * 4, top - 20]], 2));
  // 縦の割れ目と、欠けた段
  for (let i = 0; i < 7; i++) {
    const t = r.in(0.1, 0.92);
    const u = r.in(-0.75, 0.75);
    const y = lerp(top, floor, t);
    const l = r.in(26, 62);
    c.fillStyle = u > 0.25 ? o.dark : u < -0.3 ? o.base : o.shade;
    c.fill(poly([[x + u * hw, y], [x + u * hw + r.in(3, 7), y + l * 0.3], [x + u * hw + r.in(-2, 4), y + l], [x + u * hw - 3, y + l * 0.4]], 0));
  }
  for (let i = 0; i < 4; i++) {
    const y = lerp(top + 40, floor - 30, (i + r()) / 4);
    const s = i % 2 ? 1 : -1;
    c.fillStyle = s > 0 ? o.dark : o.shade;
    c.fill(poly([[x + s * hw * 1.3, y], [x + s * hw * 0.42, y + 5], [x + s * hw * 0.52, y + 10], [x + s * hw * 1.4, y + 14]], 1));
  }
  c.restore();
  for (let i = 0; i < k.pines; i++) pine(c, x + (i ? 1 : -1) * hw * r.in(0.24, 0.42), top + 3, hw * r.in(0.016, 0.022), i % 2 ? -1 : 1, o.pine, o.pineD, o.pineL, o.dark);
  // 雪の帽子。縁からしずくのように垂れる
  const cap: Pt[] = [];
  const x0 = L[0][0] - 5;
  const x1 = R[0][0] + 5;
  const m = Math.max(5, Math.round((x1 - x0) / 13));
  for (let i = 0; i <= m; i++) cap.push([lerp(x1, x0, i / m), top + (i % 2 ? r.in(13, 24) : r.in(5, 9))]);
  const s = new Path2D();
  s.moveTo(x0, top + 4);
  s.quadraticCurveTo(x0 + 2, top - 7, lerp(x0, x1, 0.3), top - 8);
  s.quadraticCurveTo(lerp(x0, x1, 0.6), top - 12, lerp(x0, x1, 0.82), top - 6);
  s.quadraticCurveTo(x1, top - 4, x1 + 1, top + 5);
  let [px, py] = [x1 + 1, top + 5];
  for (const [a, b] of cap) {
    s.quadraticCurveTo((px + a) / 2 + (b > py ? 2.5 : -2.5), Math.max(py, b), a, b);
    [px, py] = [a, b];
  }
  s.closePath();
  kiri(c, s, { base: o.snow, shade: o.snowD, k: 5, drop: 4, dropCol: SHADOW });
  if (!k.tie) return;
  const y = top + k.tie;
  const i = Math.min(n - 1, Math.max(0, Math.round((k.tie / (floor - top)) * n)));
  const l = L[i][0] - 7;
  const e = R[i][0] + 7;
  const q = Math.max(12, hw * 0.3);
  rope(c, sagOf(l, y, e, y + 3, 8), e - l, () => q, o.rope, o.ropeD, o.ropeL);
  // 〆の子(わらの房)
  for (const u of [0.24, 0.5, 0.76]) {
    const [a, b] = sagOf(l, y, e, y + 3, 8)(u);
    kiri(c, poly([[a - 3, b + q * 0.3], [a + 3, b + q * 0.3], [a + q * 0.36, b + q * 1.7], [a - q * 0.36, b + q * 1.7]], 2), { base: o.rope, shade: o.ropeD, k: 3 });
  }
}

const ROCKS_FAR: Rock[] = [
  { x: 168, top: 116, hw: 38, seed: 3, tie: 66, pines: 2 }, { x: 384, top: 178, hw: 27, seed: 6, tie: 0, pines: 1 }, { x: 742, top: 96, hw: 44, seed: 9, tie: 74, pines: 2 },
  { x: 918, top: 166, hw: 30, seed: 12, tie: 50, pines: 1 }, { x: 1230, top: 130, hw: 42, seed: 15, tie: 60, pines: 2 }, { x: 1490, top: 186, hw: 30, seed: 18, tie: 0, pines: 1 },
];
const LINES_FAR: [number, number, number, number, number][] = [[196, 176, 368, 214, 26], [404, 212, 712, 168, 40], [774, 172, 898, 206, 20], [946, 212, 1200, 186, 36], [1262, 190, 1472, 222, 28]];
function rocksFar(c: C2D, w: number, h: number): void {
  for (const k of ROCKS_FAR) loopX(c, w, k.x, k.hw * 2 + 30, () => pillar(c, { ...k, x: 0 }, 420, FAR));
  for (const [x0, y0, x1, y1, sag] of LINES_FAR) {
    const at = sagOf(x0, y0, x1, y1, sag);
    rope(c, at, x1 - x0, () => 5.4, FAR.rope, FAR.ropeD, FAR.ropeL);
    const m = Math.max(2, Math.round((x1 - x0) / 54));
    for (let i = 1; i < m; i++) shide(c, ...at(i / m), 0.6, '#fafcfb', '#d9e5eb');
  }
  sea(c, w, h + 40, 336, 30, 31, '#e4edf0', '#d2e0e7', '#f1f6f6');
  sea(c, w, h + 40, 366, 36, 33, '#ecf2f3', '#d9e5ea', '#f8fafa');
  c.fillStyle = '#f0f5f5';
  c.fillRect(0, 400, w, h);
}

const ROCKS: Rock[] = [
  { x: 40, top: 128, hw: 66, seed: 21, tie: 96, pines: 2 }, { x: 628, top: 236, hw: 58, seed: 24, tie: 58, pines: 2 }, { x: 1086, top: 108, hw: 78, seed: 27, tie: 112, pines: 2 },
  { x: 1430, top: 262, hw: 50, seed: 30, tie: 0, pines: 1 }, { x: 1772, top: 168, hw: 70, seed: 33, tie: 84, pines: 2 },
];
const LINES: [number, number, number, number, number][] = [[92, 214, 588, 286, 64], [676, 288, 1030, 212, 48], [1146, 214, 1394, 300, 38], [1470, 304, 1722, 250, 34]];
function rocks(c: C2D, w: number, h: number): void {
  for (const k of ROCKS) loopX(c, w, k.x, k.hw * 2 + 40, () => pillar(c, { ...k, x: 0 }, 560, NEAR));
  for (const [x0, y0, x1, y1, sag] of LINES) rope(c, sagOf(x0, y0, x1, y1, sag), x1 - x0, () => 9, NEAR.rope, NEAR.ropeD, NEAR.ropeL);
  void h;
}

export const scene: Scene = {
  layers: [
    { depth: 0, w: 960, h: 540, bottom: 540, draw: sky },
    { depth: 0.03, w: 1500, h: 400, bottom: 540, draw: peaks },
    { depth: 0.13, w: 1640, h: 560, bottom: 540, draw: rocksFar },
    {
      depth: 0.27, w: 2040, h: 600, bottom: 580, draw: rocks,
      live(c, t, _th, n) {
        const cv = shideStamp();
        for (const [x0, y0, x1, y1, sag] of LINES) {
          const at = sagOf(x0, y0, x1, y1, sag);
          const m = Math.max(2, Math.round((x1 - x0) / 74));
          for (let i = 1; i < m; i++) {
            const [x, y] = at(i / m);
            c.save();
            c.translate(x, y + 2);
            c.rotate(Math.sin(t * 1.7 - x * 0.012 + n) * 0.2 + Math.sin(t * 3.1 + x) * 0.05 - 0.08);
            c.drawImage(cv, -9, -2, 22, 40);
            c.restore();
          }
        }
        for (const k of ROCKS) {
          if (!k.tie) continue;
          for (let i = 0; i < 4; i++) {
            const x = k.x + (i - 1.5) * k.hw * 0.42;
            c.save();
            c.translate(x, k.top + k.tie + 14);
            c.rotate(Math.sin(t * 1.9 - x * 0.02 + n) * 0.14 - 0.05);
            c.drawImage(cv, -10, 0, 24, 44);
            c.restore();
          }
        }
      },
    },
    { depth: 0.36, w: 1380, h: 220, bottom: 540, drift: -5, draw: (c, w, h) => sea(c, w, h + 40, 88, 44, 41, '#eef4f4', '#dae6eb', '#fbfcfb') },
    { depth: 0.48, w: 1720, h: 190, bottom: 560, drift: -11, draw: (c, w, h) => sea(c, w, h + 40, 92, 56, 43, '#f6f9f8', '#e2ecef', '#ffffff') },
  ],
  air(c, cam, t) {
    // 風花
    c.fillStyle = '#ffffff';
    for (let i = 0; i < 22; i++) {
      const d = 0.7 + (i % 5) * 0.12;
      const x = wrap(i * 91.7 - t * (26 + (i % 4) * 11) - cam.x * d, 1000) - 20;
      const y = wrap(i * 57.1 + t * (22 + (i % 3) * 9) + Math.sin(t * 1.3 + i) * 9 - cam.y * d, 580) - 20;
      c.globalAlpha = 0.5 + (i % 3) * 0.14;
      c.beginPath();
      c.arc(x, y, 1.3 + (i % 4) * 0.55, 0, TAU);
      c.fill();
    }
    // 横切る薄い雲
    c.fillStyle = '#ffffff';
    c.globalAlpha = 0.16;
    for (let i = 0; i < 2; i++) {
      const x = wrap(i * 760 - t * (20 + i * 9) - cam.x * 1.15, 1700) - 420;
      const y = 300 + i * 84;
      c.fill(suyari([[x + 60, x + 210], [x, x + 330], [x + 110, x + 260]], y, 16));
    }
  },
};
