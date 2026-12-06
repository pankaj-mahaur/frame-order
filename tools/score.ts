// Runs the solver on every eval set in tests/ and prints per-set and mean scores.
//   node tools/score.ts [--docker] [set ...]
// Default runs the compiled solver (dist/main.js: `npm run build` first). --docker runs the
// frame-order image exactly as the graders do (`docker build -t frame-order .` first).
// Byte-identical frames are interchangeable unless --raw is given (the `dups` column counts
// frames that have an identical twin). A set whose output is not a permutation of its frames
// scores 0 on every metric.
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { performance } from 'node:perf_hooks';
import { fileURLToPath } from 'node:url';
import { canonicalizeDuplicates, type Metrics, scoreOrder, validateOrder } from './metrics.ts';
import { TESTS_DIR } from './paths.ts';

const SOLVER = fileURLToPath(new URL('../dist/main.js', import.meta.url));
const IMAGE = 'frame-order';
const FAILED: Metrics = { exact: 0, pairs: 0, pairsDirected: 0, tau: 0 };

interface Result {
  name: string;
  frames: number;
  dups: number;
  ms: number;
  metrics: Metrics;
  error: string | null;
}

/** Splits newline-terminated output into lines; a blank line is kept so validation flags it. */
function parseLines(text: string): string[] {
  return text === '' ? [] : text.replace(/\n$/, '').split('\n');
}

function runSolver(framesDir: string, docker: boolean): { stdout: string; ms: number; error: string | null } {
  const [cmd, args]: [string, string[]] = docker
    ? ['docker', ['run', '--rm', '--network', 'none', '-v', `${framesDir}/:/frames:ro`, IMAGE]]
    : [process.execPath, [SOLVER, framesDir]];
  const start = performance.now();
  const res = spawnSync(cmd, args, {
    encoding: 'utf8',
    maxBuffer: 256 * 1024 * 1024,
    stdio: ['ignore', 'pipe', 'inherit'],
  });
  const ms = performance.now() - start;
  const error = res.error?.message ?? (res.status === 0 ? null : `solver exited with ${res.status ?? res.signal}`);
  return { stdout: res.stdout ?? '', ms, error };
}

/** Content hash of every frame, so byte-identical frames share a key. */
function hashFrames(framesDir: string, names: readonly string[]): Map<string, string> {
  return new Map(names.map((n) => [n, createHash('sha1').update(readFileSync(join(framesDir, n))).digest('hex')]));
}

function countDuplicates(keyOf: ReadonlyMap<string, string>): number {
  const counts = new Map<string, number>();
  for (const key of keyOf.values()) counts.set(key, (counts.get(key) ?? 0) + 1);
  return [...counts.values()].filter((c) => c > 1).reduce((sum, c) => sum + c, 0);
}

function evaluate(name: string, docker: boolean, raw: boolean): Result {
  const dir = join(TESTS_DIR, name);
  const framesDir = join(dir, 'frames');
  const truth = parseLines(readFileSync(join(dir, 'truth.txt'), 'utf8'));
  const keyOf = hashFrames(framesDir, truth);
  const run = runSolver(framesDir, docker);
  const predicted = parseLines(run.stdout);
  const error = run.error ?? validateOrder(truth, predicted);
  const scored = raw ? predicted : canonicalizeDuplicates(truth, predicted, keyOf);
  const metrics = error === null ? scoreOrder(truth, scored) : FAILED;
  return { name, frames: truth.length, dups: countDuplicates(keyOf), ms: run.ms, metrics, error };
}

function findSets(only: string[]): string[] {
  if (!existsSync(TESTS_DIR)) return [];
  return readdirSync(TESTS_DIR, { withFileTypes: true })
    .filter((d) => d.isDirectory() && existsSync(join(TESTS_DIR, d.name, 'truth.txt')))
    .map((d) => d.name)
    .filter((name) => only.length === 0 || only.includes(name))
    .sort();
}

function formatRow(label: string, width: number, frames: string, dups: string, m: Metrics, ms: number, note: string): string {
  const pct = (x: number): string => `${(100 * x).toFixed(1)}%`.padStart(9);
  return [
    label.padEnd(width),
    frames.padStart(7),
    dups.padStart(5),
    pct(m.exact),
    pct(m.pairs),
    pct(m.pairsDirected),
    m.tau.toFixed(3).padStart(8),
    `${(ms / 1000).toFixed(2)}s`.padStart(9),
    note,
  ].join(' ').trimEnd();
}

function main(): void {
  const args = process.argv.slice(2);
  const docker = args.includes('--docker');
  const raw = args.includes('--raw');
  const sets = findSets(args.filter((a) => !a.startsWith('--')));
  if (sets.length === 0) throw new Error(`no eval sets in ${TESTS_DIR} (create one with tools/make-test.ts)`);
  if (!docker && !existsSync(SOLVER)) throw new Error(`${SOLVER} not found: run npm run build first`);

  const width = Math.max(4, ...sets.map((s) => s.length));
  const header = ['set'.padEnd(width), 'frames', ' dups', '    exact', '    pairs', 'pairs+dir', '     tau', '     time'];
  console.log(header.join(' '));

  const results: Result[] = [];
  for (const name of sets) {
    const r = evaluate(name, docker, raw);
    results.push(r);
    const note = r.error === null ? '' : `INVALID: ${r.error}`;
    console.log(formatRow(r.name, width, String(r.frames), String(r.dups), r.metrics, r.ms, note));
  }

  const mean = (pick: (r: Result) => number): number => results.reduce((sum, r) => sum + pick(r), 0) / results.length;
  const meanMetrics: Metrics = {
    exact: mean((r) => r.metrics.exact),
    pairs: mean((r) => r.metrics.pairs),
    pairsDirected: mean((r) => r.metrics.pairsDirected),
    tau: mean((r) => r.metrics.tau),
  };
  const invalid = results.filter((r) => r.error !== null).length;
  if (raw) console.log('(--raw: identical frames scored by name)');
  console.log(formatRow('MEAN', width, '', '', meanMetrics, mean((r) => r.ms), invalid > 0 ? `${invalid} invalid` : ''));
  if (invalid > 0) process.exitCode = 1;
}

try {
  main();
} catch (err) {
  console.error(err instanceof Error ? err.message : err);
  process.exitCode = 1;
}
