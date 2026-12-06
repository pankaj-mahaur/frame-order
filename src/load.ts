import { readdirSync } from 'node:fs';
import { availableParallelism } from 'node:os';
import { join } from 'node:path';
import sharp from 'sharp';

/** Longer side of a thumbnail in pixels; the shorter side keeps the frame's aspect ratio. */
const THUMB_LONG_SIDE = 32;

/** Grayscale thumbnails, one per frame, stored back to back: frame i is data[i*size, (i+1)*size). */
export interface Thumbnails {
  count: number;
  size: number;
  data: Float32Array;
}

export interface LoadResult {
  /** Names of the frames that decoded, in the same order as the thumbnails. */
  names: string[];
  thumbs: Thumbnails;
  /** Names of `.png` files that could not be decoded. */
  failed: string[];
}

/**
 * Names of the PNG files in `dir` (symlinks included), sorted so the result does not depend on
 * the file system. A link that turns out not to be a readable image fails to decode and is still printed.
 */
export function listFrames(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true })
    .filter((entry) => (entry.isFile() || entry.isSymbolicLink()) && entry.name.toLowerCase().endsWith('.png'))
    .map((entry) => entry.name)
    .sort();
}

/** Thumbnail width and height for a `width` x `height` frame. */
export function thumbSize(width: number, height: number): [number, number] {
  const short = (side: number, other: number): number => Math.max(1, Math.round((THUMB_LONG_SIDE * side) / other));
  return width >= height ? [THUMB_LONG_SIDE, short(height, width)] : [short(width, height), THUMB_LONG_SIDE];
}

async function decodeThumb(path: string, width: number, height: number): Promise<Uint8Array> {
  const { data, info } = await sharp(path)
    .removeAlpha()
    .greyscale()
    .resize(width, height, { fit: 'fill' })
    .raw({ depth: 'uchar' })
    .toBuffer({ resolveWithObject: true });
  if (info.channels !== 1 || data.length !== width * height) {
    throw new Error(`unexpected thumbnail ${info.width}x${info.height}x${info.channels}`);
  }
  return data;
}

/** Runs `fn` on every item with at most `limit` calls in flight; results keep the input order. */
async function mapLimit<T, R>(items: readonly T[], limit: number, fn: (item: T) => Promise<R>): Promise<R[]> {
  const results = new Array<R>(items.length);
  let next = 0;
  const worker = async (): Promise<void> => {
    while (next < items.length) {
      const i = next++;
      results[i] = await fn(items[i]!);
    }
  };
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker));
  return results;
}

/** Decodes every frame in `names` (files in `dir`) to a grayscale thumbnail. */
export async function loadThumbnails(dir: string, names: readonly string[]): Promise<LoadResult> {
  sharp.cache(false);
  const first = names.length > 0 ? await sharp(join(dir, names[0]!)).metadata().catch(() => null) : null;
  const [width, height] = thumbSize(first?.width ?? 16, first?.height ?? 9);

  const decoded = await mapLimit(names, availableParallelism(), (name) =>
    decodeThumb(join(dir, name), width, height).catch((err: unknown) => {
      console.error(`cannot decode ${name}: ${err instanceof Error ? err.message : String(err)}`);
      return null;
    }),
  );

  const ok: string[] = [];
  const failed: string[] = [];
  const size = width * height;
  const data = new Float32Array(names.length * size);
  decoded.forEach((pixels, i) => {
    const name = names[i]!;
    if (pixels === null) {
      failed.push(name);
      return;
    }
    data.set(pixels, ok.length * size);
    ok.push(name);
  });
  return { names: ok, thumbs: { count: ok.length, size, data: data.subarray(0, ok.length * size) }, failed };
}
