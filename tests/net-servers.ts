// 通信の試験用: 待ち合わせのサーバー(PeerJS と MQTT)を手元で立てる。
// PeerServer は止める手段を持たないので、別プロセスで動かし、終わったら消す。
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import { fileURLToPath } from 'node:url';
import { spawn } from 'node:child_process';

export interface Servers {
  peer: string;
  mqtt: string;
  stop(): void;
}

const self = fileURLToPath(import.meta.url);
const portOf = (s: { address(): unknown }): number => (s.address() as AddressInfo).port;

if (process.argv[1] === self) {
  // 試験の側が途中で落ちても、このプロセスが残らないように
  process.stdin.on('end', () => process.exit()).resume();
  const { PeerServer } = await import('peer');
  const { Aedes } = await import('aedes');
  const { createWebSocketStream, WebSocketServer } = await import('ws');
  const options = JSON.parse(process.argv[2]);
  const peer = await new Promise<{ address(): unknown }>((ok) => PeerServer({ host: '127.0.0.1', port: 0, ...options }, ok));
  const broker = await Aedes.createBroker();
  const web = http.createServer();
  // MQTT の規約どおり、サブプロトコル mqtt で受ける
  new WebSocketServer({ server: web, handleProtocols: (p) => (p.has('mqtt') ? 'mqtt' : false) }).on('connection', (ws, req) => {
    broker.handle(createWebSocketStream(ws), req);
  });
  await new Promise<void>((ok) => web.listen(options.mqttPort ?? 0, '127.0.0.1', ok));
  console.log(JSON.stringify([portOf(peer), portOf(web)]));
}

/** 別プロセスで立てる。options は PeerServer の設定(と mqttPort) */
export function startServers(options: object = {}): Promise<Servers> {
  const child = spawn(process.execPath, [self, JSON.stringify(options)], { stdio: ['pipe', 'pipe', 'inherit'] });
  return new Promise((ok, ng) => {
    child.once('error', ng);
    child.once('exit', (code) => ng(new Error(`試験用サーバーが終了した(${code})`)));
    child.stdout.once('data', (d) => {
      const [peer, mqtt] = JSON.parse(String(d));
      ok({ peer: `ws://127.0.0.1:${peer}`, mqtt: `ws://127.0.0.1:${mqtt}`, stop: () => child.kill('SIGKILL') });
    });
  });
}
