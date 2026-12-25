// 待ち合わせの試験。本物の PeerServer と MQTT ブローカー(aedes)を手元で動かして確かめる。
import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { startServers } from './net-servers.ts';
import type { Servers } from './net-servers.ts';
import { Meet, topicOf } from '../src/net/signal.ts';
import type { Letter, MeetOptions } from '../src/net/signal.ts';
import { Mqtt, sha256 } from '../src/net/mqtt.ts';

let srv: Servers;
before(async () => {
  srv = await startServers({ alive_timeout: 7000 });
});
after(() => srv.stop());

const sleep = (ms: number): Promise<void> => new Promise((ok) => setTimeout(ok, ms));
async function until(what: string, ok: () => boolean, ms = 5000): Promise<void> {
  const end = Date.now() + ms;
  while (!ok()) {
    if (Date.now() > end) assert.fail(`時間切れ: ${what}`);
    await sleep(10);
  }
}

class Seat {
  meet: Meet;
  got: Letter[] = [];
  taken = 0;
  absent = 0;
  constructor(room: string, me: string, o: Partial<MeetOptions> = {}) {
    this.meet = new Meet({ room, me, host: me === 'h', token: 'token-' + me, server: srv.peer, brokers: [], ...o });
    this.meet.onLetter = (m) => this.got.push(m);
    this.meet.onTaken = () => this.taken++;
    this.meet.onAbsent = () => this.absent++;
  }
}
let codes = 0;
const newCode = (): string => String(++codes).padStart(4, '0');

test('親は1人、子は何人でも。手紙は、あて先の人だけに届く', async () => {
  const code = newCode();
  const h = new Seat(code, 'h');
  const list = ['a', 'b', 'c', 'd'].map((n) => new Seat(code, n));
  await until('全員登録', () => h.meet.up && list.every((s) => s.meet.up));
  list.forEach((s, i) => s.meet.send('h', 'hi', { n: i }));
  await until('親に全部届く', () => h.got.length === 4);
  assert.deepEqual(h.got.map((m) => m.from).sort(), ['a', 'b', 'c', 'd']);
  h.meet.send('b', 'offer', { sdp: 'あ\r\nい' });
  await until('b に届く', () => list[1].got.length === 1);
  assert.equal(list[1].got[0].sdp, 'あ\r\nい');
  await sleep(200);
  assert.deepEqual(list.map((s) => s.got.length), [0, 1, 0, 0]);
  // 同じ合言葉で、別の人が親になろうとした
  const x = new Seat(code, 'h', { token: 'other' });
  await until('使用中と分かる', () => x.taken > 0);
  assert.equal(x.meet.up, false);
  for (const s of [h, x, ...list]) s.meet.close();
});

test('親が読み込み直しても、同じ鍵なら、前の接続が残っていても名前を取り戻せる', async () => {
  const code = newCode();
  const h = new Seat(code, 'h');
  const b = new Seat(code, 'b');
  await until('登録', () => h.meet.up && b.meet.up);
  const h2 = new Seat(code, 'h');
  await until('h2 が登録', () => h2.meet.up, 4000);
  b.meet.send('h', 'hi');
  await until('手紙は新しい方に届く', () => h2.got.length === 1);
  assert.equal(h.got.length, 0);
  // 古い接続が後から閉じても、新しい方は追い出されない
  h.meet.close();
  await sleep(300);
  b.meet.send('h', 'hi');
  await until('まだ届く', () => h2.got.length === 2);
  h2.meet.close();
  b.meet.close();
});

test('親がいないと分かる(EXPIRE)', async () => {
  const a = new Seat(newCode(), 'a');
  await until('登録', () => a.meet.up);
  a.meet.send('h', 'hi');
  await until('届かなかった知らせ', () => a.absent > 0, 8000);
  a.meet.close();
});

test('合図(HEARTBEAT)を送り続けるので、サーバーに切られない', async () => {
  const code = newCode();
  const a = new Seat(code, 'a');
  await until('登録', () => a.meet.up);
  let changes = 0;
  a.meet.onChange = () => changes++;
  await sleep(9000); // このサーバーは合図が7秒ないと切る
  assert.equal(changes, 0);
  assert.equal(a.meet.up, true);
  a.meet.close();
});

test('サーバーが落ちても、戻ればつなぎ直す', async () => {
  const own = await startServers();
  const port = Number(new URL(own.peer).port);
  const a = new Seat('8888', 'a', { server: own.peer });
  await until('登録', () => a.meet.up);
  own.stop();
  await until('切れたと分かる', () => !a.meet.up);
  const again = await startServers({ port });
  await until('つなぎ直した', () => a.meet.up, 8000);
  again.stop();
  a.meet.close();
});

test('本命につながらない子とも、予備の MQTT で出会える。同じ手紙は1回だけ', async () => {
  const dead = { server: 'ws://127.0.0.1:9', brokers: ['ws://127.0.0.1:9', srv.mqtt] };
  const h = new Seat('4321', 'h', { brokers: [srv.mqtt] }); // 親は、本命につながっていても、しばらくすると予備でも待つ
  const a = new Seat('4321', 'a', dead);
  const b = new Seat('4321', 'b', { brokers: [srv.mqtt] });
  const other = new Seat('4322', 'x', dead);
  await sleep(5000);
  assert.equal(a.meet.up, false);
  b.meet.widen();
  await until('予備で登録', () => a.meet.up && other.meet.up);
  await sleep(500);
  a.meet.send('h', 'offer', { sdp: 'x'.repeat(5000) + '鮭' });
  await until('手紙が届く', () => h.got.length === 1);
  assert.equal(h.got[0].sdp, 'x'.repeat(5000) + '鮭');
  h.meet.send('a', 'answer', { sdp: 'y' });
  await until('返事が届く', () => a.got.length === 1);
  for (let i = 0; i < 20; i++) b.meet.send('h', 'n', { i });
  await sleep(500);
  assert.deepEqual(h.got.slice(1).map((m) => m.i).sort((x, y) => x - y), Array.from({ length: 20 }, (_, i) => i));
  assert.equal(other.got.length + b.got.length, 0);
  for (const s of [h, a, b, other]) s.meet.close();
});

test('予備の路だけのときも、同じ数字の部屋が2つできない', async () => {
  const only = { server: 'ws://127.0.0.1:9', brokers: [srv.mqtt] };
  const h = new Seat('5555', 'h', only);
  h.meet.widen();
  await until('登録', () => h.meet.up);
  const x = new Seat('5555', 'h', { ...only, token: 'other' });
  x.meet.widen();
  await until('使用中と分かる', () => x.taken > 0);
  assert.equal(h.taken, 0);
  h.meet.close();
  x.meet.close();
});

test('MQTT: 大きい包み、まとめて届く包み、切断の知らせ', async () => {
  const topic = 'mz1/test';
  const [a, b] = [new Mqtt(srv.mqtt, topic, 'mz1a'), new Mqtt(srv.mqtt, topic, 'mz1b')];
  const got: Uint8Array[] = [];
  b.onMessage = (d) => got.push(d);
  await until('接続', () => a.up && b.up);
  const sizes = [0, 1, 100, 118, 119, 127, 128, 16000, 16384, 70000];
  for (const n of sizes) a.publish(topic, new Uint8Array(n).fill(n & 255));
  await until('全部届く', () => got.length === sizes.length);
  assert.deepEqual(got.map((d) => d.length), sizes);
  for (const d of got) assert.ok(d.every((v) => v === (d.length & 255)));
  const states: boolean[] = [];
  b.onState = (up) => states.push(up);
  b.close();
  b.close();
  assert.deepEqual(states, [false]);
  a.close();
});

test('話題の名前から合言葉は読めない。SHA-256 は標準と同じ値', () => {
  assert.match(topicOf('3a0f'), /^mz4\/[0-9a-f]{40}$/);
  assert.notEqual(topicOf('3a0f'), topicOf('3a0e'));
  for (const s of ['', 'abc', 'ミチヅレ'.repeat(40), 'x'.repeat(55), 'x'.repeat(56), 'x'.repeat(64)]) assert.equal(sha256(s), createHash('sha256').update(s).digest('hex'));
});
