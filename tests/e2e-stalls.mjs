// 屋台: 本物のブラウザ4台をつなぎ、屋台を1軒ずつ、部屋づくりから結果まで遊ばせる。
//   node tests/e2e-stalls.mjs oonawa bon        選んだ屋台(省くと全部。1軒に1分ほど。2組ずつ並べる)
//   node tests/e2e-stalls.mjs oonawa --slow     遅い回線で(片道40〜70ミリ秒、欠け3%)
//   --one  並べずに1組ずつ(機械が混んでいるとき)  --shot <頭>  途中と結果の絵を撮る
// 見る物: 4台の順位と点、確定した盤面の照合(ズレ)、エラー、先読みの外れで鳴った「うそ」の出来事
import { press, stage, until } from './e2e-kit.mjs';
import { BadLine } from './net-badline.ts';

const arg = process.argv.slice(2);
const slow = arg.includes('--slow');
const shot = arg.includes('--shot') ? arg[arg.indexOf('--shot') + 1] : '';
const line = slow ? Object.assign(new BadLine(), { delay: 40, jitter: 30, loss: 0.03 }) : undefined;
const t0 = Date.now();
const say = (...a) => console.log(((Date.now() - t0) / 1000).toFixed(1) + '秒', ...a);
const g = await stage({ entry: 'tests/e2e-stalls-page.ts', line, args: ['--disable-renderer-backgrounding', '--disable-background-timer-throttling', '--disable-backgrounding-occluded-windows'] });
let ok = true;
const no = (s) => ((ok = false), say('✗', s));

async function play(id) {
  const a = await g.open(0);
  await a.tap('text=部屋をつくる');
  const key = await a.waitForFunction(() => mz.room?.key && mz.room.digits && mz.room.key, null, { timeout: 20000 }).then((h) => h.jsonValue());
  const rest = await Promise.all([1, 2, 3].map((i) => g.open(i, key)));
  const all = [a, ...rest];
  try {
    await Promise.all(rest.map((p) => p.tap('text=部屋に入る')));
    await Promise.all(all.map((p) => until(p, (w) => w.seats.filter((s) => s.on === 1).length === 4, 30000)));
    await press(a, 'close');
    await press(a, 'list');
    await until(a, (w) => w.scene.t === 'list' && !w.wipe, 30000);
    await press(a, 'st' + (await a.evaluate((id) => mz.stalls.indexOf(id), id)));
    // 遊び方は11秒で勝手に始まる。機械が混んでいると押しそびれるので、押せた人だけでよい
    await Promise.all(all.map(async (p) => {
      await until(p, (w) => (w.scene.t === 'how' && !w.wipe && w.scene.k > 35) || w.scene.t === 'play', 30000);
      if (await p.evaluate(() => mz.room.world.scene.t === 'how')) await press(p, 'ready').catch(() => {});
      await until(p, (w) => w.scene.t === 'play' && w.scene.ph === 'play', 40000);
    }));
    say(id, '始まった');
    if (shot) {
      await a.waitForTimeout(12000);
      for (const [i, p] of all.entries()) await p.screenshot({ path: `${shot}-${id}-${i}.png` });
    }
    await Promise.all(all.map((p) => until(p, (w) => w.scene.t === 'result', 110000)));
    await a.waitForTimeout(2500);
    if (shot) await rest[0].screenshot({ path: `${shot}-${id}-end.png` });
    const r = await Promise.all(all.map((p) => p.evaluate(() => {
      const s = mz.room.world.scene;
      const at = (a, q) => a.slice().sort((x, y) => x - y)[Math.floor((a.length - 1) * q)];
      return { end: JSON.stringify([s.t, s.id, s.rank, s.score]), d: mz.room.core.totals.desyncs, bot: t.bot, fired: t.fired, truth: t.truth, end_f: mz.room.frame, ms: [at(t.ms, 0.5), at(t.ms, 0.99)].map((x) => x.toFixed(1)).join('/'), steps: at(t.steps, 0.95), ahead: (t.aheads.reduce((x, y) => x + y, 0) / t.aheads.length).toFixed(1), rtt: mz.room.rtt };
    })));
    if (new Set(r.map((x) => x.end)).size !== 1) no(`${id}: 4台の結果が違う ${r.map((x) => x.end).join(' ')}`);
    if (r.some((x) => x.d)) no(`${id}: ズレ ${r.map((x) => x.d)}`);
    if (r.some((x) => x.bot < 200)) no(`${id}: 指が動いていない ${r.map((x) => x.bot)}`);
    // 親の、確定した盤面の出来事と突き合わせる
    const lie = new Map();
    for (const x of r) for (const e of x.fired) if (e.f < x.end_f - 60 && !e.n.startsWith('yard_') && !r[0].truth.some((q) => q.n === e.n && q.a === e.a && Math.abs(q.f - e.f) <= 45)) lie.set(e.n, (lie.get(e.n) ?? 0) + 1);
    say(id, '○', r[0].end, `先読み ${r.map((x) => x.ahead).join(' ')} 往復 ${r.map((x) => x.rtt).join(' ')} 計算ms(半分/99%) ${r.map((x) => x.ms).join(' ')} うそ: ${[...lie].map(([n, k]) => n + '×' + k).join(' ') || 'なし'}`);
  } catch (e) {
    no(`${id}: 止まった ${e.message.split('\n')[0]} ${JSON.stringify(await Promise.all(all.map((p) => p.evaluate(() => [mz.room?.state, mz.room?.reason, mz.room?.ready && mz.room.world.scene.t, mz.room?.frame]).catch(() => 0))))}`);
  }
  for (const p of all) await p.context().close();
}
const probe = arg.filter((x, i) => !x.startsWith('--') && arg[i - 1] !== '--shot');
let ids = probe;
if (!ids.length) {
  const p = await g.open(0);
  ids = await p.evaluate(() => mz.stalls);
  await p.context().close();
}
await Promise.all((arg.includes('--one') ? [0] : [0, 1]).map(async () => {
  while (ids.length) await play(ids.shift());
}));
if (g.errors.length) no('エラー ' + [...new Set(g.errors)].slice(0, 6).join('\n'));
await g.close();
await line?.close();
console.log(ok ? '全部よし' : '駄目');
process.exit(ok ? 0 : 1);
