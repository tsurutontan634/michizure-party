// 屋台を、模擬の遅い回線でつないだ4台に遊ばせて、通信ごしの遊び心地を数える(ブラウザは使わない)。
//   node tools/net-stalls.ts                  全部の屋台を、片道40〜70ミリ秒・欠け3% で3回ずつ
//   node tools/net-stalls.ts bake --n 6       1つだけ。回数を変える
//   --wifi  家の Wi-Fi(片道6〜16ミリ秒・欠け0.5%)  --base 90  片道の遅れ(ミリ秒)  --fps 30  画面の更新が遅い端末  --whim 0  気まぐれ(急な切り返しなど。ふつうは1秒に1.5回)を混ぜない  --ghost  一瞬だけ見えた間違いの値も出す
//   ふつうは、本番と同じ物(src/app/sure.ts)を待たせる。--raw で、何も待たせない
//   both=名前,名前 other=名前,名前  さらに、確かになるまで待たせる出来事をためす。other は、自分の席(a)の物なら待たせない
// 出す物: 順位と点と照合が全員同じか / 出来事ごとの「うそ」(鳴ったのに、起きていなかった)と「抜け」
import { Fair, compare, ghosts } from '../tests/net-play.ts';
import { waits } from '../src/app/sure.ts';
import { STALLS } from '../src/stalls/index.ts';

const arg = process.argv.slice(2);
const val = (n: string, d: number): number => (arg.includes(n) ? Number(arg[arg.indexOf(n) + 1]) : d);
const id = arg.find((a) => !/[-=]/.test(a) && !/^\d+$/.test(a));
const cond = arg.includes('--wifi') ? { base: 6, jitter: 10, loss: 0.005 } : { base: val('--base', 40), jitter: 30, loss: 0.03 };
const list = (k: string): string[] => arg.find((a) => a.startsWith(k + '='))?.slice(k.length + 1).split(',') ?? [];
const [both, other] = [list('both'), list('other')];
let bad = 0;
for (const d of STALLS) {
  if (id && d.id !== id) continue;
  const n = val('--n', 3);
  const names = new Map<string, { all: number; bad: number; mine: number; lost: number }>();
  const see = new Map<string, { n: number; worst: number; eg: string }>();
  const wrong: string[] = [];
  let ahead = 0;
  const t0 = performance.now();
  for (let k = 1; k <= n; k++) {
    const g = new Fair(k * 13 + 1, [cond, cond, cond], 1000 / val('--fps', 60));
    for (const p of g.all) (p.whim = val('--whim', 1.5)), (p.hold = (n, a, me) => (!arg.includes('--raw') && waits(n, a, me)) || both.includes(n) || (a !== me && other.includes(n)));
    g.play(d.id, arg.includes('--ghost'));
    const truth = g.host.truth;
    const res = g.all.map((p) => JSON.stringify([p.board.world.scene.t, (p.board.world.scene as any).rank, (p.board.world.scene as any).score]));
    if (new Set(res).size > 1) wrong.push(`種${k}: 結果が違う ${res.join(' ')}`);
    if (JSON.parse(res[0])[0] !== 'result') wrong.push(`種${k}: 結果の画面でない`);
    for (const [i, p] of g.all.entries()) {
      if (p.desyncs.length) wrong.push(`種${k} ${i}: ズレ ${p.desyncs.slice(0, 2)}`);
      if (p.errors.length) wrong.push(`種${k} ${i}: 例外 ${p.errors[0]}`);
      for (const [f, h] of p.hashes) if ((g.host.hashes.get(f) ?? h) !== h) wrong.push(`種${k} ${i}: ${f} の照合が違う`);
      const c = compare(p, truth);
      const row = (s: string): { all: number; bad: number; mine: number; lost: number } => names.get(s) ?? (names.set(s, { all: 0, bad: 0, mine: 0, lost: 0 }), names.get(s)!);
      for (const t of truth) row(t.n).all++;
      for (const e of c.bad) row(e.n).bad++, (row(e.n).mine += e.a === p.me ? 1 : 0);
      for (const e of c.lost) row(e.n).lost++;
      if (i) ahead += p.aheads.reduce((a, b) => a + b, 0) / p.aheads.length / 3 / n;
      for (const [s, o] of ghosts(p, g.host.sure)) {
        const q = see.get(s);
        if (!q) see.set(s, o);
        else (q.n += o.n), o.worst > q.worst && ((q.worst = o.worst), (q.eg = o.eg));
      }
    }
  }
  console.log(`== ${d.id} ${wrong.length ? '✗ ' + wrong.slice(0, 4).join(' / ') : '一致'}  子の先読み 平均${ahead.toFixed(1)}  (${n}回 × 4台、${((performance.now() - t0) / 1000).toFixed(1)}秒)`);
  bad += wrong.length;
  for (const [s, r] of [...names].sort((a, b) => b[1].bad - a[1].bad)) if (r.bad || r.lost) console.log(`  ${s.padEnd(18)} 起きた ${String(r.all).padStart(5)}  うそ ${String(r.bad).padStart(4)}(${((r.bad / Math.max(1, r.all)) * 100).toFixed(1)}% うち自分の席 ${r.mine})  抜け ${r.lost}`);
  if (arg.includes('--ghost')) for (const [s, o] of [...see].sort((a, b) => b[1].n - a[1].n).slice(0, 14)) console.log(`  見違え ${s.padEnd(22)} ${o.n}回 最長${o.worst}フレーム ${o.eg}`);
}
process.exit(bad ? 1 : 0);
