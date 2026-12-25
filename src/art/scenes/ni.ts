// 7章 荷: 夜祭りの町。川端に屋台が並び、瓦屋根の向こうを山車が通り、お城の空に花火が上がる。
// 灯りは橙1色にそろえ、まわりの藍へくすませる(主役の朱と青緑より明るくも鮮やかにもしない)。
import { fade, hash, mix } from '../ink.ts';
import type { Theme } from '../theme.ts';
import { TAU, halo, loopX, stamp, swell } from './kit.ts';
import { card, chochin, eaves, gable, hanabi, haze, kumo, nobori, path, rope, sagAt, shape, yatai } from './matsuri.ts';
import type { C2, Chochin, Roof, Shop, Yatai } from './matsuri.ts';
import type { Scene, SceneLayer } from './types.ts';

const INK = '#0b0d28'; // この舞台のいちばん暗い色
const GLOW = '#8a6078'; // 祭りの灯りが空に映った色

/** 提灯の色。k が大きいほど夜に沈む */
const lamp = (th: Theme, deep: string, k: number): Chochin => ({
  body: mix(th.accent, deep, 0.3 + k),
  core: mix(th.light, deep, 0.18 + k),
  rib: mix(th.accent, deep, 0.6 + k * 0.5),
  cap: mix(deep, INK, 0.6),
});

// ======== 空 ========
const sky: SceneLayer = {
  depth: 0.02,
  w: 1280,
  h: 440,
  bottom: 440,
  draw(c, w, h, th) {
    // 地平に近い紙ほど、祭りの灯りを映して明るい
    const [s0, s1, s2] = th.sky;
    const cols = [mix(s2, GLOW, 0.35), mix(s1, s2, 0.62), mix(s1, s2, 0.22), mix(s0, s1, 0.62), mix(s0, s1, 0.2)];
    c.fillStyle = cols[0];
    c.fillRect(0, 0, w, h);
    [300, 236, 166, 88].forEach((y, i) => {
      const f = swell(i + 41, [1, 2, 5]);
      const p = path((q) => {
        q.moveTo(-20, -20);
        for (let x = -20; x <= w + 20; x += 8) q.lineTo(x, y + f(x / w) * 15);
        q.lineTo(w + 20, -20);
        q.closePath();
      });
      card(c, p, cols[i + 1], { drop: fade(INK, 0.1), dk: 6 });
    });
    for (let i = 0; i < 80; i++) {
      const x = hash(i, 1) * w;
      const y = hash(i, 2) ** 1.3 * 250;
      const r = 0.5 + hash(i, 3) ** 2 * 1.3;
      c.fillStyle = fade('#cfc6de', 0.3 + hash(i, 4) * 0.4);
      c.fill(shape(x, y - r * 1.9, x + r * 0.7, y, x, y + r * 1.9, x - r * 0.7, y));
    }
    // 花火の煙。源氏雲の形で、たなびく
    const smoke = (y: number, hh: number, rows: [number, number][], col: string): void =>
      card(c, path((p) => kumo(p, y, hh, hh * 0.42, rows, 30)), col, { hi: fade('#b8a8c8', 0.22), hk: 1.1, pat: ['seigaiha', fade('#b8a8c8', 0.05), 0.8] });
    smoke(206, 10, [[176, 330], [96, 420], [212, 380], [260, 330]], mix(s1, s2, 0.5));
    smoke(150, 8, [[860, 1010], [790, 962]], mix(s1, s2, 0.12));
    smoke(236, 9, [[700, 822], [640, 900]], mix(s2, GLOW, 0.12));
  },
  live: (c, time, _th, n) => hanabi(c, time, n, 1280),
};

// ======== 遠景: 山の社と天守、低い家並み ========
const far: SceneLayer = {
  depth: 0.09,
  w: 1360,
  h: 330,
  bottom: 480,
  draw(c, w, h, th) {
    const F = mix(th.far, th.sky[2], 0.32);
    const edge = '#a694bd';
    const roof: Roof = { base: mix(th.far, th.mid, 0.3), hi: mix(th.far, edge, 0.4), lo: mix(th.far, th.mid, 0.8), rib: mix(th.far, th.mid, 0.72) };
    const wall = mix(th.far, '#8f88b6', 0.34);
    const line = (seed: number, y: number, amp: number, waves: number[]): Path2D => {
      const f = swell(seed, waves);
      return path((p) => {
        p.moveTo(-20, h + 9);
        for (let x = -20; x <= w + 20; x += 6) p.lineTo(x, y + f(x / w) * amp);
        p.lineTo(w + 20, h + 9);
        p.closePath();
      });
    };
    card(c, line(12, 108, 27, [1, 2, 4]), F, { hi: mix(F, edge, 0.36), hk: 1.6, drop: fade(INK, 0.1) });
    // 山の社へのぼる灯り。つづら折り
    c.fillStyle = mix(th.light, F, 0.36);
    let X = 612;
    let Y = 212;
    for (let i = 0; i < 44; i++) {
      const s = Math.floor(i / 11) % 2 ? -1 : 1;
      X += s * (7.4 - Math.floor(i / 11) * 1.1);
      Y -= 2.7;
      c.beginPath();
      c.arc(X, Y, 1.5 - i * 0.012, 0, TAU);
      c.fill();
    }
    c.fillStyle = mix(th.accent, F, 0.5);
    c.fillRect(X - 8, Y - 13, 16, 2.2);
    c.fillRect(X - 6.4, Y - 9.4, 12.8, 1.5);
    c.fillRect(X - 5.4, Y - 12, 1.8, 12);
    c.fillRect(X + 3.6, Y - 12, 1.8, 12);
    const near = mix(F, th.far, 0.75);
    card(c, line(33, 160, 18, [1, 3, 5]), near, { hi: mix(near, edge, 0.3), hk: 1.5, drop: fade(INK, 0.12) });
    // 天守。石垣から三重に積む
    const x = 1002;
    const y = 146;
    card(
      c,
      path((p) => {
        p.moveTo(x - 76, y + 70);
        p.quadraticCurveTo(x - 52, y + 28, x - 46, y);
        p.lineTo(x + 46, y);
        p.quadraticCurveTo(x + 52, y + 28, x + 76, y + 70);
        p.closePath();
      }),
      mix(th.far, th.mid, 0.2),
      { hi: mix(th.far, edge, 0.34), hk: 1.4, lo: roof.lo, lk: 7 },
    );
    const tier = (yy: number, ww: number, hh: number): void => {
      c.fillStyle = wall;
      c.fillRect(x - ww / 2, yy - hh, ww, hh);
      c.fillStyle = roof.lo;
      c.fillRect(x + ww / 2 - 7, yy - hh, 7, hh);
      c.fillStyle = mix(th.light, wall, 0.34);
      for (let i = 0; i < 4; i++) c.fillRect(x - ww * 0.36 + i * ww * 0.2, yy - hh * 0.62, 3.6, 5.6);
    };
    tier(y + 1, 80, 24);
    eaves(c, x - 53, y - 18, 106, 17, 16, roof, 4.6, 3.4);
    gable(c, x, y - 21, 44, 15, roof, wall);
    tier(y - 33, 58, 20);
    eaves(c, x - 41, y - 48, 82, 15, 14, roof, 4.6, 3.4);
    tier(y - 61, 38, 18);
    eaves(c, x - 30, y - 74, 60, 21, 13, roof, 4.6, 4);
    // 低い家並み。形と高さをばらす
    const low = mix(th.far, th.mid, 0.52);
    let u = -20;
    for (let i = 0; u < w - 24; i++) {
      const ww = 36 + hash(i, 1) * 50;
      const yy = 208 + hash(i, 2) * 24 - Math.max(0, Math.cos(((u - 560) / w) * TAU)) * 12;
      const hh = 15 + hash(i, 3) * 11;
      loopX(c, w, u + ww / 2, ww, () => {
        const a = -ww / 2;
        c.fillStyle = low;
        c.fillRect(a + 3, yy - 2, ww - 6, h);
        c.fillStyle = mix(th.light, th.far, 0.46);
        for (let j = 0; j < 3; j++) if (hash(i, j + 11) > 0.4) c.fillRect(a + 9 + (j * (ww - 18)) / 3, yy + 5, 4.6, 5.8);
        if (hash(i, 5) > 0.6) gable(c, 0, yy, ww + 2, ww * 0.3, roof, low);
        else eaves(c, a, yy, ww, hh, 5 + hash(i, 6) * 7, roof, 4.6, 1.8);
      });
      u += ww - 4;
    }
    haze(c, w, h, 90, 300, GLOW, 0, 0.34);
    c.fillStyle = mix(low, GLOW, 0.34);
    c.fillRect(0, h - 30, w, 30);
  },
};

// ======== 中景: 川向こうの町 ========
interface Machi {
  wall: string;
  wallL: string;
  wallD: string;
  roof: Roof;
  lit: string;
  litL: string;
  bar: string;
}
/** 灯りのもれる格子窓 */
function lattice(c: C2, x: number, y: number, w: number, h: number, t: Machi, on: boolean, step: number, cross = 0): void {
  c.fillStyle = t.bar;
  c.fillRect(x - 1.8, y - 1.8, w + 3.6, h + 3.6);
  c.fillStyle = on ? t.lit : t.wallD;
  c.fillRect(x, y, w, h);
  if (on) {
    c.fillStyle = t.litL;
    c.fill(shape(x, y, x + w * 0.7, y, x + w * 0.3, y + h, x, y + h));
  }
  c.fillStyle = t.bar;
  const n = Math.max(2, Math.round(w / step));
  for (let i = 1; i < n; i++) c.fillRect(x + (i * w) / n - 0.65, y, 1.3, h);
  for (let j = 1; j <= cross; j++) c.fillRect(x, y + (h * j) / (cross + 1) - 0.55, w, 1.1);
}
/** 町家。0=平屋根 1=妻屋根 2=なまこ壁の蔵 3=ひさしに紅白の幕。原点は足もとの左、h は棟までの高さ */
function machiya(c: C2, base: number, w: number, h: number, kind: number, t: Machi, seed: number): void {
  const on = (i: number): boolean => hash(seed, i) > 0.26;
  const kura = kind === 2;
  const fore = kind === 1 || kura;
  const rh = fore ? w * 0.3 : Math.min(40, h * 0.21);
  const top = base - h + rh;
  const wall = kura ? mix(t.wall, '#a9a8cc', 0.2) : t.wall;
  const mid = base - h * 0.44;
  c.fillStyle = wall;
  c.fillRect(4, top - 4, w - 8, base - top + 4);
  c.fillStyle = kura ? mix(wall, '#c4c0e0', 0.2) : t.wallL;
  c.fillRect(4, top, 3, base - top);
  c.fillStyle = t.wallD;
  c.fillRect(w - 13, top, 9, base - top);
  c.fillRect(4, top - 2, w - 8, 9);
  if (kura) {
    const y = mid - 6;
    c.save();
    c.beginPath();
    c.rect(4, y, w - 8, base - y);
    c.clip();
    c.fillStyle = t.wallD;
    c.fillRect(0, y, w, base - y);
    c.strokeStyle = mix(wall, '#c4c0e0', 0.12);
    c.lineWidth = 2.2;
    c.beginPath();
    for (let i = -14; i < w / 15 + 14; i++) {
      c.moveTo(i * 15, y);
      c.lineTo(i * 15 + 180, y + 180);
      c.moveTo(i * 15, y);
      c.lineTo(i * 15 - 180, y + 180);
    }
    c.stroke();
    c.restore();
    c.fillStyle = wall;
    c.fillRect(4, y - 3, w - 8, 3);
    lattice(c, w / 2 - 10, top + 20, 20, 24, t, on(1), 5, 1);
    gable(c, w / 2, top + 1, w + 14, rh, t.roof, wall);
    return;
  }
  const n = Math.max(2, Math.round(w / 46));
  const ww = (w - 24) / n;
  for (let i = 0; i < n; i++) lattice(c, 12 + i * ww + 3.4, top + 16, ww - 6.8, Math.max(10, mid - top - 40), t, on(i + 2), 5);
  const nn = Math.max(2, Math.round(w / 40));
  const vv = (w - 18) / nn;
  for (let i = 0; i < nn; i++) lattice(c, 9 + i * vv + 3, mid + 14, vv - 6, base - mid, t, on(i + 20), 7, 3);
  eaves(c, -6, mid + 6, w + 12, 20, 6, t.roof, 5.8, 2.4);
  if (kind === 3) {
    // 祭りの幕
    const k = Math.round(w / 9);
    for (let i = 0; i < k; i++) {
      const a = (i * w) / k;
      c.fillStyle = i % 2 ? mix('#cfc3cc', t.wallD, 0.5) : mix('#a04a56', t.wallD, 0.55);
      c.fillRect(a, mid + 6, w / k + 0.3, 10 + Math.sin((i / k) * Math.PI * 4) * 1.6);
    }
  }
  if (fore) gable(c, w / 2, top + 1, w + 16, rh, t.roof, t.wall);
  else eaves(c, -7, top + 3, w + 14, rh, 14, t.roof, 5.8, 3.4);
}

const TOWN_W = 1660;
const STREET = 262; // 中景の絵の中での、道の高さ
/** 竿燈。稲穂の形に提灯をつるした竿 */
function kanto(c: C2, th: Theme, x: number, z: number, ang: number): void {
  const rows = [2, 4, 6, 6, 6, 6, 4, 2];
  const cv = stamp('ni-kanto', 150, 236, (s) => {
    const o = lamp(th, th.mid, 0.24);
    s.translate(75, 6);
    s.strokeStyle = mix(th.mid, INK, 0.4);
    s.lineWidth = 2;
    s.beginPath();
    s.moveTo(0, -4);
    s.lineTo(0, 230);
    s.stroke();
    s.lineWidth = 1.2;
    rows.forEach((n, i) => {
      const y = 10 + i * 24;
      const hw = (n / 2) * 21;
      s.beginPath();
      s.moveTo(-hw, y);
      s.lineTo(hw, y);
      s.stroke();
      for (let j = 0; j < n; j++) chochin(s, (j - (n - 1) / 2) * 21, y, 6.6, o, 1.24);
    });
    s.fillStyle = mix(th.light, th.mid, 0.4);
    s.fill(shape(0, -6, 4, 0, 0, 6, -4, 0));
  });
  c.save();
  c.translate(x, STREET + 20);
  c.rotate(ang);
  c.drawImage(cv, -75 * z, -330 * z, 150 * z, 236 * z);
  c.fillStyle = mix(th.mid, INK, 0.4);
  c.fillRect(-1, -104 * z, 2, 104 * z);
  c.restore();
}
/** 山車。屋根の上に御幣、二段に提灯 */
function dashi(c: C2, th: Theme, x: number, t: number): void {
  const cv = stamp('ni-dashi', 190, 250, (s) => {
    const M = th.mid;
    const body = mix('#7c4450', M, 0.5);
    const dk = mix(M, INK, 0.45);
    const gold = mix('#d8a657', M, 0.4);
    const roof: Roof = { base: mix(M, th.near, 0.4), hi: mix('#d8a657', M, 0.45), lo: mix(th.near, INK, 0.4), rib: th.near };
    const o = lamp(th, M, 0.16);
    s.translate(95, 246);
    // 車輪と台
    for (const q of [-42, 42]) {
      s.fillStyle = dk;
      s.beginPath();
      s.arc(q, -18, 18, 0, TAU);
      s.fill();
      s.strokeStyle = mix(M, '#a08a9a', 0.35);
      s.lineWidth = 2.4;
      s.beginPath();
      s.arc(q, -18, 13, 0, TAU);
      for (let i = 0; i < 4; i++) {
        const a = (i / 4) * Math.PI;
        s.moveTo(q - Math.cos(a) * 13, -18 - Math.sin(a) * 13);
        s.lineTo(q + Math.cos(a) * 13, -18 + Math.sin(a) * 13);
      }
      s.stroke();
    }
    card(s, shape(-70, -52, 70, -52, 64, -30, -64, -30), body, { hi: gold, hk: 2, lo: dk, lk: 4 });
    // 一段目の幕
    for (let i = 0; i < 10; i++) {
      s.fillStyle = i % 2 ? mix('#d6c9cc', M, 0.42) : body;
      s.fillRect(-55 + i * 11, -112, 11.2, 60);
    }
    s.fillStyle = fade(INK, 0.3);
    s.fillRect(-55, -112, 110, 14);
    s.fillRect(38, -112, 17, 60);
    for (const q of [-58, 53]) {
      s.fillStyle = dk;
      s.fillRect(q, -118, 5, 68);
    }
    card(s, shape(-68, -122, 68, -122, 62, -110, -62, -110), gold, { lo: mix(gold, dk, 0.6), lk: 3 });
    for (let i = 0; i < 6; i++) chochin(s, -50 + i * 20, -110, 7.6, o, 1.2);
    // 二段目
    s.fillStyle = mix(th.accent, M, 0.62);
    s.fillRect(-38, -168, 76, 47);
    s.fillStyle = dk;
    for (let i = 0; i < 5; i++) s.fillRect(-40 + i * 19, -170, 3.4, 49);
    s.fillStyle = body;
    s.fillRect(-46, -134, 92, 12);
    s.fillStyle = gold;
    s.fillRect(-46, -135, 92, 2);
    for (let i = 0; i < 5; i++) chochin(s, -40 + i * 20, -168, 7, o, 1.2);
    // 唐破風の屋根
    card(
      s,
      path((p) => {
        p.moveTo(-72, -166);
        p.bezierCurveTo(-46, -170, -34, -196, 0, -196);
        p.bezierCurveTo(34, -196, 46, -170, 72, -166);
        p.quadraticCurveTo(74, -174, 66, -178);
        p.bezierCurveTo(48, -184, 36, -212, 0, -212);
        p.bezierCurveTo(-36, -212, -48, -184, -66, -178);
        p.quadraticCurveTo(-74, -174, -72, -166);
        p.closePath();
      }),
      roof.base,
      { hi: roof.hi, hk: 2, lo: roof.lo, lk: 2 },
    );
    // 御幣と扇
    s.fillStyle = gold;
    s.beginPath();
    s.moveTo(0, -210);
    s.arc(0, -210, 20, Math.PI * 1.14, Math.PI * 1.86);
    s.fill();
    s.fillStyle = mix('#a04a56', M, 0.4);
    s.beginPath();
    s.arc(0, -217, 5.2, 0, TAU);
    s.fill();
    for (const q of [-1, 1]) {
      s.strokeStyle = dk;
      s.lineWidth = 1.2;
      s.beginPath();
      s.moveTo(q * 70, -170);
      s.lineTo(q * 78, -168);
      s.stroke();
      for (let i = 0; i < 3; i++) chochin(s, q * 74, -166 + i * 19, 6.4, o, 1.2);
    }
  });
  const bob = Math.abs(Math.sin(t * 2.1)) * 1.4;
  c.save();
  c.translate(x, STREET + 16 - bob);
  c.rotate(Math.sin(t * 1.05) * 0.008);
  c.drawImage(cv, -95, -246, 190, 250);
  c.restore();
}
const town: SceneLayer = {
  depth: 0.22,
  w: TOWN_W,
  h: 346,
  bottom: 540,
  draw(c, w, h, th) {
    const M = th.mid;
    const t: Machi = {
      wall: mix(M, '#6d6690', 0.2),
      wallL: mix(M, '#a79ac0', 0.36),
      wallD: mix(M, th.near, 0.8),
      roof: { base: mix(M, th.near, 0.42), hi: mix(M, '#a9a2cc', 0.46), lo: mix(th.near, INK, 0.3), rib: mix(M, th.near, 0.98) },
      lit: mix(th.accent, M, 0.66),
      litL: mix(th.light, M, 0.57),
      bar: mix(M, th.near, 0.85),
    };
    // [左, 幅, 高さ, 種類]。背の高い家と低い家、蔵を混ぜ、間をあけて奥を見せる
    const list: readonly [number, number, number, number][] = [
      [-52, 142, 216, 3], [96, 104, 244, 2], [206, 150, 196, 0], [560, 128, 228, 1], [692, 158, 204, 3], [856, 100, 250, 2],
      [1064, 150, 210, 0], [1218, 118, 240, 1], [1342, 162, 198, 3], [1510, 96, 236, 2],
    ];
    list.forEach(([x, ww, hh, kind], i) => loopX(c, w, x, ww + 20, () => machiya(c, STREET, ww, hh, kind, t, i + 40)));
    // 太鼓橋。欄干の玉に灯り
    const x = 458;
    const A = (o: number) => (p: Path2D): void => {
      p.moveTo(x - 108, STREET + 6 + o);
      p.quadraticCurveTo(x, STREET - 104 + o, x + 108, STREET + 6 + o);
    };
    const wood = mix(M, '#84506a', 0.42);
    const woodL = mix(wood, '#cda6b0', 0.4);
    card(
      c,
      path((p) => {
        A(0)(p);
        p.lineTo(x + 108, STREET + 24);
        p.quadraticCurveTo(x, STREET - 82, x - 108, STREET + 24);
        p.closePath();
      }),
      wood,
      { hi: woodL, hk: 2, lo: mix(wood, th.near, 0.7), lk: 3 },
    );
    c.strokeStyle = wood;
    c.lineWidth = 2.8;
    for (const o of [-20, -10]) c.stroke(path(A(o)));
    for (let i = 0; i <= 8; i++) {
      const [X, Y] = sagAt(x - 108, STREET + 6, x + 108, STREET + 6, -55, 0.04 + (i / 8) * 0.92);
      c.fillStyle = mix(wood, th.near, 0.3);
      c.fillRect(X - 2.4, Y - 23, 4.8, 27);
      c.fillStyle = woodL;
      c.fillRect(X - 2.4, Y - 23, 1.5, 25);
      c.fillStyle = mix(th.accent, M, 0.42);
      c.beginPath();
      c.arc(X, Y - 25.4, 3, 0, TAU);
      c.fill();
    }
    haze(c, w, h, 60, 270, mix(th.sky[2], GLOW, 0.4), 0, 0.24);
    // 川岸
    c.fillStyle = mix(th.near, M, 0.34);
    c.fillRect(0, STREET, w, h);
    c.fillStyle = mix(th.near, M, 0.1);
    c.fillRect(0, STREET + 44, w, h);
  },
  live(c, time, th, n) {
    const w = Math.sin(time * 0.62 + n) * 0.04 + Math.sin(time * 1.31 + n * 2) * 0.018;
    kanto(c, th, 402, 0.94, w);
    if (n % 2 === 0) kanto(c, th, 1010, 0.8, -w * 0.9 + 0.015);
    // 山車は1枚の端から端までをゆっくり渡る。隣の1枚とは半分ずらす
    dashi(c, th, (((time * 7 + 760 + n * 611) % TOWN_W) + TOWN_W) % TOWN_W, time);
  },
};

// ======== 近景: 岸に並ぶ屋台 ========
const FAIR_W = 1960;
const BANK = 238;
const POLES: readonly (readonly [number, number])[] = [[36, 24], [322, 44], [560, 16], [872, 36], [1178, 22], [1420, 46], [1700, 14]];
/** 柱から柱へ渡した提灯の位置 */
const LAMPS = POLES.flatMap(([x, y], i) => {
  const [x1, y1] = i + 1 < POLES.length ? POLES[i + 1] : [POLES[0][0] + FAIR_W, POLES[0][1]];
  const n = Math.round((x1 - x) / 35);
  const sag = 30 + hash(i, 8) * 16;
  return Array.from({ length: n - 1 }, (_, j) => sagAt(x, y + 8, x1, y1 + 8, sag, (j + 1) / n));
});
/** 菰樽。3段に積む */
function taru(c: C2, x: number, y: number, N: string): void {
  const straw = mix('#b89a78', N, 0.52);
  const rows = [3, 2, 1];
  rows.forEach((n, r) => {
    for (let i = 0; i < n; i++) {
      const X = x + (i - (n - 1) / 2) * 40;
      const Y = y - r * 33;
      const p = path((q) => {
        q.moveTo(X - 16, Y);
        q.quadraticCurveTo(X - 21, Y - 17, X - 16, Y - 33);
        q.lineTo(X + 16, Y - 33);
        q.quadraticCurveTo(X + 21, Y - 17, X + 16, Y);
        q.closePath();
      });
      card(c, p, straw, { hi: mix(straw, '#e6cfb0', 0.45), hk: 1.8, lo: mix(straw, N, 0.6), lk: 6 });
      c.fillStyle = mix([ '#8c4a50', '#4c5590', '#7a5a86' ][(r + i) % 3], N, 0.36);
      c.beginPath();
      c.arc(X, Y - 16, 8.4, 0, TAU);
      c.fill();
      c.fillStyle = straw;
      c.beginPath();
      for (let k = 0; k < 3; k++) {
        const a = (k / 3) * TAU - TAU / 4;
        c.moveTo(X, Y - 16);
        c.arc(X + Math.cos(a) * 3.6, Y - 16 + Math.sin(a) * 3.6, 2.7, 0, TAU);
      }
      c.fill();
      c.fillStyle = mix(N, INK, 0.3);
      c.fillRect(X - 19, Y - 28.4, 38, 1.8);
      c.fillRect(X - 19, Y - 5, 38, 1.8);
    }
  });
}
/** 川端の柳。細い枝を奥(暗い)から手前(明るい)へ3回垂らす */
function yanagi(c: C2, x: number, y: number, N: string, seed: number): void {
  const bark = mix(N, '#6a5a74', 0.3);
  card(
    c,
    path((p) => {
      p.moveTo(x - 13, y);
      p.bezierCurveTo(x - 4, y - 40, x - 20, y - 70, x - 5, y - 104);
      p.quadraticCurveTo(x - 18, y - 132, x - 46, y - 143);
      p.quadraticCurveTo(x - 14, y - 139, x + 1, y - 118);
      p.quadraticCurveTo(x + 14, y - 142, x + 50, y - 148);
      p.quadraticCurveTo(x + 18, y - 132, x + 9, y - 98);
      p.bezierCurveTo(x - 2, y - 66, x + 14, y - 40, x + 14, y);
      p.closePath();
    }),
    bark,
    { hi: mix(bark, '#a596ae', 0.4), hk: 2, lo: mix(N, INK, 0.4), lk: 4 },
  );
  for (let k = 0; k < 3; k++) {
    const col = mix(mix(N, INK, 0.24), mix(N, '#6d7a9c', 0.5), k * 0.5);
    c.fillStyle = c.strokeStyle = col;
    const n = 17;
    for (let i = 0; i < n; i++) {
      const u = (i + hash(i, seed + k)) / n - 0.5;
      const X = x + 4 + u * 166;
      const top = y - 154 + Math.abs(u) ** 1.7 * 86 + hash(i, seed + k + 9) * 12;
      const len = (0.62 + hash(i, seed + k + 20) * 0.6) * (108 - Math.abs(u) * 58);
      const s = u * 26 + (hash(i, seed + k + 30) - 0.5) * 9;
      // 枝は外へ弧を描いてから落ちる
      const at = (t: number): [number, number] => sagAt(X - u * 34, top + 4, X + s, top + len, -14 + len * 0.02, t);
      c.lineWidth = 1.1;
      c.beginPath();
      for (let j = 0; j <= 8; j++) c.lineTo(...at(j / 8));
      c.stroke();
      c.beginPath();
      for (let j = 1; j < len / 5.4; j++) {
        const [px, py] = at(j / (len / 5.4));
        const q = j % 2 ? 1 : -1;
        const z = 4.6 - (j / (len / 5.4)) * 1.6;
        c.moveTo(px, py);
        c.quadraticCurveTo(px + q * z * 1.1, py + z * 0.6, px + q * z * 0.8, py + z * 2.1);
        c.quadraticCurveTo(px + q * 0.2, py + z * 1.4, px, py);
      }
      c.fill();
    }
  }
}
const fair: SceneLayer = {
  depth: 0.44,
  depthY: 0.3,
  w: FAIR_W,
  h: 340,
  bottom: 540,
  draw(c, w, h, th) {
    const N = th.near;
    const o = lamp(th, N, 0.1);
    const dark = mix(N, INK, 0.45);
    const pole = mix(N, '#8a6a5a', 0.26);
    POLES.forEach(([x, y], i) => {
      const [x1, y1] = i + 1 < POLES.length ? POLES[i + 1] : [POLES[0][0] + w, POLES[0][1]];
      const sag = 30 + hash(i, 8) * 16;
      loopX(c, w, (x + x1) / 2, (x1 - x) / 2, () => rope(c, (x - x1) / 2, y + 8, (x1 - x) / 2, y1 + 8, sag, dark, 1.4));
    });
    for (const [x, y] of LAMPS) loopX(c, w, x, 24, () => {
      halo(c, 0, y + 12, 21, th.accent, 0.045, 2);
      chochin(c, 0, y, 7.4, o);
    });
    for (const [x, y] of POLES) {
      c.fillStyle = dark;
      c.fillRect(x - 3, y, 6, BANK - y);
      c.fillStyle = pole;
      c.fillRect(x - 3, y, 2.2, BANK - y);
      c.fillStyle = mix(pole, th.light, 0.24);
      c.beginPath();
      c.arc(x, y - 1, 4, 0, TAU);
      c.fill();
    }
    // 柳と菰樽と幟で、屋台の並びの調子を崩す
    yanagi(c, 684, BANK, N, 3);
    yanagi(c, 1586, BANK, N, 51);
    taru(c, 1262, BANK, N);
    nobori(c, 812, BANK, 172, mix('#8c5a66', N, 0.5), dark, mix('#c9a2ac', N, 0.45), mix('#d8c9c4', N, 0.5));
    nobori(c, 846, BANK, 150, mix('#5a66a0', N, 0.5), dark, mix('#a2acd8', N, 0.45), mix('#d8c9c4', N, 0.5));
    nobori(c, 1660, BANK, 164, mix('#7a5a86', N, 0.5), dark, mix('#b9a2c9', N, 0.45), mix('#d8c9c4', N, 0.5));
    const cloth = ['#8c4a50', '#4c5590', '#7a5a86', '#8f6a4a', '#46707e'];
    const shop = (x: number, ww: number, hh: number, k: Shop, i: number): void => {
      const set: Yatai = {
        a: mix(cloth[i], N, 0.44),
        b: mix('#cfc4c0', N, 0.54),
        lit: mix('#c08456', N, 0.56),
        litL: mix('#e2a868', N, 0.5),
        goods: mix(mix('#c08456', N, 0.56), dark, 0.62),
        post: mix(N, '#8a6a5a', 0.32),
        dark,
      };
      loopX(c, w, x, ww / 2 + 16, () => {
        yatai(c, 0, BANK, ww, hh, k, set, i % 2 > 0);
        // 軒の両わきの提灯
        for (const q of [-1, 1]) chochin(c, q * (ww / 2 + 3), BANK - hh + 31, 6.4, o, 1.3);
      });
    };
    shop(178, 156, 122, 'ame', 0);
    shop(448, 176, 128, 'men', 1);
    shop(1030, 164, 126, 'kaza', 2);
    shop(1430, 144, 118, 'nabe', 3);
    shop(1836, 170, 124, 'kingyo', 4);
    // 石垣の岸
    c.fillStyle = mix(N, INK, 0.14);
    c.fillRect(0, BANK, w, h);
    const nx = Math.round(w / 47);
    for (let r = 0; r < 5; r++)
      for (let i = 0; i < nx; i++) {
        const q = hash(i, r + 60);
        const ww = w / nx;
        c.fillStyle = mix(N, q > 0.5 ? '#7c78a6' : INK, 0.03 + q * 0.09);
        loopX(c, w, (i + 0.5 + (r % 2) * 0.5) * ww, ww, () => {
          c.beginPath();
          c.roundRect(-ww / 2 + 1.2, BANK + 7 + r * 21, ww - 2.4 - q * 2, 18.8, 5);
          c.fill();
        });
      }
    c.fillStyle = mix(N, '#8a86b4', 0.3);
    c.fillRect(0, BANK, w, 3.2);
    c.fillStyle = mix(N, INK, 0.14);
    c.fillRect(0, h - 3, w, 3);
  },
  live(c, time, th) {
    // 火のゆらぎ。4つに1つだけ、ふっと明るくなる
    const cv = stamp('ni-glow', 60, 60, (s) => {
      halo(s, 30, 30, 28, th.light, 0.1, 3);
      s.fillStyle = fade(th.light, 0.5);
      s.beginPath();
      s.ellipse(29, 30, 4.4, 7, 0, 0, TAU);
      s.fill();
    });
    for (let i = 1; i < LAMPS.length; i += 4) {
      const a = Math.sin(time * (1.1 + hash(i, 5) * 0.9) + i * 2.4);
      if (a < 0.05) continue;
      c.globalAlpha = a * 0.55;
      c.drawImage(cv, LAMPS[i][0] - 30, LAMPS[i][1] - 18, 60, 60);
    }
    c.globalAlpha = 1;
  },
};
export const scene: Scene = { layers: [sky, far, town, fair] };
