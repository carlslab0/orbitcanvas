"""Serve Orbit's static files for development or a local preview."""

import argparse
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import urlsplit


APP_ROOT = Path(__file__).resolve().parent
APP_FILES = {"/", "/index.html", "/help.html", "/app.js", "/model.js", "/story.js", "/animation.js", "/styles.css", "/playback.js", "/audience.html", "/exports.js"}


class OrbitHandler(SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=APP_ROOT, **kwargs)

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
    args = parser.parse_args()
    with ThreadingHTTPServer((args.bind, args.port), OrbitHandler) as server:
        print(f"Orbit is listening on {args.bind}:{args.port}", flush=True)
        try:
            server.serve_forever()
        except KeyboardInterrupt:
            pass


if __name__ == "__main__":
    main()
