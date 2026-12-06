import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const MAIN = fileURLToPath(new URL('./main.ts', import.meta.url));
const DIGITS = fileURLToPath(new URL('../examples/digits', import.meta.url));

/** Runs the CLI on `dir` and checks it exits cleanly. */
function run(dir: string, env: NodeJS.ProcessEnv = {}): { stdout: string; stderr: string } {
  const res = spawnSync(process.execPath, [MAIN, dir], { encoding: 'utf8', env: { ...process.env, ...env } });
  assert.equal(res.status, 0, res.stderr);
  return { stdout: res.stdout, stderr: res.stderr };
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
  const lines = run(DIGITS).stdout.trimEnd().split('\n');
  assert.ok(
    [digits.join(), [...digits].reverse().join()].includes(lines.join()),
    `got ${lines.join(' ')}`,
  );
});

test('empty directory prints nothing', () => {
  withTempDir([], (dir) => assert.equal(run(dir).stdout, ''));
});

test('non-PNG files are ignored and undecodable PNGs still printed', () => {
  withTempDir(['a.png', 'notes.txt', 'b.jpg'], (dir) => assert.equal(run(dir).stdout, 'a.png\n'));
});

test('falls back to a brightness order when the distance matrix would not fit', () => {
  const { stdout, stderr } = run(DIGITS, { FRAME_ORDER_MATRIX_BUDGET: '1' });
  assert.match(stderr, /ordering by brightness/);
  assert.equal(new Set(stdout.trimEnd().split('\n')).size, 5);
});
