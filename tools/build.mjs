// src/main.ts を1つにまとめて、リポジトリ直下の index.html に書き出す。
//   node tools/build.mjs            公開用(圧縮)
//   node tools/build.mjs --dev      圧縮なし。out を変えるなら --out <path>
//   node tools/build.mjs --serve    http://localhost:8123 で配り、変更を見て作り直す
import { build } from 'esbuild';
import { createServer } from 'node:http';
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const arg = (n) => process.argv.includes(n);
const val = (n, d) => (process.argv.includes(n) ? process.argv[process.argv.indexOf(n) + 1] : d);
const dev = arg('--dev') || arg('--serve');
const out = val('--out', join(root, 'index.html'));

/** 版が違う人とは計算がズレるので、中身から版番号を作る */
function versionOf(js) {
  let h = 0x811c9dc5;
  for (let i = 0; i < js.length; i++) h = Math.imul(h ^ js.charCodeAt(i), 0x01000193);
  return (h >>> 0).toString(36);
}
/** entry … 試験用の入口(src/main.ts を読み込んだうえで、試験の道具を足した物) */
export async function bundle({ minify, entry = 'src/main.ts' }) {
  const r = await build({
    entryPoints: [join(root, entry)],
    bundle: true,
    write: false,
    format: 'iife',
    target: ['es2022', 'chrome110', 'firefox115', 'safari16.4'],
    minify,
    charset: 'utf8',
    legalComments: 'none',
    define: { __DEV__: minify ? 'false' : 'true' },
    logLevel: 'warning',
  });
  let js = r.outputFiles[0].text;
  // 文に出てくる字を全部拾う(書体を、その字の分だけ頼むため)。英数字と記号は決め打ち
  const chars = [...new Set(js.replace(/^\s*\/\/.*$/gm, ''))].filter((c) => /[\u3000-\u30ff\u3400-\u9fff\uff01-\uff60\u25a0-\u25ff\u00d7]/.test(c)).sort();
  const ascii = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz+-=/().,:!?%~ ';
  js = js.replaceAll('__MZ_CHARS__', ascii + chars.join(''));
  const ver = versionOf(js);
  js = js.replaceAll('__MZ_BUILD__', ver).replaceAll('</script', '<\\/script');
  const css = readFileSync(join(root, 'src/style.css'), 'utf8');
  const html = readFileSync(join(root, 'src/index.tpl.html'), 'utf8')
    .replace('/*CSS*/', () => css)
    .replace('/*JS*/', () => js);
  return { html, ver };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { html, ver } = await bundle({ minify: !dev });
  writeFileSync(out, html);
  console.log(`${out}  ${(html.length / 1024).toFixed(0)} KB  版 ${ver}`);
  if (arg('--serve')) {
    const port = Number(val('--port', '8123'));
    let cache = html;
    let at = Date.now();
    createServer(async (req, res) => {
      const u = new URL(req.url, 'http://x');
      if (u.pathname !== '/' && u.pathname !== '/index.html') {
        res.writeHead(404).end();
        return;
      }
      if (Date.now() - at > 500) {
        try {
          cache = (await bundle({ minify: false })).html;
          at = Date.now();
        } catch (e) {
          cache = `<pre>${String(e)}</pre>`;
        }
      }
      res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' }).end(cache);
    }).listen(port, () => console.log(`http://localhost:${port}`));
  }
}
