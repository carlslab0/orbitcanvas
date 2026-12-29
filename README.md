[![Orbit 0.5 — One canvas. Many paths.](docs/images/orbit-05-hero.svg)](https://github.com/carlslab0/orbitcanvas/releases/tag/v0.51.0)

<p align="center">
  <strong>Build zooming presentations offline.</strong><br>
  Open one HTML file in your browser. No account needed. <a href="docs/start.md#choose-a-language">English · Deutsch</a>
</p>

<p align="center">
  <strong><a href="https://github.com/carlslab0/orbitcanvas/releases/download/v0.51.0/Orbit-0.51.0.zip">Download ZIP ↓</a></strong> &nbsp; · &nbsp;
  <a href="https://github.com/carlslab0/orbitcanvas/releases/download/v0.51.0/Orbit-0.51.0.html">HTML file</a> &nbsp; · &nbsp;
  <a href="docs/start.md">Quick start</a>
</p>

## Infinite Zoom branch preview

Run `python3 serve.py` from this branch and open [Orbit locally](http://127.0.0.1:3000/). The release links above still point to the stable version. For a single-file preview, run `python3 tools/portable.py Orbit-InfiniteZoom.html`.

Choose **Infinite Zoom** to explore nine German stories or create a new journey. **Templates → Originals** keeps the ten original examples. **Illustrations** adds 163 vector motifs and 16 editable diagrams to the canvas or a slide. [Anleitung auf Deutsch](docs/infinite-zoom.md)

### Explore the Orbit feature map

[Open the interactive map](https://carlslab0.github.io/orbitcanvas/infinitezoom/?tool=feature-map) or choose **File → Feature map** in the editor. Select a feature to see how to use it. When a tool is available, the button below the map opens it in your current project. Search works in English and German.

[![Orbit feature map with eight branches from getting started to sharing a presentation](docs/images/feature-map.svg)](https://carlslab0.github.io/orbitcanvas/infinitezoom/?tool=feature-map)

[English SVG](docs/images/feature-map.svg) · [Deutsche Funktionskarte](docs/images/funktionskarte.svg)

## How many fruits are on a strawberry?

Follow a bee to a flower. Zoom in on a single golden dot. Pull back to see how the whole garden fits together. *Bloom* tells the story in six camera stops across [four illustrated frames](docs/images/bloom.png).

<p>
<picture>
  <source media="(prefers-reduced-motion: reduce)" srcset="docs/images/bloom.png">
  <img src="docs/images/orbit-05-tour.gif" width="100%" alt="Bloom follows a bee to a flower, zooms in on a strawberry and pulls back to reveal the four connected scenes.">
</picture>
</p>

**Take the tour.** Unzip the download and open `Orbit-0.51.0.html` in Chrome or Edge. Choose **Templates → Bloom → Use this template**, then **Present**. Press <kbd>→</kbd> to advance and <kbd>Esc</kbd> to edit.

## Two talks, one canvas

Give the room a two-minute overview, then take a workshop group through the close-ups. [Plan both routes](docs/presenting.md) in one project. Edit a diagram once and both talks change.

[![The Orbit editor shows nine camera stops beside a map of the water cycle, from evaporation to rainfall.](docs/images/water-cycle.png)](https://github.com/carlslab0/orbitcanvas/releases/download/v0.51.0/Water-Cycle.orbit)

**Try it in Orbit.** Download [Bloom](https://github.com/carlslab0/orbitcanvas/releases/download/v0.51.0/Bloom.orbit) or [the nine-stop water cycle lesson](https://github.com/carlslab0/orbitcanvas/releases/download/v0.51.0/Water-Cycle.orbit), then choose **File → Import .orbit**.

- **[Start with a sketch](docs/editing.md)** or paste an outline into **Design offline**. [Compare four looks](docs/images/creative-direction.png) before you decide where the camera goes.
- **[Take questions](docs/presenting.md#during-the-talk)** and zoom in on any detail. Choose **Back to story** to pick up at the exact reveal you left. Keep your notes and next cue on your own screen.
- **[Send the story home](docs/export.md)** as an interactive offline show, a reading view, PDF, PowerPoint or video.

## Keep the original

Orbit saves projects in this browser. Before changing devices, choose **File → Save a copy (.orbit)**. Keep that [editable backup](docs/saving.md) private. It includes every route, your notes and original media. Use **Export** for your audience.

[Linked pictures](docs/editing.md#linked-pictures) are blocked by default. [Orbit AI](docs/ai.md) is optional. AI starts **On this device**. Choose a CPU model without WebGPU or open your own GGUF file. [Models & storage](docs/ai.md#manage-model-storage) shows downloads and lets you remove them. Remote generation sends the relevant inputs to your chosen provider.

---

**Orbit 0.51.0 · Local editor** · [All downloads](https://github.com/carlslab0/orbitcanvas/releases/tag/v0.51.0) · [Guides](docs/README.md) · [Release notes](docs/releases.md) · [Development](docs/development.md) · [Tests](docs/testing.md) · [MIT](LICENSE)
