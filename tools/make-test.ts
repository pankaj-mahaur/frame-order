// Builds an eval set from a folder of frames in their true order (e.g. ffmpeg's %05d.png):
//   node tools/make-test.ts <ordered-frames-dir> <name>
// writes tests/<name>/frames/<random>.png and tests/<name>/truth.txt (true order, one name per line).
import { randomBytes, randomInt } from 'node:crypto';
import { copyFileSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { listFrames } from '../src/load.ts';
import { TESTS_DIR } from './paths.ts';

function randomNames(count: number): string[] {
  const names = new Set<string>();
  while (names.size < count) names.add(`${randomBytes(4).toString('hex')}.png`);
  return [...names];
}

function shuffledIndices(count: number): number[] {
  const order = Array.from({ length: count }, (_, i) => i);
  for (let i = count - 1; i > 0; i--) {
    const j = randomInt(i + 1);
    [order[i], order[j]] = [order[j]!, order[i]!];
  }
  return order;
}

function main(): void {
  const [srcDir, name] = process.argv.slice(2);
  if (srcDir === undefined || name === undefined) {
    throw new Error('usage: node tools/make-test.ts <ordered-frames-dir> <name>');
  }
  const outDir = join(TESTS_DIR, name);
  if (existsSync(outDir)) throw new Error(`${outDir} already exists`);

  const source = listFrames(srcDir).sort((a, b) => a.localeCompare(b, 'en', { numeric: true }));
  if (source.length === 0) throw new Error(`no .png frames in ${srcDir}`);

  const names = randomNames(source.length);
  const framesDir = join(outDir, 'frames');
  mkdirSync(framesDir, { recursive: true });
  // Copy in random order so file timestamps don't leak the true order.
  for (const i of shuffledIndices(source.length)) {
    copyFileSync(join(srcDir, source[i]!), join(framesDir, names[i]!));
  }
  writeFileSync(join(outDir, 'truth.txt'), names.map((n) => `${n}\n`).join(''));
  console.error(`${name}: ${source.length} frames -> ${outDir}`);
}

try {
  main();
} catch (err) {
  console.error(err instanceof Error ? err.message : err);
  process.exitCode = 1;
}
