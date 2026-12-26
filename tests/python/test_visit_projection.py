"""Public visit positions contain only validated animation numbers."""
import unittest
from server.collab import APIError, audience_deck


class VisitProjectionTest(unittest.TestCase):
    def test_positions(self):
        pose = dict(itemId='orb', dx=-12, dy=12, scale=110, rotation=30, opacity=40)
        stop = dict(type='stop', id='s', target=dict(type='frame', frameId='a'),
                    notes='private', poses=[dict(pose, caption='private')])
        deck = dict(version=8, frames=[dict(id='a', items=[dict(id='orb', type='circle')])],
                    connections=[], story=[stop])
        public = audience_deck(deck)
        self.assertEqual(public['story'][0]['poses'], [pose])
        self.assertNotIn('private', str(public))
        for bad in [dict(dx='private'),dict(dy=True),dict(scale=0),dict(opacity=101),dict(rotation=900)]:
            stop['poses'] = [dict(pose, **bad)]
            with self.assertRaises(APIError):
                audience_deck(deck)
