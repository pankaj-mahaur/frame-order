import { fileURLToPath } from 'node:url';

/** Root of the local eval data (gitignored): tests/<name>/frames and tests/<name>/truth.txt. */
export const TESTS_DIR = fileURLToPath(new URL('../tests', import.meta.url));
