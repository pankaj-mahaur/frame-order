import { availableParallelism } from 'node:os';
import { isMainThread, parentPort, Worker, workerData } from 'node:worker_threads';
import type { Thumbnails } from './load.ts';

/** Below this many pixel comparisons, starting worker threads costs more than it saves. */
const MIN_WORK_FOR_THREADS = 50_000_000;

/** One worker thread per CPU, or none when the job is too small to be worth starting them. */
function defaultThreads(n: number, size: number): number {
  return (n * (n - 1) * size) / 2 < MIN_WORK_FOR_THREADS ? 1 : availableParallelism();
}

interface RowsJob {
  task: 'distance-rows';
  data: Float32Array;
  dist: Float32Array;
  n: number;
  size: number;
  firstRow: number;
  rowStep: number;
}

/** Fills rows firstRow, firstRow + rowStep, ... of `dist` (both triangles), comparing each row with later ones. */
function fillRows({ data, dist, n, size, firstRow, rowStep }: Omit<RowsJob, 'task'>): void {
  for (let i = firstRow; i < n; i += rowStep) {
    const a = i * size;
    for (let j = i + 1; j < n; j++) {
      const b = j * size;
      let sum = 0;
      for (let k = 0; k < size; k++) sum += Math.abs(data[a + k]! - data[b + k]!);
      const d = sum / size;
      dist[i * n + j] = d;
      dist[j * n + i] = d;
    }
  }
}

// This module is also the worker threads' entry point: a worker started by runWorker fills its rows here.
if (!isMainThread && (workerData as RowsJob | undefined)?.task === 'distance-rows') {
  fillRows(workerData as RowsJob);
  parentPort?.postMessage('done');
}

function runWorker(job: RowsJob): Promise<void> {
  return new Promise((resolve, reject) => {
    const worker = new Worker(new URL(import.meta.url), { workerData: job });
    worker.once('message', () => resolve());
    worker.once('error', reject);
    worker.once('exit', (code) => (code === 0 ? resolve() : reject(new Error(`distance worker exited with ${code}`))));
  });
}

/**
 * Symmetric n x n matrix of mean absolute pixel differences between thumbnails, row-major:
 * the distance between frames i and j is dist[i * n + j]. Memory is 4 * n^2 bytes. With more
 * than one thread, rows are shared out round-robin across worker threads.
 */
export async function distanceMatrix(
  { count: n, size, data }: Thumbnails,
  threads = defaultThreads(n, size),
): Promise<Float32Array> {
  if (threads <= 1) {
    const dist = new Float32Array(n * n);
    fillRows({ data, dist, n, size, firstRow: 0, rowStep: 1 });
    return dist;
  }
  const shared = new Float32Array(new SharedArrayBuffer(data.length * 4));
  shared.set(data);
  const dist = new Float32Array(new SharedArrayBuffer(n * n * 4));
  const jobs = Array.from({ length: threads }, (_, t) =>
    runWorker({ task: 'distance-rows', data: shared, dist, n, size, firstRow: t, rowStep: threads }),
  );
  await Promise.all(jobs);
  return dist;
}
