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

/** Orders frames 0..n-1 along a short path through the distance matrix. */
export function orderFrames(dist: Float32Array, n: number): number[] {
  if (n === 0) return [];
  return greedyPath(dist, n, mostIsolated(dist, n));
}
