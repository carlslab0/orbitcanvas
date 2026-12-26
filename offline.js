// One complete release, including normally lazy-loaded export dependencies.
// Never store API requests, sharing tokens or third-party resources here.
const prefix = 'orbit-static-' + self.registration.scope;
const version = prefix + '0.38.0';
const assets = [
  './ai-visual.js', './ai-visual.css',
  './ai-presentation-style.js', './ai-animation.js', './ai-animate.js', './ai-image.js', './ai-create.css',
  './ai-history.js', './ai-history-ui.js', './ai-history.css', './ai-fields.js', './ai-revision-plan.js',
  './ai-revise.js', './ai-local-revision.js', './ai-revision-options.js', './ai-revision-options.css',
  './ai-revision-ui.js', './ai-revision.css',
  './ai-custom.js', './ai-providers.js', './ai-storyboard.js', './ai-review.js', './ai-pictures.js',
  './ai-features.js', './ai-design.js', './ai-design-art.js',
  './ai.js', './ai-structured.js', './ai.css', './ai-drafts.js', './ai-device.js', './ai-webgpu.js',
  './ai-cloud.js', './ai-cloud.html', './ai-route.js',
  './live.js', './live.css', './vote.html',
  './resume.js', './routes.js', './routes.css',
  './sanitized.js', './sanitized.css', './audience-clips.js',
  './visits.js', './visits.css',
  './layouts.js', './layouts.css',
  './chapters.js', './chapters.css',
  './views.js', './views.css',
  './', './index.html', './help.html', './audience.html', './app.js', './model.js',
  './story.js', './animation.js', './playback.js', './library.js', './sharing.js',
  './styles.css', './library.css', './sharing.css', './exports.js', './editable.js',
  './flightpath.js', './focus.js', './frameset.js', './presenter.js', './bloom.js', './finder.js', './checks.js', './trail.js', './storyboard.js', './photo.js', './headings.js', './webm.js', './film.js', './revisions.js', './versions.js', './backdrop.js', './navigator.js', './pace.js', './layers.js', './publish.js', './presenter.css', './finder.css', './checks.css', './trail.css', './storyboard.css', './photo.css', './headings.css', './versions.css', './backdrop.css', './navigator.css', './pace.css', './layers.css', './publish.css', './stylesets.js', './stylesets.css', './collection.js', './collection.css', './charts.js', './charts.css', './richtext.js', './richtext.css',
  './reading.js', './tagged-pdf.js',
  './conversion.js', './conversion.css',
  './powerpoint.js', './topics.js', './topics.css', './creative.js', './creative.css', './polish.css',
  './templates.js', './templates.css', './media.js', './media.css', './drawing.js', './drawing.css',
  './assets/media-pdf.js', './assets/media-pdf-worker.js',
  './assets/jszip.min.js', './assets/pptxgen.min.js',
].map(path => new URL(path, self.registration.scope).href);

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(version);
    await cache.addAll(assets.map(url => new Request(url, { cache: 'reload', redirect: 'error' })));
    // A running show must finish on its current bundle, including lazy exports.
    // Let the browser activate this release once the old clients close.
  })());
});
self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    await self.clients.claim();
    for (const name of await caches.keys()) {
      if (name.startsWith(prefix) && name !== version) await caches.delete(name);
    }
  })());
});
self.addEventListener('fetch', event => {
  if (event.request.method !== 'GET') return;
  const url = new URL(event.request.url);
  url.search = '';
  url.hash = '';
  if (!assets.includes(url.href)) return;
  event.respondWith((async () => (await (await caches.open(version)).match(url.href)) || fetch(event.request))());
});

// Check the cache actually serving this tab, without downloading remote media
// or transmitting any part of the current presentation.
self.addEventListener('message', event => {
  const port = event.ports[0];
  if (event.data !== 'offline-check' || !port) return;
  event.waitUntil((async () => {
    try {
      const cache = await caches.open(version);
      const urls = new Set((await cache.keys()).map(request => request.url));
      port.postMessage({ ready: assets.every(url => urls.has(url)) });
    } catch {
      port.postMessage({ ready: false });
    }
  })());
});
