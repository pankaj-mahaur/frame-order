import assert from 'node:assert/strict';
import { test } from 'node:test';
import { greedyPath, mostIsolated, orderByBrightness, orderFrames, pathLength, twoOpt } from './order.ts';

/** Distance matrix for points on a line. */
function lineDistances(xs: readonly number[]): Float32Array {
  return Float32Array.from(xs.flatMap((a) => xs.map((b) => Math.abs(a - b))));
}

const XS = [5, 0, 13, 2, 8, 1, 3]; // shuffled points; true order by value is 0 1 2 3 5 8 13

test('mostIsolated picks the frame with the farthest nearest neighbour', () => {
  assert.equal(mostIsolated(lineDistances(XS), XS.length), XS.indexOf(13));
});

test('greedyPath walks nearest neighbours from the start', () => {
  const path = greedyPath(lineDistances(XS), XS.length, XS.indexOf(13));
  assert.deepEqual(path.map((i) => XS[i]), [13, 8, 5, 3, 2, 1, 0]);
});

test('pathLength sums consecutive distances', () => {
  assert.equal(pathLength([1, 3, 0], lineDistances(XS), XS.length), 2 + 3);
});

test('orderFrames handles empty and single-frame input', () => {
  assert.deepEqual(orderFrames(new Float32Array(0), 0), []);
  assert.deepEqual(orderFrames(new Float32Array(1), 1), [0]);
});

test('twoOpt uncrosses the middle of a path', () => {
  const crossed = [0, 1, 3, 2, 5, 8, 13].map((x) => XS.indexOf(x));
  const path = twoOpt(crossed, lineDistances(XS), XS.length);
  assert.deepEqual(path.map((i) => XS[i]), [0, 1, 2, 3, 5, 8, 13]);
});

test('twoOpt can move an endpoint', () => {
  const wrongEnd = [1, 0, 2, 3, 5, 8, 13].map((x) => XS.indexOf(x));
  const path = twoOpt(wrongEnd, lineDistances(XS), XS.length);
  assert.deepEqual(path.map((i) => XS[i]), [0, 1, 2, 3, 5, 8, 13]);
});

test('twoOpt returns the path unchanged once the deadline has passed', () => {
  const crossed = [0, 1, 3, 2, 5, 8, 13].map((x) => XS.indexOf(x));
  assert.deepEqual(twoOpt(crossed, lineDistances(XS), XS.length, performance.now() - 1), crossed);
});

test('orderByBrightness sorts frames by total brightness', () => {
  const data = Float32Array.from([9, 9, 1, 1, 5, 5]); // three 2-pixel thumbnails
  assert.deepEqual(orderByBrightness({ count: 3, size: 2, data }), [1, 2, 0]);
});
