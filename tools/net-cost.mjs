// 盤面の計算の重さを、遅いスマホのまね(CPU を何倍か遅くした Chromium)で測る。
//   node tools/net-cost.mjs [--slow 6]
// 1コマで10フレーム計算し直したとき(通信ごしに遊ぶ子で、ふつうに起きる)に、何ミリ秒かかるか。描く時間は入っていない
import { stage } from '../tests/e2e-kit.mjs';

const arg = process.argv.slice(2);
const slow = arg.includes('--slow') ? Number(arg[arg.indexOf('--slow') + 1]) : 6;
const g = await stage({ entry: 'tests/e2e-stalls-page.ts' });
const p = await g.open(0);
await p.waitForTimeout(500);
const cdp = await p.context().newCDPSession(p);
await cdp.send('Emulation.setCPUThrottlingRate', { rate: slow });
let bad = 0;
for (const id of await p.evaluate(() => mz.stalls)) {
  const r = await p.evaluate((id) => cost(id), id);
  const at = (q) => r.redo.slice().sort((x, y) => x - y)[Math.floor((r.redo.length - 1) * q)];
  // 遅くするまねは、ときどき止めて作られる。1回ずつの値は当てにならないので、平均で見る
  const avg = r.redo.reduce((x, y) => x + y, 0) / r.redo.length;
  console.log(`${id.padEnd(10)} 10フレームの計算し直し: 平均 ${avg.toFixed(2)}ms  95% ${at(0.95).toFixed(1)}ms  99% ${at(0.99).toFixed(1)}ms  最大 ${at(1).toFixed(1)}ms  盤面 ${(r.bytes / 1024).toFixed(1)}KB`);
  if (avg > 8 || at(0.95) > 16) bad++;
}
if (g.errors.length) console.log(g.errors[0]), bad++;
await g.close();
process.exit(bad ? 1 : 0);
