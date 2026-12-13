# Orbit

Orbit is an MIT-licensed web editor for zooming presentations. Arrange frames on a shared canvas, put them in story order, and present by moving the camera from frame to frame. The included **Beyond the Horizon** deck demonstrates the workflow.

## Run locally

Run the development server from this directory. It requires Python 3 and uses only the standard library.

```sh
python3 serve.py
```

Open [localhost:3000](http://localhost:3000/). To self-host on an existing static server, publish `index.html`, `help.html`, `styles.css`, `app.js`, `model.js`, `story.js`, `animation.js`, `audience.html`, `playback.js`, `exports.js` and the `assets` directory together. There is no build step, database, or runtime dependency.

## Edit and present

- Start from the sample or choose **New presentation** from the project menu. Add frames from the toolbar. Drag them on the canvas or enter positions and sizes in the inspector.
- Use the inspector to edit a frame’s title, subtitle, and color. The toolbar adds text, shapes, and images to the selected frame and switches to Select. Drag the new element to move it, or drag its corner handle to resize it. Double-click or double-tap text to edit it in the inspector.
- Use **Add stop** to visit a frame again, focus on one object, draw a canvas region, or return to the whole canvas. For a region, draw the rectangle or choose **Use view**, then choose **Save region**. Use **Change target** to retarget an existing stop.
- Drag stops in **Story path** or use **Move earlier** and **Move later** in the inspector. Create a **Section** from **Add stop**, select it to add stops inside it, or use the **Section** field to move existing stops and sections. Story order is independent of canvas stacking.
- Use the **Hand** tool to pan and the wheel or canvas controls to zoom. **Fit canvas** returns to the overview.
- Use **Path** to set playback order within a section. Tap frames or story stops and drag the diamond on an incoming line to bend the move. Adjust **Time (ms)** and choose **Preview move** in the inspector to watch it.
- Choose **Zoom-out step** to select several frames for one wide view. Tap at least two frames and choose **Save step**. Change the step's title, position, or included frames in the inspector.
- Use **Connect frames** to draw a relationship. Select the starting frame and then the destination. Select the line to label it or reverse its arrow. Use **Arrow** in the toolbar for an arrow shape inside a frame, with color, size, and direction in the inspector.
- Open **Animate** for a story stop, choose an object, and add an **Appear**, **Fade in**, or **Fade out** effect. Set starting visibility and reorder effects. Choose **Preview animations** to try them. During playback, each Next press runs one effect before the camera advances, and Previous reverses one effect.
- Choose **Present**. Use the arrow keys to advance and the map button to jump to any frame from the overview. Press **Esc** to return to the editor. Orbit respects the browser’s reduced-motion preference.
- The map button shows all frames at any time. The path button shows or hides the dotted story path. Labeled frame connections are visible in the overview and in zoom-out steps that include both endpoints.
- Choose **Help** in the top bar for a plain-language guide to the editor, story, animations, presentation controls, and file handling.

Orbit autosaves one active deck in the browser. The project menu exports an `.orbit.json` file with the frame layout, story structure, animations, connections, and content. Orbit opens versions 1 through 4 and saves an upgraded copy under orbit.deck.v5. If a saved deck requires recovery, the project menu can download its raw data. When autosave pauses or browser storage fills, the current deck remains exportable.

## Deliver a presentation

Write notes in the Stop tab. Open Present and select Presenter to see the timer, notes, next cue and separate audience window. Only share the audience window. Use the project menu for offline HTML playback, PDF or PowerPoint. PDF and PPTX contain one image per playable stop showing all objects. Text in these two exports is static. Notes stay in the editable JSON. Third-party export licenses are in assets/EXPORT-LICENSES.txt.

## Verify

With the server running, use the Chromium smoke suite. The suite requires Python Playwright and either system Chromium or Playwright’s Chromium build.

```sh
python3 tests/smoke.py http://localhost:3000/
python3 tests/presenter.py http://localhost:3000/
```

Read [the product research brief](RESEARCH.md) for the Prezi workflows and open-source projects that informed Orbit’s design. See [LICENSE](LICENSE) for reuse terms.
