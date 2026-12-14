# Product research

## Canvas-first editing review · Orbit 0.7

The open canvas changes the order in which you make decisions. Prezi documents arranging content first, drawing a frame around it later, and detaching content when you change your mind. Orbit 0.6 could move the camera to a region, but its insertion code created a frame for the first object. Its drag code constrained the entire selection to that container. Those two behaviors explain a specific source of friction. This review compares documentation with Orbit code and browser tests. It does not measure subjective ease of use or include a signed-in Prezi trial.

| Creative task | Official evidence | Orbit 0.7 response |
| --- | --- | --- |
| Sketch before deciding on a sequence | [Prezi Present](https://prezi.com/product/) describes an open zoomable canvas, templates and inserting media. | Write in place, position objects by tapping blank space, paste or drop pictures and build a story later. |
| Change the boundaries of an idea | [Product updates](https://support.prezi.com/hc/en-us/articles/360050232633-What-s-new-in-Prezi-Product-updates) describes manual frame drawing, adding frames around content and detaching that content. | Draw a camera view without moving anything. Frame selection attaches editable objects. A drag out of bounds releases them. |
| Try a variation quickly | The same release history documents Ctrl/Cmd + D duplication and canvas panning with the right mouse button. | Duplicate the selected objects with the shortcut, pan by right-dragging and create a zoom stop from a selection. |
| Take a presentation away from the editor | The product documentation discusses exporting a static frame sequence. | Keep an editable local deck and a single-file editor alongside offline playback HTML, PDF and static PowerPoint. |

The most promising remaining creative gaps are persistent groups spanning multiple frames, smart layout and alignment suggestions, a larger starter gallery, and richer media such as video and multipage PDF insertion. Automatic placement should remain optional so authors can choose how much structure they want.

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

## Creative Studio comparison · Orbit 0.8

This follow-up uses the public documentation cited above, the December 10 workflow audit and hands-on Orbit tests. It does not claim a new signed-in Prezi trial.

| Creative need | Orbit response | Remaining difference |
| --- | --- | --- |
| Explore ideas before committing to a sequence | Editable templates, a free pen, highlighter, shape gallery and pinch zoom | Templates are a small bundled collection. There is no generative drafting service. |
| Show the relationships between ideas | Topic maps build linked cards, nested sections, map returns and optional overview steps automatically. Authors can link an arbitrary text box, picture or shape to a stop. | A map consists of ordinary objects. Renaming a card does not rewrite an independently customized stop title. |
| Rearrange a design without starting over | Persistent groups, rotation, alignment guides, proportional resize, copy and paste, font choices and style transfer | Groups operate within one layer. Text style applies to a whole box. |
| Present existing material locally | PDF page previews, basic editable OOXML slide import, local video and audio, autoplay, looping and swipe navigation | Embedded browser formats only. No slide master rendering, live charts or imported PowerPoint animations. PDF and PowerPoint exports remain static. |

Prezi references for this comparison include [Present](https://prezi.com/product/), [features](https://prezi.com/features/) and [the product update history](https://support.prezi.com/hc/en-us/articles/360050232633-What-s-new-in-Prezi-Product-updates). Offline playback and file portability are explicit Orbit design priorities. The chosen limits and implementation details describe Orbit.

## Reusing work and presenting freely · Orbit 0.9–0.10

The comparison here builds on the documented Prezi Present workflows above. The checks exercise Orbit in Chromium. They are not measurements of another product or of a signed-in Prezi account.

| Creative need | Orbit change | Remaining difference |
| --- | --- | --- |
| Follow a question during a talk | The camera can temporarily leave its planned position, zoom around a pointer and return at the same reveal. A projector follows the same world location. | The excursion is temporary. To repeat it, add a story stop in the editor. |
| Keep a useful arrangement for another project | My collection saves groups and frames in the browser. The MCP workspace can reuse a frame from another file. | Collections do not automatically travel across browsers. |
| Reuse research and team material | Spreadsheet data becomes editable bar, line or donut charts. Pasted slide elements keep common theme colors, grouping and rich text on import. | Charts use a single series. Complex PowerPoint effects and charts need manual adaptation. |
| Start from an outline | A local MCP client can supply the titles and ordering. The server lays them out as editable linked topics and camera stops. | This is deterministic composition of supplied material. Orbit contains no generative drafting service. |

## Interactive MCP and rehearsal · Orbit 0.11

Follow-up to the comparison above. The editor now turns unscripted camera positions into editable region stops. This addresses the earlier gap around keeping a useful excursion. A deck-wide style picker combines five palettes with simple typography, including optional free-canvas fonts. The MCP Apps view shows the route, supports navigation and can request rendered slides from the local server. The MCP integration is an Orbit-specific design choice. Comparison to Prezi still concerns creative workflows and presentation behavior.

## Motion and presenting · Orbit 0.12

This update applies the earlier [Prezi Present](https://prezi.com/product/) and [product update](https://support.prezi.com/hc/en-us/articles/360050232633-What-s-new-in-Prezi-Product-updates) comparison to real authoring tasks. These observations refer to Orbit tests. They do not establish feature-by-feature equivalence with a particular Prezi subscription.

| Task | What now works offline | Remaining constraint |
| --- | --- | --- |
| Show a system, then one part | Select several frames, add a zoom-out and open an unlisted detail from the overview. Next restores the exact reveal. | Cross-frame selections work on frames as units. Individual object groups still use one layer. |
| Direct attention | Play several effects on one click or stagger them. Use a laser, spotlight or blank screen on a second display. | This is an ordered cue list. There is no continuous video timeline. |
| Compare results | Editable grouped bar and line charts with legends, value tables and CSV or TSV import | Up to three series and ten categories. Spreadsheet data is imported as a snapshot. |
| Organize projects | Search and sort decks, assign folders and star favorites in the browser. | Other devices need the editable file. Folder membership is local. |

[Live polls](https://prezi.com/features/live-polls/), [audience questions](https://prezi.com/features/qa/) and [team branding](https://prezi.com/features/brand-kit/) illustrate areas where services and organizational controls would extend beyond the current local editor. Orbit intentionally leaves generative authoring out. The optional MCP server connects external clients to files chosen by the author.

## From zooming story to handout · Orbit 0.13

The earlier [Prezi product update review](https://support.prezi.com/hc/en-us/articles/360050232633-What-s-new-in-Prezi-Product-updates) describes turning a spatial story into slides. Orbit now lets the author control what a reader sees at each reveal, choose stops and their order, and hand off supported objects as editable PowerPoint content. Clipping, fonts and effects remain conversion limits. The browser and LibreOffice checks compare Orbit files and do not test a signed-in Prezi account.

## Creative control and reliability · Orbit 0.14–0.30

The [Prezi Present overview](https://prezi.com/product/) and the [product update archive](https://support.prezi.com/hc/en-us/articles/360050232633-What-s-new-in-Prezi-Product-updates) emphasize navigation, visual storytelling and presenting without following a rigid slide order. The following comparisons describe Orbit's implementation and practical limits.

| Workflow | Available locally | Remaining gap |
| --- | --- | --- |
| Find and change content | Search tools, layer names, text and camera stops. Duplicate by dragging, crop and recolor photos, and adjust built-in headings. | Eight bundled templates and a local collection. No hosted stock library or team asset service. |
| Tell a story | Arrange repeat visits in the storyboard. Use curved arrows, automatic zoom-outs and editable motion paths with coordinated timing. | Objects animate on entrance and exit. Arbitrary persistent timelines and animated 3D scenes are outside the current model. |
| Present flexibly | Jump to any reveal, follow a question with the camera, annotate with temporary ink, and return to the planned stop. | Local projector controls and rehearsal data. No hosted polling, attendee tracking or live webcam studio. |
| Take work elsewhere | Offline HTML, JSON, PDF, PNG, editable or picture-based PowerPoint and WebM. Review common playback and layout problems before presenting. | Browser fonts and codecs vary. Embedded clips appear as stills in video export. Complex Office objects can flatten. |
| Connect local tools | An optional MCP server can edit decks and place photos from a folder the author enables. | Each client needs access to a compatible local server. No generation service is bundled. |
