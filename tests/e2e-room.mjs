// 部屋: 4台のスマホで、つくる → QRのリンクで入る → 主役を替える → 1軒遊ぶ → 途中で1人が抜けて戻る → 親が読み込み直す
import { look, press, stage, tap, until } from './e2e-kit.mjs';

const t0 = Date.now();
const say = (...a) => console.log(((Date.now() - t0) / 1000).toFixed(1) + '秒', ...a);
const g = await stage();
let ok = true;
const must = (c, s) => (c ? say('○', s) : ((ok = false), say('✗', s)));
try {
  const a = await g.open(0);
  await a.tap('text=部屋をつくる');
  await until(a, (w) => w.scene.t === 'lobby');
  const key = await a.waitForFunction(() => mz.room.key && mz.room.digits && mz.room.key).then((h) => h.jsonValue());
  must(/^[a-z0-9]{12}$/.test(key), '部屋ができた。リンクの合言葉 ' + key);
  await a.waitForTimeout(400);
  if (process.env.SHOT) await a.screenshot({ path: process.env.SHOT + '-qr.png' });
  const b = await g.open(1, key);
  const digits = await a.evaluate(() => mz.room.digits);
  const c = await g.open(2, digits);
  const d = await g.open(3, key);
  await Promise.all([b, c, d].map((p) => p.tap('text=部屋に入る')));
  await Promise.all([a, b, c, d].map((p) => until(p, (w) => w.seats.filter((s) => s.on === 1).length === 4, 25000)));
  must(true, '4人そろった(リンク・4桁・リンク)');
  must((await Promise.all([b, c, d].map((p) => p.evaluate(() => mz.room.route)))).every((r) => r === 'direct'), '直接つながっている');
  await press(a, 'close');
  // 4台で同じ物が見えているか
  const names = await Promise.all([a, b, c, d].map((p) => p.evaluate(() => mz.v.me)));
  must(new Set(names).size === 4, '主役が重ならない ' + names);
  if (process.env.SHOT) for (const [i, p] of [a, b, c, d].entries()) await p.screenshot({ path: `${process.env.SHOT}-lobby${i}.png` });
  // 遊び場で動けるか
  const x0 = await b.evaluate(() => mz.room.world.scene.b[mz.v.me].x);
  const key1 = x0 > 270 ? 'ArrowLeft' : 'ArrowRight';
  await b.keyboard.down(key1);
  await b.waitForTimeout(500);
  await b.keyboard.up(key1);
  const x1 = await b.evaluate(() => mz.room.world.scene.b[mz.v.me].x);
  must(Math.abs(x1 - x0) > 30, `待合室で動ける ${x0.toFixed(0)}→${x1.toFixed(0)}`);
  // 1軒だけ遊ぶ
  await press(a, 'list');
  await until(a, (w) => w.scene.t === 'list' && !w.wipe);
  // 遊ぶ屋台は STALL=id で選べる(ふつうは大なわ)
  const no = await a.evaluate((id) => mz.stalls.indexOf(id), process.env.STALL ?? 'oonawa');
  await press(a, 'st' + no);
  await Promise.all([a, b, c, d].map((p) => until(p, (w) => w.scene.t === 'how' && !w.wipe)));
  await a.waitForTimeout(700);
  await Promise.all([a, b, c, d].map((p) => press(p, 'ready')));
  await Promise.all([a, b, c, d].map((p) => until(p, (w) => w.scene.t === 'play' && w.scene.ph === 'play')));
  must(true, '全員の「いくぞ」で始まった');
  // 途中で3人目が読み込み直す
  const cSeat = await c.evaluate(() => mz.v.me);
  await c.reload();
  await until(a, (w, _m, s) => w.seats[s].away > 0, 8000, cSeat);
  must(true, '抜けた人の席を、機械が引きついだ');
  await c.tap('text=に戻る');
  await until(a, (w, _m, s) => !w.seats[s].away, 15000, cSeat);
  must((await c.waitForFunction(() => mz.room?.ready && mz.v.me).then((h) => h.jsonValue())) === cSeat, '読み込み直して、同じ席に戻れた');
  // 親が読み込み直す
  const f0 = await b.evaluate(() => mz.room.frame);
  await a.reload();
  await a.tap('text=に戻る');
  await until(a, (w) => w.f > 0, 20000);
  await a.waitForFunction((f) => mz.room.frame > f, f0, { timeout: 15000 });
  await Promise.all([b, c, d].map((p) => p.waitForFunction(() => mz.room.state === 'connected', null, { timeout: 20000 })));
  must(true, '親が読み込み直しても、続きから遊べる');
  await until(a, (w) => w.scene.t === 'result', 75000);
  must(true, '結果まで進んだ');
  await a.waitForTimeout(1500);
  const h = await Promise.all([a, b, c, d].map(look));
  h.forEach((x, i) => say(i, JSON.stringify(x)));
  must(h.every((x) => (x.totals?.desyncs ?? 0) === 0), 'ズレなし');
  void tap;
} catch (e) {
  ok = false;
  say('✗ 止まった', e.message.split('\n')[0]);
}
if (g.errors.length) (ok = false), say('エラー', [...new Set(g.errors)].slice(0, 6).join('\n'));
await g.close();
console.log(ok ? '全部よし' : '駄目');
process.exit(ok ? 0 : 1);
