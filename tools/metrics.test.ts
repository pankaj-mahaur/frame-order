import assert from 'node:assert/strict';
import { test } from 'node:test';
import { canonicalizeDuplicates, scoreOrder, validateOrder } from './metrics.ts';

const TRUTH = ['a', 'b', 'c', 'd', 'e'];

test('identity scores perfectly', () => {
  assert.deepEqual(scoreOrder(TRUTH, TRUTH), { exact: 1, pairs: 1, pairsDirected: 1, tau: 1 });
});

test('reversed order keeps undirected pairs but loses direction', () => {
  // The middle frame of an odd-length reversal stays in place.
  assert.deepEqual(scoreOrder(TRUTH, [...TRUTH].reverse()), { exact: 0.2, pairs: 1, pairsDirected: 0, tau: -1 });
});

test('one swapped neighbour pair', () => {
  // b a c d e: neighbours b-a (reversed), a-c (wrong), c-d, d-e; one inversion out of 10 pairs.
  assert.deepEqual(scoreOrder(TRUTH, ['b', 'a', 'c', 'd', 'e']), { exact: 0.6, pairs: 0.75, pairsDirected: 0.5, tau: 0.8 });
});

test('single frame scores perfectly', () => {
  assert.deepEqual(scoreOrder(['a'], ['a']), { exact: 1, pairs: 1, pairsDirected: 1, tau: 1 });
});

test('validateOrder accepts any permutation', () => {
  assert.equal(validateOrder(TRUTH, ['e', 'c', 'a', 'b', 'd']), null);
});

test('validateOrder rejects unknown, duplicate and missing frames', () => {
  assert.match(validateOrder(TRUTH, ['a', 'b', 'c', 'd', 'x']) ?? '', /unknown/);
  assert.match(validateOrder(TRUTH, ['a', 'b', 'c', 'd', 'd']) ?? '', /duplicate/);
  assert.match(validateOrder(TRUTH, ['a', 'b', 'c', 'd']) ?? '', /1 frame\(s\) missing/);
});

// b, c and d have identical content.
const SAME_BCD = new Map([['a', 'A'], ['b', 'X'], ['c', 'X'], ['d', 'X'], ['e', 'E']]);

test('canonicalizeDuplicates lets identical frames swap freely', () => {
  assert.deepEqual(canonicalizeDuplicates(TRUTH, ['a', 'd', 'b', 'c', 'e'], SAME_BCD), TRUTH);
  // A genuinely misplaced frame stays misplaced.
  assert.deepEqual(canonicalizeDuplicates(TRUTH, ['b', 'c', 'a', 'd', 'e'], SAME_BCD), ['b', 'c', 'a', 'd', 'e']);
});

test('canonicalizeDuplicates does not penalise a reversed prediction', () => {
  // e c b d a is the truth reversed with its identical frames shuffled.
  const scored = canonicalizeDuplicates(TRUTH, ['e', 'c', 'b', 'd', 'a'], SAME_BCD);
  assert.deepEqual(scoreOrder(TRUTH, scored), { exact: 0.2, pairs: 1, pairsDirected: 0, tau: -1 });
});
