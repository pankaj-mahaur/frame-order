import assert from 'node:assert/strict';
import { test } from 'node:test';
import { distanceMatrix } from './distance.ts';

test('mean absolute difference, symmetric with a zero diagonal', async () => {
  const data = Float32Array.from([0, 0, 10, 10, 0, 30]); // three 2-pixel thumbnails
  const dist = await distanceMatrix({ count: 3, size: 2, data });
  assert.deepEqual([...dist], [0, 10, 15, 10, 0, 15, 15, 15, 0]);
});

test('worker threads give the same matrix as a single thread', async () => {
  const count = 50;
  const size = 20;
  const data = Float32Array.from({ length: count * size }, (_, i) => (i * 7919) % 256);
  const single = await distanceMatrix({ count, size, data }, 1);
  const threaded = await distanceMatrix({ count, size, data }, 3);
  assert.ok(single.some((d) => d > 0), 'test data must give non-zero distances');
  assert.deepEqual([...threaded], [...single]);
});
