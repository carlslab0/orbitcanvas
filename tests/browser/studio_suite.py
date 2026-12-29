"""Run Orbit Studio checks against fresh builds on private, ephemeral ports."""
import argparse
from contextlib import contextmanager
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
import os
import sys
import traceback
from tempfile import TemporaryDirectory
from threading import Thread
from zipfile import ZipFile

from playwright.sync_api import expect, sync_playwright

import ai_entry
import ai_compatibility
import ai_model_storage
import ai_ask
import ai_draft_exit
import ai_keyboard
import ai_review_labels
import ai_source_only
import finder
import feature_map
import ai_order
import ai_outline
import ai_creative
import ai_providers
import ai_studio
import ai_angles
import direction_gallery
import direction_camera
import direction_lesson
import large_backups
import mobile_layout
import motif_library
import smoke
import welcome
import local_storage
import local_only
import privacy
import recap
import disclosures
import ai_history

sys.path.insert(0, str(Path(__file__).resolve().parents[2]))
from tools.build_site import pack
from tools.portable import build


class Handler(SimpleHTTPRequestHandler):
    def log_request(self, code='-', size='-'):
        if int(code) >= 400 and self.path != '/favicon.ico':
            super().log_request(code, size)


@contextmanager
def serve(directory):
    handler = partial(Handler, directory=directory)
    with ThreadingHTTPServer(('127.0.0.1', 0), handler) as server:
        thread = Thread(target=server.serve_forever, daemon=True)
        thread.start()
        try:
            yield f'http://127.0.0.1:{server.server_port}/'
        finally:
            server.shutdown()
            thread.join()


def reopen_offline(browser, url):
    with browser.new_context(locale='en-US') as context:
        first = context.new_page()
        first.goto(url)
        expect(first.locator('#offline-state')).to_contain_text('Ready offline', timeout=20000)
        first.close()
        context.set_offline(True)
        page = context.new_page()
        response = page.goto(url)
        assert response.from_service_worker
        page.click('#file-toggle')
        page.click('#menu-design')
        page.click('#ai-load-sample')
        page.click('#ai-next')
        expect(page.locator('#ai-preview .frame')).to_be_visible()
        expect(page.locator('#ai-speech-time')).to_contain_text('About')
        print('PASS Reopened the cached editor and previewed a draft offline')


def run(browser, work, *, file_urls=True):
    archive = work / 'site.zip'
    pack(archive)
    with ZipFile(archive) as site:
        site.extractall(work / 'site')
    with serve(work / 'site') as url:
        reopen_offline(browser, url)
        motif_library.exercise(browser, url)
        for boundary in (False, True):
            large_backups.exercise(browser, url, work, boundary)
        welcome.import_choices(browser, url)
        finder.localized_commands(browser, url)
        feature_map.exercise(browser, url)
        ai_ask.export_notes(browser, url)
        smoke.check_small_viewport(browser, url, None)
        for scenario in (local_only, privacy, local_storage, mobile_layout, recap, disclosures, ai_history,
                         ai_entry, ai_compatibility, ai_model_storage, ai_draft_exit, ai_keyboard, ai_review_labels,
                         ai_source_only, ai_order, ai_studio, ai_outline, ai_providers, ai_creative,
                         ai_angles, direction_gallery, direction_camera, direction_lesson):
            print('Static site', scenario.__name__)
            scenario.exercise(browser, url)

    # Serve only the single file, with no sibling modules to fall back to.
    portable = work / 'portable'
    portable.mkdir()
    (portable / 'Orbit.html').write_text(build(), encoding='utf-8')
    if file_urls:
        # A file: origin has different import, storage and navigation rules from HTTP.
        import languages
        import ai_portable_smart
        editor = portable / 'Orbit.html'
        print('Standalone HTML from disk')
        languages.exercise(browser, editor.as_uri(), True)
        ai_draft_exit.exercise(browser, editor.as_uri())
        ai_portable_smart.exercise(browser, editor)

    with serve(portable) as url:
        print('Standalone HTML', ai_studio.__name__)
        welcome.import_choices(browser, url + 'Orbit.html')
        ai_studio.exercise(browser, url + 'Orbit.html')
        direction_lesson.exercise(browser, url + 'Orbit.html')
        recap.exercise(browser, url + 'Orbit.html')
        privacy.exercise(browser, url + 'Orbit.html')
        local_only.exercise(browser, url + 'Orbit.html')


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--chromium', help='Use a system Chromium instead of the Playwright browser')
    parser.add_argument('--skip-file-urls', action='store_true',
                        help='Skip direct disk navigation on managed browsers that block file: URLs')
    args = parser.parse_args()
    with TemporaryDirectory() as work, sync_playwright() as pw:
        with pw.chromium.launch(executable_path=args.chromium) as browser:
            try:
                run(browser, Path(work), file_urls=not args.skip_file_urls)
            except Exception:
                # Surface the failing scenario in the check even without log access.
                if os.environ.get('GITHUB_ACTIONS') == 'true':
                    detail = ' '.join(traceback.format_exc().splitlines())[-2400:]
                    print('::error file=tests/browser/studio_suite.py::' + detail.replace('%', '%25'))
                raise
