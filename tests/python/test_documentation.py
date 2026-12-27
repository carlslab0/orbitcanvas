"""Catch broken links and stale commands when a feature or guide moves."""
from pathlib import Path
import re
import unittest
from urllib.parse import unquote, urlsplit

ROOT = Path(__file__).resolve().parents[2]
GUIDES = [ROOT / 'README.md', *(ROOT / 'docs').rglob('*.md'), *(ROOT / 'tests').glob('*.md')]


class Documentation(unittest.TestCase):
    def test_help_navigation_and_topic_links(self):
        help_page = (ROOT / 'web/help.html').read_text(encoding='utf-8')
        # Translated templates rebuild the index from their sections at runtime.
        reference = help_page.split('<template ', 1)[0]
        nav = reference.split('<nav ', 1)[1].split('</nav>', 1)[0]
        sections = re.findall(r'<section id="([^"]+)"', reference)
        self.assertTrue(sections)
        self.assertEqual(re.findall(r'href="#([^"]+)"', nav), sections)
        anchors = set(re.findall(r'\bid="([^"]+)"', reference))
        for target in re.findall(r'href="#([^"]+)"', reference):
            self.assertIn(target, anchors)

    def test_local_links_and_heading_targets(self):
        for page in GUIDES:
            text = page.read_text(encoding='utf-8')
            for link in re.findall(r'\]\(([^)\s]+)\)', text):
                target = urlsplit(link)
                if target.scheme or target.netloc:
                    continue
                with self.subTest(page=page.name, link=link):
                    path = (page.parent / unquote(target.path)).resolve() if target.path else page
                    self.assertTrue(path.is_relative_to(ROOT) and path.exists(), link)
                    if target.fragment and path.suffix == '.md':
                        titles = re.findall(r'^#{1,6}\s+(.+)$', path.read_text(encoding='utf-8'), re.M)
                        anchors = {re.sub(r'[^\w -]', '', title.lower()).replace(' ', '-') for title in titles}
                        self.assertIn(unquote(target.fragment), anchors)

    def test_current_commands_use_existing_files(self):
        for page in GUIDES:
            if 'history' in page.parts:
                continue
            text = page.read_text(encoding='utf-8')
            for command in re.findall(r'\b(?:python3?|node)(?: --test)? ([\w*/.-]+\.(?:py|mjs))\b', text):
                with self.subTest(page=page.name, command=command):
                    self.assertTrue(any(ROOT.glob(command)), command)
