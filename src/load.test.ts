import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import sharp from 'sharp';
import { listFrames, loadThumbnails, thumbSize } from './load.ts';

async function withTempDir(fn: (dir: string) => Promise<void>): Promise<void> {
  const dir = mkdtempSync(join(tmpdir(), 'frame-order-load-'));
  try {
    await fn(dir);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

test('thumbSize keeps the aspect ratio with the longer side at 32', () => {
  assert.deepEqual(thumbSize(1920, 1080), [32, 18]);
  assert.deepEqual(thumbSize(480, 832), [18, 32]);
  assert.deepEqual(thumbSize(1, 1000), [1, 32]);
});

test('listFrames keeps .png files and symlinks of any case, sorted, and skips folders', async () => {
  await withTempDir(async (dir) => {
    for (const name of ['b.png', 'A.PNG', 'c.txt']) writeFileSync(join(dir, name), '');
    mkdirSync(join(dir, 'folder.png'));
    symlinkSync('b.png', join(dir, 'link.png'));
    assert.deepEqual(listFrames(dir), ['A.PNG', 'b.png', 'link.png']);
  });
});

test('loadThumbnails decodes RGB, RGBA and 16-bit PNGs and reports broken ones', async () => {
  await withTempDir(async (dir) => {
    const create = { width: 32, height: 18, background: { r: 200, g: 100, b: 50 } };
    await sharp({ create: { ...create, channels: 3 } }).png().toFile(join(dir, 'rgb.png'));
    await sharp({ create: { ...create, channels: 4, background: { ...create.background, alpha: 0.5 } } })
      .png()
      .toFile(join(dir, 'rgba.png'));
    await sharp({ create: { ...create, channels: 3 } }).toColourspace('grey16').png().toFile(join(dir, 'grey16.png'));
    writeFileSync(join(dir, 'broken.png'), 'not a png');

    const { names, thumbs, failed } = await loadThumbnails(dir, listFrames(dir));
    assert.deepEqual(names, ['grey16.png', 'rgb.png', 'rgba.png']);
    assert.deepEqual(failed, ['broken.png']);
    assert.equal(thumbs.size, 32 * 18);
    assert.equal(thumbs.data.length, 3 * 32 * 18);
    // The same colour decodes to the same grey level whatever the PNG format.
    const firstPixels = [0, 1, 2].map((i) => thumbs.data[i * thumbs.size] ?? NaN);
    assert.ok(Math.max(...firstPixels) - Math.min(...firstPixels) <= 1, `${firstPixels}`);
  });
});
