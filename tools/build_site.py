"""Pack the static website for hosting without Python.

Upload the contents of the resulting archive at your site's web root.
Existing API routes and any private data belong outside this archive.
"""
import argparse
from pathlib import Path
import sys
from zipfile import ZipFile, ZIP_DEFLATED

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
from browser_assets import site_files


def pack(output):
    paths = site_files()
    with ZipFile(output, 'w', compression=ZIP_DEFLATED) as site:
        for name in sorted(paths):
            source = (ROOT / name).resolve(strict=True)
            if (not source.is_relative_to(ROOT) or not source.is_file()
                    or source.suffix not in ('', '.js', '.html', '.txt', '.css')):
                raise ValueError(f'Unexpected file {name}')
            site.write(source, name)
    with ZipFile(output) as site:
        if site.testzip():
            raise ValueError('Damaged site archive')
        print(f'{len(site.namelist())} static files in {output}')


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('output', type=Path, nargs='?', default=Path('Orbit-website.zip'))
    pack(parser.parse_args().output)
