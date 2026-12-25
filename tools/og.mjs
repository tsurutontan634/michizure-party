// 紹介の絵 og.jpg(1200x630)を作る。 node tools/og.mjs
import { build } from 'esbuild';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { realFonts } from './fonts.mjs';

const { chromium } = createRequire('/')('playwright');
const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const src = `
import { drawBackdrop } from './src/art/bg.ts';
import { getTheme } from './src/art/theme.ts';
import { drawHero } from './src/art/hero.ts';
import { loadFonts, logo, stamp, text } from './src/art/ui.ts';
import { PAL } from './src/art/ink.ts';
window.go = async () => {
  await loadFonts(); await document.fonts.ready;
  const cv = document.querySelector('canvas'); const c = cv.getContext('2d');
  const paint = () => {
    c.setTransform(1,0,0,1,0,0);
    drawBackdrop(c, getTheme('ennichi'), 2, { w: 1200, h: 630, air: true });
    c.fillStyle = 'rgba(20,14,34,.28)'; c.fillRect(0,0,1200,630);
    logo(c, 600, 170, 620, { t: 1.2 });
    stamp(c, '縁日', 952, 268, 92, { k: 1, angle: 0.12 });
    text(c, 'スマホを持ち寄る、2〜4人の対戦', 600, 352, { size: 42, align: 'center', base: 'middle', color: PAL.goldL, stroke: PAL.ink, strokeW: 8, weight: 800 });
    [0,1,2,3].forEach((i) => {
      const x = 240 + i * 240, y = 606 - [10, 26, 4, 20][i];
      drawHero(c, { who: i, x, y, face: i < 2 ? 1 : -1, act: 'cheer', t: 0.25 + i * 0.3, vx: 0, vy: 0, scale: 4.1, mood: 'happy', outfit: { hat: 0, color: 0 } });
    });
  };
  paint(); await new Promise((r) => setTimeout(r, 900)); paint();
};`;
const r = await build({ stdin: { contents: src, resolveDir: root, loader: 'ts' }, bundle: true, write: false, format: 'iife', target: 'es2022' });
const b = await chromium.launch();
const p = await b.newPage({ viewport: { width: 1200, height: 630 } });
await realFonts(p);
await p.setContent(`<body style="margin:0"><canvas width="1200" height="630" style="display:block"></canvas>`);
await p.addScriptTag({ content: r.outputFiles[0].text });
await p.evaluate('go()');
await p.screenshot({ path: join(root, 'og.jpg'), type: 'jpeg', quality: 86 });
await b.close();
