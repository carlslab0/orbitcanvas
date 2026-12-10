# Orbit

Orbit is an MIT-licensed web editor for zooming presentations. Arrange frames on a shared canvas, put them in story order, and present by moving the camera from frame to frame. The included **Beyond the Horizon** deck demonstrates the workflow.

## Run locally

Run the development server from this directory. It requires Python 3 and uses only the standard library.

```sh
python3 serve.py
```

Open [localhost:3000](http://localhost:3000/). To self-host on an existing static server, publish `index.html`, `styles.css`, `app.js`, and `model.js` together. There is no build step, database, or runtime dependency.

## Edit and present

- Start from the sample or choose **New presentation** from the project menu. Add frames from the toolbar. Drag them on the canvas or enter positions and sizes in the inspector.
- Use the inspector to edit a frame’s title, subtitle, and color. The toolbar adds text, shapes, and images to the selected frame and switches to Select. Drag the new element to move it, or drag its corner handle to resize it. Double-click or double-tap text to edit it in the inspector.
- Drag frames within **Story path** or use **Move earlier** and **Move later** in the inspector to change playback order. The canvas layout stays in place.
- Use the **Hand** tool to pan and the wheel or canvas controls to zoom. **Fit canvas** returns to the overview.
- Use **Path** to set playback order directly on the canvas. Tap frames in the order you want to visit them. Frames you skip follow the ones you picked. Select a destination frame and drag the diamond on its incoming line to bend the camera move. In the inspector, adjust **Time (ms)** and choose **Preview move** to watch it.
- To make a multi-frame view part of the presentation, select a frame, choose **Zoom-out step** above the canvas, then select at least two frames and choose **Save step**. The step plays after the original selection. Change its title, position, or included frames in the inspector.
- Use **Connect frames** to draw a relationship. Select the starting frame and then the destination. Select the line to label it or reverse its arrow. Use **Arrow** in the toolbar for an arrow shape inside a frame, with color, size, and direction in the inspector.
- Choose **Present**. Use the arrow keys to advance and the map button to jump to any frame from the overview. Press **Esc** to return to the editor. Orbit respects the browser’s reduced-motion preference.
- The map button shows all frames at any time. The path button shows or hides the dotted story path. Labeled frame connections are visible in the overview and in zoom-out steps that include both endpoints.

Orbit autosaves one active deck in the browser. The project menu exports an `.orbit.json` file with the frame layout, sequence, and content, including images uploaded through the editor. Import that file to continue on another browser or instance. Export a copy before clearing browser storage. When browser storage fills, the save indicator reports that local autosave is unavailable and the current deck remains exportable.

## Verify

With the server running, use the Chromium smoke suite. The suite requires Python Playwright and either system Chromium or Playwright’s Chromium build.

```sh
python3 tests/smoke.py http://localhost:3000/
```

Read [the product research brief](RESEARCH.md) for the Prezi workflows and open-source projects that informed Orbit’s design. See [LICENSE](LICENSE) for reuse terms.
