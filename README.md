# Frame order

Puts the shuffled frames of a video back in their original order.

The input is a folder of same-size PNG frames with random names. The program prints every
frame name exactly once, one per line, in its best guess at the original order. It runs
offline: no network, no GPU.

This is a solution to Grist Labs' frame-order puzzle. [NOTES.md](NOTES.md) covers what was
tried and where it still goes wrong.

## Run it

```bash
docker build -t frame-order .
docker run --rm --network none -v "$PWD/examples/digits/:/frames:ro" frame-order
```

`examples/digits/` holds five frames showing the numbers 1 to 5. The command prints their
five names in order 1 to 5, or 5 to 1 (see [Limits](#limits)).

Only frame names go to stdout. Progress and timings go to stderr.

## How it works

1. **Load.** Decode every PNG with [sharp](https://sharp.pixelplumbing.com/) into a small
   grayscale thumbnail, 32 px on its longer side.
2. **Compare.** The distance between two frames is the mean absolute difference between
   their thumbnails. Every pair is compared, spread over worker threads.
3. **Order.** Neighbouring frames look alike, so the original order is a short path through
   all the frames:
   - start from the frame whose nearest neighbour is farthest away (likely the first or
     last frame);
   - keep stepping to the nearest frame not yet used;
   - improve the path with 2-opt, which reverses any stretch of the path that makes it
     shorter, for at most 60 seconds.
4. **Print** the names along the path.

### When something goes wrong

| Situation | What happens |
|---|---|
| The distance matrix (4 × n² bytes) would need more than half the memory available | Frames are ordered by average brightness instead |
| A frame cannot be decoded | It is printed at the end, so every frame still appears once |
| Any other error after the frames are listed | All names are printed in sorted order |
| Non-PNG files, folders | Ignored. Symlinked PNGs are included |

## Results

Measured with `npm run eval` on clips from the Blender open films
[Tears of Steel](https://mango.blender.org/) and [Sintel](https://durian.blender.org/)
(CC BY), plus two small synthetic sets. A pair counts as correct when two frames that were
neighbours in the original are neighbours in the output, either way round.

| Set | Frames | Content | Correct pairs | Time |
|---|--:|---|--:|--:|
| `digits` | 5 | The example above | 100% | 0.3 s |
| `syn-cut` | 100 | Two synthetic ffmpeg clips cut together | 91.9% | 0.6 s |
| `sintel-fade` | 194 | Fade to black: 70 identical black frames | 96.9% | 1.0 s |
| `tos-action-cuts` | 252 | Action with scene cuts | 99.2% | 1.5 s |
| `tos-talk` | 253 | Dialogue scene | 100% | 1.5 s |
| `sintel-long` | 1,022 | Long clip | 97.7% | 5.8 s |
| `tos-long` | 2,890 | Long clip | 97.6% | 16.7 s |
| **Mean** | | | **97.6%** | |

Film frames are 640 px wide. Times are on a 12-core machine, including Node start-up.
Identical frames are interchangeable, so the scorer does not count their order as an error.

## Limits

- **Direction.** The output may run backwards. None of the direction cues that were tested
  told forwards from backwards reliably, so the direction is whatever the path happens to give.
- **Remaining errors.** On `tos-long`, 32 of the 69 wrong pairs are at scene cuts, where the
  nearest frame is often in another shot. The rest are small swaps inside a shot.
- **Very long videos.** Memory and time grow with the square of the frame count. At 2,890
  full-size (1280 × 534) frames a run takes about 30 s on 12 cores and about 60 s on 2.

## Project layout

| Path | Role |
|---|---|
| `src/main.ts` | Entry point: lists the frames, runs each step, prints the order |
| `src/load.ts` | Finds the PNG files and decodes them to thumbnails |
| `src/distance.ts` | Distance between every pair of thumbnails, on worker threads |
| `src/order.ts` | Greedy path, 2-opt, and the brightness fallback |
| `tools/` | Test-set builder and scorer, for development only (not in the Docker image) |

## Development

Needs Node 22.18 or later: the tests and tools run the TypeScript sources directly.

```bash
npm ci
npm test            # type-check and unit tests
npm run build       # compile src/ to dist/
```

To build a test set, extract frames in order, then shuffle them under random names:

```bash
ffmpeg -i clip.mp4 -vf fps=10 frames/%05d.png
npm run make-test -- frames my-clip     # creates tests/my-clip/ with frames/ and truth.txt
```

Then score every set in `tests/`:

```bash
npm run eval          # with the local build
npm run eval:docker   # through the Docker image, like the graders
```

`tests/` and `testdata/` are not committed.
