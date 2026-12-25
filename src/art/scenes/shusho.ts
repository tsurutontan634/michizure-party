// 終章: ほどけた縁の世界。何枚も穴を抜いた紙の奥が明るく、そこに大きな水引の結び目がほどけかけている。
// 赤い糸は必ず斜めか曲線にし、細く沈めて、危ないもの(光線や針)と取り違えないようにする。
import { fade, hash, mix } from '../ink.ts';
import type { Theme } from '../theme.ts';
import { TAU, clamp, curve, dice, loopX, puffs, stamp, swell, wrap } from './kit.ts';
import type { Pt } from './kit.ts';
import { card, chochin, eaves, gable, haze, path, rope, sagAt, shape, yatai } from './matsuri.ts';
import type { C2, Roof } from './matsuri.ts';
import type { Scene, SceneLayer } from './types.ts';

const YAMI = '#1c0e26'; // いちばん暗い所

// ======== 水引 ========
/**
 * 水引の結び目。pts をなめらかにつないだ道に、cols の数だけ紐を並べる。
 * 道が自分と交わる所を探し、通るたびに上・下・上・下と入れ替えるので、本当に編んだように見える。
 * loose は両端でどれだけばらけるか
 */
function musubi(c: C2, pts: readonly Pt[], gap: number, cols: readonly string[], edge: string, loose: number): void {
  const n = pts.length;
  const at = (i: number): Pt => pts[clamp(i, 0, n - 1)];
  const P: Pt[] = [];
  const S = 26;
  for (let i = 0; i < n - 1; i++)
    for (let j = 0; j < S; j++) {
      const t = j / S;
      const [a, b, d, e] = [at(i - 1), at(i), at(i + 1), at(i + 2)];
      const q = (k: 0 | 1): number => 0.5 * (2 * b[k] + (d[k] - a[k]) * t + (2 * a[k] - 5 * b[k] + 4 * d[k] - e[k]) * t * t + (3 * b[k] - a[k] - 3 * d[k] + e[k]) * t * t * t);
      P.push([q(0), q(1)]);
    }
  const N = P.length;
  // 交わる所
  const hits: number[] = [];
  for (let i = 0; i < N - 1; i++)
    for (let j = i + 6; j < N - 1; j++) {
      const [a, b, d, e] = [P[i], P[i + 1], P[j], P[j + 1]];
      const side = (p: Pt, q: Pt, r: Pt): number => (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]);
      if (side(a, b, d) * side(a, b, e) < 0 && side(d, e, a) * side(d, e, b) < 0) hits.push(i, j);
    }
  hits.sort((a, b) => a - b);
  const m = cols.length;
  const draw = (i0: number, i1: number): void => {
    const line = (o: number): Path2D =>
      path((p) => {
        for (let i = i0; i <= i1; i++) {
          const a = P[Math.max(0, i - 1)];
          const b = P[Math.min(N - 1, i + 1)];
          const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
          const end = Math.max(0, 1 - Math.min(i, N - 1 - i) / (N * 0.16)); // 端に近いほど 1
          const k = o * gap * (1 + end * end * loose) + Math.sin(i * 0.07 + o * 2.2) * end * end * loose * gap * 0.7;
          p.lineTo(P[i][0] - ((b[1] - a[1]) / l) * k, P[i][1] + ((b[0] - a[0]) / l) * k);
        }
      });
    const ls = cols.map((_, k) => line(k - (m - 1) / 2));
    c.strokeStyle = edge;
    c.lineWidth = gap * 1.75;
    for (const l of ls) c.stroke(l);
    c.lineWidth = gap * 0.86;
    ls.forEach((l, k) => {
      c.strokeStyle = cols[k];
      c.stroke(l);
    });
  };
  c.save();
  c.lineCap = 'butt';
  c.lineJoin = 'round';
  draw(0, N - 1);
  // 1回おきに上を通す。重ね描きは、となりの交差までの半分を越えない
  for (let k = 0; k < hits.length; k += 2) {
    const i = hits[k];
    const l = Math.hypot(P[i + 1][0] - P[i][0], P[i + 1][1] - P[i][1]) || 1;
    const reach = (m * gap * 1.25) / l;
    draw(Math.max(0, Math.round(Math.max(i - reach, k ? (i + hits[k - 1]) / 2 : 0))), Math.min(N - 1, Math.round(Math.min(i + 1 + reach, k + 1 < hits.length ? (i + hits[k + 1]) / 2 : N))));
  }
  c.restore();
}
/** あわじ結び。3つの輪と、下へのびる両端 */
const AWAJI: readonly Pt[] = (() => {
  const half: Pt[] = [[-1.96, 2.7], [-1.42, 2.06], [-0.74, 1.42], [0, 0.78], [0.6, 0.18], [1.2, -0.42], [1.86, -0.54], [2.06, 0.06], [1.56, 0.52], [0.72, 0.18], [0, -0.38], [-0.6, -0.96], [-0.62, -1.62], [0, -1.98]];
  // 右半分をわずかにずらす。左右がぴったり同じだと、軸の上の交わりを見つけられない
  return [...half, ...half.slice(0, -1).reverse().map(([x, y]): Pt => [0.017 - x, y + 0.009])];
})();

// ======== 空: 穴の抜けた紙を重ねる ========
const SKY_W = 1300;
const CX = 486;
const CY = 206;
/** 紙に抜いた穴の輪郭 */
const hole = (i: number, rx: number, ry: number): Pt[] => {
  const f = swell(i + 5, [2, 3, 5, 8]);
  return Array.from({ length: 40 }, (_, k): Pt => {
    const a = -(k / 40) * TAU;
    const r = 1 + f(k / 40) * 0.09;
    return [CX + Math.cos(a) * rx * r, CY + Math.sin(a) * ry * r];
  });
};
const sky: SceneLayer = {
  depth: 0.02,
  w: SKY_W,
  h: 540,
  bottom: 540,
  draw(c, w, h, th) {
    const [s0, s1, s2] = th.sky;
    const rose = '#c97a72';
    c.fillStyle = mix(rose, th.light, 0.66);
    c.fillRect(0, 0, w, h);
    // 奥(明るい)から手前(暗い)へ
    const papers: readonly (readonly [number, number, string])[] = [
      [92, 66, mix(rose, th.light, 0.36)],
      [152, 108, mix(rose, s2, 0.26)],
      [224, 154, mix(s2, s1, 0.08)],
      [306, 204, mix(s1, s2, 0.52)],
      [396, 256, mix(s1, s2, 0.12)],
      [494, 312, mix(s0, s1, 0.6)],
      [586, 372, mix(s0, s1, 0.16)],
    ];
    papers.forEach(([rx, ry, col], i) => {
      const p = path((q) => {
        q.rect(-40, -40, w + 80, h + 80);
        curve(hole(i, rx, ry), true, 1, q);
      });
      card(c, p, col, { hi: mix(col, th.light, 0.3), hk: 1.6, drop: fade(YAMI, 0.2), dk: 8, pat: i > 2 ? ['seigaiha', fade('#ffffff', 0.022), 1.1] : undefined });
    });
    // 暗い紙に散らした金の粉
    for (let i = 0; i < 90; i++) {
      const x = hash(i, 1) * w;
      const y = hash(i, 2) * 470;
      const d = Math.hypot((x - CX) / 330, (y - CY) / 220);
      if (d < 1) continue;
      const r = 0.7 + hash(i, 3) ** 2 * 1.7;
      c.fillStyle = fade(th.light, 0.16 + hash(i, 4) * 0.36);
      c.fill(shape(x, y - r * 1.5, x + r, y, x, y + r * 1.5, x - r, y));
    }
    // 奥で結ばれている大きな水引。ほどけた端は、暗い紙の上へのびる
    const wine = mix(mix(th.accent, s0, 0.45), s2, 0.58);
    const gold = mix(th.light, s2, 0.5);
    c.save();
    c.translate(CX, CY + 4);
    c.scale(84, 84);
    musubi(c, AWAJI, 0.06, [gold, wine, mix(wine, th.accent, 0.14), wine, gold], mix(s1, s2, 0.56), 2.6);
    c.restore();
  },
};

// ======== 部品 ========
interface Tone {
  base: string;
  hi: string;
  lo: string;
  /** 赤・金・紫・紙。どれも層の色へ沈めてある */
  red: string;
  gold: string;
  ao: string;
  kami: string;
  dark: string;
  roof: Roof;
}
/** 層の色 T に沈めた、かけらの色ひとそろい */
function tones(th: Theme, T: string, k: number): Tone {
  const base = mix(T, YAMI, 0.08);
  return {
    base,
    hi: mix(T, th.light, 0.3),
    lo: mix(T, YAMI, 0.32),
    red: mix(mix(th.accent, '#8a3048', 0.4), T, k),
    gold: mix('#d8a657', T, k),
    ao: mix('#6a6a9c', T, k),
    kami: mix('#e8d6c8', T, k),
    dark: mix(T, YAMI, 0.5),
    roof: { base: mix(T, '#574a7c', 0.36), hi: mix(T, th.light, 0.34), lo: mix(T, YAMI, 0.42), rib: mix(T, YAMI, 0.3) },
  };
}
/** 浮いた岩の台。上は平ら、下は削れてとがる。原点は上面の中央 */
function iwa(c: C2, w: number, h: number, t: Tone, seed: number): void {
  const r = dice(seed);
  const n = 5;
  const L: Pt[] = [];
  const R: Pt[] = [];
  for (let i = 0; i <= n; i++) {
    const u = i / n;
    const k = (1 - u) ** 0.8;
    L.push([-w * 0.5 * k * (i ? r.in(0.8, 1.14) : 1), 3 + u * h * r.in(0.92, 1.06)]);
    R.push([w * 0.5 * k * (i ? r.in(0.76, 1.1) : 1), 3 + u * h * r.in(0.9, 1.04)]);
  }
  // 上面もでこぼこに割り、足場に見えないようにする
  const m = 7;
  const p = path((q) => {
    q.moveTo(-w / 2 - 3, 2);
    for (const [x, y] of L) q.lineTo(x, y);
    for (const [x, y] of R.reverse()) q.lineTo(x, y);
    q.lineTo(w / 2 + 3, 1);
    for (let i = m - 1; i > 0; i--) q.lineTo((i / m - 0.5) * w + r.in(-4, 4), (i % 2 ? -1 : 1) * r.in(1, 4));
    q.closePath();
  });
  card(c, p, t.base, { hi: t.hi, hk: 1.3 });
  // 右下の割れ面
  c.save();
  c.clip(p);
  c.fillStyle = t.lo;
  c.fill(shape(w * 0.12, 0, w * 0.02, h * 0.3, w * 0.16, h * 0.42, -w * 0.02, h * 0.74, w * 0.06, h * 1.1, w, h, w, 0));
  c.fillStyle = mix(t.base, t.lo, 0.5);
  c.fill(shape(-w * 0.34, 4, -w * 0.2, h * 0.26, -w * 0.26, h * 0.4, -w * 0.12, h * 0.6, -w * 0.12, h * 0.3, -w * 0.06, 4));
  c.restore();
}
/** 注連縄。両端の細い、ねじった綱と紙垂 */
function shime(c: C2, x0: number, y0: number, x1: number, y1: number, sag: number, r: number, t: Tone, shide: number): void {
  const n = Math.round(Math.hypot(x1 - x0, y1 - y0) / (r * 1.15));
  for (let i = 0; i <= n; i++) {
    const u = i / n;
    const [x, y] = sagAt(x0, y0, x1, y1, sag, u);
    const k = r * (0.42 + 0.58 * Math.sin(u * Math.PI) ** 0.7);
    c.fillStyle = i % 2 ? t.gold : mix(t.gold, t.dark, 0.3);
    c.beginPath();
    c.ellipse(x, y, k * 0.78, k * 1.08, 0.5, 0, TAU);
    c.fill();
  }
  for (let i = 0; i < shide; i++) {
    const [x, y] = sagAt(x0, y0, x1, y1, sag, (i + 0.5) / shide);
    const z = r * 1.5;
    c.fillStyle = t.kami;
    c.fill(shape(x - z * 0.3, y + r * 0.7, x + z * 0.35, y + r * 0.7, x + z * 0.5, y + r * 0.7 + z, x + z * 0.1, y + r * 0.7 + z * 0.9, x + z * 0.5, y + r * 0.7 + z * 2, x - z * 0.1, y + r * 0.7 + z * 1.8, x - z * 0.3, y + r * 0.7 + z * 0.9));
  }
}

// ======== 遠景: 小さな島と、張りめぐらされた糸 ========
const FAR_W = 1480;
const far: SceneLayer = {
  depth: 0.07,
  w: FAR_W,
  h: 460,
  bottom: 480,
  draw(c, w, h, th) {
    const T = mix(th.far, th.sky[1], 0.3);
    const t = tones(th, T, 0.72);
    const thread = (x0: number, y0: number, x1: number, y1: number, sag: number, a: number, lw: number): void =>
      loopX(c, w, (x0 + x1) / 2, Math.abs(x1 - x0) / 2 + 20, () => rope(c, (x0 - x1) / 2, y0, (x1 - x0) / 2, y1, sag, fade(mix(th.accent, th.sky[1], 0.5), a), lw));
    // 大きく弓なりの糸。右上がりと右下がりを交ぜて網に見せる
    for (let i = 0; i < 15; i++) {
      const up = i % 3 === 0;
      const x = hash(i, 11) * w;
      const l = 380 + hash(i, 12) * 420;
      const y = 40 + hash(i, 13) * 250;
      const d = 90 + hash(i, 14) * 150;
      thread(x, up ? y + d : y, x + l, up ? y : y + d, (up ? 40 : 60) * (0.4 + hash(i, 15)), 0.5, 0.9 + hash(i, 16) * 0.5);
    }
    // 島の影。上にのるものはごく単純に
    const isle = (x: number, y: number, ww: number, hh: number, kind: number, s: number): void =>
      loopX(c, w, x, ww, () => {
        c.save();
        c.translate(0, y);
        c.rotate((hash(s, 3) - 0.5) * 0.16);
        if (kind === 0) {
          // 小さな鳥居と木
          c.fillStyle = t.red;
          c.fillRect(-11, -17, 2.4, 18);
          c.fillRect(6, -17, 2.4, 18);
          c.fillRect(-13, -14, 24, 1.8);
          c.fill(shape(-17, -21, 15, -21, 12, -17, -14, -17));
          c.fillStyle = t.lo;
          c.fill(puffs([[ww * 0.3, -7, 6], [ww * 0.38, -4, 5]], 1));
        } else if (kind === 1) {
          // 家と煙突
          c.fillStyle = t.base;
          c.fillRect(-15, -9, 26, 10);
          eaves(c, -18, -8, 32, 9, 6, t.roof, 5, 1);
          c.fillStyle = t.gold;
          c.fillRect(-9, -5, 3, 3);
          c.fillRect(2, -5, 3, 3);
        } else {
          c.fillStyle = t.lo;
          c.fill(puffs([[-9, -6, 7], [0, -10, 9], [10, -5, 6]], 1));
          c.fillRect(-1, -6, 2.4, 7);
        }
        iwa(c, ww, hh, t, s);
        c.restore();
      });
    isle(150, 156, 64, 46, 1, 3);
    isle(742, 118, 58, 44, 0, 5);
    isle(884, 232, 74, 52, 2, 6);
    isle(1262, 244, 66, 46, 0, 8);
    // ちぎれた紙片
    for (let i = 0; i < 30; i++) {
      const x = hash(i, 31) * w;
      const y = 30 + hash(i, 32) * 300;
      const s = 2 + hash(i, 33) ** 2 * 6;
      c.save();
      c.translate(x, y);
      c.rotate(hash(i, 34) * TAU);
      c.fillStyle = [t.red, t.gold, t.ao, t.base][i % 4];
      c.globalAlpha = 0.8;
      c.fill(shape(-s, -s * 0.5, s * 0.8, -s * 0.7, s, s * 0.4, -s * 0.7, s * 0.6));
      c.restore();
    }
    // 雲の海
    const sea = (y: number, amp: number, seed: number, col: string): void => {
      const r = dice(seed);
      const cs: [number, number, number][] = [];
      for (let x = -60; x < w + 60; x += 34) cs.push([x, y + r.in(-0.4, 0.4) * amp, r.in(22, 38)]);
      // 端の丸を反対側と同じにして、継ぎ目を消す
      const k = cs.filter(([x]) => x < 60);
      const all = cs.filter(([x]) => x < w - 60).concat(k.map(([x, yy, q]): [number, number, number] => [x + w, yy, q]));
      card(c, puffs(all, h + 9), col, { hi: mix(col, th.light, 0.2), hk: 1.6, drop: fade(YAMI, 0.12), dk: 5 });
    };
    sea(350, 22, 71, mix(T, th.sky[2], 0.18));
    sea(382, 18, 72, mix(T, th.sky[1], 0.5));
    haze(c, w, h, 250, 460, th.sky[1], 0, 0.3);
  },
};

// ======== 中景: 各章のかけらをのせた島 ========
const MID_W = 2080;
interface Isle {
  x: number;
  y: number;
  w: number;
  h: number;
  /** 上にのるものの高さ */
  up: number;
  draw(c: C2, t: Tone, th: Theme): void;
}
const ISLES: readonly Isle[] = [
  {
    // 1章 羽: 羽子板と羽根
    x: 116, y: 196, w: 104, h: 62, up: 96,
    draw(c, t) {
      c.save();
      c.translate(-14, 0);
      c.rotate(-0.2);
      card(c, new Path2D('M-5 4 L-5 -22 L-17 -30 L-23 -84 Q0 -92 23 -84 L17 -30 L5 -22 L5 4 Z'), t.gold, { hi: t.hi, hk: 2, lo: mix(t.gold, t.dark, 0.4), lk: 4 });
      c.fillStyle = t.red;
      c.fill(shape(-19.6, -78, 19.6, -78, 15, -36, -15, -36));
      c.fillStyle = t.kami;
      c.beginPath();
      c.arc(0, -58, 11, 0, TAU);
      c.fill();
      c.fillStyle = t.ao;
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * TAU;
        c.beginPath();
        c.arc(Math.cos(a) * 5.4, -58 + Math.sin(a) * 5.4, 3.3, 0, TAU);
        c.fill();
      }
      c.fillStyle = t.dark;
      c.fillRect(-5.6, -16, 11.2, 3);
      c.restore();
      c.save();
      c.translate(33, -34);
      c.rotate(0.5);
      for (const a of [-0.5, 0, 0.5]) {
        c.save();
        c.rotate(a);
        c.fillStyle = a ? t.kami : t.red;
        c.beginPath();
        c.ellipse(0, -11, 4, 10, 0, 0, TAU);
        c.fill();
        c.restore();
      }
      c.fillStyle = t.dark;
      c.beginPath();
      c.arc(0, 2, 5, 0, TAU);
      c.fill();
      c.restore();
    },
  },
  {
    // 2章 縄: 注連縄の岩
    x: 412, y: 286, w: 116, h: 70, up: 84,
    draw(c, t) {
      const p = curve([[-40, 3], [-36, -40], [-16, -76], [10, -80], [32, -52], [42, 3]]);
      p.closePath();
      card(c, p, mix(t.base, t.ao, 0.24), { hi: t.hi, hk: 2, lo: t.lo, lk: 12 });
      shime(c, -40, -36, 38, -40, 9, 6.6, t, 3);
    },
  },
  {
    // 3章 目: 一つ目の提灯
    x: 742, y: 176, w: 84, h: 56, up: 108,
    draw(c, t, th) {
      c.strokeStyle = t.dark;
      c.lineWidth = 4;
      c.beginPath();
      c.moveTo(-20, 4);
      c.quadraticCurveTo(-26, -70, -14, -98);
      c.quadraticCurveTo(-4, -108, 12, -100);
      c.stroke();
      chochin(c, 12, -100, 20, { body: mix(th.light, t.base, 0.52), core: mix(th.light, t.base, 0.36), rib: mix(t.gold, t.dark, 0.34), cap: t.dark }, 1.3);
      c.fillStyle = t.kami;
      c.beginPath();
      c.ellipse(11, -66, 12, 10, 0, 0, TAU);
      c.fill();
      c.fillStyle = t.dark;
      c.beginPath();
      c.arc(9, -65, 5.8, 0, TAU);
      c.fill();
      c.fillStyle = t.kami;
      c.beginPath();
      c.arc(7, -67.4, 1.9, 0, TAU);
      c.fill();
      c.fillStyle = mix(t.gold, t.base, 0.2);
      c.beginPath();
      c.ellipse(11, -73.6, 13, 6.4, 0, Math.PI, 0);
      c.fill();
    },
  },
  {
    // 4章 重さ: 米俵
    x: 1046, y: 292, w: 132, h: 66, up: 66,
    draw(c, t) {
      const tawara = (x: number, y: number): void => {
        card(c, path((p) => p.roundRect(x - 27, y - 26, 54, 28, 12)), t.gold, { hi: t.hi, hk: 2, lo: mix(t.gold, t.dark, 0.45), lk: 6 });
        c.fillStyle = mix(t.gold, t.dark, 0.6);
        for (const q of [-13, 0, 13]) c.fillRect(x + q - 1.2, y - 25, 2.4, 26);
        c.beginPath();
        c.ellipse(x - 25, y - 12, 3.4, 9, 0, 0, TAU);
        c.fill();
      };
      tawara(-29, 1);
      tawara(29, 1);
      tawara(0, -25);
    },
  },
  {
    // 5章 磁: 歯車と磁石
    x: 1352, y: 190, w: 96, h: 58, up: 82,
    draw(c, t) {
      const gear = (x: number, y: number, r: number, n: number, col: string): void => {
        const p = path((q) => {
          for (let i = 0; i < n * 4; i++) {
            const a = (i / (n * 4)) * TAU;
            const k = i % 4 < 2 ? r : r * 0.8;
            q.lineTo(x + Math.cos(a) * k, y + Math.sin(a) * k);
          }
          q.closePath();
          q.moveTo(x + r * 0.3, y);
          q.arc(x, y, r * 0.3, 0, TAU, true);
        });
        card(c, p, col, { hi: t.hi, hk: 1.8, lo: mix(col, t.dark, 0.5), lk: 4 });
      };
      gear(-20, -30, 32, 10, mix(t.ao, t.base, 0.3));
      gear(22, -58, 17, 8, t.gold);
      c.save();
      c.translate(28, -18);
      c.rotate(0.35);
      card(c, new Path2D('M-17 -20 L-17 2 A17 17 0 0 0 17 2 L17 -20 L7 -20 L7 2 A7 7 0 0 1 -7 2 L-7 -20 Z'), t.red, { hi: t.hi, hk: 1.6, lo: mix(t.red, t.dark, 0.5), lk: 3 });
      c.fillStyle = t.kami;
      c.fillRect(-17, -20, 10, 8);
      c.fillRect(7, -20, 10, 8);
      c.restore();
    },
  },
  {
    // 6章 天地: 島の裏から逆さに生えた塔
    x: 1628, y: 132, w: 118, h: 30, up: 30,
    draw(c, t) {
      c.fillStyle = t.lo;
      c.fill(puffs([[-34, -6, 9], [-20, -12, 12], [-4, -7, 9], [30, -5, 8]], 2));
      c.save();
      c.scale(1, -1);
      c.translate(0, -18);
      let y = 0;
      for (let i = 0; i < 4; i++) {
        const w = 66 - i * 11;
        c.fillStyle = i % 2 ? t.red : mix(t.red, t.base, 0.2);
        c.fillRect(-w * 0.3, y - 22, w * 0.6, 23);
        c.fillStyle = t.dark;
        for (const q of [-0.18, 0, 0.18]) c.fillRect(w * q - 1, y - 17, 2.4, 12);
        eaves(c, -w / 2, y - 18, w, 12, 12, t.roof, 5, 3);
        y -= 27;
      }
      c.fillStyle = t.gold;
      c.fillRect(-1, y - 22, 2, 24);
      for (let i = 0; i < 4; i++) c.fillRect(-4 + i * 0.6, y - 6 - i * 4, 8 - i * 1.2, 1.8);
      c.restore();
    },
  },
  {
    // 7〜9章: 屋台・蔵・電柱の並ぶ、町のかけら
    x: 1908, y: 274, w: 168, h: 74, up: 86,
    draw(c, t, th) {
      c.save();
      c.scale(0.5, 0.5);
      yatai(c, -96, 2, 128, 112, 'ame', { a: t.red, b: t.kami, lit: mix(th.light, t.base, 0.6), litL: mix(th.light, t.base, 0.46), goods: t.dark, post: t.gold, dark: t.dark });
      c.restore();
      c.fillStyle = t.kami;
      c.fillRect(0, -44, 38, 46);
      c.fillStyle = mix(t.kami, t.dark, 0.35);
      c.fillRect(30, -44, 8, 46);
      c.fillRect(0, -12, 38, 14);
      gable(c, 19, -43, 48, 15, t.roof, t.kami);
      c.fillStyle = t.dark;
      c.beginPath();
      c.arc(18, -28, 7, 0, TAU);
      c.fill();
      c.save();
      c.translate(60, 2);
      c.rotate(0.16);
      c.fillStyle = t.dark;
      c.fillRect(-2, -84, 4, 84);
      c.fillRect(-14, -78, 28, 2.6);
      c.fillRect(-10, -69, 20, 2.4);
      c.restore();
      // 切れた電線
      rope(c, 60, -76, 84, -30, -6, t.dark, 1.1);
    },
  },
];
/** 島と島を結ぶ糸。[どの島, どの島, たるみ] */
const TIES: readonly (readonly [number, number, number])[] = [[0, 1, 34], [1, 2, 40], [0, 2, -26], [2, 3, 30], [3, 4, 44], [2, 4, -34], [4, 5, 38], [5, 6, 26], [4, 6, 62], [6, 7, 40], [5, 8, -22]];
const isles: SceneLayer = {
  depth: 0.19,
  w: MID_W,
  h: 470,
  bottom: 500,
  draw(c, w, h, th) {
    // 手前の雲の海だけ焼く。島は浮き沈みさせたいので live で貼る
    const T = mix(th.mid, th.far, 0.24);
    const r = dice(81);
    const cs: [number, number, number][] = [];
    for (let x = 0; x < w; x += 42) cs.push([x, 392 + r.in(-9, 9), r.in(28, 46)]);
    const all = [...cs.map(([x, y, q]): [number, number, number] => [x - w, y, q]).filter(([x]) => x > -60), ...cs, ...cs.map(([x, y, q]): [number, number, number] => [x + w, y, q]).filter(([x]) => x < w + 60)];
    card(c, puffs(all, h + 9), T, { hi: mix(T, th.light, 0.2), hk: 1.8, pat: ['seigaiha', fade('#ffffff', 0.025), 1] });
  },
  live(c, time, th, n) {
    const T = mix(th.far, th.sky[2], 0.3);
    const t = tones(th, T, 0.56);
    const at = (i: number): [number, number] => {
      const k = i % ISLES.length;
      const s = ISLES[k];
      return [s.x + (i >= ISLES.length ? MID_W : 0), s.y + Math.sin(time * (0.42 + hash(k, 1) * 0.24) + k * 1.9 + n) * 5];
    };
    // 糸を先に引き、島をその手前に置く
    c.lineWidth = 1.5;
    c.strokeStyle = mix(th.accent, th.mid, 0.6);
    c.beginPath();
    for (const [a, b, sag] of TIES) {
      const [x0, y0] = at(a);
      const [x1, y1] = at(b);
      c.moveTo(x0, y0 + 10);
      c.quadraticCurveTo((x0 + x1) / 2, (y0 + y1) / 2 + 10 + sag * 2, x1, y1 + 10);
    }
    c.stroke();
    ISLES.forEach((s, i) => {
      const W = s.w + 60;
      const below = i === 5 ? 170 : s.h + 24;
      const cv = stamp(`shusho-i${i}`, W, s.up + below, (k) => {
        k.translate(W / 2, s.up);
        if (i !== 5) s.draw(k, t, th);
        iwa(k, s.w, s.h, t, i + 40);
        if (i === 5) s.draw(k, t, th);
        // 台に巻いた糸と結び目
        k.strokeStyle = mix(th.accent, T, 0.45);
        k.lineWidth = 1.7;
        k.beginPath();
        k.moveTo(-s.w * 0.44, 9);
        k.quadraticCurveTo(0, 19, s.w * 0.42, 8);
        k.stroke();
      });
      const [x, y] = at(i);
      c.save();
      c.translate(x, y);
      c.rotate(Math.sin(time * 0.31 + i * 2.3 + n) * 0.022 + (hash(i, 9) - 0.5) * 0.1);
      c.drawImage(cv, -W / 2, -s.up, W, s.up + below);
      c.restore();
    });
  },
};

// ======== 近景: 折れた鳥居と、いちばん手前の糸 ========
const NEAR_W = 2060;
/** 鳥居1基。原点は足もとの中央。w は柱の間、h は笠木までの高さ */
function torii(c: C2, w: number, h: number, t: Tone, body: string): void {
  const hw = w / 2;
  const o = { hi: mix(body, t.gold, 0.36), hk: 2.2, lo: mix(body, t.dark, 0.5), lk: 6 };
  for (const s of [-1, 1]) {
    card(c, shape(s * hw - 13, 0, s * (hw - 9) - 11, -h + 6, s * (hw - 9) + 11, -h + 6, s * hw + 13, 0), body, o);
    c.fillStyle = t.dark;
    c.fill(shape(s * hw - 14.4, 0, s * hw - 13.4, -26, s * hw + 13.4, -26, s * hw + 14.4, 0));
    c.fillStyle = mix(t.dark, t.hi, 0.3);
    c.fillRect(s * hw - 13.4, -27, 26.8, 1.8);
  }
  card(c, shape(-hw - 26, -h * 0.72, hw + 26, -h * 0.72, hw + 26, -h * 0.72 + 17, -hw - 26, -h * 0.72 + 17), body, o);
  card(c, shape(-11, -h + 4, 11, -h + 4, 11, -h * 0.72, -11, -h * 0.72), mix(body, t.dark, 0.3), { hi: o.hi, hk: 1.6 });
  card(c, shape(-8, -h + 14, 8, -h + 14, 7, -h * 0.76, -7, -h * 0.76), t.gold, { lo: mix(t.gold, t.dark, 0.4), lk: 3 });
  const beam = (y: number, th: number, out: number, up: number, col: string): void =>
    card(
      c,
      path((p) => {
        p.moveTo(-hw - out, y - up);
        p.quadraticCurveTo(-hw * 0.5, y, 0, y);
        p.quadraticCurveTo(hw * 0.5, y, hw + out, y - up);
        p.lineTo(hw + out - 7, y - up + th);
        p.quadraticCurveTo(hw * 0.5, y + th, 0, y + th);
        p.quadraticCurveTo(-hw * 0.5, y + th, -hw - out + 7, y - up + th);
        p.closePath();
      }),
      col,
      o,
    );
  beam(-h - 6, 15, 44, 11, body);
  beam(-h - 18, 13, 56, 15, mix(t.dark, body, 0.24));
}
const near: SceneLayer = {
  depth: 0.42,
  depthY: 0.3,
  w: NEAR_W,
  h: 430,
  bottom: 540,
  draw(c, w, h, th) {
    const N = th.near;
    const t = tones(th, mix(N, th.mid, 0.5), 0.52);
    const body = mix(mix('#8f3a4e', N, 0.5), th.far, 0.3);
    const base = 330;
    // 折れた鳥居。左半分は立ち、右上は割れて浮いている
    loopX(c, w, 610, 260, () => {
      c.save();
      c.translate(0, base + 8);
      c.rotate(-0.07);
      const cut = shape(-400, 40, -400, -400, 26, -400, 34, -262, 20, -246, 40, -232, 26, -214, 48, -196, 66, -204, 60, -150, 88, -138, 74, -118, 108, -104, 96, -86, 260, -92, 260, 40);
      c.save();
      c.clip(cut);
      torii(c, 208, 226, t, body);
      c.restore();
      c.translate(40, -30);
      c.rotate(0.17);
      c.save();
      c.clip(shape(400, -400, 28, -400, 36, -262, 22, -246, 42, -232, 28, -214, 50, -196, 68, -204, 62, -150, 90, -138, 76, -118, 110, -104, 98, -86, 400, -90));
      torii(c, 208, 226, t, body);
      c.restore();
      c.restore();
    });
    // 割れた木っ端
    for (let i = 0; i < 9; i++) {
      const x = 640 + hash(i, 1) * 90;
      const y = base - 236 + hash(i, 2) * 150;
      const s = 3 + hash(i, 3) * 6;
      c.save();
      c.translate(x, y);
      c.rotate(hash(i, 4) * TAU);
      card(c, shape(-s, -s * 0.4, s * 0.9, -s * 0.55, s, s * 0.3, -s * 0.6, s * 0.5), body, { hi: mix(body, t.gold, 0.5), hk: 1 });
      c.restore();
    }
    // 沈みかけた鳥居と石灯籠
    loopX(c, w, 1580, 200, () => {
      c.save();
      c.translate(0, base + 62);
      c.rotate(0.13);
      torii(c, 150, 170, t, mix(body, N, 0.2));
      c.restore();
    });
    loopX(c, w, 1130, 60, () => {
      c.save();
      c.translate(0, base + 6);
      c.rotate(0.09);
      const st = mix(N, '#8a7a9c', 0.26);
      const o = { hi: mix(st, th.light, 0.34), hk: 2, lo: mix(st, YAMI, 0.45), lk: 6 };
      card(c, shape(-24, 0, -20, -12, 20, -12, 24, 0), st, o);
      card(c, shape(-9, -12, -7, -62, 7, -62, 9, -12), st, o);
      card(c, shape(-20, -62, -23, -72, 23, -72, 20, -62), st, o);
      card(c, shape(-15, -72, -15, -98, 15, -98, 15, -72), st, o);
      c.fillStyle = mix(th.light, N, 0.42);
      c.fillRect(-8, -92, 14, 15);
      c.fillStyle = mix(st, YAMI, 0.45);
      c.fillRect(-2, -92, 2, 15);
      card(c, new Path2D('M-31 -98 Q-15 -103 -8 -116 L8 -116 Q15 -103 31 -98 Q0 -93 -31 -98 Z'), st, o);
      c.fillStyle = st;
      c.beginPath();
      c.arc(0, -120, 5, 0, TAU);
      c.fill();
      c.restore();
    });
    // 太い糸の束。鈴と短冊をつるす
    const cord = mix(th.accent, N, 0.52);
    const bundle = (x0: number, y0: number, x1: number, y1: number, sag: number, hang: number): void =>
      loopX(c, w, (x0 + x1) / 2, (x1 - x0) / 2, () => {
        const a = (x0 - x1) / 2;
        const b = (x1 - x0) / 2;
        for (let i = 0; i < 3; i++) rope(c, a, y0 + i * 3, b, y1 - i * 4, sag + i * 5, i === 1 ? mix(cord, t.gold, 0.35) : cord, 1.7);
        for (let i = 0; i < hang; i++) {
          const [x, y] = sagAt(a, y0, b, y1, sag, (i + 0.7) / (hang + 0.4));
          c.fillStyle = cord;
          c.fillRect(x - 0.6, y, 1.2, 12);
          if (i % 2) {
            card(c, path((p) => p.arc(x, y + 17, 5.4, 0, TAU)), t.gold, { hi: t.hi, hk: 1.4, lo: mix(t.gold, t.dark, 0.5), lk: 2 });
            c.fillStyle = t.dark;
            c.fillRect(x - 3.4, y + 18.4, 6.8, 1.2);
          } else card(c, shape(x - 4, y + 12, x + 4, y + 11, x + 5, y + 34, x - 3, y + 35), t.kami, { lo: mix(t.kami, t.dark, 0.4), lk: 2 });
        }
      });
    bundle(500, 146, 1118, 222, 74, 4);
    bundle(1150, 236, 1512, 268, 52, 3);
    bundle(1660, 262, 2566, 120, 66, 5);
    // いちばん手前の雲の海
    const sea = (y: number, amp: number, seed: number, col: string, hi: string): void => {
      const f = swell(seed, [2, 5, 9, 17]);
      const r = dice(seed);
      const cs: [number, number, number][] = [];
      const n = Math.round(w / 52);
      for (let i = 0; i < n; i++) cs.push([(i * w) / n, y + f(i / n) * amp, r.in(34, 56)]);
      const all = [...cs.slice(-2).map(([x, yy, q]): [number, number, number] => [x - w, yy, q]), ...cs, ...cs.slice(0, 3).map(([x, yy, q]): [number, number, number] => [x + w, yy, q])];
      card(c, puffs(all, h + 9), col, { hi, hk: 2, drop: fade(YAMI, 0.2), dk: 6 });
    };
    sea(base + 30, 12, 91, mix(N, th.mid, 0.4), mix(N, th.light, 0.26));
    sea(base + 66, 10, 92, N, mix(N, th.light, 0.16));
  },
};

export const scene: Scene = {
  layers: [sky, far, isles, near],
  air(c, cam, time, th) {
    // 金の粉が、ゆっくり昇りながらまたたく
    const cv = stamp('shusho-kin', 14, 18, (s) => {
      s.fillStyle = fade(th.light, 0.9);
      s.fill(shape(7, 1, 11.4, 9, 7, 17, 2.6, 9));
    });
    for (let i = 0; i < 16; i++) {
      const T = 9 + hash(i, 1) * 8;
      const u = wrap(time / T + hash(i, 2), 1);
      const x = wrap(hash(i, 3) * 1000 + Math.sin(time * 0.5 + i) * 18 - cam.x * (0.7 + hash(i, 5) * 0.5), 1000) - 20;
      const y = 500 - u * 480;
      const k = 0.35 + hash(i, 4) * 0.5;
      c.globalAlpha = Math.sin(u * Math.PI) * (0.25 + 0.35 * Math.abs(Math.sin(time * 1.7 + i * 2.1)));
      c.drawImage(cv, x - 7 * k, y - 9 * k, 14 * k, 18 * k);
    }
    c.globalAlpha = 1;
  },
};
