"""One-question, in-memory audience votes for the optional local preview."""
import json
import re
import secrets
from threading import Lock
from time import monotonic

# A heartbeat keeps voting enabled. Even a departed speaker's room is
# discarded without a final request, including when the server is idle.
LEASE = 7
LIFETIME = 20 * 60
ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'


class Rooms:
    def __init__(self):
        self.lock = Lock()
        self.rooms = {}
        self.rates = {}

    def expire(self):
        now = monotonic()
        with self.lock:
            for store in self.rooms, self.rates:
                for key in [k for k, item in store.items() if item['expires'] <= now]:
                    del store[key]

    def process(self, ip, body, token):
        with self.lock:
            now = monotonic()
            if ip not in self.rates and len(self.rates) >= 1024:
                return 429, {}
            rate = self.rates.setdefault(ip, dict(expires=now+60, opens=0, misses=0, requests=0))
            rate['requests'] += 1
            if rate['requests'] > 6000:
                return 429, {}
            op = body.get('op')
            if op == 'open':
                rate['opens'] += 1
                if rate['opens'] > 20 or len(self.rooms) >= 128:
                    return 429, {}
                labels = body.get('labels')
                if (not isinstance(labels, list) or not 2 <= len(labels) <= 6 or
                        not all(isinstance(s, str) and s.strip() and len(s) <= 160 for s in labels)):
                    return 400, {}
                code = ''.join(secrets.choice(ALPHABET) for _ in range(7))
                while code in self.rooms:
                    code = ''.join(secrets.choice(ALPHABET) for _ in range(7))
                owner = secrets.token_urlsafe(32)
                self.rooms[code] = dict(labels=labels, owner=owner, votes={}, seen=now, expires=now+LIFETIME)
                return 201, dict(code=code, owner=owner, counts=[0]*len(labels))

            if rate['misses'] >= 60 and op in ('read', 'vote'):
                return 429, {}
            code = body.get('code')
            room = self.rooms.get(code) if isinstance(code, str) else None
            if not room or now >= room['expires']:
                rate['misses'] += 1
                return (429 if rate['misses'] > 60 else 410), {}
            votes = room['votes']
            labels = room['labels']
            if op in ('end', 'heartbeat'):
                if not token.isascii() or not secrets.compare_digest(room['owner'], token):
                    return 403, {}
                if op == 'end':
                    del self.rooms[code]
                    return 200, {}
                room['seen'] = now
                return 200, dict(counts=[sum(index == i for index in votes.values()) for i in range(len(labels))])

            voter = body.get('voter')
            if op not in ('read', 'vote') or not isinstance(voter, str) or not re.fullmatch('[a-f0-9]{32}', voter):
                return 400, {}
            if now - room['seen'] > LEASE:
                return 200, dict(paused=True)
            if op == 'vote':
                choice = body.get('choice')
                if type(choice) is not int or not 0 <= choice < len(labels):
                    return 400, {}
                if voter not in votes and len(votes) >= 500:
                    return 429, {}
                votes[voter] = choice
            return 200, dict(labels=labels, choice=votes.get(voter))


def handle_live(handler):
    headers = handler.headers
    try:
        if not handler.server.db_path:
            status, state = 404, {}
        elif headers.get('Sec-Fetch-Site', 'same-origin') != 'same-origin':
            status, state = 403, {}
        elif headers.get_content_type() != 'application/json' or not 0 < (size := int(headers.get('Content-Length', 0))) <= 16384:
            status, state = 400, {}
        else:
            body = json.loads(handler.rfile.read(size).decode())
            if not isinstance(body, dict):
                raise ValueError()
            status, state = handler.server.rooms.process(handler.client_address[0], body, headers.get('X-Orbit-Token', ''))
    except (ValueError, RecursionError, OverflowError):
        status, state = 400, {}
    payload = json.dumps(state).encode()
    handler.send_response(status)
    handler.send_header('Content-Type', 'application/json')
    handler.send_header('Cache-Control', 'private, no-store')
    handler.send_header('Content-Length', str(len(payload)))
    handler.end_headers()
    handler.wfile.write(payload)
