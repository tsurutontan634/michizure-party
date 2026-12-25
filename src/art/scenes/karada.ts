// 9章 体: 夕焼けの小さな町。家は主役とほとんど同じ背丈で、歩く2人が大きく見える。
// 上の6割は大きな夕日と空だけにして静かに空け、町の賑わいは低い所に集める。
// 朱のミチが沈まないよう、空の橙は淡い桃色へ寄せる。
import { fade, hash, mix } from '../ink.ts';
import type { Theme } from '../theme.ts';
import { TAU, dice, lerp, loopX, puffs, ridge, stamp, strata, swell, wrap } from './kit.ts';
import { card, eaves, gable, haze, path, rope, sagAt, shape, tori } from './matsuri.ts';
import type { C2, Roof } from './matsuri.ts';
import type { Scene, SceneLayer } from './types.ts';

const DUSK = '#3f3158'; // いちばん暗い所
const CREAM = '#ffe9c4';

// ======== 空 ========
const SKY_W = 1320;
/** すじ雲。両端のとがった帯を少しずつずらして重ねる */
const suji = (x: number, y: number, len: number, t: number, seed: number): Path2D => {
  const r = dice(seed);
  return path((p) => {
    for (let i = 0; i < 4; i++) {
      const l = len * r.in(0.42, 1) * (i ? 0.8 : 1);
      const X = x + (len - l) * r.in(-0.5, 0.5);
      const Y = y + (i - 1.2) * t * 0.62;
      const k = t * r.in(0.6, 1);
      p.moveTo(X - l / 2, Y + k * 0.1);
      p.bezierCurveTo(X - l * 0.24, Y - k * 0.7, X + l * 0.2, Y - k * 0.5, X + l / 2, Y - k * 0.06);
      p.bezierCurveTo(X + l * 0.26, Y + k * 0.5, X - l * 0.2, Y + k * 0.62, X - l / 2, Y + k * 0.1);
      p.closePath();
    }
  });
};
const sky: SceneLayer = {
  depth: 0.02,
  w: SKY_W,
  h: 460,
  bottom: 460,
  draw(c, w, h, th) {
    const [s0, s1, s2] = th.sky;
    strata(c, w, h, [mix(s0, DUSK, 0.12), mix(s0, s1, 0.24), mix(s0, s1, 0.58), mix(s1, s2, 0.1), mix(s1, s2, 0.5), mix(s2, CREAM, 0.12)], [58, 118, 178, 236, 292], 21, 15, fade(DUSK, 0.09));
    // 大きな夕日。薄い紙の輪を外から重ねる
    const X = 486;
    const Y = 232;
    for (const [r, a] of [[196, 0.13], [162, 0.17], [134, 0.24]] as const) {
      c.fillStyle = fade(CREAM, a);
      c.beginPath();
      c.arc(X, Y, r, 0, TAU);
      c.fill();
    }
    card(c, path((p) => p.arc(X, Y, 108, 0, TAU)), mix(CREAM, '#ffd9a4', 0.4), { hi: '#fff4db', hk: 5, lo: '#fbd0a0', lk: 11 });
    // 入道雲。日の当たる縁だけ明るい
    const cloud = (cs: readonly (readonly [number, number, number])[], floor: number, base: string): void => {
      const xs = cs.map((q) => q[0]);
      const mid = (Math.min(...xs) + Math.max(...xs)) / 2;
      loopX(c, w, mid, 260, () => card(c, puffs(cs.map(([x, y, r]) => [x - mid, y, r] as const), floor), base, { hi: mix(base, CREAM, 0.42), hk: 2.4, lo: mix(base, s0, 0.13), lk: 7, drop: fade(DUSK, 0.05), dk: 5 }));
    };
    cloud([[906, 296, 20], [938, 280, 34], [972, 244, 46], [1024, 200, 54], [1082, 226, 50], [1132, 258, 42], [1174, 284, 28], [1204, 296, 16]], 296, mix(s1, s2, 0.34));
    cloud([[1008, 302, 18], [1042, 286, 28], [1086, 268, 36], [1136, 282, 30], [1178, 294, 20], [1204, 302, 12]], 302, mix(s1, s2, 0.56));
    cloud([[8, 304, 16], [36, 290, 26], [76, 274, 32], [118, 288, 26], [150, 300, 15], [172, 304, 8]], 304, mix(s1, s2, 0.24));
    // すじ雲。日の前を横切る
    const band = (x: number, y: number, len: number, t: number, seed: number, col: string): void =>
      loopX(c, w, x, len / 2, () => card(c, suji(0, y, len, t, seed), col, { lo: mix(col, CREAM, 0.6), lk: 1.6 }));
    band(250, 74, 420, 13, 3, mix(s0, s1, 0.5));
    band(820, 104, 520, 15, 4, mix(s0, s1, 0.66));
    band(1190, 52, 330, 11, 5, mix(s0, s1, 0.42));
    band(330, 156, 380, 12, 6, mix(s0, s1, 0.92));
    band(604, 212, 330, 12, 7, mix(s1, s0, 0.14));
    band(420, 262, 300, 10, 8, mix(s1, s0, 0.05));
    band(700, 288, 260, 9, 9, mix(s1, s2, 0.2));
  },
  live(c, time, th, n) {
    // ねぐらへ帰るカラス
    const col = mix(th.sky[0], DUSK, 0.6);
    for (let g = 0; g < 2; g++) {
      const T = 58 + g * 23;
      const u = wrap(time + 17 + n * 29 + g * 34, T) / T;
      const x = lerp(SKY_W * 0.93, -60, u);
      const y = 118 + g * 58 + Math.sin(u * 5) * 16;
      for (let i = 0; i < 4 - g; i++) {
        const q = hash(i, g + 3);
        // 羽ばたいては、しばらく滑る
        const beat = wrap(time * 0.5 + q * 3, 1) < 0.6 ? time * 9 + i * 1.9 : 0.4;
        tori(c, x + i * 27 + q * 12, y + (hash(i, g + 7) - 0.5) * 34 + Math.sin(time * 1.1 + i) * 3, 6.4 - g * 1.6, beat, col);
      }
    }
  },
};

// ======== 遠景: 富士と、霞んだ町 ========
const FAR_W = 1460;
const DEPA: readonly [number, number] = [330, 158]; // 百貨店の屋上
const far: SceneLayer = {
  depth: 0.06,
  w: FAR_W,
  h: 330,
  bottom: 480,
  draw(c, w, h, th) {
    const air = mix(th.sky[2], th.sky[1], 0.3);
    const F = mix(th.far, air, 0.2);
    // 富士。右の面を影に
    loopX(c, w, 812, 380, () => {
      const p = new Path2D('M-380 208 C-190 196 -90 118 -30 26 Q-24 18 -16 21 L-6 25 L6 20 L16 23 Q26 18 33 27 C94 120 196 196 380 208 L380 340 L-380 340 Z');
      card(c, p, F, { hi: mix(F, CREAM, 0.45), hk: 2 });
      c.save();
      c.clip(p);
      c.fillStyle = mix(F, th.sky[0], 0.24);
      c.fill(shape(8, 14, 6, 60, 22, 92, 12, 128, 44, 168, 38, 210, 400, 230, 400, 14));
      // 雪。すそはぎざぎざ
      const cap = shape(-60, 10, 60, 10, 62, 64, 50, 62, 42, 80, 33, 66, 25, 90, 14, 68, 6, 84, -4, 66, -14, 94, -23, 68, -33, 82, -42, 64, -60, 72);
      c.fillStyle = mix(F, '#fff3e4', 0.56);
      c.fill(cap);
      c.clip(cap);
      c.fillStyle = mix(F, '#e9d3dc', 0.36);
      c.fill(shape(8, 14, 6, 60, 22, 92, 80, 100, 80, 10));
      c.restore();
    });
    const hill = (seed: number, y: number, amp: number, col: string, waves: number[]): void => {
      const f = swell(seed, waves);
      card(c, ridge(w, h + 9, (x) => y + f(x / w) * amp), col, { hi: mix(col, CREAM, 0.36), hk: 1.6, drop: fade(DUSK, 0.06), dk: 5 });
    };
    hill(5, 176, 15, mix(th.far, air, 0.06), [1, 3, 5]);
    // 霞んだ町の影。背の低い箱をならべる
    const low = mix(th.far, th.mid, 0.24);
    const lit = mix(th.light, low, 0.4);
    let x = -10;
    for (let i = 0; x < w - 14; i++) {
      const ww = 15 + hash(i, 2) * 26;
      const hh = 7 + hash(i, 3) ** 2 * 19;
      loopX(c, w, x + ww / 2, ww, () => {
        c.fillStyle = hash(i, 4) > 0.5 ? low : mix(low, th.far, 0.45);
        if (hash(i, 5) > 0.45) c.fill(shape(-ww / 2, 199, -ww / 2, 199 - hh, 0, 199 - hh - ww * 0.26, ww / 2, 199 - hh, ww / 2, 199));
        else c.fillRect(-ww / 2, 199 - hh, ww, hh + 1);
        c.fillStyle = lit;
        for (let j = 0; j < 3; j++) if (hash(i, j + 20) > 0.52) c.fillRect(-ww * 0.3 + j * ww * 0.26, 202 - hh, 2, 2.6);
      });
      x += ww + (hash(i, 6) > 0.8 ? 9 : -1);
    }
    // 百貨店。屋上に小さな観覧車がまわる
    const [dx, dy] = DEPA;
    c.fillStyle = mix(low, th.mid, 0.24);
    c.fillRect(dx - 44, dy, 88, 44);
    c.fillStyle = mix(low, CREAM, 0.26);
    c.fillRect(dx - 44, dy, 3, 44);
    c.fillRect(dx - 47, dy - 2, 94, 2.6);
    c.fillStyle = lit;
    for (let j = 0; j < 3; j++) for (let i = 0; i < 9; i++) if (hash(i, j + 50) > 0.3) c.fillRect(dx - 37 + i * 8.6, dy + 7 + j * 10, 4.6, 4.8);
    hill(8, 206, 7, mix(th.far, th.mid, 0.36), [2, 5, 9]);
    haze(c, w, h, 130, 236, air, 0, 0.34);
  },
  live(c, time, th) {
    const col = mix(th.far, th.mid, 0.62);
    const [x, y] = DEPA;
    // 観覧車
    const cv = stamp('karada-wheel', 60, 60, (s) => {
      s.translate(30, 30);
      s.strokeStyle = col;
      s.lineWidth = 1.5;
      s.beginPath();
      s.arc(0, 0, 21, 0, TAU);
      s.moveTo(17, 0);
      s.arc(0, 0, 17, 0, TAU);
      for (let i = 0; i < 4; i++) {
        const a = (i / 4) * Math.PI;
        s.moveTo(Math.cos(a) * 21, Math.sin(a) * 21);
        s.lineTo(-Math.cos(a) * 21, -Math.sin(a) * 21);
      }
      s.stroke();
    });
    const cy = y - 27;
    c.fillStyle = col;
    c.fill(shape(x + 14, cy, x + 17, cy, x + 28, y, x + 24, y));
    c.fill(shape(x + 14, cy, x + 17, cy, x + 7, y, x + 3, y));
    c.save();
    c.translate(x + 15.5, cy);
    c.rotate(time * 0.12);
    c.drawImage(cv, -30, -30, 60, 60);
    c.restore();
    for (let i = 0; i < 8; i++) {
      const a = time * 0.12 + (i / 8) * TAU;
      c.fillStyle = i % 2 ? mix(th.light, th.far, 0.35) : mix('#a8707e', th.far, 0.3);
      c.beginPath();
      c.arc(x + 15.5 + Math.cos(a) * 21, cy + Math.sin(a) * 21 + 1.6, 3, 0, TAU);
      c.fill();
    }
    // 広告の気球
    const s = Math.sin(time * 0.5) * 5;
    const bx = x - 26 + s;
    const by = y - 96 + Math.sin(time * 0.37) * 2;
    c.strokeStyle = col;
    c.lineWidth = 0.8;
    c.beginPath();
    c.moveTo(x - 30, y);
    c.quadraticCurveTo(x - 30 + s * 0.2, y - 50, bx, by + 10);
    c.stroke();
    const ball = stamp('karada-ball', 30, 34, (k) => {
      k.translate(15, 15);
      const p = path((q) => q.arc(0, 0, 13, 0, TAU));
      card(k, p, mix('#b06a74', th.far, 0.42), { hi: mix(th.far, CREAM, 0.6), hk: 1.6, lo: mix('#8a5a70', th.far, 0.3), lk: 4 });
      k.clip(p);
      k.fillStyle = mix(CREAM, th.far, 0.3);
      k.beginPath();
      k.ellipse(0, 0, 5, 13, 0, 0, TAU);
      k.fill();
    });
    c.drawImage(ball, bx - 11.4, by - 11.4, 22.8, 25.8);
    c.fillStyle = mix(CREAM, th.far, 0.34);
    c.fill(shape(bx - 2.8, by + 14, bx + 2.8, by + 14, bx + 3 - s * 0.2, by + 42, bx - 2.4 - s * 0.2, by + 42));
  },
};

// ======== 町の部品 ========
interface Ie {
  wall: string;
  wallL: string;
  wallD: string;
  roof: Roof;
  lit: string;
  glass: string;
  line: string;
  cloth: string;
}
const WALLS = ['#e2c3a4', '#cfa3a0', '#b9a2bd', '#d9b9a0'];
const ROOFS = ['#6d5a8c', '#94606c', '#5d6a90', '#7c5a7c'];
/** 家の色。tone は層の色、k は空気に沈む量 */
function paint(th: Theme, tone: string, k: number, i: number): Ie {
  const wall = mix(WALLS[Math.floor(hash(i, 81) * 4)], tone, k);
  const r = mix(ROOFS[Math.floor(hash(i, 82) * 4)], tone, k * 0.8);
  return {
    wall,
    wallL: mix(wall, CREAM, 0.34),
    wallD: mix(wall, DUSK, 0.26),
    roof: { base: r, hi: mix(r, CREAM, 0.4), lo: mix(r, DUSK, 0.4), rib: mix(r, DUSK, 0.24) },
    lit: mix(th.light, tone, k * 0.4),
    glass: mix(tone, DUSK, 0.3),
    line: mix(tone, DUSK, 0.5),
    cloth: mix(['#8a6a90', '#a8707e', '#6a7a9c'][Math.floor(hash(i, 83) * 3)], tone, k * 0.7),
  };
}
/** 桟の入った窓 */
function mado(c: C2, x: number, y: number, w: number, h: number, k: Ie, on: boolean): void {
  c.fillStyle = k.line;
  c.fillRect(x - 0.9, y - 0.9, w + 1.8, h + 1.8);
  c.fillStyle = on ? k.lit : k.glass;
  c.fillRect(x, y, w, h);
  c.fillStyle = k.line;
  c.fillRect(x + w / 2 - 0.4, y, 0.8, h);
  if (h > 6) c.fillRect(x, y + h / 2 - 0.4, w, 0.8);
}
/** 小さな家。原点は足もとの中央、h は壁の高さ。0=平屋根 1=妻屋根 2=商店 3=3階建て 4=長屋 */
function ie(c: C2, w: number, h: number, kind: number, k: Ie, seed: number): void {
  const on = (i: number): boolean => hash(seed, i) > 0.45;
  const L = -w / 2;
  const wall = (x: number, ww: number, hh: number): void => {
    c.fillStyle = k.wall;
    c.fillRect(x, -hh, ww, hh);
    c.fillStyle = k.wallL;
    c.fillRect(x, -hh, 1.6, hh);
    c.fillStyle = k.wallD;
    c.fillRect(x + ww * 0.8, -hh, ww * 0.2, hh);
  };
  if (kind === 2) {
    // 看板建築。段のある正面と縞の日よけ
    const top = h + 13;
    card(c, shape(L, 0, L, -top + 5, L + 5, -top + 5, L + 5, -top, -L - 5, -top, -L - 5, -top + 5, -L, -top + 5, -L, 0), k.wall, { hi: k.wallL, hk: 1.6, lo: k.wallD, lk: 3 });
    c.fillStyle = k.roof.base;
    c.fillRect(L + 4, -top + 7, w - 8, 7);
    c.fillStyle = k.wallL;
    for (let i = 0; i < 4; i++) c.fillRect(-13 + i * 7, -top + 9, 4, 3);
    const n = Math.max(2, Math.round(w / 15));
    for (let i = 0; i < n; i++) mado(c, L + 5 + (i * (w - 10)) / n + 1.6, -h + 5, (w - 10) / n - 3.2, 8, k, on(i));
    c.fillStyle = k.glass;
    c.fillRect(L + 3, -14, w - 6, 14);
    c.fillStyle = k.lit;
    c.fillRect(L + 6, -11, w * 0.5, 11);
    c.fillStyle = k.line;
    for (let i = 1; i < 4; i++) c.fillRect(L + 6 + (i * w) / 8, -11, 0.9, 11);
    const m = Math.round(w / 6);
    for (let i = 0; i < m; i++) {
      const a = L - 1 + (i * (w + 2)) / m;
      c.fillStyle = i % 2 ? k.cloth : mix(k.wall, CREAM, 0.3);
      c.beginPath();
      c.moveTo(a + 1, -20);
      c.lineTo(a + (w + 2) / m + 0.3, -20);
      c.lineTo(a + (w + 2) / m + 0.1, -13);
      c.arc(a + (w + 2) / m / 2, -13, (w + 2) / m / 2, 0, Math.PI);
      c.fill();
    }
    return;
  }
  if (kind === 3) {
    const top = h + 22;
    wall(L, w, top);
    c.fillStyle = k.roof.base;
    c.fillRect(L - 1.6, -top - 2, w + 3.2, 3.4);
    c.fillStyle = k.roof.hi;
    c.fillRect(L - 1.6, -top - 2, w + 3.2, 1);
    const n = Math.max(2, Math.round(w / 12));
    for (let j = 0; j < 3; j++) {
      for (let i = 0; i < n; i++) mado(c, L + 4 + (i * (w - 8)) / n + 1.2, -top + 6 + j * 13.4, (w - 8) / n - 2.8, 6.4, k, on(j * 9 + i));
      c.fillStyle = k.wallD;
      c.fillRect(L + 2, -top + 15 + j * 13.4, w - 4, 1.4);
    }
    // 屋上の水槽と物干し
    c.fillStyle = k.wallD;
    c.fillRect(L + 6, -top - 11, 11, 9);
    c.fillStyle = k.wallL;
    c.fillRect(L + 6, -top - 11, 1.4, 9);
    c.fillRect(L + 5, -top - 12, 13, 1.6);
    return;
  }
  wall(L + 3, w - 6, h);
  if (kind === 4) {
    const n = Math.round(w / 21);
    for (let i = 0; i < n; i++) {
      const a = L + 5 + (i * (w - 10)) / n;
      mado(c, a + 2, -h + 7, 7, 6.6, k, on(i));
      c.fillStyle = k.line;
      c.fillRect(a + 11.6, -14, 6.4, 14);
      c.fillStyle = i % 3 === 1 ? k.cloth : k.wallL;
      if (i % 3 !== 2) c.fillRect(a + 11, -14.6, 7.6, 4.6);
    }
  } else {
    mado(c, L + 8, -h + 8, 10, 7.6, k, on(1));
    mado(c, -L - 19, -h + 8, 10, 7.6, k, on(2));
    c.fillStyle = k.line;
    c.fillRect(-4, -13, 8.4, 13);
    c.fillStyle = on(3) ? k.lit : k.glass;
    c.fillRect(-3, -12, 6.4, 7);
  }
  if (kind === 1) gable(c, 0, -h + 2, w + 4, w * 0.36, k.roof, k.wall);
  else eaves(c, L - 2, -h + 4, w + 4, kind === 4 ? 13 : 17, kind === 4 ? 5 : 10, k.roof, 4.4, 1.6);
  // アンテナ
  if (hash(seed, 9) > 0.5) {
    const x = w * (hash(seed, 10) - 0.5) * 0.4;
    const y = -h - (kind === 1 ? w * 0.36 - Math.abs(x) * 0.7 : 13);
    c.strokeStyle = k.line;
    c.lineWidth = 0.9;
    c.beginPath();
    c.moveTo(x, y);
    c.lineTo(x, y - 17);
    for (let i = 0; i < 3; i++) {
      c.moveTo(x - 6 + i, y - 16 + i * 3);
      c.lineTo(x + 6 - i, y - 16 + i * 3);
    }
    c.stroke();
  }
}
/** 丸い木。影の玉と、光の玉 */
function ki(c: C2, x: number, y: number, s: number, tone: string, seed: number): void {
  const col = mix(tone, '#57705f', 0.4);
  const r = dice(seed);
  c.fillStyle = mix(tone, DUSK, 0.4);
  c.fillRect(x - s * 0.05, y - s * 0.4, s * 0.1, s * 0.4);
  const cs = Array.from({ length: 6 }, (_, i) => [x + Math.cos((i / 6) * TAU) * s * 0.2 * r.in(0.8, 1.2), y - s * 0.62 + Math.sin((i / 6) * TAU) * s * 0.17, s * r.in(0.19, 0.25)] as const);
  card(c, puffs(cs), col, { hi: mix(col, CREAM, 0.4), hk: s * 0.05, lo: mix(col, DUSK, 0.34), lk: s * 0.12 });
}

// ======== 中景: 丘の町と、高架の電車 ========
const MID_W = 1720;
const RAIL = 196;
const mid: SceneLayer = {
  depth: 0.17,
  w: MID_W,
  h: 330,
  bottom: 520,
  draw(c, w, h, th) {
    const air = mix(th.sky[1], th.sky[2], 0.4);
    const T = mix(th.mid, th.far, 0.42);
    const f = swell(14, [1, 2, 3]);
    const top = (x: number): number => 150 + f(wrap(x, w) / w) * 15;
    const slope = mix(th.mid, th.far, 0.34);
    card(c, ridge(w, h + 9, top), slope, { hi: mix(slope, CREAM, 0.36), hk: 1.6, drop: fade(DUSK, 0.08), dk: 5 });
    const put = (x: number, y: number, z: number, half: number, draw: () => void): void =>
      loopX(c, w, x, half, () => {
        c.translate(0, y);
        c.scale(z, z);
        draw();
      });
    // 学校。時計台つき
    const sk = paint(th, T, 0.52, 7);
    put(1236, top(1236) + 7, 0.86, 90, () => {
      const wide = (x: number, ww: number, hh: number): void => {
        card(c, shape(x, 0, x, -hh, x + ww, -hh, x + ww, 0), sk.wall, { hi: sk.wallL, hk: 1.6, lo: sk.wallD, lk: 4 });
        c.fillStyle = sk.roof.base;
        c.fillRect(x - 2, -hh - 3, ww + 4, 4);
        c.fillStyle = sk.roof.hi;
        c.fillRect(x - 2, -hh - 3, ww + 4, 1.2);
      };
      wide(-84, 168, 42);
      for (let j = 0; j < 2; j++) for (let i = 0; i < 11; i++) if (i !== 5) mado(c, -79 + i * 15, -36 + j * 18, 9.4, 9, sk, hash(i, j + 90) > 0.6);
      wide(-15, 30, 66);
      gable(c, 0, -67, 38, 14, sk.roof, sk.wall);
      c.fillStyle = sk.line;
      c.beginPath();
      c.arc(0, -53, 8, 0, TAU);
      c.fill();
      c.fillStyle = mix(CREAM, T, 0.2);
      c.beginPath();
      c.arc(0, -53, 6.6, 0, TAU);
      c.fill();
      c.fillStyle = sk.line;
      c.fillRect(-0.5, -58, 1, 5.4);
      c.fillRect(-0.5, -53.4, 4, 1);
      c.fillStyle = sk.glass;
      c.beginPath();
      c.arc(0, -10, 7, Math.PI, 0);
      c.rect(-7, -10, 14, 10);
      c.fill();
    });
    // 給水塔
    const wt = paint(th, T, 0.5, 3);
    put(812, top(812) + 6, 1, 40, () => {
      c.strokeStyle = wt.line;
      c.lineWidth = 2;
      c.beginPath();
      for (const s of [-1, 1]) {
        c.moveTo(s * 17, 0);
        c.lineTo(s * 12, -56);
        c.moveTo(s * 16, -4);
        c.lineTo(-s * 13.4, -30);
        c.moveTo(s * 14.4, -28);
        c.lineTo(-s * 12, -54);
      }
      c.stroke();
      card(c, new Path2D('M-22 -56 L-22 -84 Q-20 -98 0 -103 Q20 -98 22 -84 L22 -56 Q0 -49 -22 -56 Z'), wt.wall, { hi: wt.wallL, hk: 1.8, lo: wt.wallD, lk: 6 });
      c.fillStyle = wt.roof.base;
      c.fill(new Path2D('M-24 -83 Q-20 -99 0 -105 Q20 -99 24 -83 Q0 -78 -24 -83 Z'));
      c.fillStyle = wt.wallD;
      c.fillRect(-22, -68, 44, 1.6);
    });
    // 家と木。奥の列は小さく
    const rows: readonly (readonly [number, number, number])[] = [[13, 0.56, 0.62], [31, 0.7, 0.5]];
    rows.forEach(([dy, z, k], r) => {
      let x = r * 17;
      for (let i = 0; x < w - 26; i++) {
        const q = i + r * 60;
        const kind = [0, 1, 0, 4, 1, 3, 0, 2][Math.floor(hash(q, 1) * 8)];
        const ww = (kind === 4 ? 84 : kind === 3 ? 44 : 46) + hash(q, 2) * 12;
        const cx = x + (ww * z) / 2;
        const gap = hash(q, 4) > 0.7 ? 26 : 5;
        const y = top(cx) + dy;
        if (hash(q, 3) > 0.16) put(cx, y, z, ww * z, () => ie(c, ww, 21 + hash(q, 5) * 6, kind, paint(th, T, k, q), q));
        if (gap > 9) loopX(c, w, cx + (ww * z) / 2 + 12, 30, () => ki(c, 0, y + 2, 30 + hash(q, 6) * 14, T, q));
        x += ww * z + gap;
      }
    });
    // 銭湯の煙突
    const [sx, sy] = [444, top(444) + 34];
    const sen = paint(th, T, 0.46, 12);
    put(sx, sy, 1, 70, () => {
      card(c, shape(23, 0, 26, -128, 36, -128, 39, 0), mix(sen.wall, T, 0.2), { hi: sen.wallL, hk: 1.8, lo: sen.wallD, lk: 3 });
      c.fillStyle = sen.roof.lo;
      c.fillRect(24.6, -131, 12.8, 4);
      c.fillStyle = sen.cloth;
      c.fill(shape(25.6, -112, 36.4, -112, 36.8, -96, 25.2, -96));
      c.fill(shape(24.6, -80, 37.4, -80, 37.8, -64, 24.2, -64));
      ie(c, 88, 24, 0, sen, 12);
      // 唐破風の玄関とのれん
      c.fillStyle = sen.wall;
      c.fillRect(-20, -22, 40, 22);
      card(c, new Path2D('M-29 -19 Q-20 -21 -15 -28 Q-8 -36 0 -36 Q8 -36 15 -28 Q20 -21 29 -19 L28 -15 Q18 -17 11 -24 Q6 -29 0 -29 Q-6 -29 -11 -24 Q-18 -17 -28 -15 Z'), sen.roof.base, { hi: sen.roof.hi, hk: 1.2, lo: sen.roof.lo, lk: 1 });
      c.fillStyle = sen.lit;
      c.fillRect(-13, -15, 26, 15);
      c.fillStyle = sen.cloth;
      for (let i = 0; i < 4; i++) c.fillRect(-13 + i * 6.6, -16, 6, 8);
    });
    haze(c, w, h, 110, 232, air, 0, 0.36);
    // 高架。アーチの奥は暗い
    const br = mix(th.mid, '#a98a86', 0.28);
    c.fillStyle = mix(br, DUSK, 0.2);
    c.fillRect(0, RAIL, w, h);
    const n = Math.round(w / 43);
    for (let i = 0; i < n; i++) {
      const x = ((i + 0.5) * w) / n;
      c.fillStyle = mix(br, CREAM, 0.12);
      c.beginPath();
      c.arc(x, RAIL + 29, 18.4, Math.PI, 0);
      c.rect(x - 18.4, RAIL + 29, 36.8, 90);
      c.fill();
      c.fillStyle = mix(br, DUSK, 0.34);
      c.beginPath();
      c.arc(x + 1, RAIL + 30.6, 16.4, Math.PI, 0);
      c.rect(x - 15.4, RAIL + 30.6, 32.8, 90);
      c.fill();
    }
    c.fillStyle = br;
    c.fillRect(0, RAIL - 1, w, 7);
    c.fillStyle = mix(br, CREAM, 0.42);
    c.fillRect(0, RAIL - 1, w, 1.6);
    c.fillStyle = mix(br, DUSK, 0.3);
    c.fillRect(0, RAIL + 6, w, 1.8);
    // 架線の柱
    c.strokeStyle = mix(th.mid, DUSK, 0.34);
    for (let i = 0; i < n / 4; i++) {
      const x = i * (w / Math.floor(n / 4)) + 20;
      if (x > w) break;
      c.lineWidth = 1.5;
      c.beginPath();
      c.moveTo(x, RAIL);
      c.lineTo(x, RAIL - 34);
      c.moveTo(x - 1, RAIL - 31);
      c.lineTo(x + 13, RAIL - 31);
      c.stroke();
    }
    c.lineWidth = 0.7;
    c.beginPath();
    c.moveTo(0, RAIL - 30);
    c.lineTo(w, RAIL - 30);
    c.stroke();
    c.fillStyle = mix(th.mid, th.near, 0.4);
    c.fillRect(0, RAIL + 62, w, h);
  },
  live(c, time, th, n) {
    // 1両だけの電車。灯りをつけて、のんびり往復する
    const cv = stamp('karada-train', 110, 34, (s) => {
      const body = mix('#c9a27c', th.mid, 0.36);
      const low = mix('#8a5a72', th.mid, 0.34);
      s.translate(5, 32);
      s.fillStyle = mix(th.mid, DUSK, 0.6);
      for (const x of [12, 24, 76, 88]) {
        s.beginPath();
        s.arc(x, -3, 3, 0, TAU);
        s.fill();
      }
      s.fillRect(4, -7, 92, 3);
      card(s, path((p) => p.roundRect(0, -25, 100, 19, [5, 5, 1.5, 1.5])), body, { hi: mix(body, CREAM, 0.5), hk: 1.5, lo: mix(body, DUSK, 0.24), lk: 2 });
      s.fillStyle = low;
      s.fillRect(0, -12.6, 100, 5);
      s.fillStyle = mix(th.mid, DUSK, 0.3);
      s.fillRect(3, -22.4, 94, 8.4);
      s.fillStyle = mix(th.light, th.mid, 0.1);
      for (let i = 0; i < 9; i++) s.fillRect(5 + i * 10.2, -21.4, 8, 6.4);
      // 乗客の影
      s.fillStyle = mix(th.mid, DUSK, 0.3);
      for (const x of [21, 41, 47, 74]) {
        s.beginPath();
        s.arc(x, -17.4, 1.8, 0, TAU);
        s.rect(x - 2.2, -16.4, 4.4, 2.4);
        s.fill();
      }
      s.strokeStyle = mix(th.mid, DUSK, 0.5);
      s.lineWidth = 1;
      s.beginPath();
      s.moveTo(46, -25);
      s.lineTo(52, -29.4);
      s.lineTo(46, -31.4);
      s.moveTo(42, -31.4);
      s.lineTo(56, -31.4);
      s.stroke();
    });
    const T = MID_W / 46;
    const back = Math.floor(time / T) % 2;
    const u = (time / T) % 1;
    const x = (back ? 1 - u : u) * MID_W + (n % 2) * 0.1;
    c.drawImage(cv, x - 55, RAIL - 34 + Math.abs(Math.sin(time * 6)) * 0.4, 110, 34);
    // 銭湯の煙。生まれては、右へ流れて薄れる
    for (let i = 0; i < 7; i++) {
      const t = wrap(time * 0.09 + i / 7, 1);
      c.globalAlpha = 0.34 * (1 - t) * Math.min(1, t * 8);
      c.fillStyle = mix(th.sky[2], CREAM, 0.4);
      c.beginPath();
      c.arc(444 + 31 + t * t * 74 + Math.sin(time * 0.7 + i * 2) * 3 * t, 34 - t * 46 + 14, 4 + t * 13, 0, TAU);
      c.fill();
    }
    c.globalAlpha = 1;
  },
};

// ======== 近景: 路地と電線、火の見やぐら ========
const NEAR_W = 1980;
const BASE = 294;
const POLES: readonly (readonly [number, number, number])[] = [[92, 158, 0.02], [470, 146, -0.015], [838, 164, 0.012], [1236, 150, -0.02], [1622, 160, 0.016]];
/** 電柱の腕の先。i 番の柱、j 段め、左右 s */
const arm = (i: number, j: number, s: number): [number, number] => {
  const k = POLES[i % POLES.length];
  const x = k[0] + (i >= POLES.length ? NEAR_W : 0);
  return [x + Math.sin(k[2]) * k[1] + s * (j ? 13 : 18), BASE - k[1] + 9 + j * 15];
};
const near: SceneLayer = {
  depth: 0.42,
  depthY: 0.3,
  w: NEAR_W,
  h: 402,
  bottom: 540,
  draw(c, w, h, th) {
    const N = th.near;
    const iron = mix(N, DUSK, 0.24);
    const ironL = mix(N, CREAM, 0.3);
    const put = (x: number, half: number, draw: () => void): void =>
      loopX(c, w, x, half, () => {
        c.translate(0, BASE);
        draw();
      });
    // 奥の生け垣と塀で、足もとの隙間をふさぐ
    const hedge = mix(N, DUSK, 0.12);
    const f = swell(31, [3, 7, 13, 29]);
    card(c, ridge(w, h + 9, (x) => BASE - 13 + f(x / w) * 7), hedge, { hi: mix(hedge, CREAM, 0.16), hk: 1.6 });
    // 火の見やぐら
    put(676, 60, () => {
      const at = (y: number): number => 25 - y * 0.105; // 高さ y での足の開き
      c.strokeStyle = iron;
      c.lineCap = 'butt';
      c.lineWidth = 3.2;
      c.beginPath();
      for (const s of [-1, 1]) {
        c.moveTo(s * at(0), 0);
        c.lineTo(s * at(150), -150);
      }
      c.stroke();
      c.lineWidth = 1.5;
      c.beginPath();
      for (let y = 0; y < 148; y += 25) {
        c.moveTo(-at(y), -y);
        c.lineTo(at(y + 25), -y - 25);
        c.moveTo(at(y), -y);
        c.lineTo(-at(y + 25), -y - 25);
        c.moveTo(-at(y + 25), -y - 25);
        c.lineTo(at(y + 25), -y - 25);
      }
      c.stroke();
      c.strokeStyle = ironL;
      c.lineWidth = 1;
      c.beginPath();
      c.moveTo(-at(0) - 1, 0);
      c.lineTo(-at(150) - 1, -150);
      c.stroke();
      // 見張り台と半鐘
      card(c, shape(-19, -153, 19, -153, 16, -147, -16, -147), iron, { hi: ironL, hk: 1.4 });
      c.fillStyle = iron;
      for (let i = 0; i < 7; i++) c.fillRect(-17.6 + i * 5.6, -165, 1.4, 13);
      c.fillRect(-18.6, -166, 37.2, 1.8);
      for (const s of [-1, 1]) c.fillRect(s * 12 - 1, -187, 2, 36);
      c.fillStyle = mix('#b08a5a', N, 0.3);
      c.fill(new Path2D('M-4.6 -165 Q-4.8 -177 0 -178 Q4.8 -177 4.6 -165 Q0 -163 -4.6 -165 Z'));
      card(c, new Path2D('M-23 -184 Q-9 -189 -3 -202 L0 -209 L3 -202 Q9 -189 23 -184 Q0 -180 -23 -184 Z'), mix('#8a5468', N, 0.36), { hi: mix(N, CREAM, 0.44), hk: 1.6, lo: iron, lk: 3 });
      c.fillStyle = iron;
      c.fillRect(-0.8, -218, 1.6, 12);
    });
    // 電柱
    POLES.forEach(([x, hh, lean], i) =>
      put(x, 40, () => {
        c.rotate(lean);
        c.fillStyle = iron;
        c.fill(shape(-3.6, 4, -2.4, -hh, 2.4, -hh, 3.6, 4));
        c.fillStyle = ironL;
        c.fill(shape(-3.6, 4, -2.4, -hh, -1.2, -hh, -2, 4));
        c.fillStyle = iron;
        c.fillRect(-20, -hh + 10, 40, 2.8);
        c.fillRect(-15, -hh + 25, 30, 2.6);
        c.fillStyle = ironL;
        for (const [a, y] of [[-18, 6], [-8, 6], [18, 6], [-13, 21], [13, 21]] as const) c.fillRect(a - 1.3, -hh + y, 2.6, 4.4);
        if (i % 2 === 0) card(c, path((p) => p.roundRect(3, -hh + 36, 12, 19, 3)), mix(N, '#9a8a94', 0.34), { hi: ironL, hk: 1.4, lo: iron, lk: 2.4 });
        else {
          // 裸電球の街灯
          c.strokeStyle = iron;
          c.lineWidth = 1.6;
          c.beginPath();
          c.moveTo(0, -hh + 50);
          c.quadraticCurveTo(12, -hh + 44, 17, -hh + 52);
          c.stroke();
          c.fillStyle = iron;
          c.fill(shape(12, -hh + 56, 15, -hh + 51, 19, -hh + 51, 22, -hh + 56));
          c.fillStyle = mix(th.light, N, 0.12);
          c.beginPath();
          c.arc(17, -hh + 57.6, 2.6, 0, TAU);
          c.fill();
        }
        // 縦の看板
        const pl = mix(['#a8707e', '#6a7a9c', '#8a7a5a'][i % 3], N, 0.4);
        c.fillStyle = pl;
        c.fillRect(-4.6, -58, 9.2, 26);
        c.fillStyle = mix(pl, CREAM, 0.4);
        c.fillRect(-2.6, -55, 5.2, 12);
      }),
    );
    // 家並み。[中央, 幅, 壁の高さ, 種類]
    const list: readonly (readonly [number, number, number, number])[] = [
      [24, 62, 29, 1], [160, 66, 30, 0], [232, 60, 33, 2], [312, 96, 27, 4], [404, 58, 30, 1], [548, 64, 28, 0], [608, 46, 30, 3],
      [772, 64, 31, 2], [904, 70, 28, 0], [972, 56, 30, 1], [1066, 104, 27, 4], [1160, 62, 32, 2], [1306, 62, 30, 1], [1374, 68, 28, 0], [1446, 48, 29, 3],
      [1520, 64, 31, 2], [1700, 98, 27, 4], [1786, 62, 30, 0], [1856, 58, 31, 1], [1926, 60, 28, 0],
    ];
    list.forEach(([x, ww, hh, kind], i) =>
      put(x, ww * 0.8, () => {
        c.scale(1.12, 1.22);
        ie(c, ww * 0.94, hh, kind, paint(th, N, 0.5, i + 200), i + 200);
      }),
    );
    for (const [x, s] of [[118, 46], [476, 52], [728, 40], [1014, 48], [1244, 44], [1590, 58], [1640, 42]] as const) loopX(c, w, x, 40, () => ki(c, 0, BASE + 2, s, N, x));
    // 物干しと洗濯物
    for (const [x, ww] of [[356, 44], [1110, 40], [1744, 42]] as const)
      put(x, 40, () => {
        c.fillStyle = iron;
        c.translate(0, -8);
        c.fillRect(-ww / 2, -52, 1.4, 14);
        c.fillRect(ww / 2, -52, 1.4, 14);
        c.fillRect(-ww / 2 - 2, -51, ww + 5, 1.2);
        for (let i = 0; i < 5; i++) {
          c.fillStyle = mix(['#d8b8a8', '#8a9ab8', '#d8c8b8', '#b88898', '#c8b8c8'][i], N, 0.38);
          const a = -ww / 2 + 4 + (i * (ww - 6)) / 5;
          if (i % 2) c.fill(shape(a, -50, a + 6, -50, a + 6.6, -40, a - 0.4, -39.4));
          else c.fill(shape(a, -50, a + 7, -50, a + 7, -47, a + 5.6, -47, a + 5.8, -40, a + 1.4, -40, a + 1.4, -47, a, -47));
        }
      });
    haze(c, w, h, 90, BASE, mix(th.sky[1], N, 0.5), 0, 0.16);
    // 電線は霞ませず、くっきり1本ずつ
    for (let i = 0; i < POLES.length; i++)
      for (const [j, s] of [[0, -1], [0, 1], [1, -1], [1, 1]] as const) {
        const [x0, y0] = arm(i, j, s);
        const [x1, y1] = arm(i + 1, j, s);
        loopX(c, w, (x0 + x1) / 2, (x1 - x0) / 2, () => rope(c, (x0 - x1) / 2, y0, (x1 - x0) / 2, y1, 13 + j * 5 + hash(i, j * 2 + s) * 5, fade(iron, 0.8), 0.9));
      }
    // 道と石垣
    const road = mix(N, '#8a7484', 0.2);
    c.fillStyle = road;
    c.fillRect(0, BASE, w, h);
    c.fillStyle = mix(road, CREAM, 0.24);
    c.fillRect(0, BASE, w, 2);
    c.fillStyle = mix(N, DUSK, 0.16);
    c.fillRect(0, BASE + 15, w, h);
    for (let r = 0; r < 4; r++)
      for (let i = 0; i < 52; i++) {
        const ww = w / 52;
        const q = hash(i, r + 300);
        c.fillStyle = mix(N, q > 0.5 ? '#9a8498' : DUSK, 0.06 + q * 0.1);
        loopX(c, w, (i + 0.5 + (r % 2) * 0.5) * ww, ww, () => {
          c.beginPath();
          c.roundRect(-ww / 2 + 1, BASE + 18 + r * 20, ww - 2, 18, 4);
          c.fill();
        });
      }
    c.fillStyle = mix(N, DUSK, 0.2);
    c.fillRect(0, h - 3, w, 3);
  },
  live(c, time, th) {
    // 電線の雀。ときどき首をかしげて跳ねる
    const col = mix(th.near, DUSK, 0.66);
    for (let i = 0; i < 9; i++) {
      const k = [0, 0, 0, 2, 2, 3, 3, 3, 3][i];
      const [x0, y0] = arm(k, 0, -1);
      const [x1, y1] = arm(k + 1, 0, -1);
      const sag = 13 + hash(k, -1) * 5;
      const [x, y] = sagAt(x0, y0, x1, y1, sag, [0.3, 0.335, 0.42, 0.58, 0.63, 0.24, 0.275, 0.33, 0.7][i]);
      const q = wrap(time * 0.31 + hash(i, 6), 1);
      const hop = q < 0.09 ? Math.sin((q / 0.09) * Math.PI) * 4 : 0;
      const s = hash(i, Math.floor(time * 0.31 + hash(i, 6))) > 0.5 ? 1 : -1;
      c.fillStyle = col;
      c.beginPath();
      c.ellipse(x, y - 4.4 - hop, 3.4, 4.2, s * 0.4, 0, TAU);
      c.arc(x + s * 1.6, y - 8.4 - hop, 2.6, 0, TAU);
      c.fill();
      c.fill(shape(x - s * 1.4, y - 4 - hop, x - s * 6.4, y + 0.4 - hop, x - s * 2, y - 1 - hop));
      c.fill(shape(x + s * 3.6, y - 9.2 - hop, x + s * 6, y - 8 - hop, x + s * 3.8, y - 7.4 - hop));
    }
  },
};

export const scene: Scene = {
  layers: [sky, far, mid, near],
  live(c, cam, time) {
    // 赤とんぼ。止まっては、すっと動く
    const cv = stamp('karada-tombo', 30, 20, (s) => {
      s.translate(15, 10);
      s.fillStyle = 'rgba(255,240,220,0.55)';
      for (const [a, l] of [[-1.05, 11], [-2.0, 10], [1.05, 11], [2.0, 10]] as const) {
        s.save();
        s.rotate(a);
        s.beginPath();
        s.ellipse(l * 0.56, 0, l * 0.5, 1.7, 0, 0, TAU);
        s.fill();
        s.restore();
      }
      s.fillStyle = 'rgba(132,62,72,0.9)';
      s.beginPath();
      s.roundRect(-13, -0.9, 14, 1.8, 0.9);
      s.ellipse(1, 0, 3.4, 2, 0, 0, TAU);
      s.arc(4.8, 0, 2, 0, TAU);
      s.fill();
    });
    for (let i = 0; i < 3; i++) {
      const T = 2.6 + i * 0.7;
      const k = Math.floor(time / T + i * 0.37);
      const t = Math.min(1, ((time / T + i * 0.37) % 1) * 3.2);
      const e = t * t * (3 - 2 * t);
      const P = (n: number): [number, number] => [60 + hash(n, i + 30) * 840, 96 + hash(n, i + 40) * 170];
      // 遠くへ飛ばないよう、前の場所の近くへ寄せる
      const seg = Math.floor(k / 7);
      const [ax, ay] = P(seg * 9 + i);
      const near2 = (n: number): [number, number] => [ax + (hash(n, i + 50) - 0.5) * 260, ay + (hash(n, i + 60) - 0.5) * 90];
      const [x0, y0] = near2(k);
      const [x1, y1] = near2(k + 1);
      c.save();
      c.globalAlpha = 0.7;
      c.translate(wrap(lerp(x0, x1, e) - cam.x * 0.55, 1040) - 40, lerp(y0, y1, e) + Math.sin(time * 3 + i) * 1.6);
      c.scale(x1 < x0 ? -1 : 1, 0.86 + Math.sin(time * 40 + i) * 0.14);
      c.drawImage(cv, -15, -10, 30, 20);
      c.restore();
    }
  },
};
