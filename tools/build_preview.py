"""Build a local browser preview with the optional sharing API and no user data.

Run python3 tools/build_preview.py ../Orbit-preview.zip after build_connect.py.
The static website stays a separate distribution for hosting without Python.
"""
import argparse
from pathlib import Path
import sys
from zipfile import ZIP_DEFLATED, ZipFile

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
from browser_assets import browser_assets


START = """Orbit · Local team preview

Extract the folder before starting. From the extracted Orbit folder, run

    python3 serve.py --port 3000 --db ../orbit-preview.sqlite

Open http://127.0.0.1:3000/ in your browser. Open another browser profile
for a second role. Keep the same address for both profiles. The server
listens on this computer only. Localhost links work only on this computer.
Stop the preview with Ctrl+C. Use Python 3.11 or newer for this preview.

This is the project's development server. Do not expose it directly to the
internet. Use a new database for testing. Keep it outside the web root.
Use dummy content for shared examples. Clear the browser's site data
only after saving any local projects and owner recovery links you need.

The standalone HTML and static site are separate downloads. Those work
without running this server. Shared sessions require the matching API.
"""


def files():
    # Explicit distribution boundary. Never recurse over a development folder.
    return (*browser_assets(), 'offline.js', 'LICENSE', 'assets/EXPORT-LICENSES.txt',
            'assets/media-LICENSE.txt', 'assets/orbit-connect.py',
            'serve.py', 'collab.py', 'live.py', 'browser_assets.py')


def pack(output):
    with ZipFile(output, 'w', compression=ZIP_DEFLATED) as archive:
        archive.writestr('Orbit/START.txt', START)
        for path in sorted(files()):
            source = (ROOT / path).resolve(strict=True)
            if not source.is_relative_to(ROOT) or not source.is_file():
                raise ValueError(f'Unexpected file {path}')
            archive.write(source, 'Orbit/' + path)
    with ZipFile(output) as archive:
        if archive.testzip() or len(set(archive.namelist())) != len(archive.namelist()):
            raise ValueError('Damaged or duplicate preview entry')
        print(f'{len(archive.namelist())} preview files in {output}')


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('output', type=Path)
    pack(parser.parse_args().output)
