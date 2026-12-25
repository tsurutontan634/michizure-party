// まわし太鼓の巻物: 譜面・答え合わせの表・合奏の表
import { drawFace } from '../../art/hero.ts';
import type { Seat } from '../../art/hero.ts';
import { stamp, text } from '../../art/ui.ts';
import { clamp, lerp, smooth } from '../../core/dmath.ts';
import type { View } from '../../core/types.ts';
import { PAL, fade, seatCol } from '../kit.ts';
import { BAR, BEAT, CALL, CELL, DEMO, ECHO, EJUDGE, ELEAD, ENS, JUDGE, KA, LEAD, READY, STAMP, STAMP0, SW, SWEEP, TAIL, VERDICT, backT, callT, owner, targets } from './rule.ts';
import type { S } from './rule.ts';

type C2D = CanvasRenderingContext2D;
const TAU = Math.PI * 2;

// ───────── 置き場所 ─────────
const TOP = 62; // 巻物の上の端
export const ROW = 152; // 大きな1段の高さの位置
const X0 = 70;
const CW = 54;
/** 時刻 → 巻物の上の横位置 */
const xAt = (t: number, x0 = X0, cw = CW): number => x0 + (t / CELL + 0.5) * cw;
/** 答え合わせの表 */
const RX = 84;
const RW = 44;
const RY = 122;
const RH = 36;
/** 合奏の2段 */
const EY = [140, 220] as const;
// ───────── 印(ドン=朱の丸 カッ=藍の四角) ─────────
interface MarkOpt { word?: boolean; bad?: boolean; ghost?: boolean; a?: number; z?: number }
export function note(c: C2D, kd: number, x: number, y: number, r: number, o: MarkOpt = {}): void {
  const z = o.z ?? 1;
  c.save();
  c.globalAlpha *= o.a ?? 1;
  c.translate(x, y);
  c.scale(z, z);
  const path = (q: number): void => {
    c.beginPath();
    if (kd === KA) c.roundRect(-q * 0.92, -q * 0.92, q * 1.84, q * 1.84, q * 0.24);
    else c.arc(0, 0, q, 0, TAU);
  };
  if (o.ghost) {
    path(r - 1);
    c.setLineDash([5, 4]);
    c.lineWidth = 2.6;
    c.strokeStyle = PAL.inkL;
    c.stroke();
  } else {
    c.fillStyle = fade(PAL.ink, 0.22);
    c.save();
    c.translate(r * 0.09, r * 0.14);
    path(r);
    c.fill();
    c.restore();
    path(r);
    c.fillStyle = PAL.paperL;
    c.fill();
    path(r - Math.max(1.6, r * 0.1));
    c.fillStyle = o.bad ? PAL.stone : kd === KA ? PAL.indigo : PAL.michi;
    c.fill();
    if (o.word) text(c, kd === KA ? 'カッ' : 'ドン', 0, 0, { size: r * 0.86, font: 'head', align: 'center', base: 'middle', color: PAL.paperL, max: r * 1.7 });
  }
  if (o.bad) cross(c, r * 0.95);
  c.restore();
}
function cross(c: C2D, r: number): void {
  c.lineCap = 'round';
  for (const [w, col] of [[7, PAL.paperL], [3.6, PAL.redD]] as const) {
    c.lineWidth = w;
    c.strokeStyle = col;
    c.beginPath();
    c.moveTo(-r * 0.7, -r * 0.7);
    c.lineTo(r * 0.7, r * 0.7);
    c.moveTo(r * 0.7, -r * 0.7);
    c.lineTo(-r * 0.7, r * 0.7);
    c.stroke();
  }
}

// ───────── 巻物 ─────────
function scroll(c: C2D, h: number, rim: string | null): void {
  c.fillStyle = PAL.shadow;
  c.fillRect(24, TOP + 8, 500, h);
  c.fillStyle = PAL.indigoD;
  c.fillRect(20, TOP, 500, h);
  c.fillStyle = PAL.paper;
  c.fillRect(20, TOP + 7, 500, h - 14);
  c.fillStyle = PAL.paperL;
  c.fillRect(20, TOP + 7, 500, 4);
  if (rim) {
    c.strokeStyle = rim;
    c.lineWidth = 6;
    c.strokeRect(27, TOP + 10, 486, h - 20);
  }
  for (const x of [17, 523]) {
    c.fillStyle = PAL.goldD;
    c.fillRect(x - 5, TOP - 7, 10, h + 14);
    c.fillStyle = PAL.woodD;
    c.beginPath();
    c.roundRect(x - 9, TOP - 2, 18, h + 4, 5);
    c.fill();
    c.fillStyle = PAL.woodL;
    c.fillRect(x - 6, TOP + 2, 4, h - 4);
  }
}
/** 8マスの地。表の拍を濃くして、4つ打ちが目で数えられるように */
function cells(c: C2D, y: number, h: number, x0 = X0, cw = CW): void {
  for (let k = 0; k < 8; k++) {
    c.fillStyle = k & 1 ? fade(PAL.paperD, 0.35) : fade(PAL.strawL, 0.85);
    c.beginPath();
    c.roundRect(x0 + k * cw + 2, y - h / 2, cw - 4, h, 7);
    c.fill();
  }
}
/** いまの拍を指す、弾む玉と縦の線。玉は、拍の頭でちょうど下に着く */
function ball(c: C2D, t: number, y: number, h: number, col: string): void {
  const x = Math.max(43, xAt(t));
  const u = (((t % BEAT) + BEAT) % BEAT) / BEAT;
  const up = Math.sin(u * Math.PI) * 13;
  const land = Math.max(0, 1 - Math.min(u, 1 - u) * 9);
  if (t > -CELL) {
    c.fillStyle = fade(col, 0.4);
    c.fillRect(x - 2.5, y - h / 2, 5, h);
  }
  c.save();
  c.translate(x, y - h / 2 - 8 - up);
  c.scale(1 + land * 0.25, 1 - land * 0.25);
  c.beginPath();
  c.arc(0, 0, 9.5, 0, TAU);
  c.fillStyle = col;
  c.strokeStyle = PAL.paperL;
  c.lineWidth = 3;
  c.stroke();
  c.fill();
  c.restore();
}

function title(v: View, s: S): [string, string] {
  const o = owner(s);
  const mine = v.me === o;
  const n = v.names[o] ?? '';
  switch (s.ph) {
    case LEAD:
    case CALL: return mine ? [s.ph === LEAD ? 'あなたの番! 「さあ!」で打て' : 'あなたの番! 好きに打て', s.ph === CALL && s.t > 66 && s.pat.filter((p) => p).length < 3 ? 'もっと! 3つ以上、打とう' : s.who.length === 2 ? '自分だけが返せたら +3' : '返せる人と、落とす人に分かれたら +3'] : [`${n}が打つ。おぼえて!`, '音が鳴るのは、打つ人のスマホだけ'];
    case DEMO: return s.aut ? ['囃子方が、代わりに打つ!', `${n}は、打つ音が足りなかった`] : ['もう一度、お手本', '音が、4人のスマホを回る'.replace('4', String(s.who.length))];
    case READY:
    case ECHO: return ['いっせいに、まねして打て!', !mine ? '返せたら +2' : s.aut ? '打つ音が足りなかったので、今回は 0点' : '出した本人も、返せなければ 0点'];
    default: return ['', ''];
  }
}
function verdict(v: View, s: S): [string, string] {
  const n = v.names[owner(s)] ?? '';
  return ([
    ['囃子方のお手本!', PAL.indigoD],
    [`ねらいどおり! ${n} +3`, PAL.michiD],
    [`かんたんすぎ! ${n} 0点`, PAL.indigoD],
    [`むずかしすぎ! ${n} +1`, PAL.purpleD],
    [`${n}が自滅! 返せた人 +3`, PAL.redD],
    ['全滅……', PAL.redD],
  ] as [string, string][])[s.why];
}
/** 1段の巻物: 出題・お手本・返し */
function single(v: View, s: S): void {
  const c = v.c;
  const [a, b] = title(v, s);
  text(c, a, 270, 86, { size: 28, font: 'head', align: 'center', base: 'middle', color: PAL.ink, max: 450 });
  cells(c, ROW, 54);
  const mine = v.me >= 0 ? v.me : v.demo ? s.who[0] : -1;
  const back = s.ph === READY || s.ph === ECHO;
  if (!back) {
    const at = s.ph === DEMO ? s.t + v.a : -1;
    s.pat.forEach((p, k) => {
      if (!p) return;
      const age = at - k * CELL;
      const lit = age >= 0 && age < 12 ? 1 - age / 12 : 0;
      note(c, p - 1, xAt(k * CELL), ROW - lit * 7, 24, { word: true, z: 1 + lit * 0.3, a: s.ph === DEMO && age < 0 ? 0.55 : 1 });
    });
  } else {
    // お手本が、煙になって消える
    if (s.ph === READY && s.t < 12) s.pat.forEach((p, k) => p && note(c, p - 1, xAt(k * CELL), ROW - s.t, 24, { word: true, a: 1 - s.t / 12, z: 1 + s.t / 30 }));
    if (mine >= 0) for (const h of s.hits[mine]) note(c, h & 1, clamp(xAt(h >> 1), 52, 500), ROW, 24, { word: true, z: 1 + 0.35 * clamp(1 - (backT(s) - (h >> 1)) / 7, 0, 1) });
  }
  const col = back ? seatCol(Math.max(0, mine)).base : seatCol(owner(s)).base;
  const t = back ? backT(s) + v.a : s.ph === DEMO ? s.t + v.a : callT(s) + v.a;
  ball(c, t, ROW, 54, s.ph === DEMO ? PAL.goldD : col);
  text(c, b, 270, 191, { size: 20, weight: 800, align: 'center', base: 'middle', color: b.startsWith('もっと') ? PAL.redD : PAL.inkL, max: 450 });
}
const rowsH = (s: S): number => RY - TOP + RH * s.who.length + 26;
/** 判定: お手本と、全員の打った音を段に並べる */
function table(v: View, s: S): void {
  const c = v.c;
  const w = (s.t + v.a - SWEEP) / SW;
  const done = s.t >= VERDICT;
  const [a, col] = done ? verdict(v, s) : ['答え合わせ……', PAL.ink];
  text(c, a, 270, 88, { size: done ? 30 : 27, font: 'head', align: 'center', base: 'middle', color: col, max: 460 });
  text(c, 'お手本', 78, RY, { size: 20, weight: 800, align: 'right', base: 'middle', color: PAL.inkL, max: 47 });
  s.pat.forEach((p, k) => p && note(c, p - 1, xAt(k * CELL, RX, RW), RY, 13));
  const tg = targets(s);
  s.who.forEach((i, n) => {
    const y = RY + RH * (n + 1) + 2;
    c.fillStyle = fade(seatCol(i).base, i === v.me ? 0.4 : 0.17);
    c.beginPath();
    c.roundRect(29, y - 16, 482, 32, 8);
    c.fill();
    const ok = s.ok[i];
    drawFace(c, i as Seat, 52, y + 3, 12, !done ? 'normal' : ok ? 'happy' : 'dizzy');
    for (let k = 0; k < 8; k++) {
      c.fillStyle = fade(PAL.ink, k & 1 ? 0.12 : 0.28);
      c.beginPath();
      c.arc(xAt(k * CELL, RX, RW), y, 3, 0, TAU);
      c.fill();
    }
    if (!s.calc) return;
    tg.forEach((g, j) => {
      if (!s.hold[i][j] && (g >> 1) / CELL <= w) note(c, g & 1, xAt(g >> 1, RX, RW), y, 13, { ghost: true });
    });
    s.hits[i].forEach((h, j) => {
      const t = (h >> 1) - s.off[i];
      if (t / CELL > w) return;
      const u = s.use[i][j];
      note(c, h & 1, clamp(xAt(t, RX, RW), RX + 6, 440), y, 13, { bad: u < 0 || s.hold[i][u] === 2, z: 1 + 0.4 * clamp(1 - (w - t / CELL) / 1.5, 0, 1) });
    });
    if (!done) return;
    const k = clamp((s.t + v.a - VERDICT) / 8, 0, 1);
    const g = s.gain[i];
    text(c, g ? `+${g}` : ok ? '0' : '×', 484, y, { size: 28 * (1.5 - 0.5 * k), font: 'head', align: 'center', base: 'middle', color: g ? PAL.michiD : ok ? PAL.inkL : PAL.redD, stroke: PAL.paperL, strokeW: 3 });
  });
}
/** 合奏: 2段で、いまの小節と次の小節を先に見せる */
function duet(v: View, s: S): void {
  const c = v.c;
  const t = backT(s) + v.a;
  const n = s.order.length;
  const cur = clamp(Math.floor(t / BAR), 0, n - 1);
  text(c, s.ph === ELEAD ? 'しめの合奏! 見ながら打て' : `しめの合奏 ${cur + 1}/${n}小節`, 270, 83, { size: 25, font: 'head', align: 'center', base: 'middle', color: PAL.ink, max: 450 });
  for (let l = 0; l < 2; l++) {
    const b = cur % 2 === l ? cur : cur + 1;
    const y = EY[l];
    const live = b === cur;
    if (b >= n) {
      text(c, 'これで、おひらき!', 270, y, { size: 26, font: 'head', align: 'center', base: 'middle', color: PAL.inkL });
      continue;
    }
    const lt = t - b * BAR;
    c.save();
    c.globalAlpha *= live ? 1 : 0.62 * clamp((t - (b - 1) * BAR) / 12, b < 2 ? 1 : 0, 1);
    cells(c, y, 50);
    drawFace(c, s.order[b] as Seat, 45, y + 3, 14);
    s.pats[b].forEach((p, k) => {
      if (!p) return;
      const lit = clamp(1 - Math.abs(lt - k * CELL) / 9, 0, 1);
      note(c, p - 1, xAt(k * CELL), y, 22, { word: true, z: live ? 1 + lit * 0.2 : 1 });
    });
    c.restore();
    // 打った印は、お手本のすぐ下に小さく
    if (v.me >= 0) for (const h of s.hits[v.me]) if (Math.floor(((h >> 1) + 7) / BAR) === b || (!b && h < 0)) note(c, h & 1, xAt((h >> 1) - b * BAR), y + 34, 9);
    if (live) ball(c, lt, y, 50, seatCol(Math.max(0, v.me)).base);
  }
}
/** 合奏の結果: 小節ごとのはんこ */
function stamps(v: View, s: S): void {
  const c = v.c;
  const t = s.ph === TAIL ? 999 : s.t + v.a;
  const n = s.order.length;
  text(c, t < STAMP0 + STAMP * n ? '合奏の出来は……' : '1小節ごとに +1', 270, 88, { size: 28, font: 'head', align: 'center', base: 'middle', color: PAL.ink });
  const w = 380 / n;
  s.order.forEach((o, b) => {
    drawFace(c, o as Seat, 92 + w * (b + 0.5), RY + 1, 11);
    text(c, 'の節', 92 + w * (b + 0.5) + 16, RY, { size: 20, weight: 800, base: 'middle', color: PAL.inkL });
  });
  s.who.forEach((i, m) => {
    const y = RY + RH * (m + 1) + 2;
    c.fillStyle = fade(seatCol(i).base, i === v.me ? 0.4 : 0.17);
    c.beginPath();
    c.roundRect(29, y - 16, 482, 32, 8);
    c.fill();
    drawFace(c, i as Seat, 52, y + 3, 12);
    for (let b = 0; b < n; b++) {
      const k = clamp((t - STAMP0 - STAMP * b) / 14, 0, 1);
      if (k <= 0) continue;
      const x = 92 + w * (b + 0.5);
      if (s.bars[i][b]) stamp(c, '良', x, y, 31, { k, angle: -0.12 });
      else text(c, '―', x, y, { size: 22, font: 'head', align: 'center', base: 'middle', color: PAL.inkL, alpha: k });
    }
  });
}
export function makimono(v: View, s: S): void {
  const { ph, t } = s;
  const [one, two, tab] = [153, 210, rowsH(s)];
  const k = smooth(clamp((t + v.a - 2) / 14, 0, 1));
  const h = ph === JUDGE ? lerp(one, tab, k) : ph === LEAD && s.rd ? lerp(tab, one, k) : ph === ELEAD ? lerp(tab, two, k) : ph === ENS ? two : ph === EJUDGE ? lerp(two, tab, k) : ph === TAIL ? tab : one;
  const mine = v.me === owner(s) && (ph === LEAD || ph === CALL);
  scroll(v.c, h, mine ? seatCol(v.me).base : null);
  v.c.save();
  v.c.beginPath();
  v.c.rect(20, TOP - 30, 500, h + 24);
  v.c.clip();
  if (ph <= ECHO) single(v, s);
  else if (ph === JUDGE) table(v, s);
  else if (ph === ELEAD || ph === ENS) duet(v, s);
  else stamps(v, s);
  v.c.restore();
}

