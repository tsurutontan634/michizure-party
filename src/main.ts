import { Client } from './app/client.ts';

declare const __DEV__: boolean;

/** URL の ?r=(QR・リンク)か #r= から、部屋の合言葉を取り出す */
function codeOf(): string | null {
  const m = /[?&#]r=(\d{4}|[a-z0-9]{12})(?=&|#|$)/i.exec(location.search + location.hash);
  return m ? m[1].toLowerCase() : null;
}
const client = new Client();
if (__DEV__) (window as any).mz = client;
const code = codeOf();
client.title(code);
