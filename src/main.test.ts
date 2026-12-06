import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const MAIN = fileURLToPath(new URL('./main.ts', import.meta.url));
const DIGITS = fileURLToPath(new URL('../examples/digits', import.meta.url));

function run(dir: string, env: NodeJS.ProcessEnv = {}): string {
  return execFileSync(process.execPath, [MAIN, dir], {
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'ignore'],
    env: { ...process.env, ...env },
  });
}

function withTempDir(files: string[], fn: (dir: string) => void): void {
  const dir = mkdtempSync(join(tmpdir(), 'frame-order-'));
  try {
    for (const name of files) writeFileSync(join(dir, name), '');
    fn(dir);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

test('orders examples/digits as 1-2-3-4-5, in either direction', () => {
  // Frame names showing the digits 1 to 5, read off the images.
  const digits = ['27cecfd2.png', '4e8585ae.png', '79e53b10.png', 'c93f39e4.png', '914dc7bc.png'];
  const lines = run(DIGITS).trimEnd().split('\n');
  assert.ok(
    [digits.join(), [...digits].reverse().join()].includes(lines.join()),
    `got ${lines.join(' ')}`,
  );
});

test('empty directory prints nothing', () => {
  withTempDir([], (dir) => assert.equal(run(dir), ''));
});

test('non-PNG files are ignored and undecodable PNGs still printed', () => {
  withTempDir(['a.png', 'notes.txt', 'b.jpg'], (dir) => assert.equal(run(dir), 'a.png\n'));
});

test('falls back to a brightness order when the distance matrix would not fit', () => {
  const lines = run(DIGITS, { FRAME_ORDER_MATRIX_BUDGET: '1' }).trimEnd().split('\n');
  assert.equal(new Set(lines).size, 5);
});
