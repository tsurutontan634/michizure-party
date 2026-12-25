// 試し撮りで本物の書体を使うための中継ぎ。1回取ったら、一時フォルダに取っておく
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const UA = 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Safari/537.36';
/** ページ(または一式)に付ける。取れなければ、代わりの書体のまま進む */
export async function realFonts(target) {
  const keep = join(tmpdir(), 'mz-fonts');
  mkdirSync(keep, { recursive: true });
  await target.route(/^https:\/\/fonts\.(googleapis|gstatic)\.com\//, async (r) => {
    const url = r.request().url();
    const f = join(keep, createHash('sha1').update(url).digest('hex'));
    try {
      if (!existsSync(f)) execFileSync('curl', ['-sSf', '--max-time', '20', '-A', UA, '-o', f, url]);
      await r.fulfill({ body: readFileSync(f), headers: { 'access-control-allow-origin': '*' }, contentType: url.includes('googleapis') ? 'text/css' : 'font/woff2' });
    } catch {
      await r.abort().catch(() => {});
    }
  });
}
