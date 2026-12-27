[Orbit](../README.md) / [Guides](README.md)

# Saving and recovery

Orbit saves your work in the browser profile and site where you opened the editor. Opening the same address on a second device opens that device’s library. Use **File → Deck library** to create, switch, rename or duplicate projects.

## Keep a backup

Choose **File → Save a copy (.orbit)** or press **Ctrl/⌘ + S**. The download includes every route, private speaker notes, original embedded media and any linked picture URLs. For a copy without speaker notes, choose an [audience export](export.md).

Save a file before switching browsers, moving a standalone editor or clearing site data. On the other device choose **File → Import .orbit**. Each import creates an independent project in the library. Version history, folders and favorites stay with the original library.

### Large backups

If an older Orbit release refused a backup over 25 MiB, keep the original file. In this beta, choose **File → Import .orbit**, select the file and confirm the size warning only if you trust its source. Canceling leaves the open project untouched. Use a desktop browser with enough free memory and storage.

Duplicating frames or opening an older project can take a deck over 25 MiB. **Save a copy (.orbit)** still includes all embedded media, notes and routes. Verify the download in a fresh browser profile with this version before clearing the original. If you also need a smaller copy, open the backup as a separate project and replace large images there.

## Work offline

- For a **standalone editor**, run `python3 tools/portable.py Orbit.html` and open the file in a current Chromium browser. It includes the editor, Help and export tools. Storage for file URLs can depend on the browser and the file path.
- For a **static site** on HTTPS or localhost, open **File** and wait for **Ready offline** before disconnecting. Reopen the same URL in the same browser. To finish an update, close all Orbit tabs and reopen the editor.

The offline cache contains the app, Help, presenter window and export tools. The cache excludes [linked pictures](editing.md#linked-pictures), which Orbit blocks by default. Use **File → Check presentation** and replace these pictures with local files before a talk. Remote [AI providers](ai.md) and initial model downloads require a connection.

## Recover unsaved edits

**Editing…** marks a text draft. **Draft saved locally** means the browser saved the current text while the field was still focused. Leave the field to finish the edit. Press Escape in inline canvas text to restore the previous value. Wait for **Saved locally** before closing the editor. A crash can lose text entered after the last checkpoint.

- After a reload, Orbit tries to restore an interrupted save in the original library. If it finds a newer edit, look for a separate recovered copy in **Deck library**.
- If two tabs edit the same project, a stale tab may show **Tab conflict**. Choose **Recover → Save as copy** to keep both versions. If another tab moved the project to Trash, this keeps your edits separate and leaves the original in Trash. Recover your draft before permanently deleting the original.
- If you see **Storage full**, download the unsaved deck under **Recover** or choose **Download backup** before reloading.
- The library uses IndexedDB. If unavailable, Orbit falls back to one deck in local storage when possible. Always download a backup before replacing that deck. When the library returns, choose **Save as separate deck** to keep the fallback edits alongside your existing projects. If you close the offer, reopen **File → Deck library** to find it again.

## Reopen an earlier version

Under **File → Version history**, name a checkpoint and choose **Save version**. Later, choose **Open as copy** to recover a version in a separate deck. You can also download that version as an editable file, including its notes and original media.

Orbit can save the state before an edit up to once every five minutes. It keeps up to 12 automatic versions and 48 MiB of automatic history per deck. When an edit runs out of storage, Orbit may reclaim that deck’s automatic history. It preserves named versions during this cleanup. Browser storage can still be cleared or evicted. Keep important versions as files on disk.

## Restore or permanently delete a project

Open **File → Deck library** and move a deck to **Trash**. It keeps its versions while in Trash.

- To return a project to the library, open **Trash** and choose **Restore**.
- To remove a project, choose **Delete permanently** in Trash. Check the title before confirming. This removes the project and all its named and automatic versions from this library. You cannot undo the deletion.

Separate copies, downloaded files, items saved to **My collection** and [AI prompt history](ai.md#prompt-history) remain independent. Orbit can also retain legacy browser saves after importing them into the library. Before clearing all site data in your browser, back up every project you want to keep.
