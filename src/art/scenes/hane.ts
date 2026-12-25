// 1章 跳ね。正月遊びの里の朝。富士と初日の出の前に、見上げるほど大きな羽子板・独楽の塔・門松・手まり。空には連凧と竹とんぼ。
import { mix, pattern } from '../ink.ts';
import { clamp, curve, dice, halo, house, kiri, lerp, loopX, poly, puffs, ridge, smooth, stamp, strata, suyari, swell, TAU, wrap } from './kit.ts';
import type { HouseCol, Pt } from './kit.ts';
import type { Scene } from './types.ts';

type C2D = CanvasRenderingContext2D;
const SKY = ['#a7d0e2', '#bfd9e4', '#d9dde4', '#eedad9', '#f7d9cd', '#fbe6cf'];
const HAZE = '#f8e2d2';
const SHADOW = 'rgba(120,80,110,0.13)';

function sky(c: C2D, w: number, h: number): void {
  strata(c, w, h, SKY, [70, 128, 184, 238, 292], 60, 15);
}

function fuji(c: C2D, w: number, h: number): void {
  const x = 452;
  const top = 128;
  // 初日の出
  halo(c, x + 214, 232, 118, '#fff3cf', 0.26, 3);
  c.fillStyle = '#fff0cd';
  c.beginPath();
  c.arc(x + 214, 232, 41, 0, TAU);
  c.fill();
  // すその長い、反りのある山
  const side = (k: 1 | -1): Pt[] => [[24, 0], [62, 46], [112, 98], [184, 156], [286, 208], [430, 252], [620, 284]].map(([a, b]) => [x + k * a, top + b] as Pt);
  const pts: Pt[] = [...side(-1).reverse(), [x - 10, top + 5], [x + 2, top - 3], [x + 13, top + 4], ...side(1)];
  const p = curve(pts);
  p.lineTo(x + 640, h + 50);
  p.lineTo(x - 640, h + 50);
  p.closePath();
  kiri(c, p, { base: '#cbbfd9', shade: '#b8accb', light: '#ddd3e4', k: 26, kl: 5, drop: 7, dropCol: 'rgba(130,90,130,0.1)', pat: ['asanoha', 'rgba(255,255,255,0.13)', 2.6] });
  // 雪。下の縁は紙を細かく切ったぎざぎざ
  c.save();
  c.clip(p);
  const r = dice(4);
  const snow: Pt[] = [[x - 160, top - 20], [x + 170, top - 20]];
  const n = 13;
  for (let i = 0; i <= n; i++) {
    const u = 1 - (i / n) * 2;
    const y = top + 72 + Math.abs(u) * 26;
    snow.push([x + u * 128, y + (i % 2 ? -26 : 14) + r.in(-7, 7)]);
  }
  kiri(c, poly(snow, 3), { base: '#fbf6f4', shade: '#e6dcea', k: 26 });
  // 右の面の影
  c.fillStyle = 'rgba(150,130,175,0.2)';
  c.fill(poly([[x + 8, top - 10], [x + 30, top + 60], [x + 14, top + 100], [x + 66, top + 170], [x + 60, top + 320], [x + 700, top + 330], [x + 200, top - 10]], 4));
  c.restore();
  // 裾野と霞
  const f = swell(8, [2, 3, 5]);
  kiri(c, ridge(w, h + 50, (u) => 352 - f(u / w) * 17), { base: '#dcc6d6', light: '#e9d8e0', kl: 4, drop: 5, dropCol: SHADOW });
  c.fillStyle = HAZE;
  c.fill(suyari([[w * 0.1, w * 0.19], [w * 0.05, w * 0.34], [w * 0.02, w * 0.29]], 300, 14));
  c.fill(suyari([[w * 0.42, w * 0.52], [w * 0.38, w * 0.6]], 318, 13));
  c.fill(suyari([[w * 0.72, w * 0.82], [w * 0.64, w * 0.9], [w * 0.7, w * 0.94]], 306, 14));
  c.fillRect(0, 392, w, h);
}

const HOME: HouseCol = { wall: '#f6e8d8', wallD: '#e3d1c4', hole: '#c2a8a4', roof: '#fbf3ee', roofD: '#e8d8da', roofL: '#ffffff', ridge: '#cdb2b4' };
const HOME2: HouseCol = { ...HOME, roof: '#d9bdbd', roofD: '#c8a9ad', roofL: '#e8d2cf', ridge: '#b99a9f' };
function hills(c: C2D, w: number, h: number): void {
  const mound = (x: number, y: number, hw: number, hh: number, base: string, shade: string, light: string): void =>
    loopX(c, w, x, hw + 20, () => {
      const p = new Path2D();
      p.moveTo(-hw, h + 60);
      p.lineTo(-hw, y);
      p.bezierCurveTo(-hw * 0.72, y - hh * 0.5, -hw * 0.45, y - hh, -hw * 0.05, y - hh);
      p.bezierCurveTo(hw * 0.4, y - hh, hw * 0.7, y - hh * 0.4, hw, y);
      p.lineTo(hw, h + 60);
      p.closePath();
      kiri(c, p, { base, shade, light, k: 13, kl: 4, drop: 6, dropCol: SHADOW });
    });
  mound(140, 90, 240, 52, '#e6cbd0', '#d9b9c3', '#f1dcdd');
  mound(760, 92, 270, 60, '#e6cbd0', '#d9b9c3', '#f1dcdd');
  mound(1240, 92, 250, 44, '#e6cbd0', '#d9b9c3', '#f1dcdd');
  mound(470, 112, 250, 46, '#e8cdc4', '#dbbab5', '#f3ded3');
  mound(1010, 114, 230, 38, '#e8cdc4', '#dbbab5', '#f3ded3');
  mound(1480, 112, 220, 50, '#e8cdc4', '#dbbab5', '#f3ded3');
  const r = dice(12);
  for (const [x0, n, y] of [[330, 5, 102], [880, 4, 108], [1380, 5, 104]] as const)
    for (let i = 0; i < n; i++) loopX(c, w, x0 + i * 44 + r.in(-9, 9), 50, () => house(c, 0, y + (i % 2) * 9 + r.in(-3, 3), r.in(0.52, 0.7), i % 2, i % 3 === 1 ? HOME2 : HOME, SHADOW));
  c.fillStyle = HAZE;
  c.fill(suyari([[w * 0.2, w * 0.28], [w * 0.12, w * 0.42], [-60, w * 0.55], [-60, w + 60]], 110, 13));
  c.fill(suyari([[w * 0.6, w * 0.7], [w * 0.52, w * 0.84], [w * 0.5, w + 60]], 116, 13));
  c.fillRect(0, 155, w, h);
}

// ---- 正月の遊び道具 ----
const ume = (c: C2D, x: number, y: number, r: number, col: string, core: string): void => {
  c.fillStyle = col;
  c.beginPath();
  for (let i = 0; i < 5; i++) {
    const a = -Math.PI / 2 + (i / 5) * TAU;
    c.moveTo(x + Math.cos(a) * r * 0.62 + r * 0.5, y + Math.sin(a) * r * 0.62);
    c.arc(x + Math.cos(a) * r * 0.62, y + Math.sin(a) * r * 0.62, r * 0.5, 0, TAU);
  }
  c.fill();
  c.fillStyle = core;
  c.beginPath();
  c.arc(x, y, r * 0.28, 0, TAU);
  c.fill();
};
/** 遠い物ほど空の色に近づける */
type Far = (col: string) => string;
const far = (k: number): Far => (col) => mix(col, '#f3d9d3', k);

function hagoita(c: C2D, x: number, y: number, s: number, kind: number, q: Far): void {
  c.save();
  c.translate(x, y);
  c.scale(s, s);
  const p = new Path2D('M-13 30 L-13 -58 C-16 -92 -50 -112 -56 -158 L-66 -284 Q-66 -292 -58 -294 Q0 -306 58 -294 Q66 -292 66 -284 L56 -158 C50 -112 16 -92 13 -58 L13 30 Z');
  kiri(c, p, { base: q('#e3c49c'), shade: q('#cba67f'), light: q('#f0dab6'), k: 11, kl: 3, drop: 8, dropCol: SHADOW });
  const face = new Path2D('M-18 -110 C-37 -126 -44 -142 -46 -162 L-56 -281 Q0 -291 56 -281 L46 -162 C44 -142 37 -126 18 -110 Q0 -104 -18 -110 Z');
  c.save();
  c.clip(face);
  const ground = [q('#b9d6dc'), q('#ecb9ac'), q('#efdcae')][kind];
  c.fillStyle = ground;
  c.fillRect(-70, -300, 140, 210);
  if (kind === 0) {
    c.fillStyle = q('#f0a995');
    c.beginPath();
    c.arc(14, -240, 25, 0, TAU);
    c.fill();
    const f = swell(3, [1, 2]);
    kiri(c, ridge(140, 60, (u) => -166 + f(u / 140) * 5).constructor === Path2D ? poly([[-70, -170], [-20, -178], [30, -166], [70, -174], [70, -80], [-70, -80]], 16) : poly([[0, 0]], 0), { base: q('#8fb9c6'), pat: ['seigaiha', q('#cfe3e4'), 1.5] });
    // 鶴
    c.fillStyle = q('#fbf7ef');
    c.fill(new Path2D('M-40 -214 Q-16 -236 2 -214 Q18 -238 44 -238 Q30 -214 8 -204 Q-4 -196 -16 -201 Q-26 -196 -38 -199 Q-28 -204 -22 -208 Z'));
    c.fillStyle = q('#c98f86');
    c.beginPath();
    c.arc(-38, -214, 3.4, 0, TAU);
    c.fill();
  } else if (kind === 1) {
    c.fillStyle = pattern(c, 'ichimatsu', q('#f3cdbf'), 1.75);
    c.fillRect(-70, -300, 140, 210);
    c.strokeStyle = q('#a78480');
    c.lineWidth = 6;
    c.lineCap = 'round';
    c.beginPath();
    c.moveTo(-34, -118);
    c.quadraticCurveTo(-24, -170, 10, -196);
    c.quadraticCurveTo(30, -214, 26, -262);
    c.moveTo(6, -192);
    c.quadraticCurveTo(-22, -206, -28, -244);
    c.stroke();
    for (const [ux, uy, ur] of [[26, -258, 17], [-28, -240, 15], [12, -204, 14], [-22, -166, 17], [36, -222, 11], [2, -270, 10], [28, -160, 12]] as const) ume(c, ux, uy, ur, q('#fdf3ea'), q('#e9c07c'));
  } else {
    c.fillStyle = pattern(c, 'asanoha', q('#f8ebcb'), 1.6);
    c.fillRect(-70, -300, 140, 210);
    c.strokeStyle = q('#a98d77');
    c.lineWidth = 7;
    c.beginPath();
    c.moveTo(20, -112);
    c.bezierCurveTo(30, -160, -30, -180, -4, -230);
    c.stroke();
    for (const [ux, uy, ur] of [[-8, -238, 24], [24, -196, 20], [-30, -178, 19], [22, -148, 16]] as const)
      kiri(c, puffs([[ux - ur * 0.9, uy, ur * 0.6], [ux, uy - ur * 0.35, ur * 0.8], [ux + ur * 0.9, uy, ur * 0.6]], uy + ur * 0.4), { base: q('#a8c5a4'), shade: q('#92b492'), light: q('#bdd5b4'), k: 4, kl: 2 });
    c.fillStyle = q('#f3b7a4');
    c.beginPath();
    c.arc(30, -258, 13, 0, TAU);
    c.fill();
  }
  // 板の厚みが落とす影
  c.restore();
  c.save();
  c.clip(face);
  c.strokeStyle = q('#b8927a');
  c.globalAlpha = 0.45;
  c.lineWidth = 8;
  c.translate(1, 1.5);
  c.beginPath();
  c.moveTo(-46, -162);
  c.lineTo(-56, -283);
  c.quadraticCurveTo(0, -293, 56, -283);
  c.stroke();
  c.restore();
  // 柄に巻いた布と房
  c.save();
  c.clip(p);
  for (let i = 0; i < 7; i++) {
    c.fillStyle = q(i % 2 ? '#f6e6d4' : '#e2a497');
    c.fill(poly([[-20, -64 + i * 14], [20, -72 + i * 14], [20, -58 + i * 14], [-20, -50 + i * 14]]));
  }
  c.restore();
  c.restore();
}

const RINGS = [['#e9a899', '#f8ead6', '#a9cdd0', '#f0cf94'], ['#a9cdd0', '#f8ead6', '#e9a899', '#f8ead6'], ['#f0cf94', '#e9a899', '#f8ead6', '#a9cdd0'], ['#b7cfa9', '#f8ead6', '#f0cf94', '#e9a899']];
/** 独楽1つ。(x, y) は心棒の先。w は胴の幅。積むときに次を置く高さを返す */
function koma(c: C2D, x: number, y: number, w: number, kind: number, q: Far, tilt = 0): number {
  const R = RINGS[kind % RINGS.length];
  const hb = w * 0.36;
  const ry = w * 0.12;
  const ax = w * 0.2;
  c.save();
  c.translate(x, y);
  c.rotate(tilt);
  kiri(c, poly([[-w * 0.035, 0], [w * 0.035, 0], [w * 0.05, -hb * 0.5], [-w * 0.05, -hb * 0.5]], 1), { base: q('#c9a184') });
  const body = new Path2D();
  body.moveTo(-w / 2, -hb);
  body.bezierCurveTo(-w * 0.5, -hb * 0.62, -w * 0.18, -hb * 0.34, -w * 0.05, -hb * 0.2);
  body.lineTo(w * 0.05, -hb * 0.2);
  body.bezierCurveTo(w * 0.18, -hb * 0.34, w * 0.5, -hb * 0.62, w / 2, -hb);
  body.ellipse(0, -hb, w / 2, ry, 0, 0, Math.PI);
  body.closePath();
  kiri(c, body, { base: q(R[0]), shade: mix(q(R[0]), q('#a4748a'), 0.3), k: w * 0.1, drop: w * 0.05, dropCol: SHADOW });
  c.save();
  c.clip(body);
  c.strokeStyle = q(R[1]);
  c.lineWidth = w * 0.045;
  c.beginPath();
  c.ellipse(0, -hb * 0.72, w * 0.46, ry * 1.1, 0, 0, Math.PI);
  c.stroke();
  c.restore();
  // 上の面の色の輪
  const ring = [1, 0.8, 0.56, 0.32];
  ring.forEach((k, i) => {
    c.fillStyle = q(R[i]);
    c.beginPath();
    c.ellipse(0, -hb, (w / 2) * k, ry * k, 0, 0, TAU);
    c.fill();
  });
  c.save();
  c.beginPath();
  c.ellipse(0, -hb, w / 2, ry, 0, 0, TAU);
  c.clip();
  c.fillStyle = 'rgba(150,100,130,0.13)';
  c.fill(poly([[w * 0.04, -hb - ry], [w * 0.6, -hb - ry], [w * 0.6, -hb + ry], [-w * 0.1, -hb + ry]]));
  c.restore();
  kiri(c, poly([[-w * 0.045, -hb], [w * 0.045, -hb], [w * 0.055, -hb - ax], [-w * 0.055, -hb - ax]], w * 0.02), { base: q('#dcb896'), shade: q('#c29c80'), k: w * 0.03 });
  c.restore();
  return hb + ax;
}
/** 独楽の塔。大きい順に積む */
function tower(c: C2D, x: number, y: number, ws: readonly number[], q: Far): number {
  let h = 0;
  ws.forEach((w, i) => (h += koma(c, x + (i % 2 ? 1 : -1) * w * 0.02, y - h, w, i, q, (i % 2 ? 1 : -1) * 0.018) - w * 0.012));
  return y - h;
}

function temari(c: C2D, x: number, y: number, r: number, q: Far): void {
  c.save();
  c.translate(x, y);
  c.rotate(-0.25);
  const p = new Path2D();
  p.arc(0, 0, r, 0, TAU);
  kiri(c, p, { base: q('#f3d9c4'), drop: r * 0.12, dropCol: SHADOW });
  c.save();
  c.clip(p);
  // 菊かがり。中心から重なる花びら
  for (const [k, a, b] of [[1.05, '#e6a99b', '#f6e4cf'], [0.62, '#a9cdd0', '#f6e4cf'], [0.34, '#f0cf94', '#e6a99b']] as const)
    for (let i = 0; i < 12; i++) {
      c.save();
      c.rotate((i / 12) * TAU);
      c.fillStyle = q(i % 2 ? a : b);
      c.fill(new Path2D(`M0 0 C${r * k * 0.2} ${-r * k * 0.3} ${r * k * 0.34} ${-r * k * 0.72} 0 ${-r * k} C${-r * k * 0.34} ${-r * k * 0.72} ${-r * k * 0.2} ${-r * k * 0.3} 0 0 Z`));
      c.restore();
    }
  c.rotate(0.25);
  c.fillStyle = 'rgba(150,100,140,0.16)';
  const inv = new Path2D();
  inv.rect(-r * 3, -r * 3, r * 6, r * 6);
  inv.arc(-r * 0.2, -r * 0.28, r * 1.02, 0, TAU);
  c.fill(inv, 'evenodd');
  c.restore();
  c.restore();
}

function kadomatsu(c: C2D, x: number, y: number, s: number, q: Far): void {
  c.save();
  c.translate(x, y);
  c.scale(s, s);
  const g = (dx: number, hh: number, w: number, deep: number): void => {
    const p = poly([[dx - w, 0], [dx - w, -hh + w * 1.5], [dx + w, -hh - w * 1.5], [dx + w, 0]], 1);
    kiri(c, p, { base: q(mix('#b9d3a8', '#a4c39b', deep)), shade: q('#8fb18c'), light: q('#cfe1bb'), k: w * 1.05, kl: 3, drop: 6, dropCol: SHADOW });
    c.save();
    c.clip(p);
    for (let i = 0; i < 6; i++) {
      c.fillStyle = q('#86a884');
      c.fillRect(dx - w, -28 - i * 46 - deep * 18, w * 2, 2.6);
      c.fillStyle = q('#d6e6c4');
      c.fillRect(dx - w, -25 - i * 46 - deep * 18, w * 2, 2);
    }
    c.restore();
    c.save();
    c.translate(dx, -hh);
    c.rotate(-Math.atan(1.5));
    c.fillStyle = q('#f7eccf');
    c.beginPath();
    c.ellipse(0, 0, w * 1.78, w * 0.62, 0, 0, TAU);
    c.fill();
    c.fillStyle = q('#e6d3a9');
    c.beginPath();
    c.ellipse(0, 0, w * 1.2, w * 0.34, 0, 0, TAU);
    c.fill();
    c.restore();
  };
  g(0, 236, 19, 0);
  g(-36, 176, 18, 0.5);
  g(36, 142, 18, 1);
  // 松の枝
  c.strokeStyle = q('#8fae8d');
  c.lineCap = 'round';
  for (const [bx, by, br, n] of [[-62, -62, 34, 9], [60, -58, 32, 9], [-30, -44, 30, 9], [30, -40, 30, 9], [0, -58, 32, 9]] as const) {
    for (let i = 0; i < n; i++) {
      const a = -Math.PI * (0.06 + (0.88 * i) / (n - 1));
      c.lineWidth = 3.2;
      c.strokeStyle = q(i % 2 ? '#8fae8d' : '#a3c09b');
      c.beginPath();
      c.moveTo(bx, by);
      c.lineTo(bx + Math.cos(a) * br, by + Math.sin(a) * br);
      c.stroke();
    }
  }
  for (const [ux, uy] of [[-46, -52], [44, -50], [2, -64]] as const) ume(c, ux, uy, 13, q('#f1b4a6'), q('#fbeac0'));
  // こも巻き
  const w = poly([[-58, -44], [58, -44], [50, 20], [-50, 20]], 4);
  kiri(c, w, { base: q('#e3cda0'), shade: q('#ceb488'), light: q('#efdfba'), k: 12, kl: 3, drop: 5, dropCol: SHADOW });
  c.save();
  c.clip(w);
  c.fillStyle = q('#d3ba8d');
  for (let i = -8; i <= 8; i++) c.fillRect(i * 7 - 1, -44, 1.6, 70);
  c.fillStyle = q('#c59f7c');
  for (const yy of [-34, -10]) c.fillRect(-60, yy, 120, 5);
  c.restore();
  c.restore();
}
/** 地面に刺さった羽根つきの羽根 */
function hago(c: C2D, x: number, y: number, s: number, rot: number, q: Far): void {
  c.save();
  c.translate(x, y);
  c.scale(s, s);
  c.rotate(rot);
  for (const [a, col] of [[-0.62, '#f3e6da'], [0.62, '#f3e6da'], [-0.3, '#ecb0a2'], [0.3, '#b3d2d4'], [0, '#fbf4ea']] as const) {
    c.save();
    c.translate(0, -16);
    c.rotate(a);
    kiri(c, new Path2D('M0 0 C-12 -26 -13 -58 -3 -78 Q4 -82 8 -74 C14 -52 10 -24 0 0 Z'), { base: q(col), shade: mix(q(col), q('#b98f9f'), 0.24), k: 5, drop: 3, dropCol: SHADOW });
    c.restore();
  }
  kiri(c, new Path2D('M-13 -10 A13 13 0 1 1 13 -10 A13 13 0 1 1 -13 -10 Z'), { base: q('#a78a85'), shade: q('#92736f'), light: q('#bda39b'), k: 5, kl: 2 });
  c.restore();
}

function toysFar(c: C2D, w: number, h: number): void {
  const q = far(0.42);
  const y = 262;
  loopX(c, w, 700, 140, () => temari(c, 0, y - 22, 56, q));
  hagoita(c, 168, y, 0.84, 0, q);
  loopX(c, w, 382, 100, () => tower(c, 0, y + 6, [96, 78, 62, 48], q));
  loopX(c, w, 1030, 120, () => kadomatsu(c, 0, y, 0.72, q));
  hagoita(c, 1290, y, 0.9, 2, q);
  loopX(c, w, 1530, 100, () => tower(c, 0, y + 6, [110, 88, 70, 54, 40], q));
  loopX(c, w, 1740, 120, () => hago(c, 0, y, 0.95, 0.2, q));
  // 足もとの里。家の小ささで、道具の大きさが分かる
  const r = dice(40);
  const homes: [number, number, number, number][] = [];
  for (let i = 0; i < 26; i++) homes.push([(i / 26) * w + r.in(-22, 22), y + 6 + r.in(-4, 14), r.in(0.62, 0.86), i]);
  homes.sort((a, b) => a[1] - b[1]);
  for (const [x, yy, s, i] of homes) if (i % 7 !== 3) loopX(c, w, x, 50, () => house(c, 0, yy, s, i % 2, i % 3 ? HOME : HOME2, SHADOW));
  c.fillStyle = '#f9e6d8';
  c.fill(suyari([[w * 0.05, w * 0.14], [w * -0.1, w * 0.24], [-60, w * 0.44], [-60, w + 60], [-60, w + 60]], y - 4, 13));
  c.fill(suyari([[w * 0.62, w * 0.7], [w * 0.52, w * 0.8], [w * 0.5, w + 60]], y - 2, 13));
  c.fillRect(0, y + 44, w, h);
}

const TOP: [number, number, number] = [812, 0, 72];
function toysNear(c: C2D, w: number, h: number): void {
  const q = far(0.16);
  const y = 316;
  loopX(c, w, 806, 140, () => {
    TOP[1] = tower(c, 0, y + 4, [156, 128, 104], q);
  });
  hagoita(c, 1330, y + 4, 1.04, 1, q);
  loopX(c, w, 540, 90, () => temari(c, 0, y - 44, 58, q));
  loopX(c, w, 1086, 80, () => hago(c, 0, y - 2, 1.05, -0.3, q));
  kadomatsu(c, 1720, y, 0.98, q);
  loopX(c, w, 2060, 140, () => hagoita(c, 0, y + 6, 0.98, 0, q));
  loopX(c, w, 30, 90, () => hago(c, 0, y + 2, 0.86, 0.34, q));
  const r = dice(77);
  for (let i = 0; i < 17; i++) {
    const x = (i / 17) * w + r.in(-30, 30);
    const s = r.in(0.9, 1.15);
    const yy = y + 14 + r.in(-4, 8);
    if (i % 4 !== 2) loopX(c, w, x, 60, () => house(c, 0, yy, s, i % 2, i % 3 ? HOME : HOME2, SHADOW));
  }
  // 雪をかぶった低い松
  for (let i = 0; i < 30; i++) {
    const x = ((i + 0.5) / 30) * w + r.in(-20, 20);
    const s = r.in(0.7, 1.15);
    loopX(c, w, x, 60, () => {
      const yy = y + 26;
      const cs: [number, number, number][] = [[-24 * s, yy, 14 * s], [-6 * s, yy - 10 * s, 18 * s], [18 * s, yy - 3 * s, 15 * s]];
      kiri(c, puffs(cs, yy + 30), { base: '#c3cfb8', shade: '#b0bfa9', k: 5, drop: 4, dropCol: SHADOW });
      kiri(c, puffs(cs.map(([a, b, e]) => [a, b - 3, e * 0.92] as [number, number, number]), yy - 3), { base: '#fdf5ee', shade: '#eadada', k: 3 });
    });
  }
  c.fillStyle = '#fbebdf';
  c.fill(suyari([[w * 0.02, w * 0.1], [w * -0.1, w * 0.2], [-60, w * 0.36], [-60, w + 60]], y + 16, 14));
  c.fill(suyari([[w * 0.56, w * 0.66], [w * 0.48, w * 0.8]], y + 30, 14));
  c.fillRect(0, y + 58, w, h);
}

// ---- 空の遊び ----
/** 奴凧 */
const yakko = (): HTMLCanvasElement =>
  stamp('yakko', 72, 66, (c) => {
    c.translate(36, 33);
    kiri(c, poly([[-32, -14], [-11, -18], [11, -18], [32, -14], [29, 6], [12, 4], [15, 26], [3, 26], [0, 18], [-3, 26], [-15, 26], [-12, 4], [-29, 6]], 2), { base: '#c4d8dc', shade: '#aec6cd', light: '#dbe7e6', k: 4, kl: 2 });
    c.fillStyle = '#eec3b6';
    c.fill(poly([[-12, -18], [12, -18], [8, 4], [-8, 4]]));
    c.fillStyle = '#c4d8dc';
    c.fill(poly([[-5, -18], [5, -18], [3, 4], [-3, 4]]));
    kiri(c, poly([[-9, -31], [9, -31], [10, -17], [-10, -17]], 3), { base: '#f8ead9', shade: '#ead6c6', k: 3 });
    c.fillStyle = '#a99396';
    c.fill(poly([[-9, -31], [9, -31], [9, -27], [-9, -27]], 2));
    c.fillRect(-6, -24, 4, 2);
    c.fillRect(2, -24, 4, 2);
    c.fillStyle = '#f8ead9';
    c.beginPath();
    c.arc(-22, -5, 4.6, 0, TAU);
    c.arc(22, -5, 4.6, 0, TAU);
    c.fill();
  });
const KITE = ['#f0b9ac', '#fbf1e4', '#b8d5da', '#f3dcae'];
function renko(c: C2D, x: number, y: number, dir: 1 | -1, t: number): void {
  // 連凧。糸に沿って波が先へ走る
  const N = 22;
  let px = x;
  let py = y;
  c.strokeStyle = 'rgba(160,130,140,0.5)';
  c.lineWidth = 1;
  const at: [number, number, number, number][] = [];
  c.beginPath();
  c.moveTo(px, py);
  for (let i = 1; i <= N; i++) {
    const u = i / N;
    const w = Math.sin(t * 1.5 - i * 0.42) * 7 * (1 - u * 0.4) + Math.sin(t * 0.6 + i * 0.16) * 7;
    const nx = x + dir * (u * 250 + u * u * 120);
    const ny = y - Math.pow(u, 0.86) * 300 + w;
    c.lineTo(nx, ny);
    at.push([nx, ny, Math.atan2(ny - py, nx - px), lerp(17, 8, u)]);
    px = nx;
    py = ny;
  }
  c.stroke();
  at.forEach(([a, b, g, s], i) => {
    if (i < 3) return;
    c.save();
    c.translate(a, b);
    c.rotate(g + Math.PI / 4 + Math.sin(t * 2 - i * 0.5) * 0.16);
    c.fillStyle = 'rgba(140,100,120,0.14)';
    c.fillRect(-s / 2 + 2, -s / 2 + 2, s, s);
    c.fillStyle = KITE[i % 4];
    c.fillRect(-s / 2, -s / 2, s, s);
    c.fillStyle = 'rgba(150,110,130,0.18)';
    c.beginPath();
    c.moveTo(s / 2, -s / 2);
    c.lineTo(s / 2, s / 2);
    c.lineTo(-s / 2, s / 2);
    c.fill();
    c.restore();
  });
}
function tombo(c: C2D, x: number, y: number, s: number, t: number): void {
  c.save();
  c.translate(x, y);
  c.rotate(Math.sin(t * 1.1) * 0.22);
  c.scale(s, s);
  c.fillStyle = '#cdb48e';
  c.fillRect(-1.3, 0, 2.6, 26);
  c.fillStyle = 'rgba(250,240,214,0.5)';
  c.beginPath();
  c.ellipse(0, 0, 21, 4.4, 0, 0, TAU);
  c.fill();
  const k = Math.cos(t * 21);
  c.fillStyle = '#e8d6ac';
  c.beginPath();
  c.ellipse(0, 0, Math.max(3, Math.abs(k) * 20), 2.8 + (1 - Math.abs(k)) * 1.4, k * 0.12, 0, TAU);
  c.fill();
  c.restore();
}

export const scene: Scene = {
  layers: [
    { depth: 0, w: 960, h: 540, bottom: 540, draw: sky },
    { depth: 0.03, w: 1760, h: 540, bottom: 540, draw: fuji },
    {
      depth: 0.08, w: 1560, h: 260, bottom: 540, draw: hills,
      live(c, t, _th, n) {
        renko(c, 650, 60, -1, t + n * 3);
        renko(c, 1330, 66, 1, t * 0.9 + 9 + n * 3);
        for (const [x, y, p] of [[230, -150, 0], [980, -170, 2]] as const) {
          const a = Math.sin(t * 0.7 + p + n);
          c.save();
          c.translate(x + a * 12, y + Math.cos(t * 0.9 + p) * 9);
          c.rotate(a * 0.12);
          c.strokeStyle = 'rgba(160,130,140,0.4)';
          c.lineWidth = 1;
          c.beginPath();
          c.moveTo(0, 10);
          c.quadraticCurveTo(26, 120, 74, 230);
          c.stroke();
          c.drawImage(yakko(), -30, -28, 60, 55);
          c.restore();
        }
      },
    },
    { depth: 0.16, w: 1900, h: 400, bottom: 540, draw: toysFar },
    {
      depth: 0.3, w: 2280, h: 440, bottom: 540, draw: toysNear,
      live(c, t, _th, n) {
        // 塔のてっぺんで、まだ回っている独楽
        const a = Math.sin(t * 2.2 + n) * 0.075;
        const cv = stamp('spin', 100, 70, (k) => void koma(k, 50, 66, 84, 3, far(0.16)));
        c.save();
        c.translate(806, TOP[1] + 1);
        c.rotate(a);
        c.drawImage(cv, -50, -66, 100, 70);
        c.fillStyle = 'rgba(255,250,240,0.55)';
        const g = wrap(t * 1.6, 1) * TAU;
        c.beginPath();
        c.ellipse(Math.cos(g) * 26, -30 + Math.sin(g) * 6, 7, 2, 0, 0, TAU);
        c.ellipse(-Math.cos(g) * 26, -30 - Math.sin(g) * 6, 7, 2, 0, 0, TAU);
        c.fill();
        c.restore();
      },
    },
  ],
  live(c, cam, t) {
    // 竹とんぼ。ふわりと上がって、流れて落ちる
    for (let i = 0; i < 3; i++) {
      const p = 9 + i * 2.6;
      const k = wrap(t / p + i * 0.37, 1);
      const x = wrap(140 + i * 330 + k * 130 - cam.x * 0.13, 1100) - 70;
      const y = 372 - Math.sin(k * Math.PI) * (210 + i * 34) - i * 14 + cam.y * 0;
      c.globalAlpha = smooth(clamp(k * 8, 0, 1)) * smooth(clamp((1 - k) * 8, 0, 1)) * 0.9;
      tombo(c, x, y, 0.95 - i * 0.12, t + i);
    }
    c.globalAlpha = 1;
  },
  air(c, cam, t) {
    // 梅の花びら
    for (let i = 0; i < 10; i++) {
      const x = wrap(i * 113.7 + t * (16 + (i % 4) * 6) - cam.x * (0.92 + (i % 3) * 0.1), 1060) - 50;
      const y = wrap(i * 71.3 + t * (15 + (i % 3) * 6) + Math.sin(t + i) * 14 - cam.y * 1.05, 600) - 30;
      const cv = stamp(`petal${i % 2}`, 12, 12, (k) => kiri(k, new Path2D('M6 11 C-1 7 0 0 4 1.4 L6 3 L8 1.4 C12 0 13 7 6 11 Z'), { base: i % 2 ? '#fbdcd6' : '#fdf3ec', shade: i % 2 ? '#efc0bb' : '#eed9d2', k: 2.4 }));
      c.save();
      c.translate(x, y);
      c.rotate(t * (0.6 + (i % 3) * 0.3) + i);
      c.scale(1, 0.35 + 0.65 * Math.abs(Math.sin(t * 1.7 + i)));
      c.globalAlpha = 0.8;
      c.drawImage(cv, -5, -5, 10, 10);
      c.restore();
    }
  },
};
