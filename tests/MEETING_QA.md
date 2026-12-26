# Browser meeting acceptance test

Use this comparison before releasing changes to playback, authoring, import or offline storage. The test drives a presenter and an audience window in separate pages in a fresh browser context for each case. All data is generated locally. The import fixture uses the bundled PPTX generator. No user deck, login or hosted sharing service is needed.

## Reproduce

Serve the original release (commit `31950b879be14bd5e963de6b028dd6f5d01ecfad`) on port 8791 with `python3 serve.py --port 8791` from its own checkout. Start the candidate on port 8790 from its checkout. Run this script **from the candidate checkout** with Python Playwright, Pillow and the selected browser engines installed. Give each run a fresh evidence folder outside both sites.

```sh
python3 tests/browser/meeting_baseline.py http://127.0.0.1:8791/ ../qa/original --legacy --build-id 31950b8
python3 tests/browser/meeting_baseline.py http://127.0.0.1:8790/ ../qa/candidate --build-id "$(git rev-parse HEAD)"
python3 tests/browser/meeting_baseline.py http://127.0.0.1:8790/ ../qa/projector --width 1920
python3 tests/browser/meeting_baseline.py http://127.0.0.1:8790/ ../qa/firefox --engine firefox
python3 tests/browser/meeting_baseline.py http://127.0.0.1:8790/ ../qa/webkit --engine webkit
```

The presenter uses 1280 × 720. The audience defaults to the same resolution. Set `--width 1920` for 1920 × 1080. The output folder contains numbered audience PNGs and a successful run's `results.json` with OS, engine, viewport, build label, connection, private field list and observed stop and reveal sequence. The optional build ID distinguishes revisions that share a release label. Reduced motion makes camera endpoints deterministic. Use the existing camera and animation tests separately for full motion.

## Expected routes and checks

In each route, **O** means Overview and **R** means Return. The original build lacks Return after a map or internal-link jump. Only use `--legacy` with that build. The candidate must offer Return at every detour and restore the picture that was on the projector before the jump. A per-channel difference of up to 3 on the 0–255 RGB scale allows minor compositing changes within the same engine and run.

| Fixture | Expected audience sequence | What to inspect |
|---|---|---|
| sample | Beyond the Horizon → O → Follow the signal → Previous to The big picture → R to Beyond the Horizon | Clean stage hides adjacent frames. Sequential Previous and Return have different destinations. Compare images 01 and 05. |
| branch | The 15-minute city overview → Park via the linked object → walking time appears → R to the map | The caption stays hidden until the reveal. Images 01 and 04 should show the same overview. |
| repeat | Choose → first caption → second caption → O → Questions → R to both captions → Evidence → Questions → Revisit → second caption → first caption | Images 03 and 06 match. The same content has a different reveal order on the second visit. |
| powerpoint | Opening → Problem → Context → Priorities → Plan → Risks → Costs → Team → Timing → Decision → O → Context → R to Decision | All ten headings appear in order after import. Compare images 10 and 13. |
| disconnected | Same as repeat after the editor finishes caching, the connection is disabled and the page is reloaded | Open the second window offline and complete every reveal. Download the HTML and reopen it offline. Check the first reveal in offline-player.png. |

All five cases insert synthetic private speaker notes and confirm that the presenter sees them. The repeat cases add private layer labels. The PPTX also includes synthetic source notes. Audience messages must exclude the marked strings and note, layer name and comment fields. The audience document must exclude the markers, presenter panel, next cue, stop finder and Return control. The disconnected case also checks the HTML source. Review comments and role permissions on an actual shared project require the sharing tests.

## Measured pilot baseline

Captured on Darwin 27.3.0 arm64 using Playwright with the original 0.34.0 release and a development build based on the browser changes in `3c4ec91`. The table reports the resting opening frame's bounding area as a percentage of audience viewport area, along with the count of other visible frame bounds intersecting that viewport. The screenshot comparison checks actual audience pixels before and after each detour.

| Build and engine | Audience | Area | Neighbors | Successful returns |
|---|---|---:|---:|---:|
| Original Chromium 161.0.8219.4 | 1280 × 720 | 53.2% | 3 | Unavailable |
| Original Chromium 161.0.8219.4 | 1920 × 1080 | 63.0% | 3 | Unavailable |
| Pilot Chromium 161.0.8219.4 | 1280 × 720 | 84.9% | 0 | 5/5 |
| Pilot Chromium 161.0.8219.4 | 1920 × 1080 | 84.9% | 0 | 5/5 |
| Pilot Firefox 162.0.1 | 1280 × 720 | 84.9% | 0 | 5/5 |
| Pilot WebKit 27.2 | 1280 × 720 | 84.9% | 0 | 5/5 |

The opening frame retains its original aspect ratio, which accounts for the side margins. All 20 pilot return comparisons were within one RGB level. These scripted checks cover the synthetic cases. Run the separate human usability trial and physical-device tests before claiming usability, voiceover or hardware coverage.
