# Editing and motion at 100 frames

## Reproduce

From the repository root, serve the candidate with `python3 serve.py --port 8790`. Use a separate checkout on port 8794 for comparisons. The baseline was Browser Studio 4 at `a17858df4320ce5dc4aefa216867a7eb6012fe5c`. Always run the test scripts from the candidate checkout. Install Python Playwright and its Chromium, Firefox and WebKit engines. The fixture and all images are generated locally.

```sh
python3 tests/browser/scale.py http://127.0.0.1:8794/ --output ../baseline.json
python3 tests/browser/scale.py http://127.0.0.1:8794/ --profile --output ../profile-before.json
python3 tests/browser/scale.py http://127.0.0.1:8790/ --profile --output ../profile-after.json
for engine in chromium firefox webkit
do
  python3 tests/browser/scale.py http://127.0.0.1:8790/ --browser "$engine" --check-flight --enforce \
    --fixture ../scale.orbit --output "../scale-$engine.json"
  python3 tests/browser/document_compatibility.py http://127.0.0.1:8790/ --browser "$engine"
done
```

Each performance run opens a fresh browser context with service workers blocked, a 1280 × 720 viewport and full motion. The proposed targets are p95 edit feedback below 100 ms and at least 95% of animation intervals strictly below 33 ms. The optional `--enforce` flag fails a run that misses either target after writing evidence. Keep this gate on a consistent reference device. The default run still checks correctness on shared or slower machines.

- The 175,749-byte native v8 fixture contains a 10 × 10 grid of slides and 100 Clean stops. Its 1,000 objects include 30 distinct 256 × 144 local PNGs. The first 20 stops each have one 180 ms fade-in. All 30 images must decode before timing.
- The edit test focuses the first frame in Map and sends 60 alternating one-pixel arrow-key moves to a selected shape. For every move the test captures the time at entry to the keydown listener, waits through one rendering opportunity and checks the new DOM position in the second animation callback. Undo and redo must also restore the expected position.
- The player test triggers 20 reveals and 20 camera moves of 360 ms, including two long moves between rows. It verifies the real animation starts and finishes. It records consecutive requestAnimationFrame timestamps from dispatch to completion, excluding idle gaps. The combined percentage weights each interval equally. Percentiles use nearest ranks. The optional flight check separately interrupts a long move and verifies that frames along the path survive and offscreen exclusions clear.
- The compatibility test imports a v1 deck with an overview and locked group. It saves and reopens the migrated copy, adds repeated visits, a missing object and an alternate route, then confirms that navigation, reveals and zoom leave the JSON unchanged. Invalid versions, artwork and route references must leave both the file and current project intact. Two thumbnails must follow a nudge and undo. The unrelated frame stays mounted.

## Release comparison on 2026-12-27

For [issue #13](https://github.com/carlslab0/orbitcanvas/issues/13), the [Apple M4 reference run](https://github.com/carlslab0/orbitcanvas/issues/13#issuecomment-8122055382) reported edit p95 values of 32.3, 32.9 and 32.8 ms on v0.40.0 and 32.8, 32.4 and 33.0 ms on v0.50.0. All six runs had 100% of animation intervals below 33 ms. Use the **32.4–33.0 ms** and **100%** ranges as the v0.50.0 reference on that device with headless Chrome 159.0.8154.108 and macOS 27.3.

To check the effect of load on Linux, we also ran both releases on the same cloud instance (AMD EPYC 9V74, four CPU quota, 32 GiB memory limit, Debian 13, Playwright 1.62.0, headless Chromium 156.0.8078.79). No other test suites ran during this comparison. Shared host load can still vary. Each pair started with v0.40.0. We served the unmodified web directories from commits `3493158` and `34dd632` on separate loopback ports and used the same v0.50.0 `scale.run` with the fixture above, 60 edits, fresh browser processes, service workers blocked and the flight check enabled.

| Linux run | Edit p95 (ms) | Intervals below 33 ms | Intervals measured |
|---|---:|---:|---:|
| v0.40.0 · 1 | 47.8 | 99.85% | 686 |
| v0.50.0 · 1 | 40.0 | 100% | 685 |
| v0.40.0 · 2 | 40.9 | 99.85% | 683 |
| v0.50.0 · 2 | 46.7 | 99.42% | 686 |
| v0.40.0 · 3 | 35.9 | 100% | 689 |
| v0.50.0 · 3 | 43.8 | 100% | 685 |

The median edit p95 was 40.9 ms for v0.40.0 and 43.8 ms for v0.50.0. The respective ranges spanned 11.9 and 6.7 ms and overlapped. Both versions passed the two budgets, undo, redo and interrupted flight in all three pairs. These results do not establish a regression. The [Linux samples](scale-0.50.0.json) retain the original timing arrays, start times, fixture digest and revisions for each run. Keep performance gates on the reference device.

## Measurements

Playwright 1.66.1, headless, local HTTP on an Apple M4 MacBook Air with 10 CPU cores, 24 GiB RAM and macOS 27.3 arm64. Browser Studio 5 denotes the development candidate with editor and camera changes. This machine is a provisional reference. Other tests ran on the same laptop, and load varied.

| Studio and engine | Edit p50 / p95 / max (ms) | Animation intervals | Interval p50 / p95 / max (ms) | Reveals below 33 ms | Travel below 33 ms | Combined below 33 ms |
|---|---:|---:|---:|---:|---:|---:|
| 4 · Chromium 161.0.8219.4 | 31.1 / 32.6 / 33.2 | 691 | 16.7 / 16.8 / 33.3 | 100% | 99.79% | 99.86% |
| 5 · Chromium 161.0.8219.4 | 31.8 / 32.9 / 35 | 676 | 16.7 / 16.8 / 16.8 | 100% | 100% | 100% |
| 5 · Firefox 162.0.1 | 32 / 33 / 33 | 659 | 16.66 / 16.68 / 41.96 | 99.55% | 99.77% | 99.70% |
| 5 · WebKit 27.2 | 32 / 34 / 39 | 657 | 17 / 18 / 37 | 99.54% | 99.32% | 99.39% |

All three final runs met both targets. [Run data](scale-results.json) includes the baseline, profiles, two Firefox diagnostic runs and the three final runs. The source test writes full precision timestamps as elapsed intervals. The checked-in sample arrays use milliseconds rounded to three decimal places. Summaries and budget checks use the original intervals.

## Profile and changes

The optional profile wraps selected functions in the browser's copy of app.js, without modifying files. It reports inclusive synchronous durations. In Chromium, the baseline p95 editor mutation took 19.6 ms. Rendering accounted for 18.9 ms, including 13.2 ms in the minimap path where a viewport read after DOM replacement forced layout. Story and canvas rebuilds took 2.4 and 3.0 ms at p95. Individual percentiles do not add.

The editor now reuses the viewport dimensions tracked by the resize observer. Within-frame moves update selected nodes and transform handles. Nudges update all repeated thumbnails for that frame. Free artwork, object camera stops, transfers, transformations and copy drags retain the full render path. In the follow-up profile, p95 synchronous mutation time was 1.6 ms and rendering took 0.9 ms. The two-callback edit measure still takes about two refresh intervals.

Early Firefox runs after the editor changes recorded 70.85% of intervals below 33 ms. Camera travel was the slow part. Clean playback now excludes offscreen frames during travel on projects with at least 24 regular frames. It uses the viewport swept by every camera keyframe, including the actual start after interruption, with a margin for shadows. Free artwork remains eligible. The live stage prepares the transform for compositing and excludes already-transparent route edges from layout during travel. A culling-only run measured 85.15% before those CSS adjustments. These are individual runs under varying load.

## Limits

The measurements are callback timing proxies. They cannot establish physical display latency, compositor frame delivery, persistence completion or sustained typing speed. The fixture exercises lightweight images and a single local player. Large photographic decks, concurrent projectors, real Safari, mobile devices, battery-saving modes and high refresh displays need separate testing. Parsing and conversion are outside the timed interval. The results do not justify rewriting the parser or renderer around a worker.
