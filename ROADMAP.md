# Orbit implementation roadmap

All five updates are complete. The initial plan below is retained for reference. Following the request to finish without further pauses, the last two releases moved through automated checks in one run.

**Baseline** · `carlslab0/orbitcanvas` main at `9c726f4a9104e5c064209c706c9579130ac5acdd`. The workspace commit `2b13fda` has the same source tree. The baseline passed all 13 Chromium smoke checks. The research audit is saved as `ORBIT_PREZI_GAPS.md` in the Cloud workspace. [GitHub baseline](https://github.com/carlslab0/orbitcanvas/commit/9c726f4a9104e5c064209c706c9579130ac5acdd)

## Release and resume checkpoints

| Update | Milestone | First test tag | Accepted tag | Status |
| --- | --- | --- | --- | --- |
| 1 | Independent story stops | `v0.2.0-rc.1` | `v0.2.0` | Accepted for continuation |
| 2 | Object animations and in-app Help | `v0.3.0-rc.1` | `v0.3.0` | Accepted for continuation |
| 3 | Creative editing tools | `v0.4.0-rc.1` | `v0.4.0` | Complete |
| 4 | Presenter tools and exports | `v0.5.0-rc.1` | `v0.5.0` | Complete |
| 5 | Deck library and collaboration | `v0.6.0-rc.1` | `v0.6.0` | Complete |

1. Start each update from the last accepted release. For Update 1, use the GitHub history at the baseline plus any roadmap-only commits, after confirming the app source matches. The workspace root commit and GitHub commit have different ancestry. Fetch and branch from GitHub main once Git transport works, or publish using a commit with the verified remote parent through the connector. Check proposed tag names for collisions. Verify the GitHub tag-publishing path in parallel with local work and record the two ref states separately. Branch publication through the connector does not confirm tag access.
2. Keep the current JSON import working. When a release changes the deck schema, validate the migrated copy before writing to a new versioned storage key. Preserve the existing key and original import. Distinguish missing, invalid, and newer-version data, and pause autosave until load or recovery succeeds. Keep a version 1 test deck with a named frame, anchored zoom-out, arrow, and uploaded image. Verify upgrade, rollback, and resume preserve each version's data. Run the existing smoke suite and update-specific checks against the actual Cloud serving entry point. Register new modules, assets, or routes with `serve.py` when needed.
3. Create an immutable candidate tag after internal checks. Start the private Cloud webview from that exact commit. Verify the app loads and serves the expected build. Record the tag, commit, launch and test commands, preview URL and port, fixture and backup details, and a short manual test script here. Share the working preview and pause for the user's verdict before starting the next update.
4. Address feedback on the current update and use the next RC number for the revised build. After acceptance, tag the exact accepted commit with the final version. Confirm the GitHub tag when published and record the result in the roadmap. Keep the checkpoint in GitHub or save a downloadable Git bundle for local-only tags before pausing. To resume, check out the recorded tag, restart its server, and rerun its test script. Use a separate browser profile or origin for legacy or destructive test cases. Preview URLs on different paths of one origin still share browser storage.

## Update 1 · Independent story stops

**Goal** · Build an animation path around the ideas on the canvas. Authors can use the same frame or object more than once, aim at a canvas region, and organize long paths into expandable sections.

- **1A · Model and migration.** Store story order separately from frame paint order. Give stops IDs independent of their typed target, which can be a frame, object, region, wide view, or the whole canvas. Let nested sections group stops without affecting canvas stacking or connectors. Use one order for the editor and presenter. Migrate legacy frames and before-first or same-anchor overviews in their effective playback order, preserving IDs, group membership, and the camera motion actually used on each arrival. Convert object bounds from frame-local coordinates to visible canvas bounds. Define wide-region visibility by intersecting frames and show connectors whose endpoints are included. Keep legacy overview cleanup when membership falls below two. Newly authored independent stops with a deleted target become visible, repairable missing targets.
- **1B · Authoring and playback.** Add a default stop when creating or duplicating a frame, and make duplicating a stop reuse its existing target. Add select, move, nest, and remove controls with touch and keyboard alternatives to drag and drop. Provide a visible target picker and touch-friendly region selection. Add bend, timing, and preview for all stop types. Clicking a frame from the overview goes to its earliest frame stop. A frame without a stop opens a temporary view with a return to the story. Draw the path from the ordered stops and preserve the existing labeled relationships between frames. Separate story resolution and camera interpolation from rendering for testing.
- **1C · Candidate and webview.** Import an existing deck. Create a region stop and an object stop, reuse the opening frame, group a subset into a section, and play forward and backward across close and wide views. Move the target object and verify its camera stop follows. Export, import, and confirm the same order and transitions. Test a deleted target, bad or newer saves, failed writes, and reduced motion.

## Update 2 · Object animations

**Goal** · Reveal ideas in the order the author chooses. Add click-driven appearance, fade-in, and fade-out actions for text, images, and shapes.

- **2A · Timeline semantics.** Add an ordered animation list and starting visibility to each stop, keyed by stable item IDs. Entering or jumping to a stop starts before its first effect. Previous reverses one effect, or returns to the preceding stop in its final state. Skip advances past the remaining effects to the next stop. Derive visibility from stop ID and action index, independent of the camera and any effects still animating.
- **2B · Editor and presenter.** Add a compact animation list with target, action, order, and preview controls. Advance one reveal or exit per presenter input, then advance to the next stop. Apply the computed visibility immediately under reduced motion. Cancel stale effects on rapid navigation and handle removed targets without breaking the remaining sequence.
- **2C · Candidate and webview.** Reveal a title and an arrow, fade out a label, and move to the next stop. Go backward and jump in from the overview. Check repeated stops can use different reveals for the same object. Repeat with reduced motion, quick key presses, a viewport resize during an effect, and a saved/reopened deck.

## Update 3 · Creative editing tools

**Goal** · Make arranging, styling, and reusing a deck fast on desktop and touch.

- **3A · Selection and layout.** Start with multi-select within one frame. Add group move, duplicate, align/distribute, stacking order, and locking. Make Shift-click and an explicit touch selection mode available. Locked objects remain selectable for unlocking through the inspector and are excluded from edits. Commit a compound gesture once for undo and autosave. Cancelled gestures restore the initial state. Give copies new IDs, preserve external references to originals, and remap internal references only when duplicating a frame plus its story actions.
- **3B · Styling and reusable layouts.** Add font size, weight, alignment, spacing, and color with accessible inspector controls. Add non-destructive image cropping with stored crop coordinates. Ship a small set of original editable frame layouts and reusable styles. Ensure older text and images render with their existing defaults when new properties are absent.
- **3C · Candidate and webview.** Align three shapes, change their stacking order, duplicate a group, and undo each operation. Set text typography and crop an image. Start from an original layout and make the same selection and move on touch. Confirm referenced objects still zoom and animate after the edits.

## Update 4 · Presenter tools and exports

**Goal** · Rehearse privately, present cleanly, and carry the deck to a venue with limited connectivity.

- **4A · Presenter and audience views.** Add per-step notes, elapsed time, next-step cue, and audience-only display. Pair windows in a specific same-origin session, sending a sequenced playback cursor and an allowlisted audience snapshot. Reuse that projection for playback exports and hosted viewers. Handle initial connection, reconnect, window closure, and a popup-blocked fallback. Keep notes in the editing document and presenter view.
- **4B · Download and print.** Prototype one representative output with an openly licensed PPTX library and static renderer before building out the export UI. Build a self-contained, read-only HTML playback export with inlined or bundled viewer, styles, and supported assets. Add static print/PDF and PowerPoint outputs using a fully revealed snapshot of each stop. Treat wide views, repeated stops, and object details as separate pages or slides. Preflight remote assets and require an explicit choice of placeholders or cancellation when they cannot be embedded. Preserve the editable JSON workflow.
- **4C · Candidate and webview.** Open separate presenter and audience views, advance a reveal, and verify a sample private note is absent from both audience messages and export contents. Open the downloaded HTML from disk with networking disabled. Inspect PDF and PPTX page/slide counts and visual output in compatible viewers. Check that the editable JSON still restores the original deck.

## Update 5 · Deck library and collaboration

**Goal** · Manage multiple decks in one browser and share selected decks through an optional self-hosted service.

- **5A · Local library.** Migrate the current active deck into a local project list with rename, duplicate, import/export, and delete or restore. Store deck, assets, and active project ID in one IndexedDB transaction. Keep legacy data until migration is verified and make retries from multiple tabs idempotent. Scope undo history and pending writes to each deck. Keep the local editor useful when the service is absent or unreachable.
- **5B · Hosted links and permissions.** Add an optional service with persistent storage, user sessions, and owner/editor/viewer roles enforced on the server for requests, asset downloads, and live connections. Add revocable view links and invitation-based editing. Keep decks private by default and serve the audience projection to viewers. Keep preview UI, API and live synchronization on one private origin, and verify the preview proxy supports the chosen transport.
- **5C · Shared editing and comments.** Choose a maintained open-source collaboration library or equivalent conflict-aware model. Converge changes to separate fields, define behavior for simultaneous edits and deletes, deduplicate retried writes, and scope undo to changes authored in the current session. Anchor resolvable comments to stable IDs. Decide how editing behaves while disconnected before the implementation review. Revoking a link or role cuts off subsequent requests and live subscriptions.
- **5D · Candidate and webview.** Test local migration retry and switching decks with a pending save. In two isolated browser sessions with distinct demo identities, edit the same deck, reconnect one session, and add or resolve a comment. Open a view-only link, verify edits and notes are unavailable, and revoke it while connected. Check future requests, active streams, and asset access. Verify local-only editing in a standalone instance. Use test accounts and sample content for the hosted preview.

## Review and checkpoint log

| Checkpoint | State | Evidence |
| --- | --- | --- |
| Draft roadmap | Complete | Five scoped updates, version tags, data migrations, and test handoffs above |
| Independent plan review | Complete | Story and editor architecture, presenter exports and collaboration, and release QA reviewed. Folded in migration recovery, deterministic replay, audience data filtering, Git history and tag verification, and test fixtures. |
| Update 1 candidate | Ready for review | `v0.2.0-rc.1` · 17 Chromium checks passed · [Private Cloud webview](https://5ccdacaa5510819181588447ad00f65a--3000--preview.chatgpt.site/) |
| Update 1 acceptance | Complete | User asked to continue. Local `v0.2.0` points to the exact tested candidate. The verified GitHub source remains on `update/independent-story-stops`. |
| Update 2 candidate | Ready for review | `v0.3.0-rc.1` · 20 Chromium checks · [Private Cloud webview](https://5ccdacaa5510819181588447ad00f65a--3000--preview.chatgpt.site/) |
| Update 2 acceptance | Complete | User requested continuation. Local v0.3.0 matches v0.3.0-rc.1 at 94e4e05. |
| Update 3 release | Complete | v0.4.0 on update/creative-editing. |
| Update 4 release | Complete | v0.5.0 · 23 editor checks and 4 presenter/export checks |
| Update 5 release | Complete | v0.6.0 · library, hosted sharing and comments |

### Update 1 resume notes

- Check out the candidate using the `v0.2.0-rc.1` tag or the verified `update/independent-story-stops` GitHub branch. Start it with `python3 serve.py --bind 0.0.0.0 --port 3000`.
- Use `python3 tests/smoke.py http://localhost:3000/` with Playwright Chromium installed. The smoke suite includes a v1 deck fixture with anchored overviews, an arrow, and an embedded image. The v1 autosave remains at `orbit.deck.v1`. The current release uses `orbit.deck.v2`, and the project menu offers recovery for unreadable data.
- In the webview, choose **Add stop → Canvas region**, draw a rectangle, and choose **Save region**. Add an **Object** stop after selecting or inserting a shape. Use **Duplicate stop** on the Stop tab to revisit a view. Create a **Section** and place a stop inside it, then use **Present** and step backward and forward.
- The user asked to continue. The local accepted tag is `v0.2.0`.

### Update 2 resume notes

- Check out `v0.3.0-rc.1` from its Git bundle or use the verified `update/object-animations` GitHub branch. Start it with `python3 serve.py --bind 0.0.0.0 --port 3000`.
- Use `python3 tests/smoke.py http://localhost:3000/` with Playwright Chromium installed. Version 1 and 2 browser saves stay in their original keys. The candidate writes to `orbit.deck.v3`. Its portable JSON format is version 3.
- Add a text box and arrow, select a stop, then choose **Animate**. Add effects and preview them. Use Next and Previous to move through effects, then use the map to jump back. Choose **Help** to find instructions and return to the editor.
- The candidate was accepted for continuation. Git transport still lacks access for publishing tags. Automatic approval review also rejected moving the shared default branch. The candidate branch and local bundle preserve the tested code and checkpoints.

### Update 3 resume notes

- Check out the local tag `v0.4.0-rc.1` from the bundle or use GitHub branch `update/creative-editing`. Run `python3 serve.py --bind 0.0.0.0 --port 3000` and `python3 tests/smoke.py http://localhost:3000/`. The [private webview](https://5ccdacaa5510819181588447ad00f65a--3000--preview.chatgpt.site/) uses that port.
- The editor saves to `orbit.deck.v4` and leaves v1 through v3 in place. Export JSON before switching versions. The legacy fixture and animation round-trip tests are in tests/smoke.py.
- Select a frame, choose Process, then use Multi to select the three labels. Drag, undo, align, duplicate and lock. Select a single label to copy its style. Try cropping an image and resetting it. Help covers each step.
- After webview acceptance, tag the exact accepted build as v0.4.0 and start presenter tools. For revisions increment the candidate suffix.

### Update 4 release

The user requested completing all remaining updates without further pauses. Local v0.4.0 matches the tested creative editing build. Update 4 is tagged v0.5.0. Use the server and tests in README.md to resume. Browser saves now use orbit.deck.v5. Earlier keys remain intact. Private notes are kept out of the audience window, offline HTML and static slide exports.

### Update 5 release

Use `v0.6.0` from the complete Git bundle or the GitHub branch `update/library-sharing`. The previous release is on `update/presenter`. Release tags are local and included in the bundle. The default branch remains unchanged.

- Start the private Cloud preview in /workspace/orbit with `python3 serve.py --bind 0.0.0.0 --port 3000 --db /workspace/orbit-private/decks.sqlite3`. Use a separate database on port 3002 for collaboration tests.
- Run the commands in README.md. The fixtures cover legacy migration, independent user contexts, offline conflicts and revoking active sessions. Library version 1 stores version 5 decks. Export JSON backups before rolling back to any pre-library build.
- In the [private webview](https://5ccdacaa5510819181588447ad00f65a--3000--preview.chatgpt.site/) open Deck library and duplicate a deck. Create a hosted copy of the duplicate, keep the owner link private, and test a viewer link from another authorized session. The private preview requires site access even when using a sharing link.


### Canvas-first follow-up · v0.7.0

Free objects share a transparent layer in deck version 6. Their positions use world coordinates. Frame tools ignore that layer. Object targets retain their IDs when changing parents. Local editing and all exports can run in a standalone browser file built by portable.py or in the cached web app. Run tests/free_canvas.py against both the HTTP URL and the built file URI. Hosted access remains optional.

### Creative Studio · v0.8.0

Resume on branch `update/creative-studio` or from the v0.8.0 tag in the Git bundle. Deck schema 7 reads v1–6. Export a backup before using an older editor.

| Milestone | Implemented | Regression check |
| --- | --- | --- |
| Start quickly | Six previewable starter decks and nested topic maps with return links | tests/studio.py |
| Edit freely | Groups, alignment guides, rotation, proportional resizing, drag selection, typography, clipboards and links | tests/studio.py and tests/smoke.py |
| Sketch | Vector palette, pen, highlighter, touch input and individual stroke editing | tests/drawing.py |
| Reuse files | Local clips, PDF page picker and editable PowerPoint subset | tests/media.py and tests/powerpoint.py |
| Deliver | Pinch zoom, swipe navigation, timed playback, full screen, offline reader and portable editor | tests/studio.py, tests/free_canvas.py and tests/presenter.py |

Run the commands in README.md after starting the development server. To validate a portable release, build with portable.py and run studio.py, drawing.py, media.py, powerpoint.py and free_canvas.py with the resulting absolute file URL in place of the HTTP URL. The hosted collaboration checks require a separate writable test database.

Potential next work includes editable charts, richer mixed text formatting, cross-frame groups and precise import of master layouts. Larger embedded projects need storage and export size management before increasing the current file limits.

### MCP workspace · v0.9.0

Branch `update/mcp-workspace` adds file-based MCP authoring in place of a built-in generation service. Python and Node are optional for browser users. See [the server guide](MCP.md) for access modes and test commands.

| Milestone | Delivered | Check |
| --- | --- | --- |
| Local file permissions | Explicit folder, read-only default, revision checks and atomic edits | test_workspace_storage.py, mcp_soak.py |
| MCP interoperability | Official SDK stdio and authenticated loopback Streamable HTTP, resources, typed changes and audit | mcp_e2e.py, mcp_client.mjs |
| Creation and export | Linked outline layouts, templates, native chart data, offline rendered stop previews and file exports | test_outline.py, test_mcp_charts.py, render_mcp.py |
| Browser exchange | Workspace review, optional folder monitoring, note-free copies and client configurations | workspace.py |
| Creative editing | Inline formatting, editable charts, CSV/TSV and grouped PowerPoint import | richtext.py, charts.py, powerpoint.py |

Schema 8 stores formatting runs with UTF-16 offsets. Browser imports retain versions 1–7. The server reads versions 7 and 8. Keep JSON backups when switching versions.

### Explore and reuse · v0.10.0

Branch `update/interactive-presenting` keeps deck schema 8. The local v0.10.0 tag can be checked out from the Git bundle.

| Milestone | Delivered | Check |
| --- | --- | --- |
| Present flexibly | Pinch, wheel, tap, pan and restore a partial reveal, synchronized with the audience window | explore.py, presenter.py |
| Collect designs | Local reusable frames, grouped selections, charts and embedded media | collection.py |
| Review edits | Full detail pagination, draft PNGs, exact sibling ordering and chart guards | test_inspection.py, test_operations.py, mcp_e2e.py |
| Reuse across files | Revision-checked layout copy with remapped effects and private fields stripped | test_reuse.py, mcp_e2e.py |

### Interactive MCP · v0.11.0

Resume on GitHub branch `update/interactive-mcp` or from the local v0.11.0 tag in the Git bundle. Deck version 8 is unchanged. The optional region field `fit` allows tighter zoom for captured camera positions. Older readers may limit that zoom.

| Milestone | Delivered | Check |
| --- | --- | --- |
| MCP Apps | Sandboxed story map, nonvisual fallback, user-triggered PNG preview, offline mirror in the editor | apps_bridge.py, local_map.py, mcp_client.mjs |
| Easy setup | Python wheel, dependency check, source or installed launch, three client configuration formats | wheel_install.py, test_mcp_cli.py, workspace.py |
| Deck styles | Five presets with preview and undo, optional gallery typography, matching MCP renderer | stylesets.py, mcp_e2e.py |
| Rehearse a path | Save one or more live camera positions, retain the original talk, insert the views on exit | rehearsal.py, explore.py |

Test changes in a temporary MCP folder with read-only access first. Use a separate database for sharing tests. Further parity work could include multi-series charts, cross-layer groups, richer media timelines and physical phone testing. The server remains local and opt-in.

### Motion and presenting · v0.12.0

Integration branch `update/animation-sequences`. See [release notes](RELEASE.md) for migration and scope. No file migration or database version change is required.

| Milestone | Delivered | Regression checks |
| --- | --- | --- |
| Frame editing | Select and move, align, distribute, duplicate a story subset and add a wide stop | frame_selection.mjs, frame_sets.py |
| Animation timing | Simultaneous and sequential reveals, delays, adjustable duration, four motion styles, synchronized rewind | choreography.py, test_operations.py |
| Presenting | Highlights, blank screen, off-path detail, keyboard and focus fixes | presenter_tools.py, stage_focus.py, story_safety.py |
| Local media and charts | Entry playback, loop and mute, editable comparison charts and MCP operations | media_controls.py, multiseries.py, test_media_options.py, test_mcp_charts.py |
| Local library | Favorites, folders, filtering and sorting that survive other tabs editing deck content | library_organize.py, library_e2e.py |

The next research priorities are native editable PowerPoint output, cross-layer selections, more flexible media timelines and testing on physical phones. Preserve a completely local authoring path. Treat an online audience service as an optional deployment with its own privacy and retention decisions.

## Export options · v0.13.0

Preview and reorder a subset of stops, export separate reveal pages, choose a PNG moment and size, or create a PowerPoint deck with editable text, simple artwork and pictures. Preserve the earlier image-based output. Verify the panel with `tests/publish.py`, Office XML and import with `tests/editable_slides.py`, and the MCP format with `tests/mcp_e2e.py --render` and `tests/render_mcp.py`.

## Layer editing · v0.14.0

Check `tests/layers.py` and `tests/gestures.py` for editor-only names, group locks, keyboard and touch commands, Ctrl/Cmd-drag duplication and movement precision. Run `tests/mcp_e2e.py` for atomic layering commands. Groups remain within one frame or the free canvas. MCP can shift objects in multiple frames together by a specified offset.

## Presentation navigation and timing · v0.15.0

Check `tests/navigator.py` against the hosted editor and portable build, including the projector and HTML player. Use `tests/pace.py` for pause, resume, time limits and previous-run CSV. `tests/continuous_show.py` runs real-time playback with a second display, repeated reveals and a timing report.

## Custom backgrounds · v0.16.0

Check `tests/backdrop.py` for canvas and frame selection, undo, local photos and mobile layout. Use `tests/background_exports.py OrbitURL --engine webkit --rounds 3` for HD, Full HD and 4K PNG with pixel comparisons across PDF, both PowerPoint modes and HTML. The test needs Pillow and PyMuPDF. Check MCP operations with `tests/test_background.py`.

## Camera paths and playback ranges · v0.17.0

Check `tests/camera_flight.py` for bent paths, reverse playback, cuts, mobile and reduced motion. The longer `tests/continuous_show.py` exercise checks centering on two screens and projector reconnection. Run `tests/media_trim.py` and `tests/test_media_options.py` for playback boundaries. Cropping playback retains the original file.

## Local version history · v0.18.0

Check `tests/versions.py` for named and automatic records, retention, downloads, conflict recovery, quota retry and reopening as a copy. Switch on `--live` for a 70-minute check with real edits and reloads. Keep the existing library tests for migration, pending writes and trash recovery. The current IndexedDB schema uses numeric deck keys and separate string keys for historical copies.

## Video delivery · v0.19.0

Check `tests/movie.py` for decoded colors, timing and audio. Run `tests/video_show.py --repeats 10` to verify longer exports and seeking. These checks use Chromium with WebCodecs, ffmpeg and ffprobe. The color test uses NumPy. Check `tests/mcp_e2e.py --render` for WebM through the MCP server. Video uses stills for embedded clips.

## Movable frame headings · v0.20.0

Check `tests/headings.py` for direct heading editing at phone and desktop sizes, preview drag, undo, reset and player rendering. `tests/test_heading_styles.py` covers the optional fields in the deck parser, MCP and viewer projection. Older editors can omit this formatting when saving.

## Photo editing · v0.21.0

Check `tests/photo.py` for gestures, mirrored crop, masks, filtered PowerPoint pictures, replacement and file safety. Run `tests/test_image_styles.py` with unittest to check the MCP round trip. The original image is preserved in editable and HTML files.

## Curved frame connections · v0.22.0

Check `tests/connections.py` for gestures, style changes, reversal, duplication and narrow-screen playback. Run `node tests/frame_selection.mjs` to verify wide view geometry across 432 combinations of position, size and curvature. `tests/test_connections.py` covers the MCP editor and viewer projection.

## Presenter pen · v0.23.0

Check `tests/presenter_ink.py` and `tests/presenter_tools.py` for mark alignment across screens, undo and clear, touch, navigation, and private annotation data. The offline player embeds its own copy of these controls.

## Visual storyboard · v0.24.0

Check `tests/storyboard.py` for opening and closing reveal previews, lazy rendering, repeating visits, nested sections, drag and keyboard reordering, undo and cancel.

## Local MCP photos · v0.25.0

Check `tests/test_image_library.py` with Pillow installed. Start the server with a separate photo folder and write access to enable two additional tools. Run `tests/image_mcp.py --render` and `tests/image_mcp.py --http` for the official client tests. The default configuration only exposes Orbit decks.

## Custom object motion · v0.26.0

Check `tests/trails.py` for freehand touches, offsets, entrance and exit timing, repeat playback and reduced motion. `tests/movie.py` samples the drawn trajectories after decoding the actual video. Run `tests/test_motion_paths.py` with unittest to check validation, patches and privacy.

## Check presentation · v0.27.0

Run `tests/checks.py` on a local URL or portable editor. Check filters, select a skipped stop, repair a clipped text box and rerun. Browser measurements use the installed fonts. The command doesn't fetch remote files or test network links.

## Finer motion controls · v0.28.0

Check `tests/trails.py` for coordinate entry, point dragging, keyboard changes, undo and playback. Use `tests/layers.py` to verify Delete after navigating away from a selection. Use `tests/storyboard.py` to verify keyboard navigation across uneven sections.

## Find tools and content · v0.29.0

Check `tests/finder.py` with a 54-stop deck on desktop and a 320-pixel screen. This search belongs to the editor. The audience and presenter stop finder remains on G during playback.

## Bloom · v0.30.0

Check `tests/bloom.py` against the server and portable editor. Verify that opening the example does not change the active project, that the grouped motion cues stay in step and that the wide view includes all three arrows. The gallery contains eight editable templates. The latest tagged local source and GitHub release branch should have identical tree IDs. The local bundle preserves the intermediate tags.

To resume, start at v0.30.0 or the corresponding merge on main. Build the portable file again with `python3 portable.py Orbit.html`. Run the test commands in README and the optional MCP checks in MCP.md. Keep the existing browser data format and the offline player working when adding features.
