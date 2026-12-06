import { totalmem } from 'node:os';
import { constrainedMemory } from 'node:process';
import { distanceMatrix } from './distance.ts';
import { listFrames, loadThumbnails, type Thumbnails } from './load.ts';
import { orderByBrightness, orderFrames } from './order.ts';

/** Time 2-opt may spend improving the path; the greedy path is already valid. */
const TWO_OPT_BUDGET_MS = 60_000;

/**
 * Bytes the distance matrix may use: half the memory available to this process (the container's
 * limit if it has one, else total RAM). FRAME_ORDER_MATRIX_BUDGET overrides it, for tests.
 */
function matrixBudget(): number {
  const override = Number(process.env.FRAME_ORDER_MATRIX_BUDGET);
  if (override > 0) return override;
  const limit = constrainedMemory();
  const total = totalmem();
  return (limit > 0 && limit < total ? limit : total) / 2;
}

async function solve(thumbs: Thumbnails, lap: (label: string) => void): Promise<number[]> {
  const n = thumbs.count;
  if (4 * n * n > matrixBudget()) {
    console.error(`${n} frames: distance matrix would not fit in memory; ordering by brightness only`);
    return orderByBrightness(thumbs);
  }
  const dist = await distanceMatrix(thumbs);
  lap('distance matrix');
  return orderFrames(dist, n, performance.now() + TWO_OPT_BUDGET_MS);
}

async function main(): Promise<void> {
  const dir = process.argv[2] ?? '/frames';
  const started = performance.now();
  const lap = (label: string): void => console.error(`${label}: ${Math.round(performance.now() - started)} ms`);

  const all = listFrames(dir);
  let output: string[];
  try {
    const { names, thumbs, failed } = await loadThumbnails(dir, all);
    lap(`decoded ${names.length} frames (${failed.length} failed)`);
    const order = await solve(thumbs, lap);
    lap('path');
    // Frames that would not decode cannot be placed; print them last so every frame appears once.
    output = [...order.map((i) => names[i]!), ...failed];
  } catch (err) {
    // Any frame order scores better than no output at all.
    console.error(`ordering failed, printing frames by name: ${err instanceof Error ? err.message : String(err)}`);
    output = all;
  }
  process.stdout.write(output.map((name) => `${name}\n`).join(''));
}

main().catch((err: unknown) => {
  console.error(err instanceof Error ? err.message : err);
  process.exitCode = 1;
});
