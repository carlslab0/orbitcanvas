[Orbit](../README.md) / [Guides](README.md)

# Save, recover and share

## Offline editing

For a standalone editor, run `python3 tools/portable.py Orbit.html` and open the resulting file in a current Chromium browser. It includes the editor, Help and the export tools. Back up work as editable `.orbit` files. Browser storage for file URLs can depend on the browser and file path.

On HTTPS or localhost, open **File** and wait for **Ready offline** before disconnecting. The service worker caches the application shell, Help, presenter and export dependencies. Hosted copies, API responses and remote images are excluded. Increment the cache version in web/offline.js whenever publishing changed assets.

## Local projects and recovery

**Editing…** marks a text draft. **Draft saved locally** means the local editor saved the current text in this browser while the field was still focused. Leave the field to finish the edit. Press Escape in inline canvas text to restore the previous value. A reload or background switch also finishes the active draft. Text entered after the last checkpoint can still be lost in a crash. If **Storage full** or **Tab conflict** appears, choose **Recover** to download the unsaved deck or save a separate copy. Editable backups include private notes.

Choose **File → Version history** to name a checkpoint, download its `.orbit` file or reopen it as an independent copy. The browser library stores versions separately from the deck. Sharing the current deck or exporting a player excludes version history. Downloads of editable versions include their own notes and original media.

While editing, Orbit keeps the pre-edit state up to once per five minutes. Automatic history is bounded to 12 versions and 48 MiB per deck. When an edit runs out of storage, Orbit may reclaim that deck’s automatic history to make room. Manual versions remain until removed or browser storage is cleared or evicted. Keep important versions as files on disk. This feature requires IndexedDB and is available for local decks.

Choose **File → Deck library** for new projects, switching, renaming, duplication and trash recovery. Each browser stores decks and embedded images in IndexedDB. Orbit imports the previous browser save once, keeping the old localStorage keys intact. Two tabs editing the same local project can diverge. In the stale tab use **Recover → Save as copy**. When IndexedDB is unavailable the editor falls back to one localStorage deck. Download `.orbit` backups before clearing site data.

## Optional sharing server

To enable optional collaboration, choose a private database location outside the project. For example, run the following from the project directory.

```sh
mkdir -p ../orbit-private
python3 serve.py --db ../orbit-private/decks.sqlite3
```

For a network deployment, use an HTTPS reverse proxy with site-level access controls, request limits, and backups for the SQLite file. Anyone who can reach the sharing service can create a hosted copy. Keep the database and its directory private. The bundled Python server is intended for development and trusted deployments.

1. Choose **Share**. **Fixed publication** uploads the public canvas and active story without notes or comments. Copy the viewer link. Publish again for a new version. **Shared working deck** uploads an editable copy including all routes and notes. As owner, open **Share** in the shared editor to manage invitations, revoke links or delete the hosted deck. Owners and editors can edit the deck, see private notes and switch the active route for everyone. Viewers and reviewers see the active story and shared canvas, including off-route artwork. Neither role can edit the deck or read notes. Reviewers can also read, post and resolve comments on stops, frames, headings and objects. **Active tabs** counts working owner, editor and reviewer sessions seen in the past 20 seconds. Anyone with an invitation and site access receives its role. Display names on comments are self-reported.
2. Both options retain original media and links to external pictures. Replace sensitive assets before sharing. Local edits never update either copy. The deck library pairs each original with its hosted copies and shows the local revision they came from. Viewer tabs show the current hosted revision. Use **Download private owner link** to save access outside this browser. Keep the file private and open its URL to recover ownership. The database only stores token digests.
3. Invitations remain valid until revoked. Sessions expire after 24 hours. The server authorizes each poll and write. Revoke a link to end future access. This cannot erase previously downloaded content.
4. Keep the shared tab open until Synced appears. Edits retry after reconnection. A revision check and three-way merge combine separate changes. When edits collide, syncing pauses. Open **Share**, compare values, choose **Keep mine** or **Keep shared** for each field and select **Apply choices**. Concurrent route switches are resolved with visits and internal links as one change. Download either original from Share before closing or reloading this tab. Both files include private notes. Undo history resets when another user's edits are applied.
