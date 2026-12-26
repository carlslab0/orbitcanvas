import { t, language } from '../i18n/index.js';
const dateFormat = () => new Intl.DateTimeFormat(language, { dateStyle: 'medium', timeStyle: 'short' });
const byteFormat = new Intl.NumberFormat(undefined, { maximumFractionDigits: 1 });

function size(bytes) {
  if (bytes < 1024) return bytes + ' B';
  if (bytes < 1024 ** 2) return byteFormat.format(bytes / 1024) + ' KB';
  return byteFormat.format(bytes / 1024 ** 2) + ' MB';
}

function messageOf(error) {
  return error?.message || t('Version history is unavailable. Try again.');
}

export function openVersions({ api, notify, icon }) {
  const previous = document.getElementById('versions-dialog');
  if (previous?.open) return;
  previous?.remove();

  // Only trusted, fixed editor icons enter the markup. Deck and version
  // names, including those from an imported file, are always plain text.
  const dialog = document.createElement('dialog');
  dialog.id = 'versions-dialog';
  dialog.className = 'utility-dialog';
  dialog.setAttribute('aria-labelledby', 'versions-title');
  dialog.setAttribute('aria-describedby', 'versions-help');
  dialog.innerHTML = `
    <div class="dialog-heading">
      <div class="versions-heading">
        <h2 id="versions-title">${icon('layers')}${t('Version history')}</h2>
        <p><span id="versions-deck"></span><span id="versions-revision"></span></p>
      </div>
      <button id="versions-close" class="icon-button" aria-label="${t('Close version history')}">${icon('close')}</button>
    </div>
    <form id="version-form">
      <label for="version-label">${t('Version name')} <span>${t('(optional)')}</span></label>
      <div class="versions-input">
        <input id="version-label" maxlength="80" autocomplete="off" placeholder="${t('Before the review')}">
        <button id="version-save" type="submit" disabled>${icon('plus')}${t('Save version')}</button>
      </div>
    </form>
    <div class="versions-feedback">
      <p id="versions-status" role="status"></p>
      <p id="versions-error" role="alert"></p>
      <button id="versions-retry" hidden>${t('Try again')}</button>
    </div>
    <div class="versions-intro">
      <h3 id="versions-list-title">${t('Saved versions')}</h3>
      <p id="versions-help">${t('Opening a copy creates a new deck and keeps the original unchanged.')}</p>
    </div>
    <ol id="versions-list" aria-labelledby="versions-list-title"></ol>
    <div id="versions-empty" hidden>
      ${icon('layers')}
      <strong>${t('No versions yet')}</strong>
      <p>${t('Save a version before your next edit so you can return to it later.')}</p>
    </div>
    <p class="versions-note">${t('This browser keeps up to 12 automatic versions, saved at most once every 5 minutes while you edit. Versions you save yourself are kept separately.')}</p>`;
  const find = id => dialog.querySelector('#' + id);
  const close = find('versions-close');
  const input = find('version-label');
  const save = find('version-save');
  const retry = find('versions-retry');
  const status = find('versions-status');
  const error = find('versions-error');
  const list = find('versions-list');
  const empty = find('versions-empty');
  let busy = false, loaded = false, cancelRemoval;

  function setBusy(value) {
    busy = value;
    list.setAttribute('aria-busy', String(value));
    input.readOnly = value && loaded;
    save.disabled = value || !loaded;
    retry.disabled = value;
    for (const button of list.querySelectorAll('button')) button.disabled = value;
  }

  // Keep the focus near the affected row when a refreshed list replaces it.
  async function run(task, focusAfter) {
    if (busy) return;
    cancelRemoval?.();
    status.textContent = error.textContent = '';
    setBusy(true);
    try {
      await task();
    } catch (reason) {
      if (dialog.open) error.textContent = messageOf(reason);
      else notify(messageOf(reason));
    } finally {
      setBusy(false);
      if (dialog.open && !dialog.contains(document.activeElement)) {
        const target = retry.hidden ? focusAfter?.() : retry;
        (target || close).focus();
      }
    }
  }

  function versionRow(version, index, currentTitle) {
    const row = document.createElement('li');
    row.className = 'version-row';
    row.dataset.versionId = version.id;
    row.dataset.automatic = String(version.automatic);
    const headingId = 'version-name-' + index;
    row.setAttribute('aria-labelledby', headingId);
    row.innerHTML = `
      <div class="version-details">
        <div class="version-heading">
          <h4 id="${headingId}"></h4>
          <span class="version-auto">${t('Auto')}</span>
        </div>
        <p class="version-deck-name"></p>
        <p class="version-date"><time></time><span></span></p>
        <p class="version-meta"></p>
      </div>
      <div class="version-actions" role="group" aria-labelledby="${headingId}">
        <button data-version-action="copy">${icon('copy')}${t('Open as copy')}</button>
        <button data-version-action="download" aria-label="${t('Download .orbit file')}" title="${t('Download .orbit file')}">${icon('download')}<span>${t('.orbit')}</span></button>
        <button data-version-action="remove" aria-label="${t('Remove version')}" title="${t('Remove version')}">${icon('trash')}</button>
      </div>
      <div class="version-confirm" role="group" aria-labelledby="${headingId}" hidden>
        <strong>${t('Remove this version?')}</strong>
        <div>
          <button data-version-action="cancel">${t('Cancel')}</button>
          <button data-version-action="confirm">${t('Remove')}</button>
        </div>
      </div>`;
    const action = name => row.querySelector('[data-version-action="' + name + '"]');
    const actions = row.querySelector('.version-actions');
    const confirm = row.querySelector('.version-confirm');
    const when = new Date(version.created);
    const time = row.querySelector('time');
    time.dateTime = when.toISOString();
    time.textContent = dateFormat().format(when);
    row.querySelector('h4').textContent = version.label || (version.automatic ? t('Automatic version') : t('Saved version'));
    row.querySelector('.version-auto').hidden = !version.automatic || !version.label;
    if (version.title && version.title !== currentTitle) {
      row.querySelector('.version-deck-name').textContent = version.title;
    }
    row.querySelector('.version-date span').textContent = (t('Revision') + ' ') + version.revision;
    row.querySelector('.version-meta').textContent = [
      version.frames + (version.frames === 1 ? ' frame' : ' frames'),
      version.stops + (version.stops === 1 ? ' stop' : ' stops'),
      size(version.bytes),
    ].join(' · ');

    action('copy').onclick = () => run(async () => {
      await api.copy(version.id);
      dialog.close();
      notify(t('Opened a separate copy. Your original deck is unchanged.'));
    }, () => action('copy'));
    action('download').onclick = () => run(async () => {
      await api.download(version.id);
      status.textContent = t('Orbit file download started.');
    }, () => action('download'));
    action('remove').onclick = () => {
      cancelRemoval?.();
      status.textContent = error.textContent = '';
      actions.hidden = true;
      confirm.hidden = false;
      cancelRemoval = () => {
        confirm.hidden = true;
        actions.hidden = false;
        cancelRemoval = undefined;
      };
      action('cancel').focus();
    };
    action('cancel').onclick = () => {
      cancelRemoval();
      action('remove').focus();
    };
    action('confirm').onclick = () => run(async () => {
      await api.remove(version.id);
      await refresh(t('Version removed.'));
    }, () => (list.children[index] || list.lastElementChild)?.querySelector('button') || save);
    return row;
  }

  // A refresh can fail even after a successful write. Offer to reload the
  // summaries without repeating a save or a deletion.
  async function refresh(success = '') {
    retry.hidden = true;
    status.textContent = success || t('Loading versions…');
    try {
      const { title, revision, versions } = await api.list();
      if (!dialog.open) return;
      find('versions-deck').textContent = title || t('Untitled presentation');
      find('versions-revision').textContent = (t('Revision') + ' ') + revision;
      list.replaceChildren(...versions.map((v, i) => versionRow(v, i, title)));
      list.hidden = !versions.length;
      empty.hidden = !!versions.length;
      loaded = true;
    } catch (reason) {
      loaded = false;
      list.replaceChildren();
      list.hidden = empty.hidden = true;
      retry.hidden = false;
      error.textContent = messageOf(reason);
    } finally {
      status.textContent = success;
    }
  }

  find('version-form').onsubmit = event => {
    event.preventDefault();
    if (!loaded) return;
    run(async () => {
      await api.save(input.value.trim());
      input.value = '';
      list.scrollTop = 0;
      await refresh(t('Version saved.'));
    }, () => save);
  };
  retry.onclick = () => run(() => refresh(), () => input);
  close.onclick = () => dialog.close();
  dialog.oncancel = event => {
    if (cancelRemoval) {
      event.preventDefault();
      list.querySelector('.version-confirm:not([hidden]) [data-version-action="cancel"]').click();
    }
  };
  dialog.onclose = () => {
    dialog.remove();
    if (document.activeElement === document.body) document.getElementById('file-toggle')?.focus();
  };
  document.body.append(dialog);
  if (matchMedia('(pointer: fine)').matches) input.autofocus = true;
  dialog.showModal();
  return run(() => refresh());
}
