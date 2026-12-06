import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const MAIN = fileURLToPath(new URL('./main.ts', import.meta.url));
const DIGITS = fileURLToPath(new URL('../examples/digits', import.meta.url));

function run(dir: string): string {
  return execFileSync(process.execPath, [MAIN, dir], { encoding: 'utf8' });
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

test('prints every frame of examples/digits exactly once', () => {
  const lines = run(DIGITS).trimEnd().split('\n');
  const expected = readdirSync(DIGITS).filter((name) => name.endsWith('.png'));
  assert.equal(lines.length, 5);
  assert.deepEqual([...lines].sort(), [...expected].sort());
});

test('empty directory prints nothing', () => {
  withTempDir([], (dir) => assert.equal(run(dir), ''));
});

test('non-PNG files are ignored', () => {
  withTempDir(['a.png', 'notes.txt', 'b.jpg'], (dir) => assert.equal(run(dir), 'a.png\n'));
});
