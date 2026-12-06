import { listFrames } from './load.ts';

function main(): void {
  const dir = process.argv[2] ?? '/frames';
  const order = listFrames(dir).sort().reverse();
  process.stdout.write(order.map((name) => `${name}\n`).join(''));
}

try {
  main();
} catch (err) {
  console.error(err instanceof Error ? err.message : err);
  process.exitCode = 1;
}
