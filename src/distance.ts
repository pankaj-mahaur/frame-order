import type { Thumbnails } from './load.ts';

/**
 * Symmetric n x n matrix of mean absolute pixel differences between thumbnails, row-major:
 * the distance between frames i and j is dist[i * n + j]. Memory is 4 * n^2 bytes.
 */
export function distanceMatrix({ count: n, size, data }: Thumbnails): Float32Array {
  const dist = new Float32Array(n * n);
  for (let i = 0; i < n; i++) {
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
  return dist;
}
