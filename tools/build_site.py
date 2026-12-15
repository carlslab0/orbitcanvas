"""Pack only the static website, including the client downloads.

Upload the contents of the resulting archive at your site's web root.
Existing API routes and any private data belong outside this archive.
"""
import argparse
from pathlib import Path
import re
from zipfile import ZipFile, ZIP_DEFLATED

from build_connect import build, ROOT, SCRIPT, download_package


def pack(output):
    installer, extension = build()
    if installer != SCRIPT.read_bytes():
        raise ValueError('Run python3 tools/build_connect.py before packaging.')
    worker = (ROOT / 'offline.js').read_text(encoding='utf-8')
    manifest = worker.split('const assets = [')[1].split('].map(')[0]
    paths = {name for name in re.findall(r"'\./([^']*)'", manifest) if name}
    paths.update(('offline.js', 'LICENSE', 'assets/EXPORT-LICENSES.txt', 'assets/media-LICENSE.txt'))
    if not {'index.html','app.js','help.html','workspace.js'} <= paths:
        raise ValueError('Review the list of offline assets.')
    with ZipFile(output, 'w', compression=ZIP_DEFLATED) as site:
        for name in sorted(paths):
            source = (ROOT / name).resolve(strict=True)
            if not source.is_relative_to(ROOT) or not source.is_file() or source.suffix not in ('', '.js','.html','.txt','.css'):
                raise ValueError(f'Unexpected file {name}')
            site.write(source, name)
        site.writestr('assets/orbit-connect.py', installer)
        site.writestr('Orbit.mcpb', extension)
        site.writestr('Orbit-MCP.zip', download_package(installer, extension))
    with ZipFile(output) as site:
        if site.testzip():
            raise ValueError('Damaged site archive')
        print(f'{len(site.namelist())} static files in {output}')


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('output', type=Path, nargs='?', default=Path('Orbit-website.zip'))
    pack(parser.parse_args().output)
