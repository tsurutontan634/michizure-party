// 本物のブラウザで何台分かを動かす試験の土台。待ち合わせのサーバーは手元に立て、外へは書体しか取りに行かない
import { readFileSync } from 'node:fs';
import http from 'node:http';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { bundle } from '../tools/build.mjs';
import { realFonts } from '../tools/fonts.mjs';
import { startServers } from './net-servers.ts';

const { chromium } = createRequire('/')('playwright');
export const root = join(dirname(fileURLToPath(import.meta.url)), '..');
export const PHONES = [[393, 659], [375, 553], [412, 780], [734, 343]];

/** 立てて、{ open, close } を返す。open(i) … i 台目のスマホを開く。entry … ページの入口を差し替える / line … 悪い回線(net-badline.ts)を通す(entry が e2e-bend.ts を読み込んでいること) */
export async function stage(o = {}) {
  const html = o.html ? readFileSync(o.html, 'utf8') : (await bundle({ minify: false, entry: o.entry })).html;
  const web = http.createServer((q, r) => (/^\/(\?|$)/.test(q.url) ? r.writeHead(200, { 'content-type': 'text/html; charset=utf-8' }).end(html) : r.writeHead(404).end()));
  await new Promise((ok) => web.listen(0, '127.0.0.1', ok));
  const sv = await startServers();
  const browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required', '--disable-features=WebRtcHideLocalIpsWithMdns', ...(o.args ?? [])] });
  const base = `http://127.0.0.1:${web.address().port}/?signal=${encodeURIComponent(sv.peer)}&mqtt=${encodeURIComponent(sv.mqtt)}`;
  const errors = [];
  return {
    base, errors, sv,
    async open(i, code = '', ctx) {
      const [width, height] = PHONES[i % PHONES.length];
      ctx ??= await browser.newContext({ viewport: { width, height }, deviceScaleFactor: 1, hasTouch: true, isMobile: true });
      const p = await ctx.newPage();
      p.on('pageerror', (e) => errors.push(`${i}: ${e.stack?.slice(0, 500)}`));
      p.on('console', (m) => m.type() === 'error' && !/ERR_|WebSocket|Failed to load/.test(m.text()) && errors.push(`${i}: ${m.text().slice(0, 300)}`));
      await realFonts(p);
      if (o.line) await p.exposeFunction('viaLine', (ip, port) => o.line.front(ip, port));
      await p.goto(base + (code ? '&r=' + code : ''));
      await p.waitForSelector('#title .btn');
      return p;
    },
    async close() {
      await browser.close();
      sv.stop();
      web.close();
    },
  };
}
/** 盤面の座標を、指で押す */
export async function tap(p, x, y) {
  const q = await p.evaluate(([x, y]) => ({ x: mz.st.b.x + x * mz.st.k, y: mz.st.b.y + y * mz.st.k }), [x, y]);
  await p.touchscreen.tap(q.x, q.y);
}
/** key の付いたボタンの絵の真ん中を、指で押す */
export async function press(p, key) {
  const q = await p.waitForFunction((k) => {
    const h = mz.touch.hits.find((h) => h.key === k);
    if (!h) return null;
    const [x, y] = [h.x + h.w / 2, h.y + h.h / 2];
    return h.onBoard ? { x: mz.st.b.x + x * mz.st.k, y: mz.st.b.y + y * mz.st.k } : { x, y };
  }, key, { timeout: 15000 });
  const { x, y } = await q.jsonValue();
  await p.touchscreen.tap(x, y);
}
/** 盤面が条件を満たすまで待つ。f は (w, seat) => bool の文字列にして渡る */
export const until = (p, f, ms = 15000, arg) => p.waitForFunction(({ src, arg }) => mz.room?.ready && new Function('w', 'me', 'arg', 'return (' + src + ')(w, me, arg)')(mz.room.world, mz.v.me, arg), { src: f.toString(), arg }, { timeout: ms, polling: 50 });
export const look = (p) => p.evaluate(() => ({ state: mz.room?.state, reason: mz.room?.reason, route: mz.room?.route, rtt: mz.room?.rtt, f: mz.room?.frame, seat: mz.room?.seat, me: mz.v.me, scene: mz.room?.ready ? mz.room.world.scene.t : null, seats: mz.room?.ready ? mz.room.world.seats.map((s) => s.on + (s.away ? '留' : '') + s.name).join(' ') : '', totals: mz.room?.core?.totals }));
