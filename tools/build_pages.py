"""Bundle current Orbit channel tips into a single static GitHub Pages site."""
from argparse import ArgumentParser
import json
from pathlib import Path
import re
import shutil
import subprocess
from tempfile import TemporaryDirectory
from zipfile import ZipFile

from pages_scope import scope_site

ROOT = Path(__file__).resolve().parents[1]
CHANNELS = ('main', 'beta', 'infinitezoom')


def git(*args):
    return subprocess.check_output(['git', *args], cwd=ROOT)


def extract_site(branch, commit, dest):
    # Read the branch's static allowlist as data. Never execute scripts or
    # workflow definitions from development branches in a deployment job.
    with TemporaryDirectory() as tmp:
        archive = Path(tmp) / 'channel.zip'
        git('archive', '--format=zip', '-o', str(archive), commit, 'web', 'LICENSE')
        with ZipFile(archive) as source:
            worker = source.read('web/offline.js').decode()
            manifest = worker.split('const assets = [', 1)[1].split('].map(', 1)[0]
            paths = re.findall(r"'\./([^']+)'", manifest)
            if not {'app.js', 'index.html', 'styles.css', 'help.html'} <= set(paths):
                raise ValueError(f'Invalid asset list for {branch}')
            paths += ['offline.js', 'assets/EXPORT-LICENSES.txt', 'assets/media-LICENSE.txt']
            if len(set(paths)) != len(paths):
                raise ValueError(f'Duplicate assets for {branch}')
            dest.mkdir()
            for name in paths:
                if not re.fullmatch(r'(?:[a-z][a-z0-9-]*/)*[A-Za-z0-9._-]+\.(?:js|html|css|txt)', name):
                    raise ValueError(f'Unexpected asset path {name}')
                target = dest / name
                target.parent.mkdir(exist_ok=True, parents=True)
                target.write_bytes(source.read('web/' + name))
            (dest / 'LICENSE').write_bytes(source.read('LICENSE'))
    scope_site(dest, branch, commit)
    index = dest / 'index.html'
    text = index.read_text(encoding='utf-8')
    version = re.search(r'class="build-version">(v[\w.-]+)<', text)[1]
    # Let readers distinguish the channels even with several editor tabs open.
    text = text.replace('<title>Orbit — ', f'<title>Orbit · {branch} — ', 1)
    index.write_text(text.replace('</head>', f'  <meta name="orbit-revision" content="{commit}">\n</head>', 1), encoding='utf-8')
    return version


def build(dest, previous=None, keep=()):
    if dest.exists() and any(dest.iterdir()):
        raise ValueError('Choose an empty output folder')
    dest.mkdir(exist_ok=True, parents=True)
    metadata = {}
    published = json.loads((previous / 'versions.json').read_text(encoding='utf-8')) if keep else {}
    for branch in CHANNELS:
        # A pending or failed push must not block other branches. Keep even
        # the previous built bytes intact, including after a source rebase.
        if branch in keep:
            info = published[branch]
            if not (re.fullmatch(r'[0-9a-f]{40}', info['sha']) and re.fullmatch(r'v[\w.-]+', info['version'])):
                raise ValueError(f'Check published metadata for {branch}')
            shutil.copytree(previous / branch, dest / branch)
            metadata[branch] = info
            print(branch, 'retained', info['sha'])
            continue
        commit = git('rev-parse', '--verify', f'refs/remotes/origin/{branch}^{{commit}}').decode().strip()
        version = extract_site(branch, commit, dest / branch)
        metadata[branch] = {'sha': commit, 'version': version}
        print(branch, version, commit)
    page = Path(__file__).with_name('pages_index.html').read_text(encoding='utf-8')
    for branch, info in metadata.items():
        page = page.replace('{{' + branch + '.version}}', info['version'])
        page = page.replace('{{' + branch + '.sha}}', info['sha'][:7])
        if f'href="./{branch}/"' not in page or info['sha'][:7] not in page:
            raise ValueError(f'Check homepage for {branch}')
    (dest / 'index.html').write_text(page, encoding='utf-8')
    (dest / 'versions.json').write_text(json.dumps(metadata, indent=2) + '\n', encoding='utf-8')
    (dest / '.nojekyll').write_text('', encoding='utf-8')


if __name__ == '__main__':
    parser = ArgumentParser(description=__doc__)
    parser.add_argument('destination', type=Path)
    parser.add_argument('--previous', type=Path, help='Checked-out gh-pages tree')
    parser.add_argument('--keep', choices=CHANNELS, nargs='*', default=[])
    args = parser.parse_args()
    if args.keep and not args.previous:
        parser.error('--keep requires --previous')
    build(args.destination, args.previous, args.keep)
