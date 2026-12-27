[Orbit](../README.md) / [Guides](README.md)

# Story paths and presenting

A **frame** holds artwork. A **stop** visits a frame, object, region or overview. A **route** puts stops in order. You can show a different route to each audience while editing just one set of frames.

## Move between two details

1. Choose **Canvas**. Place two objects apart, for example Earth and the Moon. In a new free canvas project the first object also adds an overview.
2. Choose **Add camera stop** and drag a box around Earth. Alternatively, pan and zoom first, then choose **Add camera stop → Use view**. Choose **Save region**.
3. Repeat for the Moon. Select the Moon stop in the story path. The destination controls the move from the previous stop.
4. Set **Travel** to **Direct**. Try **Time (ms)** of 1500 for a 1.5-second move. Adjust **Bend** and choose **Preview move**. Use **Present** to check the full sequence.

A saved region keeps its position when objects move. To follow one object, select it and choose **Zoom stop**. In **Slides**, a region or object stop shows a **Camera preview**. Choose **Edit on canvas** to change its contents. You can [insert a slide between two stops](editing.md#combine-slides-and-camera-stops) in the same route.

## Plan a route

- Use **Add stop** in **Canvas** to visit a frame again, focus on one object or return to the whole canvas. Use **Change target** to retarget an existing stop.
- Drag stops in **Story path** or use **Move earlier** and **Move later** in the inspector. Create a **Section** from **Add stop**, select it to add stops inside it, or use the **Section** field to move existing stops and sections. Story order is independent of canvas stacking.
- Choose **Routes** above **Story path** to copy visits or start an empty route. Routes share artwork and keep separate order, jumps, notes, timing, poses and reveals. Delete a stop to remove just that visit. Deleting its frame affects every route. **Routes → Print / PDF** prints the active talk.
- In **Canvas**, use **Path** to set playback order within a section. Tap frames or story stops and drag the diamond on an incoming line to bend the move.
- Choose **Zoom-out step** to select several frames for one wide view. Tap at least two frames and choose **Save step**. Change the step's title, position, or included frames in the inspector.
- Use **Connect frames** to draw a relationship. Select the starting frame and then the destination. Select the line to label it or reverse its arrow. Use **Arrow** in the toolbar for an arrow shape inside a frame, with color, size, and direction in the inspector.
- In either view, choose **Storyboard** or press **B**. Compare each stop on arrival and after the reveals. Drag stops to rearrange them, move them to another section or repeat a visit with its own cues. Apply the whole edit at once.
- Select a story stop and choose **Travel → Zoom out to fit both** to show where it sits relative to the preceding stop. Use an instant cut to skip motion. Select a video or sound clip and trim its playback times without changing the source file.
- Try **First flight** at [127.0.0.1:3000/?demo=first-flight](http://127.0.0.1:3000/?demo=first-flight) when running the editor. Choose **Templates → First flight → Use** to open an editable copy. Generate the same example with `node examples/flightpath.mjs > flightpath.orbit`.

## Animate and rehearse

- Open **Animate** for a story stop, choose an object, and add an **Appear**, **Fade in**, or **Fade out** effect. Set starting visibility and reorder effects. Choose **Preview animations** to try them. Next and Previous step through groups of effects before moving the camera.
- Select an object and choose **Animate → Fade in → Add effect → Draw path**. Draw a curve, tap for a straight line or try a loop. Choose **Edit points** to refine it with the keyboard or by dragging individual dots. The object can arrive or leave along your path in Present, HTML and video.
- Select several objects and open **Animate**. Play them together or open **Timing** to stagger their entrances. Preview fades, rises, wipes and pops. Rewind or skip a group in one press.
- Choose **File → Check presentation** before a talk. Open a result to fix clipped text, review offline media, find broken jumps and inspect stops the player would skip.
- Under **Presenter**, set a time budget, pause or restart the timer and open **Timing by stop**. Review the previous run with the same stop list or export a local CSV. The projector stays on your current view while you browse.

## During the talk

- Choose **Present**. Use the arrow keys to advance and the map button to jump to any frame from the overview. Press **Esc** to return to the editor. Orbit respects the browser’s reduced-motion preference.
- Open **Presenter → Open audience window**. Move that window to a second display on the same computer. Allow pop-ups if necessary. Keep your notes and next cue on the presenter display.
- Before leaving the talk, choose **Presenter → Review recap**. Uncheck any stop titles you want to omit, then download the list as plain text. The list clears when you exit Present.
- Press **G** or tap the counter to preview destinations by title, section or number. Jump to a specific reveal and choose **Return** during the talk to resume at the previous reveal. Type a number and press **Enter** to skip directly there.
- After leaving Present, choose **File → Resume** or press **Shift + P** to return to the last stop and reveal with audio paused. A local deck can remember each route’s position across reloads in the same tab. **Present** starts fresh.
- The map button shows all frames at any time. The path button shows or hides the dotted story path. Labeled frame connections are visible in the overview and in zoom-out steps that include both endpoints.
- In Present or offline HTML, use **P** to draw temporary ink, **L** for a laser pointer, **S** for a spotlight and **B** to blank the screen. **Esc** clears a tool. Open an unlisted frame from a wide view, then return to the same reveal with Next.
- In **Present**, zoom with the magnifier, wheel or pinch. Select **+ Save view** to remember a camera position. Exit Present to insert the new regions after their original stops. Undo once to remove the set.
- During a talk, wheel or pinch to zoom. You can also press **E** or use the magnifier, tap to enlarge a detail and drag to pan. **Back to story** or **Esc** restores the same view and animation step. This works in the audience window and exported HTML too.
- On phones, pinch to zoom and swipe to present. The player and downloaded HTML support timed steps, looping and full screen where available. Autoplay pauses on manual navigation or embedded playback.
- Choose **Help** in the top bar for a plain-language guide to the editor, story, animations, presentation controls, and file handling.

Before sharing a file, check [what each export includes](export.md).
