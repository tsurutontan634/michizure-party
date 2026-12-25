// 通信の通し試験。本物の Chromium 4枚を、手元の待ち合わせサーバーと WebRTC で実際につなぐ。
//   node tests/e2e-party.mjs          … 全部(2分ほど)
//   node tests/e2e-party.mjs 細い道   … 名前にその文字を含むものだけ
// 要るもの: playwright と Chromium(どこかに入っていればよい)、esbuild、peer、aedes。
import http from 'node:http';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';
import { startServers } from './net-servers.ts';
import { BadLine } from './net-badline.ts';

const { chromium } = createRequire(import.meta.url)('playwright');
const sleep = (ms) => new Promise((ok) => setTimeout(ok, ms));

const bundle = await build({ entryPoints: [fileURLToPath(new URL('./e2e-party-page.ts', import.meta.url))], bundle: true, write: false, format: 'iife', target: 'es2022' });
const html = `<!doctype html><meta charset="utf-8"><title>通信の試験</title><body><script>${bundle.outputFiles[0].text.replaceAll('</script', '<\\/script')}</script>`;
const web = http.createServer((_, res) => res.setHeader('content-type', 'text/html; charset=utf-8').end(html));
await new Promise((ok) => web.listen(0, '127.0.0.1', ok));
const site = `http://127.0.0.1:${web.address().port}/`;
const servers = await startServers();
// 画面に出ていないタブでも、更新が間引かれないように
const browser = await chromium.launch({ args: ['--disable-renderer-backgrounding', '--disable-background-timer-throttling', '--disable-backgrounding-occluded-windows', '--disable-features=WebRtcHideLocalIpsWithMdns']  });

let opened = [];
/** 1人分のページ。記憶が別々になるよう、コンテキストを分ける(ctx を渡すと、同じブラウザの別のタブ) */
async function person(name, code, o = {}) {
  const ctx = o.ctx ?? (await browser.newContext());
  const page = await ctx.newPage();
  opened.push(ctx);
  page.on('pageerror', (e) => console.log(`  [${name}] ページの例外: ${e.message}`));
  if (o.line) await page.exposeFunction('viaLine', (ip, port) => o.line.front(ip, port));
  const q = new URLSearchParams({ name, signal: servers.peer, ...(o.mqtt && { mqtt: o.mqtt }), ...(o.build && { build: o.build }), ...(o.thin && { thin: '1' }) });
  await page.goto(`${site}?${q}${code ? '#r=' + code : ''}`);
  return page;
}
const look = (page) =>
  page.evaluate(() => {
    const p = t.party;
    return {
      state: p.reason ? `${p.state}/${p.reason}` : p.state, seat: p.seat, key: p.key, digits: p.digits, route: p.route, rtt: p.rtt, frame: p.frame, delay: p.core?.delay ?? 0,
      peers: p.peers, who: p.ready ? p.world.men.map((m) => m.who) : [], names: p.ready ? p.world.men.map((m) => m.name) : [], desyncs: t.desyncs.length, errors: t.errors, log: t.log.map((l) => l[1]),
    };
  });
async function until(what, ok, ms = 15000) {
  const start = Date.now();
  while (!(await ok())) {
    if (Date.now() - start > ms) throw new Error(`時間切れ(${ms}ms): ${what}`);
    await sleep(30);
  }
  return Date.now() - start;
}
const inState = (page, state, ms) => until(state, async () => (await look(page)).state === state, ms).catch(async (e) => {
  throw new Error(`${e.message} いまは ${(await look(page)).log.join(' → ')}`);
});
const allIn = (pages, ms = 15000) => until('全員が座っている', async () => {
  for (const p of pages) if ((await look(p)).who.filter((w) => w === 1).length !== pages.length) return false;
  return true;
}, ms).catch(async (e) => {
  throw new Error(`${e.message} ${JSON.stringify(await Promise.all(pages.map(async (p) => { const l = await look(p); return [l.state, l.who, l.log]; })))}`);
});
/** 確定した盤面の照合値が、重なる範囲(最近の分)で全部同じ。比べた数を返す */
async function same(pages, atLeast) {
  const lists = await Promise.all(pages.map((p) => p.evaluate(() => t.hashes.slice(-60))));
  const host = new Map(lists[0]);
  let n = 0;
  for (const l of lists.slice(1)) for (const [f, h] of l) if (host.has(f) && ++n) assert.equal(h, host.get(f), `${f} フレーム目の照合値が違う`);
  assert.ok(n >= atLeast, `比べた数が少なすぎる: ${n} < ${atLeast}`);
  for (const p of pages) {
    const l = await look(p);
    assert.deepEqual([l.errors, l.desyncs], [[], 0]);
  }
  return n;
}
/** 遊んでいる間の数字 */
async function measure(pages, ms) {
  for (const p of pages) await p.evaluate(() => (t.ms = [], t.moves = [], t.aheads = [], t.from = [performance.now(), t.party.frame]));
  await sleep(ms);
  const out = [];
  for (const p of pages)
    out.push(await p.evaluate(() => {
      const at = (a, q) => a.slice().sort((x, y) => x - y)[Math.floor((a.length - 1) * q)];
      const fps = ((t.party.frame - t.from[1]) / (performance.now() - t.from[0])) * 1000;
      return `先読み 平均${(t.aheads.reduce((x, y) => x + y, 0) / t.aheads.length).toFixed(1)} 95%${at(t.aheads, 0.95)} 計算 95%${at(t.ms, 0.95).toFixed(1)}ms 最大${Math.max(...t.ms).toFixed(1)}ms ${fps.toFixed(1)}フレーム/秒(画面 ${(t.ms.length / (performance.now() - t.from[0]) * 1000).toFixed(0)}回/秒) 往復${t.party.rtt} ${t.party.route}`;
    }));
  return out.map((s, i) => `\n      ${i ? '子' + i : '親 '}: ${s}`).join('');
}
async function room(o = {}) {
  const h = await person('親', '', o);
  await until('部屋が開く', async () => (await look(h)).frame > 60 && (await h.evaluate(() => t.party.meets.every((m) => m.up))));
  const { key, digits } = await look(h);
  return { h, key, digits };
}

const all = [];
const test = (name, fn) => all.push({ name, fn });

test('4枚が、数字とリンクでつながり、一致する。5人目は満員、版違いは断られる', async () => {
  const { h, key, digits } = await room();
  const start = Date.now();
  const gs = await Promise.all([person('a', digits), person('b', key), person('c', key)]);
  for (const g of gs) await inState(g, 'connected');
  const ms = Date.now() - start;
  await allIn([h, ...gs]);
  const [d, x] = [await person('d', digits), await person('x', digits, { build: 'old' })];
  await inState(d, 'failed/full');
  await inState(x, 'failed/build');
  const m = await measure([h, ...gs], 8000);
  const n = await same([h, ...gs], 60);
  assert.deepEqual((await Promise.all(gs.map(look))).map((l) => l.seat).sort(), [1, 2, 3]);
  return `3人が同時に開いて ${ms}ms で全員つながった。照合 ${n} 回一致${m}`;
});

test('子の読み込み直し、親の読み込み直し、同じブラウザの2つのタブ', async () => {
  const { h, key } = await room();
  const a = await person('a', key);
  await inState(a, 'connected');
  const b = await person('b', key, { ctx: a.context() });
  await inState(b, 'connected');
  const c = await person('c', key);
  const four = [h, a, b, c];
  await allIn(four);
  const seat = (await look(a)).seat;
  let s = Date.now();
  await a.reload();
  await inState(a, 'connected');
  const back = Date.now() - s;
  await allIn(four);
  assert.equal((await look(a)).seat, seat);
  await sleep(1500);
  const before = (await look(b)).frame;
  s = Date.now();
  await h.reload();
  await allIn(four, 25000);
  const again = Date.now() - s;
  assert.ok((await look(h)).frame >= before, '続きからになっていない');
  await sleep(4000);
  const n = await same(four, 20);
  return `子は ${back}ms で同じ席に戻り、親の読み込み直しは ${again}ms で全員そろった(${before} フレームの続きから)。照合 ${n} 回一致`;
});

test('悪い回線: 片道40〜70ミリ秒、欠け3%。断線と復帰', async () => {
  const line = new BadLine();
  Object.assign(line, { delay: 40, jitter: 30, loss: 0.03 });
  try {
    const { h, key } = await room({ line });
    const gs = await Promise.all(['a', 'b', 'c'].map((n) => person(n, key, { line })));
    await allIn([h, ...gs], 25000);
    const m = await measure([h, ...gs], 8000);
    line.cut = true;
    await inState(gs[0], 'lost/host', 9000).catch(() => {});
    await sleep(3000);
    line.cut = false;
    const ms = await until('戻る', async () => (await Promise.all(gs.map(look))).every((l) => l.state === 'connected'), 25000);
    await allIn([h, ...gs]);
    await sleep(3000);
    const n = await same([h, ...gs], 20);
    return `断線が直ってから ${ms}ms で全員戻った。照合 ${n} 回一致${m}`;
  } finally {
    await line.close();
  }
});

test('細い道: 直接の線が使えない子も、MQTT を通して遊べる', async () => {
  const { h, key } = await room({ mqtt: servers.mqtt });
  const a = await person('a', key, { mqtt: servers.mqtt });
  const start = Date.now();
  const thin = await Promise.all(['b', 'c'].map((n) => person(n, key, { mqtt: servers.mqtt, thin: true })));
  for (const g of thin) await inState(g, 'connected', 15000);
  const ms = Date.now() - start;
  await allIn([h, a, ...thin]);
  const m = await measure([h, a, ...thin], 6000);
  assert.deepEqual((await Promise.all([a, ...thin].map(look))).map((l) => l.route), ['direct', 'mqtt', 'mqtt']);
  const n = await same([h, a, ...thin], 40);
  return `${ms}ms でつながった。照合 ${n} 回一致${m}`;
});

let failed = 0;
for (const { name, fn } of all.filter((x) => !process.argv[2] || x.name.includes(process.argv[2]))) {
  try {
    console.log(`○ ${name}\n    ${await fn()}`);
  } catch (e) {
    failed++;
    console.log(`× ${name}\n    ${e.stack}`);
  }
  for (const c of new Set(opened)) await c.close();
  opened = [];
}
await browser.close();
servers.stop();
web.close();
process.exit(failed ? 1 : 0);
