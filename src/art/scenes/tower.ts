// 無限塔: 雲海を抜けて伸びる木組みの塔の中。登るほど、夕暮れ → 宵 → 星の夜 → 明け方 → 日の出と空が進む。
// 木組みは足場と取り違えないよう、奥は空の色へ沈め、手前は縦の柱と曲線だけにする。
import { fade, hash, mix } from '../ink.ts';
import { TAU, clamp, halo, lerp, loopX, ridge, stamp, swell, wrap } from './kit.ts';
import { card, chochin, haze, kumo, path, ramp, shape, tori, umi } from './matsuri.ts';
import type { C2 } from './matsuri.ts';
import type { BgCam, Scene, SceneLayer } from './types.ts';

const YORU = '#0e1340'; // 夜の紙の色

// ======== 空の移り変わり ========
/** 登り具合ごとの空。上から下へ6色 */
const HOURS: readonly (readonly [number, readonly string[]])[] = [
  [0, ['#4a4c7e', '#77678f', '#a87d97', '#d59b93', '#ecb793', '#f3cfa4']],
  [0.2, ['#2a2d5e', '#42427a', '#6b5a8b', '#977192', '#c08c91', '#d6a695']],
  [0.4, ['#171c46', '#202755', '#2d3468', '#3c427a', '#504f88', '#665d92']],
  [0.68, ['#151b46', '#1d2656', '#28346a', '#36457c', '#48588b', '#5e6c98']],
  [0.85, ['#33407a', '#5f669b', '#9489ae', '#c9a2ac', '#e6bba3', '#f2d6b0']],
  [1, ['#6f8fbc', '#9ab1cd', '#c5cbd6', '#e6d4c6', '#f3dcb8', '#f9e8c8']],
];
/** 天辺まで少なくともこれだけ登らないと、夜明けにならない(低い塔で空が目まぐるしく変わらないように) */
const RISE = 3600;
// 登り具合。枠組みは毎フレーム、どの層より先に sky を呼ぶので、そこで覚えて全部の層で使う
let up = 0;
let eye = 0;
let shaded = false;
const climb = (cam: BgCam): number => clamp((cam.H - cam.y - cam.h) / Math.max(RISE, cam.H - cam.h), 0, 1);
const sky = (cam: BgCam): readonly string[] => {
  up = climb(cam);
  eye = cam.x;
  shaded = false;
  const u = Math.round(up * 400) / 400;
  let i = 0;
  while (i < HOURS.length - 2 && u > HOURS[i + 1][0]) i++;
  const [a, from] = HOURS[i];
  const [b, to] = HOURS[i + 1];
  return from.map((s, k) => mix(s, to[k], clamp((u - a) / (b - a), 0, 1)));
};
/** 夜の深さ 0〜1 */
const night = (): number => ramp(0.12, 0.38, up) * (1 - ramp(0.7, 0.9, up));

const disc = (c: C2, x: number, y: number, r: number, col: string): void => {
  c.fillStyle = col;
  c.beginPath();
  c.arc(x, y, r, 0, TAU);
  c.fill();
};
/** 日と月と星。動かない層なので、座標はそのまま画面の座標 */
const ten: SceneLayer = {
  depth: 0,
  depthY: 0,
  w: 1280,
  h: 2,
  bottom: 2,
  draw() {},
  live(c, time, _th, n) {
    if (n) return;
    const N = night();
    if (N > 0.01) {
      const field = stamp('tower-stars', 1000, 540, (s) => {
        // 天の川。ちぎった薄紙を斜めに重ねる
        for (let k = 0; k < 4; k++) {
          const f = swell(k + 3, [2, 5, 9]);
          const g = swell(k + 33, [2, 4, 11]);
          const W = 118 - k * 26;
          s.fillStyle = fade('#a9a6e0', 0.055);
          s.beginPath();
          for (let i = 0; i <= 60; i++) s.lineTo(-30 + (i / 60) * 1060, 470 - (i / 60) * 480 - W * (0.5 + f(i / 60) * 0.26));
          for (let i = 60; i >= 0; i--) s.lineTo(-30 + (i / 60) * 1060, 470 - (i / 60) * 480 + W * (0.5 + g(i / 60) * 0.26));
          s.fill();
        }
        for (let i = 0; i < 330; i++) {
          const milky = i % 2 === 0;
          const x = hash(i, 1) * 1000;
          const y = milky ? 456 - x * 0.453 + (hash(i, 2) + hash(i, 6) - 1) * 100 : hash(i, 2) * 500;
          const r = 0.4 + hash(i, 3) ** 3 * (milky ? 1 : 1.7);
          s.fillStyle = fade(i % 5 ? '#e9e6f6' : '#f6dfb4', 0.3 + hash(i, 4) * 0.55);
          s.fill(shape(x, y - r * 1.7, x + r * 0.8, y, x, y + r * 1.7, x - r * 0.8, y));
        }
      });
      c.globalAlpha = N;
      c.drawImage(field, -20, up * -60, 1000, 540);
      c.fillStyle = '#f6eed8';
      for (let i = 0; i < 14; i++) {
        const a = Math.sin(time * (0.8 + hash(i, 41)) + i * 2.4);
        if (a < 0) continue;
        c.globalAlpha = N * a * 0.8;
        const x = hash(i, 42) * 940 + 10;
        const y = hash(i, 43) * 380;
        const r = 2.2 + hash(i, 44) * 2.2;
        c.fill(shape(x, y - r, x + r * 0.2, y - r * 0.2, x + r, y, x + r * 0.2, y + r * 0.2, x, y + r, x - r * 0.2, y + r * 0.2, x - r, y, x - r * 0.2, y - r * 0.2));
      }
      // 流れ星
      const k = Math.floor(time / 11);
      const t = (time % 11) / 0.9;
      if (t < 1) {
        const x = 260 + hash(k, 3) * 620 - t * 210;
        const y = 40 + hash(k, 4) * 120 + t * 92;
        c.globalAlpha = N * Math.sin(t * Math.PI) * 0.8;
        c.fill(shape(x, y, x + 74, y - 33, x + 3, y + 2.6));
      }
      c.globalAlpha = 1;
    }
    // 沈む夕日
    const set = ramp(0, 0.2, up);
    if (set < 1) {
      const y = 330 + set * 260;
      disc(c, 318, y, 126, fade('#ffe2b0', 0.14 * (1 - set)));
      disc(c, 318, y, 98, fade('#ffe2b0', 0.18 * (1 - set)));
      disc(c, 318, y, 72, mix('#f8d7a4', '#e2a58c', set));
      disc(c, 314, y - 5, 66, mix('#fbe3b8', '#e9b295', set));
    }
    // 月。昇って、夜明け前に上へ抜ける
    const rise = ramp(0.2, 0.44, up);
    const gone = ramp(0.68, 0.88, up);
    if (rise > 0 && gone < 1) {
      const y = lerp(620, 138, rise) - gone * 330;
      const m = stamp('tower-moon', 260, 260, (s) => {
        s.translate(130, 130);
        halo(s, 0, 0, 124, '#cfd0ee', 0.06, 3);
        card(s, path((p) => p.arc(0, 0, 58, 0, TAU)), '#fbf4e0', { hi: '#ffffff', hk: 4, lo: '#e2d9d2', lk: 9 });
        s.fillStyle = fade('#b3acb8', 0.4);
        for (const [x, yy, r] of [[-18, -14, 13], [14, 10, 17], [-22, 22, 8], [22, -24, 7], [-2, 34, 6]] as const) {
          s.beginPath();
          s.ellipse(x, yy, r, r * 0.8, 0.4, 0, TAU);
          s.fill();
        }
      });
      c.drawImage(m, 646 - 130, y - 130, 260, 260);
    }
    // 日の出。雲海の向こうから昇る
    const dawn = ramp(0.84, 1, up);
    if (dawn > 0) {
      const y = lerp(600, 292, dawn);
      for (const [r, a] of [[232, 0.12], [184, 0.16], [140, 0.22]] as const) disc(c, 560, y, r, fade('#fff2cf', a * dawn));
      disc(c, 560, y, 100, '#f9d9a0');
      disc(c, 556, y - 7, 93, '#fdeac0');
    }
  },
};

// ======== 重ねた紙と雲 ========
/** 空の上に薄い紙を重ねて、切り絵の段をつける。色は空にまかせ、明るさだけを足し引きする */
const kasane: SceneLayer = {
  depth: 0.02,
  depthY: 0.05,
  repeatY: true,
  w: 1280,
  h: 640,
  bottom: 540,
  draw(c, w, h) {
    const n = 5;
    for (let i = 0; i < n; i++) {
      const y = ((i + 0.3) * h) / n;
      const f = swell(i + 11, [1, 2, 3]);
      const g = swell(i + 51, [1, 2, 5]);
      const p = path((q) => {
        for (let x = -20; x <= w + 20; x += 8) q.lineTo(x, y + f(x / w) * 16);
        for (let x = w + 20; x >= -20; x -= 8) q.lineTo(x, y + 62 + g(x / w) * 13);
        q.closePath();
      });
      c.fillStyle = fade('#1a1440', 0.045);
      c.save();
      c.translate(3, 5);
      c.fill(p);
      c.restore();
      c.fillStyle = fade('#ffffff', 0.05);
      c.fill(p);
    }
  },
};
/** 源氏雲を1つ。白の薄紙なので、どの時刻の空にもなじむ */
function tanabiku(c: C2, w: number, x: number, y: number, hh: number, rows: readonly (readonly [number, number])[], a: number): void {
  loopX(c, w, x, 340, () => {
    const p = path((q) => kumo(q, y, hh, hh * 0.42, rows, 30));
    c.save();
    c.translate(3, 5);
    c.fillStyle = fade('#1a1440', a * 0.4);
    c.fill(p);
    c.restore();
    c.fillStyle = fade('#f4e4e6', a);
    c.fill(p);
    c.clip(p);
    c.translate(1.2, 1.8);
    c.fillStyle = fade('#f4e4e6', a * 0.55);
    c.fill(p);
  });
}
const kumoOku: SceneLayer = {
  depth: 0.05,
  depthY: 0.14,
  repeatY: true,
  w: 1420,
  h: 760,
  bottom: 540,
  drift: 2,
  draw(c, w) {
    tanabiku(c, w, 250, 90, 15, [[-120, 90], [-210, 170], [-90, 240]], 0.13);
    tanabiku(c, w, 980, 230, 18, [[-60, 200], [-240, 260], [-170, 120], [-40, 70]], 0.15);
    tanabiku(c, w, 520, 420, 13, [[-160, 60], [-80, 190]], 0.12);
    tanabiku(c, w, 1250, 560, 16, [[-90, 130], [-220, 180], [-140, 60]], 0.14);
    tanabiku(c, w, 130, 640, 12, [[-60, 170], [-150, 90]], 0.11);
  },
};

// ======== 雲海 ========
/** 塔の足もと。雲の海から山の頭がのぞく。登ると下へ沈んで見えなくなる */
const unkai: SceneLayer = {
  depth: 0.07,
  depthY: 0.2,
  w: 1520,
  h: 260,
  bottom: 545,
  draw(c, w, h, th) {
    const [, s1, s2] = th.sky;
    const yama = mix(th.far, s1, 0.4);
    const f = swell(9, [1, 2, 5]);
    card(c, ridge(w, h, (x) => 78 + f(x / w) * 34), yama, { hi: mix(yama, s2, 0.5), hk: 1.6 });
    const peak = (x: number, y: number, ww: number): void =>
      loopX(c, w, x, ww, () => {
        const p = shape(-ww, h, -ww * 0.34, y + 40, -ww * 0.1, y, ww * 0.06, y + 7, ww * 0.4, y + 52, ww, h);
        card(c, p, mix(yama, th.mid, 0.3), { hi: mix(yama, s2, 0.5), hk: 1.6 });
        c.save();
        c.clip(p);
        c.fillStyle = mix(yama, th.mid, 0.62);
        c.fill(shape(ww * 0.06, y + 7, -ww * 0.02, y + 44, ww * 0.12, y + 70, 0, h, ww, h, ww, y));
        c.restore();
      });
    peak(640, 26, 150);
    peak(1190, 46, 120);
    umi(c, w, 118, 12, 26, 42, 5, h, mix(s2, th.far, 0.42), mix(s2, '#ffffff', 0.3));
    umi(c, w, 156, 10, 34, 54, 6, h, mix(s2, th.far, 0.72), mix(s2, th.far, 0.24));
    umi(c, w, 204, 8, 42, 64, 7, h, mix(th.far, th.mid, 0.3), mix(s2, th.far, 0.5));
    c.fillStyle = mix(th.far, th.mid, 0.3);
    c.fillRect(0, h - 6, w, 6);
  },
  live(c, time, th, n) {
    for (let i = 0; i < 4; i++) {
      const u = wrap(time / 64 + n * 0.31 + i * 0.018, 1);
      tori(c, u * 1500, 54 - Math.sin(u * 4) * 34 + (i % 2) * 9 + i * 4, 5.4, time * 5 + i * 1.3, fade(mix(th.near, YORU, 0.3), 0.6));
    }
  },
};
/** 夜明けの雲海。天辺が近づくと下から上がってくる */
const asa: SceneLayer = {
  depth: 0,
  depthY: 0,
  w: 1280,
  h: 2,
  bottom: 2,
  draw() {},
  live(c, _time, _th, n) {
    if (n) return;
    const t = ramp(0.8, 1, up);
    if (t <= 0) return;
    for (let k = 0; k < 3; k++) {
      const cv = stamp(`tower-asa${k}`, 1100, 260, (s) =>
        umi(s, 1100, 58, 12, 24 + k * 10, 40 + k * 12, 21 + k, 260, [mix('#f3d3b8', '#c9b3c4', 0.2), mix('#e8c4b8', '#b7a7c4', 0.46), '#c2adc2'][k], ['#fff1d6', '#fbe3cc', '#ecd2cc'][k]),
      );
      const x = -wrap(eye * (0.03 + k * 0.03), 1100);
      const y = lerp(640, 346 + k * 44, t);
      c.drawImage(cv, x, y - 40, 1100, 260);
      c.drawImage(cv, x + 1100, y - 40, 1100, 260);
    }
  },
};

// ======== 木組みの部品 ========
interface Ki {
  base: string;
  hi: string;
  lo: string;
  dark: string;
}
const kiOf = (base: string, light: string, k: number): Ki => ({ base, hi: mix(base, light, k), lo: mix(base, YORU, 0.24), dark: mix(base, YORU, 0.46) });
/** 肘木。両端の下が丸く上がった、舟の形の腕 */
const hijiki = (x: number, y: number, w: number, h: number): Path2D =>
  path((p) => {
    const a = w / 2;
    p.moveTo(x - a, y - h);
    p.lineTo(x + a, y - h);
    p.lineTo(x + a, y - h * 0.56);
    p.quadraticCurveTo(x + a - h * 0.3, y, x + a - h * 1.3, y);
    p.lineTo(x - a + h * 1.3, y);
    p.quadraticCurveTo(x - a + h * 0.3, y, x - a, y - h * 0.56);
    p.closePath();
  });
/** 斗栱。梁の下で、腕と升を2段に積む。(x, y) は梁の下端 */
function tokyo(c: C2, x: number, y: number, s: number, k: Ki): void {
  const o = { hi: k.hi, hk: 1.2 * s, lo: k.lo, lk: 2 * s };
  const masu = (mx: number, my: number, w: number): void => card(c, shape(mx - w / 2, my - 7 * s, mx + w / 2, my - 7 * s, mx + w / 2, my - 4 * s, mx + w * 0.34, my, mx - w * 0.34, my, mx - w / 2, my - 4 * s), k.base, o);
  for (const i of [-1, 0, 1]) masu(x + i * 38 * s, y + 7 * s, 15 * s);
  card(c, hijiki(x, y + 19 * s, 94 * s, 12 * s), k.base, o);
  for (const i of [-1, 0, 1]) masu(x + i * 21 * s, y + 26 * s, 13 * s);
  card(c, hijiki(x, y + 37 * s, 58 * s, 11 * s), k.base, o);
  masu(x, y + 46 * s, 25 * s);
}
/** 花頭窓。釣鐘の形の窓。(x, y) は下端の中央 */
const kato = (x: number, y: number, w: number, h: number): Path2D =>
  path((p) => {
    const a = w / 2;
    p.moveTo(x - a * 1.12, y);
    p.quadraticCurveTo(x - a * 0.9, y - h * 0.3, x - a * 0.92, y - h * 0.52);
    p.bezierCurveTo(x - a * 0.92, y - h * 0.78, x - a * 0.3, y - h * 0.76, x, y - h);
    p.bezierCurveTo(x + a * 0.3, y - h * 0.76, x + a * 0.92, y - h * 0.78, x + a * 0.92, y - h * 0.52);
    p.quadraticCurveTo(x + a * 0.9, y - h * 0.3, x + a * 1.12, y);
    p.closePath();
  });

// ======== 奥の木組み ========
const OKU_W = 1320;
const BAY = 220;
const FLOOR = 236;
/** 柱の間に何があるか。0=空が見える 1=花頭窓の壁 2=階段 3=連子窓 4=幕 */
const BAYS: readonly (readonly number[])[] = [[0, 1, 0, 2, 0, 3], [2, 0, 3, 0, 4, 0], [0, 4, 0, 0, 1, 2]];
const oku: SceneLayer = {
  depth: 0.17,
  depthY: 0.24,
  repeatY: true,
  w: OKU_W,
  h: FLOOR * 3,
  bottom: 540,
  draw(c, w, h, th) {
    const F = mix(mix(th.far, th.mid, 0.8), YORU, 0.13);
    const k = kiOf(F, th.sky[2], 0.27);
    const lit = mix(th.light, F, 0.4);
    const pane = mix('#d9c4c0', F, 0.55);
    // 柱と空間。上端と下端がつながるよう、1階ぶんずつ同じ高さで積む
    BAYS.forEach((row, f) => {
      const y0 = f * FLOOR;
      const beam = y0 + 26; // 梁の下端
      const floor = y0 + FLOOR; // 次の梁の上端(床)
      row.forEach((kind, i) => {
        const x = i * BAY;
        const a = x + 9;
        const b = x + BAY - 9;
        const m = x + BAY / 2;
        if (kind === 1) {
          c.fillStyle = mix(F, pane, 0.34);
          c.fillRect(a, beam, b - a, floor - beam);
          c.fillStyle = k.lo;
          c.fillRect(a, beam, b - a, 12);
          c.fillRect(a, floor - 58, b - a, 5);
          const win = kato(m, floor - 60, 82, 104);
          c.strokeStyle = k.dark;
          c.lineWidth = 8;
          c.stroke(win);
          c.fillStyle = lit;
          c.fill(win);
          c.save();
          c.clip(win);
          c.fillStyle = k.dark;
          for (let q = -4; q <= 4; q++) c.fillRect(m + q * 11 - 1, beam, 2, FLOOR);
          for (let q = 0; q < 4; q++) c.fillRect(a, floor - 84 - q * 24, b - a, 1.8);
          c.restore();
        } else if (kind === 3) {
          c.fillStyle = mix(F, pane, 0.24);
          c.fillRect(a, floor - 74, b - a, 74);
          c.fillStyle = k.lo;
          c.fillRect(a, floor - 78, b - a, 7);
          for (let q = 0; q < 15; q++) {
            c.fillStyle = k.base;
            c.fillRect(a + 6 + q * 13, beam, 5, floor - beam - 76);
            c.fillStyle = k.hi;
            c.fillRect(a + 6 + q * 13, beam, 1.2, floor - beam - 76);
          }
        } else if (kind === 2) {
          // 階段。ななめの桁と段
          c.fillStyle = k.lo;
          c.fill(shape(a, floor, a + 26, floor, b, beam, b - 26, beam));
          c.fillStyle = k.base;
          c.fill(shape(a + 4, floor, a + 14, floor, b - 14, beam, b - 24, beam));
          for (let q = 0; q < 11; q++) {
            const t = (q + 0.5) / 11;
            c.fillStyle = q % 2 ? k.hi : k.base;
            c.fillRect(lerp(a + 2, b - 34, t), lerp(floor, beam, t), 32, 3.2);
          }
          c.strokeStyle = k.base;
          c.lineWidth = 3;
          c.beginPath();
          c.moveTo(a + 4, floor - 36);
          c.lineTo(b - 34, beam - 8);
          c.stroke();
        } else if (kind === 4) {
          // 紫の幕。まん中を絞る
          const cloth = mix('#6d5a94', F, 0.42);
          card(c, path((p) => {
            p.moveTo(a, beam);
            p.lineTo(b, beam);
            p.quadraticCurveTo(b - 4, beam + 62, m + 8, beam + 38);
            p.lineTo(m - 8, beam + 38);
            p.quadraticCurveTo(a + 4, beam + 62, a, beam);
            p.closePath();
          }), cloth, { hi: mix(cloth, th.sky[2], 0.3), hk: 1.6, lo: mix(cloth, YORU, 0.24), lk: 5 });
          c.strokeStyle = mix(pane, F, 0.2);
          c.lineWidth = 2.4;
          for (const q of [-52, 52]) {
            c.beginPath();
            c.arc(m + q, beam + 21, 10, 0, TAU);
            c.stroke();
          }
          c.fillStyle = mix(th.accent, F, 0.5);
          c.fillRect(m - 2, beam + 36, 4, 44);
          c.fill(shape(m - 5, beam + 76, m + 5, beam + 76, m + 7, beam + 96, m - 7, beam + 96));
        }
        if (kind === 0 || kind === 4) {
          // 高欄
          for (let q = 0; q < 4; q++) {
            c.fillStyle = k.base;
            c.fillRect(a + 18 + q * 52, floor - 42, 4, 42);
          }
          c.fillStyle = k.base;
          c.fillRect(a, floor - 46, b - a, 5);
          c.fillStyle = k.hi;
          c.fillRect(a, floor - 46, b - a, 1.4);
          c.fillStyle = k.lo;
          c.fillRect(a, floor - 28, b - a, 3);
          c.fillRect(a, floor - 12, b - a, 3);
        }
      });
    });
    for (let i = 0; i < 6; i++) {
      const x = i * BAY;
      loopX(c, w, x, 12, () => {
        c.fillStyle = k.base;
        c.fillRect(-9, 0, 18, h);
        c.fillStyle = k.hi;
        c.fillRect(-9, 0, 2.6, h);
        c.fillStyle = k.lo;
        c.fillRect(3.4, 0, 5.6, h);
      });
    }
    for (let f = 0; f < 3; f++) {
      const y = f * FLOOR;
      for (let i = 0; i < 6; i++) loopX(c, w, i * BAY, 60, () => tokyo(c, 0, y + 26, 0.9, k));
      c.fillStyle = k.base;
      c.fillRect(0, y, w, 26);
      c.fillStyle = k.hi;
      c.fillRect(0, y, w, 2);
      c.fillStyle = k.lo;
      c.fillRect(0, y + 19, w, 7);
      c.fillRect(0, y + 8, w, 1.6);
      // 梁の下に覗く垂木の小口
      c.fillStyle = k.hi;
      for (let i = 0; i < 60; i++) c.fillRect(i * 22 + 7, y + 11, 7, 6);
    }
    haze(c, w, h, 0, h, mix(th.sky[1], th.sky[2], 0.4), 0.14, 0.14);
  },
};
/** 奥の木組みの手前を流れる、ちぎれ雲 */
const kumoMae: SceneLayer = {
  depth: 0.25,
  depthY: 0.33,
  repeatY: true,
  w: 1660,
  h: 940,
  bottom: 540,
  drift: 6,
  draw(c, w) {
    tanabiku(c, w, 360, 210, 21, [[-80, 150], [-230, 260], [-160, 200], [-30, 110]], 0.24);
    tanabiku(c, w, 1240, 460, 24, [[-150, 120], [-270, 230], [-70, 280]], 0.26);
    tanabiku(c, w, 700, 730, 19, [[-60, 200], [-210, 140], [-130, 60]], 0.22);
  },
};

// ======== 手前の太い柱 ========
const MAE_W = 1560;
const MAE_H = 700;
const PILLARS: readonly (readonly [number, number, number])[] = [[170, 48, 214], [700, 40, 520], [1210, 46, 330]]; // [x, 太さ, 腕の高さ]
const ARM = 104;
const mae: SceneLayer = {
  depth: 0.4,
  depthY: 0.46,
  repeatY: true,
  w: MAE_W,
  h: MAE_H,
  bottom: 540,
  draw(c, w, h, th) {
    const k = kiOf(mix(th.near, '#7a5a62', 0.3), th.sky[2], 0.22);
    // 奥を斜めに渡る筋交い
    for (const [x0, y0, x1, y1] of [[170, 560, 700, 60], [1210, 640, 1730, 120]] as const)
      loopX(c, w, (x0 + x1) / 2, (x1 - x0) / 2 + 10, () => {
        const a = (x1 - x0) / 2;
        card(c, shape(-a, y0, a, y1, a, y1 + 15, -a, y0 + 15), mix(k.base, th.mid, 0.3), { hi: k.hi, hk: 1.4, lo: k.lo, lk: 3 });
      });
    for (const [x, ww, y] of PILLARS)
      loopX(c, w, x, 150, () => {
        const a = ww / 2;
        c.fillStyle = k.base;
        c.fillRect(-a, 0, ww, h);
        c.fillStyle = k.hi;
        c.fillRect(-a, 0, 3.4, h);
        c.fillStyle = fade(k.hi, 0.3);
        c.fillRect(-a + 3.4, 0, ww * 0.2, h);
        c.fillStyle = k.lo;
        c.fillRect(a - ww * 0.3, 0, ww * 0.3, h);
        // 木目。長い筋をまばらに
        c.fillStyle = fade(k.dark, 0.3);
        for (let i = 0; i < 7; i++) {
          const gy = 20 + hash(i, x) * (h - 190);
          const gx = -a + 9 + hash(i, x + 1) * (ww - 20);
          c.fill(shape(gx, gy, gx + 1.3, gy + 60, gx, gy + 130, gx - 1, gy + 60));
        }
        // 金具
        for (const gy of [y - 96, y + 150]) {
          const q = wrap(gy, h - 30);
          card(c, shape(-a - 2, q, a + 2, q, a + 2, q + 17, -a - 2, q + 17), mix(k.dark, '#a08a6a', 0.34), { hi: mix(k.hi, '#d8b880', 0.4), hk: 1.5, lo: k.dark, lk: 3 });
          c.fillStyle = k.dark;
          for (const s of [-0.6, 0, 0.6]) c.fillRect(s * a - 1.6, q + 6.6, 3.2, 3.2);
        }
        // 腕。先は彫りの渦
        const o = { hi: k.hi, hk: 2, lo: k.lo, lk: 5 };
        for (const s of [-1, 1]) {
          card(
            c,
            path((p) => {
              p.moveTo(s * a, y - 4);
              p.bezierCurveTo(s * (a + 40), y - 8, s * (ARM - 26), y - 16, s * (ARM + 12), y - 26);
              p.quadraticCurveTo(s * (ARM + 24), y - 12, s * (ARM + 8), y - 5);
              p.quadraticCurveTo(s * (ARM - 6), y - 3, s * (ARM - 14), y + 6);
              p.bezierCurveTo(s * (a + 40), y + 14, s * (a + 16), y + 26, s * a, y + 54);
              p.closePath();
            }),
            k.base,
            o,
          );
          c.strokeStyle = k.dark;
          c.lineWidth = 2;
          c.beginPath();
          c.arc(s * (ARM + 6), y - 14, 5, s > 0 ? 0.4 : Math.PI - 0.4, s > 0 ? 5 : Math.PI - 5, s < 0);
          c.stroke();
        }
        card(c, shape(-a - 5, y - 12, a + 5, y - 12, a + 5, y + 12, a, y + 18, -a, y + 18, -a - 5, y + 12), k.base, o);
        // お札
        const fy = wrap(y + 236, h - 60);
        c.save();
        c.translate(-2, fy);
        c.rotate(0.04);
        const fuda = mix('#cbb8a8', k.base, 0.46);
        card(c, shape(-8, 0, 8, 0, 8, 40, -8, 40), fuda, { lo: mix(fuda, k.dark, 0.4), lk: 2, drop: fade(YORU, 0.16), dk: 3 });
        c.fillStyle = mix(k.dark, fuda, 0.3);
        for (const [gy, hw] of [[8, 4.6], [14, 3], [20, 5], [26, 3.6]] as const) c.fillRect(-hw, gy, hw * 2, 2);
        c.fillStyle = mix(th.accent, fuda, 0.45);
        c.fillRect(-3, 33, 6, 4);
        c.restore();
      });
  },
  live(c, time, th) {
    // 時刻の色を、ここまでに描いた木組みへまとめてかぶせる(1フレームに1回だけ)。夜は紺に沈め、夜明けは朝の霞で和らげる
    const N = night();
    if (!shaded) {
      shaded = true;
      const asa = ramp(0.82, 1, up) * 0.2;
      if (N > 0.01 || asa > 0.01) {
        c.fillStyle = N > 0.01 ? fade(YORU, N * 0.2) : fade('#f4dccb', asa);
        c.fillRect(-6000, -6000, 12000, 12000);
      }
    }
    // 腕の先の提灯と風鐸。夜だけ灯りが広がる
    const k = mix(th.near, YORU, 0.3);
    const lamp = stamp('tower-lamp', 44, 70, (s) => {
      s.fillStyle = k;
      s.fillRect(21.2, 0, 1.6, 14);
      chochin(s, 22, 12, 13, { body: mix(th.accent, th.near, 0.36), core: mix(th.light, th.near, 0.22), rib: mix(th.accent, th.near, 0.6), cap: k }, 1.24);
    });
    const bell = stamp('tower-bell', 26, 54, (s) => {
      const b = mix('#8a8a76', th.near, 0.4);
      s.fillStyle = k;
      s.fillRect(12.3, 0, 1.4, 12);
      card(s, new Path2D('M8 12 L18 12 Q19 24 22 30 L4 30 Q7 24 8 12 Z'), b, { hi: mix(b, th.sky[2], 0.4), hk: 1.4, lo: mix(b, YORU, 0.35), lk: 3 });
      s.fillRect(12.3, 30, 1.4, 10);
      card(s, shape(8, 39, 18, 39, 13, 51), b, { hi: mix(b, th.sky[2], 0.4), hk: 1.2 });
    });
    PILLARS.forEach(([x, , y], i) => {
      for (const s of [-1, 1]) {
        const X = x + s * (ARM - 2);
        const sway = Math.sin(time * 1.1 + i * 2 + s) * 0.05;
        c.save();
        c.translate(X, y + 1);
        c.rotate(sway);
        if ((i + (s > 0 ? 1 : 0)) % 2) {
          if (N > 0.05) halo(c, 0, 32, 66, th.light, 0.055 * N, 3);
          c.drawImage(lamp, -22, -2, 44, 70);
        } else c.drawImage(bell, -13, -2, 26, 54);
        c.restore();
      }
    });
  },
};
export const scene: Scene = {
  layers: [ten, kasane, kumoOku, unkai, asa, oku, kumoMae, mae],
  sky,
};
