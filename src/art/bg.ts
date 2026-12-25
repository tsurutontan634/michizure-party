// 背景の枠組み。情景(scenes/<id>.ts)の層を1回だけ焼き、カメラに合わせてずらしながら奥から重ねる。
// 座標は全部、画面(960x540)。カメラが引いても背景の大きさは変えない(遠くの物は、少し下がっても大きさが変わって見えない)。
// 焼いた絵は、必ず実際の画素にそろえて貼る。端数でずらすと、絵を描く手間が10倍近くになり、切り絵の縁もにじむ。
import { brushOf, whenLost } from './ink.ts';
import type { Theme } from './theme.ts';
import { SCENES } from './scenes/all.ts';
import { clearStamps, stampScale } from './scenes/kit.ts';
import type { BgCam, Scene, SceneLayer } from './scenes/types.ts';
export type { BgCam } from './scenes/types.ts';

// 情景は横長の画面 960x540 で描いてある。縦長の盤面へは drawBackdrop で合わせる
const VIEW_W = 960;
const VIEW_H = 540;

type C2D = CanvasRenderingContext2D;

/** 焼いた1層。大きさは全部、焼いた絵の画素で数える */
interface Sheet {
  l: SceneLayer;
  cv: HTMLCanvasElement;
  /** 絵全体の高さ。cv は上の何も描かれていない所(top 行)を捨ててある */
  h: number;
  top: number;
  /** この行から下は隙間なく不透明。奥の層を描かずに済む */
  full: number;
  /** 下端の色。下端が見える高さまで登ったとき、画面の下まで埋める。色が1つでなければ、その1行を縦に伸ばす */
  foot: string | HTMLCanvasElement | null;
}
interface Baked {
  theme: Theme;
  scene: Scene;
  q: number;
  sheets: Sheet[];
  use: number;
}

// 4K でも、背景は 2 倍の細かさで足りる(主役より少し甘いくらいが、手前が引き立つ)
const MAX_Q = 2;
const KEEP = 2; // 覚えておく舞台の数。境内と、今の舞台
let kept: Baked[] = [];
let useNo = 0;
let resizing = 0;
whenLost(() => {
  kept = [];
  sky = null;
});

const canvas = (w: number, h: number): HTMLCanvasElement => {
  const cv = document.createElement('canvas');
  cv.width = Math.max(1, w);
  cv.height = Math.max(1, h);
  return cv;
};

/** 不透明さを行ごとに調べて、上の空き・隙間なく塗られた行・下端の色を見つける */
function measure(cv: HTMLCanvasElement): { top: number; full: number; foot: string | null } {
  const w = Math.min(320, cv.width);
  const n = Math.max(2, Math.ceil(cv.height / 3));
  const k = brushOf(canvas(w, n));
  k.imageSmoothingQuality = 'medium';
  k.drawImage(cv, 0, 0, w, n);
  const d = k.getImageData(0, 0, w, n).data;
  let top = n;
  let full = n;
  for (let y = n - 1; y >= 0; y--) {
    let lo = 255;
    let hi = 0;
    for (let i = y * w * 4 + 3, e = i + w * 4; i < e; i += 4) {
      const a = d[i];
      if (a < lo) lo = a;
      if (a > hi) hi = a;
    }
    if (hi > 0) top = y;
    if (lo >= 254 && full === y + 1) full = y;
  }
  const s = cv.height / n;
  const o = (n - 1) * w * 4;
  let even = true;
  for (let i = o; i < o + w * 4 && even; i++) even = Math.abs(d[i] - d[o + (i & 3)]) <= 2;
  return {
    // 縮めて調べているので、境目は控えめに見る
    top: Math.max(0, Math.floor((top - 1) * s)),
    full: full >= n ? Infinity : full === 0 ? 0 : Math.min(cv.height, Math.ceil((full + 1) * s)),
    foot: even ? `rgb(${d[o]},${d[o + 1]},${d[o + 2]})` : null,
  };
}

function bakeLayer(l: SceneLayer, theme: Theme, q: number): Sheet {
  let cv = canvas(Math.round(l.w * q), Math.round(l.h * q));
  const k = brushOf(cv);
  k.scale(cv.width / l.w, cv.height / l.h);
  k.lineJoin = k.lineCap = 'round';
  l.draw(k, l.w, l.h, theme);
  const h = cv.height;
  if (l.repeatY) return { l, cv, h, top: 0, full: Infinity, foot: null };
  const m = measure(cv);
  let foot: Sheet['foot'] = null;
  if (m.full < h) {
    foot = m.foot;
    if (!foot) {
      foot = canvas(cv.width, 1);
      brushOf(foot).drawImage(cv, 0, 1 - h);
    }
  }
  let top = 0;
  if (m.top > 24) {
    top = m.top;
    const small = canvas(cv.width, h - top);
    brushOf(small).drawImage(cv, 0, -top);
    cv.width = cv.height = 0; // 大きい絵は、すぐに手放す
    cv = small;
  }
  return { l, cv, h, top, full: m.full, foot };
}

function drop(b: Baked): void {
  for (const s of b.sheets) s.cv.width = s.cv.height = 0;
}
function bakedFor(theme: Theme, px: number): Baked | null {
  const scene = SCENES[theme.bgKey];
  if (!scene) return null;
  const q = Math.min(MAX_Q, px);
  let b = kept.find((k) => k.theme === theme);
  // 窓の大きさを変えている最中は毎回焼き直さず、落ち着いてから焼く
  if (b && Math.abs(b.q - q) > 1e-4) {
    if (++resizing > 12) {
      drop(b);
      kept = kept.filter((k) => k !== b);
      b = undefined;
    }
  } else resizing = 0;
  if (!b) {
    resizing = 0;
    clearStamps();
    while (kept.length >= KEEP) {
      kept.sort((p, r) => r.use - p.use);
      drop(kept.pop()!);
    }
    b = { theme, scene, q, sheets: scene.layers.map((l) => bakeLayer(l, theme, q)), use: 0 };
    kept.push(b);
  }
  b.use = ++useNo;
  stampScale(b.q);
  return b;
}

// 空は、幅1画素の帯に塗ってから横に伸ばす(大きなグラデーションを毎回塗らない)
let sky: { key: string; cv: HTMLCanvasElement } | null = null;
function fillSky(c: C2D, cols: readonly string[], W: number, H: number, y1: number): void {
  const key = `${H}/${cols.join()}`;
  if (sky?.key !== key) {
    const cv = sky?.cv.height === H ? sky.cv : canvas(1, H);
    const k = brushOf(cv, false);
    const g = k.createLinearGradient(0, 0, 0, H);
    cols.forEach((s, i) => g.addColorStop(cols.length < 2 ? 0 : i / (cols.length - 1), s));
    k.fillStyle = g;
    k.fillRect(0, 0, 1, H);
    sky = { key, cv };
  }
  c.drawImage(sky.cv, 0, 0, 1, y1, 0, 0, W, y1);
}

/** 画面座標(960x540)で呼ばれる。空 → 層(奥から) → 動くもの の順に描く */
export function drawBackground(c: C2D, theme: Theme, cam: BgCam, time: number, px: number): void {
  const b = bakedFor(theme, px);
  const m = c.getTransform();
  const k = Math.abs(m.a); // 論理1px が、いま実際の何画素か
  const side = m.a < 0 ? -1 : 1; // 鏡写し(3章)では左右を返して描く
  const W = Math.ceil(VIEW_W * k);
  const H = Math.ceil(VIEW_H * k);
  const ox = Math.round(m.e);
  const oy = Math.round(m.f);
  c.setTransform(side, 0, 0, 1, ox, oy);
  if (!b) {
    fillSky(c, theme.sky, W, H, H);
    c.setTransform(m);
    return;
  }
  const { sheets, scene } = b;
  const n = sheets.length;
  const cx = cam.x + cam.w / 2 - VIEW_W / 2;
  const up = Math.max(0, cam.H - cam.y - cam.h); // 世界の底から、どれだけ登ったか
  // 手前から見ていき、奥の層のうち隠れて見えない行は描かない
  const ys: number[] = [];
  const cuts: number[] = [];
  let floor = H;
  for (let i = n - 1; i >= 0; i--) {
    const { l, full } = sheets[i];
    ys[i] = Math.round((l.bottom - l.h + up * (l.depthY ?? l.depth / 2)) * k);
    cuts[i] = floor;
    if (full !== Infinity) floor = Math.max(0, Math.min(floor, ys[i] + Math.ceil(full * (k / b.q))));
  }
  if (floor > 0) fillSky(c, scene.sky?.(cam, theme) ?? theme.sky, W, H, floor);
  for (let i = 0; i < n; i++) {
    const { l, cv, h, top, foot } = sheets[i];
    // 焼いた細かさと画面がそろっていれば e は 1。そろっていないときも、1枚の幅は必ず整数の画素にして継ぎ目を防ぐ
    const e = Math.abs(k / b.q - 1) < 1e-4 ? 1 : k / b.q;
    const tw = e === 1 ? cv.width : Math.round(cv.width * e);
    const th = Math.round(h * e);
    const y = ys[i];
    const scroll = Math.round((cx * l.depth - (l.drift ?? 0) * time) * k);
    const n0 = Math.floor(scroll / tw);
    const n1 = Math.floor((scroll + W - 1) / tw);
    const v0 = l.repeatY ? Math.floor(-y / th) : 0;
    const v1 = l.repeatY ? Math.floor((cuts[i] - 1 - y) / th) : 0;
    for (let v = v0; v <= v1; v++) {
      const y0 = y + v * th;
      const a = Math.max(0, y0 + Math.floor(top * e));
      const z = Math.min(cuts[i], y0 + th);
      if (z <= a) continue;
      const sy = Math.max(0, (a - y0) / e - top);
      const sh = Math.min(cv.height - sy, (z - a) / e);
      for (let j = n0; j <= n1; j++) {
        const x = j * tw - scroll;
        c.drawImage(cv, 0, sy, cv.width, sh, x, a, tw, z - a);
        if (foot && y0 + th < cuts[i] && typeof foot !== 'string') c.drawImage(foot, 0, 0, cv.width, 1, x, y0 + th, tw, cuts[i] - y0 - th);
      }
    }
    if (typeof foot === 'string' && y + th < cuts[i]) {
      c.fillStyle = foot;
      c.fillRect(0, Math.max(0, y + th), W, cuts[i] - Math.max(0, y + th));
    }
    if (!l.live) continue;
    // 隣の1枚にはみ出した物が画面の端で急に消えないよう、少し外まで見る
    const pad = Math.round(160 * k);
    const a0 = Math.floor((scroll - pad) / tw);
    const a1 = Math.floor((scroll + W + pad) / tw);
    const b0 = l.repeatY ? Math.floor((-y - pad) / th) : 0;
    const b1 = l.repeatY ? Math.floor((H + pad - y) / th) : 0;
    for (let v = b0; v <= b1; v++) {
      const y0 = y + v * th;
      if (y0 > H || y0 + th < -pad) continue;
      for (let j = a0; j <= a1; j++) {
        c.save();
        c.setTransform(side * k, 0, 0, k, ox + side * (j * tw - scroll), oy + y0);
        l.live(c, time, theme, j + v * 7);
        c.restore();
      }
    }
  }
  c.setTransform(m);
  if (scene.live) {
    c.save();
    scene.live(c, cam, time, theme);
    c.restore();
  }
}

/**
 * 屋台の盤面(w×h。省略 540x600)の後ろに、情景を1枚敷く。高さを合わせて、左右は真ん中(pan で左右へずらせる)を切り取る。
 * 呼ぶ側で盤面の外を clip しておくこと。例: drawBackdrop(c, getTheme('ennichi'), time)
 */
export function drawBackdrop(c: C2D, theme: Theme, time: number, o: { w?: number; h?: number; pan?: number; air?: boolean } = {}): void {
  const w = o.w ?? 540;
  const h = o.h ?? 600;
  const k = Math.max(h / VIEW_H, w / VIEW_W);
  const cam = { x: o.pan ?? 0, y: 0, w: VIEW_W, h: VIEW_H, W: VIEW_W, H: VIEW_H } as BgCam;
  c.save();
  c.translate((w - VIEW_W * k) / 2, h - VIEW_H * k);
  c.scale(k, k);
  const m = c.getTransform();
  const px = Math.min(1.5, Math.sqrt(m.a * m.a + m.b * m.b)); // スマホで絵の記憶を食いすぎないように、細かさを抑える
  drawBackground(c, theme, cam, time, px);
  if (o.air) drawAir(c, theme, cam, time, px);
  c.restore();
}

/** キャラより手前の空気(霧、花びら、火の粉など)。弱く、少なく */
export function drawAir(c: C2D, theme: Theme, cam: BgCam, time: number, _px: number): void {
  const s = SCENES[theme.bgKey];
  if (!s?.air) return;
  c.save();
  s.air(c, cam, time, theme);
  c.restore();
}
