"""Serve Orbit's static files for development or a local preview."""

import argparse
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

from tools.browser_assets import WEB, VENDOR_LICENSES, browser_assets


APP_FILES = {"/offline.js", *("/" + name for name in browser_assets() + VENDOR_LICENSES)}


class OrbitServer(ThreadingHTTPServer):
    # Reloading multiple editors at once opens bursts of parallel module
    # requests. The default backlog of five is smaller than one browser pool.
    request_queue_size = 64


class OrbitHandler(SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=WEB, **kwargs)

    def log_request(self, code="-", size="-"):
        # Query strings can contain one-time provider codes. Only log public asset paths.
        path = self.path.partition("?")[0] if hasattr(self, "path") else ""
        self.log_message("%s %s %s", self.command, path if path in APP_FILES else "-", code)

    def send_head(self):
        # Serve only listed files, including under assets/. Never list directories.
        path = self.path.partition("?")[0]
        if path == "/":
            path = self.path = "/index.html"
        file = Path(self.translate_path(path))
        if path not in APP_FILES or not file.is_file() or file.resolve() != file:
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
    with OrbitServer((args.bind, args.port), OrbitHandler) as server:
        print(f"Orbit is listening on {args.bind}:{server.server_port}", flush=True)
        try:
            server.serve_forever()
        except KeyboardInterrupt:
            pass


if __name__ == "__main__":
    main()
