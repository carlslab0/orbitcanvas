"""Lossless retrieval beyond the preview size, including a wide camera target."""
import unittest
try:
    from orbit_mcp.storage import Snapshot, WorkspaceError, encode
    from orbit_mcp.views import inspect_frame, inspect_detail, inspect_story
except ModuleNotFoundError as e:
    if e.name != 'pydantic':
        raise
    raise unittest.SkipTest('MCP dependencies are optional') from e


class InspectionTests(unittest.TestCase):
    def setUp(self):
        frames = [dict(id='f' + str(i), x=i*640, y=0, w=600, h=400, items=[]) for i in range(102)]
        frames[0]['items'] = [dict(id='txt', type='text', x=0, y=0, w=600, h=280,
                                   text='🌍' * 2020, href='https://private.example/',
                                   runs=[dict(start=i*2, end=i*2+2, bold=True) for i in range(100)])]
        stop = dict(id='overview', type='stop', notes='PRIVATE',
                    target=dict(type='wide', frameIds=[f['id'] for f in frames]),
                    effects=[dict(id='e' + str(i), itemId='txt', kind='appear') for i in range(50)],
                    visibility=[dict(itemId='txt', visible=False) for _ in range(50)])
        deck = dict(version=8, title='Sample', frames=frames, story=[stop])
        encode(deck)
        self.snapshot = Snapshot('river', 'a' * 64, deck)

    def complete(self, owner, field):
        output = []
        offset = 0
        while offset is not None:
            result = inspect_detail(self.snapshot, owner, field, offset, 7)
            self.assertEqual(self.snapshot.revision, result['revision'])
            self.assertNotIn('private', str(result).lower())
            output.extend(result['detail']['entries'])
            offset = result['detail']['next_offset']
        return output

    def test_long_fields(self):
        item = inspect_frame(self.snapshot, 'f0')['objects']['entries'][0]
        self.assertTrue(item['runs_truncated'] and item['text_truncated'])
        self.assertEqual(''.join(self.complete('txt', 'text')), '🌍' * 2020)
        self.assertEqual(self.complete('txt', 'runs')[-1]['end'], 200)
        step = inspect_story(self.snapshot)['story']['entries'][0]
        self.assertTrue(step['frameIds_truncated'] and step['effects_truncated'])
        self.assertEqual(self.complete('overview', 'frameIds')[-1], 'f101')
        self.assertEqual(self.complete('overview', 'effects')[-1]['id'], 'e49')
        self.assertEqual(len(self.complete('overview', 'visibility')), 50)

    def test_private_or_mismatched_fields(self):
        for owner, field in [('txt', 'href'), ('overview', 'notes'), ('txt', 'effects'), ('overview', 'runs')]:
            with self.assertRaises(WorkspaceError):
                inspect_detail(self.snapshot, owner, field)
