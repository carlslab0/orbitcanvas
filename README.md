# ![Orbit](docs/images/orbit.svg)

**Build zooming presentations in your browser.** Lay out your ideas on one canvas, zoom in on a detail, or take a different route through the same story for your next audience.

[Quick start](docs/start.md) · [Guides](docs/README.md) · [Orbit AI](docs/ai.md) · [Development](docs/development.md) · [Release notes](docs/releases.md)

[![Bloom in Orbit’s editor. Six stops on the left guide the camera through four illustrated frames about strawberries and pollination.](docs/images/bloom.png)](docs/presenting.md)

## Experiment with Orbit AI

Open **AI → Create slides** to try four visual styles and six story approaches. Choose **Compare looks** to see your own slide in each style. Choose a different arrangement for one slide or remix the whole deck locally, with no additional model requests. The [stable release](https://github.com/carlslab0/orbitcanvas/releases/tag/v0.40.0) remains available.

## Try the six-stop tour

With Python 3.11 or newer, run this from the repository root.

```sh
python3 serve.py
```

Open [Bloom](http://127.0.0.1:3000/?demo=bloom) and press **→** to follow the bee. To edit the example, open the [editor](http://127.0.0.1:3000/) and choose **Templates → Bloom → Use this template**.

## Make it yours

- **[Choose English or German](docs/start.md#choose-a-language)** under **File → Language**. Orbit follows your browser by default.
- **[Design a story](docs/presenting.md)** with frames, close-ups, timed reveals and camera paths. Save multiple routes through one project.
- **[Draft with AI](docs/ai.md#create-slides)** or start with a blank canvas. Review OpenRouter image costs before generating pictures.
- **[Share the result](docs/export.md)** as an interactive offline show, PowerPoint deck, PDF, video or reading view.

For a **single-file editor** you can take offline, run `python3 tools/portable.py Orbit.html`. Save an editable `.orbit` copy before changing devices or browser profiles.

---

**Orbit 0.41.0-alpha.1 · Experimental** · [MIT license](LICENSE) · [Project map](docs/development.md#project-map) · [Testing](docs/testing.md)
