"""Run from the repo root with python3 -m unittest discover -s tests."""
from concurrent.futures import ThreadPoolExecutor
from email.message import Message
from io import BytesIO
import json
from pathlib import Path
import sqlite3
import tempfile
import unittest

from server.collab import handle_api


class Request:
    def __init__(self, method, path, token, body, bearer=False):
        self.command, self.path = method, "/api/" + path
        self.headers = Message()
        data = json.dumps(body).encode()
        self.headers["Content-Type"] = "application/json"
        self.headers["Content-Length"] = str(len(data))
        if token:
            if bearer:
                self.headers["Authorization"] = "Bearer " + token
            else:
                self.headers["X-Orbit-Token"] = token
        self.rfile, self.wfile = BytesIO(data), BytesIO()
        self.response = Message()

    def send_response(self, status):
        self.status = status

    def send_header(self, key, value):
        self.response[key] = value

    def end_headers(self):
        pass


class CollaborationTest(unittest.TestCase):
    def call(self, method, path, token=None, body=None, status=200, **kwargs):
        req = Request(method, path, token, body or {}, **kwargs)
        handle_api(req, self.path)
        result = json.loads(req.wfile.getvalue())
        self.assertIn("no-store", req.response["Cache-Control"])
        if status is None:
            return req.status
        self.assertEqual(status, req.status, result)
        return result

    def setUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.path = Path(temp.name) / "share.db"
        self.deck = {
            "version": 5, "title": "Shared 🌍", "secret": "PRIVATE",
            "frames": [{"id": "f", "items": [
                {"id": "img", "type": "image", "src": "data:image/png;base64,QQ==",
                 "notes": "PRIVATE", "text": "My photo"}]}],
            "connections": [], "story": [{"id": "a", "type": "section", "children": [
                {"id": "s", "type": "stop", "notes": "PRIVATE", "effects": [
                    {"id": "action", "kind": "appear", "itemId": "img", "notes": "PRIVATE"}],
                 "target": {"type": "frame", "frameId": "f", "hidden": "PRIVATE"},
                 "transition": {"notes": "PRIVATE", "bend": 17}},
            ]}],
        }
        self.owner = self.call("POST", "decks", body={"deck": self.deck})["token"]
        self.view = self.call("POST", "links", self.owner, {"role": "viewer"})
        self.edit = self.call("POST", "links", self.owner, {"role": "editor"})

    def test_private_projection_and_revocation(self):
        self.call("GET", "deck", status=403)
        viewer = self.call("POST", "session", self.view["token"], bearer=True)
        self.assertNotIn("PRIVATE", json.dumps(viewer))
        self.assertEqual("data:image/png;base64,QQ==", viewer["deck"]["frames"][0]["items"][0]["src"])
        self.assertEqual(viewer["role"], "viewer")
        self.assertEqual(viewer["links"], [])
        self.assertNotIn("deck", self.call("GET", "deck?since=1", viewer["token"]))
        for method, path in [("PUT", "deck"), ("POST", "comments"), ("DELETE", "deck"),
                             ("POST", "links"), ("DELETE", "links/" + self.edit["id"])]:
            self.call(method, path, viewer["token"], status=403)
        owner_links = self.call("GET", "deck", self.owner)["links"]
        self.assertEqual(len(owner_links), 2)
        self.assertNotIn("token", json.dumps(owner_links))
        self.call("DELETE", "links/" + self.view["id"], self.owner)
        for key in [viewer["token"], self.view["token"]]:
            self.call("GET", "deck?since=1", key, status=403)
            self.call("POST", "session", key, status=403)
        self.assertEqual(self.deck, self.call("GET", "deck", self.edit["token"])["deck"])

    def test_viewer_keeps_only_valid_camera_and_clip_settings(self):
        stop = self.deck["story"][0]["children"][0]
        move = {"travel": "custom", "pullback": 75, "easing": "smooth"}
        stop["transition"] = move | {"notes": "PRIVATE"}
        clip = {"id":"vox", "type":"audio", "clipStart":.71, "clipEnd":2.4}
        self.deck["frames"][0]["items"].append(clip)
        for obj, key, value in [(stop["transition"],"travel","PRIVATE"),(clip,"clipEnd",.4),
                                (stop["transition"],"pullback",96),(clip,"clipStart",True)]:
            previous = obj[key]
            obj[key] = value
            self.call("PUT", "deck", self.owner, {"revision":1,"deck":self.deck}, 400)
            obj[key] = previous
        self.call("PUT", "deck", self.owner, {"revision":1,"deck":self.deck})
        viewer = self.call("GET", "deck", self.view["token"])["deck"]
        self.assertNotIn("PRIVATE", json.dumps(viewer))
        self.assertEqual(viewer["story"][0]["children"][0]["transition"],move)
        self.assertEqual(viewer["frames"][0]["items"][-1],clip)

    def test_ink_pressure_is_bounded_and_matches_points(self):
        for i, sample in enumerate(["1d93ff", "missing", "11ff", 123, "a" * 8194]):
            self.deck["frames"][0]["items"].append(dict(id=f"pen{i}", type="drawing", variant="pen",
                                                         ink="0,10 50,50 100,0", pressure=sample))
        self.call("PUT", "deck", self.owner, {"revision":1,"deck":self.deck})
        viewer = self.call("GET", "deck", self.view["token"])["deck"]
        marks = viewer["frames"][0]["items"][1:]
        self.assertEqual([mark.get("pressure") for mark in marks], ["1d93ff", None, None, None, None])

    def test_fixed_version_always_stores_only_public_data(self):
        self.deck["routes"] = [{"name": "PRIVATE", "story": []}]
        self.deck["frames"][0]["items"][0]["layerName"] = "PRIVATE"
        self.call("POST", "decks", body={"mode": "bad", "deck": self.deck}, status=400)
        publication = self.call("POST", "decks", body={"mode": "fixed", "deck": self.deck})
        self.assertNotIn("PRIVATE", json.dumps(publication))
        owner = publication["token"]
        invitation = publication["viewer"]
        self.assertNotEqual(owner, invitation["token"])
        self.assertEqual(publication["mode"], "fixed")
        self.assertEqual("working", self.call("GET", "deck", self.owner)["mode"])
        viewer = self.call("POST", "session", invitation["token"])
        self.assertEqual(viewer["mode"], "fixed")
        self.assertEqual(viewer["deck"], publication["deck"])
        self.assertNotIn(owner, json.dumps(viewer))
        db = sqlite3.connect(self.path)
        try:
            doc, audience = db.execute("SELECT document, audience FROM decks JOIN publications ON id=deck").fetchone()
            self.assertNotIn("PRIVATE", doc)
            self.assertEqual(doc, audience)
        finally:
            db.close()
        for token in (owner, viewer["token"], self.call("POST", "session", owner)["token"]):
            self.call("PUT", "deck", token, {"revision": 1, "deck": self.deck}, 403)
            self.call("POST", "links", token, {"role": "editor"}, 403)
            self.call("POST", "comments", token, {"stopId": "s", "author": "Alex", "text": "Hi"}, 403)
        self.assertEqual(self.call("GET", "deck", owner)["revision"], 1)
        self.call("DELETE", "links/" + invitation["id"], owner)
        self.call("GET", "deck", viewer["token"], status=403)
        new = self.call("POST", "links", owner, {"role": "viewer"})
        self.call("DELETE", "deck", owner)
        self.call("GET", "deck", new["token"], status=403)

    def test_reviewer_permissions_presence_and_anchors(self):
        self.deck["frames"][0]["headingIds"] = {"subtitle": "legacy_heading"}
        self.deck["routes"] = [{"name": "PRIVATE", "story": []}]
        self.call("PUT", "deck", self.owner, {"deck": self.deck, "revision": 1})
        invitation = self.call("POST", "links", self.owner, {"role": "reviewer"})
        review = self.call("POST", "session", invitation["token"])
        self.assertEqual(review["role"], "reviewer")
        self.assertEqual(review["links"], [])
        self.assertEqual(review["presence"], {"reviewer": 1})
        self.assertNotIn("PRIVATE", json.dumps(review))
        token = review["token"]
        for key in [invitation["token"], token]:
            self.assertNotIn("PRIVATE", json.dumps(self.call("GET", "deck", key)))
            for method, path in [("PUT", "deck"), ("POST", "links"), ("DELETE", "deck"),
                                 ("DELETE", "links/" + self.edit["id"])]:
                self.call(method, path, key, status=403)
        self.call("POST", "presence", invitation["token"], status=403)
        self.call("POST", "presence", self.view["token"], status=403)
        data = {"author": "Alex", "text": "Feedback"}
        for bad in [{"objectId": "missing"}, {"objectId": "s"}, {"objectId": "img", "stopId": "s"},
                    {"objectId": "heading-subtitle-f"}]:
            self.call("POST", "comments", token, data | bad, 400)
        for i, key in enumerate(("f", "img", "heading-title-f", "legacy_heading"), start=1):
            for _ in range(2):
                result = self.call("POST", "comments", token, data | {"objectId": key, "requestId": key})
                self.assertEqual(len(result["comments"]), i)
                self.assertEqual(result["comments"][-1]["objectId"], key)
        comment_id = result["comments"][0]["id"]
        self.call("PUT", "comments/" + comment_id, token, {"resolved": True})
        self.assertTrue(self.call("GET", "deck", self.owner)["comments"][0]["resolved"])
        self.assertNotIn("Feedback", json.dumps(self.call("GET", "deck", self.view["token"])))
        self.assertNotIn("presence", self.call("GET", "deck", self.view["token"]))
        db = sqlite3.connect(self.path)
        with db:
            db.execute("UPDATE presence SET seen=0")
        db.close()
        self.assertEqual(self.call("GET", "deck", self.owner)["presence"], {})
        pulse = self.call("POST", "presence", token, {"since": 2})
        self.assertEqual(pulse["presence"], {"reviewer": 1})
        self.assertNotIn("deck", pulse)
        self.call("DELETE", "links/" + invitation["id"], self.owner)
        self.assertEqual(self.call("GET", "deck", self.owner)["presence"], {})
        for key in [invitation["token"], token]:
            self.call("GET", "deck", key, status=403)
            self.call("POST", "comments", key, data | {"objectId": "img"}, 403)
        fixed = self.call("POST", "decks", body={"deck": self.deck, "mode": "fixed"})
        self.call("POST", "links", fixed["token"], {"role": "reviewer"}, 403)
        self.call("POST", "presence", fixed["token"], status=403)

    def test_expired_session(self):
        token = self.call("POST", "session", self.owner)["token"]
        db = sqlite3.connect(self.path)
        with db:
            db.execute("UPDATE sessions SET expires=0")
        db.close()
        self.call("GET", "deck", token, status=403)
        self.call("GET", "deck", self.owner)

    def test_atomic_revision_and_retry(self):
        editor = self.call("POST", "session", self.edit["token"])["token"]
        self.call("POST", "links", editor, {"role": "editor"}, status=403)
        self.call("DELETE", "deck", editor, status=403)
        writes = [{"revision": 1, "deck": self.deck | {"title": name}} for name in ("A", "B")]
        with ThreadPoolExecutor(2) as pool:
            result = list(pool.map(lambda data: self.call("PUT", "deck", editor, data, None), writes))
        self.assertEqual([200, 409], sorted(result))
        winner, loser = writes[result.index(200)], writes[result.index(409)]
        current = self.call("PUT", "deck", self.owner, loser, 409)
        self.assertEqual(current["deck"], winner["deck"])
        self.assertEqual(current["revision"], 2)
        self.assertEqual(2, self.call("PUT", "deck", editor, winner)["revision"])
        self.assertEqual(2, self.call("GET", "deck?since=1", self.view["token"])["revision"])
        self.call("DELETE", "links/" + self.edit["id"], self.owner)
        self.call("PUT", "deck", editor, winner, status=403)

    def test_comments_and_deck_isolation(self):
        editor = self.edit["token"]
        data = {"author": "Alex", "text": "Check the image", "stopId": "s", "requestId": "unique"}
        self.call("POST", "comments", editor, data | {"stopId": "stale"}, 400)
        for _ in range(2):
            comments = self.call("POST", "comments", editor, data)["comments"]
            self.assertEqual(len(comments), 1)
        self.assertFalse(comments[0]["resolved"])
        self.assertEqual([], self.call("GET", "deck", self.view["token"])["comments"])
        path = "comments/" + comments[0]["id"]
        other = self.call("POST", "decks", body={"deck": self.deck})["token"]
        self.call("PUT", path, other, {"resolved": True}, 404)
        self.call("DELETE", "links/" + self.edit["id"], other)
        self.call("PUT", path, self.owner, {"resolved": True})
        self.assertTrue(self.call("GET", "deck?since=1", editor)["comments"][0]["resolved"])
        self.call("DELETE", "deck", self.owner)
        for key in (self.owner, editor, self.view["token"]):
            self.call("GET", "deck", key, status=403)
        self.call("GET", "deck", other)

    def test_reject_invalid_updates(self):
        self.call("POST", "links", self.owner, {"role": "owner"}, 400)
        for bad in [{"version": 9}, {"story": [None]}, {"frames": [{"id": "a"}]},
                    {"title": float("inf")}, {"frames": [{}]}]:
            self.call("PUT", "deck", self.edit["token"],
                      {"revision": 1, "deck": self.deck | bad}, 400)
        self.assertEqual(self.deck, self.call("GET", "deck", self.owner)["deck"])
        self.path = None
        self.call("GET", "status", status=404)
