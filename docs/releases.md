# Orbit 0.51.0 · Long presentations and local AI

[Quick start](start.md) · [Saving and recovery](saving.md) · [Export guide](export.md) · [Build instructions](development.md#build-and-check-a-release)

- **Correct a repeated figure.** Choose [File → Find and replace](editing.md#correct-a-value-throughout-the-project) to review titles, text, notes and chart cells across routes. Select the matches to change and undo them together. The preview can show private notes. Check calculations separately.
- **Keep camera stops in order.** Select the stop that should come before the new view. Pan, edit free objects and use [Draw view](presenting.md) to insert at that position. A deleted canvas overview stays off that route.
- **Move a whole chapter.** Open [Sections](presenting.md), select a range of visits and move them together with their notes and effects. New frames and slides can join the selected section.
- **Number slides by chapter.** When pasting an outline, choose a [small heading](editing.md#number-slides-by-chapter) and continue numbering or start again. Apply a new rule to a chapter while keeping imported and manually edited headings.
- **Run AI without WebGPU.** Orbit starts with [On this device](ai.md#local-models). Download a supported CPU model or open a compatible GGUF file. Review downloads and remove local copies in [Models & storage](ai.md#manage-model-storage). The first setup can require an internet connection. You can still design an outline offline without downloading a model.

## Upgrading

Orbit reads project versions 1–8 and writes version 8. In your previous editor, choose **File → Save a copy (.orbit)**. Keep this backup private. Open `Orbit-0.51.0.html` and choose **File → Import .orbit**. Keep the backup if you plan to use an older editor that may discard new settings.

For a static site, replace the previous files together at the same address. Close all Orbit tabs and reopen the editor to activate the 0.51.0 cache.

## Earlier releases

### [0.50.1](https://github.com/carlslab0/orbitcanvas/releases/tag/v0.50.1) · Local editor

- **Keep your work.** Press **Esc** during draft playback to return to the slides. Orbit asks before discarding edited drafts. Dates such as “14. Mai” and ordinal titles survive import and saving.
- **Recover a presentation.** Confirm large, trusted backups over 25 MiB before import. Keep edits from a tab conflict or a browser storage outage in a separate project. See [Saving and recovery](saving.md).
- **Start without an account.** Choose **AI → Create slides → Paste outline · Offline**. If the browser cannot run a local AI model, Orbit explains the limitation. You can still design an outline offline.
- **Review a data brief.** With [Only use my information](ai.md#draft-with-ai), Orbit checks for excerpts in your source and offers a shorter draft when needed. Compare the input and draft to check context and conclusions.
- **Find tools and share safely.** Search for **Save a copy** or **Kopie speichern**. Ask Orbit shows local guidance on which files contain presenter notes. Navigate long pasted answers with the keyboard. German review labels, route names and export counts follow the interface language.
- **Edit on a phone.** Choose between Orbit and PowerPoint on import. Rename the deck, drag a selection and reach library actions even on narrow screens.

### [0.50.0](https://github.com/carlslab0/orbitcanvas/releases/tag/v0.50.0) · Local editor

- **Run Orbit locally.** Open a single HTML file or serve the static site. Editing, presenting and exporting run in the browser. The preview command `python3 serve.py` serves only static files.
- **Move a deck between devices.** Use **File → Save a copy (.orbit)** and import the file on the other device. The editable file contains all routes, speaker notes and original embedded media. For a copy without speaker notes, choose **Export**.
- **Review [linked pictures](editing.md#linked-pictures).** Orbit blocks external pictures by default. Choose **File → Load linked pictures…** to review the sites before sending image requests. Permission ends when you block the pictures, switch projects or reload.
- **Present on a second screen.** Use **Present → Presenter → Open audience window** on the same computer. Before ending the talk, choose **Review recap** to download selected stop titles as plain text. Both work offline.
- **Manage local data.** In **Deck library → Trash**, restore a deck or choose **Delete permanently** to remove it and all its saved versions from the library. Keep an editable backup of work you may need again.
- **Choose whether to remember prompts.** [Prompt history](ai.md#prompt-history) is off by default. Choose **AI → History → Enable saving** to keep new entries. Previous entries remain available to reuse or delete. Optional remote AI requests go directly to the provider you choose. Check the included text and costs before generating.

### 0.41 previews · Visual storytelling and camera review

- Try [the water cycle](ai.md#create-slides) as an editable nine-stop template, or pick one of three bilingual offline outlines.
- Compare three angles for each of six story approaches. Use **Compare looks** to try four visual styles or eight color themes. Reorder slides with their photos and notes.
- [Check the draft](ai.md#check-and-edit-a-draft), compare the estimated speaking time with your budget and download the outline as UTF-8 text.
- Preview close-ups, chapter pullbacks, entrance effects and camera moves before applying a draft.

### 0.40.0 · English and German

[Quick start](start.md) · [Add a language](development.md#add-a-language) · [All guides](README.md)

- Orbit follows the browser’s preferred languages on first use. German regional variants such as `de-AT` and `de-CH` use German. English is the fallback.
- **File → Language** or **Datei → Sprache** switches the editor in place. The preference is local to this browser. Choose **System** to follow the browser again.
- Search for tools in either language in the German interface. New AI drafts start with the interface language when supported. Choose a different output language in Orbit AI.
- The standalone editor includes both languages, German quick help and the full English reference. The offline HTML presentation carries its playback labels with it. Existing slide text, speaker notes and titles keep their original wording.

### 0.39.0 · Repository refresh

[Quick start](start.md) · [All guides](README.md) · [Development](development.md)

- The GitHub overview now shows the Bloom project and links directly to the guides for editing, presenting, AI and export.
- Browser code lives in `web/`, grouped by feature. Run `python3 serve.py` from the checkout as before. If you previously served the checkout as a static folder, point the server at `web/` or use the [static site archive](development.md#build-and-check-a-release).
- Build a single file with `python3 tools/portable.py Orbit.html`. The [testing guide](testing.md) covers the new test locations.

### 0.38.0 · Motion and illustrations in Create slides

- **One brief for the whole draft.** Create slides plans camera moves, object entrances and scene ideas alongside the slide outline. Orbit uses the layout to fill in missing motion settings. Charts and process diagrams reveal related labels, marks and connectors together. Classic slides default to cuts. **Motion → None** turns off movement.
- **Choose how to handle pictures.** OpenRouter starts with **Review suggestions**. Edit prompts and approve selected images together, or skip them. **Generate automatically** authorizes up to 1, 2 or 3 paid image requests for a 3-, 5- or 8-slide draft. This choice resets after one draft and is unavailable with pasted chart data. **Built-in artwork only** skips image generation.
- **Review before applying.** Use **Play draft** to see the story path, or **Preview animation** to step through a slide. Adjust timing, camera travel and bend. Completed images stay available if another request fails or you stop the batch. Retrying the remaining selections skips completed images.

### 0.37.0 · Editable visuals, image models and story animation

- **Choose a provider.** A fresh page starts with **OpenRouter**. Open **Change provider** for **On this device** or **Custom provider**. With OpenRouter selected, check **Use ChatGPT by copy and paste instead** for a manual exchange. Orbit remembers your provider until reload. Switching sends no prompt.
- **Create editable visuals.** Open **AI → Visual** for a flowchart, concept map, bar chart, line chart or table. The model receives the brief, visual type and language. Orbit uses your chart cells locally. Edit the layout, color, title and content. Orbit inserts a new frame by default. You can also use the current frame or canvas. [Try the walkthrough](walkthrough.md#create-an-editable-visual).
- **Choose an image model.** **AI → Image** and supported slide drafts offer **MAI Image 2.7 Flash** and **Gemini 3.1 Flash Lite Image**. Each **Generate image** action requests one square picture through OpenRouter and can cost credits. Slide drafting and model selection never trigger an image request. See [image settings](ai.md#image).
- **Animate the story path.** Preview the incoming camera move and entrances for 1–12 stops, including close-ups, regions, wide shots and canvas views. Adjust travel, bend, zoom, timing and object paths. Use **Keep** for either camera or entrance, exclude individual groups or uncheck stops. **Apply animation** saves native effects and camera moves in one undo step. [Review the controls](ai.md#animate).

### 0.36.2 · Switch OpenRouter accounts

**Switch account** and **Disconnect** stay within reach at the bottom of Orbit AI, including after a credit error. Switch accounts on the OpenRouter website, return to Orbit and choose **Reconnect OpenRouter**. This preserves the current task, model and prompt. You choose when to resume generation. See [OpenRouter sign-in](ai.md#openrouter-sign-in).

### 0.36.1 · OpenRouter sign-in

- **Connect from the standalone editor.** The editor works offline, but OpenRouter needs internet access. Orbit now reports code exchange and key verification separately. A failed sign-in sends no prompt. Each network step times out after 15 seconds.
- **See which limit applies.** Orbit shows the temporary key’s allowance at the last check and when it expires. When OpenRouter identifies the reason for a spending restriction, Orbit explains it without showing private provider responses.
- **Bring a restricted key.** Choose **AI → OpenRouter → Use existing API key** to keep your selected model and skip the authorization code. This uses the key’s own spending limits. [Review the setup](ai.md#openrouter-sign-in) before generating.

### 0.36.0 · AI revisions, images and animation

Orbit no longer includes the local folder integration. Open existing projects with **File → Import .orbit**. No file conversion is needed. When updating a self-hosted installation, replace the previous static files to remove obsolete downloads.

- **Choose a presentation style.** In **AI → Create slides**, choose **Zoom map** for linked topics, **Classic slides** for a full-screen sequence with cuts or **Auto** for a suggested layout. Edit the outline, switch styles or preview entrances during review without another request.
- **Generate one picture at a time.** Open **AI → Image** or expand **Generate image** on a supported draft slide. Each request uses Gemini 2.5 Flash Image through OpenRouter and can cost extra. Review and describe the picture before inserting it. See [image setup and costs](ai.md#image).
- **Animate an existing story.** Choose **AI → Animate**, check up to 12 full-frame stops and describe the movement. Preview entrances and adjust camera moves. Applying replaces effects, starting visibility and camera moves on checked stops. Edit the effects in the Inspector or use Undo once to restore the previous settings.
- **Revise a presentation.** Open **AI → Revise deck** to improve wording, shorten text, translate it or give your own instructions. Work on the whole deck or choose frames. Locked objects and charts stay unchanged. A change to a shared frame appears on every route that uses it.
- **Check what goes to the model.** Choose **Review included text** to inspect the destination, request count and individual fields. Deselect anything you want to keep private. Speaker notes from the active story are off by default. Large revisions can use several requests, each of which may incur charges with a remote provider.
- **Compare drafts.** Choose **Try another model** to get a second opinion. **Compare drafts** lets you switch between the last four results while the dialog is open. Open **Preview frames** to compare eligible frames before and after the checked edits. Filter the suggestions, compare each replacement with the original and check flagged numbers or longer lines.
- **Keep the edits you want.** Edit replacements and select which changes to apply. With a local deck library, the default is **New copy**. Applying to **Current deck** creates one undoable edit.
- **Reuse instructions.** Open **AI → History** to search up to 40 recent prompts and pin up to 10. Reuse opens a prompt for editing without sending it. In 0.36 this was enabled by default. From 0.50, prompt saving is opt-in. Anyone using the same browser profile can see them. Pause saving, delete individual prompts or clear the history there.
- **Save editable files as `.orbit`.** Choose **File → Save a copy (.orbit)**. The file still contains version 8 JSON, including private notes. **File → Import .orbit** also accepts older `.orbit.json` and `.json` projects without renaming them. Prompt history stays in the browser.

### 0.35.0 · Browser Studio and Orbit AI

- **Create a presentation with AI.** Open **AI** or **File → Orbit AI**. Generate on your device, select a text model with OpenRouter, or connect a compatible Chat Completions server. You can also copy a prompt into ChatGPT and paste the response back. [Orbit AI setup](ai.md#orbit-ai) explains downloads, credentials, costs and browser requirements.
- **Review every slide.** Choose from four themes and 13 slide layouts. Edit illustrations, notes and camera moves before approving the chapter layout. Supply your own values for charts. Rewrite selected text, make a shorter route or use **Ask Orbit** to find a tool. Help suggestions work offline.
- **Build and rehearse a story.** Paste an outline or bring in PowerPoint slides, create linked chapter overviews and switch between Map, Slides and Storyboard. Link a chart to a table, move artwork for one visit and reuse frames across named routes. Resume a rehearsal after an interruption.
- **Prepare an audience copy.** Preview framing and reveals, check the PowerPoint conversion report, export a reading view or tagged PDF, or render selected views for a sanitized audience file. Review retained media and off-route content before sharing.

### 0.32.0 · Editing and playback polish

- Choose **File → Save a copy** or press **Ctrl/⌘ + S** to download an editable backup, including notes. On narrow screens the arrow beside the deck name opens the same menu. Use the arrow keys to move between commands and Escape to close the menu.
- Local editing now shows **Editing…** while a text field holds a draft. Orbit finishes the active text edit when the page goes into the background or reloads, before recording pending library saves. Browser storage limits and abrupt crashes can still interrupt a save.
- Type a title, subtitle or text label to see line breaks on the canvas. When a label is clipped, choose **Fit text** to reduce its font size without moving its box. One Undo restores the previous size.
- On phones, **Story** and **Edit** switch between full-width panels. Short landscape windows use a side panel. The canvas keeps its center when a zoomed view changes size. The text field opens above Arrange.
- In Draw, hold Space and drag to pan. Pen input takes priority over overlapping touch contacts. Tapered lines follow quick curves and the eraser follows the visible ink more closely. Hover a compatible pen or mouse to preview the eraser size.
- During presentations, long marks keep their overall shape. The live ink controls fit smaller screens and handle keyboard navigation. Stray touches during a stroke no longer advance the show. Standalone HTML players include these fixes.

### 0.31.0 · Pencil and ink

Draw with a stylus, finger or mouse. On iPad, open the editor in Safari and tap Draw with Apple Pencil. The drawing view also opens directly at `?tool=draw`. Tablet side panels make room for a collapsible palette. A pen takes priority over an unfinished touch mark. Pencil only ignores single touches and keeps two-finger pan and zoom available between strokes.

Choose Templates → Coastlines → Use to open a practice sheet with an editable drawing and space for your own strokes. A link ending in `?template=coastlines` opens its preview.

Pressure-sensitive pen strokes are editable vectors. A two-digit hex value per point travels with the original centerline in the optional `pressure` field. Older editors can display the line at a uniform width and can discard pressure when saving. Highlighters and live presenter ink deliberately use a fixed width. The presenter pen has its own Pencil only toggle for local and exported presentations.

Draw inside a frame to keep the stroke with that frame. Use Lasso within a single layer. The eraser removes entire unlocked strokes in one undoable gesture. A stop focused on erased ink falls back to its frame or the whole canvas, retaining its notes and timing.

Test input with `python3 tests/browser/pencil.py http://127.0.0.1:3000/`. Repeat with the standalone file URL and `--engine webkit` or `--engine firefox`. Chromium injects pen and multi-touch events through the browser. The other engines simulate pen events in the DOM. Check actual stylus pressure, palm contact and scrolling on physical iPad hardware before relying on a particular model.

### 0.30.1 · Readable playback timing

The interval control keeps a dark background and a visible chevron in mobile WebKit. The same appearance travels with the HTML player. The native menu remains available for touch, keyboard and forced colors.

### 0.30.0 · Bloom

This release brings the offline editor, presenter and export tools together on the main branch. Orbit is free software under the MIT license.

Choose **Templates → Bloom → Use**. Press Present to follow a bee, zoom into the surface of a strawberry and pull back to four connected frames. Every illustration is made of editable Orbit objects. The gallery previews the same camera curves and connecting arrows as the editor. Connector text gets a contrasting outline even when you change its color.

The standalone player opens at `?demo=bloom` on a hosted or portable editor. It leaves local projects alone. For an editable file, open the Bloom template and choose **File → Save a copy**.

See [early milestones](history/roadmap.md) for earlier releases and project format changes.
