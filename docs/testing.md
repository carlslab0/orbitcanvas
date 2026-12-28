[Orbit](../README.md) / [Guides](README.md)

# Test Orbit

## Long presentations

Start the local server with `python3 serve.py`. In a second terminal run `python3 tests/browser/long_stories.py` with Playwright installed. You can pass a different editor URL and `--chromium /usr/bin/chromium`. The test uses a fresh German profile to create camera views, reload after deleting the overview, move stops, append outlines, update headings, replace selected numbers and compare saved projects after Undo.

## Studio regression suite

The [Studio workflow](../.github/workflows/studio.yml) runs the core checks, local AI availability in Firefox, the WebKit language checks and a Chromium suite on pushes and pull requests. After the browser setup below, run this from the checkout root. The suite starts its own static file preview. No provider account is required.

```sh
python3 -u tests/browser/studio_suite.py
```

With a compatible system Chromium, append `--chromium /usr/bin/chromium`. If your managed browser blocks `file:` URLs, add `--skip-file-urls` to skip the direct disk checks. The default CI run opens the standalone editor and its exported reader from disk, including a draft with simulated provider responses. The suite builds a fresh static ZIP and an isolated standalone HTML file in a temporary directory. It serves each on an ephemeral loopback port and disconnects the browser after the editor loads for the offline edit checks. A separate check waits for the service worker cache, closes the tab and reopens the editor offline. The provider scenarios intercept requests.

The [large backup tests](../tests/browser/large_backups.py) reopen image-heavy and migrated projects in fresh profiles. The [phone tests](../tests/browser/mobile_layout.py) exercise the title, toolbar and active library cards in English and German. The [welcome checks](../tests/browser/welcome.py) choose an import format with touch and keyboard, cancel a PowerPoint import and open Bloom as a separate project.

The [local workflow](../tests/browser/local_only.py) rejects unexpected HTTP requests and WebSockets while importing, changing, reopening and exporting a presentation. It runs on both distributions. The static build checks recovery after interrupted saves, deletion of a deck with its versions, opt-in prompt history and the HTML export warnings. Both builds check the offline presenter recap.

The [draft playback checks](../tests/browser/ai_draft_exit.py) exercise Escape, keyboard focus, closing a modified draft and preserving the open project. [Source-only drafts](../tests/browser/ai_source_only.py) use a school travel example with a deliberately unsupported claim and a shorter valid reply. Language and keyboard scenarios use fixed local responses. The suite also checks the menu labels in Finder, presenter note guidance and local AI availability.

The suite also compares story angles with the manual handoff and checks color and artwork selection, camera crops and localized travel times. The water cycle scenario plays the nine-stop demo, follows the evaporation shortcut, applies the template and checks that teaching notes stay out of the audience export. It runs on both builds.

## Language checks

Follow [Browser setup](#browser-setup) and install the other engines with `python3 -m playwright install firefox webkit`. Run both editor formats in Chromium and WebKit. See [Local AI checks](#local-ai-checks) for the German and English browser capability messages.

```sh
node --test tests/js/languages.mjs
python3 tools/portable.py Orbit.html
python3 tests/browser/languages.py http://127.0.0.1:3000/ Orbit.html chromium
python3 tests/browser/languages.py http://127.0.0.1:3000/ Orbit.html webkit
```

The test uses temporary browser profiles. It covers regional defaults, local overrides, denied storage, system changes, search, author content, AI controls, help, a phone-sized menu and exported reader playback. No provider credentials are needed.

## Core checks

Run these commands from the repository root with Python 3.11+ and Node.js 22.18+.

```sh
node --test tests/js/*.mjs
python3 -m unittest discover -s tests -v
```

## Browser setup

Use an isolated Python environment. Install Playwright and its Chromium build, then keep the development server running in one terminal.

```sh
python3 -m venv .venv
. .venv/bin/activate
python3 -m pip install playwright
python3 -m playwright install chromium
python3 serve.py
```

In another terminal, activate the same environment. Start with `python3 tests/browser/smoke.py http://127.0.0.1:3000/`. The standalone build is also covered by the [packaging checks](development.md#build-and-check-a-release).

## AI checks

With the server running, use the Chromium smoke suite. The suite requires Python Playwright and either system Chromium or Playwright’s Chromium build. Use Node.js for the JavaScript checks. The following smoke checks simulate providers and require no account or model download.

```sh
node --test tests/js/ai_*.mjs
python3 tests/browser/ai_cloud.py
for scenario in ai_editor ai_editor_cloud ai_providers ai_ask ai_rich ai_create ai_smart_draft ai_visual ai_animate ai_history ai_revise ai_revision_stress project_files
do
  python3 "tests/browser/$scenario.py" http://127.0.0.1:3000/ || exit 1
done
python3 tools/portable.py Orbit.html
python3 tests/browser/ai_portable_smart.py Orbit.html
```

### Local AI checks

Keep the server running on port 3000. Install the three Playwright browser engines with `python3 -m playwright install chromium firefox webkit`. These checks use temporary profiles, simulated capabilities and local fixtures. They require no model downloads or credentials.

```sh
for browser in chromium firefox webkit
do
  python3 tests/browser/ai_compatibility.py --browser "$browser" || exit 1
  python3 tests/browser/ai_model_storage.py --browser "$browser" || exit 1
done
```

- [Compatibility](../tests/browser/ai_compatibility.py) checks the initial local selection, English and German notices, WebGPU limits, CPU availability and offline outline preview. Opening AI and switching models must leave the network idle.
- [Storage](../tests/browser/ai_model_storage.py) opens temporary and saved GGUF files, reloads the editor and exercises removal and cleanup with WebGPU disabled. Unrelated caches must survive.
- [CPU inference](../tests/browser/ai_cpu.py) is an optional runtime test. It builds a tiny GGUF locally, verifies the runtime files and tests plain text and structured output offline. Run `python3 tests/browser/ai_cpu.py --browser firefox --download` to fetch the pinned runtime from jsDelivr. To use matching files already on disk, replace `--download` with `--runtime-dir PATH` containing `index.js` and `wllama.wasm`. Repeat with `--compat` to exercise the compatibility build.

The [Local AI workflow](../.github/workflows/local-ai.yml) checks the public model metadata and runs the small offline inference test in Firefox, Chromium and WebKit on relevant beta changes. The WebKit test blocks HTTP and sockets individually because offline emulation can prevent access to local files.

For a [full model check](../tests/browser/ai_catalog.py), run `python3 tests/browser/ai_catalog.py --download`. This downloads about 630 MB to disposable Firefox profiles. Add `--browser chromium` or `--browser webkit` to test another engine. WebKit runs in Playwright and needs a separate Safari check on macOS. The test starts with empty storage, checks that opening AI sends no external requests, downloads each model after confirmation, reloads the editor and runs a fixed prompt with the network blocked. Finally it removes the model and checks that cleanup returns storage to zero. The Firefox check runs in the workflow on manual dispatch or for a matching beta push with `[check-models]` in the commit message.

In the installed browsers, verify the CPU or GPU label, generate a three-slide preview and try a rewrite in a fresh profile or site origin. Use a disposable GGUF to check **Delete model**. The [provider UI test](../tests/browser/ai_providers.py) intercepts the Ollama management endpoints, including deletion, so the real installation stays intact.

For a live check, open **AI → Models & storage → Local model requirements**. Compare the reported adapter values against the [WebGPU requirements](ai.md#why-webgpu-can-be-unavailable-in-firefox). Record the browser, operating system and first unmet requirement if Qwen’s WebGPU option is unavailable. If only a GPU feature is missing, a compatible CPU model should remain selectable.

1. Choose a CPU model, confirm its download and verify that the prompt remains editable. Generate a short draft. Repeat with WebGPU or Gemini Nano if available.
2. Wait for the editor and model to be ready offline, disconnect, reload and retry in the same profile. Try all seven local tasks, including Visual, animation planning and a revision on selected frames. Check prompt reuse and paused history. Verify approval, export, reopening and undo.
3. In a disposable profile, interrupt a download and reopen **Models & storage**. Verify that new partial files are gone or reclaimable. Remove the test models and clean up any unused runtime. Reopen the deck and confirm it is unchanged.

### Optional provider checks

The image smoke test uses a simulated OpenRouter reply. To opt in to a single paid synthetic request, set `OPENROUTER_API_KEY_ORBITTESTING` in the environment and run `node tests/js/ai_cloud_smoke.mjs --live` with an authorized account.

**Optional paid OpenRouter test.** Build a fresh standalone editor with `python3 tools/portable.py Orbit.html`. Set `OPENROUTER_API_KEY` to a restricted key in your environment and run `python3 tests/browser/ai_studio_live.py Orbit.html --live`. The default run requests a flowchart, an animation plan and an image using a sample deck. Each request can cost credits, including a separate charge for the image. Add `--cases process` to request only the flowchart or `--cases illustrated` to test a three-slide draft and its cover picture in two requests.

### Experimental design and motion checks

Follow [Browser setup](#browser-setup) and leave `python3 serve.py` running on port 3000. Run the commands below from the repository root in the second terminal. The browser scripts use Chromium by default. Offline cases disconnect after loading the editor. Provider cases simulate OpenRouter requests, including image generation. No credentials or credits are needed.

| Check | Command | Expected result |
|---|---|---|
| Offline story angles | `python3 tests/browser/ai_angles.py` | Changing the angle changes the steps. The manual prompt follows the preview in either language. |
| Local sample and outline | `python3 tests/browser/ai_outline.py` | Preview works offline in English and German. The outline stays separate from the prompt. |
| Camera moves and chapter breaks | `python3 tests/browser/ai_chapter_motion.py` | Preview inferred chapter starts, merge and split chapters, keep a manual cut, save and undo. |
| Personal photos | `python3 tests/browser/ai_draft_photo.py` | Cancel a local import, reject a disguised file and compare crops. Apply the photo and undo without a provider request. |
| Design comparisons | `python3 tests/browser/ai_alternatives.py` | Style and theme previews match the deck. A slide arrangement changes only the chosen page. |
| Existing story | `python3 tests/browser/ai_motion_styles.py` | Local camera and entrance choices preserve unchecked stops and support Undo. |
| Saved looks | `python3 tests/browser/ai_looks.py` | Only design settings are saved. Applying and undoing a look preserve later edits. Removing it clears both lists. |
| Story path | `python3 tests/browser/ai_creative.py` | The radial preview and applied deck both have nine stops, including one close-up and two chapter pullbacks. |
| 3 to 8 slides | `node --test tests/js/ai_story_beats.mjs tests/js/ai_picture_count.mjs` | Each slide gets one story step. Automatic image limits are 1 for 3 slides, 2 for 4–5 and 3 for 6–8. |
| One-draft approval | `python3 tests/browser/ai_counts.py` | Simulated 4-, 6- and 7-slide drafts respect the limits. Reusing a brief restores its count and resets images to review. |
| Wrong slide count | `python3 tests/browser/ai_smart_draft.py` | A short or long reply triggers a warning. Even after correcting the count, no image request starts until **Generate**. |
| Reduced motion | `python3 tests/browser/ai_reduced.py` | Toggling reduced motion mid-preview preserves reveal order. Closing the dialog stops playback. |
| Service worker | `python3 tests/browser/ai_cached.py` | Reload offline from the cache, create the German sample and follow a chapter link in both the editor and the exported HTML. |
| Portable editor | `python3 tools/portable.py Orbit.html && python3 tests/browser/ai_portable_smart.py Orbit.html` | The draft with two simulated images survives import in a fresh offline profile. |

## Editor and presentation checks

With the static preview running, check editing, playback, local storage and exports.

```sh
python3 tests/browser/smoke.py http://127.0.0.1:3000/
python3 tests/browser/editor_polish.py http://127.0.0.1:3000/
python3 tests/browser/pencil.py http://127.0.0.1:3000/
python3 tests/browser/playback_highlights.py http://127.0.0.1:3000/
python3 tests/browser/presenter.py http://127.0.0.1:3000/
python3 tests/browser/recap.py http://127.0.0.1:3000/
python3 tests/browser/disclosures.py http://127.0.0.1:3000/
python3 tests/browser/free_canvas.py http://127.0.0.1:3000/
python3 tests/browser/studio.py http://127.0.0.1:3000/
python3 tests/browser/movie.py http://127.0.0.1:3000/
python3 tests/browser/video_show.py http://127.0.0.1:3000/
python3 tests/browser/headings.py http://127.0.0.1:3000/
python3 tests/browser/heading_roles.py http://127.0.0.1:3000/
node --test tests/js/heading_roles.mjs
python3 tests/browser/photo.py http://127.0.0.1:3000/
python3 tests/browser/storyboard.py http://127.0.0.1:3000/
python3 tests/browser/chapters.py http://127.0.0.1:3000/
python3 tests/browser/resume.py http://127.0.0.1:3000/
python3 tests/browser/trails.py http://127.0.0.1:3000/
python3 tests/browser/connections.py http://127.0.0.1:3000/
python3 tests/browser/presenter_ink.py http://127.0.0.1:3000/
python3 tests/browser/camera_flight.py http://127.0.0.1:3000/
python3 tests/browser/media_trim.py http://127.0.0.1:3000/
python3 tests/browser/backdrop.py http://127.0.0.1:3000/
python3 tests/browser/background_exports.py http://127.0.0.1:3000/ --engine chromium --rounds 3
python3 tests/browser/richtext.py http://127.0.0.1:3000/
python3 tests/browser/charts.py http://127.0.0.1:3000/
python3 tests/browser/explore.py http://127.0.0.1:3000/
python3 tests/browser/rehearsal.py http://127.0.0.1:3000/
python3 tests/browser/stylesets.py http://127.0.0.1:3000/
python3 tests/browser/collection.py http://127.0.0.1:3000/
python3 tests/browser/drawing.py http://127.0.0.1:3000/
python3 tests/browser/media.py http://127.0.0.1:3000/
python3 tests/browser/powerpoint.py http://127.0.0.1:3000/
python3 tests/browser/library_e2e.py http://127.0.0.1:3000/
python3 tests/browser/versions.py http://127.0.0.1:3000/
python3 tests/browser/local_storage.py http://127.0.0.1:3000/
node tests/js/frame_selection.mjs
for scenario in bloom finder checks layers gestures navigator pace publish editable_slides first_flight frame_sets choreography presenter_tools stage_focus story_safety library_organize multiseries media_controls
do
  python3 "tests/browser/$scenario.py" http://127.0.0.1:3000/ || exit 1
done
python3 -m unittest discover -s tests -v
```

- [Privacy](../tests/browser/privacy.py) checks that linked pictures require approval and that unsupported links keep local projects private. With system Chromium, run `python3 tests/browser/privacy.py http://127.0.0.1:3000/ --chromium /usr/bin/chromium`.
- [Local storage](../tests/browser/local_storage.py) covers deletion from Trash, version cleanup, transaction rollback, conflicting edits in another tab and recovery after an interrupted save.
- [Offline recap](../tests/browser/recap.py) checks that the download contains only the selected titles in visit order, including repeat visits, and that leaving Present clears the list.
- [HTML export](../tests/browser/disclosures.py) verifies that warnings about original media match the files retained in the player and that speaker notes stay private.

Read [the product research brief](history/research.md) for the Prezi workflows and open-source projects that informed Orbit’s design. See [LICENSE](../LICENSE) for reuse terms.

The editor polish, Pencil and highlight checks also accept a standalone file URL and `--engine webkit` or `--engine firefox`. Run `python3 tests/browser/editor_accessibility.py http://127.0.0.1:3000/ /path/to/axe.min.js` with a local copy of axe-core 4.10.3 for optional desktop and mobile accessibility scans. Check stylus behavior on physical hardware and test assistive technologies separately.

## Extended export checks

Run `python3 tests/browser/routes.py http://127.0.0.1:3000/` with PyMuPDF and Playwright for route isolation and public exports. Run `python3 tests/browser/sanitized.py http://127.0.0.1:3000/` with Pillow and Playwright to inspect the images and clips in an audience handout.

With PyMuPDF and Playwright installed, run `python3 tests/browser/reading.py http://127.0.0.1:3000/ --axe /path/to/axe.min.js`. This checks keyboard navigation, the browser accessibility tree, text selection and PDF structure with PyMuPDF and PDF.js. Repeat using `--engine firefox` and `--engine webkit`.

Also verify with a screen reader and a PDF reader that supports tags. Open the exported HTML, use the headings list to choose a stop, follow the return link, and navigate a chart by row and column. Compare spoken headers and values with the source. In the PDF, follow bookmarks and internal links, listen through a page with several objects and an image, then copy multilingual text into a plain text editor. Review overlapping or rotated labels and check the pasted text against the original. Automated tests cannot verify speech or clipboard behavior in other applications.

With Playwright installed, run `python3 tests/browser/publish.py file:///absolute/path/to/Orbit.html firefox`. Change the last argument to `chromium` or `webkit` to test another engine. Run `python3 tests/browser/editable_slides.py` for OOXML and reimport checks. If LibreOffice is on your path, `python3 tests/browser/office_compare.py Orbit.html --rounds 4` renders the exported slides and compares them with the picture-based PDF. That optional test also uses PyMuPDF, NumPy and Pillow. Use `python3 tests/browser/endurance.py Orbit.html --seconds 3600 --interval 32` to check repeated local saves, undo, reopening and note-free audience exports with an isolated, disconnected Chromium profile.

Run `python3 tests/browser/path_workflow.py Orbit.html --engine webkit --rounds 7` for randomized checks of custom motion paths. The test edits the points, duplicates a visit, undoes and redoes it, reopens the editor, exports both formats and verifies each point in the HTML player. Firefox and Chromium are also supported. Use `python3 tests/browser/continuous_show.py file:///absolute/path/to/Orbit.html --interval 10 --loops 2 --ink` for a timed two-window rehearsal with presenter ink.

For a normal-speed rehearsal, export **Bloom** to an offline presentation and run `python3 tests/browser/bloom_rehearsal.py Bloom.html --engine firefox --loops 4`. This exercises the moving illustration, interrupted cues, resize handling, zoom-out and replay links at four screen sizes.
