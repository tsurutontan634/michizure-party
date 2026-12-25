// 主役4人の一覧を1枚の絵に描く。
//   node tools/gallery.mjs --out a.png                 しぐさ×4人、表情×4人、大きさ、影絵、衣装、丸い顔、ボタンの全部
//   node tools/gallery.mjs --only acts,moods --out a.png   一部だけ(acts moods big odd sizes crowd hats faces fx screens buttons)
//   node tools/gallery.mjs --t 0.4                      しぐさの経過秒をずらす
//   node tools/gallery.mjs --bench                      1人を描く時間を測る(--old <hero.ts> で、別の版と比べる)
//   node tools/gallery.mjs --same <hero.ts>             ミチとヅレの絵が、2人版の hero.ts と同じかを画素で比べる
import { createRequire } from 'node:module';
import { existsSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';

const { chromium } = createRequire('/')('playwright');
const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const a = process.argv.slice(2);
const has = (n) => a.includes(n);
const val = (n, d) => (has(n) ? a[a.indexOf(n) + 1] : d);
const old = val('--old', val('--same', ''));
if (old && !existsSync(old)) throw new Error(`${old} がありません`);

const page = `
import * as H from ${JSON.stringify(join(root, 'src/art/hero.ts'))};
import * as U from ${JSON.stringify(join(root, 'src/art/ui.ts'))};
import * as P from ${JSON.stringify(join(root, 'src/art/parts.ts'))};
import { forgetBaked } from ${JSON.stringify(join(root, 'src/art/ink.ts'))};
import { drawBackdrop } from ${JSON.stringify(join(root, 'src/art/bg.ts'))};
import { THEMES } from ${JSON.stringify(join(root, 'src/art/theme.ts'))};
${old ? `import * as O from ${JSON.stringify(resolve(old))};` : 'const O = null;'}
const ACTS = ['idle','run','jump','fall','duck','push','wall','brace','hang','carry','throw','cheer','sad','panic','dead','sit'];
const MOODS = ['normal','happy','angry','scared','smug','dizzy','sleepy'];
// しぐさごとの、それらしい速さと時刻
const V = { run: [3.3, 0, 0.42], jump: [1.5, -7, 0.08], fall: [1, 8, 0.3], push: [1, 0, 0.3], wall: [0, 0, 0.5], throw: [0, 0, 0.1], idle: [0, 0, 1.2], duck: [0, 0, 0.5], sad: [0, 0, 1], cheer: [0, 0, 0.1] };
const pose = (act, dt = 0) => { const v = V[act] ?? [0, 0, 0.6]; return { act, vx: v[0], vy: v[1], t: v[2] + dt }; };
const mk = (w, h, px) => { const cv = document.createElement('canvas'); cv.width = w * px; cv.height = h * px; const c = cv.getContext('2d'); c.scale(px, px); return [cv, c]; };
const BG = '#5b7f9c';
const sect = {
  acts(c, y, o) {
    ACTS.forEach((act, i) => {
      const cx = 46 + (i % 8) * 180, cy = y + 84 + (i / 8 | 0) * 98;
      U.text(c, act, cx - 40, cy + 8, { size: 9, color: '#fff' });
      for (const who of H.SEATS) H.drawHero(c, { who, x: cx + who * 42 - 18, y: cy - 6, face: 1, scale: 1, ...pose(act, o.t) });
    });
    return 200;
  },
  moods(c, y) {
    MOODS.forEach((mood, i) => {
      const cx = 30 + i * 204;
      U.text(c, mood, cx - 20, y + 88, { size: 9, color: '#fff' });
      for (const who of H.SEATS) H.drawHero(c, { who, x: cx + who * 48, y: y + 76, face: 1, scale: 1.25, act: 'idle', vx: 0, vy: 0, t: 0.3, mood });
    });
    return 96;
  },
  // しぐさを大きく(--who 0,3 で人を選ぶ)
  big(c, y, o) {
    ACTS.forEach((act, i) => o.who.forEach((who, j) => H.drawHero(c, { who, x: 46 + (i % 8) * 181 + j * 88, y: y + 100 + (i / 8 | 0) * 122, face: 1, scale: 2, ...pose(act, o.t) })));
    return 246;
  },
  sizes(c, y) {
    let x = 90;
    for (const px of [160, 80, 40]) for (const who of H.SEATS) {
      H.drawHero(c, { who, x, y: y + 166, face: 1, scale: px / 40, act: 'idle', vx: 0, vy: 0, t: 0.3 });
      x += px * 1.08 + 14;
      if (who === 3) x -= px * 0.4 - 10;
    }
    return 178;
  },
  // 逆さ・回転・透かし・光の輪・つぶれ・のび・目線
  odd(c, y) {
    const q = [{ flipY: true, act: 'fall', vy: -8 }, { angle: 0.7, act: 'jump', vy: -5 }, { alpha: 0.45, act: 'run', vx: 3 }, { aura: '#ffe69a', act: 'cheer' }, { squash: -1, act: 'idle' }, { squash: 1, act: 'jump', vy: -9 }, { look: [-1, -1], act: 'idle' }];
    q.forEach((e, i) => H.SEATS.forEach((who) => H.drawHero(c, { who, x: 26 + i * 208 + who * 49, y: y + (e.flipY ? 14 : 70), face: i & 1 ? -1 : 1, scale: 1, vx: 0, vy: 0, t: 0.3, ...e })));
    return 88;
  },
  // 重なったとき・影絵・色を見分けにくい人の見え方
  crowd(c, y) {
    const row = (g) => { [[0, 'run'], [1, 'jump'], [2, 'run'], [3, 'idle'], [3, 'fall'], [2, 'idle'], [1, 'run'], [0, 'idle'], [0, 'jump'], [3, 'run'], [1, 'idle'], [2, 'fall']].forEach(([who, act], i) => H.drawHero(g, { who, x: 30 + (i % 4) * 21 + (i / 4 | 0) * 118, y: 62 - (act === 'jump' || act === 'fall' ? 10 : 0), face: i % 3 ? 1 : -1, scale: 1, ...pose(act) })); };
    const filt = ['none', 'url(#deut)', 'url(#prot)', 'brightness(0)'];
    filt.forEach((f, i) => {
      const [cv, g] = mk(360, 74, 2);
      row(g);
      c.save();
      c.filter = f;
      c.drawImage(cv, i * 364, y, 360, 74);
      c.restore();
    });
    return 80;
  },
  hats(c, y) {
    for (let hat = 1; hat < 20; hat++) for (const who of H.SEATS) {
      const i = hat - 1;
      H.drawHero(c, { who, x: 24 + (i % 10) * 146 + who * 36, y: y + 78 + (i / 10 | 0) * 84, face: 1, scale: 0.85, act: 'idle', vx: 0, vy: 0, t: 0.3, outfit: { hat, color: hat % 6, fuda: hat % 5 === 0 ? 1 : 0 } });
    }
    return 172;
  },
  faces(c, y) {
    H.SEATS.forEach((w) => MOODS.forEach((m, i) => H.drawFace(c, w, 30 + (w * 7 + i) * 51, y + 32, 17, m)));
    H.SEATS.forEach((w) => H.drawFace(c, w, 30 + w * 26, y + 68, 9, 'normal'));
    return 84;
  },
  // 効果(弾ける・もどる・道連れの糸)、のれん、ふきだし、綱引きの棒
  fx(c, y) {
    const pt = P.createParts();
    const tick = (n) => { for (let i = 0; i < n; i++) pt.update(1 / 60); };
    H.SEATS.forEach((w) => {
      [['poof', 9], ['respawn', 8]].forEach(([n, f], i) => { pt.clear(); pt.emit(n, 60 + w * 110 + i * 440, y + 100, w); tick(f); pt.draw(c, 'back'); pt.draw(c, 'front'); });
    });
    pt.clear(); pt.emit('poof', 940, y + 90, 3); tick(6); pt.emit('thread', 1040, y + 110, 940, y + 90); pt.emit('poof', 1040, y + 110, 0); tick(22); pt.draw(c, 'back'); pt.draw(c, 'front');
    H.SEATS.forEach((w) => U.bubble(c, 1150 + w * 80, y + 50, H.SEAT_NAME[w], { who: w }));
    U.tug(c, 1110, y + 80, 300, 26, 0.6, { a: 3, b: 2, seats: [0, 3], t: 0.3 });
    ['kasa', 'hachimaki', 'mage', 'ribbon', 'waraji', 'tabi', 'geta', 'pokkuri'].forEach((n, i) => P.drawShape(c, n, '#fffcf3', 1130 + i * 38, y + 140, 1));
    return 190;
  },
  screens(c, y) {
    [0.55, 0.98].forEach((k, i) => { c.save(); c.translate(i * 150, y); c.scale(0.26, 0.26); c.beginPath(); c.rect(0, 0, 540, 600); c.clip(); drawBackdrop(c, THEMES.ennichi, 1); U.wipe(c, k); c.restore(); });
    Object.values(THEMES).forEach((th, i) => { c.save(); c.translate(310 + i * 86, y); c.scale(0.155, 0.155); c.beginPath(); c.rect(0, 0, 540, 600); c.clip(); drawBackdrop(c, th, 1, { air: true }); c.restore(); });
    return 160;
  },
  buttons(c, y) {
    let x = 50;
    for (const press of [0, 1]) for (const kind of ['left', 'right', 'jump', 'up', 'down', 'act']) { U.touchButton(c, x, y + 50, kind === 'jump' ? 44 : 36, kind, { press, seat: (x / 80 | 0) % 4, label: kind === 'act' ? 'すくう' : undefined }); x += 98; }
    for (const s of H.SEATS) { U.touchButton(c, x, y + 50, 22, 'jump', { seat: s, off: s === 3 }); x += 52; }
    return 104;
  },
};
window.go = (names, t, who) => {
  const [cv, c] = mk(1460, 1500, ${val('--px', '1.4')});
  c.fillStyle = BG; c.fillRect(0, 0, 1460, 1500);
  let y = 0;
  for (const n of names) y += sect[n](c, y, { t, who });
  const [o, g] = mk(1460, Math.max(10, y), ${val('--px', '1.4')});
  g.setTransform(1, 0, 0, 1, 0, 0); g.drawImage(cv, 0, 0);
  return o.toDataURL('image/png').split(',')[1];
};
const all = (who) => ACTS.map((act) => ({ who, x: 0, y: 0, face: 1, scale: 1, ...pose(act) }));
window.bench = () => {
  const [cv, c] = mk(540, 600, 2);
  const run = (mod, whos) => {
    const list = whos.flatMap((w) => all(w));
    const once = (n) => { const t0 = performance.now(); let k = 0; for (let i = 0; i < n; i++) for (const p of list) { mod.drawHero(c, { ...p, x: 40 + (k * 37) % 460, y: 60 + (k * 53) % 520, t: p.t + i * 0.016 }); k++; } c.getImageData(0, 0, 1, 1); return (performance.now() - t0) / k; };
    once(4);
    const r = []; for (let i = 0; i < 7; i++) r.push(once(4)); r.sort((p, q) => p - q);
    return +r[3].toFixed(3);
  };
  const out = {};
  for (let k = 0; k < 2; k++) {
    if (O) { out['前 ミチ' + k] = run(O, [0]); out['前 ヅレ' + k] = run(O, [1]); }
    H.SEATS.forEach((w) => (out['後 ' + H.SEAT_NAME[w] + k] = run(H, [w])));
  }
  // 盤面に4人いるときの、1コマぶん
  const four = () => { const t0 = performance.now(); for (let i = 0; i < 40; i++) H.SEATS.forEach((who) => H.drawHero(c, { who, x: 80 + who * 110, y: 300, face: 1, scale: 1, act: 'run', vx: 3, vy: 0, t: i / 60 })); c.getImageData(0, 0, 1, 1); return (performance.now() - t0) / 40; };
  four(); out['後 4人で走る1コマ'] = +four().toFixed(3);
  // 焼き置きを全部失っても、同じ絵に戻るか
  const snap = () => { const [v, g] = mk(300, 80, 2); H.SEATS.forEach((who) => { H.drawHero(g, { who, x: 30 + who * 60, y: 60, face: 1, scale: 1, act: 'idle', vx: 0, vy: 0, t: 0.3 }); H.drawFace(g, who, 240 + (who & 1) * 30, 20 + (who >> 1) * 36, 12); }); return v.toDataURL(); };
  const s0 = snap(); forgetBaked(); out['焼き直しても同じ絵'] = s0 === snap();
  return out;
};
window.same = () => {
  const res = [];
  const one = (mod, p) => { const [cv, c] = mk(160, 160, 2); mod.drawHero(c, p); return c.getImageData(0, 0, 320, 320).data; };
  for (const w of [0, 1]) {
    const cases = [...ACTS.map((act) => ({ ...pose(act) })), ...ACTS.map((act) => ({ ...pose(act, 5.3) })), ...MOODS.map((mood) => ({ ...pose('run'), mood })), ...H.HATS.map((h) => ({ ...pose('idle'), outfit: { hat: h.id, color: h.id % 6, fuda: h.id % 3 } }))];
    for (const q of cases) {
      const p = { x: 80, y: 110, face: 1, scale: 1.3, ...q };
      const A = one(O, { ...p, who: w }), B = one(H, { ...p, who: w + 1 });
      let n = 0, mx = 0; for (let i = 0; i < A.length; i++) { const d = Math.abs(A[i] - B[i]); if (d > 8) n++; mx = Math.max(mx, d); }
      if (n) res.push([w ? 'ヅレ' : 'ミチ', q.act, q.mood ?? '', q.outfit?.hat ?? '', n, mx]);
    }
  }
  return res;
};
`;
const r = await build({ stdin: { contents: page, resolveDir: root, loader: 'ts' }, bundle: true, write: false, format: 'iife', charset: 'utf8', logLevel: 'warning', define: { __DEV__: 'true' } });
const b = await chromium.launch();
const p = await b.newPage();
let bad = 0;
p.on('pageerror', (e) => (bad++, console.log('エラー:', (e.stack ?? e.message).slice(0, 900))));
// 色の見え方の変換は、Machado らの行列(重い方)。線形の値にかける
await p.setContent(`<svg width="0" height="0"><filter id="deut" color-interpolation-filters="linearRGB"><feColorMatrix values=".367 .861 -.228 0 0 .280 .673 .047 0 0 -.012 .043 .969 0 0 0 0 0 1 0"/></filter><filter id="prot" color-interpolation-filters="linearRGB"><feColorMatrix values=".152 1.053 -.205 0 0 .115 .786 .099 0 0 -.004 -.048 1.052 0 0 0 0 0 1 0"/></filter></svg>`);
await p.addScriptTag({ content: r.outputFiles[0].text });
if (has('--bench')) console.log(JSON.stringify(await p.evaluate('bench()'), null, 1));
else if (has('--same')) {
  const d = await p.evaluate('same()');
  console.log(d.length ? d.map((x) => x.join(' ')).join('\n') : 'ミチとヅレは、2人版とすべて同じ絵');
} else {
  const names = val('--only', 'acts,moods,odd,sizes,crowd,hats,faces,fx,screens,buttons').split(',');
  const png = await p.evaluate(([n, t, w]) => window.go(n, t, w), [names, Number(val('--t', '0')), val('--who', '0,3').split(',').map(Number)]);
  const out = resolve(val('--out', 'gallery.png'));
  writeFileSync(out, Buffer.from(png, 'base64'));
  console.log(out);
}
await b.close();
process.exit(bad ? 1 : 0);
