#!/usr/bin/env python3
"""Run the optional local Orbit MCP server. The web editor never starts it."""
import argparse
import importlib.util
import json
import os
from pathlib import Path
import secrets
import sys

from orbit_mcp.storage import Workspace, WorkspaceError


def local_http(app, token):
    """Gate the MCP app before reading any request body. No browser CORS access."""
    from starlette.responses import JSONResponse

    secret = b"Bearer " + token.encode('ascii')

    async def authenticated(scope, receive, send):
        if scope['type'] == 'lifespan':
            return await app(scope, receive, send)
        if scope['type'] == 'websocket':
            return await send({"type": "websocket.close", "code": 1008})
        headers = scope.get("headers", [])
        auth = [value for key, value in headers if key.lower() == b"authorization"]
        if any(key.lower() == b"origin" for key, _ in headers):
            response = JSONResponse({"error": "Connect from a local MCP client."}, status_code=403)
        elif len(auth) != 1 or not secrets.compare_digest(auth[0], secret):
            response = JSONResponse({"error": "Bearer token required"}, status_code=401,
                                    headers={"WWW-Authenticate": "Bearer"})
        else:
            return await app(scope, receive, send)
        return await response(scope, receive, send)

    return authenticated


def client_config(client, arguments):
    entry = {"command": sys.executable, "args": arguments}
    if client == "codex":
        # JSON strings are valid TOML basic strings if DEL is also escaped.
        def quote(value):
            return json.dumps(value, ensure_ascii=False).replace("\x7f", "\\u007f")
        return "[mcp_servers.orbit]\ncommand = " + quote(sys.executable) + "\nargs = " + quote(arguments)
    if client == "vscode":
        return json.dumps({"servers": {"orbit": {"type": "stdio", **entry}}}, indent=2)
    return json.dumps({"mcpServers": {"orbit": entry}}, indent=2)


def diagnose(store, library=None):
    """Check selected dependencies and folder access without starting a listener or changing files."""
    from importlib.metadata import PackageNotFoundError, version
    problems = []
    report = {"python": sys.version.split()[0], "write_requested": store.writable,
              "render_requested": store.render, "problems": problems}
    try:
        report["eligible_files"] = len(store.names())
    except WorkspaceError:
        problems.append("Cannot list the workspace. Check the directory permissions.")
    if library is not None:
        try:
            report["eligible_images"] = library.catalog(0, 1)["total"]
        except WorkspaceError:
            problems.append("Cannot list the image library. Check directory access.")
    if store.writable and not os.access(store.root, os.W_OK):
        problems.append("The folder does not appear writable. Check its permissions.")
    try:
        report["mcp_sdk"] = version("mcp")
        from orbit_mcp.server import VERSION, make_server
        from orbit_mcp.native import available
        report["orbit"] = VERSION
        report["templates_charts_styles"] = available()
        make_server(store, library=library)
    except (PackageNotFoundError, ImportError, AttributeError, ValueError, TypeError):
        problems.append("Could not load the server. Install Orbit MCP and its declared Python dependencies.")
    if store.render:
        try:
            from playwright.sync_api import sync_playwright
            with sync_playwright() as pw:
                browser = pw.chromium.launch()
                try:
                    report["chromium"] = browser.version
                finally:
                    browser.close()
        except Exception:
            problems.append("Rendering unavailable. Install Playwright and its Chromium browser and system dependencies.")
    report["ready"] = not problems
    print(json.dumps(report, indent=2))
    return 1 if problems else 0


def main():
    # An OpenAI tunnel forwards requests over stdio. Its runtime key belongs
    # only to the parent tunnel client, including when tools start subprocesses.
    os.environ.pop('CONTROL_PLANE_API_KEY', None)
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--workspace", type=Path, required=True, help="Existing dedicated folder with *.orbit.json files")
    parser.add_argument("--allow-write", action="store_true", help="Allow creating and editing workspace files")
    parser.add_argument("--image-library", type=Path, help="Optional separate folder of PNG, JPEG and WebP files to place. Requires --allow-write and Pillow.")
    parser.add_argument("--allow-render", action="store_true", help="Enable offline preview and, with write access, export")
    parser.add_argument("--transport", choices=["stdio", "streamable-http"], default="stdio",
                        help="Default stdio. HTTP listens only on 127.0.0.1 and requires ORBIT_MCP_TOKEN.")
    parser.add_argument("--local-session", action="store_true",
                        help="Show a one-time Bearer token in a terminal for read-only Streamable HTTP")
    parser.add_argument("--port", type=int, default=8765, help="Local Streamable HTTP port (default 8765)")
    actions = parser.add_mutually_exclusive_group()
    actions.add_argument("--print-config", action="store_true", help="Print stdio settings and exit")
    actions.add_argument("--connect", choices=["codex", "claude-code", "claude-desktop"],
                         help="Register this local server with the selected client and exit")
    parser.add_argument("--replace", action="store_true", help="Replace a different Orbit entry with --connect")
    actions.add_argument("--check", action="store_true", help="Check local prerequisites without modifying deck files")
    parser.add_argument("--client", choices=["standard", "vscode", "codex"], help="Output format for --print-config")
    args = parser.parse_args()
    if args.local_session and (args.transport != 'streamable-http' or args.allow_write or args.allow_render
                               or args.check or args.connect or args.print_config or not sys.stderr.isatty()):
        parser.error("--local-session requires read-only Streamable HTTP and an interactive terminal.")
    if not 1024 <= args.port <= 65535:
        parser.error("Choose an unprivileged port between 1024 and 65535.")
    try:
        store = Workspace(args.workspace, writable=args.allow_write, render=args.allow_render)
    except (WorkspaceError, OSError):
        parser.error("Choose an existing, accessible folder dedicated to Orbit decks.")
    library = None
    if args.image_library is not None:
        if not store.writable:
            parser.error("--image-library requires --allow-write.")
        if importlib.util.find_spec("PIL") is None:
            parser.error("Image placement requires Pillow. Install the optional images extra. See MCP.md.")
        from orbit_mcp.images import ImageLibrary
        try:
            library = ImageLibrary(args.image_library)
        except (WorkspaceError, OSError, ImportError):
            parser.error("Choose an accessible image library and install Pillow. See MCP.md.")
        if library.root.samefile(store.root):
            parser.error("Use a separate directory for images and Orbit decks.")
    if args.client and not args.print_config:
        parser.error("--client is for --print-config only.")
    if args.replace and not args.connect:
        parser.error("--replace requires --connect.")
    if args.check:
        raise SystemExit(diagnose(store, library))
    if args.print_config or args.connect:
        if args.transport != "stdio":
            parser.error("--print-config and --connect support stdio only.")
        command = [str(Path(__file__).resolve()), "--workspace", str(store.root)]
        if store.writable:
            command.append("--allow-write")
        if store.render:
            command.append("--allow-render")
        if library is not None:
            command.extend(["--image-library", str(library.root)])
        if args.connect:
            from orbit_mcp.connect import connect
            if importlib.util.find_spec("mcp") is None:
                parser.error("Install the MCP dependencies first.")
            try:
                print(connect(args.connect, [sys.executable, *command], replace=args.replace))
            except (ValueError, OSError) as exc:
                parser.error(str(exc))
            print("Deck folder:", store.root)
        else:
            print(client_config(args.client, command))
        return
    if importlib.util.find_spec("mcp") is None:
        parser.error("Install the optional server with python -m pip install -r requirements-mcp.txt.")
    if store.render and importlib.util.find_spec("playwright") is None:
        parser.error("Rendering requires Playwright and its Chromium browser. See MCP.md.")
    from orbit_mcp.server import make_server

    if args.transport == "stdio":
        make_server(store, library=library).run(transport="stdio")
        return

    # Drop the token from the environment before launching renderer subprocesses.
    token = os.environ.pop('ORBIT_MCP_TOKEN', '')
    if args.local_session:
        token = secrets.token_urlsafe(32)
    if len(token) < 32 or not token.isascii() or not token.isprintable() or ' ' in token:
        parser.error("Set ORBIT_MCP_TOKEN to a random secret of at least 32 visible ASCII characters.")
    import uvicorn
    app = make_server(store, port=args.port, library=library).streamable_http_app()
    if args.local_session:
        import socket
        with socket.socket() as sock:
            try:
                sock.bind(("127.0.0.1", args.port))
                sock.listen()
            except OSError:
                parser.error(f"Cannot open local port {args.port}. Close any previous session and try again.")
            config = uvicorn.Config(local_http(app, token), host="127.0.0.1", port=args.port,
                                    access_log=False, proxy_headers=False, ws='none', log_level="warning")
            print(f"Local Streamable HTTP URL: http://127.0.0.1:{args.port}/mcp", file=sys.stderr)
            print("Bearer token:", token, file=sys.stderr)
            print("Keep this token private. Press Ctrl+C to stop the session and expire it.", file=sys.stderr)
            uvicorn.Server(config).run(sockets=[sock])
        return
    print(f"Orbit MCP is listening on http://127.0.0.1:{args.port}/mcp", file=sys.stderr)
    uvicorn.run(local_http(app, token), host="127.0.0.1", port=args.port, access_log=False,
                proxy_headers=False, ws='none', log_level="warning")


if __name__ == "__main__":
    main()
