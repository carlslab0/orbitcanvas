"""The local preview must never answer project or live-session requests."""
from contextlib import closing
from http.client import HTTPConnection
from pathlib import Path
import sys
import unittest
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[2]))
from serve import OrbitHandler, OrbitServer


class StaticDistribution(unittest.TestCase):
    def test_preview_has_no_dynamic_routes(self):
        with OrbitServer(("127.0.0.1", 0), OrbitHandler) as server, patch.object(OrbitHandler, "log_message"):
            server.timeout = 5
            for method, path, status in (
                ("GET", "/index.html", 200),
                ("GET", "/api/status", 404),
                ("GET", "/api/deck", 404),
                ("GET", "/vote.html", 404),
                ("POST", "/api/live", 501),
                ("POST", "/api/decks", 501),
                ("PUT", "/api/deck", 501),
                ("DELETE", "/api/deck", 501),
            ):
                client = HTTPConnection(*server.server_address, timeout=5)
                with self.subTest(method=method, path=path), closing(client):
                    client.request(method, path)
                    server.handle_request()
                    with client.getresponse() as response:
                        response.read()
                        self.assertEqual(response.status, status)
