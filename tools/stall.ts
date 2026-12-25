// 屋台を機械4人に遊ばせて確かめる。
//   node tools/stall.ts                 一覧
//   node tools/stall.ts oonawa          腕前の組み合わせごとに遊び、長さ・点・腕前ごとの平均順位・席の有利不利を出す(--n 40)
//   node tools/stall.ts oonawa --fuzz   でたらめな操作で、落ちない・値が壊れない・必ず終わる・計算し直してもズレないかを確かめる
//   node tools/stall.ts --all           全部の屋台で、両方とも行う(1つでも駄目なら終了コード1)
import { makePad, pickBits, touchBits } from '../src/core/pad.ts';
import { clone, hashState } from '../src/core/state.ts';
import { BH, BW } from '../src/core/types.ts';
import type { Pad } from '../src/core/types.ts';
import { NO_PAD } from '../src/core/pad.ts';
import { STALLS, fmtScore, stallOf } from '../src/stalls/index.ts';
import type { Outcome, Stall } from '../src/stalls/index.ts';

const arg = process.argv.slice(2);
const has = (n: string): boolean => arg.includes(n);
const val = (n: string, d: number): number => (has(n) ? Number(arg[arg.indexOf(n) + 1]) : d);
const id = arg.find((a) => !a.startsWith('--') && !/^\d+$/.test(a)) ?? '';
/** これより長く終わらなければ失敗とみなす */
const MAX = 60 * 150;
const NOFX = (): void => {};
const lcg = (seed: number): (() => number) => {
  let r = (seed * 7919 + 17) >>> 0;
  return () => ((r = (Math.imul(r, 1103515245) + 12345) >>> 0) / 4294967296);
};
function badValue(v: unknown, path = ''): string {
  if (v === undefined) return `${path} が undefined`;
  if (typeof v === 'number') return Number.isFinite(v) ? '' : `${path} が ${v}`;
  if (v === null || typeof v !== 'object') return typeof v === 'function' ? `${path} が関数` : '';
  for (const k in v as any) {
    const r = badValue((v as any)[k], `${path}.${k}`);
    if (r) return r;
  }
  return '';
}
function badOutcome(o: Outcome, who: number[]): string {
  if (o.rank.length !== 4 || o.score.length !== 4) return '順位と点は、いつも4席ぶん返す';
  for (let i = 0; i < 4; i++) {
    if (!who.includes(i)) {
      if (o.rank[i] !== -1) return `出ていない席${i} の順位が ${o.rank[i]}(-1 にする)`;
      continue;
    }
    const want = who.filter((j) => o.rank[j] < o.rank[i]).length;
    if (o.rank[i] !== want) return `順位がおかしい: ${o.rank}(同着は同じ番号、次は人数ぶん飛ばす)`;
  }
  return '';
}
type Drive = (s: any, i: number, m: any, r: () => number) => number;
function play(d: Stall, who: number[], drive: Drive[], seed: number): { o: Outcome | null; f: number } {
  const s = d.init({ who: [...who], seed });
  const mem: any[] = [{}, {}, {}, {}];
  const r = lcg(seed * 3 + 1);
  let p = [0, 0, 0, 0];
  for (let f = 0; f < MAX; f++) {
    const o = d.result(s);
    if (o) return { o, f };
    const w = [0, 1, 2, 3].map((i) => (who.includes(i) ? drive[i](s, i, mem[i], r) | 0 : 0));
    d.step(s, w.map((x, i) => (who.includes(i) ? makePad(x, p[i]) : NO_PAD)) as Pad[], NOFX);
    p = w;
  }
  return { o: null, f: MAX };
}
const bots = (d: Stall, lv: number[]): Drive[] => lv.map((l, k) => (s, i, m, r) => (void k, d.bot(s, i, m, r, l)));
const ALL = [0, 1, 2, 3];

function stats(d: Stall): number {
  const n = val('--n', 40);
  let bad = 0;
  console.log(`== ${d.id} ${d.name}(${d.ctl})`);
  // 1) 腕前のちがう4人。席を回しながら遊ばせ、腕前ごとの平均順位を見る
  const sum = [0, 0, 0];
  const cnt = [0, 0, 0];
  const sec: number[] = [];
  const pts: number[][] = [[], [], []];
  const mixed = [2, 1, 1, 0];
  for (let k = 0; k < n; k++) {
    const lv = ALL.map((i) => mixed[(i + k) % 4]);
    const { o, f } = play(d, ALL, bots(d, lv), k + 1);
    if (!o) {
      console.log(`  ✗ 種${k + 1}: 終わらない`);
      return 1;
    }
    const e = badOutcome(o, ALL);
    if (e) return console.log(`  ✗ ${e}`), 1;
    sec.push(f / 60);
    ALL.forEach((i) => ((sum[lv[i]] += o.rank[i] + 1), cnt[lv[i]]++, pts[lv[i]].push(o.score[i])));
  }
  const avg = sum.map((s, i) => s / cnt[i]);
  sec.sort((a, b) => a - b);
  console.log(`  長さ ${sec[0].toFixed(0)}〜${sec[n >> 1].toFixed(0)}〜${sec[n - 1].toFixed(0)}秒`);
  ['下手', 'ふつう', '上手'].forEach((t, l) => {
    const q = pts[l].sort((a, b) => a - b);
    console.log(`  ${t}: 平均順位 ${avg[l].toFixed(2)}  点 ${fmtScore(d, q[0])}〜${fmtScore(d, q[q.length >> 1])}〜${fmtScore(d, q[q.length - 1])}`);
  });
  if (!(avg[2] <= avg[0] - 0.35)) (bad++, console.log('  ✗ 上手と下手の差が小さすぎる(平均順位で 0.35 以上ほしい)'));
  // 2) 同じ腕前の4人。席の有利不利と、同着の多さを見る
  const win = [0, 0, 0, 0];
  const rk = [0, 0, 0, 0];
  let same = 0;
  for (let k = 0; k < n; k++) {
    const { o } = play(d, ALL, bots(d, [1, 1, 1, 1]), 1000 + k);
    if (!o) return console.log('  ✗ 終わらない'), 1;
    ALL.forEach((i) => ((rk[i] += o.rank[i] + 1), o.rank[i] === 0 && win[i]++));
    if (new Set(o.rank).size === 1) same++;
  }
  const ra = rk.map((x) => x / n);
  console.log(`  同じ腕前: 席ごとの平均順位 ${ra.map((x) => x.toFixed(2)).join(' / ')}  1位 ${win.join(' / ')}  全員同着 ${same}/${n}`);
  if (Math.max(...ra) - Math.min(...ra) > 0.9) (bad++, console.log('  ✗ 席によって有利不利がある'));
  if (same > n * 0.25) (bad++, console.log('  ✗ 全員同着が多すぎる'));
  // 3) 2人・3人でも成り立つか
  for (const who of [[0, 1], [1, 3], [0, 2, 3]]) {
    const len: number[] = [];
    for (let k = 0; k < 8; k++) {
      const { o, f } = play(d, who, bots(d, [1, 1, 1, 1]), 50 + k);
      const e = o ? badOutcome(o, who) : '終わらない';
      if (e) return console.log(`  ✗ ${who.length}人(席${who}): ${e}`), bad + 1;
      len.push(f / 60);
    }
    console.log(`  ${who.length}人(席${who}): 長さ ${Math.min(...len).toFixed(0)}〜${Math.max(...len).toFixed(0)}秒`);
  }
  // 4) 何もしない人が勝たないか
  let idle = 0;
  for (let k = 0; k < n; k++) {
    const i = k % 4;
    const dr = bots(d, [1, 1, 1, 1]);
    dr[i] = () => 0;
    const { o } = play(d, ALL, dr, 300 + k);
    if (!o) return console.log('  ✗ 1人が何もしないと終わらない'), bad + 1;
    idle += o.rank[i] + 1;
  }
  console.log(`  何もしない人の平均順位 ${(idle / n).toFixed(2)}`);
  if (idle / n < 2.7) (bad++, console.log('  ✗ 何もしない人が強すぎる(2.7 以上ほしい)'));
  return bad;
}
function fuzz(d: Stall): number {
  for (let seed = 1; seed <= val('--n', 24); seed++) {
    const r = lcg(seed);
    const who = seed % 4 === 1 ? [0, 1] : seed % 4 === 2 ? [0, 2, 3] : ALL;
    let s = d.init({ who: [...who], seed });
    const mem: any[] = [{}, {}, {}, {}];
    let p = [0, 0, 0, 0];
    let w = [0, 0, 0, 0];
    let o: Outcome | null = null;
    let snap: { s: any; m: any; p: number[]; h: number; log: number[][] } | null = null;
    for (let f = 0; f < MAX && !o; f++) {
      for (const i of who) {
        const q = r();
        if (seed % 3 === 0) w[i] = d.bot(s, i, mem[i], r, i % 3) | 0; // 機械どうし
        else if (q < 0.14) w[i] = Math.floor(r() * 64) | (r() < 0.6 ? touchBits(r() * BW, r() * BH) : touchBits(r() * BW, r() * BH, false));
        else if (q < 0.17) w[i] = pickBits(Math.floor(r() * 30));
        else if (q < 0.3) w[i] = (w[i] & 127) | touchBits(r() * BW, r() * BH, (w[i] & 64) !== 0);
      }
      const e = badValue(s, 's') || badValue(mem, 'm');
      if (e) return console.log(`  ✗ でたらめ 種${seed} ${f}フレーム: ${e}`), 1;
      if (f % 97 === 0) {
        // 1つ前の控えから同じ入力で計算し直して、同じ盤面になるか
        if (snap) {
          let q = snap.p;
          const t = snap.s;
          for (const x of snap.log) (d.step(t, x.map((y, i) => (who.includes(i) ? makePad(y, q[i]) : NO_PAD)) as Pad[], NOFX), (q = x));
          if (hashState(t) !== hashState(s)) return console.log(`  ✗ でたらめ 種${seed} ${f}フレーム: 計算し直すとズレる`), 1;
        }
        snap = { s: clone(s), m: 0, p: [...p], h: 0, log: [] };
      }
      snap!.log.push([...w]);
      const before = hashState(s);
      o = d.result(s);
      if (hashState(s) !== before) return console.log('  ✗ result が盤面を書き換えている'), 1;
      if (o) {
        const b = badOutcome(o, who);
        if (b) return console.log(`  ✗ でたらめ 種${seed}: ${b}`), 1;
        for (const a of d.awards?.(s, o) ?? []) if (!who.includes(a.who) || !a.name || !a.why) return console.log(`  ✗ 一言がおかしい ${JSON.stringify(a)}`), 1;
        break;
      }
      d.step(s, w.map((x, i) => (who.includes(i) ? makePad(x, p[i]) : NO_PAD)) as Pad[], NOFX);
      p = [...w];
    }
    if (!o) return console.log(`  ✗ でたらめ 種${seed}: 終わらない`), 1;
  }
  // 1フレームの重さ(スマホは、この機械より数倍おそい。先読みの計算し直しで、1コマに10回ほど進めることもある)
  const s = d.init({ who: ALL, seed: 5 });
  const mem: any[] = [{}, {}, {}, {}];
  const r = lcg(9);
  let p = [0, 0, 0, 0];
  let n = 0;
  const t0 = performance.now();
  for (; n < 3000 && !d.result(s); n++) {
    const w = ALL.map((i) => d.bot(s, i, mem[i], r, 1) | 0);
    d.step(s, w.map((x, i) => makePad(x, p[i])), NOFX);
    clone(s);
    p = w;
  }
  const ms = (performance.now() - t0) / n;
  console.log(`  でたらめ: よし  1フレーム ${ms.toFixed(3)}ms(機械4人+写し込み) 盤面 ${(JSON.stringify(s).length / 1024).toFixed(1)}KB`);
  if (ms > 0.35) return console.log('  ✗ 重い(0.35ms まで)'), 1;
  return 0;
}
if (!id && !has('--all')) for (const d of STALLS) console.log(`${d.id.padEnd(10)} ${d.name}(${d.ctl}) ${d.how}`);
else {
  let bad = 0;
  for (const d of has('--all') ? STALLS : [stallOf(id)]) {
    if (!d) {
      console.log(`${id} という屋台は無い`);
      process.exit(1);
    }
    if (has('--all') || !has('--fuzz')) bad += stats(d);
    if (has('--all') || has('--fuzz')) bad += fuzz(d);
  }
  if (bad) process.exit(1);
}
