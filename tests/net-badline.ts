// 悪い回線のまね。2つのブラウザの間に UDP の中継を置き、本物の WebRTC の包みを遅らせ、欠けさせ、断ち切る。
//
// 相手の候補(IPとポート)を受け取ったページは、それを front() で得た中継の口に差し替えてから使う。
// 甲が「乙の口」に送った包みは、中継が「甲の口」から乙へ送る。だから2人とも、相手は中継の口にいると思っている。
import dgram from 'node:dgram';

export class BadLine {
  /** 片道の遅れ(ミリ秒)と、ゆらぎ・欠ける確率。ゆらぎが大きいと順番も入れ替わる */
  delay = 0;
  jitter = 0;
  loss = 0;
  /** 完全に断線している */
  cut = false;
  passed = 0;
  dropped = 0;
  private closed = false;
  private readonly fronts = new Map<string, Promise<dgram.Socket>>();
  /** これより前に作った口は、もう通らない(回線を切り替えて、IP が変わったときのまね) */
  private readonly dead = new Set<string>();

  async front(ip: string, port: number): Promise<{ ip: string; port: number }> {
    return { ip, port: (await this.socket(ip, port)).address().port };
  }
  moveAway(): void {
    for (const k of this.fronts.keys()) this.dead.add(k);
  }

  private socket(ip: string, port: number): Promise<dgram.Socket> {
    const key = `${ip}:${port}`;
    let s = this.fronts.get(key);
    if (!s) {
      s = new Promise((ok) => {
        const sock = dgram.createSocket('udp4');
        sock.on('message', (msg, from) => void this.pass(msg, from.address, from.port, ip, port));
        sock.on('error', () => {});
        sock.bind(0, () => ok(sock));
      });
      this.fronts.set(key, s);
    }
    return s;
  }
  private async pass(msg: Buffer, fromIp: string, fromPort: number, ip: string, port: number): Promise<void> {
    if (this.cut || this.dead.has(`${ip}:${port}`) || this.dead.has(`${fromIp}:${fromPort}`) || Math.random() < this.loss) {
      this.dropped++;
      return;
    }
    this.passed++;
    const out = await this.socket(fromIp, fromPort);
    setTimeout(() => !this.closed && out.send(msg, port, ip, () => {}), this.delay + this.jitter * Math.random());
  }
  async close(): Promise<void> {
    this.closed = true;
    for (const s of this.fronts.values()) (await s).close();
  }
}
