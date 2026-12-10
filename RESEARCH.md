# Product research

## Prezi Present

The defining interaction is a presentation on an open, zoomable canvas. Authors lay out related ideas in one space. During playback, presenters can zoom from a broad view into details and navigate freely to the topic they need. That makes the spatial arrangement part of the presentation. [Prezi Present](https://prezi.com/product/) · [Prezi features](https://prezi.com/features/)

| Workflow | What Prezi documents | Source |
| --- | --- | --- |
| Authoring | Start from an empty canvas, a template, or an AI-generated draft. Add media such as images, PDFs, GIFs, and video. | [Prezi Present](https://prezi.com/product/) |
| Frames and sequence | Insert a frame at a suggested location, draw one manually, or insert one at a specific point in the timeline. Frames can hold content and move with it. Authors can detach content to edit it independently. | [Prezi product updates](https://support.prezi.com/hc/en-us/articles/360050232633-What-s-new-in-Prezi-Product-updates) |
| Canvas navigation | Pan the canvas with the hand tool, by holding Space, or by right-dragging. The presenter can jump directly to a topic and zoom into details. | [Prezi product updates](https://support.prezi.com/hc/en-us/articles/360050232633-What-s-new-in-Prezi-Product-updates) · [Prezi features](https://prezi.com/features/) |
| Presenting | Presenter view includes private notes, a timer, and content cues. | [Prezi Present](https://prezi.com/product/) |
| Sharing and collaboration | Prezi documents comments on frames, topics, and objects, publishing controls, viewer analytics, and PDF and PowerPoint exports. | [Prezi Present](https://prezi.com/product/) · [Prezi comments](https://support.prezi.com/hc/en-us/articles/360003498773-How-to-use-the-comments-feature-in-Prezi-Present) · [Prezi product updates](https://support.prezi.com/hc/en-us/articles/360050232633-What-s-new-in-Prezi-Product-updates) |

## Open-source precedents

| Project | Approach | License |
| --- | --- | --- |
| Sozi | A zooming presentation editor that starts with an SVG document. Its artwork and camera authoring are distinct workflows. | MPL-2.0. [Sozi repository](https://github.com/sozi-projects/Sozi) |
| impress.js | A presentation framework based on CSS transforms and transitions. Authors can define presentation steps in HTML. | MIT. [impress.js repository](https://github.com/impress/impress.js) · [Getting Started](https://github.com/impress/impress.js/blob/master/GettingStarted.md) |

## Proposed first release

- Put a pannable, zoomable canvas at the center of the editor. Let authors edit content directly and place independently positioned frames around ideas.
- Give each frame an editable title and a position in the presentation path. Reordering the path should leave the arrangement on the canvas intact.
- Animate the camera from the overview to each frame. Provide next, previous, overview, and direct frame navigation so presenters can follow a prepared path or answer questions in any order. Respect reduced-motion preferences.
- Include an original example deck that shows spatial relationships and changing scale. Use original branding, typography, artwork, layout, and example copy.
- Make the first release usable without accounts. Save to browser storage and support an importable and exportable project file so a deck can move to another browser or self-hosted instance.

Shared editing, comments, viewer analytics, AI authoring, video integrations, presenter notes and timers, and office-format conversions are follow-on features. The initial workflow centers on authoring a spatial deck and presenting it with an animated camera.

Sources accessed December 9, 2026. Findings are based on public product documentation and repository descriptions.
