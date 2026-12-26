"""Pack the static website for hosting without Python.

Upload the contents of the resulting archive at your site's web root.
Existing API routes and any private data belong outside this archive.
"""
import argparse
from pathlib import Path
from zipfile import ZipFile, ZIP_DEFLATED

if __package__:
    from .browser_assets import site_files, source_path
else:
    from browser_assets import site_files, source_path


def pack(output):
    paths = site_files()
    with ZipFile(output, 'w', compression=ZIP_DEFLATED) as site:
        for name in sorted(paths):
            site.write(source_path(name), name)
    with ZipFile(output) as site:
        if site.testzip():
            raise ValueError('Damaged site archive')
        print(f'{len(site.namelist())} static files in {output}')


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('output', type=Path, nargs='?', default=Path('Orbit-website.zip'))
    pack(parser.parse_args().output)
