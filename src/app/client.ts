// 画面側の中心。通信(Party)が進める盤面を受け取り、描いて、鳴らして、指を渡す。盤面は書き換えない。
import { bake, bakedAlive, forgetBaked, lostNo, pattern, resetPen } from '../art/ink.ts';
import { createParts } from '../art/parts.ts';
import { callout, loadFonts, logo, panel, stamp, text, wipe, wrapText } from '../art/ui.ts';
import { audio } from '../audio/index.ts';
import { clamp, lerp, smooth } from '../core/dmath.ts';
import { BH, BTN, BW } from '../core/types.ts';
import type { Seat, View } from '../core/types.ts';
import { CHOOSE_MAX, COUNT, TIE_MAX, WIPE_END, WIPE_MID, director, newWorld, readyAt } from '../game/director.ts';
import { PICK, awake, seated } from '../game/world.ts';
import type { World } from '../game/world.ts';
import { LocalParty, Party, savedRoom } from '../net/party.ts';
import { recall, write } from '../net/token.ts';
import { STALLS, stallOf } from '../stalls/index.ts';
import { PAL, banner, clearPops, fade, fair, hero, pop, seatCol, snd } from '../stalls/kit.ts';
import { MENU, drawControls } from './controls.ts';
import { Demo } from './demo.ts';
import { drawLevel, firmer } from './keep.ts';
import { prefs, savePrefs } from './prefs.ts';
import { drawQr, qr } from './qr.ts';
import * as scenes from './scenes.ts';
import type { App } from './scenes.ts';
import { askDigits, askMe, closeSheet, sheet, sheetOpen, tell, toggle, button as htmlButton } from './sheet.ts';
import { Stage } from './stage.ts';
import { waits } from './sure.ts';
import { hideTitle, showTitle } from './title.ts';
import { Touch } from './touch.ts';
import type { Hit } from './touch.ts';
import { Ui } from './ui.ts';

declare const __DEV__: boolean;
export const BUILD = '__MZ_BUILD__';
type Room = Party<World> | LocalParty<World>;

export class Client {
  readonly st = new Stage();
  readonly touch = new Touch(this.st);
  readonly ui = new Ui(this.touch);
  readonly under = new Ui(this.touch);
  room: Room | null = null;
  solo = false;
  readonly v: View;
  private c!: CanvasRenderingContext2D;
  private u!: CanvasRenderingContext2D;
  /** 描いたコマの数と、作り置きの絵を念入りに確かめるコマ */
  private drawn = 0;
  private deepAt = 30;
  private lostAt = -9999;
  private shownAt = 0;
  private darkAt = 0;
  private trips = 0;
  private errs = 0;
  private last = 0;
  private shakeAt = 0;
  private sceneNo = -1;
  private demo: Demo | null = null;
  /** 幕の進み。0=開いている */
  private curtain = 0;
  /** この端末だけに重ねる大きなQR */
  private bigQr = false;
  private qrOf = '';
  private qrM: boolean[][] = [];
  private lock: { release(): Promise<void> } | null = null;
  /** 入ろうとした部屋 */
  private code = '';
  private slow = 0;
  private hiddenAt = 0;
  private said = '';
  /** 試験用: 屋台の並び */
  readonly stalls = STALLS.map((d) => d.id);
  /** 試験用: 自動で進めない */
  manual = false;

  constructor() {
    this.openCanvas();
    this.v = {
      c: this.c, w: BW, h: BH, px: 1, me: -1, loud: true, bots: [true, true, true, true], time: 0, dt: 1 / 60, a: 1, parts: createParts(), names: ['タビ', 'ミチ', 'ヅレ', 'ナサケ'],
      looks: [0, 1, 2, 3].map(() => ({ hat: 0, color: 0 })), shake: (n) => (this.shakeAt = Math.max(this.shakeAt, n)),
    };
    this.touch.onAny = () => void this.awake();
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) this.hiddenAt = Date.now();
      else {
        if (Date.now() - this.hiddenAt > 10000 || !bakedAlive(true)) forgetBaked(); // 裏へ回っている間に、作り置きの絵が空になる機種がある
        this.shownAt = performance.now();
        this.deepAt = this.drawn + 3;
        void this.awake();
      }
    });
    addEventListener('click', () => void this.awake(), { capture: true });
    void loadFonts();
    const frame = (t: number): void => {
      requestAnimationFrame(frame);
      if (!this.manual) this.frame(t);
    };
    requestAnimationFrame(frame);
  }
  /** 描く先を開く。GPU の立て直しで中身が消えたら、知らせが来る(来ないブラウザもあるので、draw でも見張る) */
  private openCanvas(): void {
    const soft = drawLevel() > 1;
    const open = (cv: HTMLCanvasElement): CanvasRenderingContext2D => {
      cv.addEventListener('contextlost', () => (this.darkAt ||= performance.now()));
      cv.addEventListener('contextrestored', () => {
        this.darkAt = 0;
        this.lostPictures();
      });
      return cv.getContext('2d', { alpha: false, willReadFrequently: soft })!;
    };
    this.c = open(this.st.board);
    this.u = open(this.st.under);
  }
  /** 描いた絵が、ブラウザに消された。作り置きを捨てて描き直す。くり返す機械では、GPU に頼らない描き方へ替える */
  private lostPictures(): void {
    forgetBaked();
    this.deepAt = this.drawn + 24;
    const now = performance.now();
    // 続けて来た知らせは、同じ1回のできごと。裏から戻った直後に消えているのは、機械のせいではない
    if (now - this.lostAt < 1500 || now - this.shownAt < 3000) return;
    this.lostAt = now;
    if (firmer() && drawLevel() > 1) this.renew();
  }
  private renew(): void {
    this.st.renew();
    this.darkAt = 0;
    this.openCanvas();
    this.v.c = this.c;
    forgetBaked();
  }
  /** 1コマ描く。途中でつまずいても、描きかけの絵を見せたままにしない */
  private paint(): void {
    // 描く先が消えたまま戻ってこないなら、取りかえる
    if (this.darkAt && performance.now() - this.darkAt > 1200) {
      firmer(2);
      this.renew();
    }
    if (this.darkAt) return;
    this.drawn++;
    // 作り置きの絵が残っているかを見張る。場面が替わったあとは、念入りに
    const deep = this.drawn === this.deepAt;
    if ((deep || this.drawn % 12 === 0) && !bakedAlive(deep)) this.lostPictures();
    for (let go = 0; go < 2; go++) {
      try {
        this.draw();
        this.trips = 0;
        return;
      } catch (e) {
        if (this.errs++ < 6) console.error(e);
        // 筆の状態と切り抜きの積み残しを、まとめて捨てる
        resetPen();
        for (const cv of [this.st.board, this.st.under]) cv.width = cv.width;
        if (go === 0) forgetBaked();
      }
    }
    // 描き直しても駄目なら、その回は静かな1枚を出しておく
    if (++this.trips === 40 && firmer(2)) this.renew();
    this.c.fillStyle = this.u.fillStyle = '#1d1a36';
    this.c.fillRect(0, 0, this.st.board.width, this.st.board.height);
    this.u.fillRect(0, 0, this.st.under.width, this.st.under.height);
  }
  /** 画面が勝手に消えないようにする。裏へ回ると外れるので、操作のたびに頼み直す */
  private async awake(): Promise<void> {
    if (this.lock || !this.room || document.visibilityState !== 'visible') return;
    try {
      const l = await (navigator as any).wakeLock?.request('screen');
      if (!l) return;
      this.lock = l;
      l.addEventListener('release', () => (this.lock = null));
    } catch {
      this.lock = null; // 断られることがある(電池が少ないなど)。次の操作でまた頼む
    }
  }

  // ───────── 部屋 ─────────
  private get me(): { name: string; look: { hat: number; color: number } } {
    return { name: prefs.name, look: { hat: prefs.hat, color: 0 } };
  }
  private seed(): number {
    if (__DEV__ && (window as any).mzSeed) return (window as any).mzSeed;
    return crypto.getRandomValues(new Uint32Array(1))[0] >>> 1;
  }
  /** 部屋をつくる。code を渡すと、前の部屋を開き直す */
  host(code?: string): void {
    this.enter(new Party<World>({ sim: director, host: true, code, build: BUILD, me: this.me, init: () => newWorld(this.seed(), prefs.name, this.me.look), fx: this.fx, wait: this.wait }));
    this.bigQr = !code;
  }
  join(code: string): void {
    this.code = code;
    this.enter(new Party<World>({ sim: director, host: false, code, build: BUILD, me: this.me, init: () => newWorld(1), fx: this.fx, wait: this.wait }));
  }
  /** 1人でためす(通信なし) */
  practice(): void {
    const now = __DEV__ ? { now: () => (window as any).mzNow ?? performance.now() } : {}; // 試験では、時計を早送りできる
    this.enter(new LocalParty<World>({ sim: director, init: () => newWorld(this.seed(), prefs.name, this.me.look), me: this.me, fx: this.fx, ...now }), true);
  }
  private enter(p: Room, solo = false): void {
    this.leave(true);
    hideTitle();
    this.solo = solo;
    this.room = p;
    this.v.loud = p.host;
    this.said = '';
    p.start();
    void this.awake();
  }
  /** 部屋を出て、題名へ */
  leave(silent = false): void {
    const p = this.room;
    // 閉じた部屋を、題名の「戻る」に出さない
    if (p && ['closed', 'kicked'].includes(p.reason)) void recall().then((m) => m.room?.key === p.key && (delete m.room, write(m)));
    p?.leave();
    this.room = null;
    this.bigQr = false;
    this.sceneNo = -1;
    this.demo = null;
    this.touch.clear();
    this.v.parts.clear();
    clearPops();
    closeSheet();
    this.st.center(false);
    if (!silent) void this.lock?.release().catch(() => {});
    if (!silent) this.title(null, p?.reason === 'closed' || p?.reason === 'kicked');
    if (!silent) this.syncUrl();
  }
  title(code: string | null = null, gone = false): void {
    this.v.loud = true;
    audio.music('title');
    showTitle(this, code, gone ? null : savedRoom());
  }
  /** 住所の欄にも、いまの部屋を出しておく。読み込み直しても、別のブラウザで開き直しても、同じ部屋へ入れる */
  private shown = '';
  private syncUrl(): void {
    const k = this.room && !this.solo ? this.room.key || this.room.digits : '';
    if (k === this.shown) return;
    this.shown = k;
    const u = new URLSearchParams(location.search);
    u.delete('r');
    if (k) u.set('r', k);
    const q = String(u); // u.size は、iOS 16 の Safari に無い
    try {
      history.replaceState(null, '', location.pathname + (q && '?' + q));
    } catch {
      // ファイルとして開いたときなど
    }
  }
  get url(): string {
    const k = this.room?.key || this.room?.digits || '';
    // LINE の中のブラウザで開いたとき、外のブラウザへ移してもらう印を付けておく
    return `${location.origin}${location.pathname}?r=${k}&openExternalBrowser=1`;
  }

  // ───────── 出来事 ─────────
  /** 先読みの間違いで鳴らすと困るもの(勝ち負けの発表など)は、確かになってから */
  private wait = (n: string, a?: number): boolean => waits(n, a, this.v.me);
  private fx = (n: string, x = 0, y = 0, a = 0, b = 0): void => {
    const w = this.room?.world;
    if (!w) return;
    const v = this.v;
    this.sync(w);
    if (n.startsWith('sys_') || n.startsWith('ui_') || n.startsWith('yard_')) return this.sys(w, n, x, y, a, b);
    const s = w.scene;
    if (s.t === 'play') stallOf(s.id)?.onFx?.(v, n, x, y, a, b);
  };
  private sys(w: World, n: string, x: number, y: number, a: number, b: number): void {
    const v = this.v;
    const mine = { who: a };
    switch (n) {
      case 'sys_join': case 'sys_back': return snd(v, 'ui_join');
      case 'sys_leave': case 'sys_away': return snd(v, 'ui_leave');
      case 'sys_start': return snd(v, 'drum_roll');
      case 'sys_count': return snd(v, 'count');
      case 'sys_go': return snd(v, 'count_go');
      case 'sys_stop': return snd(v, 'whistle');
      case 'sys_rank': return snd(v, 'drum_roll');
      case 'sys_card': return snd(v, 'ui_ok');
      case 'sys_tie': return snd(v, 'drum_roll');
      case 'sys_final':
        snd(v, 'fanfare');
        for (let i = 0; i < 5; i++) v.parts.emit('confetti', 90 + i * 90, 120);
        return;
      case 'yard_hop': return snd(v, a === 0 || a === 1 ? 'jump0' : 'jump1', x, { ...mine, rate: [1.12, 1, 0.94, 1.05][a] });
      case 'yard_land': return v.parts.emit('land', x, y, 0.5);
      case 'yard_step':
        snd(v, 'headstep', x, mine);
        v.parts.emit('dust', x, y);
        if (b === v.me) pop(v, 'むぎゅ', x, y - 20, { size: 22 });
        return;
      case 'yard_kick': return snd(v, 'spring', x, { ...mine, vol: 0.6 });
      case 'yard_ball': return snd(v, 'land', x, { vol: 0.5 });
      default:
        // ui_ok など。押した人の端末でだけ鳴らす
        if (n.startsWith('ui_')) snd(v, n, BW / 2, a === v.me ? mine : { vol: 0.5 });
    }
    void w;
  }
  /** 描くための道具(名前・見た目・自分の席)を、盤面に合わせる */
  private sync(w: World): void {
    const v = this.v;
    const net = this.room?.seat ?? -1;
    v.me = (net < 0 ? -1 : (w.at[net] ?? -1)) as View['me'];
    v.names = w.seats.map((s) => s.name);
    v.looks = w.seats.map((s) => s.look);
    v.bots = w.seats.map((s) => s.on !== 1 || s.away > 0);
  }

  // ───────── 1コマ ─────────
  frame(now: number): void {
    const dt = clamp((now - this.last) / 1000, 0, 0.1);
    this.last = now;
    const t0 = performance.now();
    this.v.time += dt;
    this.v.dt = dt;
    this.shakeAt = Math.max(0, this.shakeAt - dt * 34);
    const p = this.room;
    if (p) {
      const s = p.ready ? p.world.scene : null;
      const d = s?.t === 'play' ? stallOf(s.id) : undefined;
      const over = this.bigQr || sheetOpen();
      const inGame = s?.t === 'play' && s.who.includes(this.v.me);
      this.touch.ctl = over ? null : s?.t === 'lobby' ? 'move' : inGame ? d!.ctl : null;
      this.touch.live = !over && !!inGame && d!.ctl === 'touch';
      const head = (): number => (p.core as unknown as { head?: number } | null)?.head ?? 0; // 自分の入力を何手ぶん決めたか
      const h0 = head();
      p.tick(this.touch.read());
      this.touch.sent(head() - h0, dt);
    }
    this.v.parts.update(dt);
    this.paint();
    // 描くのが遅い端末では、細かさを下げる
    const ms = performance.now() - t0;
    this.slow = clamp(this.slow + (ms > 14 ? 1 : -0.25), 0, 200);
    if (this.slow > 90 && this.st.coarser()) this.slow = 0;
  }

  draw(): void {
    const { st, c, v, touch } = this;
    this.ui.begin(v.time);
    this.under.begin(v.time);
    touch.hits = [];
    const k = st.k * st.dpr;
    v.c = c;
    v.px = k;
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.globalAlpha = 1;
    c.globalCompositeOperation = 'source-over';
    // 何かが描けなかったときも、前のコマの残りが積もらないように、毎回まっさらにする
    c.fillStyle = '#1d1a36';
    c.fillRect(0, 0, st.board.width, st.board.height);
    const q = this.shakeAt > 0.2 ? this.shakeAt * k : 0;
    c.setTransform(k, 0, 0, k, q * Math.sin(v.time * 91), q * 0.7 * Math.cos(v.time * 77));
    c.lineCap = 'butt';
    this.curtain = 0;
    const p = this.room;
    if (!p) this.drawTitle();
    else if (!p.ready) this.drawWaiting(p);
    else {
      this.sync(p.world);
      this.drawWorld(p);
    }
    c.setTransform(1, 0, 0, 1, 0, 0);
    this.drawUnder();
    this.watch();
  }

  private app(p: Room): App {
    return {
      ui: this.ui, v: this.v, w: p.world, prev: p.prev, me: this.v.me, host: p.host, solo: this.solo, digits: p.digits, demo: this.demo, wide: this.st.wide,
      seat: (i) => this.askSeat(p, i),
      pick: (n) => {
        audio.sfx('ui_ok', { vol: 0.6 });
        this.touch.pick(n);
      },
      open: (what) => this.open(what),
    };
  }
  private drawWorld(p: Room): void {
    const { v } = this;
    const w = p.world;
    const s = w.scene;
    v.a = p.alpha;
    if (w.n !== this.sceneNo) this.newScene(w);
    const ps = p.prev.scene;
    const same = p.prev.n === w.n && ps.t === s.t;
    const a = this.app(p);
    switch (s.t) {
      case 'lobby': scenes.lobby(a, s, same ? (ps as typeof s) : s); break;
      case 'list': scenes.list(a, s); break;
      case 'how':
        this.demo?.tick(v.dt);
        scenes.how(a, s);
        break;
      case 'result': scenes.result(a, s); break;
      case 'choose': scenes.choose(a, s, s.got < 0 ? CHOOSE_MAX : 1); break;
      case 'tie': scenes.tie(a, s, TIE_MAX); break;
      case 'final': scenes.final(a, s); break;
      default: {
        const d = stallOf(s.id)!;
        d.draw(v, s.m, same ? (ps as typeof s).m : s.m);
        if (s.ph === 'play' && s.who.includes(v.me)) for (const t of d.taps?.(s.m, v.me) ?? []) this.ui.hit('tap' + t.key, t.x, t.y, t.w, t.h, () => this.touch.pick(t.pick));
        if (s.ph === 'count') this.countIn(s.k + v.a);
        else if (s.ph === 'play' && s.k < 40) this.go(s.k + v.a);
        else if (s.ph === 'end') banner(v, 'そこまで!', s.k, 60, { y: 250 });
      }
    }
    // 幕は画面全体を覆う。盤面と、その外の2枚の紙に、同じ絵を続けて描く
    if (w.wipe) {
      const k = clamp(w.wipe.k + v.a - 1, 0, WIPE_END);
      this.curtain = k < WIPE_MID ? k / WIPE_MID : 1 + clamp((k - WIPE_MID - 4) / (WIPE_END - WIPE_MID - 4), 0, 1);
      const { st, c } = this;
      c.save();
      c.scale(1 / st.k, 1 / st.k);
      c.translate(-st.b.x, -st.b.y);
      wipe(c, this.curtain, { w: st.w, h: st.h });
      c.restore();
    }
    // 待ち合わせの場所につながっていない間は、だれも入れない。親だけが気づける
    if (s.t === 'lobby' && p.host && p.reason === 'signal' && !this.bigQr) {
      panel(this.c, 14, 342, 512, 42, { kind: 'dark', r: 12 });
      text(this.c, p.message, 270, 364, { size: 18, align: 'center', base: 'middle', color: PAL.goldL, weight: 800, max: 484 });
    }
    if (this.bigQr) this.drawQrPanel(p);
    if (p.state === 'lost') this.notice(p.message || '通信が途切れました。つなぎ直しています');
  }
  private countIn(k: number): void {
    const n = 3 - Math.floor(k / COUNT);
    const c = this.c;
    c.save();
    c.translate(BW / 2, 250);
    c.scale(3, 3);
    callout(c, n, (k % COUNT) / COUNT, 0, 0);
    c.restore();
  }
  private go(k: number): void {
    const c = this.c;
    const z = 0.7 + 0.3 * smooth(clamp(k / 8, 0, 1));
    c.save();
    c.translate(BW / 2, 250);
    c.scale(z, z);
    text(c, 'はじめ!', 0, 0, { size: 64, font: 'head', align: 'center', base: 'middle', color: PAL.goldL, stroke: PAL.ink, strokeW: 9, alpha: clamp((40 - k) / 14, 0, 1) });
    c.restore();
  }
  /** 場面が替わった */
  private newScene(w: World): void {
    this.sceneNo = w.n;
    this.deepAt = this.drawn + 24;
    this.v.parts.clear();
    clearPops();
    const s = w.scene;
    this.demo = s.t === 'how' ? new Demo(s.id, this.v.me, seated(w), this.v.names, this.v.looks) : null;
    if (s.t !== 'lobby') this.bigQr = false;
    // 下のボタンを使わない画面では、盤面を真ん中へ(指でさわる屋台は、親指が届きやすい)
    this.st.center(s.t === 'list' || s.t === 'choose' || s.t === 'tie' || s.t === 'final' || (s.t === 'play' && stallOf(s.id)?.ctl === 'touch'));
    audio.music(this.v.loud ? musicOf(w) : null);
  }

  // ───────── 盤面の外 ─────────
  /** 前に描いた「盤面の外」と同じなら、描き直さない(紙が広いので、毎コマ描くと機械が熱くなる) */
  private underOf = '';
  private underHits: Hit[] = [];
  private drawUnder(): void {
    const { u, st, touch } = this;
    const p = this.room;
    const s = p?.ready ? p.world.scene : null;
    const hot = s?.t === 'play' && s.ph === 'play' ? (stallOf(s.id)?.hot?.(s.m, this.v.me) ?? 0) : 0;
    const moving = this.curtain > 0 || hot > 0 || s?.t === 'how' || s?.t === 'result';
    const k3 = touch.stick;
    const is = [st.no, lostNo, s ? p!.world.n : -1, s?.t, s?.t === 'play' ? s.ph : '', this.v.me, touch.held, k3 ? [k3.x0, k3.y0, k3.x, k3.y] : '', touch.pressing, sheetOpen()].join('|');
    if (!moving && is === this.underOf && this.drawn % 30) {
      touch.hits.push(...this.underHits);
      return;
    }
    this.underOf = moving ? '' : is;
    const from = touch.hits.length;
    const k = st.under.width / st.w;
    this.mat(k);
    u.setTransform(k, 0, 0, k, 0, 0);
    const b = st.b;
    // 盤面のふち
    u.fillStyle = PAL.woodX;
    if (st.wide) u.fillRect(b.x - 5, 0, b.w + 10, st.h);
    else {
      u.fillRect(0, b.y + b.h, st.w, 5);
      if (b.y > 8) u.fillRect(0, b.y - 5, st.w, 5);
    }
    if (p?.ready) this.drawPads(p, hot);
    this.underHits = touch.hits.slice(from);
    if (this.curtain) {
      wipe(u, this.curtain, { w: st.w, h: st.h });
      touch.hits = [];
      this.underHits = [];
    }
  }
  /** 盤面の外の地。藍に麻の葉。紙と同じ画素の数で1回だけ描き、そのまま写す */
  private matOf = '';
  private matCv: HTMLCanvasElement | null = null;
  private mat(k: number): void {
    const { u, st } = this;
    const { width: w, height: h } = st.under;
    const key = `${st.no} ${lostNo}`;
    if (key !== this.matOf || !this.matCv) {
      this.matOf = key;
      if (this.matCv) this.matCv.width = this.matCv.height = 0;
      this.matCv = bake(w, h, 1, (c) => {
        c.scale(k, k);
        c.fillStyle = '#1d1a36';
        c.fillRect(0, 0, st.w + 1, st.h + 1);
        c.fillStyle = pattern(c, 'asanoha', fade(PAL.paperL, 0.045), 1.4);
        c.fillRect(0, 0, st.w + 1, st.h + 1);
      });
    }
    u.setTransform(1, 0, 0, 1, 0, 0);
    u.globalAlpha = 1;
    u.globalCompositeOperation = 'source-over';
    u.fillStyle = '#1d1a36';
    u.fillRect(0, 0, w, h);
    u.drawImage(this.matCv, 0, 0);
  }
  private drawPads(p: Room, hot: number): void {
    const { u, st, v } = this;
    const w = p.world;
    const s = w.scene;
    const look = { seat: v.me, t: v.time };
    if (s.t === 'lobby') drawControls(u, st.areas, { ctl: 'move', how: '' }, { ...look, word: this.touch.held, stick: this.touch.stick });
    else if (s.t === 'play' && s.who.includes(v.me)) {
      const d = stallOf(s.id)!;
      drawControls(u, st.areas, { ctl: d.ctl, how: d.how, btn: d.btnOf?.(s.m, v.me) ?? d.btn }, { ...look, word: this.touch.held, stick: this.touch.stick, hot });
    }
    else if (s.t === 'play' && v.me >= 0) {
      // 遊んでいる途中で入った人
      const a = st.areas[0];
      wrapText(u, 'つぎの屋台から、いっしょに遊べます', a.w - 24, 17, { weight: 800 }).forEach((t, i) => text(u, t, a.x + a.w / 2, a.y + a.h / 2 + i * 26, { size: 17, weight: 800, align: 'center', base: 'middle', color: PAL.goldL, max: a.w - 24 }));
    }
    else if (s.t === 'how' && this.demo) drawControls(u, st.areas, { ctl: this.demo.d.ctl, how: '', btn: this.demo.btn }, { ...look, word: this.demo.word });
    else if (s.t === 'result') {
      const did = v.me >= 0 && !!s.ready[v.me];
      if (s.k > readyAt(s)) {
        const a = st.areas[st.wide ? 1 : 0];
        const bw = Math.min(280, a.w - 24);
        this.under.button(u, 'next', did ? 'みんなを待つ' : 'つぎへ', a.x + (a.w - bw) / 2, a.y + a.h / 2 - 34, bw, 62, did || v.me < 0 ? null : () => this.app(p).pick(PICK.START), { screen: true, color: PAL.michi, dark: PAL.michiD, size: did ? 19 : 25, hot: !did, done: did });
      }
    }
    // 設定(小さく。遊んでいる間も押せる)
    if (s.t !== 'lobby') {
      const a = st.areas[0];
      this.under.button(u, 'menu', '≡', a.x + MENU.x, a.y + MENU.y, MENU.w, MENU.h, () => this.open('menu'), { screen: true, size: 19 });
    }
    // 道連れ札は、本人にだけ見せておく
    const tie = w.cup && s.t === 'play' && v.me >= 0 ? w.cup.tie[v.me] : -1;
    if (tie >= 0 && w.cup!.no === w.cup!.n - 1) {
      const a = st.areas[0];
      text(u, `道連れ: ${v.names[tie]}`, a.x + a.w / 2, a.y + (st.wide ? 22 : 20), { size: 14, align: 'center', base: 'middle', color: seatCol(tie).light, weight: 800, max: a.w - 110 });
    }
  }
  /** 題名の絵。屋台の前に4人 */
  private drawTitle(): void {
    const { v, c, st } = this;
    v.a = 1;
    fair(v, 0.12);
    logo(c, BW / 2 - 8, 128, 410, { t: v.time });
    stamp(c, '縁日', 452, 206, 66, { k: 1, angle: 0.12 });
    text(c, 'スマホを持ち寄る、2〜4人の対戦', BW / 2, 278, { size: 25, align: 'center', base: 'middle', color: PAL.goldL, stroke: PAL.ink, strokeW: 5, weight: 800, max: 510 });
    const y = st.wide ? 480 : 440;
    for (let i = 0; i < 4; i++) {
      const hop = Math.max(0, Math.sin(v.time * 3.4 - i * 0.75)) * 26;
      hero(v, i, 96 + i * 116, y - hop, { act: hop > 3 ? 'cheer' : 'idle', mood: 'happy', scale: 2.3, t: v.time + i * 0.4, face: i < 2 ? 1 : -1 });
    }
  }
  /** つながるのを待つ間 */
  private drawWaiting(p: Room): void {
    const { v, c } = this;
    scenes.ground(v);
    const i = Math.floor(v.time * 1.5) % 4;
    hero(v, i, 270, 300, { act: 'run', vx: 3.4, face: 1, scale: 3 });
    const dots = '・'.repeat(1 + (Math.floor(v.time * 2.5) % 3));
    text(c, p.host ? '部屋をつくっています' : p.state === 'connecting' ? 'つないでいます' : `部屋${p.digits ? ' ' + p.digits : ''}をさがしています`, 270, 370, { size: 28, font: 'head', align: 'center', base: 'middle', color: PAL.paperL, max: 500 });
    text(c, dots, 270, 404, { size: 24, align: 'center', base: 'middle', color: PAL.goldL });
    if (p.message) {
      panel(c, 24, 436, 492, 60, { kind: 'dark', r: 14 });
      text(c, p.message, 270, 466, { size: 19, align: 'center', base: 'middle', color: PAL.paperL, weight: 800, max: 466 });
    }
    this.ui.button(c, 'quit', 'やめる', 190, 520, 160, 50, () => this.leave(), { size: 22 });
  }
  private notice(s: string): void {
    const c = this.c;
    c.fillStyle = fade(PAL.ink, 0.94);
    c.fillRect(0, 214, BW, 124);
    text(c, s, 270, 276, { size: 22, align: 'center', base: 'middle', color: PAL.paperL, weight: 800, max: 510 });
    text(c, 'そのまま待つと、続きから戻れます', 270, 310, { size: 18, align: 'center', base: 'middle', color: PAL.goldL, max: 510 });
  }
  private drawQrPanel(p: Room): void {
    const { c, v } = this;
    this.touch.hits = [];
    c.fillStyle = fade(PAL.nightX, 0.86);
    c.fillRect(0, 0, BW, BH);
    panel(c, 50, 16, 440, 568, { kind: 'paper', r: 22 });
    const cut = p.host && p.reason === 'signal';
    text(c, cut ? '電波がなく、まだ入れません' : 'カメラで読むと、すぐ入れる', 270, 48, { size: 27, font: 'head', align: 'center', base: 'middle', color: cut ? PAL.michiD : PAL.ink, max: 410 });
    const url = this.url;
    if ((p as Party<World>).key) {
      if (url !== this.qrOf) (this.qrOf = url), (this.qrM = qr(url));
      drawQr(c, this.qrM, 95, 76, 350);
    }
    text(c, '番号で入るなら', 104, 456, { size: 19, base: 'middle', color: PAL.inkL, weight: 800 });
    text(c, p.digits.split('').join(' ') || '…', 344, 457, { size: 44, font: 'head', align: 'center', base: 'middle', color: PAL.michi, max: 190 });
    const men = p.world.seats.filter((q) => q.on === 1).length;
    this.ui.button(c, 'share', 'リンクを送る', 82, 506, 176, 52, () => this.share(), { size: 21 });
    this.ui.button(c, 'close', men > 1 ? `とじる(${men}人いる)` : 'とじる', 282, 506, 176, 52, () => (this.bigQr = false), { color: PAL.michi, dark: PAL.michiD, size: 21 });
    void v;
  }
  private share(): void {
    const url = this.url;
    const data = { title: 'ミチヅレ縁日', text: `部屋 ${this.room?.digits ?? ''}`, url };
    const copy = (): void => {
      const bad = (): void => tell('このリンクを送ってください', url, [['とじる', '', () => {}]]);
      if (!navigator.clipboard) return bad(); // アプリの中のブラウザなど
      void navigator.clipboard.writeText(url).then(() => tell('リンクを写しました', 'LINE などに貼って送ってください。', [['とじる', '', () => {}]]), bad);
    };
    if (!navigator.share) return copy();
    navigator.share(data).catch((e) => {
      if (e?.name === 'AbortError' || e?.name === 'InvalidStateError') return; // 自分でやめた・もう開いている
      // 絵のボタンからでは開けない機種がある。本物のボタンで、もう一度押してもらう
      tell('リンクを送る', '', [['送る相手をえらぶ', 'red', () => void navigator.share(data).catch((e) => e?.name !== 'AbortError' && copy())], ['リンクを写す', '', copy], ['とじる', '', () => {}]]);
    });
  }

  // ───────── この端末だけの紙 ─────────
  open(what: 'qr' | 'menu' | 'me'): void {
    const p = this.room;
    if (!p) return;
    audio.sfx('ui_ok');
    if (what === 'qr') return void (this.bigQr = true);
    if (what === 'me') {
      const me = this.v.me;
      if (me >= 0) askMe(me as Seat, prefs.name, p.world.seats[me].look, (name, look) => (savePrefs({ name: name.trim(), hat: look.hat }), p.setMe({ name: name.trim() || this.v.names[me], look })));
      return;
    }
    const box = sheet('設定');
    box.append(
      toggle('音を出す', 'この端末の音ぜんぶ', prefs.sound, (on) => (savePrefs({ sound: on }), audio.enable(on))),
      toggle('曲と、みんなの音も出す', '同じ部屋では、1台だけにするときれいに聞こえる', this.v.loud, (on) => {
        this.v.loud = on;
        audio.music(on && p.ready ? musicOf(p.world) : null);
      }),
    );
    if (p.ready && p.world.scene.t !== 'lobby' && p.host) box.append(htmlButton('やめて待合室へ戻る', '', () => (closeSheet(), this.touch.pick(PICK.ABORT)), 'ui_back'));
    box.append(htmlButton(p.host && !this.solo ? '部屋を閉じる' : '部屋を出る', '', () => this.leave(), 'ui_back'), htmlButton('続ける', 'red', closeSheet));
  }
  /** 新しい版を取りに行く。ふつうに読み込み直すと、10分ほどは古い物が残っていることがある */
  private reload(): void {
    const u = new URLSearchParams(location.search);
    u.set('v', String(Date.now()));
    location.replace(location.pathname + '?' + u);
  }
  /** 親が、ほかの人の席を空ける。席をはずしたまま戻らない人や、知らない人のため */
  private askSeat(p: Room, i: number): void {
    if (!(p instanceof Party) || !p.host || !p.ready) return;
    const w = p.world;
    const net = w.at.indexOf(i);
    const q = w.seats[i];
    if (net <= 0 || q.on !== 1) return;
    audio.sfx('ui_ok');
    const go = (ban: boolean) => (): void => p.kick(net as Seat, ban);
    if (q.away) tell(q.name, '席をはずしています。戻ってこないなら、席を空けられます。あとで戻ってきたら、また入れます。', [['席を空ける', 'red', go(false)], ['このまま待つ', '', () => {}]]);
    else tell(q.name, 'この人を部屋から外しますか。同じスマホでは、もう入れなくなります。', [['やめておく', 'red', () => {}], ['部屋から外す', '', go(true)]]);
  }
  /** 入れなかった・部屋が閉じたときの知らせ */
  private watch(): void {
    const p = this.room;
    if (p) this.syncUrl();
    if (!p) return;
    if (p.state !== 'failed') {
      // 裏で探し続けていて、入れた。「入れませんでした」を残さない
      if (this.said) (this.said = ''), closeSheet();
      return;
    }
    if (this.said === p.reason) return;
    this.said = p.reason;
    const code = this.code;
    const again: [string, string, () => void][] = [];
    if (p.reason === 'build') again.push(['読み込み直す', 'red', () => this.reload()]);
    else if (p.reason === 'nohost' && code.length === 4) again.push(['番号を打ち直す', 'red', () => (this.leave(), askDigits((c) => this.join(c)))]);
    else if (!p.host && ['nohost', 'signal', 'ice', 'full'].includes(p.reason)) again.push(['もう一度ためす', 'red', () => this.join(code)]);
    const more = p.reason === 'build' ? '。それでも同じなら、部屋をつくった人が読み込み直してください' : '';
    const what = p.reason !== 'nohost' ? p.message + more : code.length === 4 ? `番号 ${code} の部屋が見つかりません。番号を確かめてください` : '部屋が見つかりません。部屋をつくった人が、ゲームの画面を開いているか確かめてください';
    tell(p.reason === 'closed' ? '部屋が閉じました' : '入れませんでした', what, [...again, ['題名へ戻る', again.length ? '' : 'red', () => this.leave()]]);
  }
}

/** 場面ごとの曲 */
function musicOf(w: World): string | null {
  const s = w.scene;
  switch (s.t) {
    case 'lobby': case 'list': return 'ennichi';
    case 'how': case 'choose': case 'tie': return 'keidai';
    case 'play': {
      const d = stallOf(s.id);
      return d?.music === undefined ? 'mini_fast' : d.music;
    }
    case 'result': return 'result';
    default: return 'ending';
  }
}
void BTN;
void awake;
void lerp;
