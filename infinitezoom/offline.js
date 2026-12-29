// One complete release, including normally lazy-loaded export dependencies.
// Never store user files, provider requests or third-party resources here.
const prefix = 'orbit-static-' + self.registration.scope;
// Keep each stable release separate from earlier versions and beta caches.
const version = prefix + '0.51.0-infinitezoom.1';
const cacheName = version + '-pages-d30fadd07cc6b2420c90f0e09333ecc330a25a55' + '-r15';
const assets = [
  './',
  // Editor and companion pages
  './ai-cloud.html',
  './app.js',
  './audience.html',
  './help.html',
  './index.html',
  './styles.css',
  // Infinite Zoom
  './zoom/actions.js',
  './zoom/art-editor.css',
  './zoom/art-editor.js',
  './zoom/art-import.js',
  './zoom/art-kit.js',
  './zoom/art-store.js',
  './zoom/builder-deck.js',
  './zoom/builder.css',
  './zoom/builder.js',
  './zoom/catalog.js',
  './zoom/city.js',
  './zoom/coffee.js',
  './zoom/desert.js',
  './zoom/diagram-editor.css',
  './zoom/diagram-editor.js',
  './zoom/diagrams.js',
  './zoom/ecosystem.js',
  './zoom/internet.js',
  './zoom/iss.js',
  './zoom/library.css',
  './zoom/library.js',
  './zoom/mind.js',
  './zoom/motifs.js',
  './zoom/rain.js',
  './zoom/recipes.js',
  './zoom/scene.css',
  './zoom/scene.js',
  './zoom/trace.js',
  './zoom/universe.js',
  // Languages
  './i18n/index.js',
  './i18n/de.js',
  // ai
  './ai/ai-alternatives.js',
  './ai/ai-animate.js',
  './ai/ai-animation.js',
  './ai/ai-brief.js',
  './ai/ai-city-art.js',
  './ai/ai-closeups.js',
  './ai/ai-cloud.js',
  './ai/ai-compositions.js',
  './ai/ai-cpu.js',
  './ai/ai-create.css',
  './ai/ai-creative-settings.js',
  './ai/ai-creative-ui.js',
  './ai/ai-creative.css',
  './ai/ai-custom.js',
  './ai/ai-design-art.js',
  './ai/ai-design.js',
  './ai/ai-device.js',
  './ai/ai-direction.js',
  './ai/ai-draft-checks.js',
  './ai/ai-drafts.js',
  './ai/ai-examples.js',
  './ai/ai-features.js',
  './ai/ai-fields.js',
  './ai/ai-history-ui.js',
  './ai/ai-history.css',
  './ai/ai-history.js',
  './ai/ai-image.js',
  './ai/ai-local-revision.js',
  './ai/ai-look-library.js',
  './ai/ai-look-shelf.js',
  './ai/ai-looks.js',
  './ai/ai-metric.js',
  './ai/ai-model-files.js',
  './ai/ai-models.js',
  './ai/ai-motion-styles.js',
  './ai/ai-order.js',
  './ai/ai-outline.js',
  './ai/ai-outline-ui.js',
  './ai/ai-palettes.js',
  './ai/ai-pictures.js',
  './ai/ai-presentation-style.js',
  './ai/ai-providers.js',
  './ai/ai-review.js',
  './ai/ai-revise.js',
  './ai/ai-revision-options.css',
  './ai/ai-revision-options.js',
  './ai/ai-revision-plan.js',
  './ai/ai-revision-ui.js',
  './ai/ai-revision.css',
  './ai/ai-route.js',
  './ai/ai-story-arcs.js',
  './ai/ai-storyboard.js',
  './ai/ai-structured.js',
  './ai/ai-tour.js',
  './ai/ai-visual.css',
  './ai/ai-visual.js',
  './ai/ai-webgpu.js',
  './ai/ai.css',
  './ai/ai.js',
  // assets
  './assets/jszip.min.js',
  './assets/media-pdf-worker.js',
  './assets/media-pdf.js',
  './assets/pptxgen.min.js',
  // canvas
  './canvas/backdrop.css',
  './canvas/backdrop.js',
  './canvas/charts.css',
  './canvas/charts.js',
  './canvas/creative.css',
  './canvas/creative.js',
  './canvas/drawing.css',
  './canvas/drawing.js',
  './canvas/frameset.js',
  './canvas/headings.css',
  './canvas/headings.js',
  './canvas/layers.css',
  './canvas/layers.js',
  './canvas/layouts.css',
  './canvas/layouts.js',
  './canvas/linked-pictures.js',
  './canvas/media.css',
  './canvas/media.js',
  './canvas/photo.css',
  './canvas/photo.js',
  './canvas/photo-source.js',
  './canvas/richtext.css',
  './canvas/richtext.js',
  './canvas/stylesets.css',
  './canvas/stylesets.js',
  './canvas/topics.css',
  './canvas/topics.js',
  // core
  './core/animation.js',
  './core/model.js',
  './core/replace.js',
  './core/story.js',
  // export
  './export/disclosure.js',
  './export/editable.js',
  './export/exports.js',
  './export/film.js',
  './export/publish.css',
  './export/publish.js',
  './export/reading.js',
  './export/sanitized.css',
  './export/sanitized.js',
  './export/tagged-pdf.js',
  './export/webm.js',
  // files
  './files/collection.css',
  './files/collection.js',
  './files/conversion.css',
  './files/conversion.js',
  './files/library.css',
  './files/library.js',
  './files/offline-status.js',
  './files/powerpoint.js',
  './files/revisions.js',
  './files/versions.css',
  './files/versions.js',
  // present
  './present/audience-clips.js',
  './present/focus.js',
  './present/recap.css',
  './present/recap.js',
  './present/playback.js',
  './present/presenter.css',
  './present/presenter.js',
  './present/resume.js',
  // story
  './story/camera-stops.js',
  './story/chapter-heading-ui.js',
  './story/chapter-headings.js',
  './story/chapters.css',
  './story/chapters.js',
  './story/flightpath.js',
  './story/navigator.css',
  './story/navigator.js',
  './story/pace.css',
  './story/pace.js',
  './story/radial-layout.js',
  './story/routes.css',
  './story/routes.js',
  './story/sections.css',
  './story/sections.js',
  './story/storyboard.css',
  './story/storyboard.js',
  './story/trail.css',
  './story/trail.js',
  './story/views.css',
  './story/views.js',
  './story/visits.css',
  './story/visits.js',
  // ui
  './ui/bloom.js',
  './ui/water-cycle.js',
  './ui/checks.css',
  './ui/checks.js',
  './ui/finder.css',
  './ui/finder.js',
  './ui/feature-graph.js',
  './ui/feature-map.css',
  './ui/feature-map.js',
  './ui/feature-topics.js',
  './ui/replace.css',
  './ui/replace.js',
  './ui/polish.css',
  './ui/templates.css',
  './ui/templates.js',
].map(path => new URL(path, self.registration.scope).href);

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(cacheName);
    await cache.addAll(assets.map(url => new Request(url, { cache: 'reload', redirect: 'error' })));
    // A running show must finish on its current bundle, including lazy exports.
    // Let the browser activate this release once the old clients close.
  })());
});
self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    await self.clients.claim();
    for (const name of await caches.keys()) {
      if (name.startsWith(prefix) && name !== cacheName) await caches.delete(name);
    }
  })());
});
self.addEventListener('fetch', event => {
  if (event.request.method !== 'GET') return;
  const url = new URL(event.request.url);
  url.search = '';
  url.hash = '';
  if (!assets.includes(url.href)) return;
  event.respondWith((async () => (await (await caches.open(cacheName)).match(url.href)) || fetch(event.request))());
});

// Check the cache actually serving this tab, without downloading remote media
// or transmitting any part of the current presentation.
self.addEventListener('message', event => {
  const port = event.ports[0];
  if (event.data !== 'offline-check' || !port) return;
  event.waitUntil((async () => {
    try {
      const cache = await caches.open(cacheName);
      const urls = new Set((await cache.keys()).map(request => request.url));
      port.postMessage({ ready: assets.every(url => urls.has(url)) });
    } catch {
      port.postMessage({ ready: false });
    }
  })());
});
