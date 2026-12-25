// 本物のブラウザの試験(e2e-party.mjs)が開くページ。README の使い方の見本も兼ねる。
import './e2e-bend.ts';
import { codeToHash, hashToCode, Party, savedRoom } from '../src/net/party.ts';
import { toyBot, toySim, toyWorld } from './net-toy.ts';
import type { Toy } from './net-toy.ts';

const url = new URLSearchParams(location.search);
const t = {
  party: null as Party<Toy> | null,
  hashes: [] as [number, number][],
  log: [] as [number, string][],
  desyncs: [] as unknown[],
  errors: [] as string[],
  /** 1コマごとの: 計算の実時間(ミリ秒)、進んだフレーム数、先読み */
  ms: [] as number[],
  moves: [] as number[],
  aheads: [] as number[],
};
Object.assign(window, { t });
addEventListener('error', (e) => t.errors.push(e.message));
addEventListener('unhandledrejection', (e) => t.errors.push(String(e.reason)));

// 読み込み直しなら、前の部屋へ。リンクから開いたなら、子。どちらでもなければ、部屋を作る
const code = hashToCode(location.hash);
const old = savedRoom();
const again = old && (!code || code === old.key || code === old.digits) ? old : null;
const party = (t.party = new Party<Toy>({
  sim: toySim,
  init: () => toyWorld(Date.now() >>> 0),
  host: again ? again.host : !code,
  code: again?.key ?? code ?? undefined,
  build: url.get('build') ?? 'test',
  me: { name: url.get('name') ?? '', look: { hat: 0, color: 0 } },
  ice: [],
  noDirect: url.has('thin'),
  hashEvery: 20,
  onHash: (f, h) => t.hashes.push([f, h]),
  onDesync: (d) => t.desyncs.push(d.diff),
}));
party.subscribe((p) => {
  const s = p.reason ? `${p.state}/${p.reason}` : p.state;
  if (t.log[t.log.length - 1]?.[1] !== s) t.log.push([Date.now(), s]);
  if (p.host && p.key) history.replaceState(null, '', codeToHash(p.key));
});
party.start();

const canvas = document.body.appendChild(document.createElement('canvas'));
[canvas.width, canvas.height] = [540, 600];
const c = canvas.getContext('2d')!;
const bot = toyBot(Math.random, 0.2);
let word = 0;
let botAt = 0;
requestAnimationFrame(function loop(now: number): void {
  requestAnimationFrame(loop);
  for (botAt = Math.max(botAt, now - 200); botAt < now; botAt += 1000 / 60) word = bot();
  const f = party.frame;
  const s = performance.now();
  party.tick(word);
  t.ms.push(performance.now() - s);
  if (!party.ready) return;
  t.moves.push(party.frame - f);
  t.aheads.push(party.ahead);
  c.clearRect(0, 0, 540, 600);
  party.world.men.forEach((m, i) => {
    const p = party.prev.men[i];
    const a = party.alpha;
    c.fillStyle = ['#c33', '#288', '#c80', '#639'][i];
    c.fillRect(p.x + (m.x - p.x) * a - 16, p.y + (m.y - p.y) * a - 16, 32, 32);
    c.fillText(m.name + (m.who === 1 ? '' : m.who ? '(留守)' : '(CPU)'), m.x - 16, m.y - 20);
  });
});
