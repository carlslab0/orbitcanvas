"""Public sharing carries only the supported stage settings for frame stops."""
import unittest

from server.collab import audience_deck


class StageProjectionTest(unittest.TestCase):
    def test_allowed_stage_values(self):
        story = [
            dict(id=f'visit-{i}', type='stop', target=dict(type='frame', frameId='frame'),
                 stage=mode, notes='private')
            for i, mode in enumerate(('clean', 'context', 'private', {'label': 'private'}))
        ]
        story.append(dict(id='all', type='stop', target=dict(type='canvas'), stage='clean'))
        deck = dict(version=8, frames=[dict(id='frame', title='Frame')], story=story)
        projected = audience_deck(deck)['story']
        self.assertEqual([stop.get('stage') for stop in projected], ['clean', 'context', None, None, None])
        self.assertNotIn('private', str(projected))
