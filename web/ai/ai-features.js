// Public product knowledge only. Each entry is [title, instructions, search
// aliases, optional navigation button]. No deck, credentials or model output
// can supply a command. Keep in step with Help, Finder and editor controls.
const notesExport = 'Sharing a presentation with private notes';
const topics = {
  start: [
    ['Get started', 'Choose File → New presentation. Free canvas opens an empty workspace. Slides starts with a blank 16∶9 slide and one stop. Both views edit the same project. Import opens an Orbit or PowerPoint file. Try a talk explores The 15-minute city. File → Language switches the editor between English, Deutsch and System.', 'beginner tutorial first steps starting from scratch welcome blank slides interface language German Deutsch Sprache Englisch new presentation new deck new project neue Präsentation Einstieg'],
    ['Templates', 'Preview the path with arrows, then Use this template. Try Mind map, Portfolio, Roadmap, Lesson, Report or Workshop. First flight demonstrates reveals, Bloom shows curved motion, Coastlines teaches drawing and Water cycle follows a puddle.', 'starter example design gallery sample tour', 'templates'],
    ['Find tools and content', 'Press / outside text or use the magnifier by zoom. Search Tools or This deck for a frame, object or stop. Browse with arrows and Enter. Speaker notes are excluded.', 'search finder magnifying glass command palette locate', 'find-tools'],
    ['Help', 'Open Help in the editor for step-by-step guides. On phones the arrow beside the deck name opens File. Story and Edit toggle the story panel and Inspector.', 'support manual instructions mobile phone missing panel inspector', 'find-tools'],
  ],
  ai: [
    ['Orbit AI', 'Choose AI in the top bar or File → Orbit AI. On this device is selected on a fresh page. Use Change provider for OpenRouter or Custom provider. For drafts and questions pick English, German, Spanish, French or Japanese. Revise deck has a separate translation list. Check facts before applying.', 'artificial intelligence assistant ask orbit generate tools ai settings'],
    ['Change provider', 'Open AI → Change provider. Pick On this device, OpenRouter or Custom provider. Orbit remembers your choice while this page stays open. Reloading resets it to On this device. Switching providers sends no prompt. For manual ChatGPT use, open the menu with OpenRouter selected.', 'switch providers choose local default cloud where should ai run'],
    ['Manual ChatGPT', 'In AI → Change provider with OpenRouter selected, check Use ChatGPT by copy and paste instead. Choose Prepare prompt, review it and copy it into ChatGPT. Paste the reply into Orbit and choose Review response. No API connection is needed. Image generation requires OpenRouter.', 'manual chatgpt account subscription copy paste prompt reply without api'],
    ['Choose a model', 'In AI → Change provider choose a service. Use Local model on this device, Text model → Browse models for OpenRouter or Model ID for Custom provider. In Revise deck, Try another model lets you revise again. Compare drafts switches among up to four results until you close Orbit AI.', 'change model switch models compare drafts another ai provider'],
    ['Create slides', 'In AI → Create slides, describe the audience and takeaway. Choose a Presentation style and 3–8 slides. Under Add chart data paste 2–10 label and number pairs separated by commas or tabs. Bar, line, donut, table and metric layouts require supplied data. Remote drafts send it to the model.', 'generate presentation ai design theme deck draft from prompt dynamic layouts change slide count number of slides folienzahl'],
    ['Only use my information', 'In AI → Create slides, check Only use my information to request original-language excerpts. Keep exact observations and a closing question in the brief. Review a shorter draft or go back to add evidence. Compare with your input to verify facts and conclusions yourself.', 'nur meine angaben daten quelle beleg fakten source evidence facts original excerpts'],
    ['Paste outline · Offline', 'Choose File → Design offline or AI → Create slides → Paste outline · Offline. Enter up to 12 slide titles, one per line. Indent details and start chapters with # and a space. Choose Visual style and Color theme, then Preview offline. Orbit sends no AI requests, uses no credits and skips prompt history.', 'design slides from my own outline offline local no model preview offline gliederung einfügen offline'],
    ['Creative direction', 'In AI → Create slides → Customize design, choose Magazine, Gallery, Blueprint or Kinetic. Auto uses the topic. Use Story approach to pitch, explain, tell a story, investigate, run a workshop or weigh two sides. Choose Creativity, Audience, Text density, Color theme and Motion pace. Surprise me changes the look and approach before drafting.', 'variety creative direction new ideas storytelling narrative style creativity layout audience settings creative brief'],
    ['Story outline', 'In AI → Create slides open Story outline to preview the suggested sequence for your topic and slide count. Try another angle changes the focus and sequence while keeping your visual style. Each story approach has three angles. The model can change the wording.', 'try another angle change focus preview story sequence beats erzählverlauf andere perspektive ausprobieren'],
    ['Compare looks', 'In AI slide review choose Compare looks to see your slide in four styles and apply one to the deck. This slide lets you compare arrangements for one slide. Remix deck changes the design throughout. These previews run locally and keep text, speaker notes and pictures.', 'remix redesign compare looks different vary repetitive creative local alternatives'],
    ['Saved looks', 'In AI slide review choose Save look. Under Saved looks in Create slides or review, choose a design to reuse it or select Remove. This browser keeps up to 12 designs. Saved looks exclude text, pictures and individual slide edits.', 'save look reuse design style library gespeicherte stile stil speichern'],
    ['Presentation style', 'In AI → Create slides choose Auto for a suggested layout, Zoom map for a linked chapter overview and wide camera moves, or Classic slides for a full-screen row with cuts and no added overview. Change style again in draft review without regenerating.', 'like prezi like keynote like powerpoint style zoom map classic slides create linear slides full screen linked topics'],
    ['Review AI slides', 'Click a title to preview its slide. In the outline put # and a space before a chapter, one title per line and spaces before details. The preview updates as you edit. Adjust layout, artwork, notes and points. Comparison needs two points, process or diagram two to four. Supply exact wording for a quote.', 'ai edit draft slide layout artwork points comparison diagram notes revise outline dynamic preview'],
    ['Statement', 'In AI slide review choose Slide layout → Statement to show a short message in large type without artwork. Use the title for the main point and keep the details brief.', 'statement layout text only big headline large type without artwork kernaussage große schrift ohne grafik'],
    ['Highlight a value', 'Supply chart data in Create slides. In review choose Slide layout → Metric, then pick a row under Highlight a value. Auto uses the matching label in the title or details, or the first row if none match. If several match, Orbit shows the full chart until you choose a row.', 'metric row selection choose data value highlight one number kennzahl einen wert hervorheben zeile'],
    ['AI themes and motion', 'In draft review choose Studio, Editorial, Botanical, Midnight, Harbor, Graphite, Sienna or Plum. Motion choices are Subtle, Cinematic and None. Set Smooth, Wide or Cut under Speaker notes & camera. Motion → None turns off entrances and uses cuts throughout the draft.', 'theme styling effects ai reveals'],
    ['Draft animation', 'Under Animation choose Auto, Rise, Focus, Cascade, Trace, Glide, Split, Pulse, Fade, Wipe, Pop or None. Open the timing summary and try Reveal → On each click. Choose Preview animation, then Next build for each step or chart row with its labels. Play draft shows all camera moves and reveals. Stop preview returns to editing.', 'preview animation ai slide reveals builds entrance motion path play draft'],
    ['Canvas layout', 'In AI slide review open Story path → Canvas layout. Radial arranges chapters around a linked overview. Zoom map offers Map and Radial. Auto also offers Row and Timeline. With Classic slides, the layout is always Row.', 'radial story path hub and spoke chapters layout zoom map canvas leinwandlayout sternförmig'],
    ['Draft story path', 'In AI slide review open Story path. With Auto or Zoom map and motion on, Add close-ups visits selected details after their slides. Pull back after each chapter adds a wide view of two or more slides. Play draft tests the visits. Recheck fixed camera regions after moving frames.', 'closeups automatic zoom guided camera details chapter recap pullback tour extra stops'],
    ['Draft timing', 'Below Animation in Create slides, expand the timing summary. Set Entrance (ms) and Reveal. Together, One by one and Stagger play in one click. Step (ms) spaces staggered starts. Adjust Camera travel (ms), Bend and, for Smooth, Zoom out (%). Enable Subtle or Cinematic if Motion is None.', 'draft slide timing camera travel stagger reveal delay duration'],
    ['AI artwork', 'In slide review choose Artwork for Hero, Section, Editorial or Closing layouts. Auto, Orbit, Growth, Globe, Target, Spark, Layers, Leaf, Landscape, Architecture, Signal, Network, Bloom, Tram, Skyline, Fox, Rain and Evaporation use built-in editable graphics. Generate image is a separate paid option.', 'ai illustration graphic native drawing built in icons'],
    ['AI Visual', 'In AI → Visual choose Flowchart to show a sequence or Concept map for branches. Auto chooses between them. Describe 2–6 steps or topics and choose Create visual. Edit the title, labels, Layout and Accent color. Choose Insert visual. Ungroup the diagram to edit individual shapes and text.', 'generate visual create editable diagram flowchart flow chart concept map process steps branches ai'],
    ['AI chart', 'AI → Visual → Chart or table. In Chart data paste 2–10 rows with one label and 1–3 numbers each, separated by commas or tabs. The model receives your brief, visual type and language. Chart cells stay local during generation. Choose Create visual, then try Bar chart, Line chart or Table in Layout.', 'generate editable visual chart data private local ai bar line table graph numbers cells csv'],
    ['Insert visual', 'In the AI → Visual preview, change Layout, Accent color, title and labels or values without generating again. Insert into defaults to New frame in this story. For an unlocked frame or free canvas pick Current frame or canvas. Choose Insert visual. Use Edit chart or Edit table on grouped data. Undo removes the visual.', 'ai insert visual destination current frame change layout color edit chart table'],
    ['AI Image', 'In AI → Image with OpenRouter, pick an Image model, describe a square picture and choose Generate image. Each request can cost credits. Review it and add an Image description. Insert into defaults to Current frame or canvas when available. Choose New frame in this story for a separate slide. Orbit selects it automatically on a locked frame or wide shot. Choose Insert image. Undo removes the insertion.', 'generate image create picture illustration ai photo from text prompt'],
    ['Slide images', 'In Create slides with OpenRouter, Slide images defaults to Review suggestions. Drafting sends no image requests in this mode. Open Choose slides & edit prompts, check the cost and choose Generate to send checked prompts. Built-in artwork only skips suggestions.', 'review suggestions slide pictures edit prompts built in artwork only skip generation'],
    ['Automatic slide images', 'In Create slides → Slide images choose Generate automatically. Check the OpenRouter estimate. Starting this draft authorizes up to 1 picture for 3 slides, 2 for 4–5 slides or 3 for 6–8 slides before prompt review. This applies once. Chart data disables it. Orbit skips automatic images if the slide count differs from your request. Stopping keeps completed images.', 'automatic generate automatically pictures slides limit chart data credits automatische folienbilder'],
    ['Images in draft slides', 'For one Hero, Section, Editorial or Closing slide in an OpenRouter draft, open Generate image. Pick an Image model, enter a prompt or choose Use slide title, review it and click Generate image. Check the Image description or Restore built-in artwork before applying.', 'generate draft artwork slide illustration use slide title restore built in artwork'],
    ['Image provider', 'OpenRouter offers MAI Image 2.7 Flash by default and Gemini 3.1 Flash Lite Image. Check the estimated price. Each picture can cost credits. Orbit sends the image prompt and fixed drawing instructions. Orbit never retries automatically. No local or manual image generation.', 'image model credits cost custom provider openrouter generate images offline gemini mai'],
    ['Custom image key', 'For AI → Image or draft illustrations choose Change provider → Custom provider → OpenRouter. Use https://openrouter.ai/api/v1 with an OpenRouter key and a text model ID. Pick the Image model separately. Your key’s spending limit applies. The built-in cap does not cover custom keys.', 'custom key generate images openrouter provider price limit costs credits'],
    ['Offline motion styles', 'In AI → Animate check the stops to change and open Try a motion style offline. Pick Guided tour, Step by step or Kinetic. Camera only keeps existing entrances. Choose Preview offline, review the path, then Apply animation.', 'offline style animate camera no credits moving entrances local preset'],
    ['AI Animate', 'In AI → Animate choose 1–12 stops on the active story path. Use frames, close-ups, regions, wide shots or canvas views. Enter directions and choose Plan animation. The model gets directions, stop positions and types, full-frame titles and object counts, plus relative camera travel.', 'animate slides with ai existing stops automatic motion camera plan animation'],
    ['Preview story motion', 'In AI → Animate use Preview for one stop or Play selected to check camera travel and entrances together. Each move starts at the preceding story stop, even if unchecked, or the overview for the first stop. Adjust Travel (ms), Bend and Easing. Smooth adds Zoom out (%). Choose Replay to check.', 'ai animate existing slides preview camera move story path duration zoom bend easing play selected'],
    ['Custom object motion', 'In AI → Animate adjust Entrance (ms). For several groups choose Order and Timing. Try Stagger with Step (ms), Together, One by one or On each click. Trace path lets you set Enter from and Distance (%). A wipe replaces the path at a tight edge. Use Replay to check.', 'ai animate slides custom motion trace path object timing distance entrance direction'],
    ['Apply animation', 'In AI → Animate uncheck stops to skip them. Choose Keep for the camera or entrance separately. Under Edit objects uncheck groups to preserve their effects and starting visibility. Remove clears both on included groups. Apply animation updates checked stops. Edit in the Inspector or use Undo once to restore.', 'replace builds undo ai animate existing slides animation visibility checked stops keep existing effects edit objects'],
    ['Ask Orbit', 'Type an editor question in AI → Ask Orbit. Expand suggested help topics offline without generating. GGUF and WebGPU models select an English Help entry. For a model answer, check your provider first. A remote request sends your question and the guide. Answers only give instructions.', 'advice guide how to ask question'],
    ['Preview slides', 'After AI review choose a destination if offered, then Preview slides. In Organize chapters, Auto lets you choose Map, Radial, Row or Timeline. Use Back to design to change styles. Choose Create deck for a new deck or Apply chapters for this project.', 'ai apply draft chapter planner insert destination'],
    ['Revise deck', 'AI → Revise deck offers Improve wording, Shorten, Translate or Custom instructions. For translation choose a language or Other language… Pick the whole deck or specific frames. Use Review included text to exclude fields before generating. Active story notes are opt-in. Locked objects and charts stay unchanged.', 'translate slides into another language translation revise multiple frames review changes'],
    ['Review revisions', 'Compare each original with its replacement. Use Preview frames to inspect layout. Check numbers and longer text. Edit or deselect suggestions. A filter leaves hidden selections intact. New copy requires the local deck library. For Current deck, one Undo restores the original text. Frame edits affect every route using them.', 'revise deck compare drafts model review changes apply undo wording translations'],
    ['Prompt history', 'Off by default. AI → History → Enable saving stores up to 40 prompts across decks in this browser profile. Search by prompt or model, filter by task, pin up to 10 or delete entries. Reuse opens a prompt without sending it. Check the current model and scope. On a shared device, Pause saving before typing. Clear all removes even pinned prompts.', 'reuse a prompt recent instructions saved prompts clear history'],
    ['Rewrite', 'Select one heading or unlocked plain text box, then AI → Rewrite. Polish, Shorten or Expand up to 2,000 characters. Grouped or mixed-style text cannot be replaced directly. Paste text to insert a new box or copy the result.', 'reword improve wording shorten text copywriting'],
    ['Shorter talk', 'AI → Shorter talk plans a new route from up to 60 checked frame titles. Specify audience and 1, 3, 5 or 10 minutes, review cues and name the route. Suggested speaking times do not drive playback.', 'shorten presentation condense executive briefing summary talk'],
    ['On this device', 'AI → Change provider → On this device runs locally. Choose Local model. For Firefox try Qwen or SmolLM2 on CPU without WebGPU. Qwen on WebGPU needs shader-f16 and about 297 MB. Gemini Nano may need several GB. See Models & storage → Local model requirements. Use File → Design offline without AI. No automatic cloud fallback.', 'firefox unsupported browser offline ai local privacy private inference gemini nano qwen webgpu apple silicon download'],
    ['Models & storage', 'Open AI → On this device → Models & storage to download a model or open a trusted GGUF file. A file stays in this tab unless you save a copy. Remove deletes a local copy. Clean up clears unused and incomplete files. Your browser manages Gemini Nano. Downloads contact the hosts shown. Your prompts stay local.', 'gguf storage disk space cleanup free delete remove models speicher modelle löschen aufräumen'],
    ['OpenRouter', 'AI → Change provider → OpenRouter → Text model → Browse models or enter a Model ID. Choose a text model supporting private routing. This uses your credits. Review what will be sent before generating. Stopping may not prevent charges. For manual ChatGPT use, open Change provider with OpenRouter selected.', 'chatgpt cloud credits billing costs paste gpt'],
    ['OpenRouter sign-in', 'Connect online. Paste a fresh single-use code into the same standalone tab. A 402 can concern the one-hour key’s $1 cap, workspace or account budget. Read the failed step. Use existing API key opens Custom provider → OpenRouter with your model. Your key’s limits apply. Keep keys out of prompts.', 'openrouter credits 402 limit balance key verification authorization code exchange error'],
    ['Switch OpenRouter account', 'In AI → OpenRouter choose Switch account at the bottom. Choose the funded account or sign out and back in on the OpenRouter dashboard. Return to Orbit and choose Reconnect OpenRouter for a fresh code. Disconnect clears this tab’s key. For Custom provider use Forget connection.', 'logout log out sign out disconnect wrong account credits reconnect organization switch account'],
    ['Local server', 'Start Ollama or LM Studio on this computer. Open AI → Models & storage, select your server and choose Find models. Only model names are requested from localhost. Choose a local model or type its ID. Check the URL and confirm with Use for this tab. Generation sends input to that server.', 'ollama lm studio local server find models localhost modelle suchen lokaler server'],
    ['Custom provider', 'AI → Change provider → Custom provider → choose OpenAI, OpenRouter, Ollama, LM Studio or Other compatible API. Confirm the trusted API base URL, model ID and any required key. Choose Use for this tab. The server must allow browser requests and support Chat Completions. Keep keys out of prompts.', 'custom api provider key local server url endpoint cors localhost openai ollama lm studio'],
  ],
  canvas: [
    ['Free canvas', 'Start with Free canvas or choose Canvas in the editor. Double-click empty space to write. The first free object on a blank canvas adds an overview. Drag objects out of frames to free them or fully inside one to attach.', 'Work without frames infinite canvas attach freie Leinwand ohne Rahmen'],
    ['Frame selection', 'Select free objects and use Inspector → Frame selection to wrap them. On an attached object use Detach to release it.', 'Frame ideas later convert objects frame detach'],
    ['Frame', 'A frame holds content. A stop is a camera visit, so a frame can appear more than once. Use Canvas to arrange frames or Slides to edit one frame at a time.', 'Add content page Rahmen'],
    ['New slide', 'In Slides choose New slide or, for a project without slides, Add first slide. Orbit inserts a blank slide with its own stop after the selected stop. Choose Layout for a slide with a design.', 'add first slide insert a slide between two camera stops neue Folie erste Folie anlegen Folie einfügen'],
    ['Text', 'Press T or double-click or double-tap empty space to write. Select a frame first to add content there. Enter finishes, Shift+Enter adds a line, Esc cancels.', 'write type label text box paragraph line break'],
    ['Move and style headings', 'Select title, subtitle or small heading in Elements. Double-click to edit. Inspector → Move and style headings lets you drag or set percentage positions. Reset style keeps the words. Apply to save.', 'Edit a built-in heading kicker eyebrow title subtitle'],
    ['Fit text', 'If Text is clipped, select the text and choose Fit text to shrink its font in place. Enlarge the box with a corner handle to keep larger type.', 'Fit a long label overflow clipped words cut off'],
    ['Context menu', 'Right-click or long-press canvas or object, or Shift+F10 on a selection. Insert at that spot, duplicate, lock or zoom. Ctrl/⌘-drag leaves a copy. Esc cancels the drag.', 'Get actions where you are right click duplicate drag'],
    ['Select and resize', 'Use Select (V). Drag a frame or object, pull a corner to resize, or set exact position and size in the Inspector. Shift preserves proportions. Rotate with the round handle, Shift for 15° increments. Set opacity in Inspector.', 'Move or resize Rotate and resize transparency dimensions angle'],
    ['Connect frames', 'Choose Connect frames and pick start and end frames. Select the connection to add a label, dashes or arrowheads at either or both ends. Drag its middle dot or set Bend. Zero straightens it. It follows both frames.', 'Connect ideas Curve a connection connector relationship line diagram'],
    ['Fit canvas', 'Use Hand (H), Space+drag or drag empty space to pan. Pinch, scroll or use +/− to zoom. Click the percentage for 100%. Press 0 or use the minimap to fit the canvas. In Slides, 0 fits the current slide.', 'Find your place navigate lost zoom reset move around minimap'],
    ['Zoom stop', 'Select one object → Zoom stop to follow that object as it moves. With several objects, Zoom stop saves a fixed region of their current positions.', 'Zoom in quickly focus close up detail magnify object'],
  ],
  create: [
    ['Draw', 'Choose Draw (D) for Pen or Highlighter. Set color, width and Pressure for a compatible stylus. Hold Shift or choose Line for straight strokes. A stroke stays on a frame only if entirely inside its edges.', 'Write or highlight Keep a sketch on a frame pen marker freehand handwriting ink'],
    ['Apple Pencil', 'In iPad Safari tap Draw with Pencil. Pencil only ignores fingers for drawing. Use two fingers to pan or pinch between strokes. Disable Pencil only for finger drawing.', 'Draw on iPad tablet touch pressure stylus'],
    ['Lasso and eraser', 'Draw → Lasso around stroke centers in one frame or the free canvas. Drag the selection or group it. Eraser removes whole unlocked strokes. Undo restores one swipe.', 'Move several strokes Erase ink erase drawing'],
    ['Shapes', 'Open the arrow beside Shape (S). Choose a shape such as a star or triangle. For rectangle or circle, use the finder. Tap to place or drag for size. Shift keeps equal sides. Set outline and fill in Inspector. Use Arrow for direction.', 'shape gallery polygon star triangle rectangle circle line arrow symbol', 'shapes-tool'],
    ['Shape library', 'Open Shapes → Choose a shape. Try Star, Spark, Heart, Lightning, Speech bubble, Cloud, Location pin, Shield, Triangle, Diamond, Pentagon, Hexagon, Octagon, Parallelogram, Trapezoid, Crescent, Plus, Checkmark, Chevron, Double arrow, Banner, Bookmark, Ring or Drop.', 'symbols icons glyphs polygons', 'shapes-tool'],
    ['Line', 'Choose Line in the finder for a line object. Use Draw → Line for a straight ink stroke or Connect frames for an attached connector.', 'straight line segment', 'find-tools'],
    ['Linked pictures', 'Orbit blocks pictures from external websites by default. File → Load linked pictures lists the sites before you allow requests. Block linked pictures, switch projects or reload to stop loading them. Replace with local files for offline use. Editable files keep the URLs. Audience HTML shows placeholders for blocked pictures.', 'external remote pictures hidden blocked internet privacy permission'],
    ['Image', 'Choose Image on a frame, drop a file or paste a picture. Use a PNG, JPEG, WebP or GIF up to 2 MB. Set Alt text in the Inspector. Embed local files for reliable offline playback.', 'picture photo upload insert add image alternative description'],
    ['Crop, shape and color', 'Double-click a picture → Fill & crop. Zoom and drag or choose Fit whole image. Stretch can distort proportions. Set mask, brightness or color. Replace image retains position, style and stops. Review alt text and Apply.', 'Crop a picture Change a picture oval photo filter replacement'],
    ['Photo privacy', 'Project files and standard offline HTML retain the original picture outside crops and masks. Remove sensitive areas before import or review each picture in Export → Sanitized audience.', 'Keep a photo private redaction hide confidential images', 'open-export'],
    ['Video, audio or PDF', 'Choose Media. For an audio or video file up to 10 MB, preview then insert. Set Play on entry, Loop or Start muted. Revealed clips start after their reveal. Use Play in wide views or if autoplay is blocked.', 'Play a clip music soundtrack movie video sound embed media', 'media-tool'],
    ['Trim media', 'Select video or audio. Enter start and end seconds and apply the range. Loop repeats it. Editable projects and standard offline HTML keep the entire source. Remove sensitive sections before import.', 'Play part of a clip trim cut video audio privacy', 'media-tool'],
    ['Import PDF', 'Media → choose a PDF up to 25 MB. Pick up to 24 pages in the desired order. Each becomes a picture in a new frame. Overlay labels and arrows.', 'Add a PDF insert pdf pages document', 'media-tool'],
    ['Insert PowerPoint slides', 'File → Insert PowerPoint slides. Use an unlocked .pptx up to 25 MB and select up to 24 slides. Review conversion for substitutions and omissions. A supplied PNG or JPEG replaces that slide with one picture. Plan chapters before inserting.', 'Bring in PowerPoint slides import pptx conversion upload microsoft'],
    ['Format a list', 'Select lines in a text box or Inspector. Choose bullets or numbers, then indent or outdent. Repeat the list command to remove markers. Markers travel with copied or exported text.', 'numbered list bullet points indent'],
    ['Paste a table', 'Chart → Table → Paste table. Use 1–10 rows and 2–4 columns. Swap rows and columns if needed, choose whether the first row is headings, then Use table. Paste into a value cell to update a range.', 'spreadsheet excel matrix transpose rows columns', 'chart-tool'],
    ['Create linked chart', 'Select a table → Inspector → Create linked chart. Use at least two rows and numeric values. Edit table or Edit chart updates both. Clear Keep data linked for independence. Duplicate makes an independent copy.', 'Reuse table data synced data source chart table', 'chart-tool'],
    ['Chart', 'Choose Chart for bar, line or donut. Enter 2–10 numeric pairs, paste data or open CSV/TSV. Use a header and up to three series for bars or lines. Keep parts grouped and use Edit chart to change values.', 'Create a chart graph csv tsv pie donut bar line series', 'chart-tool'],
  ],
  topics: [
    ['Paste outline', 'File → Paste outline. Put one slide title per line, indent details, and start sections with # followed by a chapter name. Preview chapters. The welcome shortcut makes a separate deck.', 'outline text to slides markdown bulk import', 'paste-outline'],
    ['Organize chapters', 'Select frames to limit changes. File → Organize chapters. Rename, split before a slide or merge upward. Pin slides to keep them in place. Locked objects and camera regions also keep slides fixed. Preview Map, Radial, Row or Timeline before applying.', 'arrange slides chapter split merge timeline layout', 'organize-chapters'],
    ['Chapter overview', 'Organize chapters follows first visits in story order and adds unused slides at the end. Each six chapters get a linked overview. Select a card during playback to jump to the first slide of a chapter.', 'table of contents clickable agenda index sections', 'organize-chapters'],
    ['Topic or subtopic', 'Choose Topic, add a title and 1–6 subtopics with details. Optionally zoom out between subtopics, then Create map. To branch, set Add to to a subtopic. In Present use a card, Explore or ← Map.', 'mind map topic map branch hierarchy interactive nonlinear', 'topics-tool'],
    ['Clickable links', 'Select an object → Inspector → During presentation → On click. Choose a stop for an offline jump or Open website and enter a full https URL. Websites require a connection.', 'hyperlink website link clickable button jump navigation interactive'],
  ],
  arrange: [
    ['Layout gallery', 'Choose Slides → Layout. Use Title, Title and text, Text and photo (fill its slot with Image), Compare for two cards or Process for three steps. Chart includes editable example data. Closing adds a prompt and contact line.', 'Try a layout Add a chart or closing slide compare process template', 'layout-gallery'],
    ['Change layout', 'Select frames → Change layout. Apply to selection, frames using the same layout or the whole deck. Set font, color and optional logo. Review overlap before applying. Reset local overrides restores matched positions and styles. Unlock logos via Layers.', 'Change several layouts Keep local styles branding master slides logo batch'],
    ['Deck styles', 'File → Deck styles previews a palette and font. Include free canvas text on gallery templates if desired. Chart labels, locked items and mixed formatting stay intact. Check text wrapping afterward.', 'Restyle a deck theme fonts colors typography palette', 'deck-styles'],
    ['Frame background', 'Select one or more frames → Background. Choose a color, two-color blend or photo. Adjust Focus X/Y and Darken, then Apply. Reset and Apply restore the original theme and built-in illustration.', 'Change the background slide gradient wallpaper'],
    ['Canvas background', 'File → Canvas background changes the whole canvas. Pick a solid color, blend or photo, adjust focus or darkening and choose Apply.', 'canvas gradient backdrop image wallpaper', 'canvas-background'],
    ['Multi-select', 'Shift-click objects on one layer or use Multi and tap or drag a box. Tap again to remove an item. Use Select when done. For frames, Shift-click their backgrounds. Inspector → Duplicate with story keeps internal links, stops and notes.', 'Move several things together Move whole frames together duplicate with story select multiple'],
    ['Group objects', 'Select objects in one frame or the free canvas. Choose Group or Ctrl/⌘+G. Add Shift to ungroup. Alt-click to adjust one group member independently.', 'combine grouping ungroup separate'],
    ['Align and space', 'Use Inspector to align edges or centers. With at least three objects or frames, Space ↔ or Space ↕ equalizes gaps. Snap to guides when dragging, hold Alt to bypass or toggle the magnet.', 'Line things up Use guides distribute spacing evenly snap grid'],
    ['Layers', 'Press L or File → Object layers. Search by type, name or text. Select a covered object. Drag rows or use Up/Down to reorder. Top is front. Use the padlock to lock or unlock. Rename with F2. Editors can see names.', 'Find a covered object Name a layer Stack, lock or copy hidden behind front back reorder', 'open-layers'],
    ['Text style', 'Select a text box to set font, weight, size, spacing, line height, alignment and color. Copy style then Paste style onto another box. Select words and use bold, italic, underline or color. Ctrl/⌘+B, I or U also works.', 'Emphasize a few words Match text rich text formatting typography'],
  ],
  story: [
    ['Canvas and Slides', 'Switch between Canvas and Slides above the work area. Both views share the same content and story. Switching keeps your stops and undo history. In Slides use the arrows to browse stops. At a Camera preview choose Edit on canvas to change the original objects.', 'slides view switch modes map view one slide camera preview Leinwand und Folien wechseln wechsle Folienmodus Leinwandmodus Kameravorschau auf Leinwand bearbeiten'],
    ['Add story stop', 'Choose Add stop for a frame, one object, a region or the whole canvas. Revisit a view with Duplicate stop. Choose Change target or Repair target on a missing stop. Delete a stop to omit only that visit.', 'stop visit camera target broken missing overview'],
    ['Add camera stop', 'Choose Canvas → Add camera stop. Drag a box around a detail or choose Use view, then Save region. Repeat for a second detail. Select the destination stop, choose Travel → Direct, set Time (ms) and choose Preview move. Regions stay fixed. Zoom stop follows a selected object.', 'draw a camera view region area crop camera zoom detail move between two points Kamerastation hinzufügen Kamerafahrt anlegen Bereich speichern Ansicht verwenden'],
    ['Zoom-out step', 'In Canvas choose Zoom-out step and select at least two frames. Choose Save step to show them together with their connections and labels. For a fixed region choose Add camera stop.', 'Zoom out to several frames Show the relationship group overview pull back'],
    ['Build a camera path', 'In Canvas use Add camera stop to save two regions. Choose Path and pick existing visits in sequence to reorder them within a section. Drag the diamond on an incoming line to bend the move. Choose Done to exit.', 'path tool travel route sequence fly camera Kamerapfad'],
    ['Sections', 'Add stop → Section groups related visits. Add stop inside or move a stop into a section. Drag stops in Story path or use Move earlier/later in Inspector.', 'organize order list collapse section'],
    ['Storyboard', 'In Canvas or Slides press B or choose Storyboard. Compare On arrival and After reveals. Drag previews or use Earlier/Later. Repeat visit shares artwork with independent timing, notes and reveals. Apply saves, Apply & open also navigates, × discards.', 'rearrange repeat preview reorder sequence sort slides', 'view-storyboard'],
    ['Routes', 'Use Routes above Story path to copy visits or start empty. Switch with the active route list. Routes share artwork but keep separate order, jumps, notes, timing, poses and reveals. Deleting a frame affects every route. Print / PDF exports the active talk.', 'multiple presentations same deck audiences alternate paths different versions', 'manage-routes'],
    ['Travel', 'Select the destination stop. Under Travel choose Direct, Zoom out to fit both or Custom zoom out. Adjust Speed curve, Bend and Time (ms). Choose Preview move to check the incoming motion. Instant cut skips motion.', 'camera transition flight duration speed pan zoom easing cut Kamerafahrt Dauer Krümmung Fahrt ansehen'],
    ['Stage', 'For a frame visit choose Frame or Stop → Stage → Clean to fit the frame and hide neighbors on arrival. Context shows surroundings. Other frames can still appear in travel and remain in interactive files.', 'neighboring adjacent frames leaking isolate single slide hide clean margins'],
  ],
  animate: [
    ['Animate', 'Select a stop → Inspector → Animate. Pick an object or heading. Choose Appear, Fade in or Fade out, then Add effect. Set initial visibility under Before the first click. Use arrows to reorder. Preview animations.', 'animate objects reveal animation effects disappear sequential entrance exit'],
    ['Animation timing', 'Open Timing on an effect. Choose motion (Fade, Rise, Pop, Wipe or Custom path), speed and delay. On click waits, With previous starts together, After previous sequences in one click. Use Animate together for a selection. The same object needs a new click for its next effect.', 'simultaneous delay reveal group automatically together'],
    ['Draw path', 'On a Fade in or Fade out effect choose Draw path. Drag from the white dot, tap for a line or choose Arc or Loop. Fade in travels back to the dot. Fade out leaves it. Edit points, preview and Apply. Frame edges clip motion.', 'object custom motion path animation curve arc loop'],
    ['Edit points', 'In a motion path select a dot or use Page Up/Down. Adjust X/Y, drag or use arrows. Insert splits a segment, Delete removes a point. Shift moves farther. Apply commits the path.', 'motion path midpoint split refine'],
    ['Linked visit', 'Stop → Duplicate stop → Linked visit. In Animate select a heading or object → Move for this visit. Adjust offsets, rotation, scale and opacity. Apply and Preview from previous stop. Motion needs visibility at both ends and a moving transition. Independent frame copies the artwork.', 'Animate and position headings morph transform object between slides pose linked movement'],
    ['Pause or reduce motion', 'Travel and reveals shows camera time and click groups. In Present or offline HTML use Pause motion to hold them together. Reduce motion goes straight to the destination. Device reduced-motion settings also apply.', 'accessibility dizziness disable transitions skip motion'],
  ],
  presenting: [
    ['Present', 'Choose Present or press P in the editor for a fresh talk. Next/Previous, arrows or swipes step through click groups and visits. Double arrow skips remaining effects. Esc exits after any active tool closes.', 'play slideshow start presentation advance fullscreen'],
    ['Resume', 'Choose Resume in File or Story, or Shift+P. Resume restores stop, reveals and return path without audio. Local route positions can survive reloads in this tab. Recheck after story edits. Timers restart.', 'continue last position bookmark restart'],
    ['Check presentation', 'Use Check beside Present or File → Check presentation. Fix broken jumps and skipped stops. Review clipping and remote media. Check Tips for missing descriptions. Open a result to edit, then run Check again.', 'audit issues problems preflight accessibility checklist', 'open-checks'],
    ['Audience preview', 'Check → Audience preview shows stops and reveals at 16∶9. Step with arrows. For unwanted neighbors on arrival choose Clean in the stage review. Rehearse sound and timing separately.', 'check preview what audience sees 16 9', 'open-checks'],
    ['Jump and return', 'During Present press G or tap the counter. Search by title, section or number, preview a reveal and confirm Go to stop. Or type a number and press Enter. Use Return to stop once per jump to retrace. Previous follows story order.', 'go to slide question Q&A nonlinear return finder'],
    ['Overview and exploration', 'In Present press O to see the canvas. Pick a frame. Toggle the dotted path with the path button. Pinch, scroll or press E and tap to zoom in, then drag. Back to story or Esc returns to the same reveal.', 'free exploration presentation overview map zoom pan'],
    ['Save view', 'Rehearse a local deck and choose + Save view in zoom controls. On exit, the captured region becomes a stop after the original, or first from overview. All objects start visible. One Undo removes the set.', 'capture view rehearsal zoom camera region'],
    ['Presenter notes', 'Select a visit → Stop and write speaker notes. In Present → Presenter see notes, elapsed time and what comes next. Editable .orbit files include notes. Audience exports omit them.', 'Keep notes private presenter view script speaker notes teleprompter hide confidential audience'],
    ['Open audience window', 'In Present use Presenter → Open audience window. Move it to the second screen and share only that window. Allow pop-ups. Highlights and free zoom follow the speaker. Automatic clip sound comes from the presenter window.', 'two screens monitor dual projector external display audience window'],
    ['Rehearsal timer', 'Present → Presenter. Set minutes, pause or restart. Timing by stop counts visits and return trips. Export CSV gives timings without notes. Last run persists for the same stops while this editor stays open.', 'rehearse time limit countdown clock timing report'],
    ['Autoplay', 'In Present choose an interval, press ▶ and enable ↻ to repeat. Each effect group and stop gets an interval. Long effects finish first. Manual navigation or playing media pauses autoplay. The corner icon requests full screen.', 'kiosk auto play loop continuous slideshow fullscreen automatically'],
    ['Highlights', 'In Present use Highlights → Laser pointer (L), Spotlight (S) or Blank screen (B). Point by moving, dragging or using arrows. B again restores the screen. Esc turns off the tool. The audience sees these changes.', 'pointer spotlight focus black blank pause screen'],
    ['Presenter pen', 'Press P during Present or Highlights → Pen. Draw with touch, pen or mouse. Undo stroke with Ctrl/⌘+Z or use Clear ink. Ink is visible to the audience and disappears when you leave Pen or change stops. Use Draw for permanent marks.', 'live annotation highlight draw while presenting'],
    ['Review recap', 'In Present → Presenter, choose Review recap. Omit unwanted stop titles and download the remaining list as plain text. Works offline. Leaving clears the list.', 'recap visited summary record download'],
  ],
  files: [
    [notesExport, 'File → Save a copy (.orbit) keeps your presenter notes in the editable project. For your audience, choose Export → PDF document, PowerPoint slides or Editable PowerPoint. All three automatically omit presenter notes. No switch is needed. Export → Sanitized audience also omits notes and saves selected views as pictures.', 'share notes export notes Vortragsnotizen weitergeben', 'open-export'],
    ['Save editable file', 'File → Save a copy (.orbit) or Ctrl/⌘+S downloads an editable backup with media, all routes and private notes. To use another device transfer the file and import it there. A site link alone opens that browser’s library.', 'Save a copy Use another device save orbit save deck json project transfer backup'],
    ['Import Orbit file', 'File → Import .orbit accepts .orbit, .orbit.json and .json projects. Confirm the size warning for trusted backups over 25 MiB. Orbit reads versions 1–8 and writes version 8 JSON. Imports open as separate projects in the local library. Without a library, back up your deck first.', 'Open a deck load json restore project backup'],
    ['Deck library', 'File → Deck library. Search by title, sort or filter by folder. Star favorites. Move changes folders. Rename, duplicate or move to Trash. Open Trash to restore or permanently delete a deck and its versions. Folders and favorites are local to this browser.', 'Find a presentation organize library deleted trash recovery', 'open-library'],
    ['Autosave', 'Local edits save in this browser. Editing… is pending. Draft saved locally covers text in progress. Finish the edit and wait for Saved locally before closing. Download important backups before clearing storage.', 'Check that an edit saved autosave persistence stored local'],
    ['Recover unsaved edits', 'For a Tab conflict use Recover → Save as copy. If storage fills, download the unsaved deck or backup before reloading. File can download damaged stored data. Check storage estimates in Deck library.', 'Autosave is paused conflict corrupt recovery quota lost edits'],
    ['Version history', 'File → Version history → Save version names a snapshot. Open as copy restores a separate deck. Automatic versions capture pre-edit state up to once every five minutes, at most 12 per deck while storage allows. Manual versions are separate and local.', 'Get an earlier version Find automatic versions restore checkpoint undo history', 'history-open'],
    ['My collection', 'Select a frame or objects → Inspector → Save to collection. File → My collection inserts a copy in another deck. Notes, story jumps and web links stay behind. Use local images. Temporary collections end on closing.', 'Reuse a layout reusable assets library snippets', 'collection'],
    ['Edit offline', 'On HTTPS or localhost check File for Ready offline. Reopen the same URL in the same browser. Alternatively open standalone Orbit.html from disk. Embed local images and save an editable .orbit backup. Remote pictures and cloud AI need internet. Close all Orbit tabs for updates.', 'What needs a connection? internet disconnected install offline editor'],
    ['Export', 'Choose Export or File → Export options. For PDF or PowerPoint select all stops, current stop or a range like 3, 1-2. Add a slide for each reveal if needed. Preview pages. Choose an audience format to omit speaker notes.', 'Choose slides for a handout print pages download share', 'open-export'],
    ['Offline presentation', 'File → Offline presentation downloads interactive HTML for arrow-key playback with motion and links. It follows the active route but includes the entire canvas and original media, even cropped or trimmed areas. Use Sanitized audience for selective sharing.', 'Present offline interactive html portable playback', 'open-export'],
    ['Sanitized audience', 'Export → Sanitized audience. Review selected stops and reveals, including wide views. Each becomes a picture without notes or links. Clips are opt-in. Included ranges become WAV audio or silent WebM video with a compatible encoder. Recipients can keep the files.', 'Share selected views privately privacy redact secure hide sensitive clips confidential slides', 'open-export'],
    ['Video export', 'Export → Video. Set stops and hold times, optionally add a local audio file, then Download WebM. Keep the tab open. Camera motion, linked moves and reveals play. Embedded clips appear as stills. Use Chromium if encoding fails.', 'Make a video render record movie soundtrack mp4 webm save download', 'open-export'],
    ['Reading view', 'Export → Reading view makes motion-free HTML with text, links, descriptions and tables from visible chart cells. It contains no media files. Check image alt text and clip labels first. Navigate with Tab and Enter.', 'Read without motion accessible screen reader accessibility', 'open-export'],
    ['Export PDF', 'Export → PDF preserves the stage with bookmarks, tagged text, image descriptions and links to included destinations. Review rotated or overlapping reading order. Text inside pictures or clipped content may be inaccessible.', 'Read or print a PDF save download tagged accessible print handout', 'open-export'],
    ['Editable PowerPoint', 'Export → Editable PowerPoint keeps supported text, pictures, shapes and groups editable. Complex artwork flattens. Check fonts. Choose a fixed picture for individual previews, or PowerPoint slides for all-picture output. File → Last PowerPoint report covers the latest conversion until reload or project switch.', 'Edit slides in PowerPoint export pptx microsoft download conversion', 'open-export'],
    ['PNG image', 'Export → PNG image. Choose a stop, pick a reveal moment, select HD, Full HD or 4K and download.', 'Save one view as a picture screenshot export png high resolution', 'open-export'],
  ],
  shortcuts: [
    ['Keyboard shortcuts', 'Open Keyboard shortcuts. V Select, H Hand, F Frame, T Text, S Shapes, D Draw, L Layers, B Storyboard, P Present. Arrows nudge one pixel, Shift for ten. Keys change during Present.', 'hotkeys keys shortcut controls', 'show-shortcuts'],
    ['Copy and duplicate', 'Ctrl/⌘+A selects this layer. Ctrl/⌘+C, X or V copies, cuts or pastes in the same tab. Ctrl/⌘+D duplicates objects or frames. Object stops stay with originals. For multiple frames use Duplicate with story to include their visits.', 'clipboard paste copy duplicate clone', 'show-shortcuts'],
    ['Undo and redo', 'Ctrl/⌘+Z undoes. Add Shift to redo or use Ctrl+Y. Delete removes a selection. On a focused story row it only removes that visit. Deleting the underlying frame affects every route.', 'delete stop restore mistake reverse redo', 'show-shortcuts'],
  ],
};

export function featureSummary() {
  return 'Start with Free canvas or Slides. Switch between Canvas and Slides to edit the same project. Frames hold artwork. Stops visit frames, objects, regions or the whole canvas. Routes reuse frames with different timing, notes and reveals. Use sections, chapter overviews, topic branches and jumps. Combine headings, shapes, connectors, ink, photos, clips, tables and charts. Rehearse camera moves with notes and audience preview. Export to PDF, PowerPoint, PNG, WebM or interactive, reading or sanitized HTML. AI starts On this device. Change provider offers OpenRouter or Custom provider. In Create slides choose Auto, Zoom map or Classic slides. Review planned motion, optional image prompts and chapters. AI Visual creates editable diagrams and charts. AI Image uses OpenRouter credits separately. AI Animate plans entrances and camera moves. Review wording in Revise deck or Rewrite. Shorter talk plans a route. Ask Orbit suggests tools. Reuse prompts in History. Only use actions and fields allowed by the current task. Never claim to have edited a deck.';
}

// Search terms for the language choices in Orbit AI. Menu names
// remain in English so the reader can find the exact control.
const vocabulary = {
  export: 'exportieren exportiere exportar exporter 書き出し エクスポート',
  import: 'importieren importar importer 読み込み インポート',
  translate: 'übersetzen übersetze traducir traduce traduire traduisez 翻訳',
  history: 'verlauf historial historique 履歴', prompt: 'プロンプト',
  chart: 'diagramm grafico graphique グラフ', table: 'tabelle tabla tableau 表',
  generate: 'generieren generiere generar genera générer génère 生成',
  image: 'bild imagen foto 画像 写真', crop: 'zuschneiden recortar recadrer トリミング',
  background: 'hintergrund fondo arrièreplan 背景', slides: 'folien diapositivas diapositives スライド',
  animate: 'animieren animar animer animationen animaciones アニメーション',
  notes: 'notizen sprechernotizen vortragsnotizen notas メモ ノート', presenter: 'referent presentador presentateur 発表者',
  share: 'teilen weitergeben weitergabe sharing compartir partager 共有', save: 'speichern speichere guardar enregistrer 保存',
  template: 'vorlage plantilla modele テンプレート', shortcut: 'tastenkurzel atajos raccourcis ショートカット',
  draw: 'zeichnen dibujar dessiner 描画', layers: 'ebenen capas calques レイヤー',
  route: 'routen rutas parcours ルート', video: '動画', audio: '音声',
  link: 'enlace lien リンク', zoom: 'ズーム', privacy: 'datenschutz privacidad confidentialite プライバシー',
};
const ignore = new Set(('a an the this these that those it how why what where who can could does do did will ' +
  'i my me our your we you to for want need is are be have has with of by on at in from and or as into use ' +
  'using please orbit presentation deck about which when without there something any get show make add').split(' '));
const fold = text => String(text ?? '').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()
  .replace(/[^\p{L}\p{N}]+/gu, ' ').trim();

const singular = word => word.replace(/(\w{3,}[^s])s$/, '$1');
const translations = new Map(Object.entries(vocabulary).flatMap(([word, names]) =>
  names.split(' ').map(name => [fold(name), singular(word)])));

function words(text) {
  const tokens = fold(text).split(' ');
  return new Set(tokens.filter(w => w && !ignore.has(w)).map(w =>
    translations.get(w) || singular(w)));
}

const entries = Object.values(topics).flat().map(([title, detail, aliases = '', command]) => ({
  feature: command ? { title, detail, command } : { title, detail },
  title: fold(title), aliases: fold(aliases),
  head: words(title), tags: words(aliases), body: words(detail),
}));
const frequency = new Map();
for (const entry of entries) {
  for (const word of new Set([...entry.head, ...entry.tags, ...entry.body])) {
    frequency.set(word, (frequency.get(word) ?? 0) + 1);
  }
}

export function featureMatches(text, limit = 3) {
  const query = fold(String(text ?? '').slice(0, 4000));
  if (!query || !Number.isFinite(limit) || limit < 1) return [];
  const terms = words(query);
  // Sharing rules come from the editor, even when a provider is connected.
  if (terms.has('note') && !terms.has('import') &&
      ['share','export','exporting','pdf','powerpoint','pptx','save','weiter','kopie'].some(word => terms.has(word))) {
    const item = entries.find(entry => entry.feature.title === notesExport);
    return [{ ...item.feature, localAnswer: true }];
  }
  for (const [name, word] of translations) {
    if (/\p{Script=Han}|\p{Script=Katakana}/u.test(name) && query.includes(name)) terms.add(word);
  }
  // “Add” is usually a stop word. A single slide is an editor action.
  if (/\b(add|insert) (a |one )?slide($| (after|before|between)\b)/.test(query)) terms.add('new');
  // File names alone can imply import or export. Use the requested action
  // to distinguish PDF handouts from inserting pages, and movies from clips.
  if (['pdf','ppt','pptx','powerpoint','png','video','movie','webm','html'].some(term => terms.has(term))) {
    if (/\b(save|make a video|download|publish|print|render)\b/u.test(query)) terms.add('export');
    if (/\b(open|load|insert|upload|bring)\b/u.test(query)) terms.add('import');
  }
  const matches = [];
  for (const e of entries) {
    let score = e.title === query ? 1000 : 0;
    if (e.head.size > 1 && [...e.head].every(term => terms.has(term))) score += 12;
    if (terms.size && (' ' + query + ' ').includes(' ' + e.title + ' ')) score += 12;
    if (query.length > 4 && (' ' + e.aliases + ' ').includes(' ' + query + ' ')) score += 24;
    let hits = 0;
    for (const word of terms) {
      const weight = e.head.has(word) ? 5 : e.tags.has(word) ? 3 : e.body.has(word) ? 1 : 0;
      if (!weight) continue;
      hits++;
      score += weight * Math.log(1 + entries.length / frequency.get(word));
    }
    if (score) matches.push({ score: score + 5 * hits, feature: e.feature });
  }
  return matches.sort((a,b) => b.score - a.score).slice(0, Math.floor(limit)).map(m => ({ ...m.feature }));
}

// A constrained model may pick a topic. It never writes the instructions or
// sees a command identifier, even if a query has no keyword matches.
export function helpTopics(text) {
  const found = featureMatches(text,8);
  return (found.length ? found : entries.map(e => e.feature)).map(({title,detail}) => ({title,detail}));
}

export function featureGuide(text, { compact = false } = {}) {
  const relevant = compact ? featureMatches(text, 10) : [];
  const items = compact ? (relevant.length ? relevant : entries.slice(0, 4).map(e => e.feature))
    : entries.map(e => e.feature);
  const lines = ['Orbit editor reference. File is beside the deck title. Select an item or visit to show its Inspector controls. Availability depends on selection, browser and permissions.'];
  if (compact && !relevant.length) lines.push(featureSummary());
  for (const item of items) {
    const line = item.title + ' — ' + item.detail;
    if (compact && lines.join('\n').length + line.length + 1 > 3200) break;
    lines.push(line);
  }
  return lines.join('\n');
}
