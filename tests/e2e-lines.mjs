// 途切れ: 本物のブラウザで、画面が消えた・線が切れた・満員・部屋が閉じた、のときに、画面がどうなるか
//   node tests/e2e-lines.mjs           全部(2分ほど)
//   node tests/e2e-lines.mjs 満員      名前にその文字を含むものだけ。SHOT=頭 を付けると、その時の絵を撮る
import { look, press, stage, until } from './e2e-kit.mjs';
import { BadLine } from './net-badline.ts';

const line = Object.assign(new BadLine(), { delay: 4, jitter: 4 });
const g = await stage({ entry: 'tests/e2e-stalls-page.ts', line });
const say = (...a) => console.log('   ', ...a);
/** 画面を消しておく長さ(ミリ秒)。LONG=45000 のように変えられる */
const LONG = Number(process.env.LONG ?? 6000);
let bad = 0;
const must = (c, s) => say(c ? '○' : (bad++, '✗'), s);
const shot = async (p, n) => process.env.SHOT && p.screenshot({ path: `${process.env.SHOT}-${n}.png` });
const paper = (p) => p.evaluate(() => document.querySelector('.sheet')?.innerText.replace(/\n+/g, ' / ') ?? '');
const state = (p, s, ms = 15000) => p.waitForFunction((s) => (mz.room?.reason ? `${mz.room.state}/${mz.room.reason}` : mz.room?.state) === s, s, { timeout: ms, polling: 50 });
const seated = (p, n, ms = 25000) => until(p, (w, _m, n) => w.seats.filter((s) => s.on === 1 && !s.away).length === n, ms, n);
let open = [];
async function person(i, key, ctx) {
  const p = await g.open(i, key, ctx);
  open.push(p);
  return p;
}
async function room(n) {
  const a = await person(0);
  await a.tap('text=部屋をつくる');
  const key = await a.waitForFunction(() => mz.room?.key && mz.room.digits && mz.room.core && mz.room.key).then((h) => h.jsonValue());
  const rest = [];
  for (let i = 1; i < n; i++) {
    const p = await person(i, key);
    await p.tap('text=部屋に入る');
    rest.push(p);
  }
  await seated(a, n);
  await press(a, 'close');
  return { a, rest, key };
}
/** 画面を消す・裏へ回す / 戻す。隠れたと知らせたうえで、ページの動きを丸ごと止める(iPhone と同じ。線のデータは裏でたまる) */
const cdps = new Map();
async function sleep(p, on) {
  const see = (v) => p.evaluate((v) => (Object.defineProperty(document, 'visibilityState', { value: v, configurable: true }), Object.defineProperty(document, 'hidden', { value: v === 'hidden', configurable: true }), void document.dispatchEvent(new Event('visibilitychange'))), v);
  if (on) {
    await see('hidden');
    const c = await p.context().newCDPSession(p);
    cdps.set(p, c);
    await c.send('Debugger.enable');
    await c.send('Debugger.pause');
  } else {
    await cdps.get(p).send('Debugger.resume').catch(() => {});
    await cdps.get(p).send('Debugger.disable');
    await see('visible');
  }
}
const tests = {
  async 満員と閉店() {
    const { a, rest, key } = await room(4);
    const e = await person(1, key);
    await e.tap('text=部屋に入る');
    await state(e, 'failed/full');
    await e.waitForTimeout(200);
    must(/満員/.test(await paper(e)), '5人目には、満員と出る: ' + (await paper(e)));
    await shot(e, 'full');
    await a.evaluate(() => mz.leave());
    await state(rest[0], 'failed/closed');
    await rest[0].waitForTimeout(300);
    must(/閉じ/.test(await paper(rest[0])), '子に、部屋が閉じたと出る: ' + (await paper(rest[0])));
    await shot(rest[0], 'closed');
    await rest[0].tap('text=題名へ戻る');
    const t = await rest[0].evaluate(() => document.querySelector('#title')?.innerText.replace(/\n+/g, ' / '));
    must(!/に戻る/.test(t), '題名に、もう無い部屋へ「戻る」が残らない: ' + t);
  },
  async 先に開いた子() {
    // 親がまだ開き直していない部屋に、子が先に入ろうとした
    const { a, key } = await room(1);
    await a.reload();
    await a.waitForSelector('#title .btn');
    const b = await person(1, key);
    await b.tap('text=部屋に入る');
    await state(b, 'failed/nohost', 20000);
    await b.waitForTimeout(200);
    must((await paper(b)) !== '', '見つからない、と出る: ' + (await paper(b)));
    await a.tap('text=に戻る');
    await state(b, 'connected', 25000);
    await b.waitForTimeout(400);
    must((await paper(b)) === '', '親が戻ってつながったら、知らせの紙が消える: ' + (await paper(b)));
    await shot(b, 'late');
  },
  async 子の画面が消えた() {
    const { a, rest: [b, c] } = await room(3);
    const seat = await b.evaluate(() => mz.v.me);
    await sleep(b, true);
    await until(a, (w, _m, s) => w.seats[s].away === 1, 10000, seat);
    must(true, '席をはずし中になる');
    await a.waitForTimeout(LONG);
    must((await look(c)).state === 'connected', 'ほかの子は、そのまま');
    const t = Date.now();
    await sleep(b, false);
    await seated(a, 3);
    await state(b, 'connected');
    must((await b.evaluate(() => mz.v.me)) === seat, `戻ると、${Date.now() - t}ミリ秒で同じ席`);
  },
  async 親の画面が消えた() {
    const { a, rest: [b, c] } = await room(3);
    await sleep(a, true);
    await state(b, 'lost/host', 12000);
    await b.waitForTimeout(300);
    await shot(b, 'hostgone');
    must(true, '子に「親が戻るのを待っています」が出る');
    const f = await b.evaluate(() => mz.room.frame);
    await b.waitForTimeout(LONG);
    must((await b.evaluate(() => mz.room.frame)) - f < 40, '待つ間、盤面は止まっている');
    const t = Date.now();
    await sleep(a, false);
    await Promise.all([state(b, 'connected', 25000), state(c, 'connected', 25000)]);
    await seated(a, 3);
    must(true, `親が戻ると、${Date.now() - t}ミリ秒で全員続きから`);
  },
  async 回線が切れた() {
    const { a, rest: [b, c] } = await room(3);
    line.cut = true;
    await b.waitForFunction(() => mz.room.state === 'lost', null, { timeout: 12000 });
    await b.waitForTimeout(6000);
    const s = await look(b);
    must(s.state === 'lost', `切れている間の知らせ: ${s.reason}`);
    line.cut = false;
    const t = Date.now();
    await Promise.all([state(b, 'connected', 30000), state(c, 'connected', 30000)]);
    await seated(a, 3);
    must(true, `${Date.now() - t}ミリ秒で全員戻る`);
  },
  async 同じ端末で2つ() {
    const { a, rest: [b], key } = await room(2);
    const b2 = await person(1, key, b.context());
    await b2.tap('text=部屋に入る');
    await seated(a, 3);
    must((await look(b)).state === 'connected' && (await look(b2)).state === 'connected', '別の席に着く(片方を追い出さない)');
    const a2 = await person(0, key, a.context());
    await a2.tap('text=部屋に入る');
    await seated(a, 4);
    must((await look(a)).state === 'open', '親の端末でもう1つ開いても、部屋は続く');
  },
};
for (const [name, fn] of Object.entries(tests)) {
  if (process.argv[2] && !name.includes(process.argv[2])) continue;
  console.log('== ' + name);
  try {
    await fn();
  } catch (e) {
    bad++;
    say('✗ 止まった', e.message.split('\n')[0], JSON.stringify(await Promise.all(open.map((p) => cdps.has(p) ? '止めている' : look(p).catch(() => 0)))));
  }
  for (const c of cdps.values()) await c.send('Debugger.disable').catch(() => {});
  cdps.clear();
  for (const p of open) await p.context().close().catch(() => {});
  open = [];
  line.cut = false;
}
if (g.errors.length) bad++, console.log('エラー', [...new Set(g.errors)].slice(0, 5).join('\n'));
await g.close();
await line.close();
console.log(bad ? '駄目' : '全部よし');
process.exit(bad ? 1 : 0);
