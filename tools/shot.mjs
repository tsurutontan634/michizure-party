// 画面を撮る。スマホの大きさで開き、JS を順に実行しながら、1枚の一覧にまとめる(中身は試験用の作り。node tools/build.mjs --dev --out tmp/dev.html を先に)
//   node tools/shot.mjs --out a.png [--size 393x659] [--px 1] [--url '?r=1234'] --js "mz.practice()" --wait 800 --snap --js "..." --snap
// --js 文 … ページで実行(mz が Client) / --wait ミリ秒 / --snap … ここで1枚 / --tap x,y … 盤面の座標を指で押す / --run n … 盤面を n フレーム進める(mz.manual のとき)
import { mkdtempSync, rmSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { realFonts } from './fonts.mjs';

const { chromium } = createRequire('/')('playwright');
const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const arg = process.argv.slice(2);
const val = (n, d) => (arg.includes(n) ? arg[arg.indexOf(n) + 1] : d);
const [w, h] = val('--size', '393x659').split('x').map(Number);
const px = Number(val('--px', '1'));
const file = val('--html', join(root, 'tmp/dev.html'));
const b = await chromium.launch();
const ctx = await b.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: px, hasTouch: true, isMobile: true });
const p = await ctx.newPage();
p.on('pageerror', (e) => console.log('エラー', e.stack?.slice(0, 700)));
p.on('console', (m) => ['error', 'warning'].includes(m.type()) && !/ERR_|WebSocket/.test(m.text()) && console.log(m.type(), m.text().slice(0, 300)));
await realFonts(p);
await p.goto(pathToFileURL(file).href + val('--url', ''));
await p.waitForTimeout(500);
if (arg.includes('--load')) await p.addScriptTag({ path: val('--load') });
const dir = mkdtempSync(join(tmpdir(), 'shot-'));
const snaps = [];
for (let i = 0; i < arg.length; i++) {
  const v = arg[i + 1];
  if (arg[i] === '--js') {
    const r = await p.evaluate(v);
    if (r !== undefined && r !== null && typeof r !== 'object') console.log(r);
  } else if (arg[i] === '--wait') await p.waitForTimeout(Number(v));
  else if (arg[i] === '--tap') {
    const [x, y] = v.split(',').map(Number);
    const q = await p.evaluate(([x, y]) => ({ x: mz.st.b.x + x * mz.st.k, y: mz.st.b.y + y * mz.st.k }), [x, y]);
    await p.touchscreen.tap(q.x, q.y);
    await p.waitForTimeout(60);
  } else if (arg[i] === '--snap') {
    const f = join(dir, `${snaps.length}.png`);
    await p.screenshot({ path: f });
    snaps.push(f);
  }
}
const { readFileSync } = await import('node:fs');
const cols = Math.min(snaps.length, Number(val('--cols', w > h ? '2' : '5')));
const sheet = await b.newPage({ viewport: { width: cols * (w + 8), height: h }, deviceScaleFactor: px });
await sheet.setContent(`<body style="margin:0;background:#444;display:grid;gap:8px;grid-template-columns:repeat(${cols},${w}px)">${snaps.map((f) => `<img style="width:${w}px;height:${h}px" src="data:image/png;base64,${readFileSync(f).toString('base64')}">`).join('')}`);
await sheet.waitForTimeout(200);
await sheet.screenshot({ path: val('--out', 'shot.png'), fullPage: true });
await b.close();
rmSync(dir, { recursive: true, force: true });
console.log(val('--out', 'shot.png'), snaps.length + '枚');
