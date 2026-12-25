// 粒の効果。切った紙を撒いたように、平らな面と影だけで見せる。
// ・形は最初に大きな canvas(焼き場)へまとめて焼き、毎フレームは写すだけにする。塗りの多い粒が300あっても軽い。
// ・粒は最初に作った分を使い回す。遊んでいる途中で新しく作らないので、ごみ集めで引っかからない。
// ・薄くするだけの消え方は紙に見えない。煙は虫食いに、紙は裏返りながら、火の粉は縮んで消す。
import type { PartsApi } from '../core/types.ts';
import { PAL, SEAT_COL, brushOf, fade, mix, whenLost } from './ink.ts';
import { bow } from './ui.ts';

type Ctx = CanvasRenderingContext2D;
const TAU = Math.PI * 2;
const UP = -Math.PI / 2;
const MAX = 720; // 同時に出せる粒。超えたら古いものから使い回す

const clamp01 = (v: number): number => (v < 0 ? 0 : v > 1 ? 1 : v);
const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;
const smooth = (t: number): number => ((t = clamp01(t)), t * t * (3 - 2 * t));
const easeOut = (t: number): number => 1 - (1 - clamp01(t)) ** 3;
const outBack = (t: number, s: number): number => ((t = clamp01(t) - 1), 1 + t * t * ((s + 1) * t + s));

// ======== 粒 ========

/**
 * 自分で描く粒。(p.x, p.y) を原点に、p.rot と p.size を合わせた状態で呼ばれる。
 * 変えた変換と破線は戻すこと(色や線の太さは戻さなくてよい)
 */
export type PartDraw = (c: Ctx, p: Part) => void;
/** 自分で動かす粒。ふつうの速度の計算のかわりに呼ばれる */
export type PartMove = (p: Part, dt: number, k: PartKit) => void;

/** 1つの粒。k.add() や k.draw() で借りて、好きな値を書き足す。効果を抜けたあとも持ち続けないこと(使い回される) */
export interface Part {
  x: number;
  y: number;
  vx: number; // px/秒
  vy: number;
  g: number; // 重力 px/秒^2
  drag: number; // 空気抵抗。大きいほどすぐ止まる
  t: number; // 出てからの秒
  life: number;
  wait: number; // 出るまでの待ち時間
  rot: number;
  vr: number;
  size: number; // 1 で形の元の大きさ
  grow: number; // 消えるころの大きさの倍率
  pop: number; // ぱっと出るのにかける秒(少し行きすぎて戻る)
  out: number; // 消えるのにかける秒
  fade: boolean; // true なら薄くなって消える。false なら縮んで消える
  alpha: number;
  /** 紙の裏返り。vf が 0 でなければ、角度 flip を進めて横幅を縮め、裏を向いたら次のコマ(裏の絵)を使う */
  flip: number;
  vf: number;
  sway: number; // 横揺れの速さの幅 px/秒
  swayF: number;
  aim: boolean; // 進む向きへ向ける
  stretch: number; // 速いほど進む向きに伸びる
  floor: number; // この高さで跳ねる(使わないときは 1e9)
  bounce: number;
  frame: number;
  /** コマの進め方。0=固定 1=寿命で最後のコマまで 2=1秒に fps コマで繰り返す */
  anim: 0 | 1 | 2;
  fps: number;
  front: boolean; // キャラと地形の手前か
  top: boolean; // ほかの粒より手前に描く(顔など、煙に隠れては困るもの)
  ox: number; // 出た場所
  oy: number;
  a: number; // 効果ごとに自由に使う数
  b: number;
  c: number;
  d: number;
  e: number;
  color: string;
  // ここから下は中で使う
  id: number;
  spr: Sprite | null;
  fn: PartDraw | null;
  move: PartMove | null;
}

function blank(): Part {
  return {
    x: 0, y: 0, vx: 0, vy: 0, g: 0, drag: 0, t: 0, life: 1, wait: 0, rot: 0, vr: 0, size: 1, grow: 1, pop: 0, out: 0.1, fade: false, alpha: 1,
    flip: 0, vf: 0, sway: 0, swayF: 0, aim: false, stretch: 0, floor: 1e9, bounce: 0, frame: 0, anim: 0, fps: 12, front: true, top: false, ox: 0, oy: 0,
    a: 0, b: 0, c: 0, d: 0, e: 0, color: '', id: 0, spr: null, fn: null, move: null,
  };
}
function reset(p: Part): void {
  p.vx = p.vy = p.g = p.drag = p.t = p.wait = p.rot = p.vr = p.pop = 0;
  p.life = p.size = p.grow = p.alpha = 1;
  p.out = 0.1;
  p.fade = p.aim = false;
  p.flip = p.vf = p.sway = p.swayF = p.stretch = p.bounce = p.frame = 0;
  p.floor = 1e9;
  p.anim = 0;
  p.fps = 12;
  p.front = true;
  p.top = false;
  p.a = p.b = p.c = p.d = p.e = 0;
  p.color = '';
  p.spr = null;
  p.fn = p.move = null;
}

// ======== 形の焼き場 ========

/** 1つの形の4色。main=面 dark=影 light=光 deep=いちばん暗い所 */
export interface Tint {
  main: string;
  dark: string;
  light: string;
  deep: string;
}
export interface Shape {
  /** 中心から端まで(論理px)。はみ出した分は切れる */
  hw: number;
  hh: number;
  frames: number;
  /** 焼く細かさの倍率。ぼんやりした形は 0.5 で足りる(省略 1) */
  res?: number;
  /** 中心を原点にして f コマ目を描く。毎回同じ絵になること(乱数は使わない) */
  draw(g: Ctx, f: number, t: Tint): void;
}
interface Sprite {
  shape: Shape;
  tint: Tint;
  page: HTMLCanvasElement | null;
  k: number; // 焼いた細かさ(実px/論理px)
  cw: number; // 1コマの画素数
  ch: number;
  at: number[]; // コマごとの置き場所 x,y,x,y…
}

const shapes = new Map<string, Shape>();
/** 粒の形を足す。ミニゲームが固有の粒(寿司、金魚など)を出したいときに使う */
export function registerShape(name: string, s: Shape): void {
  shapes.set(name, s);
}
const tints = new Map<string, Tint>();
function tintOf(color: string): Tint {
  let t = tints.get(color);
  // 影は墨紫へ、光は紙の色へ寄せる(黒や白を混ぜるより、画面全体の色がそろう)
  if (!t) tints.set(color, (t = { main: color, dark: mix(color, PAL.ink, 0.3), light: mix(color, PAL.paperL, 0.5), deep: mix(color, PAL.ink, 0.62) }));
  return t;
}
/** 色の影と光を自分で決める(主役の色など) */
function setTint(color: string, dark: string, light: string, deep: string): void {
  tints.set(color, { main: color, dark, light, deep });
}

const PAGE = 2048;
const PAGE_H = 1024;
const sprites = new Map<Shape, Map<string, Sprite>>();
const all: Sprite[] = [];
let fresh: Sprite[] = []; // まだ焼いていないもの
let sorted = true;
let scale = 0; // 焼く細かさ(実px/論理px)
let page: HTMLCanvasElement | null = null;
let penX = 0;
let penY = 0;
let rowH = 0;

function sprite(name: string, color: string): Sprite {
  const shape = shapes.get(name) ?? shapes.get('dot')!;
  let m = sprites.get(shape);
  if (!m) sprites.set(shape, (m = new Map()));
  let s = m.get(color);
  if (!s) {
    s = { shape, tint: tintOf(color), page: null, k: 1, cw: 0, ch: 0, at: [] };
    m.set(color, s);
    all.push(s);
    fresh.push(s);
    sorted = false;
  }
  return s;
}
function bakeSprite(s: Sprite): void {
  const { hw, hh, frames } = s.shape;
  s.k = scale * (s.shape.res ?? 1);
  s.cw = Math.ceil(hw * 2 * s.k) + 2;
  s.ch = Math.ceil(hh * 2 * s.k) + 2;
  // コマを左から詰めて並べ、端まで来たら次の段へ。1つの形は必ず同じ紙におさめる
  const place = (): boolean => {
    s.at.length = 0;
    for (let f = 0; f < frames; f++) {
      if (penX + s.cw > PAGE) {
        penX = 0;
        penY += rowH;
        rowH = 0;
      }
      if (!page || penY + s.ch > page.height) return false;
      s.at.push(penX, penY);
      penX += s.cw;
      rowH = Math.max(rowH, s.ch);
    }
    return true;
  };
  if (!place()) {
    page = document.createElement('canvas');
    page.width = PAGE;
    page.height = Math.max(PAGE_H, s.ch * Math.ceil(frames / Math.max(1, Math.floor(PAGE / s.cw))));
    penX = penY = rowH = 0;
    place();
  }
  s.page = page;
  const g = brushOf(page!);
  for (let f = 0; f < frames; f++) {
    const x = s.at[f * 2];
    const y = s.at[f * 2 + 1];
    g.save();
    g.beginPath();
    g.rect(x, y, s.cw, s.ch);
    g.clip(); // 隣のコマを、くり抜きの塗りで消さないように
    g.translate(x + s.cw / 2, y + s.ch / 2);
    g.scale(s.k, s.k);
    g.lineCap = g.lineJoin = 'round';
    s.shape.draw(g, f, s.tint);
    g.restore();
  }
}
/** 焼いた粒を全部忘れて、次の描画から焼き直す */
function rebake(): void {
  page = null;
  for (const s of all) s.page = null;
  fresh = all.slice();
  sorted = false;
}
whenLost(rebake);
/** 必要な細かさに合わせて焼く。カメラの寄り引きくらいでは焼き直さない */
function prepare(need: number): void {
  if (!scale || need > scale * 1.35 || need < scale * 0.4) {
    scale = need <= 1.1 ? 1.25 : need <= 1.7 ? 2 : need <= 2.3 ? 2.5 : need <= 3.2 ? 3.25 : 4;
    rebake();
  }
  if (!fresh.length) return;
  if (!sorted) {
    // 背の高い順に並べると、すき間が減る(末尾から焼く)
    fresh.sort((p, q) => p.shape.hh * (p.shape.res ?? 1) - q.shape.hh * (q.shape.res ?? 1));
    sorted = true;
  }
  // まとめて焼くと画面が止まるので、1回の描画では 4ms まで。間に合わない形は、使うときにその場で焼く
  const t = performance.now();
  while (fresh.length && performance.now() - t < 4) {
    const s = fresh.pop()!;
    if (!s.page) bakeSprite(s);
  }
}
/** 粒の形を1つ、その場に描く(粒にしない飾りや、自分で描く粒の部品に) */
export function drawShape(c: Ctx, name: string, color: string, x: number, y: number, size = 1, rot = 0, frame = 0): void {
  const s = sprite(name, color);
  if (!scale) scale = 2.5;
  if (!s.page) bakeSprite(s);
  const i = (frame % s.shape.frames) * 2;
  const co = (Math.cos(rot) * size) / s.k;
  const si = (Math.sin(rot) * size) / s.k;
  c.save();
  c.transform(co, si, -si, co, x, y);
  c.drawImage(s.page!, s.at[i], s.at[i + 1], s.cw, s.ch, -s.cw / 2, -s.ch / 2, s.cw, s.ch);
  c.restore();
}

// ======== 効果を書くための道具 ========

export interface PartKit {
  /** 形 shape を色 color で1粒出す。形の名前は shapeNames() */
  add(shape: string, color: string, x: number, y: number, life: number): Part;
  /** 自分で描く粒を1つ出す(輪・線など) */
  draw(fn: PartDraw, x: number, y: number, life: number): Part;
  /** lo〜hi の乱数 */
  r(lo: number, hi: number): number;
  /** 1 か -1 */
  sign(): 1 | -1;
  /** 角度 ang(ラジアン。0=右 -π/2=上)へ速さ sp で飛ばす */
  shoot(p: Part, ang: number, sp: number): Part;
  /** 広がる輪。w は線の太さ */
  ring(x: number, y: number, r: number, color: string, life?: number, w?: number): Part;
  /** 一瞬だけ出るぎざぎざの光 */
  flash(x: number, y: number, r: number, color: string, life?: number): Part;
  /** ふわっと光る丸(灯りの暖かさ)。地形の後ろに出る */
  glow(x: number, y: number, r: number, color: string, life: number): Part;
  /** いま画面に映っている範囲(世界座標)。画面の外で起きたことを、縁に寄せて見せるのに使う */
  readonly view: { x0: number; y0: number; x1: number; y1: number };
  /** ほかの効果を重ねて出す */
  emit(name: string, x: number, y: number, a?: number, b?: number): void;
  /** 半径 r の中にいる、描き方が fn の粒のうち、出てから age 秒以内でいちばん新しいもの */
  find(fn: PartDraw, x: number, y: number, r: number, age?: number): Part | null;
  /** 描き方が fn の粒を、sec 秒以内に終わらせる */
  finish(fn: PartDraw, sec: number): void;
}
export type Spawn = (k: PartKit, x: number, y: number, a: number | undefined, b: number | undefined) => void;

const effects = new Map<string, Spawn>();
let cold: string[] = []; // まだ試し撃ちしていない効果
/**
 * 名前つきの効果を足す(同じ名前なら置き換える)。
 * 使う形をあらかじめ焼いておくため、最初の描画の前に、何も出さない試し撃ちで数回呼ばれる
 */
export function registerPart(name: string, spawn: Spawn): void {
  effects.set(name, spawn);
  cold.push(name);
}
/** 使える形の名前 */
export const shapeNames = (): string[] => [...shapes.keys()];
/** 使える効果の名前 */
export const partNames = (): string[] => [...effects.keys()];

const warned = new Set<string>();

export function createParts(): PartsApi {
  const list: Part[] = [];
  for (let i = 0; i < MAX; i++) list.push(blank());
  let n = 0; // list の先頭 n 個が生きている
  let nextId = 1;
  let busy = false; // update の最中か
  let dry = false; // 試し撃ちの最中か
  const spare = blank();
  const view = { x0: -1e6, y0: -1e6, x1: 1e6, y1: 1e6 };

  const take = (x: number, y: number, life: number): Part => {
    let p = spare;
    if (dry || (busy && n >= MAX)) {
      // 試し撃ちと、詰め直しの途中で満員のときは、出さずに捨てる
    } else {
      if (n >= MAX) {
        // いちばん古い粒を末尾へ回して使う
        p = list[0];
        list.copyWithin(0, 1, n);
        list[--n] = p;
      }
      p = list[n++];
    }
    reset(p);
    p.id = nextId++;
    p.x = p.ox = x;
    p.y = p.oy = y;
    p.life = life;
    return p;
  };
  const kit: PartKit = {
    add(shape, color, x, y, life) {
      const p = take(x, y, life);
      p.spr = sprite(shape, color);
      p.color = color;
      return p;
    },
    draw(fn, x, y, life) {
      const p = take(x, y, life);
      p.fn = fn;
      p.out = 0;
      return p;
    },
    r: (lo, hi) => lo + (hi - lo) * Math.random(),
    sign: () => (Math.random() < 0.5 ? 1 : -1),
    shoot(p, ang, sp) {
      p.vx = Math.cos(ang) * sp;
      p.vy = Math.sin(ang) * sp;
      return p;
    },
    ring(x, y, r, color, life = 0.32, w = 6) {
      const p = kit.draw(drawRing, x, y, life);
      p.a = r;
      p.b = w;
      p.c = 1; // 縦のつぶれ
      p.color = color;
      return p;
    },
    flash(x, y, r, color, life = 0.12) {
      const p = kit.add('flash', color, x, y, life);
      p.size = r / 30;
      p.pop = life * 0.45;
      p.out = life * 0.4;
      p.rot = Math.random() * TAU;
      return p;
    },
    glow(x, y, r, color, life) {
      const p = kit.add('glow', color, x, y, life);
      p.size = r / 32;
      p.pop = life * 0.2;
      p.out = life * 0.7;
      p.fade = true;
      p.front = false;
      return p;
    },
    view,
    emit(name, x, y, a, b) {
      const f = effects.get(name);
      if (f) f(kit, x, y, a, b);
      else if (!warned.has(name)) {
        warned.add(name);
        console.warn(`粒「${name}」は登録されていない`);
      }
    },
    find(fn, x, y, r, age = 1e9) {
      if (dry) return null;
      for (let i = n - 1; i >= 0; i--) {
        const p = list[i];
        if (p.fn === fn && p.t <= age && p.t < p.life && (p.x - x) * (p.x - x) + (p.y - y) * (p.y - y) < r * r) return p;
      }
      return null;
    },
    finish(fn, sec) {
      if (dry) return;
      for (let i = 0; i < n; i++) if (list[i].fn === fn) list[i].life = Math.min(list[i].life, list[i].t + sec);
    },
  };
  /** 効果を空撃ちして、使う形と色をぜんぶ焼き場へ並べる(遊んでいる途中で焼くと、その瞬間だけ重くなる) */
  const warm = (): void => {
    const names = cold;
    cold = [];
    dry = true;
    for (const name of names) for (let i = -1; i < 16; i++) effects.get(name)!(kit, 0, 0, i < 0 ? undefined : i, i < 0 ? undefined : i & 1);
    dry = false;
  };

  return {
    emit: kit.emit,
    update(dt) {
      if (!(dt > 0)) return;
      if (dt > 0.1) dt = 0.1; // 画面を離れて戻ったときに飛び散らない
      busy = true;
      let m = 0;
      // 動きの途中で新しい粒が生まれることがある(n が増える)。増えた分も同じ手順で前へ詰まる
      for (let i = 0; i < n; i++) {
        const p = list[i];
        if (p.wait > 0) p.wait -= dt;
        else {
          p.t += dt;
          if (p.t >= p.life) continue;
          if (p.move) p.move(p, dt, kit);
          else {
            if (p.drag) {
              const k = 1 / (1 + p.drag * dt);
              p.vx *= k;
              p.vy *= k;
            }
            p.vy += p.g * dt;
            p.x += (p.vx + (p.sway ? Math.sin(p.t * p.swayF + p.id) * p.sway : 0)) * dt;
            p.y += p.vy * dt;
            if (p.y > p.floor && p.vy > 0) {
              p.y = p.floor;
              p.vy *= -p.bounce;
              p.vx *= 0.6;
              p.vr *= 0.5;
              if (p.vy > -14) p.vy = p.g = p.vr = 0;
            }
            p.rot += p.vr * dt;
            p.flip += p.vf * dt;
          }
        }
        if (m !== i) {
          // 生きている粒の順番を保ったまま前へ詰める(重なり順がちらつかない)
          list[i] = list[m];
          list[m] = p;
        }
        m++;
      }
      n = m;
      busy = false;
    },
    draw(c, layer) {
      const m = c.getTransform();
      const need = Math.sqrt(m.a * m.a + m.b * m.b);
      if (cold.length) warm();
      prepare(need);
      const W = c.canvas.width;
      const H = c.canvas.height;
      if (m.b === 0 && m.a > 0) {
        view.x0 = -m.e / m.a;
        view.y0 = -m.f / m.d;
        view.x1 = (W - m.e) / m.a;
        view.y1 = (H - m.f) / m.d;
      }
      if (!n) return;
      const front = layer === 'front';
      const ga = c.globalAlpha;
      let alpha = ga;
      // 1周目でふつうの粒、top の粒があれば2周目で重ねる
      let end = n;
      for (let k = 0; k < end; k++) {
        const late = k >= n;
        const p = list[late ? k - n : k];
        if (p.front !== front || p.wait > 0) continue;
        if (p.top !== late) {
          end = n * 2;
          continue;
        }
        const u = p.t / p.life;
        // 現れるとき・育つとき・消えるときの大きさ
        let s = p.size * (1 + (p.grow - 1) * u);
        if (p.t < p.pop) s *= outBack(p.t / p.pop, 1.9);
        let al = ga * p.alpha;
        const rest = p.life - p.t;
        if (rest < p.out) {
          const q = rest / p.out;
          if (p.fade) al *= q;
          else s *= q * (2 - q);
        }
        if (s < 0.02 || al < 0.01) continue;
        const px = m.a * p.x + m.c * p.y + m.e;
        const py = m.b * p.x + m.d * p.y + m.f;
        let rot = p.rot;
        if (p.fn) {
          const co = Math.cos(rot) * s;
          const si = Math.sin(rot) * s;
          c.save();
          c.setTransform(m.a * co + m.c * si, m.b * co + m.d * si, m.c * co - m.a * si, m.d * co - m.b * si, px, py);
          c.globalAlpha = al;
          p.fn(c, p);
          c.restore();
          alpha = -1; // save の前の透け具合に戻っているので、次の粒で必ず設定し直す
          continue;
        }
        const q = p.spr!;
        if (!q.page) bakeSprite(q);
        const big = Math.max(q.shape.hw, q.shape.hh) * s * need * (1 + p.stretch * 3);
        if (px < -big || py < -big || px > W + big || py > H + big) continue;
        let sx = s;
        let sy = s;
        let f = p.frame;
        if (p.vf) {
          const w = Math.cos(p.flip);
          sx *= Math.abs(w) < 0.08 ? 0.08 : Math.abs(w);
          if (w < 0) f++;
        } else if (p.anim === 1) f = Math.min(q.shape.frames - 1, (u * q.shape.frames) | 0);
        else if (p.anim === 2) f = ((p.t * p.fps + p.id) | 0) % q.shape.frames;
        if (p.aim) rot += Math.atan2(p.vy, p.vx);
        if (p.stretch) {
          const v = Math.sqrt(p.vx * p.vx + p.vy * p.vy) * p.stretch * 0.01;
          sx *= 1 + v;
          sy *= 1 / (1 + v * 0.35);
        }
        const co = Math.cos(rot);
        const si = Math.sin(rot);
        c.setTransform((m.a * co + m.c * si) * sx, (m.b * co + m.d * si) * sx, (m.c * co - m.a * si) * sy, (m.d * co - m.b * si) * sy, px, py);
        if (al !== alpha) c.globalAlpha = alpha = al;
        f = (f % q.shape.frames) * 2;
        c.drawImage(q.page!, q.at[f], q.at[f + 1], q.cw, q.ch, -q.cw / 2 / q.k, -q.ch / 2 / q.k, q.cw / q.k, q.ch / q.k);
      }
      c.setTransform(m);
      c.globalAlpha = ga;
    },
    clear() {
      n = 0;
    },
  };
}

// ======== 色 ========

// 主役の色は、影と光を本人の絵とそろえる
for (const q of SEAT_COL) setTint(q.base, q.dark, q.light, q.deep);
setTint(PAL.gold, PAL.goldD, PAL.goldL, '#80430f');
setTint(PAL.red, PAL.redD, PAL.redL, PAL.michiX);
setTint(PAL.paperL, PAL.paperD, PAL.white, PAL.paperX);
setTint(PAL.rice, PAL.riceD, PAL.white, PAL.riceX);
setTint(PAL.wood, PAL.woodD, PAL.woodL, PAL.woodX);
setTint(PAL.stone, PAL.stoneD, PAL.stoneL, PAL.ink);
setTint(PAL.water, PAL.waterD, PAL.waterL, PAL.indigoD);
setTint(PAL.leaf, PAL.leafD, PAL.leafL, PAL.pine);
setTint(PAL.orange, PAL.michi, PAL.gold, PAL.redD);
// 明るい色の影は、墨を混ぜず1段濃い色にする(くすませない)
setTint(PAL.michiL, PAL.michi, '#ffd2b4', PAL.michiD);
setTint(PAL.zureL, PAL.zure, '#d3f7e6', PAL.zureD);
setTint(PAL.tabiL, PAL.tabi, '#fff6cf', PAL.tabiD);
setTint(PAL.nasakeL, PAL.nasake, '#f3e6ff', PAL.nasakeD);
setTint(PAL.goldL, PAL.gold, PAL.white, PAL.goldD);
setTint(PAL.waterL, PAL.water, PAL.white, PAL.waterD);
setTint(PAL.leafL, PAL.leaf, '#e0f2a8', PAL.leafD);
setTint(PAL.pink, '#ee7690', '#ffdbe1', PAL.umeD);
setTint(PAL.ume, PAL.umeD, PAL.umeL, PAL.michiX);
setTint(PAL.indigo, PAL.indigoD, PAL.indigoL, PAL.nightX);
setTint(PAL.indigoL, PAL.indigo, '#b9cdf3', PAL.indigoD);
setTint(PAL.lantern, PAL.orange, PAL.glow, PAL.michiD);
const DUST = '#ecd7b4';
setTint(DUST, '#c9a779', PAL.paperL, PAL.woodD);
const ASH = '#5d4c66';
setTint(ASH, '#3d2f49', '#8b7892', PAL.ink);
const LAVA = '#ff7a26';
setTint(LAVA, PAL.red, PAL.goldL, PAL.michiX);
const HERO = SEAT_COL.map((q) => q.base);
const HERO_L = SEAT_COL.map((q) => q.light);
/** 効果の引数を席の番号にそろえる。渡されなければ 0 */
const seatOf = (a: number | undefined): number => (a ?? 0) & 3;
// 主役がやられた煙。白い紙に、本人の色の影
const PUFF = ['#fffae6', '#fff3e8', '#f1fbf3', '#f9f3ff'] as const;
setTint(PUFF[0], '#ffd66b', PAL.white, PAL.tabiD);
setTint(PUFF[1], '#ffb08a', PAL.white, PAL.michiD);
setTint(PUFF[2], '#84dcc6', PAL.white, PAL.zureD);
setTint(PUFF[3], '#cfaef2', PAL.white, PAL.nasakeD);
const STEAM = '#f4ecf2';
setTint(STEAM, '#b9a9c4', PAL.white, PAL.inkL);

// ======== 形 ========

const poly = (g: Ctx, color: string, pts: readonly number[], dx = 0, dy = 0): void => {
  g.fillStyle = color;
  g.beginPath();
  for (let i = 0; i < pts.length; i += 2) g.lineTo(pts[i] + dx, pts[i + 1] + dy);
  g.closePath();
  g.fill();
};
const disc = (g: Ctx, color: string, x: number, y: number, r: number): void => {
  if (r <= 0) return;
  g.fillStyle = color;
  g.beginPath();
  g.arc(x, y, r, 0, TAU);
  g.fill();
};

registerShape('dot', { hw: 7, hh: 7, frames: 1, draw: (g, _f, t) => (disc(g, t.dark, 0, 0, 5), disc(g, t.main, -0.7, -0.9, 4), disc(g, t.light, -1.7, -2, 1.4)) });

// --- 煙。もくもくの固まりが、中から虫食いになって三日月になり、ちぎれて消える ---
const LUMPS = [
  [[0, 0, 9.4], [-7.6, -3, 6.4], [-1.6, -8, 6.8], [6.4, -5.2, 6.4], [8.2, 3, 5.8], [1.6, 7.6, 6.2], [-6.2, 5, 6]],
  [[0, 0, 9.6], [-7, -4.6, 6.6], [2.4, -8, 6.4], [8.2, -1.8, 6.2], [4.6, 6.4, 5.8], [-3.6, 7.2, 6], [-8.8, 1.8, 5]],
] as const;
const LATE = [0.35, 0.95, 0.6, 0.2, 0, 0.3, 0.75]; // 固まりごとの、消え始めの遅れ
const PUFF_N = 10;
function drawPuff(g: Ctx, f: number, t: Tint, v: 0 | 1): void {
  const q = f / (PUFF_N + 0.3);
  const lumps = (dx: number, dy: number, dr: number, color: string, lit: boolean): void => {
    g.fillStyle = color;
    g.beginPath();
    LUMPS[v].forEach(([x, y, r], i) => {
      if (lit && (i > 2 && i !== 6)) return;
      const w = r * (1 - smooth((q - 0.34 - LATE[i] * 0.26) / 0.44)) + dr;
      if (w <= 0) return;
      const sp = 1 + q * 0.5;
      g.moveTo(x * sp + dx + w, y * sp + dy);
      g.arc(x * sp + dx, y * sp + dy, w, 0, TAU);
    });
    g.fill();
  };
  lumps(0, 0, 0, t.dark, false);
  g.globalCompositeOperation = 'source-atop';
  lumps(-1.8, -2.3, -0.4, t.main, false);
  lumps(-2.6, -3.2, -3, t.light, true);
  // 右下から穴が開いて、三日月になってちぎれる
  g.globalCompositeOperation = 'destination-out';
  const h = smooth((q - 0.26) / 0.8);
  disc(g, '#000', lerp(7, 3.4, h) * (v ? 0.5 : 1), lerp(6, 3, h) * (v ? 1.2 : 1), h * 19);
}
registerShape('puff', { hw: 22, hh: 22, frames: PUFF_N, res: 0.8, draw: (g, f, t) => drawPuff(g, f, t, 0) });
registerShape('puff2', { hw: 22, hh: 22, frames: PUFF_N, res: 0.8, draw: (g, f, t) => drawPuff(g, f, t, 1) });

// --- 一瞬の光 ---
registerShape('flash', {
  hw: 36, hh: 36, frames: 1,
  draw(g, _f, t) {
    const R = [30, 21, 33, 19, 27, 34, 22, 29, 20, 32, 24];
    const star = (k: number, color: string): void => {
      g.fillStyle = color;
      g.beginPath();
      R.forEach((r, i) => {
        const a = (i / R.length) * TAU;
        const b = ((i + 0.5) / R.length) * TAU;
        g.lineTo(Math.cos(a) * r * k, Math.sin(a) * r * k);
        g.lineTo(Math.cos(b) * 13.5 * k, Math.sin(b) * 13.5 * k);
      });
      g.closePath();
      g.fill();
    };
    star(1, t.main);
    star(0.72, PAL.paperL);
  },
});
registerShape('glow', {
  hw: 32, hh: 32, frames: 1, res: 0.4,
  draw(g, _f, t) {
    const gr = g.createRadialGradient(0, 0, 2, 0, 0, 31);
    gr.addColorStop(0, fade(t.main, 0.62));
    gr.addColorStop(0.45, fade(t.main, 0.26));
    gr.addColorStop(1, fade(t.main, 0));
    g.fillStyle = gr;
    g.fillRect(-32, -32, 64, 64);
  },
});

// --- 紙切れ。表と裏のコマが並ぶ(偶数=表 奇数=裏) ---
const SCRAPS = [
  [-6.5, -2.5, 4.5, -5.5, 6, 0.5, -1, 6],
  [-5.5, -4.5, 3.5, -5.5, 6.5, 2.5, -2.5, 5],
  [-7, 1, 0.5, -4, 7, -3.5, 1.5, 3.2],
];
registerShape('scrap', {
  hw: 8.5, hh: 8, frames: 6,
  draw(g, f, t) {
    const pts = SCRAPS[f >> 1];
    poly(g, f & 1 ? t.dark : t.main, pts);
    if (f & 1) return;
    // 切り口の光
    g.strokeStyle = t.light;
    g.lineWidth = 1.1;
    g.beginPath();
    g.moveTo(pts[6] * 0.9, pts[7] * 0.9);
    g.lineTo(pts[0] * 0.9, pts[1] * 0.9);
    g.lineTo(pts[2] * 0.9, pts[3] * 0.9);
    g.stroke();
  },
});
registerShape('strip', {
  hw: 8, hh: 6, frames: 2,
  draw(g, f, t) {
    g.fillStyle = f ? t.dark : t.main;
    g.beginPath();
    g.moveTo(-6.6, -3);
    g.quadraticCurveTo(0, -4.6, 6.6, -3);
    g.lineTo(6.6, 3.2);
    g.quadraticCurveTo(0, 1.6, -6.6, 3.2);
    g.closePath();
    g.fill();
    if (f) return;
    g.clip();
    g.fillStyle = t.light;
    g.fillRect(-7, -5, 4.2, 10);
  },
});
registerShape('chip', { hw: 6, hh: 6, frames: 2, draw: (g, f, t) => (disc(g, f ? t.dark : t.main, 0, 0, 4.8), f || disc(g, t.light, -1.5, -1.6, 1.7)) });
registerShape('tape', {
  // くるくるの紙テープ。山と谷で表裏が入れ替わる
  hw: 21, hh: 9, frames: 8,
  draw(g, f, t) {
    const y = (x: number): number => Math.sin(x * 0.36 + (f / 8) * TAU) * 4.6;
    for (let pass = 0; pass < 2; pass++)
      for (let x = -18; x < 18; x += 1.2) {
        const back = Math.cos((x + 0.6) * 0.36 + (f / 8) * TAU) > 0;
        if (back !== (pass === 0)) continue;
        g.fillStyle = back ? t.dark : t.main;
        g.beginPath();
        g.moveTo(x - 0.2, y(x) - 2.1);
        g.lineTo(x + 1.5, y(x + 1.3) - 2.1);
        g.lineTo(x + 1.5, y(x + 1.3) + 2.1);
        g.lineTo(x - 0.2, y(x) + 2.1);
        g.fill();
      }
  },
});

// --- 小石・かけら ---
const GRITS = [
  [-3, -1, 0, -3, 3, -0.6, 1.4, 2.6, -2, 2],
  [-2.6, -2, 1.8, -2.6, 3, 1.2, -0.6, 2.8],
  [-3.2, 0.4, -0.4, -2.4, 2.8, -1.6, 2.2, 2.2, -1.6, 2.4],
];
registerShape('grit', {
  hw: 4.5, hh: 4.5, frames: 3,
  draw(g, f, t) {
    poly(g, t.dark, GRITS[f]);
    g.clip();
    poly(g, t.main, GRITS[f], -0.9, -1.1);
  },
});
const CHUNKS = [
  [-8, -5, -1, -8.5, 7.5, -5, 8.5, 2.5, 2, 8, -6.5, 5],
  [-7, -6.5, 4, -7.5, 8, -1, 4.5, 7, -5, 6.5, -8.5, 0.5],
  [-5.5, -7, 5.5, -5, 6.5, 4, -1, 8, -7, 3.5],
  [-8.5, -2.5, -2, -6.5, 8, -4.5, 6, 4.5, -4, 6],
];
registerShape('chunk', {
  // 折り紙の岩。面の向きごとに明るさが変わる
  hw: 10, hh: 10, frames: 4,
  draw(g, f, t) {
    const pts = CHUNKS[f];
    const n = pts.length;
    for (let i = 0; i < n; i += 2) {
      const [x0, y0, x1, y1] = [pts[i], pts[i + 1], pts[(i + 2) % n], pts[(i + 3) % n]];
      const lit = -((x0 + x1) * 0.55 + (y0 + y1) * 0.83) / Math.hypot(x0 + x1, y0 + y1);
      g.fillStyle = g.strokeStyle = lit > 0.6 ? t.light : lit > -0.25 ? t.main : t.dark;
      g.lineWidth = 0.6;
      g.beginPath();
      g.moveTo(-1.4, -1.6);
      g.lineTo(x0, y0);
      g.lineTo(x1, y1);
      g.closePath();
      g.fill();
      g.stroke();
    }
  },
});
registerShape('plank', {
  // 割れた板。両端がぎざぎざ
  hw: 13, hh: 6, frames: 3,
  draw(g, f, t) {
    const l = [11, 8, 9.5][f];
    const pts = [-l, -3.4, l - 1.5, -3.6, l - 3.2, -1.6, l + 1, -0.4, l - 2.2, 1.4, l - 0.6, 3.6, -l + 2, 3.6, -l + 0.4, 1.6, -l + 3, 0.2, -l - 1, -1.2];
    poly(g, t.dark, pts);
    g.clip();
    poly(g, t.main, pts, 0, -1.7);
    g.fillStyle = t.light;
    g.fillRect(-13, -4, 26, 1.7);
    g.fillStyle = t.dark;
    g.fillRect(-l * 0.7, -0.7, l * 1.1, 0.7);
  },
});

// --- 星・光・心 ---
registerShape('star', {
  hw: 14, hh: 14, frames: 1,
  draw(g, _f, t) {
    const at = (i: number, k = 1): [number, number] => {
      const a = -Math.PI / 2 + (i * TAU) / 10;
      const r = (i & 1 ? 5.3 : 11) * k;
      return [Math.cos(a) * r, Math.sin(a) * r];
    };
    g.beginPath();
    for (let i = 0; i < 10; i++) g.lineTo(...at(i));
    g.closePath();
    g.strokeStyle = PAL.paperL;
    g.lineWidth = 4.4;
    g.stroke();
    // 折り紙の星。角ごとに明るい面と暗い面
    for (let i = 0; i < 10; i++) {
      g.beginPath();
      g.moveTo(0, 0);
      g.lineTo(...at(i));
      g.lineTo(...at(i + 1));
      g.closePath();
      g.fillStyle = g.strokeStyle = i & 1 ? t.main : t.dark;
      g.lineWidth = 0.5;
      g.fill();
      g.stroke();
    }
    g.beginPath();
    g.moveTo(0, 0);
    g.lineTo(...at(9));
    g.lineTo(...at(0));
    g.closePath();
    g.fillStyle = t.light;
    g.fill();
  },
});
registerShape('twinkle', {
  hw: 15, hh: 15, frames: 1,
  draw(g, _f, t) {
    const glint = (r: number, w: number, color: string): void => {
      g.fillStyle = color;
      g.beginPath();
      g.moveTo(0, -r);
      g.quadraticCurveTo(w, -w, r * 0.72, 0);
      g.quadraticCurveTo(w, w, 0, r);
      g.quadraticCurveTo(-w, w, -r * 0.72, 0);
      g.quadraticCurveTo(-w, -w, 0, -r);
      g.fill();
    };
    glint(14, 1.7, t.main);
    glint(9, 1.2, PAL.white);
  },
});
registerShape('heart', {
  hw: 13, hh: 12, frames: 1,
  draw(g, _f, t) {
    const path = (): void => {
      g.beginPath();
      g.moveTo(0, 9);
      g.bezierCurveTo(-12.5, 0.5, -10.5, -8.5, -4.8, -8.5);
      g.bezierCurveTo(-2, -8.5, -0.6, -6.8, 0, -5);
      g.bezierCurveTo(0.6, -6.8, 2, -8.5, 4.8, -8.5);
      g.bezierCurveTo(10.5, -8.5, 12.5, 0.5, 0, 9);
    };
    path();
    g.strokeStyle = PAL.paperL;
    g.lineWidth = 3.6;
    g.stroke();
    g.fillStyle = t.main;
    g.fill();
    g.clip();
    g.fillStyle = t.dark;
    g.fillRect(0, -12, 14, 24);
    g.fillStyle = t.light;
    g.beginPath();
    g.ellipse(-5.2, -4.4, 2.6, 1.7, -0.7, 0, TAU);
    g.fill();
  },
});

// --- 水・汗・溶岩 ---
registerShape('drop', {
  // 頭が右。進む向きへ向けて使う
  hw: 11, hh: 6, frames: 1,
  draw(g, _f, t) {
    const path = (k: number): void => {
      g.beginPath();
      g.moveTo(-9.5 * k, 0);
      g.bezierCurveTo(-3, -1.2 * k, -1, -4.6 * k, 4 * k, -4.6 * k);
      g.arc(4 * k, 0, 4.6 * k, -Math.PI / 2, Math.PI / 2);
      g.bezierCurveTo(-1, 4.6 * k, -3, 1.2 * k, -9.5 * k, 0);
    };
    path(1);
    g.fillStyle = t.main;
    g.fill();
    g.clip();
    g.fillStyle = t.dark;
    g.beginPath();
    g.ellipse(3, 4.6, 8, 3, 0, 0, TAU);
    g.fill();
    g.fillStyle = PAL.white;
    g.beginPath();
    g.ellipse(4.4, -1.9, 2.3, 1.2, 0.2, 0, TAU);
    g.fill();
  },
});
registerShape('sweat', {
  // 頭が下。漫画の汗
  hw: 8, hh: 11, frames: 1,
  draw(g) {
    g.beginPath();
    g.moveTo(0, -8.5);
    g.bezierCurveTo(1.4, -3.4, 5.2, -1, 5.2, 3);
    g.arc(0, 3, 5.2, 0, Math.PI);
    g.bezierCurveTo(-5.2, -1, -1.4, -3.4, 0, -8.5);
    g.strokeStyle = PAL.paperL;
    g.lineWidth = 4;
    g.stroke();
    g.fillStyle = PAL.sky;
    g.fill();
    g.clip();
    g.fillStyle = PAL.water;
    g.beginPath();
    g.ellipse(4, 4, 4, 8, 0.2, 0, TAU);
    g.fill();
    g.fillStyle = PAL.white;
    g.beginPath();
    g.ellipse(-2, 3.4, 1.2, 2.4, 0.3, 0, TAU);
    g.fill();
  },
});
const FINGERS = [[-27, 27, 4.4], [-15.5, 46, 5.2], [-1, 60, 6], [14, 43, 5], [26.5, 29, 4.2]] as const;
registerShape('crown', {
  // 水しぶきの冠。低い幕から指が伸び、先が玉になってちぎれる
  hw: 50, hh: 40, frames: 9, res: 0.8,
  draw(g, f, t) {
    const q = (f + 0.7) / 9;
    const rise = Math.sin(Math.min(1, q * 1.55) * Math.PI * 0.6);
    const fall = 1 - smooth((q - 0.46) / 0.5);
    const wide = 0.62 + q * 0.5;
    const y0 = 37;
    const wall = (dx: number, top: number, thin: number, color: string): void => {
      g.fillStyle = color;
      g.beginPath();
      g.moveTo(-31 * wide + dx, y0 + 1);
      g.quadraticCurveTo(-34 * wide + dx, y0 - 8 * rise * fall, (-27 - 9) * wide + dx, y0 - 13 * rise * fall * top);
      FINGERS.forEach(([x, h, w], i) => {
        const H = h * rise * fall * top;
        const lean = x * 0.42 * rise;
        const k = w * thin;
        g.quadraticCurveTo((x + lean * 0.55 - k) * wide + dx, y0 - H * 0.55, (x + lean) * wide - k * 0.5 + dx, y0 - H);
        g.arc((x + lean) * wide + dx, y0 - H, k * 0.62, Math.PI, 0);
        const n = FINGERS[i + 1];
        if (n) g.quadraticCurveTo((x + lean * 0.55 + k) * wide + dx, y0 - H * 0.5, ((x + n[0]) / 2 + ((x + n[0]) / 2) * 0.2) * wide + dx, y0 - Math.min(h, n[1]) * 0.34 * rise * fall * top);
        else g.quadraticCurveTo((x + lean * 0.55 + k) * wide + dx, y0 - H * 0.5, 34 * wide + dx, y0 - 8 * rise * fall);
      });
      g.lineTo(31 * wide + dx, y0 + 1);
      g.closePath();
      g.fill();
    };
    if (rise * fall > 0.03) {
      wall(1.6, 1, 1.15, t.dark);
      wall(-0.8, 0.94, 0.9, t.main);
      // 手前の低い波
      g.fillStyle = t.light;
      g.beginPath();
      g.moveTo(-33 * wide, y0 + 1);
      for (let i = 0; i < 6; i++) {
        const a = -33 + i * 11;
        g.quadraticCurveTo((a + 3) * wide, y0 - (i & 1 ? 21 : 14) * rise * fall, (a + 11) * wide, y0 - 5 * rise * fall);
      }
      g.lineTo(33 * wide, y0 + 1);
      g.fill();
    }
    // ちぎれた玉
    const foam = mix(t.light, PAL.white, 0.6);
    const r = 1 - smooth((q - 0.62) / 0.38);
    const fly = smooth((q - 0.3) / 0.7);
    FINGERS.forEach(([x, h, w], i) => {
      const px = (x + x * 0.42 * rise + x * 0.18 * fly) * wide;
      const py = y0 - h * rise - fly * 5 + fly * fly * 24;
      disc(g, t.dark, px + 0.9, py + 1, w * 0.95 * r);
      disc(g, foam, px, py, w * 0.86 * r);
      if (q > 0.34) disc(g, foam, px + (i - 2) * 2.4 - 3, py - 7 - fly * 3, w * 0.42 * r);
    });
  },
});
registerShape('blob', {
  // どろりとした固まり。冷えた殻と、中の光
  hw: 12, hh: 12, frames: 4,
  draw(g, f, t) {
    const blob = (r: number, color: string, dx: number, dy: number): void => {
      g.fillStyle = color;
      g.beginPath();
      for (let i = 0; i <= 20; i++) {
        const a = (i / 20) * TAU;
        const w = r * (1 + 0.11 * Math.sin(a * 3 + (f * TAU) / 4) + 0.05 * Math.sin(a * 2 - f));
        g.lineTo(dx + Math.cos(a) * w, dy + Math.sin(a) * w);
      }
      g.fill();
    };
    blob(9, t.deep, 0, 0);
    blob(7.4, t.main, -0.5, -0.6);
    blob(4.4, t.light, -1.1, -1.4);
  },
});
registerShape('bubble', {
  hw: 9, hh: 9, frames: 1,
  draw(g, _f, t) {
    disc(g, fade(t.light, 0.4), 0, 0, 7);
    g.strokeStyle = t.light;
    g.lineWidth = 1.5;
    g.beginPath();
    g.arc(0, 0, 7, 0, TAU);
    g.stroke();
    g.strokeStyle = PAL.white;
    g.beginPath();
    g.arc(0, 0, 4.7, 3.4, 4.7);
    g.stroke();
  },
});

// --- 線 ---
registerShape('streak', {
  // 頭が右の針。進む向きへ向け、stretch で伸ばして使う
  hw: 13, hh: 3, frames: 1,
  draw(g, _f, t) {
    const needle = (h: number, x1: number, color: string): void => {
      g.fillStyle = color;
      g.beginPath();
      g.moveTo(-12, 0);
      g.quadraticCurveTo(4, -h * 1.1, x1 - 2, -h);
      g.quadraticCurveTo(x1 + 2, 0, x1 - 2, h);
      g.quadraticCurveTo(4, h * 1.1, -12, 0);
      g.fill();
    };
    needle(2, 10, t.main);
    needle(0.95, 9, t.light);
  },
});
registerShape('ember', { hw: 5, hh: 5, frames: 2, draw: (g, f, t) => (poly(g, t.dark, f ? [0, -2.6, 2.4, 0, 0, 3.4, -2.4, 0] : [0, -4.2, 2, 0, 0, 4.2, -2, 0]), poly(g, t.light, f ? [0, -1.4, 1.2, 0, 0, 1.8, -1.2, 0] : [0, -2.4, 1, 0, 0, 2.4, -1, 0])) });
const WIND_N = 16;
function windShape(curl: boolean): Shape {
  // 風の線。先がくるりと巻く。頭が進み、しっぽが追いかけて消える
  const pts: number[] = [];
  const add = (x: number, y: number): void => void pts.push(x, y);
  // 巻きの始まりで、位置も傾きもぴったりつながる波にする
  for (let i = 0; i <= 26; i++) add(-46 + i * 2.7, curl ? 4.5 - 2.3 * (1 - Math.cos((26 - i) * 0.17)) : Math.sin(i * 0.24) * 3);
  if (curl)
    for (let i = 1; i <= 26; i++) {
      const a = Math.PI / 2 - i * 0.245;
      const r = 9.4 - i * 0.21;
      add(24.2 + Math.cos(a) * r, -4.9 + Math.sin(a) * r);
    }
  else for (let i = 1; i <= 8; i++) add(24.2 + i * 2.7, Math.sin((26 + i) * 0.24) * 3);
  const N = pts.length / 2;
  return {
    hw: 50, hh: 17, frames: WIND_N,
    draw(g, f, t) {
      const head = easeOut((f + 1) / (WIND_N * 0.62)) * (N - 1);
      const tail = smooth((f - WIND_N * 0.28) / (WIND_N * 0.72)) * (N - 1);
      for (const [color, w, d] of [[t.dark, 3.4, 0.8], [t.main, 2.8, 0]] as const) {
        g.strokeStyle = color;
        for (let i = Math.floor(tail); i < head; i++) {
          const u = (i - tail) / Math.max(1, head - tail);
          g.lineWidth = w * Math.min(1, 0.25 + Math.sin(clamp01(u) * Math.PI) * 1.1);
          g.beginPath();
          g.moveTo(pts[i * 2], pts[i * 2 + 1] + d);
          const j = Math.min(N - 1, i + 1);
          g.lineTo(pts[j * 2], pts[j * 2 + 1] + d);
          g.stroke();
        }
      }
    },
  };
}
registerShape('wind', windShape(true));
registerShape('wind2', windShape(false));

// --- 葉と花びら(偶数=表 奇数=裏) ---
registerShape('momiji', {
  hw: 12, hh: 13.5, frames: 2,
  draw(g, f, t) {
    const tips: readonly (readonly [number, number])[] = [[-158, 9.4], [-123, 11], [-90, 12], [-57, 11], [-22, 9.4], [16, 6.6], [164, 6.6]];
    const order = [6, 0, 1, 2, 3, 4, 5];
    g.strokeStyle = t.dark;
    g.lineWidth = 1.3;
    g.beginPath();
    g.moveTo(0, 0);
    g.quadraticCurveTo(0.6, 6, 2, 11);
    g.stroke();
    g.fillStyle = f ? t.dark : t.main;
    g.beginPath();
    order.forEach((n, i) => {
      const [deg, r] = tips[n];
      const a = (deg * Math.PI) / 180;
      const nx = tips[order[(i + 1) % 7]][0];
      let mid = ((deg + nx) / 2) * (Math.PI / 180);
      if (Math.abs(deg - nx) > 180) mid += Math.PI;
      g.lineTo(Math.cos(a - 0.24) * r * 0.66, 1.5 + Math.sin(a - 0.24) * r * 0.66);
      g.lineTo(Math.cos(a) * r, 1.5 + Math.sin(a) * r);
      g.lineTo(Math.cos(a + 0.24) * r * 0.66, 1.5 + Math.sin(a + 0.24) * r * 0.66);
      if (i < 6) g.lineTo(Math.cos(mid) * 4.2, 1.5 + Math.sin(mid) * 4.2);
    });
    g.lineTo(0, 3.4);
    g.closePath();
    g.fill();
    g.strokeStyle = f ? t.deep : t.light;
    g.lineWidth = 0.7;
    g.beginPath();
    for (const [deg, r] of tips) {
      const a = (deg * Math.PI) / 180;
      g.moveTo(0, 1.5);
      g.lineTo(Math.cos(a) * r * 0.72, 1.5 + Math.sin(a) * r * 0.72);
    }
    g.stroke();
  },
});
registerShape('icho', {
  hw: 12, hh: 12, frames: 2,
  draw(g, f, t) {
    g.strokeStyle = t.dark;
    g.lineWidth = 1.4;
    g.beginPath();
    g.moveTo(0, 3);
    g.quadraticCurveTo(-0.6, 7, -2, 10.5);
    g.stroke();
    g.fillStyle = f ? t.dark : t.main;
    g.beginPath();
    g.moveTo(0, 5);
    g.quadraticCurveTo(-5, 1.6, -10.4, 0.6);
    g.bezierCurveTo(-10.5, -5, -6, -9.6, -1.2, -9.4);
    g.quadraticCurveTo(-0.4, -7, 0, -4.4);
    g.quadraticCurveTo(0.6, -7, 1.6, -9.4);
    g.bezierCurveTo(6.4, -9.4, 10.6, -4.8, 10.4, 0.6);
    g.quadraticCurveTo(5, 1.6, 0, 5);
    g.fill();
    g.strokeStyle = f ? t.deep : t.light;
    g.lineWidth = 0.6;
    g.beginPath();
    for (const a of [-2.75, -2.35, -1.95, -1.2, -0.8, -0.4]) {
      g.moveTo(Math.cos(a) * 2.4, 4 + Math.sin(a) * 2.4);
      g.lineTo(Math.cos(a) * 9.6, 3 + Math.sin(a) * 9.6);
    }
    g.stroke();
  },
});
registerShape('leaf', {
  hw: 12, hh: 7, frames: 2,
  draw(g, f, t) {
    g.fillStyle = f ? t.dark : t.main;
    g.beginPath();
    g.moveTo(-9.5, 1);
    g.quadraticCurveTo(-2, -8.6, 10.5, -1);
    g.quadraticCurveTo(0, 7.4, -9.5, 1);
    g.fill();
    g.save();
    g.clip();
    g.fillStyle = f ? t.deep : t.dark;
    g.beginPath();
    g.moveTo(-9.5, 1);
    g.quadraticCurveTo(0, -1.4, 10.5, -1);
    g.lineTo(10, 8);
    g.lineTo(-10, 8);
    g.fill();
    g.restore();
    g.strokeStyle = t.light;
    g.lineWidth = 0.8;
    g.beginPath();
    g.moveTo(-11, 1.4);
    g.quadraticCurveTo(0, -1.4, 9, -1);
    g.stroke();
  },
});
registerShape('petal', {
  hw: 7, hh: 7, frames: 2,
  draw(g, f, t) {
    g.fillStyle = f ? t.dark : t.main;
    g.beginPath();
    g.moveTo(-5.4, 0);
    g.bezierCurveTo(-3, -5.4, 2.6, -5.2, 5.2, -2.2);
    g.lineTo(3.4, 0.2);
    g.lineTo(5.4, 2);
    g.bezierCurveTo(2.6, 5.2, -3, 5.2, -5.4, 0);
    g.fill();
    if (f) return;
    g.fillStyle = t.light;
    g.beginPath();
    g.ellipse(-1, -1.4, 3, 1.5, -0.2, 0, TAU);
    g.fill();
  },
});
registerShape('rice', {
  // 米粒。端に胚芽の欠け
  hw: 7, hh: 5, frames: 1,
  draw(g, _f, t) {
    const grain = (k: number, color: string, dx: number, dy: number): void => {
      g.fillStyle = color;
      g.beginPath();
      g.ellipse(dx, dy, 5.1 * k, 2.9 * k, 0, 0, TAU);
      g.fill();
    };
    grain(1.14, t.deep, 0, 0);
    grain(1, t.dark, 0, 0);
    g.save();
    g.clip();
    grain(1, t.main, -0.5, -0.9);
    g.restore();
    grain(0.36, t.light, -1.4, -1);
    disc(g, t.deep, 4.4, 0.9, 1);
  },
});

// --- 主役の持ち物(やられたとき飛んでいく) ---
registerShape('hachimaki', {
  hw: 21, hh: 14, frames: 6,
  draw(g, f) {
    const ph = (f / 6) * TAU;
    // 額に巻いていた輪がほどけて、端が泳ぐ
    const tail = (y1: number, d: number, color: string, w: number): void => {
      g.strokeStyle = color;
      g.lineWidth = w;
      g.lineCap = 'butt';
      g.beginPath();
      g.moveTo(-2, d);
      g.bezierCurveTo(4, -5 * Math.cos(ph) + d, 10, 7 * Math.cos(ph) + y1 + d, 17.5, y1 + 4 * Math.sin(ph) + d);
      g.stroke();
    };
    tail(6, 0.9, '#d9b3a6', 4.2);
    tail(6, 0, '#efd8cf', 3.8);
    tail(-3, 0.9, '#e6c9bd', 4.2);
    tail(-3, 0, PAL.paperL, 4);
    g.lineCap = 'round';
    for (const [c, w, d] of [['#e6c9bd', 4.6, 0.8], [PAL.paperL, 4, 0]] as const) {
      g.strokeStyle = c;
      g.lineWidth = w;
      g.beginPath();
      g.ellipse(-10, d, 7.2, 5 + Math.sin(ph) * 0.8, 0.1, 0, TAU);
      g.stroke();
    }
    g.fillStyle = PAL.paperL;
    g.strokeStyle = '#d9b3a6';
    g.lineWidth = 1;
    g.beginPath();
    g.ellipse(-1.6, 0.4, 2.9, 3.6, 0.2, 0, TAU);
    g.fill();
    g.stroke();
  },
});
registerShape('mage', {
  hw: 12, hh: 13, frames: 1,
  draw(g) {
    const hair = (): void => {
      g.beginPath();
      g.moveTo(-7, 9);
      g.quadraticCurveTo(-5.4, 4.4, -2, 4);
      g.lineTo(-2, 0);
      g.bezierCurveTo(-5.4, -3.6, -4, -9, 0.6, -10.6);
      g.quadraticCurveTo(6.6, -10.4, 7.4, -5.4);
      g.bezierCurveTo(6.4, -2.4, 3, -1.6, 2, 0);
      g.lineTo(2, 4);
      g.quadraticCurveTo(5.4, 4.4, 7, 9);
      // 抜けた根元がぎざぎざ
      g.lineTo(4.4, 7.4);
      g.lineTo(2.4, 9.8);
      g.lineTo(0, 7.6);
      g.lineTo(-2.6, 9.8);
      g.lineTo(-4.4, 7.6);
      g.closePath();
    };
    hair();
    g.strokeStyle = PAL.paperL;
    g.lineWidth = 3;
    g.stroke();
    g.fillStyle = PAL.ink;
    g.fill();
    g.strokeStyle = PAL.inkL;
    g.lineWidth = 1.2;
    g.beginPath();
    g.moveTo(-1.8, -2.4);
    g.quadraticCurveTo(-2.6, -6.4, 1, -8.4);
    g.stroke();
    g.fillStyle = PAL.goldD;
    g.fillRect(-2.9, 0.4, 5.8, 3.6);
    g.fillStyle = PAL.gold;
    g.fillRect(-2.9, 0, 5.8, 2.8);
  },
});
registerShape('tabi', {
  hw: 9, hh: 8, frames: 1,
  draw(g) {
    const shoe = (): void => {
      g.beginPath();
      g.moveTo(-5, 4);
      g.bezierCurveTo(-5.4, -1, -4.6, -5.4, -1.4, -5.6);
      g.bezierCurveTo(1.6, -5.6, 1.6, -2.6, 4, -2);
      g.bezierCurveTo(7, -1.2, 7.4, 1, 7, 4);
      g.closePath();
    };
    shoe();
    g.strokeStyle = PAL.paperL;
    g.lineWidth = 2.6;
    g.stroke();
    g.fillStyle = PAL.indigo;
    g.fill();
    g.fillStyle = PAL.indigoL;
    g.beginPath();
    g.ellipse(-2.4, -3.6, 2, 1, -0.4, 0, TAU);
    g.fill();
    g.fillStyle = PAL.paperD;
    g.fillRect(-5.2, 2.6, 12.3, 2.2);
    g.fillStyle = PAL.nightX;
    g.fillRect(4.2, -1.8, 0.9, 3.8);
  },
});
registerShape('geta', {
  hw: 11, hh: 8, frames: 1,
  draw(g) {
    g.beginPath();
    g.rect(-8, -2, 16, 3.4);
    g.rect(-5, 1, 3.2, 4.6);
    g.rect(2.4, 1, 3.2, 4.6);
    g.strokeStyle = PAL.paperL;
    g.lineWidth = 2.6;
    g.stroke();
    g.fillStyle = PAL.woodD;
    g.fillRect(-5, 1, 3.2, 4.6);
    g.fillRect(2.4, 1, 3.2, 4.6);
    g.fillStyle = PAL.wood;
    g.fillRect(-8, -2, 16, 3.4);
    g.fillStyle = PAL.woodL;
    g.fillRect(-8, -2, 16, 1.2);
    // 鼻緒
    g.strokeStyle = PAL.red;
    g.lineWidth = 1.8;
    g.beginPath();
    g.moveTo(-3.4, -2);
    g.quadraticCurveTo(-0.6, -6.4, 4, -2);
    g.stroke();
  },
});
registerShape('waraji', {
  hw: 11, hh: 7, frames: 1,
  draw(g) {
    g.beginPath();
    g.ellipse(0, 0, 8.4, 3.4, 0, 0, TAU);
    g.strokeStyle = PAL.paperL;
    g.lineWidth = 2.6;
    g.stroke();
    g.fillStyle = PAL.straw;
    g.fill();
    g.strokeStyle = PAL.strawD;
    g.lineWidth = 1;
    g.beginPath();
    for (let i = -2; i <= 2; i++) {
      g.moveTo(i * 2.8 - 0.8, -2.4);
      g.lineTo(i * 2.8 + 0.8, 2.4);
    }
    g.stroke();
    g.strokeStyle = PAL.woodD;
    g.lineWidth = 1.5;
    g.beginPath();
    g.moveTo(-3, -2.4);
    g.lineTo(4, 0);
    g.lineTo(-3, 2.4);
    g.stroke();
  },
});
registerShape('pokkuri', {
  hw: 11, hh: 8, frames: 1,
  draw(g) {
    g.beginPath();
    g.moveTo(-8, -2.6);
    g.lineTo(8, -2.6);
    g.lineTo(5.6, 4.4);
    g.lineTo(-5.4, 4.4);
    g.closePath();
    g.strokeStyle = PAL.paperL;
    g.lineWidth = 2.6;
    g.stroke();
    g.fillStyle = PAL.red;
    g.fill();
    g.fillStyle = PAL.redL;
    g.fillRect(-7.6, -2.6, 15.2, 1.5);
    g.strokeStyle = PAL.paperL;
    g.lineWidth = 1.7;
    g.beginPath();
    g.moveTo(-3.4, -2.8);
    g.quadraticCurveTo(-0.6, -6.6, 4, -2.8);
    g.stroke();
  },
});
registerShape('kasa', {
  hw: 21, hh: 13, frames: 1,
  draw(g) {
    g.beginPath();
    g.moveTo(-17.4, 6);
    g.quadraticCurveTo(-7, -6.4, -3.4, -8);
    g.quadraticCurveTo(0, -9.8, 3.4, -8);
    g.quadraticCurveTo(7, -6.4, 17.4, 6);
    g.quadraticCurveTo(0, 11, -17.4, 6);
    g.lineJoin = 'round';
    g.strokeStyle = PAL.paperL;
    g.lineWidth = 3;
    g.stroke();
    g.fillStyle = '#c58a4e';
    g.fill();
    g.strokeStyle = '#84502c';
    g.lineWidth = 1;
    g.beginPath();
    for (const q of [-0.66, -0.24, 0.24, 0.66]) {
      g.moveTo(q * 4, -8);
      g.lineTo(q * 16, 7);
    }
    g.stroke();
    g.lineWidth = 1.8;
    g.beginPath();
    g.moveTo(-16.8, 6);
    g.quadraticCurveTo(0, 11, 16.8, 6);
    g.stroke();
    g.strokeStyle = '#2f8a5c';
    g.lineWidth = 2.2;
    g.beginPath();
    g.moveTo(-9, -1.4);
    g.quadraticCurveTo(0, 2, 9, -1.4);
    g.stroke();
  },
});
registerShape('ribbon', { hw: 22, hh: 18, frames: 1, draw: (g) => bow(g, 0, -2, 34, { tail: 0.4, color: '#e23a6e', dark: '#9e1f50', edge: PAL.paperL }) });
registerShape('onigiri', {
  // 拾った具。表は具の見える側、裏は米だけ
  hw: 15, hh: 14, frames: 2,
  draw(g, f, t) {
    const body = (d: number): void => {
      g.beginPath();
      g.moveTo(-3.4, -10.4 - d);
      g.quadraticCurveTo(0, -13.4 - d, 3.4, -10.4 - d);
      g.lineTo(11.4 + d, 5);
      g.quadraticCurveTo(13.4 + d, 10.6 + d, 7.6, 10.6 + d);
      g.lineTo(-7.6, 10.6 + d);
      g.quadraticCurveTo(-13.4 - d, 10.6 + d, -11.4 - d, 5);
      g.closePath();
    };
    body(1.5);
    g.fillStyle = PAL.ink;
    g.fill();
    body(0);
    g.fillStyle = PAL.riceD;
    g.fill();
    g.save();
    g.clip();
    g.translate(-1.6, -1.8);
    body(0);
    g.fillStyle = PAL.rice;
    g.fill();
    g.restore();
    g.fillStyle = PAL.nori;
    g.fillRect(-5.2, 3.4, 10.4, 7.8);
    g.fillStyle = PAL.noriL;
    g.fillRect(-5.2, 3.4, 10.4, 1.4);
    if (f) return;
    disc(g, t.dark, 0, -2.6, 4.3);
    disc(g, t.main, -0.4, -3, 3.6);
    disc(g, t.light, -1.5, -4.2, 1.2);
  },
});
registerShape('bow', { hw: 30, hh: 26, frames: 1, draw: (g) => bow(g, 0, -3, 48, { tail: 0.8 }) });

// ======== 輪 ========

/** 切り抜いた紙の輪。光の反対側が太く、最後は8つにちぎれて縮む */
const drawRing: PartDraw = (c, p) => {
  const u = p.t / p.life;
  const r = p.a * (0.22 + 0.78 * easeOut(u));
  const w = p.b * (1 - u) ** 1.25 + 0.7;
  const cut = smooth((u - 0.5) / 0.5) * 0.94;
  if (cut > 0.92) return;
  const t = tintOf(p.color);
  if (p.c !== 1) c.scale(1, p.c);
  for (let pass = 0; pass < 2; pass++) {
    c.beginPath();
    for (let i = 0; i < 8; i++) {
      const a0 = p.d + ((i + cut / 2) / 8) * TAU;
      const a1 = p.d + ((i + 1 - cut / 2) / 8) * TAU + (cut ? 0 : 0.02);
      if (cut) c.moveTo(Math.cos(a0) * r, Math.sin(a0) * r);
      c.arc(0, 0, r, a0, a1);
    }
    c.lineCap = cut ? 'round' : 'butt';
    c.lineWidth = pass ? w * 0.62 : w;
    c.strokeStyle = pass ? t.main : t.dark;
    if (pass) c.translate(-w * 0.12, -w * 0.14);
    c.stroke();
  }
};

// ======== 魂 ========

/** 魂の顔。0=目がバツ 1=絶叫 2=怒り 3=てへ 4=にやり */
type Face = 0 | 1 | 2 | 3 | 4;

/** やられた2人の魂。頭の真ん中が原点。t はしっぽの波、pull は手を前へ伸ばす量(向きつき) */
function soul(c: Ctx, who: number, face: Face, t: number, pull = 0): void {
  const col = tintOf(HERO[who]);
  const w1 = Math.sin(t * 11) * 2.4;
  const w2 = Math.sin(t * 11 - 1.2) * 5.6;
  c.lineCap = c.lineJoin = 'round';
  c.scale(1.2, 1.2);
  const body = (): void => {
    c.beginPath();
    c.moveTo(-11, -1);
    c.bezierCurveTo(-11, -15.5, 11, -15.5, 11, -1);
    c.bezierCurveTo(11, 7.5, 5.4 + w1, 9.5, 4.4 + w1, 14);
    c.quadraticCurveTo(3.6 + w2 * 0.7, 19, w2 + 0.6, 25);
    c.quadraticCurveTo(-2.4 + w2 * 0.6, 18.6, -4.6 + w1, 14);
    c.bezierCurveTo(-6 + w1, 9.5, -11, 7.5, -11, -1);
  };
  // 手。うらめしや、の形。引っぱるときは前へ伸ばす
  const hand = (s: 1 | -1, fill: string, w: number): void => {
    const reach = pull * s > 0 ? Math.abs(pull) : 0;
    c.beginPath();
    c.moveTo(s * 8, 3.4);
    c.quadraticCurveTo(s * (12.4 + reach * 0.6), 1.6, s * (13.6 + reach), 5.6 - reach * 0.1);
    c.strokeStyle = fill;
    c.lineWidth = w;
    c.stroke();
  };
  body();
  c.strokeStyle = PAL.paperL;
  c.lineWidth = 5;
  c.stroke();
  hand(1, PAL.paperL, 9);
  hand(-1, PAL.paperL, 9);
  body();
  c.fillStyle = col.light;
  c.fill();
  c.save();
  c.clip();
  // 影の面。右下
  c.fillStyle = col.main;
  c.beginPath();
  c.ellipse(11, 6, 13, 21, 0.42, 0, TAU);
  c.fill();
  c.fillStyle = PAL.paperL;
  c.globalAlpha *= 0.75;
  c.beginPath();
  c.ellipse(-5.4, -8, 3.6, 2, -0.7, 0, TAU);
  c.fill();
  c.restore();
  hand(1, col.main, 5);
  hand(-1, col.light, 5);
  // 額の三角の白布
  c.strokeStyle = PAL.paperD;
  c.lineWidth = 2;
  c.beginPath();
  c.moveTo(-10, -5.6);
  c.quadraticCurveTo(0, -9.6, 10, -5.6);
  c.stroke();
  c.fillStyle = PAL.paperD;
  c.beginPath();
  c.moveTo(-5.6, -7);
  c.lineTo(0.4, -18.4);
  c.lineTo(6, -7);
  c.closePath();
  c.fill();
  c.fillStyle = PAL.white;
  c.beginPath();
  c.moveTo(-5.6, -7.4);
  c.lineTo(0, -18.4);
  c.lineTo(3.4, -7.8);
  c.closePath();
  c.fill();
  // 顔
  c.strokeStyle = c.fillStyle = PAL.ink;
  c.lineWidth = 2;
  c.beginPath();
  if (face === 0) {
    for (const s of [-4.7, 4.7]) {
      c.moveTo(s - 2.1, -3.6);
      c.lineTo(s + 2.1, 0.6);
      c.moveTo(s + 2.1, -3.6);
      c.lineTo(s - 2.1, 0.6);
    }
    c.stroke();
    c.beginPath();
    c.ellipse(0, 4.4, 2.4, 1.9, 0, 0, TAU);
    c.fill();
    c.fillStyle = PAL.umeL;
    c.beginPath();
    c.ellipse(1.6, 6, 1.7, 2.5, -0.3, 0, TAU);
    c.fill();
  } else if (face === 1) {
    c.fillStyle = PAL.white;
    c.lineWidth = 1.5;
    for (const s of [-4.8, 4.8]) {
      c.moveTo(s + 3.6, -2.8);
      c.arc(s, -2.8, 3.6, 0, TAU);
    }
    c.fill();
    c.stroke();
    c.fillStyle = PAL.ink;
    c.beginPath();
    c.arc(-4.8, -2.8, 1.1, 0, TAU);
    c.arc(4.8, -2.8, 1.1, 0, TAU);
    c.fill();
    c.fillStyle = PAL.michiX;
    c.beginPath();
    c.ellipse(0, 6, 3.6, 4.2 + Math.sin(t * 40) * 0.7, 0, 0, TAU);
    c.fill();
    c.stroke();
    c.fillStyle = PAL.umeL;
    c.beginPath();
    c.ellipse(0, 8.4, 2.2, 1.5, 0, 0, TAU);
    c.fill();
  } else if (face === 2) {
    c.lineWidth = 2.2;
    c.moveTo(-7.8, -5);
    c.lineTo(-2.4, -2.6);
    c.moveTo(7.8, -5);
    c.lineTo(2.4, -2.6);
    c.stroke();
    c.beginPath();
    c.arc(-4.6, -0.6, 1.7, 0, TAU);
    c.arc(4.6, -0.6, 1.7, 0, TAU);
    c.fill();
    c.lineWidth = 1.9;
    c.beginPath();
    c.moveTo(-3.6, 6.2);
    c.quadraticCurveTo(-1.8, 3.2, 0, 4.9);
    c.quadraticCurveTo(1.8, 3.2, 3.6, 6.2);
    c.stroke();
    // 怒りの印
    const q = 1 + Math.sin(t * 22) * 0.14;
    c.strokeStyle = PAL.paperL;
    for (let k = 0; k < 2; k++) {
      c.lineWidth = k ? 1.9 : 4.6;
      if (k) c.strokeStyle = PAL.red;
      c.beginPath();
      for (let i = 0; i < 4; i++) {
        const a = (i * TAU) / 4 + 0.5;
        const x = 10 + Math.cos(a) * 3.6 * q;
        const y = -13 + Math.sin(a) * 3.6 * q;
        c.moveTo(x + Math.cos(a - 0.9) * 2.4, y + Math.sin(a - 0.9) * 2.4);
        c.quadraticCurveTo(x - Math.cos(a) * 1.8, y - Math.sin(a) * 1.8, x + Math.cos(a + 0.9) * 2.4, y + Math.sin(a + 0.9) * 2.4);
      }
      c.stroke();
    }
  } else if (face === 3) {
    // 片目をつぶって舌を出す
    c.moveTo(-7.2, -0.6);
    c.quadraticCurveTo(-4.8, -4, -2.4, -0.6);
    c.stroke();
    c.beginPath();
    c.ellipse(4.8, -1.6, 1.9, 2.5, 0, 0, TAU);
    c.fill();
    c.fillStyle = PAL.white;
    c.beginPath();
    c.arc(4.2, -2.6, 0.8, 0, TAU);
    c.fill();
    c.fillStyle = PAL.ume;
    c.beginPath();
    c.ellipse(1.8, 6, 1.9, 2.4, -0.2, 0, TAU);
    c.fill();
    c.lineWidth = 1.8;
    c.beginPath();
    c.moveTo(-3.8, 3.4);
    c.quadraticCurveTo(0, 6.4, 3.8, 3.4);
    c.stroke();
  } else {
    // 道連れにする気まんまん
    c.lineWidth = 2;
    c.moveTo(-7.6, -3.4);
    c.lineTo(-2.6, -2);
    c.moveTo(7.6, -3.4);
    c.lineTo(2.6, -2);
    c.stroke();
    c.beginPath();
    c.arc(-4.4, -0.2, 1.8, 0, Math.PI);
    c.arc(4.4, -0.2, 1.8, 0, Math.PI);
    c.fill();
    c.fillStyle = PAL.paperL;
    c.lineWidth = 1.5;
    c.beginPath();
    c.moveTo(-4.6, 3);
    c.quadraticCurveTo(0, 4.4, 4.6, 3);
    c.quadraticCurveTo(3.6, 8, 0, 8);
    c.quadraticCurveTo(-3.6, 8, -4.6, 3);
    c.closePath();
    c.fill();
    c.stroke();
  }
  // ほっぺ
  if (face !== 1) {
    c.fillStyle = who === 1 ? fade(PAL.ume, 0.45) : fade(PAL.pink, 0.75);
    c.beginPath();
    c.ellipse(-8, 2.4, 1.9, 1.2, 0, 0, TAU);
    c.ellipse(8, 2.4, 1.9, 1.2, 0, 0, TAU);
    c.fill();
  }
}
/** ひとりで昇っていく魂。a=だれか */
const drawSoul: PartDraw = (c, p) => soul(c, p.a, p.t < 0.62 ? 0 : 3, p.t + p.id);

// ======== 道連れの赤い糸 ========
// 先にやられた方の魂が糸を投げ、相方をしばり、引っこ抜いて、2人で蝶結びになって昇る。
// 復活まで 0.63 秒しかないので、投げて 0.07 → ためて 0.14 → 引いて 0.31 で決着させる。
const TIE = { throw: 0.07, pull: 0.14, hit: 0.31, life: 0.95, gap: 17 };

/** いまの2人の位置。ax,ay=引っぱる魂 bx,by=相方 r=傾き s=進む向きへの伸び */
const pair = { ax: 0, ay: 0, ar: 0, bx: 0, by: 0, br: 0, bs: 1, dir: 1 };
/** p.ox,oy=引っぱられる人のいた所 p.a,b=引っぱる魂のいた所 p.c=引っぱられる席 + 引っぱる席×4 */
function posePair(p: Part, t: number): void {
  const o = pair;
  const dx = p.ox - p.a;
  const dy = p.oy - p.b;
  const d = Math.hypot(dx, dy) || 1;
  const dir = (o.dir = dx < 0 ? -1 : 1);
  const ex = p.a + dir * TIE.gap * 2;
  const ey = p.b;
  if (t < TIE.hit) {
    const u = clamp01((t - TIE.pull) / (TIE.hit - TIE.pull)) ** 2.2;
    const tense = smooth((t - TIE.throw) / 0.05) * (1 - smooth((t - TIE.pull) / 0.05));
    // つかまった直後は踏んばって、反対側へのけぞる
    o.bx = lerp(p.ox, ex, u) + (dx / d) * tense * 9;
    o.by = lerp(p.oy, ey, u) + (dy / d) * tense * 9 - Math.sin(u * Math.PI) * Math.min(50, d * 0.17);
    let a = Math.atan2(ey - o.by, ex - o.bx) - UP;
    if (a > Math.PI) a -= TAU;
    const fly = smooth(u * 7) * (1 - smooth((u - 0.86) / 0.14)) * (d > 50 ? 1 : 0.3);
    o.br = a * fly + dir * tense * 0.42;
    o.bs = 1 + 0.55 * Math.sin(Math.min(1, u * 1.1) * Math.PI) * Math.min(1, d / 160);
    const heave = smooth((t - TIE.throw) / 0.12);
    o.ax = p.a - dir * heave * 6;
    o.ay = p.b;
    o.ar = -dir * heave * 0.4;
  } else {
    // ぶつかって、はねて、並んで昇る
    const q = t - TIE.hit;
    const kick = Math.exp(-6.5 * q) * Math.sin(q * 21);
    const rise = 46 * (1 - Math.exp(-2.9 * q));
    o.ax = p.a - dir * (6 * Math.exp(-9 * q) + 15 * kick);
    o.ay = p.b - rise + Math.sin(q * 8) * 2;
    o.ar = -dir * (0.4 * Math.exp(-9 * q) + 0.75 * kick) - dir * 0.1;
    o.bx = ex + dir * 17 * kick;
    o.by = ey - rise + Math.sin(q * 8 + 1.6) * 2;
    o.br = dir * 0.9 * kick + dir * 0.12;
    o.bs = 1;
  }
}
const cordStroke = (c: Ctx, dx: number, dy: number, w: number, color: string): void => {
  c.save();
  c.translate(dx, dy);
  c.lineWidth = w;
  c.strokeStyle = color;
  c.stroke();
  c.restore();
};
/** いまのパスを、よった太い赤糸で描く */
function cord(c: Ctx, k: number, slip: number): void {
  c.lineCap = c.lineJoin = 'round';
  cordStroke(c, 1.6, 2.6, 7.6 * k, PAL.shadow);
  cordStroke(c, 0, 0, 8.4 * k, PAL.paperL);
  cordStroke(c, 0, 0, 5.4 * k, PAL.redD);
  cordStroke(c, -0.3, -0.5, 4 * k, PAL.red);
  // よりの筋
  c.lineCap = 'butt';
  c.setLineDash([3.4 * k, 4.4 * k]);
  c.lineDashOffset = slip;
  cordStroke(c, -0.5, -0.8, 1.9 * k, PAL.redL);
  c.setLineDash([]);
  c.lineCap = 'round';
}
/** 両端を止めた糸の、びいんと震える波 */
function cordPath(c: Ctx, x0: number, y0: number, x1: number, y1: number, amp: number, waves: number, ph: number): void {
  const d = Math.hypot(x1 - x0, y1 - y0) || 1;
  const n = Math.max(6, Math.min(48, Math.ceil(d / 14)));
  const nx = -(y1 - y0) / d;
  const ny = (x1 - x0) / d;
  c.beginPath();
  c.moveTo(x0, y0);
  for (let i = 1; i <= n; i++) {
    const u = i / n;
    const w = Math.sin(u * Math.PI) * Math.sin(u * waves * TAU + ph) * amp;
    c.lineTo(lerp(x0, x1, u) + nx * w, lerp(y0, y1, u) + ny * w);
  }
}
/** 腰に回した糸の輪。half: 1=手前 -1=奥 */
function loop(c: Ctx, x: number, y: number, rx: number, ry: number, half: 1 | -1, slip: number): void {
  c.beginPath();
  c.ellipse(x, y, rx, ry, 0, half > 0 ? 0 : Math.PI, half > 0 ? Math.PI : TAU);
  cord(c, 0.82, slip);
}
const drawTie: PartDraw = (c, p) => {
  const t = p.t;
  posePair(p, t);
  const o = pair;
  const a = c.globalAlpha;
  c.translate(-p.x, -p.y);
  const prey = p.c & 3;
  const other = p.c >> 2;
  const hx = o.ax + o.dir * 14;
  const hy = o.ay + 5;
  if (t < TIE.hit) {
    if (t < TIE.throw) {
      // 投げ縄が飛んでいく
      const u = easeOut(t / TIE.throw);
      const tx = lerp(hx, p.ox, u);
      const ty = lerp(hy, p.oy, u);
      cordPath(c, hx, hy, tx, ty, 12, 1.5, t * 90);
      cord(c, 1, 0);
      loop(c, tx, ty, 15, 8, 1, 0);
      loop(c, tx, ty, 15, 8, -1, 0);
    } else {
      const shake = Math.exp(-9 * (t - TIE.throw));
      const tight = 1 + 0.5 * Math.exp(-40 * (t - TIE.throw));
      // 引きぬかれる勢いの線
      const bx = o.bx;
      const by = o.by;
      posePair(p, t - 0.05);
      const gx = o.bx - bx;
      const gy = o.by - by;
      const far = Math.hypot(gx, gy);
      posePair(p, t);
      if (t > TIE.pull && far > 14) {
        const L = Math.min(130, far * 1.1 + 24);
        for (let i = -2; i <= 2; i++) {
          c.strokeStyle = i & 1 ? PAL.paperL : HERO_L[prey];
          c.lineWidth = i & 1 ? 2 : 3.6;
          const k = L * (1 - Math.abs(i) * 0.2);
          const nx = (-gy / far) * i * 6.5;
          const ny = (gx / far) * i * 6.5;
          c.beginPath();
          c.moveTo(bx + nx + (gx / far) * 14, by + ny + (gy / far) * 14);
          c.lineTo(bx + nx + (gx / far) * k, by + ny + (gy / far) * k);
          c.stroke();
        }
      }
      c.save();
      c.translate(o.bx, o.by);
      c.rotate(o.br);
      c.scale(1 / Math.sqrt(o.bs), o.bs);
      loop(c, 0, 7, 12.5 * tight, 4.5 * tight, -1, 0);
      c.restore();
      cordPath(c, hx, hy, o.bx, o.by + 6, 11 * shake, Math.max(1.5, Math.min(6, Math.hypot(o.bx - hx, o.by - hy) / 90)), t * 160);
      cord(c, 1, -t * 420);
      c.save();
      c.translate(o.bx, o.by);
      c.rotate(o.br);
      c.scale(1 / Math.sqrt(o.bs), o.bs);
      soul(c, prey, 1, t);
      c.globalAlpha = a;
      loop(c, 0, 7, 12.5 * tight, 4.5 * tight, 1, 0);
      c.restore();
    }
    c.save();
    c.translate(o.ax, o.ay);
    c.rotate(o.ar);
    soul(c, other, 4, t, o.dir * 6);
    c.restore();
    c.globalAlpha = a;
    return;
  }
  const q = t - TIE.hit;
  const mx = (o.ax + o.bx) / 2;
  const my = (o.ay + o.by) / 2 + 13;
  const rx = Math.abs(o.bx - o.ax) / 2 + 11;
  const squeeze = 1 + 0.35 * Math.exp(-14 * q);
  loop(c, mx, my, rx * squeeze, 5, -1, 0);
  for (let i = 0; i < 2; i++) {
    c.save();
    c.translate(i ? o.bx : o.ax, i ? o.by : o.ay);
    c.rotate(i ? o.br : o.ar);
    if (q < 0.09) c.scale(1 - 0.24 * (1 - q / 0.09), 1 + 0.2 * (1 - q / 0.09)); // ぶつかってつぶれる
    soul(c, i ? prey : other, i ? 2 : 3, t + i);
    c.restore();
    c.globalAlpha = a;
  }
  loop(c, mx, my, rx * squeeze, 5, 1, 0);
  // 汗。てへ、の横に1つ
  drawShape(c, 'sweat', PAL.sky, o.ax - o.dir * 13, o.ay - 12 - Math.sin(q * 5) * 2, 0.55 * outBack(clamp01((q - 0.1) / 0.12), 2), -o.dir * 0.5);
  drawShape(c, 'bow', PAL.red, mx, my + 7, 0.72 * outBack(q / 0.17, 3.2), Math.sin(q * 26) * 0.16 * Math.exp(-5 * q));
};
const moveTie: PartMove = (p, dt, k) => {
  const t = p.t;
  const prey = p.c & 3;
  const other = p.c >> 2;
  if (t > TIE.pull + 0.03 && t < TIE.hit - 0.01) {
    // 通り道に、煙と紙切れを残す。遠くから速く飛ぶときも、間が空かないようにする
    posePair(p, t - dt);
    const x = pair.bx;
    const y = pair.by;
    posePair(p, t);
    const n = Math.min(5, 1 + Math.floor(Math.hypot(pair.bx - x, pair.by - y) / 34));
    for (let i = 0; i < n; i++) {
      const u = (i + 0.5) / n;
      puff(k, PUFF[prey], lerp(x, pair.bx, u) + k.r(-5, 5), lerp(y, pair.by, u) + k.r(-6, 12), k.r(0.32, 0.58), k.r(0.26, 0.42));
      if (i < 2) scrap(k, HERO[prey], x, y, k.r(0, TAU), k.r(20, 90), 0.5);
    }
  }
  if (p.d === 0 && t >= TIE.hit) {
    p.d = 1;
    posePair(p, TIE.hit);
    const x = (pair.ax + pair.bx) / 2;
    const y = (pair.ay + pair.by) / 2;
    k.flash(x, y, 52, PAL.gold, 0.13);
    k.ring(x, y, 62, PAL.red, 0.34, 9);
    burst(k, x, y, 12, PAL.paperL, PAL.goldL, 30, 520);
    for (let i = 0; i < 6; i++) {
      const s = k.add('star', i & 1 ? PAL.gold : HERO[i & 2 ? prey : other], x, y, k.r(0.5, 0.75));
      k.shoot(s, UP + (i - 2.5) * 0.5 + k.r(-0.12, 0.12), k.r(190, 280));
      s.g = 640;
      s.vr = k.sign() * k.r(5, 11);
      s.size = k.r(0.5, 0.86);
      s.pop = 0.08;
      s.out = 0.2;
    }
    for (let i = 0; i < 7; i++) scrap(k, i & 1 ? HERO[prey] : HERO[other], x, y, UP + k.r(-1.4, 1.4), k.r(120, 260), 0.8);
  }
};

// ======== 使い回す小さな撒き方 ========

/** 紙切れを1枚、ang へ飛ばす */
function scrap(k: PartKit, color: string, x: number, y: number, ang: number, sp: number, size: number): Part {
  const p = k.add('scrap', color, x, y, k.r(0.6, 1));
  k.shoot(p, ang, sp);
  p.g = 620;
  p.drag = 1.6;
  p.frame = ((Math.random() * 3) | 0) * 2;
  p.flip = k.r(0, TAU);
  p.vf = k.r(10, 21);
  p.rot = k.r(0, TAU);
  p.vr = k.r(-8, 8);
  p.size = size * k.r(0.75, 1.2);
  p.out = 0.16;
  return p;
}
/** 中心から外へ走る線。漫画の集中線 */
function burst(k: PartKit, x: number, y: number, n: number, c0: string, c1: string, r0: number, sp: number): void {
  const a0 = k.r(0, TAU);
  for (let i = 0; i < n; i++) {
    const a = a0 + ((i + k.r(-0.25, 0.25)) / n) * TAU;
    const p = k.add('streak', i & 1 ? c0 : c1, x + Math.cos(a) * r0, y + Math.sin(a) * r0, k.r(0.18, 0.3));
    k.shoot(p, a, sp * k.r(0.75, 1.25));
    p.drag = 9;
    p.aim = true;
    p.stretch = 0.42;
    p.size = k.r(0.8, 1.35);
    p.out = 0.14;
  }
}
/** もくもくを1つ */
function puff(k: PartKit, color: string, x: number, y: number, size: number, life: number): Part {
  const p = k.add(Math.random() < 0.5 ? 'puff' : 'puff2', color, x, y, life);
  p.size = size;
  p.anim = 1;
  p.pop = 0.07;
  p.out = 0.05;
  return p;
}

// ======== 主役のための効果 ========

/** 画面の縁から噴き上がる、色つきの光の束。a=だれか b=高さ。根元から先に消え、先だけが飛び去る */
const drawBlast: PartDraw = (c, p) => {
  const u = p.t / p.life;
  const up = easeOut(u * 2.4);
  const root = smooth((u - 0.22) / 0.78);
  for (let k = 0; k < 3; k++) {
    c.fillStyle = k === 0 ? HERO[p.a] : k === 1 ? HERO_L[p.a] : PAL.paperL;
    c.beginPath();
    for (let i = 0; i < 11; i++) {
      const a = (i - 5) * 0.2 + (i & 1 ? 0.03 : -0.02);
      const big = 1 - Math.abs(i - 5) * 0.09;
      const L = p.b * up * (i & 1 ? 0.62 : 1) * big * (1 - k * 0.13);
      const r0 = L * root * 0.96;
      const w = (i & 1 ? 9 : 15) * big * (1 - root * 0.8) * (1 - k * 0.3);
      // 先のとがった筆の形。いちばん太い所は先寄り
      const m = lerp(r0, L, 0.62);
      const sx = Math.sin(a);
      const sy = -Math.cos(a);
      c.moveTo(sx * r0, sy * r0);
      c.quadraticCurveTo(sx * lerp(r0, L, 0.3) - sy * w * 0.62, sy * lerp(r0, L, 0.3) + sx * w * 0.62, sx * m - sy * w * 0.5, sy * m + sx * w * 0.5);
      c.lineTo(sx * L, sy * L);
      c.lineTo(sx * m + sy * w * 0.5, sy * m - sx * w * 0.5);
      c.quadraticCurveTo(sx * lerp(r0, L, 0.3) + sy * w * 0.62, sy * lerp(r0, L, 0.3) - sx * w * 0.62, sx * r0, sy * r0);
    }
    c.fill();
  }
};

/** 飛んでいく紙の色。体・はちまきや腹巻き */
const BITS = [
  [PAL.tabi, PAL.tabi, PAL.tabiL, PAL.tabi, '#2f8a5c', '#80492f'],
  [PAL.michi, PAL.michi, PAL.michiL, PAL.michi, PAL.indigo, PAL.paperL],
  [PAL.zure, PAL.zure, PAL.zureL, PAL.zure, PAL.gold, PAL.paperL],
  [PAL.nasake, PAL.nasake, PAL.nasakeL, PAL.nasake, '#e23a6e', PAL.paperL],
] as const;
/** 弾けたときに飛んでいく、頭の飾りと履き物 */
const HEADGEAR = ['kasa', 'hachimaki', 'mage', 'ribbon'] as const;
const FOOTGEAR = ['waraji', 'tabi', 'geta', 'pokkuri'] as const;

// 主役がやられて弾ける。a=だれか。鉢巻きや魂まで飛ぶので、敵や物には使わない('smoke' を使う)
registerPart('poof', (k, x, y, a) => {
  const who = seatOf(a);
  const col = HERO[who];
  // 穴に落ちるなど、画面のすぐ外でやられたら、縁から噴き上げて見せる
  const v = k.view;
  const ex = Math.max(v.x0, Math.min(v.x1, x));
  const ey = Math.max(v.y0, Math.min(v.y1, y));
  const far = Math.hypot(ex - x, ey - y);
  const edge = far > 6 && far < 170;
  const dir = edge ? Math.atan2(ey - y, ex - x) : UP;
  const fan = edge ? 0.62 : 1.5; // 紙の散る幅
  const pow = edge ? 1.75 : 1;
  if (edge) {
    x = ex;
    y = ey;
    const q = k.draw(drawBlast, x, y, 0.5);
    q.a = who;
    q.b = 190;
    q.rot = dir - UP;
    k.ring(x, y, 84, col, 0.4, 12);
  } else {
    k.flash(x, y, 50, HERO_L[who], 0.13);
    k.ring(x, y, 64, col, 0.36, 10);
    burst(k, x, y, 14, PAL.paperL, HERO_L[who], 20, 560);
  }
  // 煙。白い紙に本人の色の影。3つに1つは本人の色そのもの
  for (let i = 0; i < 12; i++) {
    const ang = edge ? dir + (i / 11 - 0.5) * 2.7 : (i / 12) * TAU + k.r(-0.2, 0.2);
    const p = puff(k, i % 3 === 0 ? col : PUFF[who], x + Math.cos(ang) * 9, y + Math.sin(ang) * 9, k.r(0.62, 1.06), k.r(0.42, 0.68));
    k.shoot(p, ang, k.r(110, 250) * (edge ? 1.3 : 1));
    p.drag = 6.5;
    p.g = -50;
  }
  for (let i = 0; i < 18; i++) scrap(k, BITS[who][i % 6], x, y, dir + k.r(-fan, fan), k.r(170, 430) * pow, 1);
  // 身につけていた物が飛んでいく
  const top = k.add(HEADGEAR[who], PAL.paperL, x, y - (edge ? 0 : 14), 0.95);
  k.shoot(top, dir + k.r(-0.3, 0.3), k.r(330, 390) * (edge ? 1.5 : 1));
  top.g = 800;
  top.drag = 0.4;
  top.vr = k.sign() * k.r(7, 11);
  if (who === 1) {
    top.anim = 2;
    top.fps = 18;
  }
  top.size = 1.05;
  top.out = 0.2;
  for (const s of [-1, 1]) {
    const p = k.add(FOOTGEAR[who], PAL.paperL, x + s * 6, y + (edge ? 0 : 10), k.r(0.75, 0.9));
    k.shoot(p, dir + s * k.r(0.45, 0.85) * (edge ? 0.5 : 1), k.r(250, 340) * (edge ? 1.5 : 1));
    p.g = 860;
    p.drag = 0.4;
    p.vr = s * k.r(11, 18);
    p.size = 1.05;
    p.out = 0.16;
  }
  // 同じ瞬間に道連れの糸が出ていれば、魂は糸の方が描く
  const tie = k.find(drawTie, x, y, 190, 0.03);
  if (tie) {
    tie.c = (tie.c & 12) | who;
    return;
  }
  const s = k.draw(drawSoul, x, y, 1.15);
  s.a = who;
  s.top = true;
  s.wait = 0.05;
  s.pop = 0.16;
  s.out = 0.16;
  k.shoot(s, dir, edge ? 420 : 170);
  s.drag = edge ? 4.6 : 4;
  s.g = -70;
  s.sway = 22;
  s.swayF = 7;
});

// 道連れの赤い糸。x,y=引っぱられる相方 a,b=先にやられた方。相方の poof は、同じ瞬間に、この後で出す
registerPart('thread', (k, x, y, a = x, b = y) => {
  const v = k.view;
  // 先にやられた方の魂が残っていれば、その場所から投げる
  const s = k.find(drawSoul, a, b, 240);
  let cast = 1 << 2; // 引っぱる人が分からないときは、ミチがタビを引っぱる
  if (s) {
    a = s.x;
    b = s.y;
    cast = (s.a << 2) | (s.a ? 0 : 1); // 引っぱられる人は、すぐ後の poof が書き入れる
    s.life = s.t; // 糸の方が続きを描く
    s.alpha = 0;
  } else b -= 26;
  if (b > v.y1 - 40 && b < v.y1 + 170) b = v.y1 - 40;
  if (y > v.y1 - 8 && y < v.y1 + 170) y = v.y1 - 8;
  // 近すぎると引っぱる絵にならないので、少し離れた所から始める
  const d = Math.hypot(x - a, y - b);
  if (d < 56) {
    x = a + (x < a ? -56 : 56);
    y = Math.min(y, b + 20);
  }
  const p = k.draw(drawTie, x, y, TIE.life);
  p.a = a;
  p.b = b;
  p.c = cast;
  p.move = moveTie;
  p.top = true;
  p.out = 0.13;
  p.fade = true;
});

// 灯籠から2人が戻る。a=だれか
registerPart('respawn', (k, x, y, a) => {
  const who = seatOf(a);
  const col = HERO[who];
  // 前の失敗の名残は、ここで片づける
  k.finish(drawTie, 0.1);
  k.finish(drawSoul, 0.1);
  k.glow(x, y, 62, who === 1 ? PAL.lantern : HERO_L[who], 0.6);
  k.flash(x, y, 40, HERO_L[who], 0.12).front = false;
  k.ring(x, y, 50, col, 0.42, 8).front = false;
  for (const s of [-1, 1])
    for (let i = 0; i < 2; i++) {
      const p = puff(k, PUFF[who], x + s * 6, y + 15, k.r(0.34, 0.56), k.r(0.32, 0.46));
      k.shoot(p, s > 0 ? -0.12 : Math.PI + 0.12, k.r(90, 180) * (1 + i * 0.5));
      p.drag = 7;
    }
  // 紙の帯が、体に沿ってくるくると立ちのぼる
  for (let i = 0; i < 9; i++) {
    const p = k.add('strip', i % 3 === 0 ? PAL.gold : i % 3 === 1 ? col : PAL.paperL, x + (i & 1 ? 1 : -1) * k.r(11, 21), y + k.r(4, 18), k.r(0.4, 0.72));
    k.shoot(p, UP, k.r(120, 260));
    p.drag = 2.4;
    p.sway = 46;
    p.swayF = 13;
    p.vf = k.r(9, 16);
    p.flip = k.r(0, TAU);
    p.rot = k.r(-0.5, 0.5);
    p.size = k.r(0.5, 0.85);
    p.out = 0.2;
  }
  // きらきらは、顔にかからないよう体のまわりだけ
  for (let i = 0; i < 6; i++) {
    const ang = UP + (i - 2.5) * 0.72 + k.r(-0.15, 0.15);
    const p = k.add('twinkle', i & 1 ? PAL.paperL : HERO_L[who], x + Math.cos(ang) * k.r(23, 31), y + Math.sin(ang) * k.r(26, 34), k.r(0.26, 0.4));
    p.wait = i * 0.03;
    p.size = k.r(0.4, 0.75);
    p.pop = 0.1;
    p.out = 0.18;
    p.vy = -20;
  }
});

// 走る足もと。a=進む向き(-1/1)
registerPart('run', (k, x, y, a) => {
  const dir = a === undefined ? k.sign() : a < 0 ? -1 : 1;
  const p = puff(k, DUST, x - dir * 5, y - 2, k.r(0.2, 0.32), k.r(0.26, 0.36));
  p.vx = -dir * k.r(30, 70);
  p.vy = -k.r(12, 34);
  p.drag = 3;
  if (Math.random() < 0.45) grit(k, DUST, x - dir * 4, y - 1, UP - dir * k.r(0.5, 1), k.r(60, 120));
});
/** 小石を1つ、はねさせる */
function grit(k: PartKit, color: string, x: number, y: number, ang: number, sp: number): Part {
  const p = k.add('grit', color, x, y, k.r(0.35, 0.6));
  k.shoot(p, ang, sp);
  p.g = 620;
  p.vr = k.r(-14, 14);
  p.frame = (Math.random() * 3) | 0;
  p.size = k.r(0.6, 1.05);
  p.floor = y + 1;
  p.bounce = 0.45;
  p.out = 0.12;
  return p;
}
// 踏みきり。足もとの土を後ろへけって、上へ線が2本
registerPart('jump', (k, x, y) => {
  for (const s of [-1, 1]) {
    const p = puff(k, DUST, x + s * 5, y - 2, k.r(0.34, 0.46), k.r(0.28, 0.38));
    k.shoot(p, s > 0 ? 0.1 : Math.PI - 0.1, k.r(80, 130));
    p.drag = 6;
    grit(k, DUST, x + s * 4, y - 1, UP + s * k.r(0.7, 1.1), k.r(80, 140));
    const q = k.add('streak', PAL.paperL, x + s * 9, y - 6, 0.17);
    q.vy = -230;
    q.drag = 5;
    q.aim = true;
    q.stretch = 0.35;
    q.size = 0.75;
  }
  const p = puff(k, DUST, x, y - 1, 0.3, 0.3);
  p.vy = 14;
});
// 着地。a=強さ 0〜1。強いほど横へ大きく広がり、土も跳ねる
registerPart('land', (k, x, y, a = 0.6) => {
  const hard = clamp01(a);
  const n = hard > 0.8 ? 4 : 2;
  for (const s of [-1, 1])
    for (let i = 0; i < n; i++) {
      const p = puff(k, DUST, x + s * 5, y - 3, (0.52 - i * 0.07) * (0.72 + hard * 0.5), k.r(0.3, 0.42) + hard * 0.08);
      k.shoot(p, s > 0 ? -k.r(0.02, 0.24) : Math.PI + k.r(0.02, 0.24), (70 + i * 62) * (0.7 + hard * 0.75));
      p.drag = 6;
    }
  if (hard <= 0.8) return;
  const q = k.ring(x, y - 1, 38, DUST, 0.3, 6);
  q.c = 0.26;
  for (let i = 0; i < 7; i++) grit(k, i & 1 ? DUST : PAL.wood, x + k.r(-10, 10), y - 2, UP + k.r(-0.9, 0.9), k.r(130, 260));
});
// ふんばり・ひび・揺れの土ぼこり。a=広がり(px)
registerPart('dust', (k, x, y, a) => {
  const w = a || 16;
  const n = Math.min(12, 4 + Math.round(w / 12));
  for (let i = 0; i < n; i++) {
    const s = i & 1 ? 1 : -1;
    const p = puff(k, DUST, x + s * k.r(0, w), y - 2, k.r(0.26, 0.5), k.r(0.32, 0.5));
    p.vx = s * k.r(16, 60);
    p.vy = -k.r(8, 36);
    p.drag = 2.4;
  }
  for (let i = 0; i < n / 2; i++) grit(k, DUST, x + k.r(-w, w), y - 2, UP + k.r(-0.8, 0.8), k.r(50, 130));
});

// ======== 祝いと感情 ========

const PARTY = [PAL.michi, PAL.gold, PAL.zure, PAL.paperL, PAL.pink, PAL.indigoL, PAL.leafL] as const;
// 紙吹雪。a=幅。b が 1 なら幅いっぱいに上から降り、それ以外は1点から噴き上がる
registerPart('confetti', (k, x, y, a, b) => {
  const rain = b === 1;
  const w = a || (rain ? 400 : 60);
  if (!rain) {
    k.flash(x, y, 46, PAL.gold, 0.13);
    k.ring(x, y, 70, PAL.goldL, 0.4, 8);
  }
  for (let i = 0; i < 64; i++) {
    const tape = i % 9 === 0;
    const kind = tape ? 'tape' : i % 5 === 0 ? 'chip' : i % 3 === 0 ? 'scrap' : 'strip';
    const p = k.add(kind, PARTY[i % PARTY.length], x, y, k.r(1.5, 2.5));
    if (rain) {
      p.x += k.r(-w / 2, w / 2);
      p.y -= k.r(0, 90);
      p.vy = k.r(20, 90);
      p.wait = k.r(0, 0.7);
    } else k.shoot(p, UP + k.r(-0.95, 0.95), k.r(240, 780) * (tape ? 0.8 : 1));
    // はじめは勢いよく、そのあとは紙らしくゆっくり落ちる
    p.g = 250;
    p.drag = 2.6;
    p.sway = k.r(30, 80);
    p.swayF = k.r(3, 6);
    p.rot = k.r(0, TAU);
    p.vr = k.r(-3, 3);
    p.size = k.r(0.72, 1.12);
    p.out = 0.3;
    if (tape) {
      p.anim = 2;
      p.fps = 14;
      p.life = k.r(1.9, 2.6);
    } else {
      p.flip = k.r(0, TAU);
      p.vf = k.sign() * k.r(5, 13);
    }
  }
});
const GLINT = [PAL.gold, PAL.lantern, PAL.zureL, PAL.pink, PAL.paperL, PAL.sky] as const;
// きらきら。a=広がり(px) b=色(0金 1朱 2青緑 3桃 4白 5空)
registerPart('sparkle', (k, x, y, a, b) => {
  const w = a || 20;
  const col = GLINT[(b ?? 0) % GLINT.length];
  for (let i = 0; i < 8; i++) {
    // 外側ほど遅れて光る
    const ang = (i * 2.4 + k.r(-0.4, 0.4)) % TAU;
    const d = w * Math.sqrt((i + 0.6) / 8) * k.r(0.8, 1.15);
    const p = k.add('twinkle', i % 3 === 2 ? PAL.paperL : col, x + Math.cos(ang) * d, y + Math.sin(ang) * d, k.r(0.26, 0.44));
    p.wait = i * 0.035;
    p.size = k.r(0.5, 1) * (1 - i * 0.05);
    p.pop = 0.1;
    p.out = 0.2;
    p.vy = -k.r(10, 34);
    p.vr = k.r(-1.4, 1.4);
  }
  for (let i = 0; i < 5; i++) {
    const p = k.add('ember', col, x, y, k.r(0.4, 0.7));
    k.shoot(p, k.r(0, TAU), k.r(40, 110) * (0.6 + w / 50));
    p.drag = 2.6;
    p.g = 60;
    p.out = 0.3;
  }
});
/** 拾った物の後ろで回る光の筋 */
const drawRays: PartDraw = (c, p) => {
  const u = p.t / p.life;
  const L = p.a * outBack(u * 3, 1.4) * (1 - smooth((u - 0.6) / 0.4));
  c.rotate(p.t * 1.6);
  c.fillStyle = p.color;
  c.globalAlpha *= 0.85;
  c.beginPath();
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * TAU;
    c.moveTo(0, 0);
    c.lineTo(Math.cos(a - 0.14) * L, Math.sin(a - 0.14) * L);
    c.lineTo(Math.cos(a + 0.14) * L, Math.sin(a + 0.14) * L);
  }
  c.fill();
};
// 具の色。梅 鮭 昆布 たらこ おかか 高菜 ツナ 明太子
const GU = [PAL.ume, '#ff9a6b', '#33543f', PAL.pink, '#b0683a', PAL.leaf, PAL.strawL, PAL.red] as const;
// 具を拾った。おむすびが硬貨のように回って跳ね上がる。a=具の番号
registerPart('coin', (k, x, y, a) => {
  const col = GU[(a ?? 0) % GU.length];
  const r = k.draw(drawRays, x, y - 34, 0.72);
  r.a = 34;
  r.color = PAL.goldL;
  r.wait = 0.06;
  k.flash(x, y, 30, PAL.gold, 0.11);
  k.ring(x, y, 36, PAL.gold, 0.32, 6);
  const p = k.add('onigiri', col, x, y, 0.82);
  p.vy = -245;
  p.g = 420;
  p.drag = 1.4;
  p.vf = 17;
  p.top = true;
  p.size = 1.05;
  p.pop = 0.1;
  p.out = 0.14;
  for (let i = 0; i < 9; i++) {
    const q = k.add('chip', i % 3 === 0 ? PAL.paperL : PAL.gold, x, y, k.r(0.5, 0.8));
    k.shoot(q, UP + (i - 4) * 0.3 + k.r(-0.1, 0.1), k.r(150, 270));
    q.g = 620;
    q.vf = k.r(12, 20);
    q.flip = k.r(0, TAU);
    q.size = k.r(0.5, 0.85);
    q.out = 0.16;
  }
});
// 星が飛び出す(頭をぶつけた、踏んだ)。a=個数
registerPart('star', (k, x, y, a) => {
  const n = a || 5;
  k.flash(x, y, 24, PAL.goldL, 0.1);
  for (let i = 0; i < n; i++) {
    const p = k.add('star', i % 3 === 1 ? PAL.michiL : PAL.gold, x, y, k.r(0.5, 0.72));
    k.shoot(p, UP + (n > 1 ? i / (n - 1) - 0.5 : 0) * 2.5 + k.r(-0.14, 0.14), k.r(150, 240));
    p.g = 560;
    p.drag = 0.8;
    p.vr = k.sign() * k.r(4, 10);
    p.size = k.r(0.42, 0.74);
    p.pop = 0.09;
    p.out = 0.2;
  }
});
// ハートがゆらゆら昇る。a=個数
registerPart('heart', (k, x, y, a) => {
  const n = a || 5;
  for (let i = 0; i < n; i++) {
    const p = k.add('heart', i % 3 === 2 ? PAL.pink : PAL.ume, x + k.r(-16, 16), y + k.r(-6, 6), k.r(0.9, 1.35));
    p.wait = i * 0.07;
    p.vy = -k.r(55, 95);
    p.drag = 0.5;
    p.sway = 26;
    p.swayF = k.r(4, 6);
    p.rot = k.r(-0.3, 0.3);
    p.size = k.r(0.5, 0.95);
    p.pop = 0.2;
    p.out = 0.16;
  }
});
// 冷や汗。x,y=頭のあたり a=飛ぶ向き(-1/1。省略で両側)
registerPart('sweat', (k, x, y, a) => {
  for (let i = 0; i < 4; i++) {
    const s = a ? (a < 0 ? -1 : 1) : i & 1 ? 1 : -1;
    const p = k.add('sweat', PAL.sky, x + s * (6 + i * 2), y - 4 + i, k.r(0.42, 0.56));
    k.shoot(p, UP + s * (0.55 + i * 0.24), k.r(95, 145));
    p.wait = (i >> 1) * 0.06;
    p.g = 380;
    p.rot = s * (0.7 + i * 0.16);
    p.vr = s * 1.4;
    p.size = k.r(0.5, 0.74);
    p.pop = 0.09;
    p.out = 0.12;
  }
});

// ======== 物と自然 ========

// 壊れる。a=材質(0=床の板 1=土のブロック 2=岩 3=木箱 4=焼き物 5=氷 6=赤い張り子 7=わら) b=幅(px)
// 並びは [形, 色, 煙の色, 4つに1つ混ぜる色]
const RUBBLE: readonly (readonly [string, string, string, string])[] = [
  ['plank', PAL.wood, DUST, PAL.woodD],
  ['chunk', '#c08a5a', DUST, PAL.woodD],
  ['chunk', PAL.stone, STEAM, mix(PAL.stone, PAL.ink, 0.25)],
  ['plank', PAL.woodL, DUST, PAL.wood],
  ['chunk', PAL.paperL, STEAM, PAL.indigo],
  ['chunk', PAL.waterL, PAL.paperL, PAL.paperL],
  ['scrap', PAL.red, PAL.paperL, PAL.paperL],
  ['streak', PAL.straw, DUST, PAL.strawL],
];
registerPart('break', (k, x, y, a, b) => {
  const [shape, col, smoke, alt] = RUBBLE[(a ?? 1) % RUBBLE.length];
  const w = (b || (a === 2 ? 80 : 32)) / 2;
  const big = Math.min(1.7, 0.7 + w / 48);
  k.flash(x, y, 20 + w * 0.7, PAL.paperL, 0.09);
  for (let i = 0; i < 6; i++) {
    const p = puff(k, smoke, x + k.r(-w, w), y + k.r(-w, w) * 0.5, k.r(0.42, 0.72) * big, k.r(0.36, 0.56));
    k.shoot(p, k.r(0, TAU), k.r(30, 90));
    p.drag = 3;
    p.g = -30;
  }
  const n = Math.min(20, 8 + Math.round(w / 5));
  for (let i = 0; i < n; i++) {
    const side = k.r(-1, 1);
    const p = k.add(shape, i % 4 === 3 ? alt : col, x + side * w * 0.8, y + k.r(-6, 6), k.r(0.6, 1));
    k.shoot(p, UP + side * 0.9 + k.r(-0.2, 0.2), k.r(110, 300));
    p.g = 860;
    p.rot = k.r(0, TAU);
    p.vr = k.r(-13, 13);
    p.frame = shape === 'streak' ? 0 : (Math.random() * (shape === 'plank' ? 3 : 4)) | 0;
    p.size = k.r(0.5, 1) * big * (i < 3 ? 1.25 : 0.85);
    p.out = 0.16;
  }
  for (let i = 0; i < 8; i++) grit(k, col, x + k.r(-w, w), y, UP + k.r(-1.2, 1.2), k.r(100, 280)).floor = 1e9;
});
// 水しぶき。x,y=水面 a=強さ(省略1)
registerPart('splash', (k, x, y, a) => {
  const s = a || 1;
  const crown = k.add('crown', PAL.water, x, y - 33 * s, 0.52);
  crown.size = s;
  crown.anim = 1;
  crown.out = 0;
  for (let i = 0; i < 2; i++) {
    const q = k.ring(x, y, (38 + i * 20) * s, i ? PAL.waterL : PAL.paperL, 0.5 + i * 0.16, 4.4 - i);
    q.c = 0.24;
    q.wait = i * 0.08;
  }
  for (let i = 0; i < 13; i++) {
    const p = k.add('drop', i % 4 === 0 ? PAL.waterL : PAL.water, x + k.r(-9, 9) * s, y - 6, k.r(0.5, 0.8));
    k.shoot(p, UP + (i / 12 - 0.5) * 2 + k.r(-0.1, 0.1), k.r(190, 380) * Math.sqrt(s));
    p.g = 860;
    p.aim = true;
    p.stretch = 0.12;
    p.size = k.r(0.45, 0.95) * s;
    p.out = 0.12;
  }
  for (let i = 0; i < 4; i++) {
    const p = k.add('bubble', PAL.waterL, x + k.r(-20, 20) * s, y + k.r(2, 12), k.r(0.5, 0.9));
    p.wait = k.r(0.1, 0.3);
    p.vy = -k.r(14, 40);
    p.sway = 18;
    p.swayF = 6;
    p.size = k.r(0.35, 0.8);
    p.pop = 0.12;
    p.out = 0.07;
  }
});
// 溶岩がはねる。重くどろりと上がり、湯気を引く。x,y=表面 a=強さ(省略1)
registerPart('lava', (k, x, y, a) => {
  const s = a || 1;
  k.glow(x, y - 10, 90 * s, PAL.orange, 0.7).front = true;
  const crown = k.add('crown', LAVA, x, y - 33 * s, 0.62);
  crown.size = s;
  crown.anim = 1;
  crown.out = 0;
  for (let i = 0; i < 9; i++) {
    const p = k.add('blob', LAVA, x + k.r(-8, 8) * s, y - 4, k.r(0.6, 0.95));
    k.shoot(p, UP + (i / 8 - 0.5) * 1.7 + k.r(-0.1, 0.1), k.r(170, 350) * Math.sqrt(s));
    p.g = 760;
    p.anim = 2;
    p.fps = 10;
    p.size = k.r(0.34, 0.9) * s;
    p.out = 0.2;
  }
  for (let i = 0; i < 12; i++) {
    const p = k.add('ember', i & 1 ? PAL.gold : LAVA, x + k.r(-18, 18) * s, y - 6, k.r(0.7, 1.3));
    p.wait = k.r(0, 0.2);
    k.shoot(p, UP + k.r(-0.5, 0.5), k.r(60, 190));
    p.drag = 1.3;
    p.g = -40;
    p.sway = 40;
    p.swayF = 9;
    p.size = k.r(0.6, 1.1);
    p.out = 0.5;
  }
  for (let i = 0; i < 4; i++) {
    const p = puff(k, ASH, x + k.r(-20, 20) * s, y - 18 * s, k.r(0.5, 0.9) * s, k.r(0.7, 1));
    p.wait = 0.16 + i * 0.07;
    p.vy = -k.r(40, 80);
    p.drag = 0.8;
  }
});
// けむり。a=大きさ(省略1) b が 1 なら黒い煙
registerPart('smoke', (k, x, y, a, b) => {
  const s = a || 1;
  const col = b === 1 ? ASH : STEAM;
  for (let i = 0; i < 11; i++) {
    const core = i > 8; // 真ん中に大きいのを残して、穴あきに見えないようにする
    const ang = (i / 9) * TAU + k.r(-0.3, 0.3);
    const p = puff(k, col, x + Math.cos(ang) * 6 * s, y + Math.sin(ang) * 5 * s, (core ? k.r(1, 1.2) : k.r(0.52, 0.92)) * s, core ? k.r(0.7, 0.9) : k.r(0.45, 0.75));
    k.shoot(p, ang, core ? 14 : k.r(40, 120) * s);
    p.drag = 4;
    p.g = -90;
  }
});
// 火花。a=だれの色か(省略で金) b=飛ぶ向き(ラジアン。省略で全方向)
registerPart('spark', (k, x, y, a, b) => {
  const col = a !== undefined && a >= 0 && a <= 3 ? HERO_L[a | 0] : PAL.gold;
  k.flash(x, y, 20, col, 0.09);
  for (let i = 0; i < 12; i++) {
    const p = k.add('streak', i % 3 === 0 ? PAL.paperL : col, x, y, k.r(0.2, 0.42));
    k.shoot(p, b === undefined ? (i / 12) * TAU + k.r(-0.2, 0.2) : b + k.r(-0.55, 0.55), k.r(150, 380));
    p.drag = 4;
    p.g = 420;
    p.aim = true;
    p.stretch = 0.3;
    p.size = k.r(0.5, 0.95);
    p.out = 0.16;
  }
  for (let i = 0; i < 5; i++) {
    const p = k.add('ember', col, x, y, k.r(0.4, 0.7));
    k.shoot(p, b === undefined ? k.r(0, TAU) : b + k.r(-0.8, 0.8), k.r(60, 170));
    p.g = 360;
    p.drag = 1.4;
    p.out = 0.3;
  }
});
const FIRE = [PAL.goldL, PAL.gold, PAL.orange, PAL.michi, PAL.red] as const;
const PETALS = [PAL.goldL, PAL.pink, PAL.gold, PAL.zureL] as const;
// 爆発。火の玉の外側に、花火の菊が開く。a=半径
registerPart('boom', (k, x, y, a) => {
  const R = a || 60;
  const s = R / 60;
  k.glow(x, y, R * 2.1, PAL.orange, 0.5).front = true;
  k.flash(x, y, R * 1.15, PAL.goldL, 0.14);
  k.ring(x, y, R * 1.3, PAL.paperL, 0.26, 11 * Math.sqrt(s)).d = TAU / 32; // ちぎれた輪が、花びらと重ならない向き
  // 菊の花びら。火の玉の後ろから伸びる
  for (let i = 0; i < 26; i++) {
    const outer = i < 16;
    const ang = (i / (outer ? 16 : 10)) * TAU + (outer ? 0 : 0.3);
    const p = k.add('streak', outer ? PETALS[i & 1] : PETALS[2 + (i & 1)], x + Math.cos(ang) * R * 0.3, y + Math.sin(ang) * R * 0.3, k.r(0.5, 0.72));
    k.shoot(p, ang, R * (outer ? 8.6 : 5.4));
    p.drag = 6.4;
    p.g = 150;
    p.aim = true;
    p.stretch = 0.3;
    p.size = (outer ? 1.35 : 1) * Math.sqrt(s);
    p.out = 0.34;
  }
  // 黒煙は火の玉の後ろから、遅れて昇る
  for (let i = 0; i < 12; i++) {
    const core = i > 8;
    const ang = (i / 9) * TAU;
    const d = core ? 0.12 : 0.36;
    const p = puff(k, ASH, x + Math.cos(ang) * R * d, y + Math.sin(ang) * R * d, (core ? k.r(1.4, 1.7) : k.r(0.8, 1.35)) * s, k.r(0.7, 1.1));
    p.wait = k.r(0.08, 0.2);
    k.shoot(p, ang, k.r(24, 70) * s * (core ? 0.4 : 1));
    p.g = -80;
    p.drag = 1.6;
  }
  for (let i = 0; i < 14; i++) {
    const ang = i * 2.4;
    const d = R * 0.52 * Math.sqrt(i / 14);
    const p = puff(k, FIRE[Math.min(4, (i / 3) | 0)], x + Math.cos(ang) * d, y + Math.sin(ang) * d, k.r(0.85, 1.25) * s * (1.1 - i * 0.03), k.r(0.26, 0.4) + i * 0.012);
    k.shoot(p, ang, d * 2.6);
    p.drag = 5;
  }
  for (let i = 0; i < 10; i++) {
    const p = k.add('ember', i & 1 ? PAL.gold : PAL.orange, x, y, k.r(0.8, 1.3));
    k.shoot(p, k.r(0, TAU), k.r(1.6, 4.4) * R);
    p.drag = 2;
    p.g = 130;
    p.sway = 30;
    p.swayF = 8;
    p.size = k.r(0.7, 1.25);
    p.out = 0.6;
  }
  for (let i = 0; i < 8; i++) grit(k, PAL.inkL, x, y, k.r(0, TAU), k.r(3, 6.5) * R).floor = 1e9;
});
// 輪が広がる。a=半径 b=だれの色か(省略で白)
registerPart('ring', (k, x, y, a, b) => {
  const r = a || 30;
  k.ring(x, y, r, b !== undefined && b >= 0 && b <= 3 ? HERO[b | 0] : PAL.paperL, 0.26 + r * 0.0018, Math.min(9, 3.4 + r * 0.07));
  const q = k.ring(x, y, r * 0.72, PAL.gold, 0.24 + r * 0.0018, Math.min(6, 2 + r * 0.04));
  q.wait = 0.05;
});
const LEAVES = [
  ['momiji', PAL.michi, PAL.orange, PAL.red],
  ['icho', PAL.gold, PAL.gold, PAL.straw],
  ['leaf', PAL.leaf, PAL.leafL, PAL.leaf],
  ['petal', PAL.pink, PAL.pink, '#ffd3da'],
] as const;
// 葉がひらひら落ちる。a=種類(0もみじ 1いちょう 2青葉 3花びら) b=風(px/秒)
registerPart('leaf', (k, x, y, a, b = 0) => {
  const kind = LEAVES[(a ?? 0) % LEAVES.length];
  for (let i = 0; i < 6; i++) {
    const p = k.add(kind[0], kind[1 + (i % 3)], x + k.r(-20, 20), y + k.r(-14, 14), k.r(1.5, 2.4));
    p.vx = b + k.r(-40, 40);
    p.vy = -k.r(10, 90);
    p.g = 120;
    p.drag = 1.9;
    p.sway = k.r(40, 85);
    p.swayF = k.r(2.4, 4);
    p.flip = k.r(0, TAU);
    p.vf = k.sign() * k.r(2.4, 5.4);
    p.rot = k.r(0, TAU);
    p.vr = k.r(-2, 2);
    p.size = k.r(0.55, 0.95);
    p.pop = 0.14;
    p.out = 0.35;
  }
});
// 米粒がはじける。ほかほかの湯気つき。a=粒の数
registerPart('rice', (k, x, y, a) => {
  const n = a || 14;
  for (let i = 0; i < 3; i++) {
    const p = puff(k, PAL.paperL, x + (i - 1) * 9, y - 4, k.r(0.4, 0.62), k.r(0.5, 0.7));
    p.vy = -k.r(40, 70);
    p.wait = i * 0.05;
    p.drag = 1;
  }
  for (let i = 0; i < n; i++) {
    const p = k.add('rice', PAL.rice, x, y, k.r(0.6, 1));
    k.shoot(p, UP + (i / Math.max(1, n - 1) - 0.5) * 2.6 + k.r(-0.16, 0.16), k.r(130, 330));
    p.g = 700;
    p.drag = 0.5;
    p.rot = k.r(0, TAU);
    p.vr = k.r(-12, 12);
    p.size = k.r(0.8, 1.2);
    p.pop = 0.06;
    p.out = 0.14;
  }
});
// 風。先の巻いた線が、向きにそって流れる。a,b=風の速さ(px/フレーム)
registerPart('wind', (k, x, y, a, b = 0) => {
  const vx = a ?? 4;
  const sp = Math.max(1, Math.hypot(vx, b));
  const ang = Math.atan2(b, vx);
  const v = Math.max(110, Math.min(420, sp * 55));
  for (let i = 0; i < 4; i++) {
    const p = k.add(i & 1 ? 'wind2' : 'wind', PAL.paperL, x + k.r(-34, 34), y + (i - 1.5) * 17 + k.r(-5, 5), k.r(0.55, 0.8));
    k.shoot(p, ang, v * k.r(0.75, 1.1));
    p.rot = ang;
    p.wait = i * 0.07;
    p.anim = 1;
    p.out = 0;
    p.size = k.r(0.8, 1.15);
    p.alpha = 0.92;
  }
  for (let i = 0; i < 3; i++) {
    const p = k.add('leaf', i ? PAL.leaf : PAL.leafL, x + k.r(-20, 20), y + k.r(-26, 26), k.r(0.6, 0.9));
    k.shoot(p, ang + k.r(-0.15, 0.15), v * k.r(1, 1.35));
    p.sway = 50;
    p.swayF = 9;
    p.vf = k.r(8, 14);
    p.rot = k.r(0, TAU);
    p.vr = k.r(-6, 6);
    p.size = k.r(0.35, 0.6);
    p.out = 0.2;
  }
});
