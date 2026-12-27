# PowerPoint exchange check

Start the static preview with `python3 serve.py --port 8790`. Run the following in a second terminal with Chromium and Playwright installed.

```sh
python tests/browser/conversion.py http://127.0.0.1:8790/
python tests/browser/exchange.py http://127.0.0.1:8790/ --keep ../exchange
```

Add `--office /path/to/soffice` to the second command for a local render comparison. This requires LibreOffice, PyMuPDF and NumPy. The script starts LibreOffice with a separate temporary profile. It converts only the generated fixtures and their round trips. Both tests disconnect Chromium after the editor has cached its assets.

## What counts

The predefined CASES in exchange.py generate 20 independent, single-slide packages with the bundled PptxGenJS library. Each includes a unique editable title. The denominator of 101 counts all authored native text boxes, supported solid shapes, straight lines, embedded PNG and JPEG pictures and two single-level groups including their members. The group structure counts once in addition to its members. An editable rectangle may acquire round corners. Font substitutions count as editable only if the text is still native and the change is disclosed.

Excluded from this denominator are two native charts, one native table and one embedded audio clip. The test requires an individual warning for each, including when a poster image survives without playback. The release threshold is 95% or more of supported objects editable and zero silent omissions. Missing report entries, failed typeface and emphasis checks, incorrect group structure and missing title edits fail the test independently of pixel comparisons.

For each package the test imports through the welcome flow, reads the review, exports Editable PowerPoint, inspects native DrawingML and imports that export again. It changes the reimported title through the editor, downloads the editable `.orbit` project and reads its JSON to check the native objects, text, supported styles, shape colors, directions, rotations, group membership and picture descriptions. Visual comparison measures the mean absolute RGB channel difference over each entire rendered page. A small whole-page difference can conceal a missing chart or changed glyph. Inspect the retained PDF pairs for visual problems.

Conversion.py also checks the 24-slide limit, a 24-slide review with 499 text objects and one chart per slide, cancellation before insertion, a narrow mobile review, image validation and replacement, restoration, isolated editor reports and per-page fixed-picture export in custom order.

## Local result and outstanding compatibility check

The pictures fixture checks both PNG and JPEG edges after import, editable export and reimport. Uncropped, full stretch pictures should fill their PowerPoint boxes without added transparent padding. Check crop offsets, masks and custom fills manually.

Chromium retained 101 of 101 supported objects and reported all four unsupported objects. The initial LibreOffice comparison measured 0.13–0.65% whole-page mean channel differences before the picture sizing fix. MuPDF reported unsupported screen annotations in the media case. That comparison covers visible slide pixels only. These sparse fixtures do not establish fidelity for third-party templates, complex animation, missing system fonts or real customer decks.

PowerPoint for the web remains unverified. For an authorized release check, open each generated original and returned copy in that product, compare the rendered layouts, change native text and save and reopen the result. Inspect the two groups, edited chart captions and image-only fallback visually. Record product, build, observed differences and edit failures separately. The automated test never uploads files.
