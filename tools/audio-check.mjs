// 音の検査。耳の代わりに、全部の効果音と曲を本番と同じ部品で書き出して数で確かめる。
//   node tools/audio-check.mjs                 全部(1〜2分)。だめな所があれば終了コード1
//   node tools/audio-check.mjs sfx | music     片方だけ
//   node tools/audio-check.mjs die ch3 …       名前を選んで
//   --tune        大きさを測りなおして src/audio/levels.ts を書きかえる(音や曲を直したあとに)
//   --wav <dir>   WAV を書き出す      --png <dir>  波形と周波数の分布を絵にする
//   --sec 60      曲を何秒まで書き出すか      -v  譜面の気になる所も全部出す
import { build } from 'esbuild';
import { createRequire } from 'node:module';
import { mkdirSync, writeFileSync } from 'node:fs';
import { cpus } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const { chromium } = createRequire('/')('playwright');
const argv = process.argv.slice(2);
const has = (n) => argv.includes(n);
const val = (n, d) => (has(n) ? argv[argv.indexOf(n) + 1] : d);
const picks = argv.filter((x, i) => !x.startsWith('-') && !['--wav', '--png', '--sec'].includes(argv[i - 1]));
const SEC = Number(val('--sec', '60'));
const wavDir = val('--wav');
const pngDir = val('--png');
for (const d of [wavDir, pngDir]) if (d) mkdirSync(resolve(d), { recursive: true });

const r = await build({ entryPoints: [join(root, 'tools/audio-page.ts')], bundle: true, write: false, format: 'iife', globalName: 'A', target: 'es2022', logLevel: 'warning' });
const browser = await chromium.launch();
const errors = [];
const N = Math.max(1, Math.min(3, cpus().length - 1));
const call = (p, fn, ...a) => p.evaluate(([n, x]) => A[n](...x), [fn, a]);
/** 測りなおした補正。ページを開き直したときに入れ直す */
let tuned = null;
async function open() {
  const p = await browser.newPage();
  p.on('pageerror', (e) => errors.push(e.message));
  p.on('console', (m) => ['error', 'warning'].includes(m.type()) && errors.push(m.text()));
  await p.goto('about:blank');
  await p.addScriptTag({ content: r.outputFiles[0].text });
  if (tuned) await call(p, 'putDb', tuned);
  return p;
}
/** 手の空いたページから順に仕事を渡す。結果は渡した順に返る。life 回使ったページは、たまった記憶ごと捨てて開き直す */
async function each(list, life, f) {
  const out = new Array(list.length);
  let i = 0;
  await Promise.all(
    Array.from({ length: Math.min(N, list.length) }, async () => {
      let p = null;
      for (let n = 0; i < list.length; n++) {
        if (n % life === 0) {
          await p?.close();
          p = await open();
        }
        const k = i++;
        if (k < list.length) out[k] = await f(p, list[k]);
      }
      await p?.close();
    }),
  );
  return out;
}

async function saveWav(p) {
  if (!wavDir) return;
  const { name, sr, b64 } = await call(p, 'lastPcm');
  const d = Buffer.from(b64, 'base64');
  const h = Buffer.alloc(44);
  h.write('RIFF', 0);
  h.writeUInt32LE(36 + d.length, 4);
  h.write('WAVEfmt ', 8);
  h.writeUInt32LE(16, 16);
  h.writeUInt16LE(3, 20);
  h.writeUInt16LE(2, 22);
  h.writeUInt32LE(sr, 24);
  h.writeUInt32LE(sr * 8, 28);
  h.writeUInt16LE(8, 32);
  h.writeUInt16LE(32, 34);
  h.write('data', 36);
  h.writeUInt32LE(d.length, 40);
  writeFileSync(join(resolve(wavDir), name + '.wav'), Buffer.concat([h, d]));
}
/** 1枚に何個も並べた絵 */
async function sheet(file, names, w, h, cols, make) {
  const p = await open();
  await p.evaluate(([w, h]) => {
    window.cv = document.createElement('canvas');
    cv.width = w;
    cv.height = h;
    window.cx = cv.getContext('2d', { willReadFrequently: true });
  }, [w * cols, h * Math.ceil(names.length / cols)]);
  for (let i = 0; i < names.length; i++) {
    await make(p, names[i]);
    await p.evaluate(([x, y, w, h]) => A.paint(cx, x, y, w - 4, h - 4), [(i % cols) * w, Math.floor(i / cols) * h, w, h]);
  }
  const url = await p.evaluate(() => cv.toDataURL('image/png'));
  writeFileSync(join(resolve(pngDir), file), Buffer.from(url.split(',')[1], 'base64'));
  await p.close();
}

const main = await open();
const L = await call(main, 'lists');
// 屋台が足した音は、'own'(全部)か、屋台の id(その屋台の分)で選ぶ
const wantSfx = picks.length === 0 || picks.includes('sfx') ? L.sfx : [...L.sfx, ...L.own].filter((n) => picks.includes(n) || (L.own.includes(n) && (picks.includes('own') || picks.some((q) => n.startsWith(q + '_')))));
const wantTracks = picks.length === 0 || picks.includes('music') ? L.tracks : L.tracks.filter((n) => picks.includes(n));
const bad = [];
const pad = (s, n) => String(s).padStart(n);
const LIMIT = 20 * Math.log10(L.ceil);

if (has('--tune')) {
  // 圧縮器が効くぶん、1回の足し算では合わない。測っては直すのを3回くり返す
  tuned = await call(main, 'getDb');
  for (let n = 0; n < 3; n++) {
    const s = await each(wantSfx, 20, (p, x) => call(p, 'sfxRow', x));
    const t = await each(wantTracks, 2, async (p, x) => call(p, 'trackRow', x, { sec: Math.min(150, await call(p, 'wholeSec', x)) }));
    // 打つ音は大きくしすぎると、圧縮器で頭がつぶれて鈍くなる。圧縮前のピークが +5dB を超えない所で止める
    for (const x of s) tuned.sfx[x.name] = Math.round(((tuned.sfx[x.name] ?? 0) + Math.min(-x.off, 5 - x.raw)) * 10) / 10;
    for (const x of t) tuned.track[x.id] = Math.round(((tuned.track[x.id] ?? 0) - x.off) * 10) / 10;
    const worst = (a) => Math.max(0, ...a.map((x) => Math.abs(x.off)));
    console.log(`補正 ${n + 1}回目: ずれの最大 効果音 ${worst(s).toFixed(1)}dB / 曲 ${worst(t).toFixed(1)}dB`);
  }
  const d = tuned;
  const mid = Object.values(d.sfx).sort((a, b) => a - b)[Math.floor(Object.keys(d.sfx).length / 2)] ?? 6;
  const rec = (o, keys) => keys.filter((k) => k in o).map((k) => `  ${k}: ${o[k]},`).join('\n');
  writeFileSync(
    join(root, 'src/audio/levels.ts'),
    `// 実測して決めた大きさの補正(dB)。手で書かない。
// 音や曲を直したら \`node tools/audio-check.mjs --tune\` で作り直す。

/** registerSfx で足した音に使う値(下の表の真ん中の値) */
export const SFX_DB_ANY = ${mid};
export const SFX_DB: Record<string, number> = {
${rec(d.sfx, L.sfx)}
};
export const TRACK_DB: Record<string, number> = {
${rec(d.track, L.tracks)}
};
`,
  );
  console.log('src/audio/levels.ts を書きかえた');
}

if (wantSfx.length) {
  const rows = await each(wantSfx, 20, async (p, x) => {
    const row = await call(p, 'sfxRow', x);
    await saveWav(p);
    return row;
  });
  console.log(`\n効果音 ${rows.length}種(大きさは0.2秒の最大。ねらいとの差 ±3dB 以内)`);
  console.log(`${'名前'.padEnd(14)} 大きさ   差  ピーク 圧縮前  長さ  頂点  明るさ  小型 | ${[30, 90, 250, 600, 1500, 4000, 9000].map((b) => pad(b, 6)).join('')}`);
  for (const x of rows) {
    const ng = [];
    if (Math.abs(x.off) > 3) ng.push('大きさ');
    if (x.peak > LIMIT + 0.05) ng.push('ピーク');
    if (x.loud < -45) ng.push('無音');
    if (x.tail > 0.002) ng.push('切れ際');
    if (x.hit > 0.35 && x.dur < 1) ng.push('立ち上がりが遅い');
    console.log(`${x.name.padEnd(16)} ${pad(x.loud, 6)} ${pad(x.off, 5)} ${pad(x.peak, 6)} ${pad(x.raw, 6)} ${pad(x.dur.toFixed(2), 6)} ${pad(x.hit.toFixed(2), 5)} ${pad(x.centre, 6)} ${pad(x.small, 5)} | ${x.bands.map((b) => pad(b, 6)).join('')} ${ng.join('・')}`);
    if (ng.length) bad.push(`効果音 ${x.name}: ${ng.join('・')}`);
  }
  if (wantSfx.length > 10) {
    // 聞き分けられるか。形の近い順に並べる(0=同じ音。0.1 を切ったら区別がつかないとみなす)
    const sh = await each(wantSfx, 40, (p, x) => call(p, 'shape', x));
    const pairs = [];
    for (let i = 0; i < sh.length; i++)
      for (let j = i + 1; j < sh.length; j++) {
        let d = 0;
        let w = 0;
        for (let k = 0; k < sh[i].length; k++) {
          const m = Math.max(sh[i][k], sh[j][k]);
          d += m * Math.abs(sh[i][k] - sh[j][k]);
          w += m;
        }
        pairs.push([d / w, wantSfx[i], wantSfx[j]]);
      }
    pairs.sort((a, b) => a[0] - b[0]);
    console.log('似ている組(近い順): ' + pairs.slice(0, 14).map(([d, a, b]) => `${a}/${b} ${d.toFixed(2)}`).join('、'));
    for (const [d, a, b] of pairs) if (d < 0.1) bad.push(`効果音 ${a} と ${b} が似すぎている(${d.toFixed(2)})`);
  }
}

if (wantTracks.length) {
  const lints = (await call(main, 'lints')).filter((l) => wantTracks.includes(l.id));
  console.log('\n譜面');
  for (const l of lints) {
    console.log(l.text);
    if (has('-v')) for (const w of l.warn) console.log('   ' + w);
    if (l.bars < 16) bad.push(`曲 ${l.id}: 16小節に足りない`);
    if (l.fit < 0.8) bad.push(`曲 ${l.id}: 強い拍が和音に合っていない`);
    if (l.leaps > 4) bad.push(`曲 ${l.id}: 旋律の跳びすぎ`);
  }
  console.log(`\n曲 ${wantTracks.length}曲(最初の${SEC}秒。大きさは積分。ねらいとの差 ±3dB 以内)`);
  console.log(`${'名前'.padEnd(12)} 大きさ   差  ピーク 波高 無音 明るさ  小型 | ${[30, 90, 250, 600, 1500, 4000, 9000].map((b) => pad(b, 6)).join('')} | 静かなとき 盛り上がり | 継ぎ目 前 後`);
  await each(wantTracks, 1, async (p, id) => {
    const x = await call(p, 'trackRow', id, { sec: SEC });
    await saveWav(p);
    const lo = await call(p, 'trackRow', id, { sec: Math.min(SEC, 40), tension: 0 });
    const hi = await call(p, 'trackRow', id, { sec: Math.min(SEC, 40), tension: 1 });
    const s = await call(p, 'seamRow', id);
    const ng = [];
    if (Math.abs(x.off) > 3) ng.push('大きさ');
    if (Math.max(x.peak, lo.peak, hi.peak) > LIMIT + 0.05) ng.push('ピーク');
    if (x.gap > 1.2) ng.push('無音');
    if (x.crest < 8) ng.push('つぶれすぎ');
    // 曲は音符を並べて鳴らし続けるので、波形の段差は起きない。頭の拍の鈴などで 1.2 くらいまでは出る
    if (s.click > 1.5) ng.push('継ぎ目');
    if (hi.loud < lo.loud - 0.5) ng.push('盛り上がらない');
    console.log(`${id.padEnd(14)} ${pad(x.loud, 6)} ${pad(x.off, 5)} ${pad(x.peak, 6)} ${pad(x.crest, 5)} ${pad(x.gap, 4)} ${pad(x.centre, 6)} ${pad(x.small, 5)} | ${x.bands.map((b) => pad(b, 6)).join('')} | ${pad(lo.loud, 9)} ${pad(hi.loud, 9)}  | ${pad(s.click, 6)} ${pad(s.before, 6)} ${pad(s.after, 6)} ${ng.join('・')}`);
    if (ng.length) bad.push(`曲 ${id}: ${ng.join('・')}`);
  });
}

if (picks.length === 0) {
  const s = await call(main, 'storm');
  console.log(`\n効果音の嵐: ${s.played}個 同時に最大${s.voices}個 ピーク ${s.peak}dBFS 大きさ ${s.loud}LUFS(24秒を ${s.ms}ms で計算)`);
  if (s.peak > LIMIT + 0.05) bad.push('効果音の嵐: ピーク');
  if (s.voices > 24) bad.push('効果音の嵐: 同時に鳴る数');
}

if (pngDir) {
  for (let i = 0; i < wantSfx.length; i += 24) await sheet(`sfx${i / 24 + 1}.png`, wantSfx.slice(i, i + 24), 300, 190, 6, (p, n) => call(p, 'sfxRow', n, { turns: 1 }));
  for (let i = 0; i < wantTracks.length; i += 5) await sheet(`music${i / 5 + 1}.png`, wantTracks.slice(i, i + 5), 1500, 230, 1, (p, n) => call(p, 'trackRow', n, { sec: SEC }));
  console.log('絵を書き出した: ' + resolve(pngDir));
}
await browser.close();
for (const e of new Set(errors)) bad.push('実行中のエラー: ' + e);
console.log(bad.length ? `\nだめな所 ${bad.length}件\n  ${bad.join('\n  ')}` : '\n全部合格');
process.exit(bad.length ? 1 : 0);
