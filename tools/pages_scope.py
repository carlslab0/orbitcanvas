"""Adapt an unpacked Orbit site for one of the GitHub Pages subdirectories."""
from pathlib import Path
import re


# Only change Orbit's browser storage keys in the built files. In particular,
# project JSON, import/export formats, and third-party code stay untouched.
# The model runtime assets and their lock remain shared, as WebLLM uses fixed
# cache names. User-installed GGUF files live in a separate IndexedDB database.
_KEYS = {
    'files/library.js': ('orbit.library', 'orbit.library.pending'),
    'files/collection.js': ('orbit.collection',),
    'core/model.js': ('orbit.deck.v',),  # Current and legacy fallback decks
    'app.js': ('orbit.deck.recovery.',),
    'present/resume.js': ('orbit-show:[',),
    'canvas/drawing.js': ('orbit.drawing.v1',),
    'i18n/index.js': ('orbit.ui.language',),
    'ai/ai-history.js': ('orbit.ai.history',),  # Also derives the consent key
    'ai/ai-look-library.js': ('orbit.ai.looks',),
    'ai/ai-model-files.js': ('orbit.ai.models',),
    'zoom/library.js': ('orbit.art.v1',),
}


def scope_site(root: Path, branch: str, commit: str) -> None:
    """Keep local data across deployments of one branch, not across branches.

    All three apps have the same browser origin. These namespaces prevent
    accidental reuse of data but do not provide a security boundary.
    """
    if branch not in ('main', 'beta', 'infinitezoom') or not re.fullmatch('[0-9a-f]{40}', commit):
        raise ValueError('Expected an Orbit branch name and full commit SHA')
    prefix = f'orbitcanvas.{branch}.'
    updates = {}
    for name, keys in _KEYS.items():
        path = root / name
        if name == 'zoom/library.js' and not path.exists() and branch != 'infinitezoom':
            continue
        source = path.read_text(encoding='utf-8')
        for key in keys:
            # Match only the start of a quoted key. Include the closing quote
            # for complete names so orbit.library.pending is handled separately.
            suffix = '' if key.endswith(('v', '.', '[')) else r'(?=\1)'
            pattern = r"""(['"`])""" + re.escape(key) + suffix
            source, count = re.subn(pattern, rf'\g<1>{prefix}{key}', source)
            if not count:
                raise ValueError(f'Check Pages storage keys in {name}, missing {key}')
        updates[path] = source

    # The worker already prefixes caches with its registration scope. Include
    # the commit so even a push without a version bump installs fresh assets.
    path = root / 'offline.js'
    worker = path.read_text(encoding='utf-8')
    marker = 'const cacheName = version + '
    if worker.count(marker) != 1 or 'self.registration.scope' not in worker:
        raise ValueError('Check the Pages cache name in offline.js')
    updates[path] = worker.replace(marker, marker + f"'-pages-{commit}' + ")

    # Detect a changed storage contract before modifying any output file.
    for path, source in updates.items():
        path.write_text(source, encoding='utf-8')
