[Guides](../README.md) / [Release notes](../releases.md)

# Early milestones

These milestones explain how the local editor and its project format evolved. See [Development](../development.md) for the current project layout and [Testing](../testing.md) for commands that work with this checkout.

## Project format and browser storage

| First release | What changed |
| --- | --- |
| 0.2 | Story order became independent of canvas stacking. Each stop could revisit a frame, track an object or show a region. Earlier overviews kept their playback order. |
| 0.3 | Each visit gained a list of reveals and its own starting visibility. Playback could step backward or jump to the beginning of a visit. |
| 0.4 | Selection, alignment, typography and non-destructive image cropping became editable. Duplicating a frame remapped references to its own objects. |
| 0.5 | A presenter could see notes, a timer and the next cue. A separate audience window received a copy of the presentation without notes. HTML, PDF and PowerPoint exports also left out notes. |
| 0.6 | The browser library introduced multiple local projects. It imported an earlier save while keeping the original browser data. It stored version 5 decks. |
| 0.7 | Version 6 placed free objects in a transparent canvas layer. Moving an object across frame boundaries kept its identity and camera targets. |
| 0.8 | Version 7 added templates, topic maps, groups, drawing, local media and PDF and PowerPoint import. |
| 0.9 | Version 8 added formatted text runs with UTF-16 offsets, editable charts and grouped PowerPoint import. |

Later releases continued to read earlier files and added optional fields to version 8. Older editors can discard fields they do not recognize. Keep an [editable backup](../saving.md#keep-a-backup) when moving between releases.

## Authoring and delivery

| Releases | Milestones |
| --- | --- |
| 0.10–0.12 | A local collection for reusable artwork, deck styles, saved rehearsal views, grouped frame edits, timed reveals, highlights and multi-series charts |
| 0.13–0.15 | Stop and reveal selection for exports, editable PowerPoint, layers, a stop finder and rehearsal timing reports |
| 0.16–0.19 | Canvas and frame backgrounds, configurable camera travel, playback ranges, local version history and WebM export |
| 0.20–0.24 | Movable headings, photo editing, curved connectors, temporary presenter ink and a visual storyboard |
| 0.26–0.30 | Drawn motion paths, local presentation checks, path editing, tool and content search and the [Bloom example](../../examples/bloom.mjs) |

The [research notes](research.md) compare the editing and presentation workflows that informed these decisions.
