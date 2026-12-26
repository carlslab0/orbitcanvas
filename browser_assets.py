"""Use the service worker's explicit allowlist for every browser distribution."""
from pathlib import Path
import re

ROOT = Path(__file__).resolve().parent


def browser_assets():
    worker = (ROOT / 'offline.js').read_text(encoding='utf-8')
    manifest = worker.split("const assets = [", 1)[1].split("].map(", 1)[0]
    paths = re.findall(r"'\./([^']+)'", manifest)
    if len(set(paths)) != len(paths) or not {'index.html', 'app.js', 'styles.css', 'help.html'} <= set(paths):
        raise ValueError('Check the offline asset list for missing or duplicate entries')
    for path in paths:
        if not re.fullmatch(r'(?:assets/)?[a-zA-Z0-9._-]+\.(?:js|html|css)', path):
            raise ValueError(f'Unexpected asset path {path}')
    return tuple(paths)


def site_files():
    return (*browser_assets(), 'offline.js', 'LICENSE', 'assets/EXPORT-LICENSES.txt',
            'assets/media-LICENSE.txt')
