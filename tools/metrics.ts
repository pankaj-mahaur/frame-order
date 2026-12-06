/** Scores for one predicted order against the true order. Rates are fractions in [0, 1]. */
export interface Metrics {
  /** Frames at exactly their true position. */
  exact: number;
  /** True neighbour pairs that are neighbours in the prediction, either way round. */
  pairs: number;
  /** True neighbour pairs that are neighbours in the prediction, in the true direction. */
  pairsDirected: number;
  /** Kendall tau rank correlation in [-1, 1]; a perfectly reversed order gives -1. */
  tau: number;
}

/** Why `predicted` is not a permutation of `truth`, or null if it is. */
export function validateOrder(truth: readonly string[], predicted: readonly string[]): string | null {
  const expected = new Set(truth);
  const seen = new Set<string>();
  for (const name of predicted) {
    if (!expected.has(name)) return `unknown frame "${name}"`;
    if (seen.has(name)) return `duplicate frame "${name}"`;
    seen.add(name);
  }
  if (seen.size !== expected.size) return `${expected.size - seen.size} frame(s) missing`;
  return null;
}

/**
 * Renames frames in `predicted` so that frames with the same content key (e.g. a file hash)
 * appear in their true relative order, taken in the direction the prediction runs overall so
 * that a reversed prediction is not penalised. Identical frames cannot be told apart, so any
 * order among them is equally right; this stops them from counting as errors.
 * `predicted` must already have passed `validateOrder`.
 */
export function canonicalizeDuplicates(
  truth: readonly string[],
  predicted: readonly string[],
  keyOf: ReadonlyMap<string, string>,
): string[] {
  const reference = scoreOrder(truth, predicted).tau < 0 ? [...truth].reverse() : truth;
  const byKey = new Map<string, string[]>();
  for (const name of reference) {
    const key = keyOf.get(name) ?? name;
    const group = byKey.get(key);
    if (group === undefined) byKey.set(key, [name]);
    else group.push(name);
  }
  const used = new Map<string, number>();
  return predicted.map((name) => {
    const key = keyOf.get(name) ?? name;
    const k = used.get(key) ?? 0;
    used.set(key, k + 1);
    return byKey.get(key)?.[k] ?? name;
  });
}

/** Scores `predicted`, which must already have passed `validateOrder`. */
export function scoreOrder(truth: readonly string[], predicted: readonly string[]): Metrics {
  const n = truth.length;
  if (n < 2) return { exact: 1, pairs: 1, pairsDirected: 1, tau: 1 };

  const truePos = new Map(truth.map((name, i) => [name, i]));
  const pos = predicted.map((name) => {
    const p = truePos.get(name);
    if (p === undefined) throw new Error(`unknown frame "${name}"`);
    return p;
  });

  let exact = 0;
  for (let i = 0; i < n; i++) if (pos[i] === i) exact++;

  let pairs = 0;
  let pairsDirected = 0;
  for (let i = 0; i + 1 < n; i++) {
    const step = pos[i + 1]! - pos[i]!;
    if (step === 1) pairsDirected++;
    if (step === 1 || step === -1) pairs++;
  }

  // O(n^2) inversion count: fine for a few thousand frames, and obviously correct.
  let inversions = 0;
  for (let i = 0; i < n; i++) {
    const pi = pos[i]!;
    for (let j = i + 1; j < n; j++) if (pi > pos[j]!) inversions++;
  }

  return {
    exact: exact / n,
    pairs: pairs / (n - 1),
    pairsDirected: pairsDirected / (n - 1),
    tau: 1 - (4 * inversions) / (n * (n - 1)),
  };
}
