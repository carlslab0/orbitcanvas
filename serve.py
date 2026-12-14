"""Serve Orbit's static files for development or a local preview."""

import argparse
from collab import handle_api
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import urlsplit


APP_ROOT = Path(__file__).resolve().parent
APP_FILES = {"/", "/index.html", "/help.html", "/orbit_mcp/story_map.html", "/app.js", "/model.js", "/story.js", "/animation.js", "/styles.css", "/playback.js", "/audience.html", "/exports.js", "/editable.js",
             "/library.js", "/library.css", "/sharing.js", "/sharing.css", "/offline.js",
             "/polish.css", "/drawing.css", "/media.css", "/topics.css", "/templates.css", "/creative.css",
             "/flightpath.js", "/focus.js", "/frameset.js", "/presenter.js", "/bloom.js", "/finder.js", "/checks.js", "/trail.js", "/storyboard.js", "/photo.js", "/headings.js", "/webm.js", "/film.js", "/revisions.js", "/versions.js", "/backdrop.js", "/navigator.js", "/pace.js", "/layers.js", "/publish.js", "/presenter.css", "/finder.css", "/checks.css", "/trail.css", "/storyboard.css", "/photo.css", "/headings.css", "/versions.css", "/backdrop.css", "/navigator.css", "/pace.css", "/layers.css", "/publish.css", "/stylesets.js", "/stylesets.css", "/collection.js", "/collection.css", "/workspace.js", "/workspace.css", "/charts.js", "/charts.css", "/richtext.js", "/richtext.css",
             "/powerpoint.js", "/drawing.js", "/media.js", "/topics.js", "/templates.js", "/creative.js"}


class OrbitHandler(SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=APP_ROOT, **kwargs)

    def do_GET(self):
        if urlsplit(self.path).path.startswith("/api/"):
            return handle_api(self, self.server.db_path)
        super().do_GET()

    def do_POST(self):
        handle_api(self, self.server.db_path)

    do_PUT = do_DELETE = do_POST

    def send_head(self):
        path = urlsplit(self.path).path
        if path not in APP_FILES and not path.startswith("/assets/"):
            self.send_error(404)
            return None
        if path.startswith("/assets/"):
            asset_dir = APP_ROOT / "assets"
            asset_path = Path(self.translate_path(path)).resolve()
            if not asset_path.is_relative_to(asset_dir) or not asset_path.is_file():
                self.send_error(404)
                return None
        return super().send_head()

    def end_headers(self):
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("Referrer-Policy", "no-referrer")
        self.send_header("Cache-Control", "no-cache")
        super().end_headers()


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--bind", default="127.0.0.1")
    parser.add_argument("--port", type=int, default=3000)
    parser.add_argument("--db", type=Path, help="Enable sharing using a private SQLite file outside the web root")
    args = parser.parse_args()
    if args.db and APP_ROOT in args.db.resolve().parents:
        parser.error("Use a private database path outside the web root.")
    with ThreadingHTTPServer((args.bind, args.port), OrbitHandler) as server:
        server.db_path = args.db
        print(f"Orbit is listening on {args.bind}:{args.port}", flush=True)
        try:
            server.serve_forever()
        except KeyboardInterrupt:
            pass


if __name__ == "__main__":
    main()
