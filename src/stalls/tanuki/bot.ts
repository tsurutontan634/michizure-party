// 狸はだれだ: 機械の相手。自分のお題を、くせのある手で本当に描き(指の位置を送る)、絵の形だけを見くらべて、仲間はずれを疑う
import { clamp, len } from '../../core/dmath.ts';
import { touchBits } from '../../core/pad.ts';
import { byLv } from '../brain.ts';
import { DRAW, VOTE, blank, slotX, slotY, wordOf } from './board.ts';
import type { S } from './board.ts';
import { dotsOf, handAt, newHand } from './words.ts';

const N = 9;
/** 絵の見た目を、数の並びにする。広がりを合わせた 9x9 のます目の濃さ・縦横の比・線の数・墨の量 */
function look(ink: readonly (readonly number[])[]): number[] {
  const out = new Array(N * N).fill(0);
  let l = 1e9;
  let r = -1e9;
  let t = 1e9;
  let b = -1e9;
  for (const q of ink)
    for (let i = 0; i < q.length; i += 2) {
      l = Math.min(l, q[i]);
      r = Math.max(r, q[i]);
      t = Math.min(t, q[i + 1]);
      b = Math.max(b, q[i + 1]);
    }
  const size = Math.max(30, r - l, b - t);
  let sum = 0;
  const put = (x: number, y: number): void => {
    const u = clamp(((x - (l + r) / 2) / size + 0.5) * N - 0.5, 0, N - 1.001);
    const v = clamp(((y - (t + b) / 2) / size + 0.5) * N - 0.5, 0, N - 1.001);
    const a = Math.floor(u);
    const c = Math.floor(v);
    const fu = u - a;
    const fv = v - c;
    out[c * N + a] += (1 - fu) * (1 - fv);
    out[c * N + a + 1] += fu * (1 - fv);
    out[(c + 1) * N + a] += (1 - fu) * fv;
    out[(c + 1) * N + a + 1] += fu * fv;
    sum++;
  };
  for (const q of ink)
    for (let i = 0; i < q.length; i += 2) {
      const x0 = i ? q[i - 2] : q[i];
      const y0 = i ? q[i - 1] : q[i + 1];
      const n = 1 + Math.floor(len(q[i] - x0, q[i + 1] - y0) / 12);
      for (let k = 1; k <= n; k++) put(x0 + ((q[i] - x0) * k) / n, y0 + ((q[i + 1] - y0) * k) / n);
    }
  for (let i = 0; i < N * N; i++) out[i] /= sum || 1;
  out.push(ink.length ? (r - l + 20) / (b - t + 20) : 0, ink.length, sum);
  return out;
}
function differ(a: number[], b: number[]): number {
  let d = 0;
  for (let i = 0; i < N * N; i++) d += Math.abs(a[i] - b[i]);
  const [ra, na, sa] = a.slice(N * N);
  const [rb, nb, sb] = b.slice(N * N);
  return d + Math.min(0.5, Math.abs(ra - rb) * 0.6) + Math.min(0.4, Math.abs(na - nb) * 0.04) + (0.3 * Math.abs(sa - sb)) / Math.max(1, sa, sb);
}
/** ほかの絵といちばん似ていない絵を選ぶ */
function suspect(s: S, i: number, r: () => number, lv: number): number {
  const f = [0, 1, 2, 3].map((j) => look(s.$ink[j]));
  let best = -1e9;
  let pick = -1;
  for (let j = 0; j < 4; j++) {
    if (j === i) continue;
    let d = r() * byLv(lv, [2.6, 1.35, 0.5]) * (s.fast ? 0 : 1);
    for (let k = 0; k < 4; k++) if (k !== j) d += differ(f[j], f[k]) * (k === i ? 0.45 : 0.33);
    // 白紙は、まっ先に疑う
    if (blank(s, j)) d += 1.2;
    if (d > best) (best = d), (pick = j);
  }
  return pick;
}

/** 席 i の機械。q=何本目の線 d=線の中の位置 w=次の線までの休み */
export function bot(s: S, i: number, m: any, r: () => number, lv: number): number {
  if (m.ph !== s.ph) {
    m.ph = s.ph;
    if (s.ph === DRAW) {
      m.h = newHand(r, wordOf(s, i), lv);
      m.q = 0;
      m.d = -1;
      m.w = s.fast ? 6 + Math.floor(r() * 8) : byLv(lv, [50, 40, 24]) + Math.floor(r() * 50);
      // 人の指の速さ。下手な人ほど、ゆっくりで、最後まで描けないことがある
      m.v = (s.fast ? 3.4 : byLv(lv, [0.5, 0.62, 0.78])) * (0.88 + r() * 0.3);
    } else if (s.ph === VOTE) {
      m.at = s.fast ? 26 + Math.floor(r() * 24) : 130 + Math.floor(r() * 330);
      m.p = -1;
      // ときどき、あとから気が変わる
      m.re = s.fast || r() > 0.3 ? 9999 : m.at + 90 + Math.floor(r() * 60);
    }
  }
  if (s.ph === DRAW && m.h) {
    const w = wordOf(s, i);
    if (m.w > 0) {
      m.w--;
      return 0;
    }
    while (m.q < w.ink.length && m.h[8] & (1 << m.q)) m.q++;
    if (m.q >= w.ink.length) return 0;
    const n = dotsOf(w, m.q);
    // 途中から引きついだときに、墨の無い筆をふり回さない
    if (m.d < 0) m.d = 0;
    else {
      const near = Math.min(m.d, n - 1 - m.d);
      m.d += m.v * (near < 3 ? 0.6 : 1) * (0.8 + r() * 0.4);
    }
    const [x, y] = handAt(w, m.h, m.q, Math.min(n - 1, Math.floor(m.d)));
    if (m.d >= n - 1) {
      m.q++;
      m.d = -1;
      m.w = s.fast ? 2 : 9 + Math.floor(r() * 16);
    }
    return touchBits(x, y);
  }
  if (s.ph === VOTE) {
    if ((s.t === m.at || (m.p < 0 && s.t > m.at)) || s.t === m.re) {
      m.p = suspect(s, i, r, lv);
      m.at = Math.max(m.at, s.t);
    }
    const from = s.t >= m.re ? m.re : m.at;
    if (m.p < 0 || s.t < from || s.t > from + 6) return 0;
    return touchBits(slotX(m.p) + 20, slotY(m.p) + 24);
  }
  return 0;
}
