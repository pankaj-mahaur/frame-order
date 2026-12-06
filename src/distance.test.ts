import assert from 'node:assert/strict';
import { test } from 'node:test';
import { distanceMatrix } from './distance.ts';

test('mean absolute difference, symmetric with a zero diagonal', () => {
  const data = Float32Array.from([0, 0, 10, 10, 0, 30]); // three 2-pixel thumbnails
  const dist = distanceMatrix({ count: 3, size: 2, data });
  assert.deepEqual([...dist], [0, 10, 15, 10, 0, 15, 15, 15, 0]);
});
