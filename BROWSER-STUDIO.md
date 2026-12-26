# Orbit Browser Studio

Orbit keeps a presentation in the browser. A **frame** holds artwork. A **stop** is one visit to a frame, object, region or overview. A **route** is an ordered set of visits. Two routes can show the same chart with different speaking notes, motion and reveals.

## Create slides with Orbit AI

Choose **AI** in the top bar or **File → Orbit AI**. Pick a provider, then **Create slides**. Describe the audience, topic and takeaway. Choose the length and language, and paste two columns under **Add chart data** if you have figures. Only your supplied values can populate a chart.

Click a title in the outline to inspect its slide. Review the facts, choose a theme and adjust artwork, key points, speaker notes or camera moves. **Preview slides** opens the chapter planner. Check the names and links, then apply the layout or go **Back to design**. The resulting charts, text and artwork are editable.

Use **Rewrite** for a selected heading or text box and **Shorter talk** to propose a route from chosen frame titles. **Ask Orbit** suggests matching Help topics offline as you type. You can open a suggestion without generating a response. Qwen uses the English Help text. Other models can explain the steps in the selected language. Check [provider setup and requirements](README.md#orbit-ai) before connecting.

## Try an interrupted talk

1. On a first visit choose **Try a talk**. Open a topic and return to the overview. The trial leaves your own presentation intact.
2. From **File**, paste an outline or insert a PowerPoint deck. Group the slides into chapters, pick a row, timeline or map, and apply. The chapter operation has one undo step.
3. Use **Slides** for one frame, **Map** to arrange relationships, and **Storyboard** to compare arrival and reveal states. Double-click a heading on the canvas to edit its text. Use **Change layout** to preview a design across a selection. Review unmatched, grouped and locked artwork before applying.
4. The gallery includes **Chart** with editable example data and **Closing** with a discussion prompt. Open **Chart** and paste quarterly figures. Make a linked chart from a table. Correct a value in the table and check the second view. A separate copy has its own data.
5. In **Stop**, choose **Linked visit**. In **Animate**, choose **Move for this visit** to give a shared object a new position, scale, rotation or opacity. Choose **Independent frame** for artwork that must no longer change together.
6. Under **Routes**, copy Briefing to Workshop. Give it a different order and speaking notes. **Print / PDF** uses the active route. A project backup contains all routes.
7. Open **Check** and review the audience preview. Present, reveal an object, open the overview and jump elsewhere. **Return** resumes the interrupted stop and reveal. **Previous** follows the route. Nested detours return one level at a time.
8. Press Escape, then **Shift + P** or choose **Resume** in the story panel or File menu. The local library remembers each route's stop, reveal and Return path across reloads in this tab when session storage works. Audio stays paused. If the story changed, check the suggested stop and restart its effects. Present always starts fresh.

## Choose what leaves the browser

| Destination | What recipients receive |
|---|---|
| On this device | The first use may download model files. Prompts stay in your browser. Edits you apply to a shared deck sync normally. |
| OpenRouter | Browse models requests the public list. During generation, OpenRouter and its selected provider receive your input and task instructions, including any supplied chart data, selected talk titles or Help reference for that task. |
| Custom provider | The confirmed server receives the same task inputs and any required key. Use a trusted endpoint. Forget the connection or reload to clear the key from this tab. |
| Manual ChatGPT | Orbit prepares a prompt for your review. You decide what to copy into ChatGPT and what to paste back. |
| Project JSON | Editable presentation with every route, notes, original assets and source chart data. Treat as private. |
| Offline presentation | Interactive canvas with motion and links. Includes off-route artwork and original media. Cropping or trimming leaves source material recoverable. |
| Sanitized audience | Selected views and reveals rendered to 1280 × 720 pictures. Approved clips are re-encoded as WAV or silent WebM. Replace or omit unsupported files. This format sacrifices camera travel, hyperlinks and text selection. Check the visible pixels yourself. |
| Video | A WebM recording with timed camera moves, linked object transforms and reveals. Embedded videos become stills. The optional soundtrack comes from a local file. |
| Reading view | Script-free outline, headings, descriptions, links and visible chart cells. No camera movement. |
| PDF | Rendered views with a tagged, selectable text layer, links and bookmarks. Inspect reading order, descriptions, substitutions and clipping with your actual content. |
| Editable PowerPoint | Supported native text, pictures and shapes. Review each conversion decision. Complex content can become a picture. A linked table and chart do not remain linked in PowerPoint. |
| Fixed publication | A hosted version of the active story and shared canvas. Subsequent local edits do not change it. Original media can still be recovered. |
| Shared working deck | A separate hosted project. The local original stays separate. Owners and editors have access to notes. Preserve the private owner link outside the browser for recovery. |
| Reviewer link | Public content and discussions on a working deck. Reviewers can comment and resolve discussions. They cannot edit the deck or read speaker notes. Keep private information out of comments. |
| Audience vote | Only the labels the presenter selects for the poll. Anyone with the code can vote. The in-memory poll expires and the speaker confirms the next stop. |

An item can be visible in an overview even when its stop belongs to a different route. Review every exported view. Use the sanitized option for a limited visual handout. Never put secrets into visible labels, descriptions, slide content or filenames intended for distribution.

## Work together

For review, open the hosted working deck and issue a reviewer link. Comment on a stop, heading or object. The presence indicator counts recently active sessions by role. If two people edit the same field, compare the local and shared values in the conflict dialog. Save both backup downloads before closing the tab. When the routes themselves diverge, review the whole route change together to keep jumps and visits consistent.

For a live meeting, choose **Present → Presenter → Audience vote & recap**. Pick two to six choices, review the labels and open the poll. Participants use the join page and code. Voting pauses after a lost connection. Continue the talk locally and confirm any jump yourself. The vote is informal and scoped to a tab. Before exiting Present, choose **Review recap** and remove any titles you do not want in the text download.

## Packaging

The standalone HTML opens directly in a modern browser. Save a JSON backup before moving the file or changing browser profiles. The static website runs over HTTPS or localhost. Before going offline, check the project menu and run **Check** on the presentation. Rehearse embedded clips, fonts and speaker displays on the actual device. A cached app cannot guarantee external images, links, automatic playback or codec support. An update waits until existing editor tabs close.

For a local team preview, extract the preview ZIP and read **Orbit/START.txt**. The project includes a loopback development server with optional SQLite storage. Use a separate profile per participant for local testing. Sharing requires the corresponding API. Keep owner links and databases private.

From a source checkout, rebuild all three packages with the standard library.

```sh
python3 tools/build_connect.py
python3 tools/build_connect.py --check
python3 portable.py ../Orbit-Studio.html
python3 tools/build_site.py ../Orbit-browser-site.zip
python3 tools/build_preview.py ../Orbit-team-preview.zip
```

The project format retains version 8 with optional fields. Earlier Orbit builds can discard new fields when saving. Keep the original file and use the same Studio build across collaborators. Test upgrades on a separate database copy before changing a shared service.

## Verification

See [meeting fixtures](tests/MEETING_QA.md) for presenter and audience comparisons, [PowerPoint exchange](tests/EXCHANGE.md) for the supported subset, and [scale testing](tests/SCALE.md) for measurements and their limits. The practice kit in `tests/pilot.py` combines an original editor, the candidate editor, two ten-slide decks and a facilitator notebook. It uses no remote analytics. Open **Start.html** in the extracted kit. Use a fresh browser profile for each participant and build. The follow-up is consented self-report. Missing responses remain unknown.

Automation cannot establish user-study results. Check the exported deck in PowerPoint for the web, verify actual screen reader speech and clipboard use, rehearse on physical Safari and pen devices, and collect consented pilot outcomes separately.
