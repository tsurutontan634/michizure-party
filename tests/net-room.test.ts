// 部屋(Party)の試験。待ち合わせの場と WebRTC の線を模擬のものに差し替え、時計も模擬にして、
// 同時入室・読み込み直し・手紙の紛失・回線断が、でたらめな順で起きても、必ず全員がつながり直し、盤面が一致することを確かめる。
// 後ろの数本は、本物の待ち合わせサーバーと MQTT ブローカーを手元で動かし、細い道(relay.ts)を実時間で通す。
import { afterEach, beforeEach, mock, test } from 'node:test';
import assert from 'node:assert/strict';
import { codeToHash, hashToCode, LocalParty, Party, validCode } from '../src/net/party.ts';
import type { PartyOptions } from '../src/net/party.ts';
import type { Memory } from '../src/net/token.ts';
import type { Letter, Meet, MeetOptions } from '../src/net/signal.ts';
import type { Wire } from '../src/net/rtc.ts';
import type { Cause } from '../src/net/link.ts';
import { seeded } from './net-sim.ts';
import { toyBot, toySim, toyWorld } from './net-toy.ts';
import type { Toy } from './net-toy.ts';
import { startServers } from './net-servers.ts';

type Fn<A extends unknown[]> = ((...a: A) => void) | null;

/** 模擬の世界1つ分 */
class World {
  readonly rnd: () => number;
  /** 手紙がなくなる確率 */
  loss = 0;
  /** 直接の線が通らない */
  blocked = false;
  /** 待ち合わせの場が止まっている */
  down = false;
  /** 名前 → 待っている人 */
  readonly seats = new Map<string, FakeMeet>();
  readonly wires: FakeWire[] = [];
  constructor(seed: number) {
    this.rnd = seeded(seed);
  }
  lag(): number {
    return 10 + 80 * this.rnd();
  }
}

/** PeerServer のまね */
class FakeMeet {
  onLetter: Fn<[Letter]> = null;
  onChange: Fn<[]> = null;
  onTaken: Fn<[]> = null;
  onAbsent: Fn<[]> = null;
  up = false;
  private closed = false;
  private readonly w: World;
  private readonly o: MeetOptions;
  constructor(w: World, o: MeetOptions) {
    this.w = w;
    this.o = o;
    setTimeout(() => this.login(), w.lag());
  }
  private name(who: string): string {
    return `${this.o.room}-${who}`;
  }
  private get self(): string {
    return this.name(this.o.host ? 'h' : this.o.me);
  }
  private login(): void {
    if (this.closed) return;
    const had = this.w.seats.get(this.self);
    if (this.w.down || (had && had.o.token !== this.o.token)) {
      setTimeout(() => this.login(), 1000);
      if (!this.w.down) this.onTaken?.();
      return;
    }
    this.w.seats.set(this.self, this);
    this.up = true;
    this.onChange?.();
  }
  send(to: string, k: string, items: object = {}): void {
    if (!this.up || this.w.down || this.w.rnd() < this.w.loss) return;
    const text = JSON.stringify({ ...items, k, to, from: this.o.host ? 'h' : this.o.me, id: '' });
    setTimeout(() => {
      const m = this.w.seats.get(this.name(to));
      if (m) m.onLetter?.(JSON.parse(text));
      else this.onAbsent?.();
    }, this.w.lag());
  }
  widen(): void {}
  nudge(): void {}
  close(): void {
    this.closed = true;
    this.up = false;
    this.onLetter = this.onChange = this.onTaken = this.onAbsent = null;
    setTimeout(() => this.w.seats.get(this.self) === this && this.w.seats.delete(this.self), this.w.lag());
  }
}

/** Wire のまね。申し出と返事がそろうと、少し後に両側が(ばらばらに)開く */
class FakeWire {
  onOpen: Fn<[]> = null;
  onDead: Fn<[Cause]> = null;
  onWeak: Fn<[boolean]> = null;
  onSafe: Fn<[string]> = null;
  onFast: Fn<[Uint8Array]> = null;
  onIce: Fn<[RTCIceCandidateInit[]]> = null;
  readonly lossy = false;
  open = false;
  dead = false;
  /** 線が止まっている(切れたことには、まだだれも気づいていない) */
  cut = false;
  sdp = '';
  peer: FakeWire | null = null;
  private inbox: string[] = [];
  private at = 0;
  private readonly w: World;
  constructor(w: World) {
    this.w = w;
    w.wires.push(this);
  }
  async offer(): Promise<string> {
    await null;
    return (this.sdp = `offer ${this.w.wires.indexOf(this)}`);
  }
  async answer(sdp: string): Promise<string> {
    await null;
    this.peer = this.w.wires[Number(sdp.split(' ')[1])];
    return (this.sdp = `answer ${this.w.wires.indexOf(this)}`);
  }
  async accept(sdp: string): Promise<void> {
    await null;
    const p = (this.peer = this.w.wires[Number(sdp.split(' ')[1])]);
    if (this.w.blocked || p.peer !== this) return;
    for (const x of [this, p]) setTimeout(() => x.start(), this.w.lag());
  }
  private start(): void {
    if (this.dead || this.peer!.dead || this.cut) return;
    this.open = true;
    this.onOpen?.();
    this.read();
  }
  private read(): void {
    while (this.open && !this.cut && this.inbox.length > 0) this.onSafe?.(this.inbox.shift()!);
  }
  sendSafe(s: string): void {
    const p = this.peer;
    if (!this.open || !p) return;
    this.at = Math.max(this.at, Date.now() + this.w.lag());
    setTimeout(() => {
      if (p.dead) return;
      p.inbox.push(s);
      p.read();
    }, this.at - Date.now());
  }
  sendFast(d: Uint8Array): void {
    const p = this.peer;
    if (this.open && p && !this.cut) setTimeout(() => p.onFast?.(d.slice()), 5 + this.w.rnd() * 20);
  }
  addIce(): void {}
  async stats(): Promise<{ route: 'direct'; rtt: number }> {
    return { route: 'direct', rtt: 40 };
  }
  close(): void {
    if (this.dead) return;
    this.dead = true;
    this.open = false;
    this.onOpen = this.onDead = this.onWeak = this.onSafe = this.onFast = this.onIce = null;
    const p = this.peer;
    if (p && !this.cut) setTimeout(() => p.die('left'), this.w.lag());
  }
  die(why: Cause): void {
    if (this.dead) return;
    const tell = this.onDead;
    this.close();
    tell?.(why);
  }
  /** 2人の間の線が止まる */
  break(): void {
    this.cut = true;
    if (this.peer) this.peer.cut = true;
  }
}

/** 1人分のページ。読み込み直しても記憶(memory)は残る */
class Person {
  party!: Party<Toy>;
  memory: Memory;
  /** たどった状態 */
  log: string[] = [];
  hashes = new Map<number, number>();
  /** 画面が点いているか */
  awake = true;
  private readonly make: (p: Person) => PartyOptions<Toy>;
  private timer: ReturnType<typeof setInterval> | undefined;
  private readonly bot = toyBot(seeded(7));
  constructor(token: string, make: (p: Person) => PartyOptions<Toy>) {
    this.memory = { token };
    this.make = make;
    this.load();
  }
  load(): void {
    this.hashes.clear();
    const p = (this.party = new Party<Toy>({ ...this.make(this), memory: this.memory, hashEvery: 20, onHash: (f, h) => this.hashes.set(f, h) }));
    p.subscribe(() => {
      const s = p.reason ? `${p.state}/${p.reason}` : p.state;
      if (this.log[this.log.length - 1] !== s) this.log.push(s);
    });
    p.start();
    this.timer = setInterval(() => this.awake && p.tick(this.bot()), 1000 / 60);
  }
  /** ページが急に消える(知らせは出ない)。wires は、このページの線 */
  kill(): void {
    clearInterval(this.timer);
    const p = this.party as any;
    clearInterval(p.timer);
    p.over = true;
    for (const m of p.meets) m.close();
    p.dial?.wire.close();
    for (const l of [p.link, ...[...p.guests.values()].map((g: any) => g.link)]) if (l) [l.onState, l.onChange, l.onSafe, l.onFast] = [null, null, null, null];
    for (const l of [p.link, ...[...p.guests.values()].map((g: any) => g.link)]) l?.close();
  }
}

const look = { hat: 0, color: 0 };
class Room {
  readonly w: World;
  readonly host: Person;
  readonly guests: Person[] = [];
  constructor(seed: number) {
    this.w = new World(seed);
    this.host = new Person('host', (p) => ({ ...this.common('親'), host: true, code: p.memory.room?.key }));
  }
  common(name: string): Omit<PartyOptions<Toy>, 'host'> {
    return {
      sim: toySim,
      build: '1',
      me: { name, look },
      init: () => toyWorld(3),
      now: () => Date.now(),
      cpu: () => 0,
      brokers: [],
      makeMeet: (o) => new FakeMeet(this.w, o) as unknown as Meet,
      makeWire: () => new FakeWire(this.w) as unknown as Wire,
    };
  }
  join(name: string, o: Partial<PartyOptions<Toy>> = {}): Person {
    const code = this.guests.length % 2 ? this.host.party.key : this.host.party.digits;
    const p = new Person('t-' + name, (q) => ({ ...this.common(name), host: false, code: q.memory.room?.key ?? code, ...o }));
    this.guests.push(p);
    return p;
  }
  /** 全員つながり、盤面が一致している */
  check(what: string): void {
    const h = this.host.party;
    for (const g of this.guests) {
      assert.equal(g.party.state, 'connected', `${what}: ${g.log.slice(-6).join(' → ')}`);
      let n = 0;
      // 親が読み込み直すと、子が持っていた最後の数フレームは決め直しになる。最近の分だけを比べる
      for (const [f, v] of g.hashes) if (f > h.frame - 1000 && this.host.hashes.has(f) && ++n) assert.equal(v, this.host.hashes.get(f), `${what}: ${f} フレーム目`);
      assert.ok(n > 3, `${what}: 比べた数 ${n}`);
      assert.ok(Math.abs(g.party.frame - h.frame) < 20, `${what}: ${g.party.frame} / ${h.frame}`);
    }
    assert.deepEqual(new Set(this.guests.map((g) => g.party.seat)).size, this.guests.length);
    assert.equal(h.world.men.filter((m) => m.who === 1).length, this.guests.length + 1, `${what}: ${h.world.log}`);
  }
}

/** 模擬の時計を進める。間に、溜まった約束(Promise)も片付ける */
async function pass(ms: number): Promise<void> {
  for (let t = 0; t < ms; t += 10) {
    mock.timers.tick(10);
    if (t % 50 === 0) await new Promise((ok) => setImmediate(ok));
  }
}
const fake = (): void => mock.timers.enable({ apis: ['setTimeout', 'setInterval', 'Date'], now: 1_700_000_000_000 });
beforeEach((t) => void (t.name.includes('実時間') || fake()));
afterEach(() => mock.timers.reset());

test('合言葉と URL', () => {
  assert.equal(hashToCode('#r=0417'), '0417');
  assert.equal(hashToCode('#r=abcdefghij12'), 'abcdefghij12');
  assert.equal(hashToCode('#x=1&r=0417'), '0417');
  for (const bad of ['', '#r=', '#r=12', '#r=12345', '#r=12a4', '#q=1234']) assert.equal(hashToCode(bad), null);
  assert.equal(hashToCode(codeToHash('9999')), '9999');
  assert.ok(validCode('0000') && !validCode('abcd'));
});

test('親は1人でもすぐ遊べる。子は数字でもリンクでも入れて、同じ部屋の合言葉を知る', async () => {
  const r = new Room(1);
  await pass(1000);
  assert.equal(r.host.party.state, 'open');
  assert.ok(r.host.party.frame > 40);
  const start = Date.now();
  const a = r.join('a');
  const b = r.join('b');
  while (b.party.state !== 'connected' || a.party.state !== 'connected') await pass(20);
  assert.ok(Date.now() - start < 1500, `${Date.now() - start}ms`);
  r.join('c');
  await pass(3000);
  r.check('3人');
  for (const g of r.guests) assert.deepEqual([g.party.key, g.party.digits], [r.host.party.key, r.host.party.digits]);
  assert.deepEqual(a.log, ['waiting', 'connecting', 'connected']);
  assert.deepEqual(a.party.peers.map((p) => p.name).sort(), ['a', 'b', 'c', '親']);
  assert.equal(a.party.route, 'direct');
  assert.equal(r.host.party.peers.filter((p) => p.route === 'direct').length, 3);
  const full = r.join('d');
  await pass(3000);
  assert.deepEqual([full.party.state, full.party.reason, full.party.message], ['failed', 'full', '満員です(4人まで)']);
});

test('版違い、部屋がない、待ち合わせの場が落ちている、回線がつながらない、は別の理由になる', async () => {
  const r = new Room(2);
  await pass(1000);
  const old = r.join('x', { build: '0' });
  const lost = new Person('y', () => ({ ...r.common('y'), host: false, code: '0000' }));
  await pass(2000);
  assert.equal(old.party.reason, 'build');
  await pass(10000);
  assert.deepEqual([lost.party.state, lost.party.reason], ['failed', 'nohost']);
  r.w.blocked = true;
  const ice = r.join('z');
  await pass(45000);
  assert.deepEqual([ice.party.state, ice.party.reason], ['failed', 'ice']);
  r.w.blocked = false;
  await pass(15000);
  assert.equal(ice.party.state, 'connected', ice.log.join(' → '));
  const w2 = new World(9);
  w2.down = true;
  const off = new Person('q', () => ({ ...r.common('q'), makeMeet: (o) => new FakeMeet(w2, o) as unknown as Meet, host: false, code: '1111' }));
  const offHost = new Person('q2', () => ({ ...r.common('q'), makeMeet: (o) => new FakeMeet(w2, o) as unknown as Meet, host: true }));
  await pass(16000);
  assert.equal(off.party.reason, 'signal');
  assert.deepEqual([offHost.party.state, offHost.party.reason, offHost.party.ready], ['open', 'signal', true]);
});

test('数字4桁がよその部屋と重なったら、別の数字にする', async () => {
  const r = new Room(3);
  await pass(500);
  const first = r.host.party.digits;
  // 同じ世界に、同じ数字の部屋を作ろうとする
  const other = new Person('host2', (p) => ({ ...r.common('親2'), host: true, code: p.memory.room?.key }));
  (other.party as any).meets.forEach((m: any) => m.close());
  other.kill();
  other.memory.room!.digits = first;
  other.memory.room!.host = false;
  other.load();
  await pass(1000);
  assert.notEqual(other.party.digits, first);
  assert.equal(r.host.party.digits, first);
  const g = new Person('g', () => ({ ...r.common('g'), host: false, code: other.party.digits }));
  await pass(2000);
  assert.equal(g.party.world.men[0].name, '親2');
});

test('親の画面が消えると「親が戻るのを待っています」。戻ると続きから。親が部屋を閉じると closed', async () => {
  const r = new Room(4);
  await pass(500);
  const [a] = [r.join('a'), r.join('b'), r.join('c')];
  await pass(4000);
  r.host.awake = false;
  await pass(5000);
  assert.deepEqual([a.party.state, a.party.reason, a.party.message], ['lost', 'host', '親が戻るのを待っています']);
  r.host.awake = true;
  await pass(4000);
  r.check('戻った');
  // 親のページが読み込み直された
  const f = r.host.party.frame;
  r.host.kill();
  await pass(3000);
  assert.equal(a.party.state, 'lost');
  r.host.load();
  await pass(9000);
  r.check('親の読み込み直し');
  assert.ok(r.host.party.frame > f, `${r.host.party.frame} ${f}`);
  // 親が消えたまま
  r.host.kill();
  await pass(20000);
  assert.deepEqual([a.party.state, a.party.reason], ['lost', 'host']);
  r.host.load();
  await pass(12000);
  r.check('長く消えていた親');
  r.host.party.leave();
  await pass(1000);
  assert.deepEqual([a.party.state, a.party.reason], ['failed', 'closed']);
  assert.ok(a.party.ready, '最後の盤面は残る');
  assert.equal(a.memory.room, undefined, '閉じた部屋を覚えていない(題名に「戻る」を出さない)');
});

test('子が出ると席が空き、ほかの人が入れる。外された人は戻れない', async () => {
  const r = new Room(5);
  await pass(500);
  const [a, b] = [r.join('a'), r.join('b'), r.join('c')];
  await pass(3000);
  const seat = b.party.seat;
  b.party.leave();
  await pass(500);
  assert.equal(b.party.state, 'idle');
  assert.equal(r.host.party.world.men[seat as number].who, 0);
  r.guests.splice(1, 1);
  const d = r.join('d');
  await pass(3000);
  assert.equal(d.party.seat, seat);
  r.check('入れ替わり');
  r.host.party.kick(a.party.seat as 1);
  await pass(500);
  assert.equal(a.party.reason, 'kicked');
  a.kill();
  a.load();
  await pass(3000);
  assert.equal(a.party.reason, 'kicked');
});

test('でたらめな順で、読み込み直し・断線・手紙の紛失が起きても、落ち着けば全員つながって一致する', async () => {
  for (let seed = 1; seed <= 14; seed++) {
    const r = new Room(100 + seed);
    const { rnd } = r.w;
    r.w.loss = seed % 3 === 0 ? 0.25 : 0;
    await pass(rnd() * 600);
    for (const n of ['a', 'b', 'c']) {
      r.join(n);
      if (rnd() < 0.5) await pass(rnd() * 1500);
    }
    const did: string[] = [];
    for (let i = 0; i < 6; i++) {
      await pass(rnd() * 5000);
      const g = r.guests[Math.floor(rnd() * 3)];
      const k = Math.floor(rnd() * 5);
      did.push(String(k));
      if (k === 0) {
        g.kill();
        await pass(rnd() * 3000);
        g.load();
      } else if (k === 1) {
        r.host.kill();
        await pass(rnd() * 3000);
        r.host.load();
      } else if (k === 2) for (const w of r.w.wires) rnd() < 0.6 && w.break();
      else if (k === 3) {
        g.awake = false;
        setTimeout(() => (g.awake = true), rnd() * 8000);
      } else {
        r.w.down = true;
        setTimeout(() => (r.w.down = false), rnd() * 6000);
      }
    }
    r.w.loss = 0;
    await pass(28000);
    r.check(`種${seed}(${did.join('')})`);
    for (const p of [r.host, ...r.guests]) p.kill();
    await pass(200);
  }
});

test('LocalParty は Party と同じ形で使える', () => {
  let t = 0;
  const p = new LocalParty<Toy>({ sim: toySim, init: () => toyWorld(1), me: { name: 'ひとり' }, now: () => t });
  p.start();
  for (let i = 0; i < 60; i++) {
    t += 1000 / 60;
    p.tick(1);
  }
  const q: Pick<Party<Toy>, 'state' | 'reason' | 'message' | 'ready' | 'world' | 'prev' | 'frame' | 'ahead' | 'alpha' | 'seat' | 'peers' | 'route' | 'rtt' | 'digits' | 'key' | 'host' | 'tick' | 'start' | 'leave' | 'order' | 'send' | 'setMe' | 'kick'> = p;
  assert.deepEqual([q.frame, q.seat, q.state, q.world.men[0].name, q.peers.length], [60, 0, 'open', 'ひとり', 1]);
  p.leave();
});

test('細い道だけ(実時間): 本物の MQTT を通して4人が一致する。後から直接の道に乗り換える', async () => {
  const srv = await startServers();
  const w = new World(50);
  w.blocked = true;
  const make = (host: boolean, name: string, code?: string) => (): PartyOptions<Toy> => ({
    sim: toySim, build: '1', host, code, me: { name, look }, init: () => toyWorld(3), server: srv.peer, brokers: [srv.mqtt], makeWire: () => new FakeWire(w) as unknown as Wire,
  });
  const h = new Person('h', make(true, '親'));
  const until = async (what: string, ok: () => boolean, ms: number): Promise<void> => {
    const end = Date.now() + ms;
    while (!ok()) {
      if (Date.now() > end) assert.fail(`時間切れ: ${what} ${list.map((g) => g.log.join('→') + ' ' + g.party.route)}`);
      await new Promise((go) => setTimeout(go, 20));
    }
  };
  const list: Person[] = [];
  try {
    await until('親', () => (h.party as any).meets.every((m: Meet) => m.up), 4000);
    for (const n of ['a', 'b', 'c']) list.push(new Person(n, make(false, n, n === 'a' ? h.party.digits : h.party.key)));
    await until('細い道でつながる', () => list.every((g) => g.party.state === 'connected' && g.party.route === 'mqtt'), 10000);
    await new Promise((go) => setTimeout(go, 5000));
    const same = (): number => {
      let n = 0;
      for (const g of list) for (const [f, v] of g.hashes) if (h.hashes.has(f) && ++n) assert.equal(v, h.hashes.get(f));
      return n;
    };
    const n1 = same();
    assert.ok(n1 > 30, `${n1}`);
    assert.ok(h.party.world.men.every((m) => m.who === 1));
    console.log(`  細い道: 先読み ${list.map((g) => g.party.ahead)} 遅れ ${list.map((g) => (g.party.core as any).delay)} 往復 ${list.map((g) => g.party.rtt)}ms、照合 ${n1} 回一致`);
    w.blocked = false;
    await until('直接の道に乗り換える', () => list.every((g) => g.party.route === 'direct'), 25000);
    const log = list.map((g) => g.log.slice());
    await new Promise((go) => setTimeout(go, 2000));
    assert.ok(same() > n1);
    assert.ok(h.party.world.men.every((m) => m.who === 1), `乗り換えで留守になった ${h.party.world.log}`);
    assert.ok(log.every((l) => l[l.length - 1] === 'connected' && !l.includes('lost/net')), log.join(' / '));
    assert.ok(list.every((g) => g.party.core!.totals.desyncs === 0));
  } finally {
    for (const p of [h, ...list]) {
      clearInterval((p as any).timer);
      p.party.leave();
    }
    srv.stop();
  }
});
