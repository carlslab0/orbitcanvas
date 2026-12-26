import { t } from '../i18n/index.js';
// Match the active service worker to the assets this tab can use. An update
// can be waiting while the previous release is still serving a live show.
function cacheReady(worker) {
  return new Promise(resolve => {
    const { port1, port2 } = new MessageChannel();
    const timeout = setTimeout(() => finish(false), 3500);
    function finish(ready) {
      clearTimeout(timeout);
      port1.close();
      resolve(ready);
    }
    port1.onmessage = event => finish(event.data?.ready === true);
    try { worker.postMessage('offline-check', [port2]); }
    catch { finish(false); }
  });
}

// Read the current project on each check. Never send its URLs to the worker.
export function offlineDependencies(deck) {
  let missing = 0, remote = 0, links = 0;
  for (const frame of deck.frames) for (const item of frame.items) {
    if (item.href) links++;
    if (!['audio', 'image', 'video'].includes(item.type)) continue;
    if (!item.src) missing++;
    else if (!item.src.startsWith('data:')) remote++;
  }
  return { missing, remote, links };
}

export function offlineStatus({ status, getDeck, portable, remotePage }) {
  let registration, check = 0;

  async function refresh() {
    if (remotePage || !status) return;
    if (portable) {
      status.textContent = t('Offline editor · save a copy (.orbit) before moving this file');
    } else {
      if (!registration) return;
      const generation = ++check;
      const ready = await cacheReady(navigator.serviceWorker.controller || registration.active);
      if (generation !== check) return;
      status.classList.toggle('ready', ready);
      status.textContent = ready ? t('✓ Ready offline · editor & exports')
        : t('Offline cache incomplete · keep this tab open and download a backup');
      if (registration.waiting) status.textContent += (' ' + t('· Update after closing Orbit tabs'));
    }
    const { missing, remote, links } = offlineDependencies(getDeck());
    if (remote || missing) {
      status.classList.remove('ready');
      status.textContent += (' ' + t('· Check presentation before going offline (')) +
        [remote && remote + ' external', missing && missing + ' missing'].filter(Boolean).join(', ') + ')';
    }
    if (links) status.textContent += (' ' + t('· Web links need internet'));
  }

  async function start() {
    if (!status) return;
    if (remotePage) {
      status.hidden = true;
      return;
    }
    if (portable) return refresh();
    try {
      const service = navigator.serviceWorker;
      const pending = await service.register('./offline.js', { updateViaCache: 'none' });
      const worker = pending.installing;
      if (worker) worker.addEventListener('statechange', () => {
        if (worker.state === 'redundant' && !pending.active)
          status.textContent = t('Offline setup failed · reload online to retry');
      });
      registration = await service.ready;
      service.addEventListener('controllerchange', refresh);
      await refresh();
    } catch {
      status.textContent = t('Offline cache unavailable · use HTTPS or localhost');
    }
  }
  return { start, refresh };
}
