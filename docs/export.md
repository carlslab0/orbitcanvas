[Orbit](../README.md) / [Guides](README.md)

# Export a presentation

For an editable backup, use **File → Save a copy (.orbit)**. It includes your notes and any linked picture URLs. For an audience, open **Export** and choose a delivery format.

| Goal | Format |
| --- | --- |
| Keep interactive camera moves and reveals | Offline presentation |
| Share selected views as flattened images | Sanitized audience |
| Provide a keyboard-friendly document | Reading view or PDF document |
| Continue editing in PowerPoint | Editable PowerPoint |
| Record a timed run | Video |

Choose **Export → Video** to render an HD WebM in a browser with VP8 WebCodecs support. Camera moves and reveals use the deck’s timings. Choose how many seconds to hold each view. Audio and video objects are represented by their posters. A single optional soundtrack (up to 50 MB for a film up to ten minutes) runs from the beginning and is trimmed or padded to fit. This file is used only for the current export. For live clips and interactive navigation, use **Offline presentation**. Long video exports can use several GiB of memory. Select smaller ranges of stops on devices with limited memory. Compressed video and audio packets are capped at 512 MiB. Some Chromium players can report up to 7 ms of additional playback time for Opus soundtracks.

Write notes in the Stop tab. Open Present and select Presenter to see the timer, notes, next cue and separate audience window. Only share the audience window. Choose **Export** or **File → Export options** to preview a download. Select the route you want before exporting. Review wide views for artwork from other routes.

- Use **Offline presentation** for motion, interactive links and embedded media. The File menu labels this **Original media · no speaker notes**. The player follows the active route and includes the full canvas and the original embedded media. It uses placeholders for blocked [linked pictures](editing.md#linked-pictures). Recipients can recover parts hidden by crops, masks and playback ranges. Check any warning about original files and replace sensitive images, background photos or clips before downloading.
- Choose **Sanitized audience** for an offline handout of selected views and reveals rendered as pictures. Review each picture and opt in to individual trimmed clips as WAV audio or silent WebM video. This format omits camera travel, hyperlinks and selectable text.
- Choose **Reading view** for script-free HTML with an outline and native keyboard links. This handout uses visible chart cells and authored descriptions, with no embedded media. Add Alt text to images and labels to clips before export.
- Pick **PDF document** for fixed-layout pages with selectable text, reading order tags, bookmarks and links. Text inside pictures stays in the image. Pick **PowerPoint slides** for pictures of the finished views. Select **Editable PowerPoint** to keep supported text, pictures, shapes and contiguous groups editable. Complex artwork stays in a picture. Check fonts and wrapping in the destination app.
- In any of these static documents, save all stops, one stop or a list like `4, 1-3`. Turn on **Add a slide for each reveal** to include the starting view and each subsequent change.
- Use **PNG image** for a single moment in HD, Full HD or 4K. Use the preview arrows to choose a stop and the moment menu to capture a reveal.

In **Export**, pick individual stops and reveal steps for the PDF or PowerPoint. Use editable PowerPoint for common shapes, text and photos. Complex artwork can be flattened. Save PNG images up to 4K.

Third-party licenses cover the [export libraries](../web/assets/EXPORT-LICENSES.txt) and [PDF tools](../web/assets/media-LICENSE.txt).
