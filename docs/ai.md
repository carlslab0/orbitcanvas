[Orbit](../README.md) / [Guides](README.md)

# Orbit AI

[Connect](#openrouter-sign-in) · [Create slides](#create-slides) · [Visuals](#visual) · [Images](#image) · [Animation](#animate) · [Revise](#revise-deck) · [History](#prompt-history)

Choose **AI** in the top bar or **File → Orbit AI**. On a phone, tap the arrow beside the deck name to open **File**. Each fresh page starts with **OpenRouter**. Open **Change provider** to choose **On this device** or **Custom provider**. Orbit remembers the provider when you reopen AI on the same page. Reloading resets it to OpenRouter. Opening the dialog or switching providers sends no prompt.

Seven tasks can run locally. **Image** and slide illustration requests require OpenRouter. To use ChatGPT manually, open **Change provider** with **OpenRouter** selected and check **Use ChatGPT by copy and paste instead**. Choose **Prepare prompt**, review what to copy into ChatGPT, paste the reply and choose **Review response**. This works without an API connection. On a shared computer, check [History](#prompt-history) before entering private text.

On-device prompts stay in the browser. During remote generation, OpenRouter and its selected provider, or your confirmed custom server, receive task instructions and the relevant inputs described below. Stopping a request may still incur charges. On a shared working deck, only owners and editors can use Orbit AI. Changes you approve sync like other edits.

- **On this device** runs a model in the browser. When both engines are available, choose one under **Local model**. On an Apple Silicon Mac use current Chrome on HTTPS or localhost. Qwen2.5 0.5B uses [WebLLM](https://webllm.mlc.ai/) in a worker. The explicit first download verifies about 297 MB of pinned files from jsDelivr, GitHub and Hugging Face, then caches them separately from the editor. It needs WebGPU with shader-f16, sufficient storage and GPU memory. [Chrome's Prompt API](https://developer.chrome.com/docs/ai/prompt-api) offers Gemini Nano on eligible devices. Hardware, language and browser policy determine availability. The editor’s **Ready offline** status does not guarantee that a model is cached. Test generation offline before relying on it.
- **OpenRouter** lets you search the public catalog, compare token prices or enter a model ID. GPT-4.1 mini is the default. Choose a text Chat Completions model with a provider that allows private routing. Connect through [OpenRouter OAuth with PKCE](https://openrouter.ai/docs/guides/overview/auth/oauth). In a standalone file, paste the single-use authorization code back into Orbit when prompted. Generation uses your OpenRouter credits. A [linked provider](https://openrouter.ai/docs/guides/overview/auth/byok) may charge separately. A one-hour key with a nonrenewing limit of at most $1 stays in tab memory until disconnect, expiration or page exit. Disconnect removes the local session. Revoke issued keys at [OpenRouter settings](https://openrouter.ai/settings/keys). No Orbit API key is required.
- **Custom provider** sends requests directly to a trusted OpenAI-compatible Chat Completions endpoint. Choose OpenAI, OpenRouter, Ollama, LM Studio or Other compatible API. Check the base URL including the API version (e.g. `https://example.com/v1`), its model ID and any required key. For text tasks Orbit appends `/chat/completions`. Choose **Use for this tab** to confirm the destination. Only generation sends the request. The server must allow the editor origin through CORS and accept non-streaming JSON responses. For local servers use a loopback address, allow the specific Orbit origin and grant browser local network access if requested. Remote servers require HTTPS. Model features and context limits vary.
- **Credentials** stay in page memory. Local prompt history can include provider and model names. Use a short-lived, restricted personal credential only on a trusted installation. Anyone controlling scripts on the page could access it. Use a controlled gateway for shared or production credentials. Clear the custom session with **Forget connection** or reload. Orbit’s temporary key limit applies only to its built-in OpenRouter connection.
- **Hosting** requires the full static bundle, including `ai-cloud.html` at the same path level as the editor. Allow its OAuth callback query parameters. Exclude these query strings from access logs and analytics. Serve the editor without third-party scripts. A restrictive CSP must allow the model file hosts, blob workers and WebAssembly for Qwen, and connections to openrouter.ai for cloud generation. Allow specific trusted custom providers in connect-src as needed. Neither model files nor cloud credentials are bundled into an Orbit export. Applied content follows ordinary deck sharing rules.

## OpenRouter sign-in

The standalone HTML file can edit offline. **OpenRouter requires internet access.** In **AI → OpenRouter**, choose a model, click **Connect OpenRouter**, follow the link and approve a one-hour key with a positive, nonrenewing limit of at most $1. Paste the fresh authorization code into the same tab where you started. Signing in sends no presentation content.

**Wrong account?** Choose **Switch account** at the bottom of the Orbit AI dialog. This clears the temporary key from this tab. Open the dashboard link, then use the [OpenRouter account menu](https://learn.openrouter.ai/courses/what-is-openrouter/create-an-account) to choose the funded account or organization. For a different login, sign out on OpenRouter and sign back in there. Return to Orbit, choose **Reconnect OpenRouter** and authorize a fresh key. Check your prompt and model before generating. Reconnecting never resends a request.

**Disconnect** clears Orbit’s temporary key and leaves the OpenRouter website signed in. To invalidate a key on the server, revoke it in [OpenRouter settings](https://openrouter.ai/settings/keys). For a personal API key entered through **Custom provider**, use **Forget connection**.

If you see **402** while connecting, read the failed step. **Code exchange** means Orbit could not obtain a key. **Key verification** means Orbit could not verify the issued key. Check that the selected OpenRouter account and workspace are the ones you funded. The key allowance shown in Orbit is a snapshot from the last check, separate from your [OpenRouter account balance](https://openrouter.ai/docs/api_reference/limits). Remove unused keys in [OpenRouter settings](https://openrouter.ai/settings/keys). Start again with a fresh code.

To skip the code exchange, choose **Use existing API key** or **Change provider → Custom provider → OpenRouter**. This preset keeps private routing and uses `https://openrouter.ai/api/v1`. Enter a restricted key in **API key**, check the model, then choose **Use for this tab**. Orbit sends nothing until you generate. The key’s own spending and expiry settings apply. Orbit’s temporary $1 limit does not cover this option. Use **Forget connection** to clear the key.

## Create slides

Give **AI → Create slides** a topic, audience and takeaway. Choose 3, 5 or 8 slides. For a chart or metric, paste 2–10 label and number pairs under **Add chart data**. Separate columns with commas or tabs. For remote drafts, the model receives those values. To keep chart cells local during generation, use [Visual](#visual).

| Presentation style | What the draft looks like |
|---|---|
| **Auto** | Starts with a suggested arrangement. Choose Map, Row or Timeline in the chapter planner. |
| **Zoom map** | A Prezi-style overview links to chapters. The camera moves smoothly within topics and pulls back between them. |
| **Classic slides** | A sequence like PowerPoint or Keynote starts on the first slide. Frames sit in one row with cuts by default and no added overview. |

Local models draft an outline. Qwen can also suggest built-in artwork. Compatible remote models can propose layouts, themes, key points, speaker cues and motion in the same request. Orbit fills in missing timing based on the layout and chapter.

With OpenRouter, choose **Slide images** before drafting. Orbit favors the opening and changes of topic for illustrations.

- **Review suggestions** is the default. Drafting makes no image requests. Open **Choose slides & edit prompts** to check the selected slides, edit prompts and compare [image model prices](#image). Choose **Generate** to send the checked prompts, or skip generation.
- **Generate automatically** authorizes paid requests before you see the suggested prompts. Check the estimate on the draft button. For this draft only, Orbit can request up to 1 picture for 3 slides, 2 for 5 slides or 3 for 8 slides. Adding chart data disables this option.
- **Built-in artwork only** skips picture suggestions and uses editable Orbit graphics.

Click a title to preview a slide. Edit the outline or switch styles without another request. Under **Animation**, open the timing summary to adjust **Reveal**, entrance duration and camera travel. Try **On each click** for a process or chart. **Preview animation** shows the first group, then **Next build** advances one step or data row at a time, keeping labels with their graphics. Set **Motion → None** to remove entrances and use cuts throughout.

Choose **Play draft** to see camera moves and reveals across the whole draft. **Stop preview** returns to editing. Check the destination, then choose **Preview slides** to inspect chapters. Apply or go **Back to design**.

## Visual

Choose **AI → Visual** to create editable artwork from a brief of up to 2,000 characters. For a sequence, choose **Flowchart**. For a central idea with branches, choose **Concept map**. Describe 2–6 steps or related topics. **Auto** chooses between those two layouts.

For a **Bar chart**, **Line chart** or **Table**, select **Chart or table**. Paste 2–10 rows under **Chart data**, each with one label and 1–3 numbers separated by commas or tabs. Describe the comparison or trend in the brief. Only the brief, visual type and language go to the model with the task instructions. Orbit fills in the chart cells locally. Keep private values out of the brief.

Choose **Create visual**. In the preview, adjust **Layout**, **Accent color**, the title and the labels or data without generating again. **Insert visual** adds a **New frame in this story** by default. Choose **Current frame or canvas** to use an unlocked frame or the free canvas. Use **Ungroup** to edit individual diagram parts. Keep charts and tables grouped and use **Edit chart** or **Edit table**. One Undo removes the insertion.

## Image

Choose **AI → Image**, pick an **Image model**, describe the picture and choose **Generate image**. Review it and enter an **Image description**. Under **Insert into**, Orbit selects **Current frame or canvas** when available. Choose **New frame in this story** for a separate slide. Orbit defaults to that option if you select a locked frame or a story stop such as a wide shot. Choose **Insert image** to embed a JPEG you can move, crop or replace. Undo removes the insertion.

During an OpenRouter draft, Hero, Section, Editorial and Closing layouts accept generated pictures. To work on one slide, open **Generate image**, edit the prompt or choose **Use slide title**, then generate. Check each **Image description** against the picture or choose **Restore built-in artwork**.

Choose **MAI Image 2.7 Flash** (default, about $0.01 per picture) or **Gemini 3.1 Flash Lite Image** (about $0.034). Estimates assume short prompts. Actual charges can vary. Each square picture uses one request to OpenRouter’s `/images` endpoint. The model receives the image prompt, which can include a slide title, and fixed drawing instructions. Orbit sends requests one at a time. If you stop or a request fails, completed pictures stay in the draft. You can retry the remaining selections or keep the built-in artwork.

Use the built-in OpenRouter connection or choose **Change provider → Custom provider → OpenRouter** and enter a text model ID and an OpenRouter key. The image picker works independently of the text model. The built-in one-hour credit cap does not cover custom keys. Manual ChatGPT mode cannot generate pictures in Orbit.

## Animate

1. In **AI → Animate**, check 1–12 stops on the active story path. Choose frames, close-ups, regions, wide shots or canvas views. Describe the movement and choose **Plan animation**. The model receives your direction, the selected stops’ positions and types, frame titles for full-frame stops, object counts and a description of relative camera travel.
2. Use **Preview** for one stop or **Play selected** for all checked stops. Each camera move starts at the preceding stop in the story, even if it is unchecked. The first move starts at the overview. **Replay** lets you check the camera and entrances together.
3. Adjust travel time, bend and easing. **Smooth** also lets you set the zoom-out percentage. For object motion, change the entrance duration, order and timing. **Trace path** lets you choose the entry direction and distance. A wipe takes its place when space is too tight.
4. Choose **Keep** separately for the camera or entrance to preserve that setting. Under **Edit objects**, uncheck groups to keep their existing effects and starting visibility. **Remove** clears both for the included groups. Uncheck a whole stop to leave it untouched.
5. Choose **Apply animation**. Orbit applies the reviewed camera moves. Unless you choose **Keep** for the entrance, it replaces the included groups’ effects and starting visibility. Edit the result in the Inspector or use Undo once to restore the previous settings.

## Revise deck

1. Choose **AI → Revise deck**. Pick **Improve wording**, **Shorten**, **Translate** or **Custom instructions**. Add up to 2,000 characters of direction. For translation choose a target or enter a language or region under **Other language…**. Orbit limits Gemini Nano targets to English, French, German, Japanese and Spanish, subject to browser support. Qwen 0.5B processes one field per request and leaves its suggestions unchecked. Its experimental translations can change names, dates or facts. For important translations select a stronger model and review every field. Try a single frame first.
2. Select **Whole deck**, the current frame selection or **Choose frames…**. Orbit looks for editable headings, text, image descriptions and media labels. It skips locked content and charts. Whole-deck revisions can also include the deck title, connection labels and active story titles. **Private speaker notes** is off by default and covers the active story only.
3. Choose **Review included text**. Check the destination and request count. Deselect any fields to exclude, then choose **Generate revisions** or **Translate**. The model receives instructions and checked text in batches with temporary field numbers. Media files stay in the editor. If a single field is too long, exclude it or shorten it before trying again. Each remote request may incur charges. For manual ChatGPT use, copy and review one prompt and response at a time.
4. Use **Preview frames** to compare eligible frames with the selected changes. Review warnings about numbers and longer text. Edit the wording or uncheck changes. A filter leaves hidden selections intact. Review numbers, names and line breaks even when no warning appears. Use **Try another model** to run another revision after checking the inputs again. **Compare drafts** lets you switch among the last four results while this dialog is open.
5. Choose **New copy** to keep the original in the local library, or **Current deck** to apply the selected edits in one undo step. The new copy retains all routes and notes, including notes excluded from generation. Shared decks and browsers without a local library offer only **Current deck**. Frame changes appear in every route using that frame. Run **Check → Audience preview** to inspect line wrapping and emphasis after applying.

## Prompt history

Open **AI → History** to search by text or model, filter by task and pin up to 10 favorites. **Reuse** opens the prompt for editing without sending it or switching providers. Check the current model and selection. Reusing a draft restores its presentation style. Add chart data again. Reusing a revision resets the scope to the whole deck and unchecks speaker notes.

Orbit saves prompts by default. Anyone using this browser profile on this site can see up to 40 prompts across decks, along with settings such as the provider and model name. Orbit can save text you type or paste before a request succeeds. A revision with no typed instructions saves its action, target language and model settings. Standalone image prompts, Visual briefs and animation directions can be saved. Image prompts entered inside a slide draft stay out of history. Orbit excludes selected deck text, chart cells, model responses and connection credentials from history. Keep secrets out of prompts.

Choose **Pause saving** before entering sensitive material. Delete an entry or choose **Clear all** to remove all entries, including pins. This affects local history only. Deck files and shared projects omit prompt history. If browser storage is unavailable, changes may last only until reload.

## Other AI tasks

**Rewrite** uses the text you select or paste, up to 2,000 characters. Select a heading or an unlocked, ungrouped plain text box to replace it directly. Review the result before choosing **Replace text**, **Insert text** or **Copy text**, as available.

**Shorter talk** uses your brief and up to 60 checked frame titles. Choose 3, 5 or 10 minutes, then review the proposed order and speaker cues. **Add route** makes the new route active and keeps the original. Suggested speaking times do not control playback.

**Ask Orbit** searches a built-in feature guide as you type. Expand suggestions or open the suggested editor tools without a model. Generation sends a question and reference text to the selected model. Local models use a shorter set of matching entries. Qwen chooses an existing topic and displays its exact English instructions. The guide contains no project data. Update `ai-features.js` alongside Help and Finder when adding features. Run `tests/js/ai_features.mjs` with Node to check coverage. Ask Orbit answers questions without editing your deck.

See [Verify](testing.md) for simulated provider tests and optional live checks.
