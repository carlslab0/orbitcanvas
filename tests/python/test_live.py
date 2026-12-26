"""Audience room validation, privacy, expiry and resource limits."""
from pathlib import Path
import sys
import unittest
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[2]))
from server.live import LEASE, LIFETIME, Rooms


class RoomTest(unittest.TestCase):
    def setUp(self):
        self.rooms = Rooms()
        self.labels = ['A', 'B']
        status, self.opened = self.call('open', labels=self.labels)
        self.assertEqual(status, 201)
        self.owner = self.opened['owner']
        self.code = self.opened['code']

    def call(self, op, token='', **body):
        return self.rooms.process('local', dict(op=op, code=getattr(self, 'code', ''), **body), token)

    def test_ballot(self):
        voter = 'a' * 32
        self.assertEqual(self.call('heartbeat')[0], 403)
        self.assertEqual(self.call('end', 'fake')[0], 403)
        self.assertEqual(self.call('read', voter=voter), (200, dict(labels=self.labels, choice=None)))
        for choice in [False, '1', 2, -1, None]:
            self.assertEqual(self.call('vote', choice=choice, voter=voter)[0], 400)
        for choice in [0, 0, 1]:
            self.assertEqual(self.call('vote', choice=choice, voter=voter),
                             (200, dict(labels=self.labels, choice=choice)))
        self.assertEqual(self.call('heartbeat', self.owner), (200, dict(counts=[0, 1])))
        self.assertEqual(self.call('end', self.owner)[0], 200)
        self.assertEqual(self.call('read', voter=voter)[0], 410)

    def test_expiry(self):
        now = self.rooms.rooms[self.code]['seen']
        with patch('server.live.monotonic', return_value=now + LEASE + 1):
            self.assertEqual(self.call('vote', voter='b'*32, choice=1), (200, dict(paused=True)))
            self.assertEqual(self.call('heartbeat', self.owner), (200, dict(counts=[0, 0])))
        with patch('server.live.monotonic', return_value=now + LIFETIME):
            self.assertEqual(self.call('heartbeat', self.owner)[0], 410)
            self.rooms.expire()
            self.assertFalse(self.rooms.rooms)
            self.assertFalse(self.rooms.rates)

    def test_limits(self):
        for labels in [None, ['A'], ['A', 1], ['A', '  '], ['A', 'B'*161], ['A']*7]:
            self.assertEqual(self.call('open', labels=labels)[0], 400)
        for _ in range(20):
            self.call('open', labels=self.labels)
        self.assertEqual(self.call('open', labels=self.labels)[0], 429)
