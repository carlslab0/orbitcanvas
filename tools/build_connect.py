"""Rebuild the self-contained installer used by a static Orbit site.

Run after editing the server or its JS dependencies. No downloads or build
environment are needed. Only include the files needed for local deck editing.
"""
import argparse
import ast
import base64
import hashlib
import json
from io import BytesIO
from pathlib import Path
from zipfile import ZipFile, ZipInfo, ZIP_DEFLATED

from desktop_mcpb import files
from download_files import EXTRAS, package as download_package

ROOT = Path(__file__).resolve().parents[1]
SCRIPT = ROOT / 'assets/orbit-connect.py'


def assignment(name, variable):
    for stmt in ast.parse((ROOT / name).read_bytes()).body:
        if isinstance(stmt, ast.Assign) and getattr(stmt.targets[0], 'id', '') == variable:
            return ast.literal_eval(stmt.value)
    raise ValueError(f'No {variable} in {name}')


def build():
    version = assignment('orbit_mcp/server.py', 'VERSION')
    sources = ['LICENSE', 'orbit_mcp_server.py', 'collab.py', 'requirements-mcp.txt',
               'orbit_mcp/story_map.html', *assignment('orbit_mcp/native.py', '_MODULES')]
    sources.extend('orbit_mcp/' + name + '.py' for name in (
        '__init__', 'audit', 'charts', 'connect', 'images', 'native', 'operations', 'outline',
        'render', 'reuse', 'server', 'storage', 'story_map', 'views'))
    package = files(version)
    for name in sources:
        package[name] = (ROOT / name).read_bytes()
    buf = BytesIO()
    with ZipFile(buf, 'w', compression=ZIP_DEFLATED) as bundle:
        for name, data in sorted(package.items()):
            entry = ZipInfo(name)
            entry.create_system = 3
            entry.external_attr = 0o100644 << 16
            bundle.writestr(entry, data, compress_type=ZIP_DEFLATED, compresslevel=9)
    payload = buf.getvalue()
    text = (ROOT / 'tools/connect_template.py').read_text(encoding='utf-8')
    text = text.replace('@VERSION@', version).replace('@SHA256@', hashlib.sha256(payload).hexdigest())
    text = text.replace('@LAUNCHERS@', json.dumps(EXTRAS, ensure_ascii=True, separators=(',', ':')))
    return text.replace('@MCPB@', base64.encodebytes(payload).decode().rstrip()).encode(), payload


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--check', action='store_true')
    parser.add_argument('--out-dir', type=Path, help='Export the installer, extension and launcher ZIP')
    args = parser.parse_args()
    script, payload = build()
    if args.check:
        if SCRIPT.read_bytes() != script:
            parser.error('Stale connection download. Run python3 tools/build_connect.py.')
    else:
        SCRIPT.write_bytes(script)
    if args.out_dir:
        args.out_dir.mkdir(exist_ok=True, parents=True)
        (args.out_dir / 'Orbit-Connect.py').write_bytes(script)
        (args.out_dir / 'Orbit.mcpb').write_bytes(payload)
        (args.out_dir / 'Orbit-MCP.zip').write_bytes(download_package(script, payload))
    print(f'{len(script):,} bytes in installer, {len(payload):,} bytes in extension')
