# Orbit

**Orbit 0.38.0 · Browser Studio** brings [animation and optional image generation into Create slides](#create-slides). Review the timing of each reveal and choose which pictures to generate. See the [release notes](RELEASE.md) for compatibility or follow the [Browser Studio guide](BROWSER-STUDIO.md) for a walkthrough.

Orbit is an MIT-licensed web editor for zooming presentations. Arrange frames on a shared canvas, put them in story order, and present by moving the camera from frame to frame. The included **Beyond the Horizon** deck demonstrates the workflow.

## Start in a minute

Run `python3 serve.py` and open [the editor](http://localhost:3000/) on the same computer, or make a single offline file with `python3 portable.py Orbit.html`. Editing requires no login. On a phone, open a hosted HTTPS copy and tap the arrow beside the deck name for **File**.

Choose **File → Save a copy (.orbit)** or press **Ctrl/⌘ + S** before switching builds or devices. The editable `.orbit` file contains version 8 JSON. Keep it private. It includes all routes, speaker notes and embedded media. Older builds may discard newer features when saving.

Use **File → Import .orbit** to open Orbit projects up to 25 MB. Orbit reads versions 1–8, including older `.orbit.json` and `.json` files. Each import opens as a separate project in the local library. If the library is unavailable, back up your current deck first.

Try [Bloom](http://localhost:3000/?demo=bloom) for a six-stop tour with coordinated object motion, a close-up and a connected map. Choose **Templates → Bloom → Use** to edit your own copy. Run `node examples/bloom.mjs > bloom.orbit` for the same project as a file.

## Orbit AI

Choose **AI** in the top bar or **File → Orbit AI**. On a phone, tap the arrow beside the deck name to open **File**. Each fresh page starts with **OpenRouter**. Open **Change provider** to choose **On this device** or **Custom provider**. Orbit remembers the provider when you reopen AI on the same page. Reloading resets it to OpenRouter. Opening the dialog or switching providers sends no prompt.

Seven tasks can run locally. **Image** and slide illustration requests require OpenRouter. To use ChatGPT manually, open **Change provider** with **OpenRouter** selected and check **Use ChatGPT by copy and paste instead**. Choose **Prepare prompt**, review what to copy into ChatGPT, paste the reply and choose **Review response**. This works without an API connection. On a shared computer, check [History](#prompt-history) before entering private text.

On-device prompts stay in the browser. During remote generation, OpenRouter and its selected provider, or your confirmed custom server, receive task instructions and the relevant inputs described below. Stopping a request may still incur charges. On a shared working deck, only owners and editors can use Orbit AI. Changes you approve sync like other edits.

- **On this device** runs a model in the browser. When both engines are available, choose one under **Local model**. On an Apple Silicon Mac use current Chrome on HTTPS or localhost. Qwen2.5 0.5B uses [WebLLM](https://webllm.mlc.ai/) in a worker. The explicit first download verifies about 297 MB of pinned files from jsDelivr, GitHub and Hugging Face, then caches them separately from the editor. It needs WebGPU with shader-f16, sufficient storage and GPU memory. [Chrome's Prompt API](https://developer.chrome.com/docs/ai/prompt-api) offers Gemini Nano on eligible devices. Hardware, language and browser policy determine availability. The editor’s **Ready offline** status does not guarantee that a model is cached. Test generation offline before relying on it.
- **OpenRouter** lets you search the public catalog, compare token prices or enter a model ID. GPT-4.1 mini is the default. Choose a text Chat Completions model with a provider that allows private routing. Connect through [OpenRouter OAuth with PKCE](https://openrouter.ai/docs/guides/overview/auth/oauth). In a standalone file, paste the single-use authorization code back into Orbit when prompted. Generation uses your OpenRouter credits. A [linked provider](https://openrouter.ai/docs/guides/overview/auth/byok) may charge separately. A one-hour key with a nonrenewing limit of at most $1 stays in tab memory until disconnect, expiration or page exit. Disconnect removes the local session. Revoke issued keys at [OpenRouter settings](https://openrouter.ai/settings/keys). No Orbit API key is required.
- **Custom provider** sends requests directly to a trusted OpenAI-compatible Chat Completions endpoint. Choose OpenAI, OpenRouter, Ollama, LM Studio or Other compatible API. Check the base URL including the API version (e.g. `https://example.com/v1`), its model ID and any required key. For text tasks Orbit appends `/chat/completions`. Choose **Use for this tab** to confirm the destination. Only generation sends the request. The server must allow the editor origin through CORS and accept non-streaming JSON responses. For local servers use a loopback address, allow the specific Orbit origin and grant browser local network access if requested. Remote servers require HTTPS. Model features and context limits vary.
- **Credentials** stay in page memory. Local prompt history can include provider and model names. Use a short-lived, restricted personal credential only on a trusted installation. Anyone controlling scripts on the page could access it. Use a controlled gateway for shared or production credentials. Clear the custom session with **Forget connection** or reload. Orbit’s temporary key limit applies only to its built-in OpenRouter connection.
- **Hosting** requires the full static bundle, including `ai-cloud.html` at the same path level as the editor. Allow its OAuth callback query parameters. Exclude these query strings from access logs and analytics. Serve the editor without third-party scripts. A restrictive CSP must allow the model file hosts, blob workers and WebAssembly for Qwen, and connections to openrouter.ai for cloud generation. Allow specific trusted custom providers in connect-src as needed. Neither model files nor cloud credentials are bundled into an Orbit export. Applied content follows ordinary deck sharing rules.

### OpenRouter sign-in

The standalone HTML file can edit offline. **OpenRouter requires internet access.** In **AI → OpenRouter**, choose a model, click **Connect OpenRouter**, follow the link and approve a one-hour key with a positive, nonrenewing limit of at most $1. Paste the fresh authorization code into the same tab where you started. Signing in sends no presentation content.

**Wrong account?** Choose **Switch account** at the bottom of the Orbit AI dialog. This clears the temporary key from this tab. Open the dashboard link, then use the [OpenRouter account menu](https://learn.openrouter.ai/courses/what-is-openrouter/create-an-account) to choose the funded account or organization. For a different login, sign out on OpenRouter and sign back in there. Return to Orbit, choose **Reconnect OpenRouter** and authorize a fresh key. Check your prompt and model before generating. Reconnecting never resends a request.

**Disconnect** clears Orbit’s temporary key and leaves the OpenRouter website signed in. To invalidate a key on the server, revoke it in [OpenRouter settings](https://openrouter.ai/settings/keys). For a personal API key entered through **Custom provider**, use **Forget connection**.

If you see **402** while connecting, read the failed step. **Code exchange** means Orbit could not obtain a key. **Key verification** means Orbit could not verify the issued key. Check that the selected OpenRouter account and workspace are the ones you funded. The key allowance shown in Orbit is a snapshot from the last check, separate from your [OpenRouter account balance](https://openrouter.ai/docs/api_reference/limits). Remove unused keys in [OpenRouter settings](https://openrouter.ai/settings/keys). Start again with a fresh code.

To skip the code exchange, choose **Use existing API key** or **Change provider → Custom provider → OpenRouter**. This preset keeps private routing and uses `https://openrouter.ai/api/v1`. Enter a restricted key in **API key**, check the model, then choose **Use for this tab**. Orbit sends nothing until you generate. The key’s own spending and expiry settings apply. Orbit’s temporary $1 limit does not cover this option. Use **Forget connection** to clear the key.

### Create slides

Give **AI → Create slides** a topic, audience and takeaway. Choose 3, 5 or 8 slides. For a chart or metric, paste 2–10 label and number pairs under **Add chart data**. Separate columns with commas or tabs. For remote drafts, the model receives those values. To keep chart cells local during generation, use [Visual](#visual).

| Presentation style | What the draft looks like |
|---|---|
| **Auto** | Starts with a suggested arrangement. Choose Map, Row or Timeline in the chapter planner. |
| **Zoom map** | A Prezi-style overview links to chapters. The camera moves smoothly within topics and pulls back between them. |
| **Classic slides** | A sequence like PowerPoint or Keynote starts on the first slide. Frames sit in one row with cuts by default and no added overview. |

Local models draft an outline. Qwen can also suggest built-in artwork. Compatible remote models can propose layouts, themes, key points, speaker cues and motion in the same request. Orbit fills in missing timing based on the layout and chapter.

With OpenRouter, choose **Slide images** before drafting. Orbit favors the opening and changes of topic for illustrations.

- **Review suggestions** is the default. Drafting makes no image requests. Open **Choose slides & edit prompts** to check the selected slides, edit prompts and compare [image model prices](#image). Choose **Generate** to send the checked prompts, or skip generation.
- **Generate automatically** authorizes paid requests before you see the suggested prompts. Check the estimate on the draft button. For this draft only, Orbit can request up to 1 picture for 3 slides, 2 for 5 slides or 3 for 8 slides. Adding chart data disables this option.
- **Built-in artwork only** skips picture suggestions and uses editable Orbit graphics.

Click a title to preview a slide. Edit the outline or switch styles without another request. Under **Animation**, open the timing summary to adjust **Reveal**, entrance duration and camera travel. Try **On each click** for a process or chart. **Preview animation** shows the first group, then **Next build** advances one step or data row at a time, keeping labels with their graphics. Set **Motion → None** to remove entrances and use cuts throughout.

Choose **Play draft** to see camera moves and reveals across the whole draft. **Stop preview** returns to editing. Check the destination, then choose **Preview slides** to inspect chapters. Apply or go **Back to design**.

### Visual

Choose **AI → Visual** to create editable artwork from a brief of up to 2,000 characters. For a sequence, choose **Flowchart**. For a central idea with branches, choose **Concept map**. Describe 2–6 steps or related topics. **Auto** chooses between those two layouts.

For a **Bar chart**, **Line chart** or **Table**, select **Chart or table**. Paste 2–10 rows under **Chart data**, each with one label and 1–3 numbers separated by commas or tabs. Describe the comparison or trend in the brief. Only the brief, visual type and language go to the model with the task instructions. Orbit fills in the chart cells locally. Keep private values out of the brief.

Choose **Create visual**. In the preview, adjust **Layout**, **Accent color**, the title and the labels or data without generating again. **Insert visual** adds a **New frame in this story** by default. Choose **Current frame or canvas** to use an unlocked frame or the free canvas. Use **Ungroup** to edit individual diagram parts. Keep charts and tables grouped and use **Edit chart** or **Edit table**. One Undo removes the insertion.

### Image

Choose **AI → Image**, pick an **Image model**, describe the picture and choose **Generate image**. Review it and enter an **Image description**. Under **Insert into**, Orbit selects **Current frame or canvas** when available. Choose **New frame in this story** for a separate slide. Orbit defaults to that option if you select a locked frame or a story stop such as a wide shot. Choose **Insert image** to embed a JPEG you can move, crop or replace. Undo removes the insertion.

During an OpenRouter draft, Hero, Section, Editorial and Closing layouts accept generated pictures. To work on one slide, open **Generate image**, edit the prompt or choose **Use slide title**, then generate. Check each **Image description** against the picture or choose **Restore built-in artwork**.

Choose **MAI Image 2.7 Flash** (default, about $0.01 per picture) or **Gemini 3.1 Flash Lite Image** (about $0.034). Estimates assume short prompts. Actual charges can vary. Each square picture uses one request to OpenRouter’s `/images` endpoint. The model receives the image prompt, which can include a slide title, and fixed drawing instructions. Orbit sends requests one at a time. If you stop or a request fails, completed pictures stay in the draft. You can retry the remaining selections or keep the built-in artwork.

Use the built-in OpenRouter connection or choose **Change provider → Custom provider → OpenRouter** and enter a text model ID and an OpenRouter key. The image picker works independently of the text model. The built-in one-hour credit cap does not cover custom keys. Manual ChatGPT mode cannot generate pictures in Orbit.

### Animate

1. In **AI → Animate**, check 1–12 stops on the active story path. Choose frames, close-ups, regions, wide shots or canvas views. Describe the movement and choose **Plan animation**. The model receives your direction, the selected stops’ positions and types, frame titles for full-frame stops, object counts and a description of relative camera travel.
2. Use **Preview** for one stop or **Play selected** for all checked stops. Each camera move starts at the preceding stop in the story, even if it is unchecked. The first move starts at the overview. **Replay** lets you check the camera and entrances together.
3. Adjust travel time, bend and easing. **Smooth** also lets you set the zoom-out percentage. For object motion, change the entrance duration, order and timing. **Trace path** lets you choose the entry direction and distance. A wipe takes its place when space is too tight.
4. Choose **Keep** separately for the camera or entrance to preserve that setting. Under **Edit objects**, uncheck groups to keep their existing effects and starting visibility. **Remove** clears both for the included groups. Uncheck a whole stop to leave it untouched.
5. Choose **Apply animation**. Orbit applies the reviewed camera moves. Unless you choose **Keep** for the entrance, it replaces the included groups’ effects and starting visibility. Edit the result in the Inspector or use Undo once to restore the previous settings.

### Revise deck

1. Choose **AI → Revise deck**. Pick **Improve wording**, **Shorten**, **Translate** or **Custom instructions**. Add up to 2,000 characters of direction. For translation choose a target or enter a language or region under **Other language…**. Orbit limits Gemini Nano targets to English, French, German, Japanese and Spanish, subject to browser support. Qwen 0.5B processes one field per request and leaves its suggestions unchecked. Its experimental translations can change names, dates or facts. For important translations select a stronger model and review every field. Try a single frame first.
2. Select **Whole deck**, the current frame selection or **Choose frames…**. Orbit looks for editable headings, text, image descriptions and media labels. It skips locked content and charts. Whole-deck revisions can also include the deck title, connection labels and active story titles. **Private speaker notes** is off by default and covers the active story only.
3. Choose **Review included text**. Check the destination and request count. Deselect any fields to exclude, then choose **Generate revisions** or **Translate**. The model receives instructions and checked text in batches with temporary field numbers. Media files stay in the editor. If a single field is too long, exclude it or shorten it before trying again. Each remote request may incur charges. For manual ChatGPT use, copy and review one prompt and response at a time.
4. Use **Preview frames** to compare eligible frames with the selected changes. Review warnings about numbers and longer text. Edit the wording or uncheck changes. A filter leaves hidden selections intact. Review numbers, names and line breaks even when no warning appears. Use **Try another model** to run another revision after checking the inputs again. **Compare drafts** lets you switch among the last four results while this dialog is open.
5. Choose **New copy** to keep the original in the local library, or **Current deck** to apply the selected edits in one undo step. The new copy retains all routes and notes, including notes excluded from generation. Shared decks and browsers without a local library offer only **Current deck**. Frame changes appear in every route using that frame. Run **Check → Audience preview** to inspect line wrapping and emphasis after applying.

### Prompt history

Open **AI → History** to search by text or model, filter by task and pin up to 10 favorites. **Reuse** opens the prompt for editing without sending it or switching providers. Check the current model and selection. Reusing a draft restores its presentation style. Add chart data again. Reusing a revision resets the scope to the whole deck and unchecks speaker notes.

Orbit saves prompts by default. Anyone using this browser profile on this site can see up to 40 prompts across decks, along with settings such as the provider and model name. Orbit can save text you type or paste before a request succeeds. A revision with no typed instructions saves its action, target language and model settings. Standalone image prompts, Visual briefs and animation directions can be saved. Image prompts entered inside a slide draft stay out of history. Orbit excludes selected deck text, chart cells, model responses and connection credentials from history. Keep secrets out of prompts.

Choose **Pause saving** before entering sensitive material. Delete an entry or choose **Clear all** to remove all entries, including pins. This affects local history only. Deck files and shared projects omit prompt history. If browser storage is unavailable, changes may last only until reload.

### Other AI tasks

**Rewrite** uses the text you select or paste, up to 2,000 characters. Select a heading or an unlocked, ungrouped plain text box to replace it directly. Review the result before choosing **Replace text**, **Insert text** or **Copy text**, as available.

**Shorter talk** uses your brief and up to 60 checked frame titles. Choose 3, 5 or 10 minutes, then review the proposed order and speaker cues. **Add route** makes the new route active and keeps the original. Suggested speaking times do not control playback.

**Ask Orbit** searches a built-in feature guide as you type. Expand suggestions or open the suggested editor tools without a model. Generation sends a question and reference text to the selected model. Local models use a shorter set of matching entries. Qwen chooses an existing topic and displays its exact English instructions. The guide contains no project data. Update `ai-features.js` alongside Help and Finder when adding features. Run `tests/ai_features.mjs` with Node to check coverage. Ask Orbit answers questions without editing your deck.

See [Verify](#verify) for simulated provider tests and optional live checks.

## Draw on iPad

Open Orbit in Safari and tap **Draw** with Apple Pencil, or bookmark [the drawing view](http://localhost:3000/?tool=draw) on your own host. It opens the current local project. For a blank page, use **New presentation** first. Try [Coastlines](http://localhost:3000/?template=coastlines) or **Templates → Coastlines → Use** to open a practice sheet with editable pressure strokes.

- **Pencil only** turns on when the browser identifies a pen. Turn it off to allow finger drawing. Between strokes, use two fingers to pan and pinch. Pressure changes width only on supported pens. A mouse, the highlighter and pens without pressure use a fixed width.
- Choose **Line** for straight ink, **Eraser** to remove entire strokes, or **Lasso** to select multiple strokes in one frame or on the canvas. Drag the selection to move it. **Group** keeps it together.
- Strokes fully inside a frame belong to it. Cross its edge to draw on the free canvas. Draw during a talk with **Highlights → Pen** for temporary marks instead.
- Wait for **Ready offline** on the hosted page before going offline. Save an editable `.orbit` backup, especially before changing devices or clearing Safari website data.

## Creative editing and presenting

- The **Story** and **Edit** buttons on a phone switch between the path and the Inspector. Tap the same button again to hide the panel. Hold Space and drag to pan, including while drawing.
- Preview a title, subtitle or selected text on the canvas as you type. Choose **Fit text** for a clipped label to try a smaller font size inside the same box. Undo restores the original size.

- Press **/** or **Ctrl/Cmd + K** outside a text field. Type a tool like “arrow” or “zoom out”, or find a word anywhere on your canvas. On touchscreens tap the magnifier by the zoom controls.
- Choose **File → Check presentation** before a talk. Open a result to fix clipped text, review offline media, find broken jumps and inspect stops the player would skip.
- Select an object and choose **Animate → Fade in → Add effect → Draw path**. Draw a curve, tap for a straight line or try a loop. Choose **Edit points** to refine it with the keyboard or by dragging individual dots. The object can arrive or leave along your path in Present, HTML and video.
- Press **B** in the editor for **Storyboard**. Compare each stop on arrival and after the reveals. Drag stops to rearrange them, move them to another section or repeat a visit with its own cues. Apply the whole edit at once.
- Select **Connect frames**, then pick two frames. Drag the middle of the selected line to bend it. Choose one arrow, two or none, and set a color, thickness or dash pattern. Add a **Zoom-out step** to show both frames, the curve and its label together.
- Double-tap an image to drag its crop, mirror it, add a mask, adjust color or replace it in place. The original source stays in the editable project and standard offline presentation. Use pre-redacted photos for sensitive material.
- Double-click or double-tap a built-in title, subtitle or small heading to edit on the canvas. Select once to change its font, size, weight, color or alignment, or choose Animate to reveal it on this visit. Choose Move and style headings in the Inspector to drag words in the preview or enter percentages.

- Select a story stop and choose **Travel → Zoom out to fit both** to show where it sits relative to the preceding stop. Use an instant cut to skip motion. Select a video or sound clip and trim its playback times without changing the source file.
- Choose **File → Canvas background** or select frames and choose **Background**. Start with a solid color or two-color gradient. Add an embedded photo, adjust its focal point and darken it for contrast.
- Use **File → Object layers** to name, arrange and lock objects. Ctrl-drag or Cmd-drag to make a copy. During a talk, press **G** to find any stop, including a particular reveal. The private presenter can also time each stop.
- In **Export**, pick individual stops and reveal steps for the PDF or PowerPoint. Use editable PowerPoint for common shapes, text and photos. Complex artwork can be flattened. Save PNG images up to 4K.
- Try **First flight** at [localhost:3000/?demo=first-flight](http://localhost:3000/?demo=first-flight) when running the editor. Choose **Templates → First flight → Use** to open an editable copy. Generate the same example with `node examples/flightpath.mjs > flightpath.orbit`.
- Shift-click frame backgrounds or use **Multi**. Drag, align, distribute and duplicate several frames with their internal story and notes. Use **Add zoom-out stop** to visit the whole selection in one step.
- Select several objects and open **Animate**. Play them together or open **Timing** to stagger their entrances. Preview fades, rises, wipes and pops. Rewind or skip a group in one press.
- In Present or offline HTML, use **P** to draw temporary ink, **L** for a laser pointer, **S** for a spotlight and **B** to blank the screen. **Esc** clears a tool. Open an unlisted frame from a wide view, then return to the same reveal with Next.
- Compare up to three bar or line series. Paste a table with a header row or edit the data directly. Play a local audio or video clip on entry, loop it, or start muted.
- Search, sort, star and file local decks in folders. The organization stays in the browser.
- The [release notes](RELEASE.md) cover compatibility and known limits. The in-app Help has step-by-step instructions.
- Choose **File → Deck styles** to preview five combinations of frame colors and type. Include free text to try a different font on gallery templates. The choice is optional and the edit is undoable.
- In **Present**, zoom with the magnifier, wheel or pinch. Select **+ Save view** to remember a camera position. Exit Present to insert the new regions after their original stops. Undo once to remove the set.
- During a talk, wheel or pinch to zoom. You can also press **E** or use the magnifier, tap to enlarge a detail and drag to pan. **Back to story** or **Esc** restores the same view and animation step. This works in the live audience window and exported HTML too.
- Select a frame or objects and choose **Save to collection**. In another local project, open **File → My collection** to place a fresh, editable copy. Collections live in this browser. Move projects between devices with an editable `.orbit` file.
- Use the **Chart** tool to insert editable bar, line and donut charts from spreadsheet data. Select the group to edit its data and design.
- Highlight a phrase in the Inspector or inline text editor and apply bold, italic, underline or a distinct color.
- PowerPoint import handles grouped objects, simple master and layout content, theme colors and mixed text styles.

## Creative Studio

- Preview nine editable templates, sketch directly on the canvas or create a branching **Topic** map. Each topic includes a map stop, cards with links and a return path.
- Group, rotate, resize, snap, nudge and align objects within a layer. Alt-click selects a single group member. Change typography, opacity and image orientation. Link objects to a stop or a web page.
- Use **Media** for browser-playable video or audio up to 10 MB per clip and PDFs up to 25 MB. Up to 24 PDF pages become images per import. PDF.js and its worker are bundled under the Apache 2.0 license in assets/media-LICENSE.txt.
- Use **File → Insert PowerPoint slides** for up to 24 slides at a time from a .pptx file up to 25 MB. Editable text, solid shapes, grouped artwork and embedded pictures are supported. Nested groups are flattened. Charts, gradients, animations, font metrics and complex master layouts may differ or be missing. For visual fidelity, use a PDF.
- On phones, pinch to zoom and swipe to present. The player and downloaded HTML support timed steps, looping and full screen where available. Autoplay pauses on manual navigation or embedded playback.

## Run locally

Run the development server from this directory. It requires Python 3 and uses only the standard library.

```sh
python3 serve.py
```

Open [localhost:3000](http://localhost:3000/). The editor works without a build step. Static hosting supports local editing and exports. Follow the [packaging guide](BROWSER-STUDIO.md#packaging) to build the complete static bundle. Keep private files outside the site.

## Offline editing

For a standalone editor, run `python3 portable.py Orbit.html` and open the resulting file in a current Chromium browser. It includes the editor, Help and the export tools. Back up work as editable `.orbit` files. Browser storage for file URLs can depend on the browser and file path.

On HTTPS or localhost, open **File** and wait for **Ready offline** before disconnecting. The service worker caches the application shell, Help, presenter and export dependencies. Hosted copies, API responses and remote images are excluded. Increment the cache version in offline.js whenever publishing changed assets.

## Start with the canvas

Double-click empty space and type. Tap a spot before choosing Shape or Arrow. Drag an object across the edge of a frame to detach it. Drop it entirely inside a frame to attach it. Shift-click several free objects and choose **Frame selection** to wrap them. Choose **Zoom stop** to track one object, or **Draw view** to save any area of the composition as a stop. See [the editor comparison](RESEARCH.md) for the design rationale.

## Save and collaborate

**Editing…** marks a text draft. **Draft saved locally** means the local editor saved the current text in this browser while the field was still focused. Leave the field to finish the edit. Press Escape in inline canvas text to restore the previous value. A reload or background switch also finishes the active draft. Text entered after the last checkpoint can still be lost in a crash. If **Storage full** or **Tab conflict** appears, choose **Recover** to download the unsaved deck or save a separate copy. Editable backups include private notes.

Choose **File → Version history** to name a checkpoint, download its `.orbit` file or reopen it as an independent copy. The browser library stores versions separately from the deck. Sharing the current deck or exporting a player excludes version history. Downloads of editable versions include their own notes and original media.

While editing, Orbit keeps the pre-edit state up to once per five minutes. Automatic history is bounded to 12 versions and 48 MiB per deck. When an edit runs out of storage, Orbit may reclaim that deck’s automatic history to make room. Manual versions remain until removed or browser storage is cleared or evicted. Keep important versions as files on disk. This feature requires IndexedDB and is available for local decks.

Choose **File → Deck library** for new projects, switching, renaming, duplication and trash recovery. Each browser stores decks and embedded images in IndexedDB. Orbit imports the previous browser save once, keeping the old localStorage keys intact. Two tabs editing the same local project can diverge. In the stale tab use **Recover → Save as copy**. When IndexedDB is unavailable the editor falls back to one localStorage deck. Download `.orbit` backups before clearing site data.

To enable optional collaboration, choose a private database location outside the project. For example, run the following from the project directory.

```sh
mkdir -p ../orbit-private
python3 serve.py --db ../orbit-private/decks.sqlite3
```

For a network deployment, use an HTTPS reverse proxy with site-level access controls, request limits, and backups for the SQLite file. Anyone who can reach the sharing service can create a hosted copy. Keep the database and its directory private. The bundled Python server is intended for development and trusted deployments.

1. Choose **Share**. **Fixed publication** uploads the public canvas and active story without notes or comments. Copy the viewer link. Publish again for a new version. **Shared working deck** uploads an editable copy including all routes and notes. As owner, open **Share** in the shared editor to manage invitations, revoke links or delete the hosted deck. Owners and editors can edit the deck, see private notes and switch the active route for everyone. Viewers and reviewers see the active story and shared canvas, including off-route artwork. Neither role can edit the deck or read notes. Reviewers can also read, post and resolve comments on stops, frames, headings and objects. **Active tabs** counts working owner, editor and reviewer sessions seen in the past 20 seconds. Anyone with an invitation and site access receives its role. Display names on comments are self-reported.
2. Both options retain original media and links to external pictures. Replace sensitive assets before sharing. Local edits never update either copy. The deck library pairs each original with its hosted copies and shows the local revision they came from. Viewer tabs show the current hosted revision. Use **Download private owner link** to save access outside this browser. Keep the file private and open its URL to recover ownership. The database only stores token digests.
3. Invitations remain valid until revoked. Sessions expire after 24 hours. The server authorizes each poll and write. Revoke a link to end future access. This cannot erase previously downloaded content.
4. Keep the shared tab open until Synced appears. Edits retry after reconnection. A revision check and three-way merge combine separate changes. When edits collide, syncing pauses. Open **Share**, compare values, choose **Keep mine** or **Keep shared** for each field and select **Apply choices**. Concurrent route switches are resolved with visits and internal links as one change. Download either original from Share before closing or reloading this tab. Both files include private notes. Undo history resets when another user's edits are applied.

## Edit and present

- Start from the sample or choose **File → New presentation**. Add frames from the toolbar. Drag them on the canvas or enter positions and sizes in the inspector.
- Press **L** or select **File → Object layers**. Search for text or an object type, click a covered object to select it, or use **Up** and **Down** to change its stacking order. Choose **Rename** or press **F2** to rename it. Names stay in the editable project.
- Right-click, long-press and release, or press **Shift + F10** for actions at the selection. Drag with **Ctrl** or **Cmd** held to copy objects. Hold **Alt** to drag without snapping. **Esc** cancels a drag.
- Use the inspector to edit a frame’s title, subtitle, and color. The toolbar adds text, shapes, and images to the selected frame and switches to Select. Drag the new element to move it, or drag its corner handle to resize it. Double-click or double-tap text to edit it on the canvas.
- Use **Add stop** to visit a frame again, focus on one object, draw a canvas region, or return to the whole canvas. For a region, draw the rectangle or choose **Use view**, then choose **Save region**. Use **Change target** to retarget an existing stop.
- Drag stops in **Story path** or use **Move earlier** and **Move later** in the inspector. Create a **Section** from **Add stop**, select it to add stops inside it, or use the **Section** field to move existing stops and sections. Story order is independent of canvas stacking.
- Choose **Routes** above **Story path** to copy visits or start an empty route. Routes share artwork and keep separate order, jumps, notes, timing, poses and reveals. Delete a stop to remove just that visit. Deleting its frame affects every route. **Routes → Print / PDF** prints the active talk.
- Use the **Hand** tool to pan and the wheel or canvas controls to zoom. **Fit canvas** returns to the overview.
- Use **Path** to set playback order within a section. Tap frames or story stops and drag the diamond on an incoming line to bend the move. Adjust **Time (ms)** and choose **Preview move** in the inspector to watch it.
- Choose **Zoom-out step** to select several frames for one wide view. Tap at least two frames and choose **Save step**. Change the step's title, position, or included frames in the inspector.
- Use **Connect frames** to draw a relationship. Select the starting frame and then the destination. Select the line to label it or reverse its arrow. Use **Arrow** in the toolbar for an arrow shape inside a frame, with color, size, and direction in the inspector.
- Open **Animate** for a story stop, choose an object, and add an **Appear**, **Fade in**, or **Fade out** effect. Set starting visibility and reorder effects. Choose **Preview animations** to try them. Next and Previous step through groups of effects before moving the camera.
- Choose **Present**. Use the arrow keys to advance and the map button to jump to any frame from the overview. Press **Esc** to return to the editor. Orbit respects the browser’s reduced-motion preference.
- Press **G** or tap the counter to preview destinations by title, section or number. Jump to a specific reveal and choose **Return** during the talk to resume at the previous reveal. Type a number and press **Enter** to skip directly there.
- After leaving Present, choose **File → Resume** or press **Shift + P** to return to the last stop and reveal with audio paused. A local deck can remember each route’s position across reloads in the same tab. **Present** starts fresh.
- Under **Presenter**, set a time budget, pause or restart the timer and open **Timing by stop**. Review the previous run with the same stop list or export a local CSV. The projector stays on your current view while you browse.
- The map button shows all frames at any time. The path button shows or hides the dotted story path. Labeled frame connections are visible in the overview and in zoom-out steps that include both endpoints.
- Choose **Help** in the top bar for a plain-language guide to the editor, story, animations, presentation controls, and file handling.

## Deliver a presentation

Choose **Export → Video** to render an HD WebM in a browser with VP8 WebCodecs support. Camera moves and reveals use the deck’s timings. Choose how many seconds to hold each view. Audio and video objects are represented by their posters. A single optional soundtrack (up to 50 MB for a film up to ten minutes) runs from the beginning and is trimmed or padded to fit. This file is used only for the current export. For live clips and interactive navigation, use **Offline presentation**. Long video exports can use several GiB of memory. Select smaller ranges of stops on devices with limited memory. Compressed video and audio packets are capped at 512 MiB. Some Chromium players can report up to 7 ms of additional playback time for Opus soundtracks.

Write notes in the Stop tab. Open Present and select Presenter to see the timer, notes, next cue and separate audience window. Only share the audience window. Choose **Export** or **File → Export options** to preview a download. Select the route you want before exporting. Review wide views for artwork from other routes.

- Use **Offline presentation** for motion, interactive links and embedded media. The player follows the active route and includes the full canvas and original media, even outside crops and trims.
- Choose **Sanitized audience** for an offline handout of selected views and reveals rendered as pictures. Review each picture and opt in to individual trimmed clips as WAV audio or silent WebM video. This format omits camera travel, hyperlinks and selectable text.
- Choose **Reading view** for script-free HTML with an outline and native keyboard links. This handout uses visible chart cells and authored descriptions, with no embedded media. Add Alt text to images and labels to clips before export.
- Pick **PDF document** for fixed-layout pages with selectable text, reading order tags, bookmarks and links. Text inside pictures stays in the image. Pick **PowerPoint slides** for pictures of the finished views. Select **Editable PowerPoint** to keep supported text, pictures, shapes and contiguous groups editable. Complex artwork stays in a picture. Check fonts and wrapping in the destination app.
- In any of these static documents, save all stops, one stop or a list like `4, 1-3`. Turn on **Add a slide for each reveal** to include the starting view and each subsequent change.
- Use **PNG image** for a single moment in HD, Full HD or 4K. Use the preview arrows to choose a stop and the moment menu to capture a reveal.

Third-party export licenses are in assets/EXPORT-LICENSES.txt.

## Verify

With the server running, use the Chromium smoke suite. The suite requires Python Playwright and either system Chromium or Playwright’s Chromium build. Use Node.js for the JavaScript checks. The Orbit AI checks below simulate providers and require no account or model download.

```sh
node --test tests/ai_*.mjs
python3 tests/ai_cloud.py
for scenario in ai_editor ai_editor_cloud ai_providers ai_ask ai_rich ai_create ai_smart_draft ai_visual ai_animate ai_history ai_revise ai_revision_stress project_files
do
  python3 "tests/$scenario.py" http://localhost:3000/ || exit 1
done
python3 portable.py Orbit.html
python3 tests/ai_portable_smart.py Orbit.html
```

For a live local check, generate a sample, wait for the offline indicator, disconnect from the network and reload. Choose **Change provider → On this device** and try the seven local tasks, including Visual, animation planning and a revision on selected frames. The image test uses a simulated OpenRouter reply. Check prompt reuse and paused history. Verify approval, export, reopening and undo. To opt in to a single paid synthetic request, set `OPENROUTER_API_KEY_ORBITTESTING` in the environment and run `node tests/ai_cloud_smoke.mjs --live` with an authorized account.

**Optional paid OpenRouter test.** Build a fresh standalone editor with `python3 portable.py Orbit.html`. Set `OPENROUTER_API_KEY` to a restricted key in your environment and run `python3 tests/ai_studio_live.py Orbit.html --live`. The default run requests a flowchart, an animation plan and an image using a sample deck. Each request can cost credits, including a separate charge for the image. Add `--cases process` to request only the flowchart or `--cases illustrated` to test a three-slide draft and its cover picture in two requests.

The broader editor and sharing checks follow.

```sh
python3 tests/smoke.py http://localhost:3000/
python3 tests/editor_polish.py http://localhost:3000/
python3 tests/pencil.py http://localhost:3000/
python3 tests/playback_highlights.py http://localhost:3000/
python3 tests/presenter.py http://localhost:3000/
python3 tests/free_canvas.py http://localhost:3000/
python3 tests/studio.py http://localhost:3000/
python3 tests/movie.py http://localhost:3000/
python3 tests/video_show.py http://localhost:3000/
python3 tests/headings.py http://localhost:3000/
python3 tests/heading_roles.py http://localhost:3000/
node --test tests/heading_roles.mjs
python3 tests/photo.py http://localhost:3000/
python3 tests/storyboard.py http://localhost:3000/
python3 tests/chapters.py http://localhost:3000/
python3 tests/resume.py http://localhost:3000/
python3 tests/trails.py http://localhost:3000/
python3 tests/connections.py http://localhost:3000/
python3 tests/presenter_ink.py http://localhost:3000/
python3 tests/camera_flight.py http://localhost:3000/
python3 tests/media_trim.py http://localhost:3000/
python3 tests/backdrop.py http://localhost:3000/
python3 tests/background_exports.py http://localhost:3000/ --engine chromium --rounds 3
python3 tests/richtext.py http://localhost:3000/
python3 tests/charts.py http://localhost:3000/
python3 tests/explore.py http://localhost:3000/
python3 tests/rehearsal.py http://localhost:3000/
python3 tests/stylesets.py http://localhost:3000/
python3 tests/collection.py http://localhost:3000/
python3 tests/drawing.py http://localhost:3000/
python3 tests/media.py http://localhost:3000/
python3 tests/powerpoint.py http://localhost:3000/
python3 tests/library_e2e.py http://localhost:3000/
python3 tests/versions.py http://localhost:3000/
node tests/frame_selection.mjs
for scenario in bloom finder checks layers gestures navigator pace publish editable_slides first_flight frame_sets choreography presenter_tools stage_focus story_safety library_organize multiseries media_controls
do
  python3 "tests/$scenario.py" http://localhost:3000/ || exit 1
done
python3 -m unittest discover -s tests -v
# Run against a separate server with --db pointing to a test database
python3 tests/sharing_e2e.py http://localhost:3002/
python3 tests/reviewer.py http://localhost:3002/
node tests/collaboration.mjs
python3 tests/publication.py http://localhost:3002/
```

Read [the product research brief](RESEARCH.md) for the Prezi workflows and open-source projects that informed Orbit’s design. See [LICENSE](LICENSE) for reuse terms.

The editor polish, Pencil and highlight checks also accept a standalone file URL and `--engine webkit` or `--engine firefox`. Run `python3 tests/editor_accessibility.py http://localhost:3000/ /path/to/axe.min.js` with a local copy of axe-core 4.10.3 for optional desktop and mobile accessibility scans. Check stylus behavior on physical hardware and test assistive technologies separately.

### Extended export checks

Run `python3 tests/routes.py http://localhost:3000/` with PyMuPDF and Playwright for route isolation and public exports. Run `python3 tests/sanitized.py http://localhost:3000/` with Pillow and Playwright to inspect the images and clips in an audience handout.

With PyMuPDF and Playwright installed, run `python3 tests/reading.py http://localhost:3000/ --axe /path/to/axe.min.js`. This checks keyboard navigation, the browser accessibility tree, text selection and PDF structure with PyMuPDF and PDF.js. Repeat using `--engine firefox` and `--engine webkit`.

Also verify with a screen reader and a PDF reader that supports tags. Open the exported HTML, use the headings list to choose a stop, follow the return link, and navigate a chart by row and column. Compare spoken headers and values with the source. In the PDF, follow bookmarks and internal links, listen through a page with several objects and an image, then copy multilingual text into a plain text editor. Review overlapping or rotated labels and check the pasted text against the original. Automated tests cannot verify speech or clipboard behavior in other applications.

With Playwright installed, run `python3 tests/publish.py file:///absolute/path/to/Orbit.html firefox`. Change the last argument to `chromium` or `webkit` to test another engine. Run `python3 tests/editable_slides.py` for OOXML and reimport checks. If LibreOffice is on your path, `python3 tests/office_compare.py Orbit.html --rounds 4` renders the exported slides and compares them with the picture-based PDF. That optional test also uses PyMuPDF, NumPy and Pillow. Use `python3 tests/endurance.py Orbit.html --seconds 3600 --interval 32` to check repeated local saves, undo, reopening and note-free audience exports with an isolated, disconnected Chromium profile.

Run `python3 tests/path_workflow.py Orbit.html --engine webkit --rounds 7` for randomized checks of custom motion paths. The test edits the points, duplicates a visit, undoes and redoes it, reopens the editor, exports both formats and verifies each point in the HTML player. Firefox and Chromium are also supported. Use `python3 tests/continuous_show.py file:///absolute/path/to/Orbit.html --interval 10 --loops 2 --ink` for a timed two-window rehearsal with presenter ink.

For a normal-speed rehearsal, export **Bloom** to an offline presentation and run `python3 tests/bloom_rehearsal.py Bloom.html --engine firefox --loops 4`. This exercises the moving illustration, interrupted cues, resize handling, zoom-out and replay links at four screen sizes.
