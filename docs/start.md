[Orbit](../README.md) / [Guides](README.md)

# Your first presentation

## Choose a language

Orbit starts in English or German according to the browser’s preferred languages. Use **File → Language** (**Datei → Sprache**) to choose **English**, **Deutsch** or **System**. On a phone, open the menu next to the presentation name. The choice applies to this browser. If local storage is unavailable, the choice lasts for the current page.

Changing the interface preserves your slides. To translate the presentation itself, use [Orbit AI](ai.md) and choose **Revise deck → Translate**. Check the selected text and the provider before sending a request.

## Open Orbit

To try the two starting options in this branch, run `python3 serve.py` from the source directory and open [the project chooser](http://127.0.0.1:3000/?new=1) on the same computer. You can also build a single offline file with `python3 tools/portable.py Orbit.html`. On a phone, open a hosted HTTPS copy and tap the arrow beside the deck name for **File**.

The [Orbit 0.50.1 download](https://github.com/carlslab0/orbitcanvas/releases/download/v0.50.1/Orbit-0.50.1.zip) has the earlier editor. Unzip the archive and open `Orbit-0.50.1.html` to edit, present and export offline.

Try [Bloom](http://127.0.0.1:3000/?demo=bloom) for a six-stop tour with coordinated object motion, a close-up and a connected map. Run `node examples/bloom.mjs > bloom.orbit` for the same project as a file.

## Choose how to start

Choose **New presentation** on the welcome bar or in **File**. You can also start a new deck from **File → Deck library**. **Cancel** leaves your current project open.

- **Free canvas** starts with space to arrange objects. Double-click or double-tap an empty spot to write. Add a second idea some distance away, then [set up a camera move](presenting.md#move-between-two-details).
- **Slides** starts with one blank 16∶9 slide and its first stop. Add text or an image. Choose **New slide** for another blank slide or **Layout** to start with a design.

Switch between **Canvas** and **Slides** above the work area. Both views edit the same project and play the same sequence. Switching alone leaves your content and stops unchanged. See [how to insert a slide between camera stops](editing.md#combine-slides-and-camera-stops).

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
