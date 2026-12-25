// 機械に屋台を遊ばせて、その瞬間をスマホの形で撮る。
//   node tools/stall-shot.mjs <id> --out a.png --at 0,120,600,1500 [--me 0] [--seed 1] [--lv 1,1,1,1] [--who 0,1,2,3] [--size 393x659] [--px 1] [--cols 4] [--icon]
//   --demo を付けると、遊び方の見本で流れる場面を6枚撮る(--at --seed --lv は要らない)
// --at は本番が始まってからのフレーム(60=1秒)。終わりの場面まで見たいときは、大きな数を最後に足す
import { build } from 'esbuild';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { realFonts } from './fonts.mjs';

const { chromium } = createRequire('/')('playwright');
const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const arg = process.argv.slice(2);
const val = (n, d) => (arg.includes(n) ? arg[arg.indexOf(n) + 1] : d);
const nums = (s) => s.split(',').map(Number);
const id = arg[0];
const [w, h] = val('--size', '393x659').split('x').map(Number);
const at = nums(val('--at', '0,60,300,900'));
const opt = { id, at, me: Number(val('--me', '0')), seed: Number(val('--seed', '1')), lv: nums(val('--lv', '1,1,1,1')), who: nums(val('--who', '0,1,2,3')), w, h, px: Number(val('--px', '1')), cols: Number(val('--cols', String(Math.min(4, at.length)))), icon: arg.includes('--icon'), demo: arg.includes('--demo') };
if (opt.demo) opt.cols = 6;
const dir = mkdtempSync(join(tmpdir(), 'stall-'));
try {
  const r = await build({ entryPoints: [join(root, 'tools/stall-page.ts')], bundle: true, write: false, format: 'iife', target: 'es2022', logLevel: 'error' });
  const html = join(dir, 'p.html');
  writeFileSync(html, `<!doctype html><meta charset="utf-8"><body><script>${r.outputFiles[0].text.replaceAll('</script', '<\\/script')}</script>`);
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: opt.cols * (w + 6) + 10, height: h }, deviceScaleFactor: opt.px });
  p.on('pageerror', (e) => console.log('エラー', e.message.slice(0, 400)));
  p.on('console', (m) => ['error', 'warning'].includes(m.type()) && !m.text().includes('ERR_') && console.log(m.type(), m.text().slice(0, 300)));
  await realFonts(p);
  await p.goto(pathToFileURL(html).href);
  // 1回目は、途中で初めて出る字の書体を取りに行かせるため。届くのを待って、撮り直す
  await p.evaluate((o) => window.shot(o), opt);
  await p.waitForTimeout(500);
  await p.waitForFunction("document.fonts.status === 'loaded'", null, { timeout: 8000 }).catch(() => {});
  console.log(await p.evaluate((o) => window.shot(o), opt));
  const out = val('--out', 'stall.png');
  await p.screenshot({ path: out, fullPage: true });
  console.log(out);
  await b.close();
} finally {
  rmSync(dir, { recursive: true, force: true });
}
