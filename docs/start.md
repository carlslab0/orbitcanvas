[Orbit](../README.md) / [Guides](README.md)

# Your first presentation

## Choose a language

Orbit starts in English or German according to the browser’s preferred languages. Use **File → Language** (**Datei → Sprache**) to choose **English**, **Deutsch** or **System**. On a phone, open the menu next to the presentation name. The choice applies to this browser. If local storage is unavailable, the choice lasts for the current page.

Changing the interface preserves your slides. To translate the presentation itself, use [Orbit AI](ai.md) and choose **Revise deck → Translate**. Check the selected text and the provider before sending a request.

## Open Orbit

[Download Orbit 0.51.0](https://github.com/carlslab0/orbitcanvas/releases/download/v0.51.0/Orbit-0.51.0.zip), unzip the archive and open `Orbit-0.51.0.html` in a recent desktop browser. You can edit, present and export offline. On a phone, open a hosted HTTPS copy and tap the arrow beside the deck name for **File**.

If you have the source code, run `python3 serve.py` and open [the editor](http://127.0.0.1:3000/) on the same computer, or make a single offline file with `python3 tools/portable.py Orbit.html`.

Try [Bloom](http://127.0.0.1:3000/?demo=bloom) for a six-stop tour with coordinated object motion, a close-up and a connected map. Run `node examples/bloom.mjs > bloom.orbit` for the same project as a file.

## Start with the canvas

Double-click empty space and type. Tap a spot before choosing Shape or Arrow. Drag an object across the edge of a frame to detach it. Drop it entirely inside a frame to attach it. Shift-click several free objects and choose **Frame selection** to wrap them. Choose **Zoom stop** to track one object, or **Draw view** to save any area of the composition as a stop. See [the editor comparison](history/research.md) for the design rationale.

## Make a short tour

1. Open **Templates**, pick **Bloom** and use the template. The four frames are places on a canvas. The six stops on the left tell the camera where to go.
2. Select **Every dot is a fruit** in the story path. The next stop zooms in on the same illustration. Edit a frame once and every visit shows the change.
3. Choose **Present**. Press the right arrow to advance through the reveals and visits. Press **Esc** to return to the editor.
4. Save an editable copy. Choose **Export** to make a separate file for the audience.

## Keep an editable copy

Choose **File → Save a copy (.orbit)** or press **Ctrl/⌘ + S** before switching builds or devices. The editable `.orbit` file contains version 8 JSON. Keep it private. It includes all routes, speaker notes and embedded media. Older builds may discard newer features when saving.

On your first visit, **Import** offers **Open Orbit project (.orbit)** and **Import PowerPoint (.pptx)**. You can also use **File → Import .orbit** to open Orbit projects. Confirm the size warning for [large backups](saving.md#large-backups). Orbit reads versions 1–8, including older `.orbit.json` and `.json` files. Each import opens as a separate project in the local library. If the library is unavailable, back up your current deck first.

See [Saving and recovery](saving.md) to restore an earlier version, remove a deck or prepare for offline editing.

Imported decks can contain [linked pictures](editing.md#linked-pictures). Orbit blocks those requests by default. To include a picture without contacting its site, replace it with a file from your device.

Next, [design a route](presenting.md), [draft from a prompt](ai.md#create-slides) or [compare export formats](export.md).
