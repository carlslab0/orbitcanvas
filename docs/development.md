[Orbit](../README.md) / [Guides](README.md)

# Develop Orbit

Run `python3 serve.py` from the checkout with Python 3.11 or newer. Open [the local editor](http://127.0.0.1:3000/). Edit an ES module or stylesheet, then reload. The editor runs in the browser. The Python script serves static files on the loopback interface. Projects and versions stay in browser storage.

## Project map

| Location | Responsibility | Start here |
| --- | --- | --- |
| [web/](../web/) | Browser entry points, global styles and boot sequence | [HTML](../web/index.html) · [Editor wiring](../web/app.js) |
| [web/i18n/](../web/i18n/) | Language selection and interface messages | [Registry](../web/i18n/index.js) · [German](../web/i18n/de.js) |
| [web/core/](../web/core/) | Project format, camera geometry and reveal timing | [Model](../web/core/model.js) · [Timeline](../web/core/animation.js) |
| [web/canvas/](../web/canvas/) | Shapes, text, drawing, images, charts, layers and layout | [Object transforms](../web/canvas/creative.js) |
| [web/story/](../web/story/) | Routes, stops, chapters, camera paths and storyboard | [Chapters](../web/story/chapters.js) |
| [web/present/](../web/present/) | Playback, presenter tools and the audience window on a second display | [Playback](../web/present/playback.js) · [Local recap](../web/present/recap.js) |
| [web/ai/](../web/ai/) | Provider connections, prompts, draft design and approval | [AI dialog](../web/ai/ai.js) · [Creative flow](#ai-creative-flow) |
| [web/files/](../web/files/) | Local projects, versions, import and offline readiness | [Library](../web/files/library.js) · [Versions](../web/files/revisions.js) |
| [web/export/](../web/export/) | PowerPoint, video, PDF, images and audience files | [Export dispatch](../web/export/exports.js) |
| [web/ui/](../web/ui/) | Templates, examples, command search and preflight checks | [Templates](../web/ui/templates.js) |
| [web/assets/](../web/assets/) | Bundled third-party code and its licenses | [PDF tools](../web/assets/media-LICENSE.txt) · [Export tools](../web/assets/EXPORT-LICENSES.txt) |
| [serve.py](../serve.py) | Local static file preview | [Browser assets](../tools/browser_assets.py) |
| [tools/](../tools/) | Standalone HTML and static site packaging | [Single file](../tools/portable.py) · [Static archive](../tools/build_site.py) |
| [examples/](../examples/) | Generate editable sample projects | [Bloom](../examples/bloom.mjs) |
| [tests/](../tests/) | [JavaScript](../tests/js/), [Python](../tests/python/) and [browser scenarios](../tests/browser/) | [Test guide](testing.md) |

## Branches and releases

The `collaborative` branch preserves 0.41.0-alpha.3. The local editor line starts on `v0.50.0`. For routine changes, use a short-lived branch and open a pull request against the intended base. Before deleting a merged branch, verify that it has no outstanding commits or open pull requests.

The [agent notes](agents/README.md) collect decisions, test results and simulated user feedback in German. Keep them separate from the guides and the application.

Tag the exact commit that passed the [release checks](testing.md) with its version, such as `v0.50.0`. Keep published tags fixed. Link to a tag or commit when documenting a past build.

## Add a feature

1. Place the behavior and its styles together in the relevant folder. Keep the editor entry point focused on wiring events and shared state. For a small example, see [offline status](../web/files/offline-status.js) and its [tests](../tests/js/offline_status.mjs).
2. Import browser code using relative paths with explicit `.js` extensions. Keep dynamic module names literal so [the standalone builder](../tools/portable.py) can resolve them. Link stylesheets from [index.html](../web/index.html). Use distinct CSS filenames because the portable editor looks up styles by filename.
3. List new client files in [offline.js](../web/offline.js). The local server, cache and builders share that list. Keep the worker, editor and [OpenRouter callback](../web/ai-cloud.html) at the site root.
4. For a saved field, check [model parsing](../web/core/model.js), undo, older decks, [local recovery](saving.md) and audience exports. Confirm which data should remain private.
5. Update [Help](../web/help.html), the relevant [guide](README.md) and [Ask Orbit](../web/ai/ai-features.js) for new user-facing controls. Run the [core checks](testing.md#core-checks) and exercise the feature in both the served and standalone editors.

## AI creative flow

Use the [offline sample](ai.md#create-slides) to trace a draft through review without a provider.

| Stage | Modules |
| --- | --- |
| Choose a direction | The [settings module](../web/ai/ai-creative-settings.js) defines the choices and defaults. The [creative panel](../web/ai/ai-creative-ui.js) and prompt builder share [storyBeats](../web/ai/ai-story-arcs.js) for the suggested outline. |
| Build a plan | [storyboard](../web/ai/ai-storyboard.js) checks model suggestions. [outlinePlan](../web/ai/ai-outline.js) reads a pasted outline. Both produce an outline and one entry in `specs` per slide. |
| Compose slides | [Review](../web/ai/ai-review.js) calls [designSlides](../web/ai/ai-design.js) for preview and approval. [composeDirected](../web/ai/ai-compositions.js) builds editable frames and groups objects for [animation](../web/ai/ai-animation.js). |
| Compare and remix | [setupLooks](../web/ai/ai-looks.js) changes design settings locally. [previewAlternatives](../web/ai/ai-alternatives.js) renders the selected slide with `previewFrame`. The [look library](../web/ai/ai-look-library.js) stores design settings including the deck variation. |

### Change a story sequence

In [ai-story-arcs.js](../web/ai/ai-story-arcs.js), give each angle an opening, six intermediate steps and an ending. Test the shortest version first. Three slides use steps 1, 5 and 8. Four slides use 1, 3, 6 and 8. Add German strings for new steps in [de.js](../web/i18n/de.js) and run `node --test tests/js/ai_story_beats.mjs`.

### Add a visual style

Add a stable key to `creativeChoices.direction` and a matching icon in the creative panel. Follow `gallery` through [direction](../web/ai/ai-direction.js) for palettes, prompt guidance and motifs. Add the image framing in `ai-storyboard.js`, fallback artwork in `ai-design.js`, spread order in `ai-compositions.js` and motion profile in `ai-animation.js`. [Test that each preview matches the applied slide](../tests/js/ai_alternatives.mjs) for the same variation.

### Add an entrance animation

Register the preset in `entrances` in [ai-animation.js](../web/ai/ai-animation.js). Map it to native effects in `animateVisit` and handle it in `animateStop`. Generate object targets and paths locally. Update the [Animate prompt](../web/ai/ai-animate.js) and check [draft timing and reduced motion](../tests/js/ai_draft_motion.mjs) and [existing stops](../tests/js/ai_animation.mjs).

## Add a language

1. Create a module such as `web/i18n/fr.js` exporting a plain object. Copy keys from [the German catalog](../web/i18n/de.js). Use the exact English message as the key. Untranslated keys use the source string.
2. Import the module in [the registry](../web/i18n/index.js) and add an entry such as `{ code: 'fr', name: 'Français', messages: french }`. Use a lowercase base language code and the native name. The picker and system matching use this list.
3. Add `'./i18n/fr.js'` to [the offline manifest](../web/offline.js). This includes it in the local preview, static archive, service worker and portable editor. Optional translated help belongs in a matching `help-fr` template in [help.html](../web/help.html), using the existing section IDs and translated title and back link. Without a translated guide, readers see the English reference.
4. Add regional and fallback cases to [the language tests](../tests/js/languages.mjs). Check narrow screens, the offline file and the exported reader using the [browser tests](testing.md#language-checks).

For example, the new module can start small.

```js
export default {
  'File': 'Fichier',
  'Language': 'Langue',
  'Frame {0}': 'Cadre {0}',
};
```

Use `t('Frame {0}', number)` for runtime messages. Keep placeholders intact and choose complete singular and plural messages for counts. Keep markup out of translations. Escape dynamic content when building HTML. Use `bindMarkup` on static application markup before filling it with project data. Reserve `live: true` for panels that stay mounted for the entire editor session. Give options stable values. Keep project strings, identifiers, protocol fields and provider model IDs out of translation lookups.

For **Create slides**, translate the style names, entrance labels and suggested story steps. Keep option values such as `editorial` stable across locales. The [AI dialog](../web/ai/ai.js) selects the interface language for generated text only when the output language picker offers it.

The browser preference uses `orbit.ui.language` in local storage. System mode clears the override and checks each browser language in order, then falls back to English. It does not send language preferences to a translation service.

## Build and check a release

Use the Python standard library from the checkout root. The commands below put generated files outside the repository.

```sh
python3 tools/portable.py ../Orbit.html
python3 tools/build_site.py ../Orbit-site.zip
```

- **Standalone** embeds the editor, Help and export dependencies in one HTML file. Cloud requests still require a network connection.
- **Static site** puts `index.html` at the archive root. Preserve the folder layout. Use localhost or HTTPS for the offline cache.

Before publishing changes, align the version in the [editor](../web/index.html), [worker](../web/offline.js), [overview](../README.md) and [release notes](releases.md). Run the [browser checks](testing.md#browser-setup). To check an upgrade, supply a trusted source ZIP from an earlier release with the checkout under `orbit/`.

```sh
python3 tests/browser/offline_upgrade.py ../previous-release.zip
```

This checks that an open presentation survives the update, that the next launch works offline and that private notes stay out of the exported player.

For 0.50.0, the [packaging workflow](../.github/workflows/release.yml) runs only on a push of the exact release tag. It attaches both editor formats, the editable examples and checksums to an existing draft targeting that commit. It never publishes the draft or replaces existing files. Download and verify the assets before publishing. The site archive carries file timestamps and the water cycle example generates fresh object IDs, so compare extracted content and imported projects when checking a rebuild.
