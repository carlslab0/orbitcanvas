[Orbit](../README.md) / [Guides](README.md)

# Editing the canvas

## Frames and objects

- Start from the sample or choose **File → New presentation**. Add frames from the toolbar. Drag them on the canvas or enter positions and sizes in the inspector.
- Press **L** or select **File → Object layers**. Search for text or an object type, click a covered object to select it, or use **Up** and **Down** to change its stacking order. Choose **Rename** or press **F2** to rename it. Names stay in the editable project.
- Right-click, long-press and release, or press **Shift + F10** for actions at the selection. Drag with **Ctrl** or **Cmd** held to copy objects. Hold **Alt** to drag without snapping. **Esc** cancels a drag.
- Use the inspector to edit a frame’s title, subtitle, and color. The toolbar adds text, shapes, and images to the selected frame and switches to Select. Drag the new element to move it, or drag its corner handle to resize it. Double-click or double-tap text to edit it on the canvas.
- Use the **Hand** tool to pan and the wheel or canvas controls to zoom. **Fit canvas** returns to the overview.
- The **Story** and **Edit** buttons on a phone switch between the path and the Inspector. Tap the same button again to hide the panel. Hold Space and drag to pan, including while drawing.
- Preview a title, subtitle or selected text on the canvas as you type. Choose **Fit text** for a clipped label to try a smaller font size inside the same box. Undo restores the original size.
- Press **/** or **Ctrl/Cmd + K** outside a text field. Type a tool like “arrow” or “zoom out”, or find a word anywhere on your canvas. On touchscreens tap the magnifier by the zoom controls.
- Shift-click frame backgrounds or use **Multi**. Drag, align, distribute and duplicate several frames with their internal story and notes. Use **Add zoom-out stop** to visit the whole selection in one step.
- Preview nine editable templates, sketch directly on the canvas or create a branching **Topic** map. Each topic includes a map stop, cards with links and a return path.
- Group, rotate, resize, snap, nudge and align objects within a layer. Alt-click selects a single group member. Change typography, opacity and image orientation. Link objects to a stop or a web page.

## Correct a value throughout the project

Open **File → Find and replace** or press **Ctrl/Cmd + K**, enter a phrase and choose **Replace**. Search for `12 000` to match both `12000` and spaced thousands. The match has to fit in one field. Station numbers in the interface are separate from project text.

1. Choose **Title**, **Text**, **Note** or **Chart cell** to narrow the results. Private notes appear here, including notes on other routes. Use the ordinary finder if you are sharing your screen.
2. Enter the new value and check the preview. Select individual matches or **Select all** in the current filter. Changing the query or filter clears the selection.
3. Choose **Replace selected**. One **Undo** restores the whole change. A shared chart cell updates its linked views together. Check calculations, alternative text and line breaks separately.

## Number slides by chapter

When pasting an outline, preview the chapters. Choose **Small heading** for each chapter. Use an English or German label, hide the line, or set a template such as `{chapter} / {n}`. Numbering can continue across chapters and appended outlines or start again at 01. The position includes overview stops. Content numbers count each slide once.

Select the section in the story path to change its rule. Check the number of automatic headings and choose **Apply to chapter**. Editing a heading yourself makes it an exception. Imported headings and existing headings without an automatic rule keep their wording. One **Undo** restores the previous rule and its headings.

## Layout and typography

- Double-click or double-tap a built-in title, subtitle or small heading to edit on the canvas. Select once to change its font, size, weight, color or alignment, or choose Animate to reveal it on this visit. Choose Move and style headings in the Inspector to drag words in the preview or enter percentages.
- Use **File → Object layers** to name, arrange and lock objects. Ctrl-drag or Cmd-drag to make a copy. During a talk, press **G** to find any stop, including a particular reveal. The private presenter can also time each stop.
- Choose **File → Deck styles** to preview five combinations of frame colors and type. Include free text to try a different font on gallery templates. The choice is optional and the edit is undoable.
- Highlight a phrase in the Inspector or inline text editor and apply bold, italic, underline or a distinct color.
- Select a frame or objects and choose **Save to collection**. In another local project, open **File → My collection** to place a fresh, editable copy. Collections live in this browser. Move projects between devices with an editable `.orbit` file.
- Select **Connect frames**, then pick two frames. Drag the middle of the selected line to bend it. Choose one arrow, two or none, and set a color, thickness or dash pattern. Add a **Zoom-out step** to show both frames, the curve and its label together.
- Choose **File → Canvas background** or select frames and choose **Background**. Start with a solid color or two-color gradient. Add an embedded photo, adjust its focal point and darken it for contrast.

## Images, charts and media

- Double-tap an image to drag its crop, mirror it, add a mask, adjust color or replace it in place. The original embedded photo stays in the editable project and standard offline presentation. Use pre-redacted photos for sensitive material.
- Compare up to three bar or line series. Paste a table with a header row or edit the data directly. Play a local audio or video clip on entry, loop it, or start muted.
- Use the **Chart** tool to insert editable bar, line and donut charts from spreadsheet data. Select the group to edit its data and design.
- Use **Media** for browser-playable video or audio up to 10 MB per clip and PDFs up to 25 MB. Up to 24 PDF pages become images per import. PDF.js and its worker are bundled under the Apache 2.0 license in assets/media-LICENSE.txt.
- Use **File → Insert PowerPoint slides** for up to 24 slides at a time from a .pptx file up to 25 MB. Editable text, solid shapes, grouped artwork and embedded pictures are supported. Nested groups are flattened. Charts, gradients, animations, font metrics and complex master layouts may differ or be missing. For visual fidelity, use a PDF.
- PowerPoint import handles grouped objects, simple master and layout content, theme colors and mixed text styles.

## Linked pictures

A deck can refer to pictures on other websites. Orbit blocks them by default during import, preview, presentation and export. You can keep working with placeholders.

Choose **File → Load linked pictures…** and review the sites before you confirm. Each site can see the requested picture URLs and your IP address. Orbit sends no cookies or referrer and follows no redirects. Approval covers only the current picture URLs in this project.

The site must allow the browser to read the image directly through cross-origin resource sharing (CORS). Orbit accepts PNG, JPEG, GIF and WebP files up to 2 MiB each and 25 MiB in total. Pictures that fail to load stay as placeholders. Orbit asks before including placeholders in a standard HTML, PDF, PowerPoint, video or image export. Cancel to replace the pictures first.

- Orbit keeps the loaded images in memory. Presentation mode and the [offline HTML export](export.md) use those copies without contacting the sites again. An editable `.orbit` file keeps the original URLs, which can include private details.
- Choose **File → Block linked pictures** to clear the loaded images. Switching projects or reloading also clears them. Previously exported copies remain unchanged.
- To keep a picture available offline, double-click or double-tap it, choose **Replace image**, select a local file and choose **Apply**. This also works for a blocked picture, without contacting its site. Check the crop and alt text.

## Draw on iPad

Open Orbit in Safari and tap **Draw** with Apple Pencil, or bookmark [the drawing view](http://127.0.0.1:3000/?tool=draw) on your own host. It opens the current local project. For a blank page, use **New presentation** first. Try [Coastlines](http://127.0.0.1:3000/?template=coastlines) or **Templates → Coastlines → Use** to open a practice sheet with editable pressure strokes.

- **Pencil only** turns on when the browser identifies a pen. Turn it off to allow finger drawing. Between strokes, use two fingers to pan and pinch. Pressure changes width only on supported pens. A mouse, the highlighter and pens without pressure use a fixed width.
- Choose **Line** for straight ink, **Eraser** to remove entire strokes, or **Lasso** to select multiple strokes in one frame or on the canvas. Drag the selection to move it. **Group** keeps it together.
- Strokes fully inside a frame belong to it. Cross its edge to draw on the free canvas. Draw during a talk with **Highlights → Pen** for temporary marks instead.
- Wait for **Ready offline** on the hosted page before going offline. Save an editable `.orbit` backup, especially before changing devices or clearing Safari website data.

See [Story paths and presenting](presenting.md) for camera moves and reveals.
