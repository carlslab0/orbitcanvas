"""Install a local Orbit wheel and exercise it outside the checkout.

    python tests/wheel_install.py dist/orbitcanvas_mcp-0.35.0-py3-none-any.whl

Requires the MCP dependencies, Node 22.7+, Python Playwright and its Chromium
browser. No downloads. A disposable venv inherits the test environment.
"""
import argparse
import asyncio
import base64
from importlib.metadata import version
import json
import os
from pathlib import Path
import shutil
import subprocess
import sys
import sysconfig
import tempfile
import tomllib


async def exercise():
    from mcp import ClientSession, StdioServerParameters
    from mcp.client.stdio import stdio_client
    from pydantic import AnyUrl
    from orbit_mcp import collab, native, portable, server

    for module in (collab, native, portable, server):
        assert Path(module.__file__).resolve().is_relative_to(Path(sys.prefix).resolve())
    workspace = Path.cwd() / "Deck files"
    workspace.mkdir()
    launcher = Path(sys.executable).with_name("orbit-mcp.exe" if os.name == "nt" else "orbit-mcp")

    def run(*flags):
        return subprocess.check_output([launcher, "--workspace", workspace.name, *flags], timeout=30).decode()

    def config(*flags):
        entry = json.loads(run(*flags, "--print-config"))["mcpServers"]["orbit"]
        assert Path(entry["command"]) == Path(sys.executable)
        assert entry["args"] == ["-P", "-m", "orbit_mcp", "--workspace", str(workspace), *flags]
        return entry

    config()
    flags = ["--allow-write", "--allow-render"]
    entry = config(*flags)
    assert tomllib.loads(run(*flags, "--client", "codex", "--print-config"))["mcp_servers"]["orbit"] == entry
    vscode = json.loads(run(*flags, "--client", "vscode", "--print-config"))
    assert vscode["servers"]["orbit"] == {"type": "stdio", **entry}
    report = json.loads(run("--check", "--allow-render"))
    assert report["ready"] and report["templates_charts_styles"] and report["chromium"]
    assert not list(workspace.iterdir())
    print("PASS Standard, Codex and VS Code configurations, renderer diagnostic", report["chromium"])
    # The generated configuration must work even when launched from a directory
    # containing an unrelated Python file with the same name as our package.
    with (workspace / "orbit_mcp.py").open("x", encoding="utf-8") as file:
        file.write("raise RuntimeError('imported a local file')")
    env = {key: value for key, value in os.environ.items() if key.startswith("PLAYWRIGHT_")}
    params = StdioServerParameters(**entry, cwd=workspace, env=env)
    async with stdio_client(params) as streams, ClientSession(*streams) as client:
        info = (await asyncio.wait_for(client.initialize(), 15)).serverInfo
        assert info.name == "Orbit" and info.version == version("orbitcanvas-mcp")
        print("PASS Installed console, configuration and MCP handshake", info.version)

        async def call(name, **args):
            result = await client.call_tool(name, {"deck_id": "sample", **args})
            assert not result.isError, str(result.content)[:300]
            return result

        created = (await call("create_from_template", template="mind-map")).structuredContent
        assert created["stops"] > 1 and (workspace / "sample.orbit.json").exists()
        tools = {tool.name: tool for tool in (await client.list_tools()).tools}
        uri = tools["show_story"].meta["ui"]["resourceUri"]
        app = (await client.read_resource(AnyUrl(uri))).contents[0]
        assert app.mimeType == "text/html;profile=mcp-app" and "<script" in app.text
        view = (await call("show_story")).meta["orbitStory"]
        assert len(view["steps"]) == created["stops"] and view["cards"]
        print("PASS Native template, story map tool and embedded app")
        demo = await client.call_tool("create_from_template", {"deck_id": "garden", "template": "bloom"})
        assert not demo.isError and demo.structuredContent["stops"] == 6
        garden = json.loads((workspace / "garden.orbit.json").read_text())
        effects = garden["story"][1]["children"][0]["effects"]
        assert len(effects) == 9 and all(effect["path"] == effects[0]["path"] for effect in effects)
        assert len(garden["connections"]) == 3
        print("PASS Bloom template and coordinated motion in installed package")
        preview = await call("preview_stop", stop=1)
        assert base64.b64decode(preview.content[0].data).startswith(b"\x89PNG")
        exported = (await call("export_deck", output_id="sample", format="html",
                               expected_revision=created["revision"])).structuredContent
        assert (workspace / exported["filename"]).read_bytes().startswith(b"<!doctype html>")
        print("PASS Installed editor renders PNG and exports HTML")


def install(wheel):
    with tempfile.TemporaryDirectory(prefix="orbit-wheel-test-") as work:
        root = Path(work)
        python = root / "env" / ("Scripts/python.exe" if os.name == "nt" else "bin/python")
        subprocess.run([sys.executable, "-m", "venv", "--system-site-packages", "env"], cwd=root, check=True)
        subprocess.run([python, "-I", "-m", "pip", "install", "--no-index", "--no-deps", "--no-cache-dir",
                        "--force-reinstall", wheel.resolve(strict=True)], cwd=root, check=True)
        # A nested venv only inherits the base Python's packages. Make the
        # caller's installed test dependencies available after the local wheel.
        if sys.prefix != sys.base_prefix:
            site = subprocess.check_output(
                [python, "-I", "-c", "import sysconfig; print(sysconfig.get_path('purelib'))"],
                cwd=root, text=True).strip()
            paths = dict.fromkeys(sysconfig.get_path(name) for name in ("purelib", "platlib"))
            (Path(site) / "orbit-test-deps.pth").write_text("\n".join(paths) + "\n", encoding="utf-8")
        shutil.copyfile(__file__, root / "client.py")
        subprocess.run([python, "-I", "-u", "client.py", "--client"], cwd=root, timeout=120, check=True)


if __name__ == "__main__":
    if sys.argv[1:] == ["--client"]:
        asyncio.run(exercise())
    else:
        parser = argparse.ArgumentParser(description=__doc__)
        parser.add_argument("wheel", type=Path)
        install(parser.parse_args().wheel)
