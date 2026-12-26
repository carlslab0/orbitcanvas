"""Optional, same-origin Orbit sharing API. Secrets are sent in headers only.

A link grants access to one deck. Session tokens inherit the parent link's
permissions and expire after a day. Revocation deletes all dependent sessions.
Only SHA-256 digests of the random 256-bit bearer secrets are persisted.
"""

from contextlib import closing
import hashlib
import json
import re
import secrets
import sqlite3
import time
from typing import Literal, get_args
from urllib.parse import parse_qs, urlsplit

Font = Literal["system-ui", "Georgia", "Verdana", "Arial", "Courier New",
               "Trebuchet MS", "Times New Roman"]

ImageMask = Literal["round", "oval", "diamond", "hexagon", "arch"]
ImageFilter = Literal["mono", "sepia", "vivid", "cool", "warm"]

ConnectionDash = Literal["solid", "dashed", "dotted"]
ConnectionHeads = Literal["end", "both", "none"]

EffectKind = Literal["appear", "fade-in", "fade-out"]
EffectMotion = Literal["fade", "rise", "pop", "wipe", "path"]

MAX_BODY = 26 * 1024 * 1024
SCHEMA = """
CREATE TABLE IF NOT EXISTS decks(
    id INTEGER PRIMARY KEY, revision INTEGER NOT NULL,
    document TEXT NOT NULL, audience TEXT NOT NULL
);
-- Existing databases have only working decks. Keep that contract intact.
CREATE TABLE IF NOT EXISTS publications(
    deck INTEGER PRIMARY KEY REFERENCES decks ON DELETE CASCADE
);
CREATE TABLE IF NOT EXISTS links(
    id TEXT PRIMARY KEY, deck INTEGER REFERENCES decks ON DELETE CASCADE,
    digest TEXT UNIQUE NOT NULL, role TEXT CHECK(role IN ('owner','editor','viewer'))
);
CREATE INDEX IF NOT EXISTS by_deck ON links(deck);
-- A reviewer gets a viewer link plus a comment grant. Legacy databases
-- keep their role CHECK constraint and older servers fail closed.
CREATE TABLE IF NOT EXISTS review_grants(
    link TEXT PRIMARY KEY REFERENCES links ON DELETE CASCADE
);
CREATE VIEW IF NOT EXISTS shared_links AS
    SELECT id, deck, digest, CASE WHEN link IS NULL THEN role ELSE 'reviewer' END AS role
    FROM links LEFT JOIN review_grants ON link=id;
CREATE TABLE IF NOT EXISTS sessions(
    digest TEXT PRIMARY KEY, link TEXT REFERENCES links ON DELETE CASCADE,
    expires INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS by_link ON sessions(link);
CREATE INDEX IF NOT EXISTS by_expiry ON sessions(expires);
CREATE TABLE IF NOT EXISTS presence(
    session TEXT PRIMARY KEY REFERENCES sessions ON DELETE CASCADE,
    seen INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS by_seen ON presence(seen);
CREATE TABLE IF NOT EXISTS comments(
    id TEXT PRIMARY KEY, deck INTEGER REFERENCES decks ON DELETE CASCADE,
    stop_id TEXT NOT NULL, author TEXT NOT NULL, message TEXT NOT NULL,
    resolved INTEGER DEFAULT 0, request_id TEXT, UNIQUE(deck, request_id)
);
CREATE TABLE IF NOT EXISTS object_comments(
    comment TEXT PRIMARY KEY REFERENCES comments ON DELETE CASCADE,
    object_id TEXT NOT NULL
);
"""


class APIError(Exception):
    def __init__(self, status, message):
        super().__init__(message)
        self.status = status


def require(condition, message="Invalid presentation.", status=400):
    if not condition:
        raise APIError(status, message)


def encode(value):
    return json.dumps(value, separators=(",", ":"), ensure_ascii=False, allow_nan=False)


def digest(secret):
    return hashlib.sha256(secret.encode()).hexdigest()


def read_body(handler):
    require(handler.headers.get_content_type() == "application/json", "Send JSON.", 415)
    length = int(handler.headers.get("Content-Length", "0"))
    require(0 < length <= MAX_BODY, "Send up to 26 MB of JSON.", 413)
    data = json.loads(handler.rfile.read(length).decode())
    require(isinstance(data, dict), "Expected a JSON object.")
    return data


def pick(obj, keys):
    """Allow only explicitly public scalar fields, including inside arrays."""
    require(isinstance(obj, dict))
    return {k: obj[k] for k in keys.split()
            if k in obj and isinstance(obj[k], (str, int, float, bool))}


def entries(obj, key):
    values = obj.get(key, [])
    require(isinstance(values, list) and all(isinstance(v, dict) for v in values))
    return values


def identifier(value):
    return isinstance(value, str) and re.fullmatch(r"[a-zA-Z0-9_-]{1,128}", value)


def embedded_photo(source):
    return (isinstance(source, str) and len(source) <= 4_200_000 and
            re.fullmatch(r"data:image/(?:jpeg|png|webp);base64,[A-Za-z0-9+/]+={0,2}", source) is not None)


def project_background(source, target):
    value = source.get("backdrop")
    if value is None:
        return
    require(isinstance(value, dict))
    kind = value.get("kind")
    require(kind in ("solid", "gradient", "photo"))
    ink = value.get("ink", "auto")
    require(ink in ("auto", "light", "dark"))
    clean = {"kind": kind, "ink": ink}

    def number(key, default, high=100):
        v = value.get(key, default)
        require(type(v) is int and 0 <= v <= high)
        clean[key] = v

    if kind == "photo":
        require(embedded_photo(value.get("src")), "Choose an embedded photo for the background.")
        clean["src"] = value["src"]
        number("x", 50)
        number("y", 50)
        number("shade", 35)
    else:
        for key in ["color", "color2"] if kind == "gradient" else ["color"]:
            color = value.get(key)
            require(isinstance(color, str) and re.fullmatch(r"#[a-fA-F0-9]{6}", color))
            clean[key] = color
        if kind == "gradient":
            number("angle", 135, 360)
    target["backdrop"] = clean


def project_connection(source):
    """Keep the original endpoints and label, plus only the supported drawing settings."""
    public = pick(source, "id from to label")
    if "color" in source:
        color = source["color"]
        require(isinstance(color, str) and re.fullmatch(r"#[a-fA-F0-9]{6}", color))
        public["color"] = color.lower()
    for key, low, high in (("weight", 1, 16), ("bend", -100, 100)):
        if key in source:
            require(type(source[key]) is int and low <= source[key] <= high)
            public[key] = source[key]
    for key, choices in (("dash", ConnectionDash), ("heads", ConnectionHeads)):
        if key in source:
            require(source[key] in get_args(choices))
            public[key] = source[key]
    return public


def project_effect(effect):
    """Only public animation settings and bounded numeric offsets may reach viewers."""
    require(identifier(effect.get("itemId")) and effect.get("kind") in get_args(EffectKind))
    require(effect.get("motion", "fade") in get_args(EffectMotion)
            and effect.get("start", "click") in ("click", "with", "after"))
    for key, low in (("duration", 50), ("delay", 0)):
        if key in effect:
            require(type(effect[key]) is int and low <= effect[key] <= 5000)
    public = pick(effect, "id itemId kind motion start duration delay")
    if effect.get("motion") == "path":
        path = effect.get("path")
        require(effect["kind"] != "appear" and isinstance(path, list) and 1 <= len(path) <= 64)
        require(all(isinstance(pair, list) and len(pair) == 2 and
                    all(type(value) is int and abs(value) <= 100_000 for value in pair)
                    for pair in path))
        require(any(x or y for x, y in path))
        public["path"] = [[x, y] for x, y in path]
    return public


def project_image_style(source, target):
    """Expose named effects and percentages only. Legacy crop fields are unchanged."""
    for key, choices in (("mask", ImageMask), ("filter", ImageFilter)):
        if key in source:
            require(source[key] in get_args(choices))
            target[key] = source[key]
    for key in ("brightness", "contrast"):
        if key in source:
            value = source[key]
            require(type(value) is int and 0 <= value <= 200)
            target[key] = value


def project_headings(source, target):
    """Copy only typed, public layout fields for the three built-in frame headings."""
    layout = source.get("layout")
    if layout is not None and not source.get("free"):
        require(isinstance(layout, dict) and layout.get("id") in
                ("cover", "article", "split", "compare", "process"))
        projected = {"id": layout["id"]}
        if "fontFamily" in layout:
            require(layout["fontFamily"] in get_args(Font))
            projected["fontFamily"] = layout["fontFamily"]
        if "color" in layout:
            color = layout["color"]
            require(isinstance(color, str) and re.fullmatch(r"#[a-fA-F0-9]{6}", color))
            projected["color"] = color.lower()
        target["layout"] = projected
    if "headingIds" in source and not source.get("free"):
        ids = pick(source["headingIds"], "title subtitle eyebrow")
        require(all(identifier(value) for value in ids.values()))
        if ids:
            target["headingIds"] = ids
    headings = source.get("headings")
    if headings is None or source.get("free"):
        return
    require(isinstance(headings, dict))
    clean = {}
    for field in ("title", "subtitle", "eyebrow"):
        if field not in headings:
            continue
        style = headings[field]
        require(isinstance(style, dict))
        public = {}
        for key, low, high in (("x", 0, 98), ("y", 0, 98), ("width", 2, 100), ("size", 6, 480)):
            if key in style:
                require(type(style[key]) is int and low <= style[key] <= high)
                public[key] = style[key]
        for key, allowed in (("align", ("left", "center", "right")), ("fontFamily", get_args(Font))):
            if key in style:
                require(style[key] in allowed)
                public[key] = style[key]
        if "color" in style:
            color = style["color"]
            require(isinstance(color, str) and re.fullmatch(r"#[a-fA-F0-9]{6}", color))
            public["color"] = color.lower()
        for key in ("bold", "italic"):
            if key in style:
                require(type(style[key]) is bool)
                public[key] = style[key]
        if public:
            clean[field] = public
    if clean:
        target["headings"] = clean


def audience_deck(deck):
    """Validate structural invariants and produce a separate, note-free view."""
    require(isinstance(deck, dict) and deck.get("version") in (5, 6, 7, 8) and
            "frames" in deck and "story" in deck, "Expected an Orbit deck from version 5 through 8.")
    ids = set()

    def register(obj):
        key = obj.get("id")
        require(identifier(key) and key not in ids, "Invalid or duplicate ID.")
        ids.add(key)

    def project(node, depth=0):
        register(node)
        result = pick(node, "id type title")
        if node.get("type") == "section":
            require(depth < 12 and "children" in node)
            result["children"] = [project(c, depth + 1) for c in entries(node, "children")]
            return result
        require(node.get("type") == "stop")
        target = node.get("target")
        view = pick(target, "type frameId itemId")
        kind = view.get("type")
        require(kind in ("frame", "object", "region", "wide", "canvas"))
        if kind in ("frame", "object"):
            require(identifier(view.get("frameId")))
        if kind == "object":
            require(identifier(view.get("itemId")))
        if kind == "region":
            rect = pick(target.get("rect"), "x y w h")
            require(all(type(rect.get(k)) in (int, float) for k in "xywh") and
                    rect["w"] > 0 and rect["h"] > 0)
            view["rect"] = rect
            if target.get("fit") is True:
                view["fit"] = True
        if kind == "wide":
            frame_ids = target.get("frameIds")
            require(isinstance(frame_ids, list) and all(map(identifier, frame_ids)))
            view["frameIds"] = frame_ids
        result["target"] = view
        if kind == "frame" and node.get("stage") in ("clean", "context"):
            result["stage"] = node["stage"]
        move = pick(node.get("transition", {}), "bend duration travel easing pullback")
        require(move.get("travel", "direct") in ("direct", "wide", "custom", "cut"))
        require(move.get("easing", "classic") in ("classic", "linear", "smooth"))
        if "pullback" in move:
            require(type(move["pullback"]) is int and 0 <= move["pullback"] <= 95)
        result["transition"] = move
        seen = set()
        for pose in entries(node, "poses"):
            item = pose.get("itemId")
            require(identifier(item) and item not in seen, "Invalid visit object.")
            seen.add(item)
            clean = {"itemId": item}
            for field, low, high in (("dx", -100000, 100000), ("dy", -100000, 100000),
                                     ("rotation", -360, 360), ("scale", 1, 1000), ("opacity", 0, 100)):
                if field in pose:
                    value = pose[field]
                    require(type(value) is int and low <= value <= high, "Invalid visit position.")
                    clean[field] = value
            result.setdefault("poses", []).append(clean)
        result["effects"] = []
        for effect in entries(node, "effects"):
            register(effect)
            result["effects"].append(project_effect(effect))
        result["visibility"] = [pick(v, "itemId visible") for v in entries(node, "visibility")]
        return result

    public = pick(deck, "version title")
    project_background(deck, public)
    public["frames"] = []
    for frame in entries(deck, "frames"):
        register(frame)
        out = pick(frame, "id title subtitle eyebrow theme illustration x y w h free")
        if not out.get("free"):
            project_background(frame, out)
            project_headings(frame, out)
        out["items"] = []
        for item in entries(frame, "items"):
            register(item)
            kind = item.get("type")
            require(kind in ("text", "image", "circle", "arrow", "line", "shape", "audio", "video", "drawing"))
            fields = "id type x y w h color text direction align spacing fontSize weight"
            fields += " rotation opacity jumpId href fontFamily italic underline lineHeight valign"
            if kind == "image":
                fields += " src zoom cropX cropY flipX flipY"
            if kind in ("audio", "video"):
                fields += " src poster"
                for time_field in ("clipStart", "clipEnd"):
                    if time_field in item:
                        require(type(item[time_field]) in (int, float) and item[time_field] >= 0)
                        fields += " " + time_field
                if "clipEnd" in item:
                    require(item["clipEnd"] > item.get("clipStart", 0))
            if kind == "drawing":
                fields += " variant ink strokeWidth strokeColor"
                pressure = item.get("pressure")
                ink = item.get("ink")
                if (item.get("variant") in ("pen", "marker") and isinstance(ink, str)
                        and isinstance(pressure, str) and len(pressure) <= 8192
                        and len(pressure) == 2 * (1 + ink.count(" "))
                        and re.fullmatch(r"[0-9a-f]+", pressure)):
                    fields += " pressure"
            visible = pick(item, fields)
            if kind == "image":
                project_image_style(item, visible)
            if kind in ("audio", "video"):
                for option in ("loop", "muted", "playOnEntry"):
                    if item.get(option) is True:
                        visible[option] = True
            if kind == "text" and "runs" in item:
                visible["runs"] = [pick(run, "start end bold italic underline color")
                                   for run in entries(item, "runs")]
            out["items"].append(visible)
        public["frames"].append(out)
    public["connections"] = []
    for connection in entries(deck, "connections"):
        register(connection)
        public["connections"].append(project_connection(connection))
    public["story"] = [project(node) for node in entries(deck, "story")]
    return public


def new_link(db, deck_id, role):
    token = secrets.token_urlsafe(32)
    key = secrets.token_hex(12)
    db.execute("INSERT INTO links VALUES (?,?,?,?)",
               (key, deck_id, digest(token), "viewer" if role == "reviewer" else role))
    if role == "reviewer":
        db.execute("INSERT INTO review_grants VALUES (?)", (key,))
    return {"token": token, "role": role, "id": key}


def authenticate(db, token):
    require(token, "A sharing link is required.", 403)
    hashed = digest(token)
    link = db.execute("""
        SELECT * FROM shared_links WHERE digest=? OR id=(
            SELECT link FROM sessions WHERE digest=? AND expires>?
        )""", (hashed, hashed, int(time.time()))).fetchone()
    require(link, "This sharing link is invalid, revoked or expired.", 403)
    return link


def comments(db, deck_id):
    return [dict(row, resolved=bool(row["resolved"])) for row in db.execute("""
        SELECT id, stop_id AS stopId, author, message AS text, resolved, object_id AS objectId
        FROM comments LEFT JOIN object_comments ON id=comment
        WHERE deck=? ORDER BY comments.rowid""", (deck_id,))]


def heartbeat(db, session):
    now = int(time.time())
    db.execute("DELETE FROM presence WHERE seen<=?", (now - 20,))
    db.execute("INSERT OR REPLACE INTO presence VALUES (?,?)", (digest(session), now))


def snapshot(db, link, since=None):
    deck_id, role = link["deck"], link["role"]
    revision = db.execute("SELECT revision FROM decks WHERE id=?", (deck_id,)).fetchone()[0]
    state = {"role": role, "revision": revision, "links": [], "comments": [],
             "mode": "fixed" if is_published(db, deck_id) else "working"}
    if since != str(revision):
        column = "audience" if role in ("viewer", "reviewer") else "document"
        row = db.execute(f"SELECT {column} FROM decks WHERE id=?", (deck_id,)).fetchone()
        state["deck"] = json.loads(row[0])
    if role == "owner":
        state["links"] = [dict(row) for row in db.execute(
            "SELECT id, role FROM shared_links WHERE deck=? AND role!='owner'", (deck_id,))]
    if role != "viewer":
        state["comments"] = comments(db, deck_id)
        if state["mode"] == "working":
            now = int(time.time())
            state["presence"] = dict(db.execute("""
                SELECT role, COUNT(*) FROM shared_links l JOIN sessions s ON l.id=s.link
                JOIN presence p ON p.session=s.digest
                WHERE l.deck=? AND s.expires>? AND p.seen>? GROUP BY role
            """, (deck_id, now, now - 20)))
    return state


def contains_stop(nodes, stop_id):
    return any(contains_stop(node["children"], stop_id) if node["type"] == "section"
               else node["id"] == stop_id for node in nodes)


def contains_object(deck, key):
    for frame in deck["frames"]:
        if frame["id"] == key or any(item["id"] == key for item in frame["items"]):
            return True
        if not frame.get("free"):
            for field in ("title", "subtitle", "eyebrow"):
                inferred = f"heading-{field}-{frame['id']}"
                if key == frame.get("headingIds", {}).get(field, inferred):
                    return True
    return False


def is_published(db, deck_id):
    return db.execute("SELECT 1 FROM publications WHERE deck=?", (deck_id,)).fetchone() is not None


def process(db, method, url, token, body):
    path = url.path
    if method == "POST" and path == "/api/decks":
        mode = body.get("mode", "working")
        require(mode in ("fixed", "working"), "Choose a fixed version or working deck.")
        deck = body.get("deck")
        public = audience_deck(deck)
        # A publication has no private source document, even for its owner.
        deck_id = db.execute("INSERT INTO decks(revision, document, audience) VALUES (1,?,?)",
                             (encode(public if mode == "fixed" else deck), encode(public))).lastrowid
        owner = new_link(db, deck_id, "owner")
        result = {"token": owner["token"]}
        if mode == "fixed":
            db.execute("INSERT INTO publications VALUES (?)", (deck_id,))
            result["viewer"] = new_link(db, deck_id, "viewer")
        return 200, {**snapshot(db, owner | {"deck": deck_id}), **result}

    link = authenticate(db, token)
    deck_id, role = link["deck"], link["role"]
    owner = role == "owner"
    if method == "POST" and path == "/api/session":
        # A session cannot extend its own lifetime.
        require(link["digest"] == digest(token), "Use the original sharing link.", 403)
        session = secrets.token_urlsafe(32)
        now = int(time.time())
        db.execute("DELETE FROM sessions WHERE expires<=?", (now,))
        db.execute("INSERT INTO sessions VALUES (?,?,?)", (digest(session), link["id"], now + 86400))
        if role != "viewer" and not is_published(db, deck_id):
            heartbeat(db, session)
        return 200, {**snapshot(db, link), "token": session}
    if method == "GET" and path == "/api/deck":
        since = parse_qs(url.query).get("since", [None])[0]
        return 200, snapshot(db, link, since)

    require(role != "viewer", "This is a view-only link.", 403)
    if is_published(db, deck_id):
        require(owner and ((method == "DELETE" and (path == "/api/deck" or path.startswith("/api/links/")))
                           or (method == "POST" and path == "/api/links" and body.get("role") == "viewer")),
                "A fixed publication only allows viewer links and removal.", 403)
    if method == "POST" and path == "/api/presence":
        require(link["digest"] != digest(token), "Open a sharing session first.", 403)
        heartbeat(db, token)
        return 200, snapshot(db, link, str(body.get("since")))
    if method == "PUT" and path == "/api/deck":
        require(role in ("owner", "editor"), "Reviewers can only comment.", 403)
        revision = body.get("revision")
        require(type(revision) is int, "A revision number is required.")
        deck = body.get("deck")
        current = snapshot(db, link)
        if current["deck"] == deck:
            return 200, current
        if revision != current["revision"]:
            return 409, {**current, "error": "The shared deck changed."}
        public = audience_deck(deck)
        db.execute("UPDATE decks SET revision=revision+1, document=?, audience=? WHERE id=?",
                   (encode(deck), encode(public), deck_id))
        return 200, snapshot(db, link)

    key = path.rsplit("/", 1)[-1]
    if path == "/api/comments" and method == "POST":
        stop_id, author, message = (body.get(k) for k in ("stopId", "author", "text"))
        require(isinstance(author, str) and 0 < len(author.strip()) <= 80 and
                isinstance(message, str) and 0 < len(message.strip()) <= 2000,
                "Enter a name and a comment of up to 2,000 characters.")
        request_id = body.get("requestId")
        require(request_id is None or identifier(request_id), "Invalid comment request.")
        row = db.execute("SELECT audience FROM decks WHERE id=?", (deck_id,)).fetchone()
        deck = json.loads(row[0])
        object_id = body.get("objectId")
        if object_id is not None:
            require(stop_id is None and identifier(object_id) and contains_object(deck, object_id),
                    "Choose an object that still exists.")
        else:
            require(identifier(stop_id) and contains_stop(deck["story"], stop_id),
                    "Choose a story stop that still exists.")
        comment_id = secrets.token_hex(12)
        added = db.execute("""INSERT INTO comments(id,deck,stop_id,author,message,request_id)
                              VALUES (?,?,?,?,?,?) ON CONFLICT(deck,request_id) DO NOTHING""",
                           (comment_id, deck_id, stop_id or "", author.strip(), message.strip(), request_id))
        if object_id and added.rowcount:
            db.execute("INSERT INTO object_comments VALUES (?,?)", (comment_id, object_id))
        return 200, {"comments": comments(db, deck_id)}
    if path == "/api/comments/" + key and method == "PUT":
        resolved = body.get("resolved")
        require(isinstance(resolved, bool), "Invalid comment state.")
        changed = db.execute("UPDATE comments SET resolved=? WHERE deck=? AND id=?",
                             (resolved, deck_id, key))
        require(changed.rowcount, "Comment not found.", 404)
        return 200, {"comments": comments(db, deck_id)}

    require(owner, "Only the owner can manage sharing.", 403)
    if path == "/api/links" and method == "POST":
        grant = body.get("role")
        require(grant in ("editor", "reviewer", "viewer"), "Choose editor, reviewer or viewer.")
        return 200, new_link(db, deck_id, grant)
    if path == "/api/links/" + key and method == "DELETE":
        db.execute("DELETE FROM links WHERE deck=? AND id=? AND role!='owner'", (deck_id, key))
        return 200, {"ok": True}
    if path == "/api/deck" and method == "DELETE":
        db.execute("DELETE FROM decks WHERE id=?", (deck_id,))
        return 200, {"ok": True}
    raise APIError(404, "Unknown sharing request.")


def handle_api(handler, db_path):
    """Handle a GET, POST, PUT or DELETE from the Orbit HTTP handler."""
    method = handler.command
    url = urlsplit(handler.path)
    try:
        require(db_path, "Sharing is disabled.", 404)
        require(handler.headers.get("Sec-Fetch-Site") != "cross-site", "Use the Orbit app.", 403)
        if method == "GET" and url.path == "/api/status":
            status, state = 200, {"enabled": True, "modes": ["working", "fixed"]}
        else:
            body = read_body(handler) if method in ("POST", "PUT") else {}
            token = handler.headers.get("X-Orbit-Token")
            authorization = handler.headers.get("Authorization", "")
            if not token and authorization.startswith("Bearer "):
                token = authorization[7:]
            with closing(sqlite3.connect(db_path, timeout=10)) as db:
                db.row_factory = sqlite3.Row
                db.execute("PRAGMA foreign_keys=ON")
                db.executescript(SCHEMA)
                # Serialize mutations before checking permission and revision.
                # Polls read a consistent snapshot without taking a write lock.
                with db:
                    db.execute("BEGIN" if method == "GET" else "BEGIN IMMEDIATE")
                    status, state = process(db, method, url, token, body)
        payload = encode(state).encode()
    except APIError as exc:
        status, payload = exc.status, encode({"error": str(exc)}).encode()
    except (ValueError, RecursionError, OverflowError):
        status, payload = 400, b'{"error":"Invalid request data."}'
    except sqlite3.Error:
        status, payload = 503, b'{"error":"Sharing storage unavailable."}'
    handler.send_response(status)
    handler.send_header("Content-Type", "application/json; charset=utf-8")
    handler.send_header("Cache-Control", "private, no-store")
    handler.send_header("Content-Length", str(len(payload)))
    handler.end_headers()
    handler.wfile.write(payload)
