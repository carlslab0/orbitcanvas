"""Audience projection of heading effects."""
import unittest

from server.collab import audience_deck


class HeadingProjectionTest(unittest.TestCase):
    def setUp(self):
        frame = dict(id='frame', title='Present', subtitle='Q4', items=[], x=0, y=0, w=600, h=400,
                     headingIds=dict(title='alternate', internal='private'))
        stop = dict(id='visit', type='stop', target=dict(type='frame', frameId='frame'),
                    notes='private', effects=[dict(id='effect', itemId='alternate', kind='fade-in')],
                    visibility=[dict(itemId='alternate', visible=False)])
        self.deck = dict(version=8, frames=[frame], story=[stop], connections=[])

    def test_viewer(self):
        public = audience_deck(self.deck)
        self.assertNotIn('private', str(public))
        self.assertEqual(public['frames'][0]['headingIds'], {'title': 'alternate'})
        self.assertEqual(public['story'][0]['effects'][0]['itemId'], 'alternate')

    def test_layout_projects_only_painted_fields(self):
        frame = self.deck['frames'][0]
        frame['layout'] = dict(id='split', fontFamily='Georgia', color='#ABCDEF', unused='private')
        frame['items'].append(dict(type='shape', id='card', layoutRole='panel',
                                   layoutBase={'x': 77}, chartData={'title':'private'}, dataId='private'))
        public = audience_deck(self.deck)
        self.assertNotIn('private', str(public))
        self.assertEqual(public['frames'][0]['layout'],
                         dict(id='split', fontFamily='Georgia', color='#abcdef'))
        self.assertEqual(public['frames'][0]['items'], [dict(type='shape', id='card')])
