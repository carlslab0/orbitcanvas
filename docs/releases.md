# Orbit 0.41.0-alpha.3 · Visual storytelling and camera review

- Try [the water cycle](ai.md#create-slides) as an editable nine-stop template, or pick one of three bilingual offline outlines. Read examples alongside your own writing.
- Compare three angles for each of six story approaches. Inspect the visual suggestion, compare palettes and preview a native illustration on your slide.
- Review actual close-up framing, jump to a detail and read the total travel time for optional stops. Automatic suggestions now span longer stories.
- Chapter labels and centered captions use measured widths. Paired comparisons use a common type size. Draft check flags generic openings and endings with supporting copy.
- Artwork suggestions use the final layout. A repeated fallback subject counts once, even when the framing instructions differ.

Project format 8 is unchanged. The cache uses `0.41.0-alpha.3`. Reopen the editor after closing older tabs. Tests cover local drafts and simulated providers. Live generation quality and billing have not been verified.

# Orbit 0.41.0-alpha.2 · Review and rehearse a draft

- Start from **Design offline** on the welcome bar or in **File**. Expand **Text model** in Orbit AI for OpenRouter model selection.
- Reorder slides in a chapter with their photos and notes. Identical titles across different chapters now use the chapter name during matching.
- [Check the draft](ai.md#check-and-edit-a-draft), jump to text suggestions, compare estimated speaking time with your budget and download the current outline as UTF-8 text.

Project format 8 is unchanged. The cache uses `0.41.0-alpha.2`. Close all Orbit tabs and reopen after an update.

# Orbit 0.41.0-alpha.1 · Experimental slide design

[Orbit AI guide](ai.md) · [Try the sample without credits](ai.md#create-slides)

- In **AI → Create slides**, choose from six story approaches with three angles each. Preview the sequence before generating. Live generation remains unverified in this alpha.
- Choose **Paste outline · Offline → Load sample → Preview offline** to try a five-slide story without signing in or sending a prompt.
- Open **Compare looks** to see one slide in four visual styles or eight color themes. Choose an arrangement for one slide or remix the whole draft locally, then use **Undo look** to step back. **Save look** keeps design settings in this browser.
- Add your own pictures and choose an editable crop in draft review. Local imports skip image generation and AI requests. Returning to an offline outline keeps photos and notes on matching slides.
- Ask for a recurring illustration, text-only pages or a specific entrance across the deck. Orbit adapts repeated layout suggestions and keeps these choices editable.
- In **Zoom map**, try a radial layout with chapter pullbacks and close-ups. The camera follows chapter changes while keeping hand-picked moves in place.
- In **AI → Animate**, try Guided tour, Step by step or Kinetic offline. Start with **Camera only** to keep existing object animations.
- Find Storyboard beside Map, Templates in the header and Text on the toolbar. Duplicate commands have been removed. The standalone editor reuses the main stylesheet and translations when opening Help.

The `.orbit` presentation format remains at version 8. The service worker cache uses `0.41.0-alpha.1`. When switching builds on the same site, close all Orbit tabs and reopen the editor so the new cache can take effect.

# Orbit 0.40.0 · English and German

[Quick start](start.md) · [Add a language](development.md#add-a-language) · [All guides](README.md)

- Orbit follows the browser’s preferred languages on first use. German regional variants such as `de-AT` and `de-CH` use German. English is the fallback.
- **File → Language** or **Datei → Sprache** switches the editor in place. The preference is local to this browser. Choose **System** to follow the browser again.
- Search for tools in either language in the German interface. New AI drafts start with the interface language when supported. Choose a different output language in Orbit AI.
- The standalone editor includes both languages, German quick help and the full English reference. The offline HTML presentation carries its playback labels with it. Existing slide text, speaker notes and titles keep their original wording.

Project format 8 is unchanged. For an offline upgrade, save a `.orbit` copy in the previous editor, then import it in the new file. When updating a hosted copy, close all open Orbit tabs before reopening.

# Orbit 0.39.0 · Repository refresh

[Quick start](start.md) · [All guides](README.md) · [Development](development.md)

- The GitHub overview now shows the Bloom project and links directly to the guides for editing, presenting, AI and export.
- Browser code lives in `web/`, grouped by feature. Run `python3 serve.py` from the checkout as before. If you previously served the checkout as a static folder, point the server at `web/` or use the [static site archive](development.md#build-and-check-a-release).
- Build a single file with `python3 tools/portable.py Orbit.html`. The [testing guide](testing.md) covers the new test locations.

**Upgrading from 0.38** · The project format is still version 8. Keep the same site origin and path for local browser storage. Close all Orbit tabs and reopen after the update. For standalone files, save a `.orbit` copy in the old editor and import it into the new one.

# Orbit 0.38.0 · Motion and illustrations in Create slides

- **One brief for the whole draft.** Create slides plans camera moves, object entrances and scene ideas alongside the slide outline. Orbit uses the layout to fill in missing motion settings. Charts and process diagrams reveal related labels, marks and connectors together. Classic slides default to cuts. **Motion → None** turns off movement.
- **Choose how to handle pictures.** OpenRouter starts with **Review suggestions**. Edit prompts and approve selected images together, or skip them. **Generate automatically** authorizes up to 1, 2 or 3 paid image requests for a 3-, 5- or 8-slide draft. This choice resets after one draft and is unavailable with pasted chart data. **Built-in artwork only** skips image generation.
- **Review before applying.** Use **Play draft** to see the story path, or **Preview animation** to step through a slide. Adjust timing, camera travel and bend. Completed images stay available if another request fails or you stop the batch. Retrying the remaining selections skips completed images.

The editor and offline cache use version 0.38.0. Project format 8 is unchanged. For standalone upgrades, save your deck as `.orbit`, open the new HTML file and import the saved project. See the [Create slides guide](ai.md#create-slides).

# Orbit 0.37.0 · Editable visuals, image models and story animation

- **Choose a provider.** A fresh page starts with **OpenRouter**. Open **Change provider** for **On this device** or **Custom provider**. With OpenRouter selected, check **Use ChatGPT by copy and paste instead** for a manual exchange. Orbit remembers your provider until reload. Switching sends no prompt.
- **Create editable visuals.** Open **AI → Visual** for a flowchart, concept map, bar chart, line chart or table. The model receives the brief, visual type and language. Orbit uses your chart cells locally. Edit the layout, color, title and content. Orbit inserts a new frame by default. You can also use the current frame or canvas. [Try the walkthrough](walkthrough.md#create-an-editable-visual).
- **Choose an image model.** **AI → Image** and supported slide drafts offer **MAI Image 2.7 Flash** and **Gemini 3.1 Flash Lite Image**. Each **Generate image** action requests one square picture through OpenRouter and can cost credits. Slide drafting and model selection never trigger an image request. See [image settings](ai.md#image).
- **Animate the story path.** Preview the incoming camera move and entrances for 1–12 stops, including close-ups, regions, wide shots and canvas views. Adjust travel, bend, zoom, timing and object paths. Use **Keep** for either camera or entrance, exclude individual groups or uncheck stops. **Apply animation** saves native effects and camera moves in one undo step. [Review the controls](ai.md#animate).

The editor and offline cache use version 0.37.0. The editable project format remains version 8. Close all Orbit tabs and reopen the editor to finish an offline update. For a standalone update, save a copy as `.orbit`, open the new HTML file and import the saved deck.

# Orbit 0.36.2 · Switch OpenRouter accounts

The editor and offline cache use version 0.36.2. **Switch account** and **Disconnect** stay within reach at the bottom of Orbit AI, including after a credit error. Switch accounts on the OpenRouter website, return to Orbit and choose **Reconnect OpenRouter**. This preserves the current task, model and prompt. You choose when to resume generation. See [OpenRouter sign-in](ai.md#openrouter-sign-in).

# Orbit 0.36.1 · OpenRouter sign-in

- **Connect from the standalone editor.** The editor works offline, but OpenRouter needs internet access. Orbit now reports code exchange and key verification separately. A failed sign-in sends no prompt. Each network step times out after 15 seconds.
- **See which limit applies.** Orbit shows the temporary key’s allowance at the last check and when it expires. When OpenRouter identifies the reason for a spending restriction, Orbit explains it without showing private provider responses.
- **Bring a restricted key.** Choose **AI → OpenRouter → Use existing API key** to keep your selected model and skip the authorization code. This uses the key’s own spending limits. [Review the setup](ai.md#openrouter-sign-in) before generating.

The editor and offline cache use version 0.36.1. For a standalone update, save a copy of the current deck as `.orbit`, open the new HTML file and import the saved deck.

# Orbit 0.36.0 · AI revisions, images and animation

The editor and offline cache use version 0.36.0. Close all Orbit tabs and reopen the editor to finish an offline update.

Orbit no longer includes the local folder integration. Open existing projects with **File → Import .orbit**. No file conversion is needed. When updating a self-hosted installation, replace the previous static files to remove obsolete downloads.

- **Choose a presentation style.** In **AI → Create slides**, choose **Zoom map** for linked topics, **Classic slides** for a full-screen sequence with cuts or **Auto** for a suggested layout. Edit the outline, switch styles or preview entrances during review without another request.
- **Generate one picture at a time.** Open **AI → Image** or expand **Generate image** on a supported draft slide. Each request uses Gemini 2.5 Flash Image through OpenRouter and can cost extra. Review and describe the picture before inserting it. See [image setup and costs](ai.md#image).
- **Animate an existing story.** Choose **AI → Animate**, check up to 12 full-frame stops and describe the movement. Preview entrances and adjust camera moves. Applying replaces effects, starting visibility and camera moves on checked stops. Edit the effects in the Inspector or use Undo once to restore the previous settings.
- **Revise a presentation.** Open **AI → Revise deck** to improve wording, shorten text, translate it or give your own instructions. Work on the whole deck or choose frames. Locked objects and charts stay unchanged. A change to a shared frame appears on every route that uses it.
- **Check what goes to the model.** Choose **Review included text** to inspect the destination, request count and individual fields. Deselect anything you want to keep private. Speaker notes from the active story are off by default. Large revisions can use several requests, each of which may incur charges with a remote provider.
- **Compare drafts.** Choose **Try another model** to get a second opinion. **Compare drafts** lets you switch between the last four results while the dialog is open. Open **Preview frames** to compare eligible frames before and after the checked edits. Filter the suggestions, compare each replacement with the original and check flagged numbers or longer lines.
- **Keep the edits you want.** Edit replacements and select which changes to apply. With a local deck library, the default is **New copy**. Applying to **Current deck** creates one undoable edit. On a shared working deck, that edit syncs to collaborators.
- **Reuse instructions.** Open **AI → History** to search up to 40 recent prompts and pin up to 10. Reuse opens a prompt for editing without sending it. The browser saves eligible prompts and settings across decks by default. Anyone using the same browser profile can see them. Pause saving, delete individual prompts or clear the history there.
- **Save editable files as `.orbit`.** Choose **File → Save a copy (.orbit)**. The file still contains version 8 JSON, including private notes. **File → Import .orbit** also accepts older `.orbit.json` and `.json` projects without renaming them. Prompt history stays in the browser.

# Orbit 0.35.0 · Browser Studio and Orbit AI

- **Create a presentation with AI.** Open **AI** or **File → Orbit AI**. Generate on your device, select a text model with OpenRouter, or connect a compatible Chat Completions server. You can also copy a prompt into ChatGPT and paste the response back. [Orbit AI setup](ai.md#orbit-ai) explains downloads, credentials, costs and browser requirements.
- **Review every slide.** Choose from four themes and 13 slide layouts. Edit illustrations, notes and camera moves before approving the chapter layout. Supply your own values for charts. Rewrite selected text, make a shorter route or use **Ask Orbit** to find a tool. Help suggestions work offline.
- **Build and rehearse a story.** Paste an outline or bring in PowerPoint slides, create linked chapter overviews and switch between Map, Slides and Storyboard. Link a chart to a table, move artwork for one visit and reuse frames across named routes. Resume a rehearsal after an interruption.
- **Prepare an audience copy.** Preview framing and reveals, check the PowerPoint conversion report, export a reading view or tagged PDF, or render selected views for a sanitized audience file. Review retained media and off-route content before sharing.
- **Present and collaborate.** On a compatible Orbit server, create a fixed publication or a working deck. Invite reviewers to comment, compare conflicting edits and let an audience vote on the next stop. The presenter confirms each jump.

The editable project format remains **version 8**. Older editors can discard newer optional fields when saving. Keep a backup, use the same release across collaborators and close existing editor tabs to let an offline update activate. The editor and offline cache use version 0.35.0. See the [Browser Studio guide](walkthrough.md) for what each export contains and how to verify the packages.

# Orbit 0.32.0 · Editing and playback polish

- Choose **File → Save a copy** or press **Ctrl/⌘ + S** to download an editable backup, including notes. On narrow screens the arrow beside the deck name opens the same menu. Use the arrow keys to move between commands and Escape to close the menu.
- Local editing now shows **Editing…** while a text field holds a draft. Orbit finishes the active text edit when the page goes into the background or reloads, before recording pending library saves. Browser storage limits and abrupt crashes can still interrupt a save.
- Type a title, subtitle or text label to see line breaks on the canvas. When a label is clipped, choose **Fit text** to reduce its font size without moving its box. One Undo restores the previous size.
- On phones, **Story** and **Edit** switch between full-width panels. Short landscape windows use a side panel. The canvas keeps its center when a zoomed view changes size. The text field opens above Arrange.
- In Draw, hold Space and drag to pan. Pen input takes priority over overlapping touch contacts. Tapered lines follow quick curves and the eraser follows the visible ink more closely. Hover a compatible pen or mouse to preview the eraser size.
- During presentations, long marks keep their overall shape. The live ink controls fit smaller screens and handle keyboard navigation. Stray touches during a stroke no longer advance the show. Standalone HTML players include these fixes.

The editable file format remains version 8. The offline assets use the same release number as the editor.

# Orbit 0.31.0 · Pencil and ink

Draw with a stylus, finger or mouse. On iPad, open the editor in Safari and tap Draw with Apple Pencil. The drawing view also opens directly at `?tool=draw`. Tablet side panels make room for a collapsible palette. A pen takes priority over an unfinished touch mark. Pencil only ignores single touches and keeps two-finger pan and zoom available between strokes.

Choose Templates → Coastlines → Use to open a practice sheet with an editable drawing and space for your own strokes. A link ending in `?template=coastlines` opens its preview.

Pressure-sensitive pen strokes are editable vectors. A two-digit hex value per point travels with the original centerline in the optional `pressure` field. Older editors can display the line at a uniform width and can discard pressure when saving. Highlighters and live presenter ink deliberately use a fixed width. The presenter pen has its own Pencil only toggle for local and exported presentations.

Draw inside a frame to keep the stroke with that frame. Use Lasso within a single layer. The eraser removes entire unlocked strokes in one undoable gesture. A stop focused on erased ink falls back to its frame or the whole canvas, retaining its notes and timing.

Test input with `python3 tests/browser/pencil.py http://127.0.0.1:3000/`. Repeat with the standalone file URL and `--engine webkit` or `--engine firefox`. Chromium injects pen and multi-touch events through the browser. The other engines simulate pen events in the DOM. Check actual stylus pressure, palm contact and scrolling on physical iPad hardware before relying on a particular model.

# Orbit 0.30.1 · Readable playback timing

The interval control keeps a dark background and a visible chevron in mobile WebKit. The same appearance travels with the HTML player. The native menu remains available for touch, keyboard and forced colors.

# Orbit 0.30.0 · Bloom

This release brings the offline editor, presenter and export tools together on the main branch. Orbit is free software under the MIT license.

## Try it in three minutes

1. Open a presentation. Try **Templates → First flight** for an illustrated example with two timed reveals and a comparison chart. Select a frame background, then Shift-click another. On a phone choose **Multi** and tap the other frame. Move them together and choose **Add zoom-out stop** in the Inspector.
2. Select two objects in one frame and choose **Animate**. Add them together. Open **Timing** for the second effect, choose **After previous**, and set a short delay. Preview the sequence, then press Left to rewind.
3. Choose **Present**. Press **L** to point or **S** to spotlight. Press **Esc** to clear the tool. Press **B** twice to blank and restore the screen. Try the same shortcuts in an exported HTML presentation.
4. Insert a bar or line chart. Paste a table with a header and two or three columns of values. Change the data after placing it. You can also use CSV and TSV files.
5. In **Deck library**, star your deck, put it in a folder and find it by title. Export an editable JSON backup before moving between browsers.

## New in 0.30

Choose **Templates → Bloom → Use**. Press Present to follow a bee, zoom into the surface of a strawberry and pull back to four connected frames. Every illustration is made of editable Orbit objects. The gallery previews the same camera curves and connecting arrows as the editor. Connector text gets a contrasting outline even when you change its color.

The standalone player opens at `?demo=bloom` on a hosted or portable editor. It leaves local projects alone. For an editable file, open the Bloom template and choose **File → Save a copy**.

## New in 0.29

Press **/** in the editor or tap the magnifier next to the zoom controls. Search for actions, named layers, titles, canvas text and stops. Use **This deck** to hide tool results. The list skips speaker notes and private file contents. Choosing a tool performs its existing action. Opening an object selects it for editing.

## New in 0.28

**Edit points** lets you drag, insert or remove individual points on a motion path. Select the path and use Page Up or Page Down to cycle through points. Shift plus an arrow moves farther. The storyboard follows the nearest stop above or below even across section breaks. In Layers, use Enter to select a focused row before Delete. Browsing with the arrow keys keeps the previous selection safe.

## New in 0.27

**Project menu → Check presentation** inspects the open deck locally. Use Fix for skipped stops and broken click actions, Review for unused effects and possible clipping, and Tips for image descriptions or website links. Open a finding to edit it. These checks are suggestions based on the current browser and screen fonts. They cannot verify that a clip will decode or that a website is reachable.

## New in 0.26

Draw an entrance or exit path for an object. Choose **Animate → Fade in** or **Fade out**, add the effect and pick **Draw path**. Drag, tap for a straight line or choose a preset. Use Preview and adjust the timing. The projector, HTML player and video follow the same route. Reduced-motion mode skips the live movement.

## New in 0.24

Press **B** in the editor or choose **Storyboard** in the project menu. See every stop on arrival or after its reveals. Drag stops across sections, repeat a visit, then apply the changes in one undo step. Only the visible previews and their neighbors are rendered. Use the arrow keys to select and Alt + Left or Right to rearrange.

## New in 0.23

Choose **Highlights → Pen** or press **P** while presenting. Draw on the slide with a mouse, stylus or finger. The second display follows your marks. Undo the last stroke or clear all. Each stop can hold up to 24 marks of 128 points each. Changing stops or leaving Pen clears them. Ink stays out of project files and saved shows.

## New in 0.22

Drag a line between frames into a curve. Use a two-way arrow to show an exchange, dotted lines for possible routes and color to highlight a relationship. A zoom-out step fits the curve and its label. Presentation mode hides a line when one of the frames is outside the step.

## New in 0.21

Double-click or double-tap a photo to position it by dragging, mask it with one of five shapes, change its colors or replace it without breaking the story. Mirroring keeps the same crop in view. Photos in editable projects and HTML presentations still include the pixels you cropped out.

## New in 0.20

Double-tap the words in a frame title, subtitle or small heading to change the text or its layout. Each has independent position, typography, color and alignment. The Frame tab puts text and appearance first. Existing decks keep their original layout by default.

## New in 0.19

Choose **Export → Video** to make a WebM with camera motion and timed reveals. Set reading time per view, select stops and optionally add one audio track from this device. Orbit renders locally without screen recording. Videos show clip posters. Use HTML to retain interactive media.

## New in 0.18

Use **Project menu → Version history** on a local deck to save a named version. Open an earlier version as a separate project, or download its editable file. Automatic versions preserve the state before an edit up to once every five minutes while storage allows. Local versions stay on this device.

## New in 0.17

Choose direct travel, a zoom out that shows both stops, a custom zoom amount or an instant cut. Speed curves, bend and time work in the editor, projector and HTML player. Trim audio or video playback by seconds. Editable decks and exported HTML still contain the entire media file.

## New in 0.16

Choose a canvas background or give several frames their own look together. Solid colors, two-color gradients and embedded photos work offline. Adjust the visible area and shading on a photo. Setting a custom fill hides the built-in illustration until you reset the background. Image export now uses the same layout at HD, Full HD and 4K, including on WebKit.

## New in 0.15

Press **G** during a talk to search by section, name or number, preview a reveal and jump there. Use the same finder to get back to your earlier position. Presenter view now tracks elapsed and remaining time, records time per stop and exports a spreadsheet report. Only the presenter sees rehearsal details. The stop finder works in the offline HTML player.

## New in 0.14

Find objects with **L**, even when other artwork covers them. Rename, move or lock groups from Layers. Right-click or long-press for quick actions and drag a copy with Ctrl or Cmd.

## New in 0.13

Preview a stop, pick a sequence such as `3, 5-7, 1` and download the result. For PDF and PowerPoint, choose to add a separate page for each reveal. Save one stop as a PNG in HD, Full HD or 4K. The editable PowerPoint option keeps supported text, shapes, images and groups editable over a picture of the remaining artwork. Font metrics and wrapping vary between apps.

## New in 0.12

- Groups of frames can be aligned, distributed and duplicated. Copies include the relevant story sections, internal links, connections, effects and notes. Links to unselected stops are omitted.
- One click can trigger several reveals, with independent motion, delay and duration. Playback respects reduced motion and sends cues to the audience window.
- Local sound and video can loop, start muted or start on entry and after a reveal. Browsers can require a manual Play gesture. Overview, zoom-out and region views leave playback manual.
- Deleting a focused story row preserves its frame. Keyboard nudges can carry objects out to the free canvas without breaking their close-ups. Undo cancels a stale region draft. Offscreen links and media no longer pull the camera out of position when tabbing.
- During offline playback, a frame outside the route opens as a temporary detail. Previous or Next returns to the same reveal.
- No model or account is required to edit in the browser.

## Upgrading

Save an editable copy of each project first. A local project belongs to the browser and site where it was created. Service workers update the cached editor when you next connect. If you use a standalone HTML file, keep a backup before changing its location. For self-hosting, update all application files together.

Editable decks stay at version 8. All new fields are optional. Older editors can drop custom motion paths, photo settings, heading styles, connector styles and backgrounds on save. Keep a backup before editing with a different version. Folder and favorite choices live only in the local library. Speaker notes remain in the editable file. Share a player or static export when notes are private.

## Scope

HTML keeps camera moves and interactions. PDF and the original PowerPoint option use a picture for each chosen view. Editable PowerPoint files preserve supported objects without animation. Importing complex slide masters, embedded charts or PowerPoint animations can lose detail. Mobile testing uses simulated touch. The export panel was also exercised in Firefox and WebKit. Real devices, Safari and every assistive technology combination have not been verified. Shared editing requires the optional server. Orbit does not provide hosted audience polling, viewer analytics or live webcam production.

See [Development](development.md) for setup and [Testing](testing.md) for verification.
