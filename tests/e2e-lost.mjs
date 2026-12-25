// ブラウザが GPU を立て直すと、それまでに描いた作り置きの絵(顔・札・背景など)が全部まっさらになることがある。
// 使い続けると、画面が黒くなったり、笠や札だけが抜けたり、ちらついたりする(実際にパソコンで起きた)。
// わざと全部消して、同じ絵に戻るかを、場面ごとに画素で比べる。ついでに、柄が作れない間も落ちないことを見る。
//   node tests/e2e-lost.mjs [--only taiko,lobby] [--shots <dir>] [--part 0/2]
import { createRequire } from 'node:module';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { bundle } from '../tools/build.mjs';

const { chromium } = createRequire('/')('playwright');
const arg = process.argv.slice(2);
const val = (n, d) => (arg.includes(n) ? arg[arg.indexOf(n) + 1] : d);
const only = val('--only', '').split(',').filter(Boolean);
const dir = val('--shots', '');
if (dir) mkdirSync(dir, { recursive: true });
const ids = [...readFileSync(new URL('../src/stalls/all.ts', import.meta.url), 'utf8').matchAll(/import '\.\/(\w+)\.ts'/g)].map((m) => m[1]);

/** [名前, ページの中で実行する準備] */
const scenes = [
  ['title', `await out()`],
  ['lobby', `await lobby()`],
  ['renew', `await lobby(); mz.renew()`], // 描き方を替えて、紙を取りかえた直後
  ['qr', `await lobby(); mz.room.key = 'abcdefghijkl'; mz.solo = false; mz.bigQr = true`],
  ['list', `await lobby(); pick(1); run(60)`],
  ...ids.flatMap((id) => [
    [`${id}-how`, `await lobby(); pick(1); run(60); pick(10 + mz.stalls.indexOf('${id}')); run(60); mz.paint(); for (let i = 0; i < 200 && !mz.demo?.ready; i++) mz.demo?.tick(1/60); for (let i = 0; i < 40; i++) mz.demo.tick(1/60)`],
    [`${id}-play`, `await stall('${id}', 420)`],
  ]),
  ['result', `await stall('${ids[0]}', 60, 'result', 100)`],
  ['choose', `await cup('choose', 40)`],
  ['tie', `await cup('tie', 20)`],
  ['final', `await cup('final', 200)`],
];
const [part, parts] = val('--part', '0/1').split('/').map(Number);
const list = scenes.filter(([n]) => !only.length || only.some((o) => n.startsWith(o))).filter((_, i) => i % parts === part);

const html = join(tmpdir(), `mz-lost-${process.pid}.html`);
writeFileSync(html, (await bundle({ minify: false })).html.replace(/<link rel="(preconnect|stylesheet)"[^>]*>/g, ''));
const b = await chromium.launch();
let bad = 0;
let least = 100;
const open = async () => {
  const ctx = await b.newContext({ viewport: { width: 393, height: 659 }, hasTouch: true, isMobile: true, deviceScaleFactor: 1 });
  const p = await ctx.newPage();
  p.on('pageerror', (e) => (bad++, console.log('✗ エラー', e.message.slice(0, 200))));
  p.on('console', (m) => m.type() === 'error' && !/ERR_|WebSocket/.test(m.text()) && (bad++, console.log('✗', m.text().slice(0, 200))));
  await p.addInitScript(() => {
    const all = [];
    const mk = document.createElement.bind(document);
    document.createElement = (t, o) => {
      const e = mk(t, o);
      if (t === 'canvas') all.push(new WeakRef(e));
      return e;
    };
    // 見せている2枚のほかを、全部まっさらに
    window.lose = () => {
      let n = 0;
      for (const r of all) {
        const e = r.deref();
        if (e && !e.isConnected && e.width) (e.width = e.width), n++;
      }
      return n;
    };
    window.grab = () => [mz.st.board, mz.st.under].map((c) => c.getContext('2d').getImageData(0, 0, c.width, c.height).data);
    window.diff = (A, B) => {
      let [n, all] = [0, 0];
      A.forEach((a, q) => {
        const b = B[q];
        for (let i = 0; i < a.length; i += 4) if (Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2]) > 60) n++;
        all += a.length / 4;
      });
      return (n * 100) / all;
    };
    /** 絵に使われている色の数(ざっくり)。画面が一色につぶれていないかを見る */
    window.hues = () => {
      const c = mz.st.board;
      const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
      const s = new Set();
      for (let i = 0; i < d.length; i += 4 * 7) s.add((d[i] >> 4) * 256 + (d[i + 1] >> 4) * 16 + (d[i + 2] >> 4));
      return s.size;
    };
    const step = (w) => {
      window.mzNow = (window.mzNow ?? performance.now()) + 1000 / 60;
      mz.room.tick(w);
      mz.touch.sent(1, 1 / 60); // 番号は、ちょうど1手にだけ乗せる(client.ts の frame と同じ)
    };
    window.run = (n) => {
      for (let i = 0; i < n; i++) step(mz.touch.read());
    };
    window.pick = (n) => mz.touch.pick(n);
    window.out = async () => (mz.room && mz.leave(), (mz.manual = true));
    window.lobby = async () => {
      mz.manual = true;
      window.mzSeed = 5;
      mz.practice();
      run(200);
    };
    window.stall = async (id, k, until = 'play', at = 0) => {
      await lobby();
      pick(1), run(60), pick(10 + mz.stalls.indexOf(id)), run(90), pick(0), run(60);
      mz.room.world.seats[mz.room.world.at[0]].away = 1;
      const s = () => mz.room.world.scene;
      for (let i = 0; i < 9000; i++) {
        if (until === 'play' ? s().t === 'play' && s().ph === 'play' && s().k >= k : s().t === until && s().k >= at) break;
        step(0);
      }
      mz.v.parts.clear();
    };
    window.cup = async (t, k) => {
      await lobby();
      mz.room.world.len = 3;
      pick(0), run(60);
      const s = () => mz.room.world.scene;
      for (let i = 0; i < 40000 && !(s().t === t && s().k >= k); i++) {
        if (s().t === 'play') mz.room.world.seats[mz.room.world.at[0]].away = 1;
        else mz.room.world.seats[mz.room.world.at[0]].away = 0;
        if (i % 30 === 0 && (s().t === 'how' || s().t === 'result')) pick(0);
        if (i % 30 === 0 && s().t === 'choose' && t !== 'choose') pick(10);
        if (i % 30 === 0 && s().t === 'tie' && t !== 'tie') pick(10 + ((i / 30) % 4));
        step(mz.touch.read());
        if (i % 2000 === 0) await new Promise((r) => setTimeout(r, 0));
      }
    };
  });
  await p.goto(pathToFileURL(html).href);
  await p.waitForFunction(() => window.mz);
  return p;
};
await Promise.all([0, 1].map(async (w) => {
  const p = await open();
  for (const [name, js] of list.filter((_, i) => i % 2 === w)) {
    const r = await p.evaluate(async (js) => {
      await new Function(`return (async () => { ${js} })()`)();
      mz.v.dt = 0;
      const again = (n = 30) => {
        for (let i = 0; i < n; i++) mz.paint();
        return grab();
      };
      const a = again();
      const noise = diff(a, again());
      const first = [hues(), mz.st.board.width];
      const n = lose();
      mz.underOf = '';
      mz.paint();
      const lost = diff(a, grab());
      const back = diff(a, again());
      // 柄が作れない間(GPU の立て直し中)も、落ちずに描けるか
      const make = CanvasRenderingContext2D.prototype.createPattern;
      CanvasRenderingContext2D.prototype.createPattern = () => null;
      const before = mz.errs;
      lose();
      again(14);
      const slips = mz.errs - before;
      CanvasRenderingContext2D.prototype.createPattern = make;
      lose();
      const end = diff(a, again());
      return { n, noise, lost, back, slips, end, flat: Math.min(first[0], hues()) < 25 || Math.min(first[1], mz.st.board.width) < 300 };
    }, js).catch((e) => ({ why: String(e).slice(0, 300) }));
    const ok = !r.why && r.back <= r.noise + 1 && r.end <= r.noise + 1 && r.slips === 0 && !r.flat;
    if (!ok) bad++;
    if (dir) await p.screenshot({ path: `${dir}/lost-${name}.png` });
    if (!r.why) least = Math.min(least, r.lost);
    if (!ok || only.length) console.log(ok ? '✓' : '✗', name, r.why ?? `消した ${r.n}枚  直後の違い ${r.lost.toFixed(1)}%  描き直した後 ${r.back.toFixed(2)}% / ${r.end.toFixed(2)}%(もとの揺れ ${r.noise.toFixed(2)}%) つまずき ${r.slips}${r.flat ? ' 画面が一色につぶれている' : ''}`);
  }
}));
await b.close();
console.log(bad ? `${bad} 件の問題` : `全部よし(${list.length} 場面。消えた直後は最低でも ${least.toFixed(0)}% が崩れ、どれも元の絵に戻った)`);
process.exit(bad ? 1 : 0);
