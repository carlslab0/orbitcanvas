// Browser Prompt API. No provider SDK, remote fallback or persistent conversation.
function textOptions(language) {
  const output = ['es', 'ja', 'de', 'fr'].includes(language) ? language : 'en';
  return {
    expectedInputs: [{ type: 'text', languages: output === 'en' ? ['en'] : ['en', output] }],
    expectedOutputs: [{ type: 'text', languages: [output] }],
  };
}
const setup = 'Use desktop Chrome 148+ on a supported device with 22 GB free disk space and an unmetered connection for setup.';
const blocked = 'The browser blocked on-device AI. Open Orbit in its own tab and check your browser permissions.';
const activate = 'Click the draft button in the active Orbit tab to start the model download.';

function unsupported() {
  if (!globalThis.isSecureContext) return 'Open Orbit over HTTPS or on localhost to use on-device AI.';
  const api = globalThis.LanguageModel;
  if (typeof api?.availability !== 'function' || typeof api?.create !== 'function') {
    return 'This browser lacks the Prompt API. Try desktop Chrome 148 or later on a supported device.';
  }
}

// Probe on panel open. Only create() may start a model download.
export async function deviceAvailability(language) {
  const message = unsupported();
  if (message) return { state: 'unavailable', message };
  try {
    switch (await globalThis.LanguageModel.availability(textOptions(language))) {
      case 'available':
        return { state: 'ready', message: 'On-device AI is ready. Drafts run locally, even offline.' };
      case 'downloadable':
        return { state: 'download', message: 'Your browser may download several GB before drafting. Use an unmetered connection.' };
      case 'downloading':
        return { state: 'downloading', message: 'Your browser is downloading the model. Draft requests will wait until it’s ready.' };
      default:
        return { state: 'unavailable', message: 'On-device AI is unavailable. ' + setup };
    }
  } catch (error) {
    return { state: 'unavailable', message: failureMessage(error, false) };
  }
}

// Keep raw browser exceptions (potentially containing input text) out of the UI.
function failureMessage(error, prompting) {
  switch (error?.name) {
    case 'SecurityError':
    case 'NotAllowedError':
      return blocked;
    case 'QuotaExceededError':
      return prompting ? 'The text exceeds the model’s limit. Try a shorter topic or passage.' : setup;
    case 'NotReadableError':
      if (prompting) return 'The browser filtered the response. Try rephrasing your request.';
      break;
    case 'NotSupportedError':
      if (prompting) return 'The model could not process this input. Try plain English text.';
      break;
    case 'InvalidStateError':
      if (!prompting) return activate;
      break;
  }
  return prompting ? 'On-device generation failed. Try a shorter request or restart your browser.'
    : 'The browser could not load the model. ' + setup;
}

export async function deviceGenerate(prompt, { signal, onProgress, language } = {}) {
  signal?.throwIfAborted();
  const message = unsupported();
  if (message) throw new Error(message);
  if (typeof prompt !== 'string' || !prompt.trim()) throw new Error('Enter a request before drafting.');

  // Keep the click path synchronous through create(). No gesture is needed for
  // an installed model, so check that case only if activation is absent.
  if (globalThis.navigator?.userActivation?.isActive === false) {
    const status = await deviceAvailability(language);
    signal?.throwIfAborted();
    if (status.state === 'unavailable') throw new Error(status.message);
    if (status.state !== 'ready') throw new Error(activate);
  }

  let session, monitor, result;
  const progress = ({ loaded }) => {
    if (!session && !signal?.aborted && Number.isFinite(loaded)) {
      onProgress?.(Math.max(0, Math.min(1, loaded)));
    }
  };
  try {
    session = await globalThis.LanguageModel.create({
      ...textOptions(language), signal,
      monitor(target) {
        monitor = target;
        target.addEventListener('downloadprogress', progress);
      },
    });
    signal?.throwIfAborted();
    result = await session.prompt(prompt, { signal });
    signal?.throwIfAborted();
  } catch (error) {
    signal?.throwIfAborted();
    if (error?.name === 'AbortError') throw error;
    throw new Error(failureMessage(error, !!session));
  } finally {
    monitor?.removeEventListener?.('downloadprogress', progress);
    // Aborting create() can already have destroyed the session.
    try { session?.destroy(); } catch {}
  }
  if (typeof result !== 'string' || !result.trim()) throw new Error('The model returned no text. Try rephrasing your request.');
  return result;
}
