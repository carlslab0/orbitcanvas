"""Build the standalone Orbit editor with no external scripts, fonts or styles."""
import base64
import json
from pathlib import Path
import posixpath
import re
import sys

if __package__:
    from .browser_assets import WEB, VENDOR_LICENSES, browser_assets, source_path
else:
    from browser_assets import WEB, VENDOR_LICENSES, browser_assets, source_path


def read(name):
    return (WEB / name).read_text(encoding="utf-8")


def uri(source, mime="text/javascript"):
    return "data:" + mime + ";base64," + base64.b64encode(source.encode()).decode()


def inline_imports(path, modules):
    """Resolve static and lazy local imports before encoding a module as a data URL."""
    def resolve(match):
        spec = match['spec']
        target = posixpath.normpath(posixpath.join(posixpath.dirname(path), spec))
        if target not in modules:
            raise ValueError(f'{path} imports an uncached module: {spec}')
        return match[0].replace(spec, 'orbit/' + target[:-3])

    return re.sub(r"""\b(?:from\s+|import\s*(?:\(\s*)?)['"](?P<spec>\.\.?/[\w./-]+\.js)['"]""",
                  resolve, read(path))


def build():
    # Keep modules isolated. The import map replaces relative file requests,
    # which browsers normally block for ES modules opened from disk.
    assets = browser_assets()
    modules = {path for path in assets if path.endswith('.js') and not path.startswith('assets/')}
    imports = {}
    for path in sorted(modules):
        imports['orbit/' + path[:-3]] = uri(inline_imports(path, modules))
    html = read("index.html")
    for path in assets:
        if path.endswith('.css'):
            html = html.replace(f'<link rel="stylesheet" href="./{path}">',
                                f'<style id="portable-{Path(path).stem}">' + read(path) + '</style>')
    vendors = ''.join('<script src="' + uri(read('assets/' + name + '.min.js')) + '"></script>'
                      for name in ('jszip', 'pptxgen'))
    scripts = vendors + '<script type="importmap">' + json.dumps({"imports": imports}) + '</script>'
    scripts += '<script type="module">import "orbit/app";</script>'
    html = html.replace('<script type="module" src="./app.js"></script>', scripts)
    help_page = read('help.html').replace('<link rel="stylesheet" href="./styles.css">',
                                          '<style>' + read('styles.css') + '</style>')
    help_imports = {key: value for key, value in imports.items() if key.startswith('orbit/i18n/')}
    help_page = help_page.replace('</head>', '<script type="importmap">' +
                                  json.dumps({"imports": help_imports}) + '</script></head>')
    help_page = help_page.replace("from './i18n/index.js'", "from 'orbit/i18n/index'")
    help_page = help_page.replace('href="./index.html"', 'href="#" onclick="window.close();return false"')
    html = html.replace('href="./help.html"', 'href="#"')
    html = html.replace('</body>', '<template id="portable-help">' + uri(help_page, 'text/html') +
                        '</template></body>')
    html = html.replace('id="share-deck"', 'id="share-deck" hidden')
    for name in ('media-pdf', 'media-pdf-worker'):
        source = base64.b64encode((WEB / ('assets/' + name + '.js')).read_bytes()).decode()
        html = html.replace('</body>', f'<template id="{name}">{source}</template></body>')
    licenses = '\n'.join(source_path(path).read_text(encoding="utf-8")
                         for path in ('LICENSE', *VENDOR_LICENSES))
    return html + '\n<!--\n' + licenses.replace('--', '- -') + '\n-->'


if __name__ == "__main__":
    Path(sys.argv[1] if len(sys.argv) > 1 else 'Orbit.html').write_text(build(), encoding="utf-8")
