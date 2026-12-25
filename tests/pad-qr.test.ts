import assert from 'node:assert/strict';
import { test } from 'node:test';
import { qr } from '../src/app/qr.ts';
import { holdOn, isEdge, makePad, pickBits, touchBits, word } from '../src/core/pad.ts';

test('入力の詰め方: 指の位置・ボタン・番号が、混ざらずに戻る', () => {
  for (const [x, y] of [[0, 0], [540, 600], [271, 333], [2, 598]]) {
    const w = word('L', 'A') | touchBits(x, y) | pickBits(30);
    assert.ok(w > 0 && w < 2 ** 30);
    const p = makePad(w, 0);
    assert.ok(Math.abs(p.tx - x) <= 1 && Math.abs(p.ty - y) <= 1);
    assert.deepEqual([p.x, p.pick, p.touch, p.tap, p.lift], [-1, 30, true, true, false]);
    assert.equal(makePad(w, w).pick, null);
    assert.equal(makePad(w, w).tap, false);
  }
  const up = makePad(touchBits(100, 200, false), touchBits(100, 200));
  assert.deepEqual([up.lift, up.touch, up.tx, up.ty], [true, false, 100, 200]);
});
test('先読みの見込み: 押しているボタンと指は残し、番号はくり返さない', () => {
  const w = word('R') | touchBits(50, 60) | pickBits(4);
  const h = holdOn(w);
  assert.equal(makePad(h, 0).pick, null);
  assert.equal(makePad(h, 0).x, 1);
  assert.equal(makePad(h, 0).tx, 50);
  assert.equal(isEdge(w, h), true);
  assert.equal(isEdge(touchBits(80, 90), touchBits(50, 60)), false);
  assert.equal(isEdge(word('A'), 0), true);
});
test('QR: 大きさと、位置決めの模様', () => {
  const m = qr('https://tsurutontan634.github.io/michizure-party/?r=abcdefghijkl&openExternalBrowser=1');
  assert.equal(m.length % 4, 1);
  assert.ok(m.length <= 45, String(m.length));
  const eye = (r: number, c: number): void => {
    for (let i = 0; i < 7; i++) assert.ok(m[r][c + i] && m[r + 6][c + i] && m[r + i][c] && m[r + i][c + 6]);
    assert.ok(!m[r + 1][c + 1] && m[r + 3][c + 3]);
  };
  eye(0, 0);
  eye(0, m.length - 7);
  eye(m.length - 7, 0);
  assert.throws(() => qr('x'.repeat(300)));
});
