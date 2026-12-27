# ![Orbit](docs/images/orbit.svg)

**Build zooming presentations in your browser.** Lay out your ideas on one canvas, zoom in on a detail, or take a different route through the same story for your next audience.

[Quick start](docs/start.md) · [Guides](docs/README.md) · [Orbit AI](docs/ai.md) · [Development](docs/development.md) · [Release notes](docs/releases.md)

[![Orbit AI compares four looks for a slide about a fox wearing a tram driver’s cap.](docs/images/creative-direction.png)](docs/ai.md#compare-looks)

Orbit stores projects in your browser. Design, present and export offline. [Save an editable file](docs/saving.md) to move your project to another device, or [export a copy for your audience](docs/export.md). [Linked pictures](docs/editing.md#linked-pictures) are blocked by default. [AI providers](docs/ai.md) are optional.

## Try a sample

[Play the water cycle lesson](http://127.0.0.1:3000/?demo=water-cycle) after starting the editor below. The nine stops include two close-ups and a linked chapter map. [Open the editable template](http://127.0.0.1:3000/?template=water-cycle) to change the artwork or teaching notes. The lesson follows your English or German interface setting.

To design your own version, choose **Design offline → Load sample**. Pick **Gallery** and **Midnight**, then **Preview offline**. Follow a fox aboard the last tram, try **Compare looks** on slide four or give the whole deck a new layout. No sign-in or credits needed.

Open [Draft check](docs/ai.md#check-and-edit-a-draft) for title and length suggestions, a speaking time estimate and your time budget. Move slides with their notes or download the outline for editing.

For your own idea, [choose a story approach](docs/ai.md#draft-with-ai) and preview the outline before you generate. **Play draft** shows the camera moves and reveals before you apply them.

## Run locally

With Python 3.11 or newer, run this from the repository root.

```sh
python3 serve.py
```

Open the [editor](http://127.0.0.1:3000/) or try [Bloom’s six-stop tour](http://127.0.0.1:3000/?demo=bloom). Press **→** to follow the bee. To [edit Bloom](docs/images/bloom.png), choose **Templates → Bloom → Use this template** in the editor.

## Make it yours

- **[Choose English or German](docs/start.md#choose-a-language)** under **File → Language**. Orbit follows your browser by default.
- **[Design a story](docs/presenting.md)** with frames, close-ups, timed reveals and camera paths. Save multiple routes through one project.
- **[Draft with AI](docs/ai.md#create-slides)** or start with a blank canvas. Review OpenRouter image costs before generating pictures.
- **[Export the result](docs/export.md)** as an interactive offline show, PowerPoint deck, PDF, video or reading view.

For a **single-file editor** you can take offline, run `python3 tools/portable.py Orbit.html`. Save an editable `.orbit` copy before changing devices or browser profiles.

---

**Orbit 0.50.0 · Local editor** · [MIT license](LICENSE) · [Project map](docs/development.md#project-map) · [Testing](docs/testing.md)
