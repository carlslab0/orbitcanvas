[Orbit](../README.md) / [Guides](README.md)

# Orbit AI

[Local models](#local-models) · [Storage](#manage-model-storage) · [Try the sample](#create-slides) · [Connect](#openrouter-sign-in) · [Draft with AI](#draft-with-ai) · [Compare looks](#compare-looks) · [Visuals](#visual) · [Images](#image) · [Animation](#animate) · [Revise](#revise-deck) · [History](#prompt-history)

Choose **AI** in the top bar or **File → Orbit AI**. On a phone, tap the arrow beside the deck name to open **File**. After each page load, Orbit starts with **On this device**. Your prompts and presentation content stay in the browser during local generation. Orbit never switches to a remote provider automatically. On a shared computer, check [History](#prompt-history) before entering private text.

Seven tasks can run locally. **Image** and slide illustration requests require OpenRouter. To try a sample without downloading a model or creating an account, choose **File → Design offline → Load sample**.

## Local models

You can start with an empty browser profile. No server, API key or preinstalled model is required. The first download needs internet access. Each browser stores its own copy for this site.

1. Open **AI → Create slides** and choose a **Local model**. Orbit checks what your browser can run and prefers a model that is ready to use.
2. For a CPU or WebGPU model, choose **Download model** if prompted. Review the size and file sources before confirming. The hosts can see your IP address and the requested files. Orbit sends no prompt with the download.
3. Choose **Try example** or write a short brief. Review the model and language, then generate. Small models can invent facts and make grammar mistakes. Review each slide before applying the draft.

The line under the model selector shows how Orbit runs the selected model. **Browser · CPU · WebAssembly** uses the processor. **Browser · GPU · WebGPU** uses the graphics adapter. Chrome manages Gemini Nano and decides which hardware to use.

| Local model | When to try it | Approximate download |
|---|---|---|
| SmolLM2 135M · CPU | Short English text or limited memory | 110 MB |
| Qwen2.5 0.5B · CPU | Multilingual text, including German, without WebGPU | 500 MB |
| Qwen2.5 0.5B · WebGPU | GPU acceleration on a compatible device | 297 MB |
| Gemini Nano · Chrome | Eligible devices with [Chrome’s Prompt API](https://developer.chrome.com/docs/ai/prompt-api) and support for the selected language | Browser-managed, potentially several GB |

The two listed CPU models come from Hugging Face and share a [wllama](https://github.com/ngxson/wllama) runtime from jsDelivr (about 10 or 17 MB depending on the browser). The WebGPU version of Qwen uses [WebLLM](https://webllm.mlc.ai/) and downloads separate files from jsDelivr, GitHub and Hugging Face. Orbit verifies these downloads before use. Running a model can require substantially more memory than its download size.

**Use your own GGUF.** Under **Models & storage**, choose **Open GGUF file** and pick one trusted, compatible chat model up to 2 GiB. Start with a small quantized instruction model. Orbit reads the file locally. By default, reopen it after reloading the page. To save a copy for later, check **Keep a copy in this browser** before choosing the file. If prompted, choose **Download runtime** to get the shared CPU runtime.

### Why WebGPU can be unavailable in Firefox

Open **Models & storage → Local model requirements**. Firefox and other browsers can expose WebGPU while the selected adapter lacks a feature or limit required by Qwen. Orbit shows the reported values alongside the minimums. For example, **Storage buffers 8 / 10** means the adapter offers eight buffers per shader stage and this runtime needs ten.

- Use HTTPS or localhost. Update your browser, check hardware acceleration and allow site storage. Browser policy and graphics drivers can affect which adapter is available.
- Qwen’s WebGPU build needs `shader-f16`, 32 KiB of workgroup storage, 10 storage buffers per shader stage, 256 MiB buffers and 128 MiB storage buffer bindings. Even with those limits, a busy GPU can run out of memory.
- Choose a **CPU** model to run locally without WebGPU. This requires WebAssembly SIMD, exception handling and workers. If memory is tight, try SmolLM2 with a short English brief. If no model is available, choose **Paste outline · Offline** in **Create slides**.

## Manage model storage

Open **AI → On this device → Models & storage** to check the space used by Orbit AI, the estimated space available to this site and individual download states. The available estimate depends on your browser’s quota. Chrome manages Gemini Nano separately, so Orbit cannot report its size or remove it.

- **Delete model** removes the selected copy from this browser after confirmation. **Close file** releases a temporary GGUF. Both leave the original file alone. Use **Remove** in the list to delete individual saved copies or the shared CPU runtime. Removing the runtime requires another download before any GGUF model can run.
- Choose **Clean up** when offered to reclaim space from incomplete downloads, recognized obsolete files and unused runtime files. This works even if WebGPU is no longer available. Presentations, prompt history and original GGUF files stay intact.
- Before going offline, check both the editor and model, then test generation without a connection. Browser storage is specific to the site and profile. Private windows and standalone files can have storage restrictions, and browsers may evict cached files. Back up your presentations before clearing site data.

### Use a server on this computer

If you already run **Ollama** or **LM Studio**, Firefox, Chrome and Safari can use the same installation. Start the server and open Orbit at [http://127.0.0.1:3000/](http://127.0.0.1:3000/) with [the local preview](development.md).

1. In **AI → Models & storage**, choose **Ollama** or **LM Studio**. This opens **Custom provider**. If a custom connection is already configured, choose **Forget connection** first.
2. Select **Find models**. Orbit requests model names from `http://localhost:11434/v1/models` for Ollama or `http://localhost:1234/v1/models` for LM Studio, without a key, prompt or deck. If the server requires authentication for its list, enter the model ID manually. For another port use **Other compatible API**.
3. Review the model and address, then choose **Use for this tab**. Generating sends your input to the selected server. Check that the model runs locally if you want to keep your input on this device. A server may also offer hosted models.

With Ollama, **Check CPU/GPU** reads the [running model list](https://docs.ollama.com/api/ps) without generating text. If your model is unloaded, generate some text and check again. The figures describe how much model memory Ollama reports on the GPU. They cannot measure the share of computation run on each processor.

For a model selected via **Find models**, **Delete from Ollama** asks for confirmation before [removing it from the server](https://docs.ollama.com/api/delete). This affects every app using that installation. **Forget connection** clears Orbit's connection and keeps the model installed. Manage [LM Studio models](https://lmstudio.ai/docs/developer/rest) in LM Studio and cloud models at their provider.

If the connection fails, check the server is running, the browser allows connections to localhost and the server allows the editor’s exact origin. A standalone file may have a restricted origin. Try the local preview before changing server settings.

## Optional providers

Choose **Change provider** to use **OpenRouter** or **Custom provider**. Orbit remembers your choice until reload. Switching sends no prompt. During remote generation, OpenRouter and its selected provider, or your confirmed custom server, receive task instructions and the relevant inputs described below. Stopping a request may still incur charges.

To use ChatGPT manually, open **Change provider** with **OpenRouter** selected and check **Use ChatGPT by copy and paste instead**. Choose **Prepare prompt**, review what to copy into ChatGPT, paste the reply and choose **Review response**. This works without an API connection.

- Under **OpenRouter**, expand **Text model** to enter a model ID or choose **Browse models** to search the public catalog and compare token prices. GPT-4.1 mini is the default. Choose a text Chat Completions model with a provider that allows private routing. Connect through [OpenRouter OAuth with PKCE](https://openrouter.ai/docs/guides/overview/auth/oauth). In a standalone file, paste the single-use authorization code back into Orbit when prompted. Generation uses your OpenRouter credits. A [linked provider](https://openrouter.ai/docs/guides/overview/auth/byok) may charge separately. A one-hour key with a nonrenewing limit of at most $1 stays in tab memory until disconnect, expiration or page exit. Disconnect removes the local session. Revoke issued keys at [OpenRouter settings](https://openrouter.ai/settings/keys). No Orbit API key is required.
- **Custom provider** sends requests directly to a trusted OpenAI-compatible Chat Completions endpoint. Choose OpenAI, OpenRouter, Ollama, LM Studio or Other compatible API. Check the base URL including the API version (e.g. `https://example.com/v1`), its model ID and any required key. For text tasks Orbit appends `/chat/completions`. Choose **Use for this tab** to confirm the destination. Only generation sends your prompt. The server must allow the editor origin through CORS and accept non-streaming JSON responses. For local servers use a loopback address, allow the specific Orbit origin and grant browser local network access if requested. Remote servers require HTTPS. Model features and context limits vary.
- **Credentials** stay in page memory. Local prompt history can include provider and model names. Use a short-lived, restricted personal credential only on a trusted installation. Anyone controlling scripts on the page could access it. Use a controlled gateway for shared or production credentials. Clear the custom session with **Forget connection** or reload. Orbit’s temporary key limit applies only to its built-in OpenRouter connection.
- **Hosting** requires the full static bundle, including `ai-cloud.html` at the same path level as the editor. Allow its OAuth callback query parameters. Exclude these query strings from access logs and analytics. Serve the editor without third-party scripts. A restrictive CSP must allow the model file hosts, blob workers and WebAssembly for CPU and WebGPU models, and connections to openrouter.ai for cloud generation. Allow specific trusted custom providers in connect-src as needed. Neither model files nor cloud credentials are bundled into an Orbit export.

## OpenRouter sign-in

The standalone HTML file can edit offline. **OpenRouter requires internet access.** In **AI → Change provider → OpenRouter**, choose a model, click **Connect OpenRouter**, follow the link and approve a one-hour key with a positive, nonrenewing limit of at most $1. Paste the fresh authorization code into the same tab where you started. Signing in sends no presentation content.

**Wrong account?** Once connected, choose **Switch account** at the bottom of the Orbit AI dialog. This clears the temporary key from this tab. Open the dashboard link, then use the [OpenRouter account menu](https://learn.openrouter.ai/courses/what-is-openrouter/create-an-account) to choose the funded account or organization. For a different login, sign out on OpenRouter and sign back in there. Return to Orbit, choose **Reconnect OpenRouter** and authorize a fresh key. Check your prompt and model before generating. Reconnecting never resends a request.

**Disconnect** clears Orbit’s temporary key and leaves the OpenRouter website signed in. To invalidate a key on the server, revoke it in [OpenRouter settings](https://openrouter.ai/settings/keys). For a personal API key entered through **Custom provider**, use **Forget connection**.

If you see **402** while connecting, read the failed step. **Code exchange** means Orbit could not obtain a key. **Key verification** means Orbit could not verify the issued key. Check that the selected OpenRouter account and workspace are the ones you funded. The key allowance shown in Orbit is a snapshot from the last check, separate from your [OpenRouter account balance](https://openrouter.ai/docs/api_reference/limits). Remove unused keys in [OpenRouter settings](https://openrouter.ai/settings/keys). Start again with a fresh code.

To skip the code exchange, choose **Use existing API key** or **Change provider → Custom provider → OpenRouter**. This preset keeps private routing and uses `https://openrouter.ai/api/v1`. Enter a restricted key in **API key**, check the model, then choose **Use for this tab**. Orbit sends nothing until you generate. The key’s own spending and expiry settings apply. Orbit’s temporary $1 limit does not cover this option. Use **Forget connection** to clear the key.

## Create slides

**Try the sample without credits.** Choose **Design offline** on the welcome bar or in **File**, then **Load sample**. You can also use **AI → Create slides → Paste outline · Offline**. Try **Gallery** and **Midnight**, then **Preview offline** to follow a fox on the last tram. Click the slide counter to see all five slides or [compare looks](#compare-looks). This path needs no sign-in or model, sends no AI requests and skips prompt history.

**Compare examples.** Before loading, choose **The last tram**, **Water cycle** or **Library hours**. The sample text appears as a placeholder. Entering your own text hides the load action. **Read examples alongside your outline** opens a read-only reference, and **Resume editing** returns to the selected text. **Compare color themes** shows the eight palettes and an automatic option.

**Present a lesson.** Open [Water cycle](http://127.0.0.1:3000/?demo=water-cycle) on a local server. Press the right arrow to reveal the next build or move forward. On the first screen, use the chapter names for section starts and the illustrated labels for the two detail stops and the closing activity. [Open the template](http://127.0.0.1:3000/?template=water-cycle) to edit the slides, drawings and teaching notes. The standalone presentation HTML omits the notes.

For a hosted editor, check **File → Ready offline** before disconnecting. Wait until the editor is cached before closing it. Save the project or download the outline before you leave the draft.

Use **Back** from an offline preview to edit the source. When you select **Preview offline** again, matching slides keep their photos, notes and design changes. This draft stays in memory until you close the dialog.

For your own offline draft, paste up to 12 slide titles, one per line. Indent details beneath each title. Start chapters with `#` and a space. The outline determines the slide count.

### Check and edit a draft

These controls work locally on both generated slides and pasted outlines. During playback, **Esc** returns to the slide review. Closing an edited slide draft with **Esc** or **×** asks for confirmation. Download the outline before leaving to keep a text copy.

1. Expand **Draft check**. Select a suggestion to jump to the slide and select the affected text. Orbit flags repeated titles within the same written chapter, titles longer than 70 characters and details longer than 300. A general opening or closing title with supporting text also gets a suggestion on drafts of three or more slides. You can keep intentional repetitions. Review facts and sources yourself.
2. Enter a **Time budget** in whole minutes. The estimate uses 120 words per minute with at least five seconds for each slide. It counts speaker notes when present, otherwise the title, details and points. It excludes unscripted pauses and camera travel. The estimate under the notes links back to the budget. The collapsed check also shows any overrun. [Rehearse](presenting.md) for actual timing.
3. Use **Move slide up** or **Move slide down** to reorder within a chapter. Notes, images and motion choices move with the slide. To rearrange whole chapters, move the heading and its slides together. Identical text within a chapter is ambiguous when pasted. Use the buttons for these slides.
4. **Download outline (.txt)** saves exactly the text in the outline, including any private text typed there. Separate notes, images and style choices stay out of the file. Paste its contents into **Design offline** to start a new draft.
5. Review the preview and apply. Save an editable `.orbit` project to keep the full presentation including speaker notes. You can undo the insertion in one step.

### Draft with AI

In **Story outline**, open **Compare three story angles**. Each choice shows its opening and ending. Select one to inspect the full sequence and suggested visual argument. A text-only brief hides the illustration suggestion. These are instructions for a model and results may vary.

The first menu in Orbit AI switches tasks. Choose **Create slides** and describe the topic, audience and takeaway. Choose **3 to 8 slides**, a tone and a language. For an editable example, leave the brief empty, select a **Story approach** and choose **Try example**.

Choose **Only use my information** for a data brief. Write out observations, uncertainties and any closing question in the language you want to present. Orbit asks for continuous excerpts, checks each title against its supporting passage and drops extra model fields such as speaker notes. The original language takes precedence over tone, storytelling and translation. If the reply contains unsupported wording, add the missing evidence or request fewer slides. You can review a shorter draft or go back to supply more facts. Use **Compare with your input** to check the original text and any table alongside the draft. Check the context and conclusions yourself. The text and timing checks cannot establish whether a claim is true.

Open **Customize design** to adjust the presentation style and tone. Under **Creative direction**, try **Magazine** for a feature story, **Gallery** for scenes, **Blueprint** for a process or **Kinetic** for bold contrasts. **Auto** uses your topic. Adjust **Creativity** and expand **Audience, text, colors & pace** to refine the draft. **Surprise me** changes the visual style, story approach and theme.

Use **Story approach** to pitch an idea, explain a concept, tell a story, investigate, run a workshop or weigh two sides. **Story outline** previews one suggested step per slide locally. Use **Try another angle** to shift an investigation from a gap in the evidence to an apparent contradiction, for example. Each of the six approaches has three sequences. Changing the angle preserves the visual style. Model wording can vary.

For **Bar**, **Line**, **Donut**, **Table** or **Metric**, paste 2–10 label and number pairs under **Add chart data**. Separate columns with commas or tabs. Donut needs nonnegative values and at least one positive value. Otherwise Orbit uses Bar. Remote drafts send these values to the model. To keep chart cells local during generation, use [Visual](#visual).

Local models draft an outline. CPU and WebGPU models can also suggest built-in artwork. Compatible remote models can propose layouts, themes, key points, speaker cues and motion in the same request.

### Slide images and cost

With OpenRouter, check **Slide images** before drafting. Pictures cost extra.

- **Review suggestions** is the default. Drafting makes no image requests. Open **Choose slides & edit prompts** in review to check prompts and [image prices](#image). **Generate** sends only checked prompts.
- **Generate automatically** authorizes paid requests before prompt review for one draft only. Check the estimate on the draft button. The limit is **1 picture for 3 slides, 2 for 4–5 slides or 3 for 6–8 slides**. Chart data disables this option. If the returned slide count differs, Orbit warns you and skips automatic images. Even after correcting the count, you need to choose **Generate** to request pictures.
- **Built-in artwork only** skips picture suggestions and uses editable Orbit graphics.

Orbit recognizes phrases such as “text only”, “no images” and “keine Bilder” in the brief and turns off automatic image requests. For a guaranteed choice regardless of wording, select **Built-in artwork only** before drafting.

### Review slides

Click an outline title or a thumbnail under the slide counter. Edit the outline, **Slide layout**, artwork, points and speaker notes locally. Check facts before applying.

- Choose **Statement** for a short message in large type without artwork. Use the title for the main point. For an entire text-only draft, try **Compare looks → This slide** to switch between centered, low, split-column and top-aligned type.
- Give **Comparison** two points, or **Process** and **Diagram** two to four. Supply exact wording for a quote.
- With chart data, choose **Slide layout → Metric**, then pick a row under **Highlight a value**. **Auto** uses a label matching the title or details, falling back to the first row. If several rows match, Orbit shows the full chart until you choose one.

### Use your own photos

Choose **Use my photo** on a Hero, Section, Editorial or Closing slide. Select a JPEG, PNG or WebP, then update the **Image description**. Under **Picture framing**, show the whole picture, fill the available space, or try a circle or arch. Change the crop later in the editor.

Orbit resizes the photo to a JPEG on your device. Transparent areas become white. Photos are excluded from AI requests and saved looks. Once you apply a draft, the embedded JPEG travels with the project and the standard offline presentation. Use **Restore built-in artwork** to remove a picture before applying.

### Compare looks

Open **Compare looks** to preview the selected slide locally without credits. Compare up to four styles under **Visual style** or eight palettes under **Color theme**. Orbit shows the choices that fit. Either choice applies to the whole draft. **This slide** changes only the selected slide, offering up to four arrangements depending on what fits.

On an illustrated slide, choose **Compare looks → Artwork** to compare graphics with your own title and caption. Pick a card to update only the current slide. Photos and structured layouts keep their content. Select **Undo look** or press Ctrl+Z (Command+Z on Mac) while focused on a preview card. Use **Rain** and **Evaporation** for two distinct parts of a water cycle.

For a recurring illustration, try “Use the same fox on every slide, with different layouts.” This applies to Orbit’s built-in illustrations. Charts and photos keep their own content.

**Remix deck** tries another arrangement while keeping text, notes and pictures. **Undo look** reverses remixes, comparison choices, visual style changes and applied saved looks.

**Save look** keeps the visual style, theme, presentation style, motion, pace and deck variation in this browser. Under **Saved looks** in **Create slides** or review, reuse or remove any of the latest 12 designs. Saved looks exclude text, pictures and individual slide edits.

### Story path and timing

Change **Presentation style** in review without regenerating. Under **Story path → Canvas layout**, try **Radial** to arrange chapters around a linked overview.

| Presentation style | Canvas and playback |
|---|---|
| **Auto** | Starts with a suggested arrangement. Choose Map, Radial, Row or Timeline. |
| **Zoom map** | Choose Map or Radial. By default the camera moves smoothly within topics and pulls back between chapters. |
| **Classic slides** | Starts on the first slide. Frames sit in one row with cuts by default and no added overview. |

In **Zoom map**, moving a chapter break moves the automatic camera pullback. A camera move you set under **Speaker notes & camera** stays on that slide.

With **Auto** or **Zoom map** and motion enabled, choose **Add close-ups** and check details to visit after their slides. **Pull back after each chapter** adds a wide view for chapters with at least two slides. Recheck fixed camera regions after moving frames.

The automatic selection suggests up to three details across eligible chapters. Use **Preview** beside a selected detail to see its static framing at the player’s 16:9 reference size. **Preview close-up** switches back to the full slide. Changing pace updates the travel estimate for these extra stops. It excludes other transitions, speech and pauses. Rehearse with **Play draft** to see how speech and movement overlap.

To specify an effect for the whole draft, try “Use fade on every slide” or “Nutze Überblenden auf jeder Folie.” “No animations” or “Keine Animationen” starts with **Motion → None**. You can still change this in review.

Choose **Subtle** or **Cinematic** under **Motion**, then set **Motion pace**. Pick a slide’s camera move under **Speaker notes & camera**. Expand the timing summary below **Animation** to adjust entrance duration, camera travel and bend. **Smooth** adds a zoom-out setting. **Motion → None** removes entrances and uses cuts throughout.

For multiple groups, try **Reveal → On each click**. Use **Preview animation** and **Next build** to check each step or chart row with its labels. **Together**, **One by one** and **Stagger** play in one click. **Step (ms)** spaces staggered starts.

### Preview and apply

**Play draft** previews camera moves and reveals. **Stop preview** returns to editing. Check **Destination** if offered, then choose **Preview slides** to inspect chapters. From there, **Back to design** lets you revise. Previews leave the deck unchanged. Choose **Create deck** for a new presentation or **Apply chapters** to append slides to this one.

## Visual

Choose **AI → Visual** to create editable artwork from a brief of up to 2,000 characters. For a sequence, choose **Flowchart**. For a central idea with branches, choose **Concept map**. Describe 2–6 steps or related topics. **Auto** chooses between those two layouts.

For a **Bar chart**, **Line chart** or **Table**, select **Chart or table**. Paste 2–10 rows under **Chart data**, each with one label and 1–3 numbers separated by commas or tabs. Describe the comparison or trend in the brief. Only the brief, visual type and language go to the model with the task instructions. Orbit fills in the chart cells locally. Keep private values out of the brief.

Choose **Create visual**. In the preview, adjust **Layout**, **Accent color**, the title and the labels or data without generating again. **Insert visual** adds a **New frame in this story** by default. Choose **Current frame or canvas** to use an unlocked frame or the free canvas. Use **Ungroup** to edit individual diagram parts. Keep charts and tables grouped and use **Edit chart** or **Edit table**. One Undo removes the insertion.

## Image

Choose **AI → Image**, select **Use OpenRouter** if prompted, pick an **Image model**, describe the picture and choose **Generate image**. Review it and enter an **Image description**. Under **Insert into**, Orbit selects **Current frame or canvas** when available. Choose **New frame in this story** for a separate slide. Orbit defaults to that option if you select a locked frame or a story stop such as a wide shot. Choose **Insert image** to embed a JPEG you can move, crop or replace. Undo removes the insertion.

In OpenRouter drafts with image suggestions enabled, Hero, Section, Editorial and Closing layouts accept generated pictures. To work on one slide, open **Generate image**, edit the prompt or choose **Use slide title**, then generate. Check each **Image description** against the picture or choose **Restore built-in artwork**.

Choose **MAI Image 2.7 Flash** (default, about $0.01 per picture) or **Gemini 3.1 Flash Lite Image** (about $0.034). Estimates assume short prompts. Actual charges can vary. Each square picture uses one request to OpenRouter’s `/images` endpoint. The model receives the image prompt, which can include a slide title, and fixed drawing instructions. Orbit sends requests one at a time. If you stop or a request fails, completed pictures stay in the draft. You can retry the remaining selections or keep the built-in artwork.

Use the built-in OpenRouter connection or choose **Change provider → Custom provider → OpenRouter** and enter a text model ID and an OpenRouter key. The image picker works independently of the text model. The built-in one-hour credit cap does not cover custom keys. Manual ChatGPT mode cannot generate pictures in Orbit.

## Animate

**Try a motion style offline** works on an existing presentation, with no prompt, model or credits. Choose **AI → Animate**, check the stops to change, then expand the offline option. Pick **Guided tour** for smooth camera moves, **Step by step** for separate reveals or **Kinetic** for quicker movement. **Camera only** keeps existing entrances. Choose **Entrances only** or **Camera and entrances** to change how objects appear. Offline styles leave entrances on close-ups, regions and overviews intact. On frames, Orbit keeps a title or focal object visible on arrival. Step by step also preserves existing multi-click reveals. You can override these choices in review. Choose **Preview offline**, then review the changes starting at step 2 below.

1. In **AI → Animate**, check 1–12 stops on the active story path. Choose frames, close-ups, regions, wide shots or canvas views. Describe the movement and choose **Plan animation**. The model receives your direction, the selected stops’ positions and types, frame titles for full-frame stops, object counts and a description of relative camera travel.
2. Use **Preview** for one stop or **Play selected** for all checked stops. Each camera move starts at the preceding stop in the story, even if it is unchecked. The first move starts at the overview. **Replay** lets you check the camera and entrances together.
3. Adjust travel time, bend and easing. **Smooth** also lets you set the zoom-out percentage. For object motion, change the entrance duration, order and timing. **Trace path** lets you choose the entry direction and distance. A wipe takes its place when space is too tight.
4. Choose **Keep** separately for the camera or entrance to preserve that setting. Under **Edit objects**, uncheck groups to keep their existing effects and starting visibility. **Remove** clears both for the included groups. Uncheck a whole stop to leave it untouched.
5. Choose **Apply animation**. Orbit applies the reviewed camera moves. Unless you choose **Keep** for the entrance, it replaces the included groups’ effects and starting visibility. Edit the result in the Inspector or use Undo once to restore the previous settings.

## Revise deck

1. Choose **AI → Revise deck**. Pick **Improve wording**, **Shorten**, **Translate** or **Custom instructions**. Add up to 2,000 characters of direction. For translation choose a target or enter a language or region under **Other language…**. Orbit limits Gemini Nano targets to English, French, German, Japanese and Spanish, subject to browser support. CPU and WebGPU models process one field per request and leave suggestions unchecked. Their experimental translations can change names, dates or facts. For important translations select a stronger model and review every field. Try a single frame first.
2. Select **Whole deck**, the current frame selection or **Choose frames…**. Orbit looks for editable headings, text, image descriptions and media labels. It skips locked content and charts. Whole-deck revisions can also include the deck title, connection labels and active story titles. **Private speaker notes** is off by default and covers the active story only.
3. Choose **Review included text**. Check the destination and request count. Deselect any fields to exclude, then choose **Generate revisions** or **Translate**. The model receives instructions and checked text in batches with temporary field numbers. Media files stay in the editor. If a single field is too long, exclude it or shorten it before trying again. Each remote request may incur charges. For manual ChatGPT use, copy and review one prompt and response at a time.
4. Use **Preview frames** to compare eligible frames with the selected changes. Review warnings about numbers and longer text. Edit the wording or uncheck changes. A filter leaves hidden selections intact. Review numbers, names and line breaks even when no warning appears. Use **Try another model** to run another revision after checking the inputs again. **Compare drafts** lets you switch among the last four results while this dialog is open.
5. Choose **New copy** to keep the original in the local library, or **Current deck** to apply the selected edits in one undo step. The new copy retains all routes and notes, including notes excluded from generation. If the local library is unavailable, choose **Current deck**. Frame changes appear in every route using that frame. Run **Check → Audience preview** to inspect line wrapping and emphasis after applying.

## Prompt history

Open **AI → History** to search by text or model, filter by task and pin up to 10 favorites. **Reuse** opens the prompt for editing without sending it or switching providers. Check the current model and selection. Reusing a draft restores the slide count, tone, language, presentation style and creative choices. Add chart data again and review image settings. History never authorizes automatic images. Reusing a revision resets the scope to the whole deck and unchecks speaker notes.

Prompt saving is off by default. To enable it, open **AI → History** and choose **Enable saving**. Previously saved entries remain available while saving is paused. Anyone using this browser profile on this site can see up to 40 prompts across decks, along with settings such as the provider and model name. Orbit can save text you type or paste before a request succeeds. A revision with no typed instructions saves its action, target language and model settings. Standalone image prompts, Visual briefs and animation directions can be saved. Image prompts entered inside a slide draft stay out of history. Orbit excludes selected deck text, chart cells, model responses and connection credentials from history. Keep secrets out of prompts.

Choose **Pause saving** before entering sensitive material. Delete an entry or choose **Clear all** to remove all entries, including pins. This affects local history only. Deck files and audience exports omit prompt history. Deleting a deck leaves prompt history intact. If browser storage is unavailable, changes may last only until reload.

## Other AI tasks

**Rewrite** uses the text you select or paste, up to 2,000 characters. Select a heading or an unlocked, ungrouped plain text box to replace it directly. Review the result before choosing **Replace text**, **Insert text** or **Copy text**, as available.

**Shorter talk** uses your brief and up to 60 checked frame titles. Choose 1, 3, 5 or 10 minutes, then review the proposed order and speaker cues. Orbit suggests a route name in your interface language. You can edit it before choosing **Add route**. This makes the new route active and keeps the original. Suggested speaking times do not control playback.

**Ask Orbit** searches a built-in feature guide as you type. For questions about sharing presentations with private notes, Orbit displays the local export rules and a link to **Export**. The editable project includes notes. PDF and PowerPoint omit them automatically. Expand suggestions or open the suggested editor tools without a model. Generation sends a question and reference text to the selected model. Local models use a shorter set of matching entries. CPU and WebGPU models choose an existing topic and display its exact English instructions. The guide contains no project data. Update `ai-features.js` alongside Help and Finder when adding features. Run `tests/js/ai_features.mjs` with Node to check coverage. Ask Orbit answers questions without editing your deck.

See [Verify](testing.md) for simulated provider tests and optional live checks.
