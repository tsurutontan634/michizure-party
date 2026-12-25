// 指(とキーボード・マウス)を、1フレームぶんの入力の整数に直す。
// 押せる物(ボタンの絵)は、描くたびに hits へ登録し直す。指を離したとき、まだその上にいれば押したことにする。
import { holdOn, pickBits, touchBits } from '../core/pad.ts';
import { BTN } from '../core/types.ts';
import type { Ctl } from '../stalls/index.ts';
import { stickBits, zoneOf } from './controls.ts';
import type { Stick } from './controls.ts';
import type { Stage } from './stage.ts';

export interface Hit {
  key: string;
  x: number;
  y: number;
  w: number;
  h: number;
  /** true なら盤面の座標、false なら画面の座標(CSS px) */
  onBoard: boolean;
  go(): void;
}
interface Finger {
  x: number;
  y: number;
  /** 触れ始めに乗っていた物 */
  hit: Hit | null;
  /** 盤面の上で触れ始めたか */
  board: boolean;
  stick: Stick | null;
}
const KEYS: Record<string, number> = {
  ArrowLeft: BTN.LEFT, KeyA: BTN.LEFT, ArrowRight: BTN.RIGHT, KeyD: BTN.RIGHT, ArrowUp: BTN.UP, KeyW: BTN.UP, ArrowDown: BTN.DOWN, KeyS: BTN.DOWN,
  Space: BTN.A, KeyZ: BTN.A, KeyK: BTN.A, Enter: BTN.A, KeyX: BTN.B, KeyJ: BTN.B, ShiftLeft: BTN.B,
};

export class Touch {
  /** いま効く操作。null なら、ボタンの絵だけが押せる */
  ctl: Ctl | null = null;
  /** 盤面の指を、ゲームへ渡すか */
  live = false;
  hits: Hit[] = [];
  /** 指がゲームの外の物に触れるたびに呼ぶ(音を起こす、画面を消さない、など) */
  onAny: (() => void) | null = null;
  private readonly st: Stage;
  private readonly fingers = new Map<number, Finger>();
  private keys = 0;
  /** 押してすぐ離した分も、次の1手で必ず1回効かせる */
  private tapped = 0;
  private lastX = 0;
  private lastY = 0;
  private tapAt = false;
  private picks: number[] = [];
  /** 番号を出したあと、休む手数 */
  private rest = 0;
  /** 盤面が進まないまま、番号が待っている秒 */
  private wait = 0;
  /** 触れた回数。放し忘れの保険が、触れ直した指まで消さないため */
  private downs = 0;

  constructor(st: Stage) {
    this.st = st;
    const el = st.root;
    el.addEventListener('pointerdown', (e) => {
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      try {
        el.setPointerCapture(e.pointerId);
      } catch {
        // 取り消された直後の指など
      }
      this.down(e.pointerId, e.clientX, e.clientY);
    });
    el.addEventListener('pointermove', (e) => this.move(e.pointerId, e.clientX, e.clientY));
    el.addEventListener('pointerup', (e) => this.up(e.pointerId, true));
    for (const ev of ['pointercancel', 'lostpointercapture'] as const) el.addEventListener(ev, (e) => this.up(e.pointerId, false));
    // 引っぱって更新・拡大・長押しの選択を止める。document に付けた物は passive になるので、要素に付ける
    for (const ev of ['touchstart', 'touchmove'] as const) el.addEventListener(ev, (e) => e.cancelable && e.preventDefault(), { passive: false });
    for (const ev of ['gesturestart', 'contextmenu', 'selectstart', 'dragstart']) document.addEventListener(ev, (e) => !(e.target instanceof HTMLInputElement) && e.preventDefault(), { passive: false });
    // 保険: 画面に指が1本も無いと分かったら、必ず全部放す
    for (const ev of ['touchend', 'touchcancel'] as const) el.addEventListener(ev, (e) => {
        if (e.touches.length) return;
        const n = this.downs;
        setTimeout(() => n === this.downs && this.drop(), 0);
      });
    addEventListener('blur', () => this.drop());
    addEventListener('pagehide', () => this.drop());
    document.addEventListener('visibilitychange', () => document.hidden && this.drop());
    addEventListener('keydown', (e) => {
      if (e.repeat || e.target instanceof HTMLInputElement || e.target instanceof HTMLButtonElement) return;
      const b = KEYS[e.code];
      if (!b) return;
      e.preventDefault();
      this.keys |= b;
      this.tapped |= b;
      this.onAny?.();
    });
    addEventListener('keyup', (e) => (this.keys &= ~(KEYS[e.code] ?? 0)));
  }

  private find(x: number, y: number): Hit | null {
    for (let i = this.hits.length - 1; i >= 0; i--) if (this.over(this.hits[i], x, y)) return this.hits[i];
    return null;
  }
  private over(h: Hit, x: number, y: number): boolean {
    const q = h.onBoard ? this.st.toBoard(x, y) : { x, y };
    return q.x >= h.x && q.y >= h.y && q.x < h.x + h.w && q.y < h.y + h.h;
  }
  private bits(f: Finger): number {
    if (f.hit || !this.ctl) return 0;
    const z = zoneOf(this.ctl, f.x, f.y, this.st.areas, this.st.b);
    if (z !== 'stick') return z;
    f.stick ??= { x0: f.x, y0: f.y, x: f.x, y: f.y };
    f.stick.x = f.x;
    f.stick.y = f.y;
    // 引っぱりすぎたら、中心がついてくる(向きを変えるとき、指を大きく戻さなくてよい)
    const dx = f.x - f.stick.x0;
    const dy = f.y - f.stick.y0;
    const d = Math.hypot(dx, dy);
    if (d > 46) (f.stick.x0 += (dx / d) * (d - 46)), (f.stick.y0 += (dy / d) * (d - 46));
    return stickBits(f.stick);
  }
  private onBoard(x: number, y: number): boolean {
    const q = this.st.toBoard(x, y);
    return q.x >= 0 && q.y >= 0 && q.x < 540 && q.y < 600;
  }
  private down(id: number, x: number, y: number): void {
    const f: Finger = { x, y, hit: this.find(x, y), board: this.onBoard(x, y), stick: null };
    this.fingers.set(id, f);
    this.downs++;
    if (!f.hit) {
      this.tapped |= this.bits(f);
      if (this.live && f.board) (this.tapAt = true), this.place(f);
    }
    this.onAny?.();
  }
  private move(id: number, x: number, y: number): void {
    const f = this.fingers.get(id);
    if (!f) return;
    const was = this.bits(f);
    f.x = x;
    f.y = y;
    this.tapped |= this.bits(f) & ~was;
    if (this.live && f.board && !f.hit) this.place(f);
  }
  private up(id: number, ok: boolean): void {
    const f = this.fingers.get(id);
    if (!f) return;
    this.fingers.delete(id);
    if (!ok || !f.hit) return;
    const now = this.find(f.x, f.y);
    if (now && now.key === f.hit.key) now.go();
  }
  private place(f: Finger): void {
    const q = this.st.toBoard(f.x, f.y);
    this.lastX = q.x;
    this.lastY = q.y;
  }
  private drop(): void {
    this.fingers.clear();
    this.keys = 0;
  }
  /** 一覧の番号を、ゲームへ送る */
  pick(n: number): void {
    this.picks.push(n);
  }
  /** 指が乗っているボタンの絵(沈めて描くため)。描いている途中(hits を登録し直す前)に読まれるので、触れたときの場所で見る */
  get pressing(): string {
    for (const f of this.fingers.values()) if (f.hit && this.over(f.hit, f.x, f.y)) return f.hit.key;
    return '';
  }
  get stick(): Stick | null {
    for (const f of this.fingers.values()) if (f.stick) return f.stick;
    return null;
  }
  /** 今押しているボタン(絵を光らせるため。何度読んでもよい) */
  get held(): number {
    let w = this.keys;
    for (const f of this.fingers.values()) w |= this.bits(f);
    return w;
  }
  /** 1コマに1回だけ読む。返す整数を、そのまま通信に乗せる。乗せたら sent を呼ぶ */
  read(): number {
    let w = (this.ctl ? this.held : this.keys) | this.tapped;
    this.tapped = 0;
    if (w & BTN.LEFT && w & BTN.RIGHT) w &= ~(BTN.LEFT | BTN.RIGHT);
    let on = this.tapAt;
    this.tapAt = false;
    if (this.live) for (const f of this.fingers.values()) if (f.board && !f.hit) on = true;
    w = (w & 63) | touchBits(this.lastX, this.lastY, on);
    if (this.picks.length && !this.rest) w = holdOn(w) | pickBits(this.picks[0]);
    return w;
  }
  /**
   * 読んだ入力で、盤面が k 手進んだ(0=次に持ち越し)。番号は、ちょうど1手にだけ乗せる。
   * 何コマも出し続けると、1コマに2手進む端末(省電力の iPhone は1秒30コマ)で、1回押しただけなのに何度も押したことになる
   */
  sent(k: number, dt: number): void {
    if (k <= 0) {
      this.wait += dt;
      if (this.wait > 1) this.picks = []; // 通信が止まっていた。戻ったあとに暴発させない
      return;
    }
    this.wait = 0;
    if (this.rest) this.rest = Math.max(0, this.rest - k);
    else if (this.picks.length) this.picks.shift(), (this.rest = 2); // 続けて同じ番号を押した分が、1回に見えないように
  }
  clear(): void {
    this.drop();
    this.picks = [];
    this.rest = this.wait = 0;
    this.tapped = 0;
    this.tapAt = false;
  }
}
