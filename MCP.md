# Orbit MCP server

Connect an MCP client to a dedicated folder of editable Orbit presentations. This optional Python process can inspect a story, lay out supplied content, edit a deck and render it locally. It uses no model, cloud generation service or API key. The regular editor, standalone HTML editor and file exports work independently.

## Download Orbit MCP

Use one **Orbit-MCP.zip** with orbit.carlslab.de, another Orbit host or the offline editor. The site only needs to open and save Orbit files. No server-side installation is required. Existing sites work with the same files without an update.

1. In Orbit 0.34+, open **File → MCP workspace → Client setup** and download **Orbit-MCP.zip**. Extract the whole ZIP on the computer that runs your client. The launchers are unsigned. Only use downloads from a trusted source.
2. Open **Start Orbit.command** on Mac or **Start Windows.cmd** on Windows. On Linux run **sh Start-Linux.sh**. You need [uv](https://docs.astral.sh/uv/getting-started/installation/) or Python 3.11+. The first run downloads dependencies. If local policy prevents opening the launcher, review the installer and run **uv run --no-project Orbit-Connect.py menu** in the extracted folder if permitted.
3. Press Return for a local test. Orbit starts a read-only server and checks its tools and folder without displaying deck names. Press Return again to choose a client. Pick only one setup method per client.
4. [Save a copy and try a real request](#share-your-first-presentation). The same folder can serve several clients. Each can read all eligible decks there, and any content requested may go to the model provider. Use separate folders if needed.

| Choose | Result |
| --- | --- |
| Codex, Claude Code or Claude Desktop | Registers a local server. Quit Claude Desktop first. Editing requires opting in. |
| Other local MCP client or VS Code | Prints a JSON entry to merge into the client's settings. Keep existing entries. |
| Local MCP URL | Starts a read-only Streamable HTTP session on this computer. Copy its URL and bearer token into a compatible local client. Keep the token private. Ctrl+C stops the process and invalidates the token. |
| ChatGPT | Starts an optional read-only tunnel for an eligible workspace. Check access first. |

A client that only accepts public HTTPS URLs cannot reach your computer's **127.0.0.1**. Do not expose this port, paste the token into chat or put it in a URL. For a cloud client without a supported connection, exchange an exported **.orbit.json** file where attachments are allowed.

### Connect ChatGPT with a Secure MCP Tunnel

1. Check **Plugins → Add custom MCP server → Connection → Tunnel** in ChatGPT first. [OpenAI's access requirements](https://help.openai.com/en/articles/12584461-developer-mode-and-mcp-apps-in-chatgpt-beta) depend on your workspace and administrator. A local installation cannot enable this option.
2. Follow the [official tunnel guide](https://developers.openai.com/api/docs/guides/secure-mcp-tunnels). Install the official **tunnel-client** on your PATH. Have an authorized administrator create a dedicated [Platform tunnel](https://platform.openai.com/settings/organization/tunnels) associated with your ChatGPT workspace. Use a restricted runtime key with **Tunnels Read + Use**.
3. Run the launcher and choose **ChatGPT**. Review the folder and type **SHARE** only if all eligible files may be read by authorized callers. Enter the tunnel ID, then the restricted key at the hidden local prompt. The launcher passes it to the tunnel process for this session. Keep it out of chats, command arguments and configuration files.
4. Keep one launcher running for that tunnel. Select the same tunnel in ChatGPT. Confirm with a real request to list your Orbit decks. Use Ctrl+C to stop the session. Remove the connection or revoke its key if retiring it.

This connection uses outbound HTTPS to OpenAI. Requests and results pass through OpenAI. The local process uses stdio. No public Orbit endpoint, inbound port or container is required. A launcher window or successful local test alone cannot confirm ChatGPT access.

## Connect Codex or Claude

In Orbit open **File → MCP workspace → Client setup**. Choose the app on your computer. The quick setup makes a dedicated **Orbit Decks** folder in your home directory. Clients start the local server as needed over stdio. No API key, public port or login to Orbit is required.

- **Claude Desktop** — download **Orbit.mcpb** and open it in Claude. Review the unsigned extension before installing it. A version and policy supporting local MCPB 0.4 extensions with uv are required. This extension is read-only. If it is unavailable or you need editing, choose the terminal method instead. Use just one method at a time.
- **Codex** — copy the setup command. It uses the Codex CLI when available. Without it, the installer can add a new Orbit entry to the user configuration, preserving existing contents and backing up the file.
- **Claude Code** — install the Claude CLI, then copy the setup command. Orbit registers at user scope so it works across projects.

On a trusted HTTPS host with [uv](https://docs.astral.sh/uv/getting-started/installation/) installed locally, run the single command shown in Orbit. The commands below assume a trusted installation at orbit.carlslab.de. Replace the hostname and path with those of your own Orbit installation.

```sh
uv run --no-project https://orbit.carlslab.de/assets/orbit-connect.py codex
uv run --no-project https://orbit.carlslab.de/assets/orbit-connect.py claude-code
```

For a private preview, a standalone editor or a host that requires login, download **Orbit-Connect.py** from Client setup. In its download folder run one of these commands. On Windows with Python, replace **python3** with **py**. If the browser renamed the download, use its actual filename.

```sh
python3 -I Orbit-Connect.py codex
python3 -I Orbit-Connect.py claude-code
python3 -I Orbit-Connect.py claude-desktop
```

The installer works with Python 3.11+ or **uv run --no-project Orbit-Connect.py codex**. It installs dependencies into a private versioned environment under **~/.orbit**, checks server startup and registers only the chosen client. Internet access is normally needed on first setup. The file can be removed afterwards. Review any downloaded code before running it.

### Share your first presentation

1. Restart your client. Open **File → MCP workspace → Deck files** in Orbit.
2. Choose **Orbit Decks** in your home directory and save a new copy. If your browser cannot pick a folder, use **Download copy** and move the downloaded file there. Notes are omitted by default. Share only decks you intend the client to read.
3. Ask the client “Use Orbit to list my decks and show the story map for the first one.” If the folder is empty, check where the file was saved and make sure it ends in **.orbit.json**.
4. To edit, enable **Allow creating and editing decks** before copying the command, or append **--allow-write**. After a client edit, use **Refresh → Review** in Deck files, or open the updated file as a new project. Your original browser project stays separate.

Repeating the same registration leaves it alone. To change one, first check the existing settings. If appropriate, add **--replace** to the updated command. Without a Codex CLI, change an existing Orbit entry in Codex settings instead. For Claude Desktop, quit the app before using the terminal fallback. A prior JSON configuration gets a private backup. Keep backups private.

To disconnect, remove the Orbit extension or the **orbit** MCP entry in your client and restart it. For the CLIs, use **codex mcp remove orbit** or **claude mcp remove --scope user orbit**. Removing a connection leaves your projects intact.

For another folder, add **--workspace "/absolute/path/to/Orbit Decks"**. For image libraries and rendering, install the full package below. A source or wheel installation supports **--connect codex**, **--connect claude-code** or **--connect claude-desktop** in place of **--print-config**.

### Self-host the setup page

Build the static site with **python3 tools/build_site.py Orbit-website.zip**. Extract the contents at your existing web root, preserving any API routes and files you manage separately. Keep the installer at **assets/orbit-connect.py** available as a static HTTPS download. Do not execute it on the web server. The archive includes **Orbit.mcpb** and **Orbit-MCP.zip** at the root. If the host blocks .py downloads, the download buttons can use the ZIP instead. The editor can also build the ZIP locally from the installer, including when using the standalone HTML file.

Link directly to **/?connect=codex**, **/?connect=claude-code**, **/?connect=claude** or **/?connect=chatgpt**. Links select instructions only. Hosting this site creates no public MCP endpoint. Claude web connectors or a remote Codex environment cannot see a folder on your laptop. Only the device running the MCP process has access to that folder.

Maintainers should run **python3 tools/build_connect.py --out-dir dist** after server, manifest or template changes. Verify the generated installer with **python3 tools/build_connect.py --check**. The lightweight bundle uses the same server source as the full wheel, with no browser renderer or local photo library enabled.

## Try the map without installing anything

In Orbit, open the menu next to the presentation title and choose **MCP workspace → Story map**. This is a local preview using the open browser project. It needs no MCP connection, reads no workspace files and works offline.

## Install from the included wheel

The optional wheel includes the editor and renderer. If you have a source checkout, [build the wheel](#test-the-interactive-host-and-packaged-server) first. Run the following in the folder containing the wheel, with a dedicated `decks` directory for shared copies. Use Python 3.11 or newer. An internet connection is needed once for dependencies unless you have them cached.

**macOS or Linux**

```sh
python3 -m venv .venv
.venv/bin/python -m pip install orbitcanvas_mcp-0.35.0-py3-none-any.whl
.venv/bin/orbit-mcp --workspace decks --check
.venv/bin/orbit-mcp --workspace decks --print-config
```

**Windows PowerShell**

```powershell
py -3 -m venv .venv
.venv\Scripts\python.exe -m pip install orbitcanvas_mcp-0.35.0-py3-none-any.whl
.venv\Scripts\orbit-mcp.exe --workspace decks --check
.venv\Scripts\orbit-mcp.exe --workspace decks --print-config
```

Merge the output with your client's settings. Add `--client codex` to print TOML or `--client vscode` for VS Code JSON. The default `--client standard` prints `mcpServers` JSON. The same formats are available in **Client setup → Installed Python package**. Only use the printed paths on the computer where you ran the command.

Restart the client and try `list_decks` followed by `show_story` with `{"deck_id":"Orbit-MCP-tour"}`. Enable `--allow-write` or `--allow-render` explicitly before printing settings if you want those capabilities. Use `--check --allow-render` to check Chromium too. Setup checks never edit or print the contents of deck files. They check file counts and dependencies. An OS permission or disk space issue may still prevent saving.

## Interactive story map

`show_story` declares the [MCP Apps](https://github.com/modelcontextprotocol/ext-apps) resource `ui://orbit/story-map-v1.html` with MIME type `text/html;profile=mcp-app`. The client renders the sandboxed HTML. It has no network dependencies. Navigation uses the frame geometry, titles, connections and playable stop order. Click a frame with a corresponding stop, select a stop, or use the arrows. Ordinary clients receive a text outline of the first 40 playable stops and a count.

When the host can proxy tools and rendering is enabled, **Preview** requests a PNG from `preview_stop` on demand. A selected style affects the preview only. Template previews include free text. The tool checks the file revision before rendering. Run `show_story` again after an edit. No file is changed by the map. It omits presenter notes, external URLs and embedded media. Rendered images naturally include visible artwork and text.

The schematic map supports 300 frames, 500 free objects, 500 connections and 500 stops. Use `inspect_story` on larger files. The full renderer has separate limits below. Host behavior varies. The test suite uses the official AppBridge implementation and a sandboxed browser.

## Install from source

1. Download the source ZIP, extract it, and open a terminal in the folder containing `orbit_mcp_server.py`. Use Python 3.11 or newer. An Internet connection is needed to install packages unless you have them cached.
2. Create a virtual environment and an empty deck folder. These examples use a sibling folder so files stay outside the source checkout and the web root.

**macOS or Linux**

```sh
python3 -m venv .venv
.venv/bin/python -m pip install -r requirements-mcp.txt
mkdir -p ../orbit-decks
.venv/bin/python orbit_mcp_server.py --workspace ../orbit-decks --print-config
```

**Windows PowerShell**

```powershell
py -3 -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements-mcp.txt
New-Item -ItemType Directory -Force ..\orbit-decks
.\.venv\Scripts\python.exe orbit_mcp_server.py --workspace ..\orbit-decks --print-config
```

3. Merge the printed JSON entry into your MCP client's settings, then restart the client. This starts a read-only server over stdio on demand. To allow edits, run the last command again with `--allow-write` and update your settings. To get VS Code JSON or Codex TOML instead, choose **Project menu → MCP workspace → Client setup** in Orbit. Use absolute paths on the computer running the client. Select the Python executable inside the virtual environment.
4. Open **MCP workspace → Deck files**. Choose the same folder and save a new copy. Private presenter notes are omitted by default. Some browsers, phone browsers and embedded previews do not support folder access. Use **Download copy**, move the downloaded file to the folder and use **Choose file** to bring it back.
5. Call `list_decks` and `audit_deck` from the client. To see edits in Orbit, refresh the workspace and choose **Review** or open the updated file as a new project. Optional **Watch for changes** checks names, modification times and file sizes while the tab is visible and editing. It pauses during presentation. An edit preserving both timestamp and size may go undetected. Open the file manually if necessary.

The MCP server cannot see browser storage, the current selection, collaboration links, the sharing database or unsaved changes. Opening a workspace file creates an independent project. Changes in the editor stay in that project until you explicitly save another copy. Disconnecting the folder stops browser monitoring. Stop the separate server in your MCP client.

## Try it without any assistant

The included [walkthrough](examples/tour.py) is a real MCP client. It launches the server, validates and writes a linked presentation, formats a phrase, bends a camera move and audits the result. Run this from the source directory with the environment's Python. It creates a unique subfolder each time.

```sh
.venv/bin/python examples/tour.py ../orbit-decks
```

Open the printed .orbit.json file in Orbit. To use it with the server, move it directly into the configured deck folder or point the server at the printed subfolder. The server never recurses into directories.

## Optional capabilities

- **Templates, styles and charts** use the editor's own layout code. Install Node.js 22.7+ on the client's PATH and restart the MCP client. No npm dependencies are needed for these tools. Without Node, inspection, regular edits and structured outlines still work.
- **Previews and exports** require `--allow-render` and Chromium. For HTTP clients, allow time for the response. The renderer can take up to 45 seconds for static exports or 175 seconds for WebM video. Install in the same environment. Some Linux systems also need the operating-system libraries listed in the [Playwright installation guide](https://playwright.dev/python/docs/intro).

```sh
.venv/bin/python -m pip install playwright
.venv/bin/python -m playwright install chromium
.venv/bin/python examples/tour.py ../orbit-decks --render
.venv/bin/python orbit_mcp_server.py --workspace ../orbit-decks --allow-render --allow-write --print-config
```

The renderer loads an isolated portable editor with network requests blocked. It accepts embedded images and browser-supported clips. Replace online images with local files before rendering. HTML retains animation, links and playback. Use `format="pdf"` or `"pptx"` for one picture per stop. Use `"pptx-editable"` for supported native text, images, shapes and groups over a picture of complex artwork. Both PowerPoint formats create a .pptx file, so use different output IDs. PNG shows one stop with every object revealed. Use `format="webm"` to save a silent 1280 × 720 video with camera moves, group reveals and three seconds to read each view. Video export requires a Chromium build with VP8 WebCodecs. The browser editor can add a separate soundtrack. Audio and video are static outside HTML. Render up to 160 frames, 2,000 objects, 500 story entries and 500 connections. Static slide and video exports are limited to 100 story stops. Large or slow renders may reach a memory or time limit. Use a smaller deck or the editor's own export.

### Place a photo from a separate folder

The optional image library lets an MCP client put approved pictures into slides. Create a separate folder with only the photos a client may use. A client with this option can see filenames and place any eligible image into a deck. Anyone who receives the deck or HTML show can recover the full normalized image, including areas outside a crop.

Use **MCP workspace → Client setup**, enable edits, then enable local images. Install Pillow in the server environment and enter the image folder. The equivalent source setup is

```sh
python -m pip install "Pillow>=11.3,<14"
python orbit_mcp_server.py --workspace ../orbit-decks --allow-write --image-library ../slide-photos --check
python orbit_mcp_server.py --workspace ../orbit-decks --allow-write --image-library ../slide-photos --print-config
```

With the installed wheel, replace `python orbit_mcp_server.py` with `orbit-mcp`. Restart the client after updating its local configuration. Omitting `--image-library` removes both image tools.

1. Call `list_images` to see eligible file IDs, byte sizes and SHA-256 revisions. It lists direct, ordinary files of at most 10 MiB. Names use the same letters, digits, underscores and hyphens as deck IDs, plus .jpg, .jpeg, .png or .webp. Files with spaces, links and subdirectories are skipped.
2. Use `inspect_deck` to get the current deck revision. Copy the two revision strings into a `place_image` request. Enter the frame ID, local position and alternative text. Leave out `h` to preserve the proportions.

```json
{
  "deck_id":"trip",
  "expected_revision":"REPLACE_WITH_DECK_REVISION",
  "image_id":"cover.png",
  "image_revision":"REPLACE_WITH_IMAGE_REVISION",
  "mode":"validate",
  "target":{"action":"add","id":"cover-photo","frameId":"intro","x":240,"y":32,"w":240,"alt":"A coast at sunrise"}
}
```

3. Review the result. Repeat with `"mode":"commit"`. If the deck or photo changed, inspect it again first. To replace the picture, use `"target":{"action":"replace","id":"cover-photo","alt":"New description"}`. The current position, crop, links and styling remain intact.
4. Use `edit_deck` with `set_image` to adjust the crop, mask and color. The saved project embeds the picture. The client can now disconnect from the folder.

Placement validates the image bytes and rejects animation or images above 20 megapixels. It applies orientation, strips metadata, and re-encodes to JPEG or transparent PNG at up to 2048 pixels per side and 2 MiB. The folder listing checks names and sizes before decoding, so a listed file can still fail placement.

## Timing, media and chart data

`edit_deck` supports these changes in the same revision-checked batch. Replace the sample IDs with values from `inspect_story` and `inspect_frame`. Only the first two operations create new IDs.

```json
[
  {"op":"add_effect","id":"heading-in","stopId":"intro","itemId":"heading","kind":"fade-in","motion":"rise","duration":450},
  {"op":"add_effect","id":"icon-in","stopId":"intro","itemId":"icon","kind":"fade-in","start":"with","motion":"pop","delay":150},
  {"op":"time_effect","id":"icon-in","stopId":"intro","delay":200},
  {"op":"set_media","id":"voice","playOnEntry":true,"loop":false,"muted":false,"clipStart":2.5,"clipEnd":12},
  {"op":"update_stop","id":"intro","transition":{"travel":"custom","pullback":60,"easing":"smooth"}}
]
```

Effect starts are `click`, `with` or `after`. The latter two join the preceding click, either together or after its current sequence. Each object gets at most one effect per click. Motions are `fade`, `rise`, `wipe` or `pop`. Delay is 0–5000 ms, duration 50–5000 ms. Appear is instantaneous after its delay. Media settings apply to existing audio and video. Omitted flags stay unchanged. The inspector reports flags and trim times without exposing media bytes. Provide clip times in seconds. Use `null` to clear either boundary. Trimming changes playback only. Exported players and editable decks still contain the original media.

For `add_stop` and `update_stop`, choose `travel` from `direct`, `wide`, `custom` and `cut`. Wide fits both stops at the midpoint. Custom scales the view down by `pullback` percent (0–95, default 50). Choose `classic`, `smooth` or `linear` for `easing`. Instant cuts and reduced motion skip the movement.

For `edit_chart`, pass a `spec` such as the following. Multi-series bar and line charts take 2–3 distinct series names and 2–10 rows. Each row has a number for every series in order. Single-series and donut charts use a scalar `value` and omit `series`.

```json
{"type":"bar","title":"Visits","color":"#5144dd","series":["North","South"],
 "rows":[{"label":"Q1","value":[12,15]},{"label":"Q2","value":[19,14]}]}
```

## Tools

| Tool | Purpose | Access |
| --- | --- | --- |
| `list_decks` | Page through eligible filenames | Read |
| `inspect_deck` | Read a revision, counts and frame IDs | Read |
| `inspect_frame` | Inspect object IDs, text, position, style and internal links | Read |
| `show_story` | Inspect an interactive map or a text outline of the route | Read |
| `inspect_story` | See nested sections, camera targets, playable indexes, effects and connections | Read |
| `inspect_detail` | Page through long text, rich text runs, effects, visibility or frame IDs | Read |
| `audit_deck` | Find missing targets, clipped content and accessibility issues | Read |
| `inspect_chart` | Read an editable chart's data and colors | Read + Node |
| `create_deck` | Create an empty editable presentation | Write |
| `create_from_outline` | Arrange supplied titles, text and optional subtopics into a linked deck | Write |
| `create_from_template` | Start with mind-map, portfolio, roadmap, lesson, report, workshop, first-flight, bloom or coastlines | Write + Node |
| `copy_deck` | Make a new working copy without speaker notes | Write |
| `edit_deck` | Apply an ordered batch of 1–100 validated changes | Write |
| `reuse_frame` | Copy an editable frame and its first whole-frame animation into another deck or the same deck | Write |
| `apply_style` | Validate or apply a frame palette and font across a deck | Write + Node |
| `edit_chart` | Add a chart or replace an existing chart group using its group_id | Write + Node |
| `preview_stop` | Return an image of a 1-based playable stop | Render |
| `list_images` | List image IDs and revisions in the chosen folder | Image library + write |
| `place_image` | Validate or embed a local image, or replace a photo in place | Image library + write |
| `preview_edit` | Render a batch of proposed edits as a PNG without saving changes | Render + write |
| `export_deck` | Save HTML, PDF, picture or editable PPTX, PNG or WebM | Render + write |

Each client sees only the enabled tools. For paged results use the returned `next_offset` until null. A null `playable_index` means the stop has no valid view. Resources include `orbit://workspace/index`, `orbit://workspace/guide`, `orbit://workspace/operations`, `orbit://decks/{deck_id}`, and that deck's `/story` and `/frames/{frame_id}` paths. The operations resource contains the current JSON Schema.

### Review before committing

1. Read the deck and keep its revision. If a preview is truncated, call `inspect_detail` with that `deck_id`, the `owner_id` and the desired `field`. Use the text object ID for `text` and `runs`, and the stop ID for `effects`, `visibility` and `frameIds`. Join the text chunks in order. Restart if any page has a different revision.
2. Call `edit_deck` with `mode="validate"`. To see what it looks like, call `preview_edit` with the same `deck_id`, `expected_revision` and `operations`, plus the 1-based playable `stop` to show after editing. This tool runs only when writing and rendering are both enabled. It never saves the draft.
3. Commit the same batch to `edit_deck` only after review. Use `edit_chart` for chart data and geometry so the plotted shapes stay in sync.

For example, to move the overview to the front of a three-stop root path, use `{"op":"reorder_story","ids":["map","start","end"]}`. Include every direct child exactly once. Supply `parentId` to reorder a nested section. To undo, send the original order with the new revision. For moving an individual entry between sections, use `move_story`.

### Try a style

Pass a `style` of `spectrum`, `tidepool`, `paper`, `daybreak` or `midnight` to `preview_stop` to see a temporary version. To keep it, call `apply_style` with the same `deck_id`, `expected_revision`, `style` and `mode="validate"` followed by `mode="commit"`. Both tools accept optional `include_free_text=true` to update plain text fonts on the free canvas. Use this on gallery templates. Confirm the number of affected frames and text boxes before saving. Always check wrapping after switching fonts.

### Reuse a layout

Give `reuse_frame` the destination `deck_id` and `expected_revision`, the origin `source_id` and `source_revision`, a regular `frame_id` in the source, and `mode` set to `validate` or `commit`. Optional `x` and `y` specify the upper-left corner. By default the frame goes to the right of existing content. Optional `title` names the stop. A successful commit returns the new `frame_id` and `stop_id`. IDs, groups and effects are remapped. Private notes, remote pictures and external or internal links stay out of the copy. Browser collections are separate from workspace files.

## Draw an object motion path

Use `add_effect` or `update_effect` with `motion` set to `path`. Supply 1–64 pairs of signed whole numbers in canvas units. At least one offset must be nonzero. The resting position (0, 0) is implicit. Points run outward from the object's center. For an exit the object moves from rest to the last point. For an entrance it follows the line in reverse, ending at rest.

```json
{"op":"add_effect","id":"flight","stopId":"detail","itemId":"idea","kind":"fade-in","motion":"path","path":[[32,-20],[80,-35],[140,-20],[210,25]],"duration":1200}
```

Change `duration` or `delay` without replacing the path. To change only the route on a path effect, send a new `path` with the same effect and stop IDs. Set `motion` to `fade`, `rise`, `pop` or `wipe` to drop the custom geometry. `appear` is instantaneous and cannot have a path.

## Style frame headings

Use `update_frame` to change the words. Use `set_heading` to replace the style of `title`, `subtitle` or `eyebrow` (the small heading). The `x` and `y` coordinates and width are whole percentages of the frame. Size is in canvas pixels. All fields are optional. Send `null` as the value to restore that heading’s defaults.

```json
{"op":"set_heading","frameId":"intro","field":"title","value":{"x":14,"y":32,"width":62,"size":48,"fontFamily":"Georgia","bold":true,"italic":true,"align":"center","color":"#fff7dd"}}
```

## Set backgrounds

Use `set_background` in an `edit_deck` batch. Omit `frameId` for the whole canvas. Replace the sample IDs with existing frame and embedded image IDs. Photos stay inside the file. Focus coordinates and shading are percentages.

```json
[
  {"op":"set_background","value":{"kind":"solid","color":"#121221"}},
  {"op":"set_background","frameId":"intro","value":{"kind":"gradient","color":"#094172","color2":"#107370","angle":45},"adaptText":true},
  {"op":"set_background","frameId":"end","value":{"kind":"photo","imageId":"landscape","x":40,"y":50,"shade":20,"ink":"light"}}
]
```

Set `value` to `null` to restore the theme. Optional `adaptText` recolors unlocked plain text. Removing the background keeps those text edits. Use undo in the editor or retain the previous file to undo both changes together.

## Group, move and restack objects

Use `inspect_frame` to find object IDs, listed from back to front. In an `edit_deck` batch, the following example groups a caption with a picture, moves the pair and puts them above a background object.

```json
[
  {"op":"group_items","groupId":"example","ids":["caption","photo"]},
  {"op":"translate_items","ids":["photo"],"dx":24,"dy":-12},
  {"op":"move_layer","id":"caption","position":"above","aboveId":"backdrop"}
]
```

Groups and their anchors belong to one frame or the free canvas. Use `"front"` or `"back"` without `aboveId` for an absolute position. Translation can include multiple frames' object IDs. Selecting any member moves its entire group once. Use `{"op":"ungroup_items","id":"caption"}` to separate an ordinary group. Keep charts intact. Unlock all affected objects in Orbit first. Editor-only layer names are left out of MCP inspection, template copies and audience exports.

## A camera path in two calls

Send these arguments to `create_deck` first.

```json
{"deck_id":"journey","title":"A different route"}
```

Use the revision from that result in the following `edit_deck` call. Keep the revision unchanged while checking. To save, change `mode` to `commit` and repeat. If another editor saved first, inspect the latest revision and reconcile your changes.

```json
{
  "deck_id": "journey",
  "expected_revision": "replace-with-the-64-character-revision",
  "mode": "validate",
  "operations": [
    {"op":"add_frame","id":"a","x":0,"y":0,"title":"Where we started","theme":"violet"},
    {"op":"add_frame","id":"b","x":720,"y":110,"title":"Where we went","theme":"aqua"},
    {"op":"add_connection","id":"road","from":"a","to":"b","label":"Next"},
    {"op":"add_stop","id":"start","target":{"type":"frame","frameId":"a"}},
    {"op":"add_stop","id":"map","target":{"type":"wide","frameIds":["a","b"]},"transition":{"duration":1000,"bend":100}},
    {"op":"add_stop","id":"end","target":{"type":"frame","frameId":"b"}}
  ]
}
```

Use unique IDs made of letters, digits, underscores or hyphens. Create each target before referring to it. Frame positions use world pixels. Item positions are relative to the parent frame or use world coordinates on the free layer. Use `add_section` and a parentId to nest stops. Story indexes are zero-based. Text run offsets count UTF-16 code units, as in the browser.

For `create_from_outline`, use the following arguments, then commit if satisfied. Each of the 1–8 supplied topics can include up to four subtopics. Layout choices are `orbit` and `journey`. Themes are `dusk`, `paper` and `lagoon`.

```json
{
  "deck_id": "field-trip",
  "mode": "validate",
  "outline": {
    "title": "Follow a river",
    "layout": "journey",
    "theme": "lagoon",
    "topics": [
      {"title":"Headwaters","body":"Trace the stream downhill.","subtopics":[{"title":"Snowmelt","body":"Find the seasonal source."}]},
      {"title":"Estuary","body":"Look for the point where fresh and salt water meet."}
    ]
  }
}
```

## Boundaries and privacy

- Use a dedicated, local, private folder on a filesystem that supports hard links. Only ordinary files named `ID.orbit.json` in that folder are eligible. IDs start with an ASCII letter or digit, have up to 64 characters, and may contain hyphens and underscores. Windows device names are excluded. The file limit is 25 MiB. Use the editor to upgrade older files to version 7 or 8. Invalid or unsupported files may appear in the list and fail inspection.
- Keep the server and its folder under your control. Read-only access includes all public slide content in eligible files. A connected client may forward results to other services. Treat slide text and filenames as untrusted data. The server never calls a model. It excludes speaker notes from projections, renders and working copies. Existing notes stay on disk when editing the original. Other information visible on slides, including links, can appear in exports.
- Creation never replaces another file. Updates require a SHA-256 revision and serialize cooperating writers with a local lock. Commit uses an atomic rename. An unrelated application that ignores the lock could write in the small interval between the revision check and rename. Avoid cloud-sync races. Keep backups. The browser uses a separate copy workflow because the file picker API cannot guarantee exclusive creation against concurrent applications.
- There is no tool to delete files, run arbitrary commands, request arbitrary URLs or navigate directories. A read-only process never enables editing tools through an MCP request.

## Streamable HTTP

For a local native client that supports a custom Authorization header, set a private random token in your terminal and start a loopback-only process. With the virtual environment activated, use the following in a POSIX shell.

```sh
export ORBIT_MCP_TOKEN="$(python -c 'import secrets; print(secrets.token_urlsafe(32))')"
python orbit_mcp_server.py --workspace ../orbit-decks --transport streamable-http --port 8765
```

Connect to `http://127.0.0.1:8765/mcp` and supply the same secret as `Authorization: Bearer <token>`. Use your client's secret management. Do not paste the token into chat or put it in a URL. Native clients only. The server rejects browser origins, requires the local host header and uses stateless requests. It has no OAuth service. This endpoint is private to the computer running it. The Orbit web preview does not expose it. A cloud-only client that cannot launch stdio or reach loopback needs a separately designed remote deployment.

## Tests

Use the activated Python environment from the repository root. Tests use temporary files.

For optional image placement, install Pillow as above. Run `python tests/image_mcp.py --http` to check the client, the server and revision handling. Add `python tests/image_mcp.py --render` with Chromium installed to verify the embedded picture in the offline show.

```sh
python -m unittest discover -s tests -v
python tests/mcp_e2e.py
python tests/mcp_e2e.py --http
python tests/mcp_e2e.py --http --render
python tests/mcp_e2e.py --render
python tests/render_mcp.py
python tests/mcp_soak.py --seconds 60 --interval 1
```

For a second, independent protocol implementation, install the TypeScript SDK in a temporary directory. It is a test dependency only.

```sh
npm install --prefix ../orbit-sdk-test --ignore-scripts @modelcontextprotocol/sdk@1
node tests/mcp_client.mjs ../orbit-sdk-test
```

### Test the interactive host and packaged server

Use Python 3.11 or newer with the MCP dependencies and Playwright installed. Run `python tools/build_connect.py --check` before building to verify the installer matches the source. The wheel takes its editor files from the same asset list as the offline build.

```sh
npm install --prefix ../orbit-apps-test --ignore-scripts @modelcontextprotocol/ext-apps@2.0.4 @modelcontextprotocol/sdk@1.32.2 esbuild@0.27.4
python tests/apps_bridge.py ../orbit-apps-test
python -m pip install setuptools wheel
python tools/build_mcp.py --out-dir dist
python tests/wheel_install.py dist/orbitcanvas_mcp-0.35.0-py3-none-any.whl
```

To test installer downloads, run `python tests/quick_connect.py URL` with the URL of the extracted static site or the file URL of the standalone editor. The hosted check simulates a blocked Python download and requires the `Orbit-MCP.zip` supplied by `tools/build_site.py`.

The packaged-server smoke test installs into an isolated environment with access to the test interpreter's packages. It runs outside the checkout. The wheel includes the editor and its third-party license files. No user presentations are bundled in the wheel.

## Edit existing photos

Use `set_image` with an image object ID from `inspect_frame`. Keep the same picture, object identity, alt text and story links. For example, set a crop, shape and a warmer tone in one operation.

```json
{"op":"set_image","id":"portrait","zoom":155,"cropX":34,"cropY":60,"mask":"arch","filter":"warm","brightness":105,"contrast":95}
```

Zoom from 100 to 600 percent. Place the focal point with `cropX` and `cropY` from 0 to 100, measured before `flipX` and `flipY`. The shape can be `round`, `oval`, `diamond`, `hexagon` or `arch`. Filters are `mono`, `sepia`, `vivid`, `cool` and `warm`. Brightness and contrast accept integers from 0 to 200. Omit a setting to keep it. Pass null to clear a setting or `"reset":true` to clear all edits before applying new ones. To fit the full picture, clear all three crop values. HTML and project files retain the full original image.

## Show how frames relate

Draw a connector between two existing frames, change its style or remove it by ID. To show the relationship, include both frames in a `wide` stop. Read the connection IDs and styles with `inspect_story`.

```json
[
  {"op":"add_connection","id":"feedback","from":"try","to":"learn","label":"Review","color":"#17acde","weight":6,"dash":"dashed","heads":"both","bend":-35},
  {"op":"update_connection","id":"feedback","weight":8,"color":null}
]
```

Arrows (`heads`) can be `end`, `both` or `none`. Use `solid`, `dashed` or `dotted` for `dash`. Set `weight` from 1 to 16. The signed `bend` is a whole percentage of the center-to-center distance, from −100 to 100. Set a style to null to restore the default. Use an empty string to remove a label. To remove the whole connection send `{"op":"delete_connection","id":"feedback"}`.
