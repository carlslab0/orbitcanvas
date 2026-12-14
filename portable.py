"""Build the standalone Orbit editor with no external scripts, fonts or styles."""
import base64
import json
from pathlib import Path
import re
import sys

ROOT = Path(__file__).resolve().parent


def read(name):
    return (ROOT / name).read_text(encoding="utf-8")


def uri(source, mime="text/javascript"):
    return "data:" + mime + ";base64," + base64.b64encode(source.encode()).decode()


def build():
    # Keep modules isolated. The import map replaces relative file requests,
    # which browsers normally block for ES modules opened from disk.
    modules = {}
    for name in ("app", "model", "story", "animation", "library", "sharing", "playback", "exports", "editable", "topics", "drawing", "media", "templates", "creative", "powerpoint", "workspace", "richtext", "charts", "collection", "stylesets", "flightpath", "frameset", "focus", "presenter", "publish", "layers", "pace", "navigator", "backdrop", "versions", "revisions", "film", "webm", "headings", "photo", "storyboard", "trail", "checks", "finder", "bloom"):
        source = read(name + ".js")
        source = re.sub(r"(from |import\()'\./([a-z]+)\.js'", r"\1'orbit/\2'", source)
        modules["orbit/" + name] = uri(source)
    html = read("index.html")
    for name in ("styles", "library", "sharing", "polish", "topics", "templates", "creative", "drawing", "media", "workspace", "richtext", "charts", "collection", "stylesets", "presenter", "publish", "layers", "pace", "navigator", "backdrop", "versions", "headings", "photo", "storyboard", "trail", "checks", "finder"):
        html = html.replace(f'<link rel="stylesheet" href="./{name}.css">',
                            f'<style id="portable-{name}">' + read(name + ".css") + '</style>')
    vendors = ''.join('<script src="' + uri(read('assets/' + name + '.min.js')) + '"></script>'
                      for name in ('jszip', 'pptxgen'))
    scripts = vendors + '<script type="importmap">' + json.dumps({"imports": modules}) + '</script>'
    scripts += '<script type="module">import "orbit/app";</script>'
    html = html.replace('<script type="module" src="./app.js"></script>', scripts)
    help_page = read('help.html').replace('<link rel="stylesheet" href="./styles.css">',
                                          '<style>' + read('styles.css') + '</style>')
    help_page = help_page.replace('href="./index.html"', 'href="#" onclick="window.close();return false"')
    html = html.replace('href="./help.html"', 'href="#"')
    html = html.replace('</body>', '<template id="portable-help">' + uri(help_page, 'text/html') +
                        '</template></body>')
    html = html.replace('id="share-deck"', 'id="share-deck" hidden')
    map_file = 'story_map.html' if (ROOT / 'story_map.html').is_file() else 'orbit_mcp/story_map.html'
    map_data = base64.b64encode(read(map_file).encode()).decode()
    html = html.replace('</body>', f'<template id="portable-map">{map_data}</template></body>')
    installer_data = base64.b64encode((ROOT / 'assets/orbit-connect.py').read_bytes()).decode()
    html = html.replace('</body>', f'<template id="portable-connect">{installer_data}</template></body>')
    for name in ('media-pdf', 'media-pdf-worker'):
        source = base64.b64encode((ROOT / ('assets/' + name + '.js')).read_bytes()).decode()
        html = html.replace('</body>', f'<template id="{name}">{source}</template></body>')
    licenses = '\n'.join(read(path) for path in ('LICENSE', 'assets/EXPORT-LICENSES.txt', 'assets/media-LICENSE.txt'))
    return html + '\n<!--\n' + licenses.replace('--', '- -') + '\n-->'


if __name__ == "__main__":
    Path(sys.argv[1] if len(sys.argv) > 1 else 'Orbit.html').write_text(build(), encoding="utf-8")
