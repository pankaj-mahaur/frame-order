import type { Thumbnails } from './load.ts';

/** Total length of `path` under the n x n distance matrix `dist`. */
export function pathLength(path: readonly number[], dist: Float32Array, n: number): number {
  let total = 0;
  for (let i = 0; i + 1 < path.length; i++) total += dist[path[i]! * n + path[i + 1]!]!;
  return total;
}

/** The frame whose nearest neighbour is farthest away: a likely first or last frame. */
export function mostIsolated(dist: Float32Array, n: number): number {
  let best = 0;
  let bestGap = -1;
  for (let i = 0; i < n; i++) {
    let nearest = Infinity;
    for (let j = 0; j < n; j++) if (j !== i) nearest = Math.min(nearest, dist[i * n + j]!);
    if (nearest > bestGap) {
      bestGap = nearest;
      best = i;
    }
  }
  return best;
}

/** Path from `start` that always steps to the nearest unvisited frame. */
export function greedyPath(dist: Float32Array, n: number, start: number): number[] {
  const visited = new Uint8Array(n);
  const path = [start];
  visited[start] = 1;
  let current = start;
  for (let step = 1; step < n; step++) {
    let next = -1;
    let nextDist = Infinity;
    for (let j = 0; j < n; j++) {
      const d = dist[current * n + j]!;
      if (visited[j] === 0 && d < nextDist) {
        next = j;
        nextDist = d;
      }
    }
    visited[next] = 1;
    path.push(next);
    current = next;
  }
  return path;
}

/** Gains smaller than this are treated as ties, so float rounding cannot cause endless swaps. */
const MIN_GAIN = 1e-6;

function reverse(items: number[], from: number, to: number): void {
  for (let i = from, j = to; i < j; i++, j--) [items[i], items[j]] = [items[j]!, items[i]!];
}

/**
 * Shortens `path` with 2-opt moves until none helps or `deadline` (a performance.now() time)
 * passes: reversing path[i+1..j] swaps edges (i, i+1) and (j, j+1) for (i, j) and (i+1, j+1).
 * The path is closed into a loop through a virtual frame at distance 0 from every frame, so
 * moves can also change the endpoints. Every intermediate path is valid, so stopping early is safe.
 */
export function twoOpt(path: readonly number[], dist: Float32Array, n: number, deadline = Infinity): number[] {
  const VIRTUAL = -1;
  const tour = [VIRTUAL, ...path]; // tour[0] never moves: reversals start at index 1
  const m = tour.length;
  const d = (a: number, b: number): number => (a === VIRTUAL || b === VIRTUAL ? 0 : dist[a * n + b]!);
  let improved = true;
  while (improved) {
    improved = false;
    for (let i = 0; i + 2 < m; i++) {
      if (performance.now() > deadline) return tour.slice(1);
      const a = tour[i]!;
      for (let j = i + 2; j < m; j++) {
        const b = tour[i + 1]!;
        const c = tour[j]!;
        const e = tour[(j + 1) % m]!;
        if (d(a, c) + d(b, e) - d(a, b) - d(c, e) < -MIN_GAIN) {
          reverse(tour, i + 1, j);
          improved = true;
        }
      }
    }
  }
  return tour.slice(1);
}

/** Orders frames 0..n-1 along a short path through the distance matrix. */
export function orderFrames(dist: Float32Array, n: number, deadline = Infinity): number[] {
  if (n === 0) return [];
  return twoOpt(greedyPath(dist, n, mostIsolated(dist, n)), dist, n, deadline);
}

/** Frames sorted by mean brightness: a weak order that needs no distance matrix. */
export function orderByBrightness({ count, size, data }: Thumbnails): number[] {
  const brightness = Array.from({ length: count }, (_, i) => data.subarray(i * size, (i + 1) * size).reduce((s, v) => s + v, 0));
  return Array.from({ length: count }, (_, i) => i).sort((a, b) => brightness[a]! - brightness[b]!);
}
