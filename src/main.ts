import { distanceMatrix } from './distance.ts';
import { listFrames, loadThumbnails } from './load.ts';
import { orderFrames } from './order.ts';

async function main(): Promise<void> {
  const dir = process.argv[2] ?? '/frames';
  const started = performance.now();
  const lap = (label: string): void => console.error(`${label}: ${Math.round(performance.now() - started)} ms`);

  const { names, thumbs, failed } = await loadThumbnails(dir, listFrames(dir));
  lap(`decoded ${names.length} frames (${failed.length} failed)`);
  const dist = await distanceMatrix(thumbs);
  lap('distance matrix');
  const order = orderFrames(dist, names.length);
  lap('path');

  // Frames that would not decode cannot be placed; print them last so every frame appears once.
  const output = [...order.map((i) => names[i]!), ...failed];
  process.stdout.write(output.map((name) => `${name}\n`).join(''));
}

main().catch((err: unknown) => {
  console.error(err instanceof Error ? err.message : err);
  process.exitCode = 1;
});
