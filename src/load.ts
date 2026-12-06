import { readdirSync } from 'node:fs';

/** Names of the PNG frames in `dir`, in directory-listing order. */
export function listFrames(dir: string): string[] {
  return readdirSync(dir).filter((name) => name.endsWith('.png'));
}
